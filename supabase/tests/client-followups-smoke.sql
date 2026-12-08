-- Real Postgres verification; all synthetic rows are rolled back. No emails.
begin;
do $test$
declare
  owner_id uuid:=gen_random_uuid(); outsider_id uuid:=gen_random_uuid();
  a uuid; c uuid; request_id uuid:=gen_random_uuid(); denied boolean:=false;
begin
  insert into auth.users(id,email,email_confirmed_at,raw_user_meta_data,aud,role,created_at,updated_at)
  values (owner_id,owner_id||'@example.invalid',now(),'{}','authenticated','authenticated',now(),now()),
         (outsider_id,outsider_id||'@example.invalid',now(),'{}','authenticated','authenticated',now(),now());
  execute 'set local role authenticated';
  perform set_config('request.jwt.claim.sub',owner_id::text,true);
  a:=public.create_agency('Daily workflow smoke');
  insert into public.clients(nome,telefone,email) values('Smoke Ana','(27) 99999-1234','ana@example.invalid') returning id into c;
  perform public.register_client_contact(c,'Smoke contact','Enviar tabela','2026-12-10',0,request_id);
  perform public.register_client_contact(c,'Smoke contact','Enviar tabela','2026-12-10',0,request_id);
  if (select count(*) from public.client_evolution where client_id=c)<>1 then raise exception 'Retry duplicated contact'; end if;
  if not exists(select 1 from public.client_followups where client_id=c and version=1 and action='Enviar tabela') then raise exception 'Followup failed'; end if;
  if not exists(select 1 from public.find_duplicate_clients('+55 27 99999-1234','',null) where id=c) then raise exception 'Duplicate lookup failed'; end if;
  begin perform public.save_client_followup(c,'Stale','2026-12-11',0); exception when others then denied:=true; end;
  if not denied then raise exception 'Stale overwrite allowed'; end if;
  update public.clients set status='Inativo' where id=c;
  if not exists(select 1 from public.client_evolution where client_id=c) then raise exception 'Archive lost history'; end if;
  update public.clients set status='Ativo' where id=c;
  perform set_config('request.jwt.claim.sub',outsider_id::text,true);
  if exists(select 1 from public.client_followups where client_id=c) then raise exception 'Task leaked'; end if;
  if exists(select 1 from public.find_duplicate_clients('27999991234','',null)) then raise exception 'Duplicate lookup leaked'; end if;
  execute 'reset role';
end;
$test$;
rollback;
select 'PASS: contact retry, followup, stale write, duplicates, archive and isolation; all fixtures rolled back' as smoke_test;
