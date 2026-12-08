import { before, after, test } from 'node:test';
import assert from 'node:assert/strict';
import { createDatabase } from './helpers/database';

let db: Awaited<ReturnType<typeof createDatabase>>;
const ids = { owner: '40000000-0000-0000-0000-000000000001', author: '40000000-0000-0000-0000-000000000002', colleague: '40000000-0000-0000-0000-000000000003', partner: '40000000-0000-0000-0000-000000000004', outsider: '40000000-0000-0000-0000-000000000005' };
let agency: string, otherAgency: string, personal: string, shared: string, property: string;
const q = (sql: string, args: unknown[] = []) => db.query<Record<string, any>>(sql, args);
async function as<T>(id: string | null, run: () => Promise<T>) {
  await db.exec('set role ' + (id ? 'authenticated' : 'anon'));
  await q("select set_config('request.jwt.claim.sub',$1,false)", [id ?? '']);
  try { return await run(); } finally { await db.exec('reset role'); }
}
before(async () => {
  db = await createDatabase();
  for (const [name, id] of Object.entries(ids)) await q('insert into auth.users(id,email,email_confirmed_at) values($1,$2,now())', [id, name + '@example.invalid']);
  agency = await as(ids.owner, async () => (await q("select public.create_agency('Vanessa') as id")).rows[0].id);
  otherAgency = await as(ids.outsider, async () => (await q("select public.create_agency('Other') as id")).rows[0].id);
  for (const name of ['author', 'colleague', 'partner'] as const) {
    const invitation = await as(ids.owner, async () => (await q('select public.invite_agency_member($1,$2,$3) as id', [agency, name + '@example.invalid', name === 'partner' ? 'Parceiro' : 'Colaborador'])).rows[0].id);
    await as(ids[name], () => q('select public.respond_agency_invitation($1,true)', [invitation]));
  }
  await as(ids.author, async () => {
    personal = (await q("insert into public.construction_companies(nome) values('Pessoal') returning id")).rows[0].id;
    shared = (await q("insert into public.construction_companies(nome,agency_id,visibilidade,materiais) values('Compartilhada',$1,'Agencia',$2) returning id", [agency, [{ titulo: 'Residencial X — tabela', url: 'https://drive.google.com/drive/folders/example' }]])).rows[0].id;
    property = (await q("insert into public.properties(titulo) values('Existing property') returning id")).rows[0].id;
  });
});
after(async () => { await db?.close(); });

test('personal directory belongs only to its author; agency directory is staff-only', async () => {
  await as(ids.owner, async () => {
    assert.equal((await q('select id from public.construction_companies where id=$1', [personal])).rows.length, 0);
    assert.equal((await q('select id from public.construction_companies where id=$1', [shared])).rows.length, 1);
  });
  await as(ids.colleague, async () => assert.equal((await q('select id from public.construction_companies')).rows.length, 1));
  for (const id of [ids.partner, ids.outsider]) await as(id, async () => assert.deepEqual((await q('select id from public.construction_companies')).rows, []));
  await assert.rejects(as(null, () => q('select id from public.construction_companies')), /permission denied/);
});
test('author and owner manage shared entries; colleague cannot edit or delete them', async () => {
  await as(ids.colleague, async () => {
    assert.equal((await q("update public.construction_companies set nome='Attack' where id=$1 returning id", [shared])).rows.length, 0);
    assert.equal((await q('delete from public.construction_companies where id=$1 returning id', [shared])).rows.length, 0);
  });
  await as(ids.owner, async () => assert.equal((await q("update public.construction_companies set observacoes='Material atualizado' where id=$1 returning id", [shared])).rows.length, 1));
});
test('cannot forge ownership or move a directory to another scope', async () => {
  await as(ids.author, async () => {
    await assert.rejects(q('update public.construction_companies set created_by=$1 where id=$2', [ids.owner, personal]), /permission denied/);
    await assert.rejects(q('update public.construction_companies set agency_id=$1 where id=$2', [otherAgency, shared]), /permission denied/);
    await assert.rejects(q("insert into public.construction_companies(nome,agency_id,visibilidade) values('Attack',$1,'Agencia')", [otherAgency]), /row-level security/);
  });
  await as(ids.partner, () => assert.rejects(q("insert into public.construction_companies(nome,agency_id,visibilidade) values('Attack',$1,'Agencia')", [agency]), /row-level security/));
});
test('database rejects unsafe links and malformed collections', async () => {
  await as(ids.author, async () => {
    for (const url of ['javascript:alert(1)', 'http://drive.google.com/example', 'data:text/html,hello', 'https://user:password@drive.google.com/file'])
      await assert.rejects(q('update public.construction_companies set materiais=$1 where id=$2', [[{ titulo: 'Material', url }], personal]), /constraint/);
    for (const materials of [{ url: 'https://drive.google.com' }, [{ titulo: '', url: 'https://drive.google.com' }], Array.from({ length: 31 }, () => ({ titulo: 'X', url: 'https://drive.google.com' }))])
      await assert.rejects(q('update public.construction_companies set materiais=$1 where id=$2', [materials, personal]), /constraint/);
  });
});
test('stale versions cannot replace a newer collection', async () => {
  await as(ids.author, async () => {
    const version = (await q('select version from public.construction_companies where id=$1', [personal])).rows[0].version;
    assert.equal((await q("update public.construction_companies set nome='Newer' where id=$1 and version=$2 returning version", [personal, version])).rows[0].version, version + 1);
    assert.equal((await q("update public.construction_companies set nome='Stale' where id=$1 and version=$2 returning id", [personal, version])).rows.length, 0);
  });
});
test('deleting a directory never deletes properties', async () => {
  await as(ids.author, async () => {
    const company = (await q("insert into public.construction_companies(nome) values('Disposable directory') returning id")).rows[0].id;
    await q('delete from public.construction_companies where id=$1', [company]);
    assert.equal((await q('select id from public.properties where id=$1', [property])).rows.length, 1);
  });
});
test('removed staff lose shared directory access and preserve their personal list', async () => {
  await as(ids.owner, () => q('select public.remove_agency_member($1,$2)', [agency, ids.author]));
  await as(ids.author, async () => {
    assert.equal((await q('select id from public.construction_companies where id=$1', [shared])).rows.length, 0);
    assert.equal((await q('select id from public.construction_companies where id=$1', [personal])).rows.length, 1);
  });
  await as(ids.owner, async () => assert.equal((await q("update public.construction_companies set nome='Still managed' where id=$1 returning id", [shared])).rows.length, 1));
});
