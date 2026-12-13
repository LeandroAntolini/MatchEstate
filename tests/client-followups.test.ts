import { before, after, test } from 'node:test';
import assert from 'node:assert/strict';
import { createDatabase } from './helpers/database';
let db: Awaited<ReturnType<typeof createDatabase>>;
const owner='50000000-0000-0000-0000-000000000001',worker='50000000-0000-0000-0000-000000000002',partner='50000000-0000-0000-0000-000000000003',other='50000000-0000-0000-0000-000000000004';
let agency:string,client:string,personal:string;
const q=(sql:string,args:unknown[]=[])=>db.query<Record<string,any>>(sql,args);
async function as<T>(id:string|null,run:()=>Promise<T>){
  await db.exec('set role '+(id?'authenticated':'anon'));
  await q("select set_config('request.jwt.claim.sub',$1,false)",[id??'']);
  try{return await run();}finally{await db.exec('reset role');}
}
before(async()=>{
  db=await createDatabase();
  for(const [id,email] of [[owner,'owner'],[worker,'worker'],[partner,'partner'],[other,'other']])await q('insert into auth.users(id,email,email_confirmed_at) values($1,$2,now())',[id,email+'@example.invalid']);
  agency=await as(owner,async()=>(await q("select public.create_agency('Test') id")).rows[0].id);
  for(const [id,email,role] of [[worker,'worker','Colaborador'],[partner,'partner','Parceiro']]){
    const inv=await as(owner,async()=>(await q('select public.invite_agency_member($1,$2,$3) id',[agency,email+'@example.invalid',role])).rows[0].id);
    await as(id,()=>q('select public.respond_agency_invitation($1,true)',[inv]));
  }
  await as(worker,async()=>{
    client=(await q("insert into public.clients(nome,telefone,email) values('Ana','(27) 99999-1234','ANA@example.com') returning id")).rows[0].id;
    personal=(await q("insert into public.clients(nome,visibilidade,telefone) values('Private','Privado','27999991234') returning id")).rows[0].id;
  });
});
after(async()=>{await db?.close();});

