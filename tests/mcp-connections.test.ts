import { after, before, test } from 'node:test';
import assert from 'node:assert/strict';
import { createDatabase } from './helpers/database';

let db: Awaited<ReturnType<typeof createDatabase>>;
const brokerA = '70000000-0000-0000-0000-000000000001';
const brokerB = '70000000-0000-0000-0000-000000000002';
async function asBroker(id: string, sql: string) {
  await db.query("select set_config('request.jwt.claim.sub', $1, false)", [id]);
  await db.exec('set role authenticated');
  try { return await db.query<Record<string, unknown>>(sql); } finally { await db.exec('reset role'); }
}
before(async () => {
  db = await createDatabase();
  for (const id of [brokerA, brokerB]) {
    await db.query('insert into auth.users(id,email,email_confirmed_at) values($1,$2,now())', [id, id + '@example.invalid']);
    await db.query(`insert into public.mcp_connections(broker_id,oauth_issuer,oauth_subject,oauth_client_id,expires_at)
      values($1,'https://identity.example/',$2,'assistant',now()+interval '30 days')`, [id, id]);
  }
});
after(async () => { await db?.close(); });

test('a broker sees and revokes only their own MCP connection', async () => {
  const visible = await asBroker(brokerA, 'select id,broker_id from public.mcp_connections');
  assert.deepEqual(visible.rows.map(row => row.broker_id), [brokerA]);
  await asBroker(brokerA, 'update public.mcp_connections set revoked_at=now()');
  const grants = await db.query<{ broker_id: string; revoked_at: string | null }>(
    'select broker_id,revoked_at from public.mcp_connections order by broker_id');
  assert.ok(grants.rows[0].revoked_at);
  assert.equal(grants.rows[1].revoked_at, null);
  const restoration = await asBroker(brokerA, 'update public.mcp_connections set revoked_at=null returning id');
  assert.equal(restoration.rows.length, 0);
});
test('browser cannot forge identity bindings, change permissions or read OAuth subjects', async () => {
  for (const sql of [
    'select oauth_subject from public.mcp_connections',
    "update public.mcp_connections set broker_id='" + brokerB + "'",
    "update public.mcp_connections set permissions=array['crm:write']",
    `insert into public.mcp_connections(broker_id,oauth_issuer,oauth_subject,oauth_client_id,expires_at)
      values('${brokerA}','https://identity.example/','forged','assistant',now()+interval '1 day')`,
  ]) await assert.rejects(asBroker(brokerA, sql), /permission denied/);
  await db.exec('set role anon');
  try { await assert.rejects(db.query('select id from public.mcp_connections'), /permission denied/); }
  finally { await db.exec('reset role'); }
});

test('service-only consent is retry-safe and cannot move an identity between brokers', async () => {
  const sql = "select public.link_mcp_identity($1,'https://identity.example/','consented','web-app') as id";
  await assert.rejects(asBroker(brokerA,
    "select public.link_mcp_identity('" + brokerA + "','https://identity.example/','forged','web-app')"), /permission denied/);
  await db.exec('set role service_role');
  try {
    const first = await db.query<{ id: string }>(sql, [brokerA]);
    const retry = await db.query<{ id: string }>(sql, [brokerA]);
    assert.equal(first.rows[0].id, retry.rows[0].id);
    await assert.rejects(db.query(sql, [brokerB]), /já está vinculada/);
  } finally { await db.exec('reset role'); }
});
