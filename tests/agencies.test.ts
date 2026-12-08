import { before, after, test } from 'node:test';
import assert from 'node:assert/strict';
import { readFile, readdir } from 'node:fs/promises';
import { PGlite } from '@electric-sql/pglite';

const db = new PGlite();
const ids = {
  owner: '00000000-0000-0000-0000-000000000001',
  worker: '00000000-0000-0000-0000-000000000002',
  partner: '00000000-0000-0000-0000-000000000003',
  outsider: '00000000-0000-0000-0000-000000000004',
  unconfirmed: '00000000-0000-0000-0000-000000000005',
};
let agencyId: string;
let otherAgencyId: string;

async function asUser<T>(user: string | null, run: () => Promise<T>) {
  await db.exec(`set role ${user ? 'authenticated' : 'anon'}`);
  await db.query<Record<string, any>>("select set_config('request.jwt.claim.sub', $1, false)", [user ?? '']);
  try { return await run(); } finally { await db.exec('reset role'); }
}
async function rpc(name: string, params: unknown[] = []) {
  const { rows } = await db.query<Record<string, any>>(`select public.${name}(${params.map((_, i) => '$' + (i + 1)).join(',')}) as result`, params);
  return rows[0].result;
}
async function invite(user: keyof typeof ids, role: string) {
  return asUser(ids.owner, () => rpc('invite_agency_member', [agencyId, `${user}@example.com`, role]));
}

before(async () => {
  // Supabase-owned Auth objects are represented here; RLS/RPC SQL runs unmodified
  // on actual PostgreSQL in WASM. HTTP/Auth delivery is tested separately in staging.
  await db.exec(`
    create role anon nologin;
    create role authenticated nologin;
    create role service_role nologin bypassrls;
    create schema auth;
    create table auth.users (id uuid primary key, email text, email_confirmed_at timestamptz, raw_user_meta_data jsonb default '{}');
    create function auth.uid() returns uuid language sql stable as $$
      select nullif(current_setting('request.jwt.claim.sub', true), '')::uuid
    $$;
    grant usage on schema public, auth to anon, authenticated;
    grant execute on function auth.uid() to anon, authenticated;
  `);
  const dir = new URL('../supabase/migrations/', import.meta.url);
  for (const file of (await readdir(dir)).filter(f => f.endsWith('_agency_foundation.sql')).sort()) {
    await db.exec(await readFile(new URL(file, dir), 'utf8'));
  }
  for (const [name, id] of Object.entries(ids)) {
    await db.query<Record<string, any>>('insert into auth.users (id, email, email_confirmed_at, raw_user_meta_data) values ($1,$2,$3,$4)', [
      id, `${name}@example.com`, name === 'unconfirmed' ? null : new Date(),
      { full_name: name, role: 'Dono', agency_id: ids.owner },
    ]);
  }
  agencyId = await asUser(ids.owner, () => rpc('create_agency', ['Imobiliária Vanessa']));
  otherAgencyId = await asUser(ids.outsider, () => rpc('create_agency', ['Outra imobiliária']));
});
after(async () => { await db.close(); });

test('owner is assigned atomically; signup metadata grants no permissions', async () => {
  const { rows } = await db.query<{ role: string }>('select role from public.agency_members where user_id = $1', [ids.owner]);
  assert.equal(rows[0].role, 'Dono');
  const worker = await db.query<Record<string, any>>('select agency_id from public.profiles where id = $1', [ids.worker]);
  assert.equal(worker.rows[0].agency_id, null);
  assert.equal((await db.query<Record<string, any>>('select * from public.agency_members where user_id=$1', [ids.worker])).rows.length, 0);
});

test('anon cannot read private tables or call administrative RPCs', async () => {
  for (const table of ['profiles', 'agencies', 'agency_members', 'agency_invitations']) {
    await assert.rejects(asUser(null, () => db.query<Record<string, any>>(`select * from public.${table}`)), /permission denied/);
  }
  await assert.rejects(asUser(null, () => rpc('create_agency', ['Attack'])), /permission denied/);
});

test('different agencies cannot read or modify each other', async () => {
  await asUser(ids.outsider, async () => {
    assert.equal((await db.query<Record<string, any>>('select * from public.agencies where id=$1', [agencyId])).rows.length, 0);
    assert.equal((await db.query<Record<string, any>>('select * from public.profiles where id=$1', [ids.owner])).rows.length, 0);
    assert.equal((await db.query<Record<string, any>>('select * from public.agency_members where agency_id=$1', [agencyId])).rows.length, 0);
    assert.equal((await db.query<Record<string, any>>('update public.agencies set nome=$1 where id=$2 returning id', ['Attack', agencyId])).rows.length, 0);
  });
});

test('profiles cannot change membership, ownership or insert privileged records', async () => {
  await asUser(ids.worker, async () => {
    await assert.rejects(db.query<Record<string, any>>('update public.profiles set agency_id=$1 where id=$2', [agencyId, ids.worker]), /permission denied/);
    await assert.rejects(db.query<Record<string, any>>('insert into public.agency_members (agency_id,user_id,role) values ($1,$2,$3)', [agencyId, ids.worker, 'Dono']), /permission denied/);
    await assert.rejects(db.query<Record<string, any>>('update public.agencies set created_by=$1 where id=$2', [ids.worker, agencyId]), /permission denied/);
    assert.equal((await db.query<Record<string, any>>('update public.profiles set full_name=$1 where id=$2 returning id', ['Worker edited', ids.worker])).rows.length, 1);
    assert.equal((await db.query<Record<string, any>>('update public.profiles set full_name=$1 where id=$2 returning id', ['Attack', ids.owner])).rows.length, 0);
  });
});