test('contact and next action save atomically with retry-safe request ID',async()=>{
  await as(worker,async()=>{
    const request='51000000-0000-0000-0000-000000000001';
    const args=[client,'Gostou do imóvel','Enviar tabela','2026-12-09',1,request];
    await q('select public.register_client_contact($1,$2,$3,$4,$5,$6)',args);
    await q('select public.register_client_contact($1,$2,$3,$4,$5,$6)',args);
    assert.equal((await q('select * from public.client_evolution where id=$1',[request])).rows.length,1);
    assert.equal((await q('select version from public.client_followups where client_id=$1',[client])).rows[0].version,2);
    assert.ok((await q('select ultimo_contato from public.clients where id=$1',[client])).rows[0].ultimo_contato);
    const count=(await q('select count(*)::int n from public.client_evolution')).rows[0].n;
    await assert.rejects(q('select public.register_client_contact($1,$2,$3,$4,$5,$6)',[client,'Conflict','New','2026-12-10',1,'51000000-0000-0000-0000-000000000002']),/alterad|recarreg/i);
    assert.equal((await q('select count(*)::int n from public.client_evolution')).rows[0].n,count);
  });
});
test('private followups and internal tasks never leak to partners or other agencies',async()=>{
  await as(worker,()=>q('select public.save_client_followup($1,$2,$3,$4)',[personal,'Private task','2026-12-10',1]));
  await as(owner,async()=>{
    assert.equal((await q('select * from public.client_followups where client_id=$1',[personal])).rows.length,0);
    await q("select public.share_record('client',$1,$2,true)",[client,partner]);
    assert.equal((await q('select * from public.client_followups where client_id=$1',[client])).rows.length,1);
  });
  for(const id of [partner,other])await as(id,async()=>{
    assert.equal((await q('select * from public.client_followups')).rows.length,0);
    await assert.rejects(q('select public.save_client_followup($1,$2,$3,$4)',[client,'Attack','2026-12-10',1]),/permiss|acesso/i);
    assert.equal((await q('select * from public.find_duplicate_clients($1,$2,$3)',['27999991234','',null])).rows.length,0);
  });
  await assert.rejects(as(null,()=>q('select public.save_client_followup($1,$2,$3,$4)',[client,'Attack','2026-12-10',1])),/permission denied/);
});
test('version controls completion; completing never deletes the client or history',async()=>{
  await as(worker,async()=>{
    await assert.rejects(q('select public.save_client_followup($1,$2,$3,$4)',[client,'Incomplete',null,2]),/data|preench/i);
    await q('select public.save_client_followup($1,$2,$3,$4)',[client,'',null,2]);
    const row=(await q('select * from public.client_followups where client_id=$1',[client])).rows[0];
    assert.equal(row.action,'');assert.equal(row.version,3);assert.equal(row.due_on,null);
    await assert.rejects(q('select public.save_client_followup($1,$2,$3,$4)',[client,'Stale','2026-12-11',2]),/alterad|recarreg/i);
    assert.equal((await q('select id from public.clients where id=$1',[client])).rows.length,1);
    await assert.rejects(q('delete from public.client_followups where client_id=$1',[client]),/permission denied/);
  });
});
test('completing automatic followups advances through D0, D1, D3, D7 and D15',async()=>{
  await as(worker,async()=>{
    const sequenceClient=(await q("insert into public.clients(nome,telefone) values('Cadence sequence','27999990000') returning id")).rows[0].id;
    await q('select public.restart_client_followup_cadence($1)',[sequenceClient]);
    for (const [step,offset] of [[1,1],[2,3],[3,7],[4,15]] as const) {
      await q('select public.complete_client_followup($1)',[sequenceClient]);
      const row=(await q('select cadence_step,due_on,cadence_anchor,action from public.client_followups where client_id=$1',[sequenceClient])).rows[0];
      assert.equal(row.cadence_step,step);
      const anchor=row.cadence_anchor instanceof Date ? row.cadence_anchor.toISOString().slice(0,10) : String(row.cadence_anchor).slice(0,10);
      const due=row.due_on instanceof Date ? row.due_on.toISOString().slice(0,10) : String(row.due_on).slice(0,10);
      assert.equal(due,new Date(Date.parse(anchor+'T12:00:00Z')+offset*86_400_000).toISOString().slice(0,10));
      assert.match(row.action,new RegExp('D'+offset));
    }
    await q('select public.complete_client_followup($1)',[sequenceClient]);
    const completed=(await q('select cadence_step,due_on,completed_at from public.client_followups where client_id=$1',[sequenceClient])).rows[0];
    assert.equal(completed.cadence_step,5);
    assert.equal(completed.due_on,null);
    assert.ok(completed.completed_at);
  });
});
test('duplicate lookup normalizes Brazilian phone and email, excludes self and hidden records',async()=>{
  await as(owner,async()=>{
    const matches=(await q('select * from public.find_duplicate_clients($1,$2,$3)',['+55 27 99999-1234','',null])).rows;
    assert.deepEqual(matches.map(x=>x.id),[client]);
    assert.equal((await q('select * from public.find_duplicate_clients($1,$2,$3)',['','ana@EXAMPLE.com',client])).rows.length,0);
    assert.equal((await q('select * from public.find_duplicate_clients($1,$2,$3)',['',' ANA@example.com ',null])).rows.length,1);
    assert.equal((await q('select * from public.find_duplicate_clients($1,$2,$3)',['','',null])).rows.length,0);
  });
});
test('archive preserves history and followup; removed collaborator loses team task access',async()=>{
  await as(worker,async()=>{
    await assert.rejects(q('delete from public.clients where id=$1',[client]),/permission denied/);
    await q("update public.clients set status='Inativo' where id=$1",[client]);
    assert.equal((await q('select * from public.client_evolution where client_id=$1',[client])).rows.length,1);
    await q("update public.clients set status='Ativo' where id=$1",[client]);
  });
  await as(owner,()=>q('select public.remove_agency_member($1,$2)',[agency,worker]));
  await as(worker,async()=>{
    assert.equal((await q('select * from public.client_followups where client_id=$1',[client])).rows.length,0);
    assert.equal((await q('select * from public.client_followups where client_id=$1',[personal])).rows.length,1);
  });
});
