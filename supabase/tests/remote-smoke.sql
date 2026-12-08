-- Development smoke test. All synthetic rows are rolled back; no emails sent.
begin;
do $test$
declare
  u_owner uuid:=gen_random_uuid(); u_worker uuid:=gen_random_uuid();
  u_partner uuid:=gen_random_uuid(); u_other uuid:=gen_random_uuid();
  a uuid; other_a uuid; c uuid; p uuid; private_c uuid; invitation uuid; denied boolean;
begin
  insert into auth.users(id,email,email_confirmed_at,raw_user_meta_data,aud,role,created_at,updated_at) values
    (u_owner,u_owner||'@example.invalid',now(),'{"full_name":"Smoke owner"}','authenticated','authenticated',now(),now()),
    (u_worker,u_worker||'@example.invalid',now(),'{"full_name":"Smoke worker"}','authenticated','authenticated',now(),now()),
    (u_partner,u_partner||'@example.invalid',now(),'{"full_name":"Smoke partner"}','authenticated','authenticated',now(),now()),
    (u_other,u_other||'@example.invalid',now(),'{"full_name":"Smoke outsider"}','authenticated','authenticated',now(),now());
  execute 'set local role authenticated';
  perform set_config('request.jwt.claim.sub',u_owner::text,true);
  a:=public.create_agency('Smoke agency');
  invitation:=public.invite_agency_member(a,u_worker||'@example.invalid','Colaborador');
  perform set_config('request.jwt.claim.sub',u_worker::text,true);
  perform public.respond_agency_invitation(invitation,true);
  insert into public.clients(nome) values('Shared smoke client') returning id into c;
  insert into public.clients(nome,visibilidade) values('Private smoke client','Privado') returning id into private_c;
  insert into public.properties(titulo,preco) values('Smoke property',100) returning id into p;
  insert into public.client_evolution(client_id,descricao) values(c,'Smoke contact');
  if (select ultimo_contato from public.clients where id=c) is null then raise exception 'Contact trigger failed'; end if;
  perform set_config('request.jwt.claim.sub',u_other::text,true);
  other_a:=public.create_agency('Other smoke agency');
  if exists(select 1 from public.clients) or exists(select 1 from public.properties) or exists(select 1 from public.client_evolution) then raise exception 'Cross-agency leak'; end if;
  denied:=false;
  begin update public.clients set corretor_id=u_other where id=c; exception when insufficient_privilege then denied:=true; end;
  if not denied then raise exception 'Ownership update unexpectedly allowed'; end if;
  perform set_config('request.jwt.claim.sub',u_owner::text,true);
  if exists(select 1 from public.clients where id=private_c) then raise exception 'Private client leak'; end if;
  invitation:=public.invite_agency_member(a,u_partner||'@example.invalid','Parceiro');
  perform set_config('request.jwt.claim.sub',u_partner::text,true);
  perform public.respond_agency_invitation(invitation,true);
  if exists(select 1 from public.clients) then raise exception 'Implicit partner access'; end if;
  perform set_config('request.jwt.claim.sub',u_owner::text,true);
  perform public.share_record('client',c,u_partner,true);
  perform set_config('request.jwt.claim.sub',u_partner::text,true);
  if not exists(select 1 from public.clients where id=c) then raise exception 'Explicit sharing failed'; end if;
  if exists(select 1 from public.client_evolution) then raise exception 'History shared with partner'; end if;
  perform set_config('request.jwt.claim.sub',u_owner::text,true);
  perform public.share_record('client',c,u_partner,false);
  perform public.remove_agency_member(a,u_worker);
  if not exists(select 1 from public.properties where id=p and corretor_id=u_owner) then raise exception 'Portfolio transfer failed'; end if;
  perform set_config('request.jwt.claim.sub',u_worker::text,true);
  if exists(select 1 from public.properties) then raise exception 'Removed member access'; end if;
  if not exists(select 1 from public.clients where id=private_c and agency_id is null) then raise exception 'Private portfolio not preserved'; end if;
  execute 'reset role';
end;
$test$;
rollback;
select 'PASS: real Auth trigger, RLS, invitations, partner access, contact history and portfolio transfer; all test data rolled back' as smoke_test;
