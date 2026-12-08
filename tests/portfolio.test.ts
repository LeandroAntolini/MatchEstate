import { before, after, test } from 'node:test';
import assert from 'node:assert/strict';
import { createDatabase } from './helpers/database';

let db: Awaited<ReturnType<typeof createDatabase>>;
const owner='10000000-0000-0000-0000-000000000001', worker='10000000-0000-0000-0000-000000000002';
const partner='10000000-0000-0000-0000-000000000003', outsider='10000000-0000-0000-0000-000000000004';
let agency: string, otherAgency: string, client: string, property: string, privateClient: string;
async function as<T>(id: string | null, run:()=>Promise<T>) {
  await db.exec('set role '+(id?'authenticated':'anon'));
  await db.query("select set_config('request.jwt.claim.sub',$1,false)",[id??'']);
  try { return await run(); } finally { await db.exec('reset role'); }
}
const q=(sql:string, params:unknown[]=[])=>db.query<Record<string,any>>(sql,params);
async function rpc(name:string,args:unknown[]=[]){return (await q(`select public.${name}(${args.map((_,i)=>'$'+(i+1)).join(',')}) as result`,args)).rows[0].result;}
before(async()=>{
  db=await createDatabase();
  for(const [id,email] of [[owner,'owner'],[worker,'worker'],[partner,'partner'],[outsider,'outsider']])
    await q('insert into auth.users(id,email,email_confirmed_at) values($1,$2,now())',[id,email+'@example.invalid']);
  agency=await as(owner,()=>rpc('create_agency',['Vanessa']));
  otherAgency=await as(outsider,()=>rpc('create_agency',['Outra imobiliária']));
  for(const [id,email,role] of [[worker,'worker','Colaborador'],[partner,'partner','Parceiro']]) {
    const invite=await as(owner,()=>rpc('invite_agency_member',[agency,email+'@example.invalid',role]));
    await as(id,()=>rpc('respond_agency_invitation',[invite,true]));
  }
  await as(worker,async()=>{
    client=(await q("insert into public.clients(nome,telefone) values('Cliente compartilhado','27999999999') returning id")).rows[0].id;
    property=(await q("insert into public.properties(titulo,preco) values('Apartamento',500000) returning id")).rows[0].id;
    privateClient=(await q("insert into public.clients(nome,telefone,visibilidade) values('Pessoal','27999999999','Privado') returning id")).rows[0].id;
  });
});
after(async()=>{await db?.close();});