test('only the recipient accepts an invitation and role is preserved', async () => {
  const id = await invite('worker', 'Colaborador');
  await assert.rejects(asUser(ids.partner, () => rpc('respond_agency_invitation', [id, true])), /Convite/);
  await asUser(ids.worker, async () => {
    assert.equal((await db.query<Record<string, any>>('select * from public.agency_invitations where id=$1', [id])).rows.length, 1);
    await rpc('respond_agency_invitation', [id, true]);
    assert.equal((await db.query<Record<string, any>>('select role from public.agency_members where user_id=$1', [ids.worker])).rows[0].role, 'Colaborador');
    assert.equal((await db.query<Record<string, any>>('select agency_id from public.profiles where id=$1', [ids.worker])).rows[0].agency_id, agencyId);
    await assert.rejects(rpc('respond_agency_invitation', [id, true]), /Convite/);
  });
});

test('collaborator cannot invite, remove owner, cancel invites or create another agency', async () => {
  await asUser(ids.worker, async () => {
    await assert.rejects(rpc('invite_agency_member', [agencyId, 'attacker@example.com', 'Colaborador']), /propriet/);
    await assert.rejects(rpc('remove_agency_member', [agencyId, ids.owner]), /propriet/);
    await assert.rejects(rpc('create_agency', ['Attack']), /vínculo/);
  });
  await assert.rejects(asUser(ids.owner, () => rpc('invite_agency_member', [agencyId, 'attacker@example.com', 'Dono'])), /Papel/);
});

test('partner has restricted membership and cannot read full team profiles', async () => {
  const id = await invite('partner', 'Parceiro');
  await asUser(ids.partner, () => rpc('respond_agency_invitation', [id, true]));
  await asUser(ids.partner, async () => {
    const profiles = await db.query<Record<string, any>>('select id from public.profiles');
    assert.deepEqual(profiles.rows.map(r => r.id), [ids.partner]);
    assert.equal((await db.query<Record<string, any>>('select role from public.agency_members')).rows[0].role, 'Parceiro');
    await assert.rejects(rpc('invite_agency_member', [agencyId, 'attacker@example.com', 'Parceiro']), /propriet/);
  });
});

test('unconfirmed accounts, expired, declined and cancelled invitations cannot join', async () => {
  let id = await invite('unconfirmed', 'Colaborador');
  await assert.rejects(asUser(ids.unconfirmed, () => rpc('respond_agency_invitation', [id, true])), /confirme|Confirme/);
  await db.query<Record<string, any>>('update auth.users set email_confirmed_at=now() where id=$1', [ids.unconfirmed]);
  await db.query<Record<string, any>>("update public.agency_invitations set expires_at=now()-interval '1 day' where id=$1", [id]);
  await assert.rejects(asUser(ids.unconfirmed, () => rpc('respond_agency_invitation', [id, true])), /Convite/);
  id = await invite('unconfirmed', 'Colaborador');
  await asUser(ids.unconfirmed, () => rpc('respond_agency_invitation', [id, false]));
  await assert.rejects(asUser(ids.unconfirmed, () => rpc('respond_agency_invitation', [id, true])), /Convite/);
  id = await invite('unconfirmed', 'Parceiro');
  await asUser(ids.owner, () => rpc('cancel_agency_invitation', [id]));
  await assert.rejects(asUser(ids.unconfirmed, () => rpc('respond_agency_invitation', [id, true])), /Convite/);
});

test('removal revokes team access immediately; owner cannot leave', async () => {
  await assert.rejects(asUser(ids.owner, () => rpc('remove_agency_member', [agencyId, ids.owner])), /propriet/);
  await asUser(ids.owner, () => rpc('remove_agency_member', [agencyId, ids.worker]));
  await asUser(ids.worker, async () => {
    assert.equal((await db.query<Record<string, any>>('select * from public.agencies where id=$1', [agencyId])).rows.length, 0);
    assert.equal((await db.query<Record<string, any>>('select * from public.profiles where id=$1', [ids.owner])).rows.length, 0);
    assert.equal((await db.query<Record<string, any>>('select agency_id from public.profiles where id=$1', [ids.worker])).rows[0].agency_id, null);
  });
  assert.equal((await db.query<Record<string, any>>('select * from public.agencies where id=$1', [otherAgencyId])).rows.length, 1);
});

test('authenticated cannot bypass RLS using TRUNCATE or trigger management', async () => {
  await asUser(ids.owner, async () => {
    await assert.rejects(db.exec('truncate public.agency_members'), /permission denied/);
    await assert.rejects(db.exec('alter table public.profiles disable row level security'), /owner/);
  });
});

test('removal fails closed when portfolio tables exist before transfer migration', async () => {
  await db.exec('create table public.clients (id uuid primary key)');
  await assert.rejects(asUser(ids.owner, () => rpc('remove_agency_member', [agencyId, ids.partner])), /transferência/);
  assert.equal((await db.query<Record<string, any>>('select role from public.agency_members where user_id=$1', [ids.partner])).rows[0].role, 'Parceiro');
  assert.equal((await db.query<Record<string, any>>('select agency_id from public.profiles where id=$1', [ids.partner])).rows[0].agency_id, agencyId);
});
