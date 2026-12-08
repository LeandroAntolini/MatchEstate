import { before, after, test } from 'node:test';
import assert from 'node:assert/strict';
import { createDatabase } from './helpers/database';
let db: Awaited<ReturnType<typeof createDatabase>>;
const owner='60000000-0000-0000-0000-000000000001',worker='60000000-0000-0000-0000-000000000002',partner='60000000-0000-0000-0000-000000000003',other='60000000-0000-0000-0000-000000000004';
const visit='61000000-0000-0000-0000-000000000001',privateVisit='61000000-0000-0000-0000-000000000002';
let agency:string,client:string,property:string,privateClient:string,privateProperty:string;
const q=(sql:string,args:unknown[]=[])=>db.query<Record<string,any>>(sql,args);
async function as<T>(id:string|null,run:()=>Promise<T>){await db.exec('set role '+(id?'authenticated':'anon'));await q("select set_config('request.jwt.claim.sub',$1,false)",[id??'']);try{return await run();}finally{await db.exec('reset role');}}
const save=(id:string,c:string,p:string,status='Agendada',outcome='',notes='',version=0,date='2026-12-09T12:00:00Z')=>q('select public.save_client_visit($1,$2,$3,$4,$5,$6,$7,$8)',[id,c,p,date,status,outcome,notes,version]);
before(async()=>{
  db=await createDatabase();
  for(const [id,email] of [[owner,'owner'],[worker,'worker'],[partner,'partner'],[other,'other']])await q('insert into auth.users(id,email,email_confirmed_at) values($1,$2,now())',[id,email+'@example.invalid']);
  agency=await as(owner,async()=>(await q("select public.create_agency('Visits') id")).rows[0].id);
  for(const [id,email,role] of [[worker,'worker','Colaborador'],[partner,'partner','Parceiro']]){
    const inv=await as(owner,async()=>(await q('select public.invite_agency_member($1,$2,$3) id',[agency,email+'@example.invalid',role])).rows[0].id);
    await as(id,()=>q('select public.respond_agency_invitation($1,true)',[inv]));
  }
  await as(worker,async()=>{
    client=(await q("insert into public.clients(nome) values('Agency client') returning id")).rows[0].id;
    privateClient=(await q("insert into public.clients(nome,visibilidade) values('Private client','Privado') returning id")).rows[0].id;
    property=(await q("insert into public.properties(titulo) values('Agency property') returning id")).rows[0].id;
    privateProperty=(await q("insert into public.properties(titulo,visibilidade) values('Secret title','Privado') returning id")).rows[0].id;
  });
});
after(async()=>{await db?.close();});
test('scheduling creates exactly one visit/history event and does not pretend a contact happened',async()=>{
  await as(worker,async()=>{
    await save(visit,client,property);await save(visit,client,property);
    assert.equal((await q('select count(*)::int n from public.client_visits')).rows[0].n,1);
    const log=(await q('select * from public.client_evolution where client_id=$1',[client])).rows;
    assert.equal(log.length,1);assert.equal(log[0].tipo,'Visita');assert.match(log[0].descricao,/09\/12\/2026 09:00/);
    assert.equal((await q('select ultimo_contato from public.clients where id=$1',[client])).rows[0].ultimo_contato,null);
  });
});
test('visit results are atomic, versioned and safe to retry; stale edits cannot replace newer data',async()=>{
  await as(worker,async()=>{
    await save(visit,client,property,'Realizada','Gostou','Quer outra visita',1);
    await save(visit,client,property,'Realizada','Gostou','Quer outra visita',1);
    assert.equal((await q('select version from public.client_visits where id=$1',[visit])).rows[0].version,2);
    await assert.rejects(save(visit,client,property,'Cancelada','','',1),/alterad|recarreg/i);
    const history=(await q('select * from public.client_evolution where client_id=$1',[client])).rows;
    assert.equal(history.length,2);assert.ok(history.some(x=>x.descricao.includes('Gostou')));
    await assert.rejects(q("update public.client_evolution set descricao='Forged' where id=$1 returning id",[history[0].id]).then(r=>{if(!r.rows.length)throw Error('Protected');}),/Protected/);
  });
});
test('agency history cannot leak a private property; private visits remain private',async()=>{
  await as(worker,async()=>{
    await assert.rejects(save('61000000-0000-0000-0000-000000000003',client,privateProperty),/imóvel|compartilhad/i);
    await save(privateVisit,privateClient,privateProperty);
  });
  await as(owner,async()=>{
    assert.equal((await q('select id from public.client_visits where id=$1',[privateVisit])).rows.length,0);
    assert.equal((await q('select id from public.client_visits where id=$1',[visit])).rows.length,1);
    assert.equal((await q("select descricao from public.client_evolution where descricao like '%Secret title%'")).rows.length,0);
  });
});
test('partners and outsiders cannot access visits even with explicit read-only sharing',async()=>{
  await as(owner,async()=>{await q("select public.share_record('client',$1,$2,true)",[client,partner]);await q("select public.share_record('property',$1,$2,true)",[property,partner]);});
  for(const id of [partner,other])await as(id,async()=>{
    assert.equal((await q('select id from public.client_visits')).rows.length,0);
    await assert.rejects(save(visit,client,property),/permiss|acesso/i);
  });
  await assert.rejects(as(null,()=>save(visit,client,property)),/permission denied/);
});
test('only controlled commands write visits; invalid result, link replacement and archived clients fail',async()=>{
  await as(worker,async()=>{
    await assert.rejects(q('delete from public.client_visits where id=$1',[visit]),/permission denied/);
    await assert.rejects(q("update public.client_visits set status='Cancelada' where id=$1",[visit]),/permission denied/);
    await assert.rejects(save(visit,client,property,'Realizada','','',2),/resultado/i);
    await assert.rejects(save(visit,privateClient,privateProperty,'Agendada','','',2),/vínculo|vinculo/i);
    await q("update public.clients set status='Inativo' where id=$1",[client]);
    await assert.rejects(save('61000000-0000-0000-0000-000000000004',client,property),/arquivad/i);
    await q("update public.clients set status='Ativo' where id=$1",[client]);
  });
});
test('standalone brokers and partners can create personal clients without publishing to internal agency',async()=>{
  for(const id of [other,partner])await as(id,async()=>{
    const personal=(await q("insert into public.clients(nome,visibilidade) values('Personal intake','Privado') returning id")).rows[0].id;
    assert.equal((await q('select id from public.clients where id=$1',[personal])).rows.length,1);
    await assert.rejects(q("update public.clients set visibilidade='Agencia' where id=$1",[personal]),/row-level security|check constraint/);
    await assert.rejects(q("insert into public.clients(nome,visibilidade,corretor_id) values('Forged','Privado',$1)",[worker]),/row-level security/);
    if(id===other)await assert.rejects(q("insert into public.clients(nome,visibilidade,agency_id) values('Wrong agency','Privado',$1)",[agency]),/row-level security/);
  });
});
test('promoting a personal client never exposes the linked private property title through history',async()=>{
  let promoted:string;
  await as(worker,async()=>{
    promoted=(await q("insert into public.clients(nome,visibilidade) values('Promoted later','Privado') returning id")).rows[0].id;
    await save('61000000-0000-0000-0000-000000000005',promoted,privateProperty);
    await q("update public.clients set visibilidade='Agencia' where id=$1",[promoted]);
  });
  await as(owner,async()=>{
    assert.equal((await q('select id from public.properties where id=$1',[privateProperty])).rows.length,0);
    const log=(await q('select descricao from public.client_evolution where client_id=$1',[promoted])).rows;
    assert.equal(log.length,1);
    assert.doesNotMatch(log[0].descricao,/Secret title/);
  });
});
test('membership removal transfers access with the client while preserving private visits',async()=>{
  await as(owner,()=>q('select public.remove_agency_member($1,$2)',[agency,worker]));
  await as(worker,async()=>{
    assert.equal((await q('select id from public.client_visits where id=$1',[visit])).rows.length,0);
    assert.equal((await q('select id from public.client_visits where id=$1',[privateVisit])).rows.length,1);
  });
  await as(owner,async()=>assert.equal((await q('select id from public.client_visits where id=$1',[visit])).rows.length,1));
});
