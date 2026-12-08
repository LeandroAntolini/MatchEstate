-- Synthetic users and directory entries are rolled back; no emails are sent.
begin;
do $test$
declare
  owner_id uuid := gen_random_uuid(); outsider_id uuid := gen_random_uuid();
  agency uuid; personal uuid; shared uuid; rejected boolean := false;
begin
  insert into auth.users(id,email,email_confirmed_at,raw_user_meta_data,aud,role,created_at,updated_at)
  values (owner_id,owner_id||'@example.invalid',now(),'{}','authenticated','authenticated',now(),now()),
         (outsider_id,outsider_id||'@example.invalid',now(),'{}','authenticated','authenticated',now(),now());
  execute 'set local role authenticated';
  perform set_config('request.jwt.claim.sub',owner_id::text,true);
  agency := public.create_agency('Directory smoke agency');
  insert into public.construction_companies(nome,materiais) values('Personal smoke','[{"titulo":"Tabela","url":"https://drive.google.com/drive/folders/example"}]') returning id into personal;
  insert into public.construction_companies(nome,visibilidade,agency_id) values('Shared smoke','Agencia',agency) returning id into shared;
  begin
    insert into public.construction_companies(nome,materiais) values('Unsafe','[{"titulo":"Unsafe","url":"javascript:alert(1)"}]');
  exception when check_violation then rejected := true;
  end;
  if not rejected then raise exception 'Unsafe URL accepted'; end if;
  update public.construction_companies set nome='Updated smoke' where id=shared and version=1;
  if not exists(select 1 from public.construction_companies where id=shared and version=2) then raise exception 'Version not incremented'; end if;
  perform set_config('request.jwt.claim.sub',outsider_id::text,true);
  if exists(select 1 from public.construction_companies where id in(personal,shared)) then raise exception 'Directory leaked'; end if;
  perform set_config('request.jwt.claim.sub',owner_id::text,true);
  delete from public.construction_companies where id=shared and version=2;
  if exists(select 1 from public.construction_companies where id=shared) then raise exception 'Delete failed'; end if;
  execute 'reset role';
end;
$test$;
rollback;
select 'PASS: directory CRUD, version, URL validation and isolation; fixtures rolled back' as smoke_test;