test('portfolio is isolated by agency and private records by responsible broker',async()=>{
  await as(owner,async()=>{
    assert.equal((await q('select * from public.clients where id=$1',[client])).rows.length,1);
    assert.equal((await q('select * from public.clients where id=$1',[privateClient])).rows.length,0);
  });
  for(const id of [partner,outsider,null]) await as(id,async()=>{
    const result=await q('select * from public.clients');
    assert.equal(result.rows.length,0);
    assert.equal((await q('select * from public.properties')).rows.length,0);
  });
});
test('cannot forge ownership, agency, or insert into another agency',async()=>{
  await as(worker,async()=>{
    await assert.rejects(q('update public.clients set corretor_id=$1 where id=$2',[owner,client]),/permission denied/);
    await assert.rejects(q('update public.properties set agency_id=$1 where id=$2',[otherAgency,property]),/permission denied/);
    await assert.rejects(q("insert into public.clients(nome,agency_id) values('Attack',$1)",[otherAgency]),/row-level security/);
  });
  await as(partner,()=>assert.rejects(q("insert into public.clients(nome) values('Attack')"),/row-level security/));
});
test('history and matches cannot expose records from another agency',async()=>{
  await as(worker,async()=>{
    await q("insert into public.client_evolution(client_id,descricao) values($1,'Ligação realizada')",[client]);
    await q("insert into public.matches(client_id,property_id,score) values($1,$2,90)",[client,property]);
  });
  await as(outsider,async()=>{
    assert.equal((await q('select * from public.client_evolution')).rows.length,0);
    assert.equal((await q('select * from public.matches')).rows.length,0);
    await assert.rejects(q("insert into public.client_evolution(client_id,descricao) values($1,'Attack')",[client]),/row-level security/);
  });
});
test('explicit partner sharing grants read only and can be revoked',async()=>{
  await as(owner,()=>rpc('share_record',['client',client,partner,true]));
  await as(partner,async()=>{
    assert.equal((await q('select * from public.clients where id=$1',[client])).rows.length,1);
    assert.equal((await q('select * from public.client_evolution')).rows.length,0,'history is not shared with external partners');
    assert.equal((await q("update public.clients set nome='Attack' where id=$1 returning id",[client])).rows.length,0);
    await assert.rejects(rpc('share_record',['client',client,outsider,true]),/permissão/);
  });
  await as(owner,()=>rpc('share_record',['client',client,partner,false]));
  await as(partner,async()=>assert.equal((await q('select * from public.clients')).rows.length,0));
});
test('private buckets protect known media paths and reject forged paths',async()=>{
  const path=property+'/20000000-0000-0000-0000-000000000001.jpg';
  await as(worker,()=>q("insert into storage.objects(bucket_id,name) values('property-media',$1)",[path]));
  for(const id of [outsider,partner,null]) await as(id,async()=>assert.equal((await q('select * from storage.objects where name=$1',[path])).rows.length,0));
  await as(owner,()=>rpc('share_record',['property',property,partner,true]));
  await as(partner,async()=>{
    assert.equal((await q('select * from storage.objects where name=$1',[path])).rows.length,0,'partner cannot read old or unfinished media outside the gallery');
  });
  await as(worker,()=>q('update public.properties set fotos=$1,foto_principal=$2 where id=$3',[[path],path,property]));
  await as(partner,async()=>{
    assert.equal((await q('select * from storage.objects where name=$1',[path])).rows.length,1);
    await assert.rejects(q("insert into storage.objects(bucket_id,name) values('property-media',$1)",[property+'/20000000-0000-0000-0000-000000000002.jpg']),/row-level security/);
  });
  await as(worker,()=>assert.rejects(q("insert into storage.objects(bucket_id,name) values('property-media','not-a-uuid/attack.jpg')"),/row-level security/));
  assert.equal((await q("select public from storage.buckets where id in ('property-media','client-documents')")).rows.every(r=>r.public===false),true);
});
test('photos cannot be stored as Base64 or linked to another property',async()=>{
  await as(worker,async()=>{
    await assert.rejects(q('update public.properties set fotos=$1 where id=$2',[['data:image/jpeg;base64,abc'],property]),/constraint/);
    await assert.rejects(q('update public.properties set fotos=$1 where id=$2',[[otherAgency+'/fake.jpg'],property]),/constraint/);
  });
});
test('optimistic version prevents a stale editor from replacing a newer gallery',async()=>{
  await as(worker,async()=>{
    const version=(await q('select version from public.properties where id=$1',[property])).rows[0].version;
    assert.equal((await q("update public.properties set titulo='First editor' where id=$1 and version=$2 returning version",[property,version])).rows[0].version,version+1);
    assert.equal((await q("update public.properties set titulo='Stale editor' where id=$1 and version=$2 returning version",[property,version])).rows.length,0);
  });
});
test('only responsible broker or owner can transfer a client to internal team',async()=>{
  await as(partner,()=>assert.rejects(rpc('transfer_client',[client,partner]),/permissão/));
  await as(owner,()=>assert.rejects(rpc('transfer_client',[client,outsider]),/equipe/));
  await as(owner,()=>rpc('transfer_client',[client,owner]));
  assert.equal((await q('select corretor_id from public.clients where id=$1',[client])).rows[0].corretor_id,owner);
});
test('removing a broker transfers agency records atomically and preserves private records',async()=>{
  await as(owner,()=>rpc('remove_agency_member',[agency,worker]));
  assert.equal((await q('select corretor_id from public.properties where id=$1',[property])).rows[0].corretor_id,owner);
  const row=(await q('select * from public.clients where id=$1',[privateClient])).rows[0];
  assert.equal(row.corretor_id,worker);
  assert.equal(row.agency_id,null);
  await as(worker,async()=>{
    assert.equal((await q('select * from public.properties')).rows.length,0);
    assert.equal((await q('select * from public.clients')).rows.length,1);
    assert.equal((await q('select * from storage.objects')).rows.length,0);
  });
  await as(owner,()=>rpc('remove_agency_member',[agency,partner]));
  await as(partner,async()=>assert.equal((await q('select * from storage.objects')).rows.length,0));
});
