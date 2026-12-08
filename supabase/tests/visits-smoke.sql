-- Synthetic Auth, CRM and visit records are fully rolled back. No emails.
begin;
do $test$
declare
  actor uuid:=gen_random_uuid(); outsider uuid:=gen_random_uuid(); a uuid;
  c uuid; p uuid; secret_p uuid; v uuid:=gen_random_uuid(); denied boolean:=false;
begin
  insert into auth.users(id,email,email_confirmed_at,raw_user_meta_data,aud,role,created_at,updated_at)
  values(actor,actor||'@example.invalid',now(),'{}','authenticated','authenticated',now(),now()),
        (outsider,outsider||'@example.invalid',now(),'{}','authenticated','authenticated',now(),now());
  execute 'set local role authenticated';
  perform set_config('request.jwt.claim.sub',actor::text,true);
  a:=public.create_agency('Visits smoke');
  insert into public.clients(nome) values('Smoke client') returning id into c;
  insert into public.properties(titulo) values('Smoke property') returning id into p;
  insert into public.properties(titulo,visibilidade) values('Secret title','Privado') returning id into secret_p;
  perform public.save_client_visit(v,c,p,'2026-12-10T12:00:00Z','Agendada','','',0);
  perform public.save_client_visit(v,c,p,'2026-12-10T12:00:00Z','Agendada','','',0);
  if (select count(*) from public.client_evolution where client_id=c)<>1 then raise exception 'Schedule retry duplicated history'; end if;
  if (select ultimo_contato from public.clients where id=c) is not null then raise exception 'Visit counted as manual contact'; end if;
  perform public.save_client_visit(v,c,p,'2026-12-10T12:00:00Z','Realizada','Gostou','Smoke result',1);
  if not exists(select 1 from public.client_visits where id=v and version=2 and outcome='Gostou') then raise exception 'Result failed'; end if;
  begin perform public.save_client_visit(v,c,p,'2026-12-10T12:00:00Z','Cancelada','','',1); exception when others then denied:=true; end;
  if not denied then raise exception 'Stale write allowed'; end if;
  denied:=false;
  begin perform public.save_client_visit(gen_random_uuid(),c,secret_p,'2026-12-10T12:00:00Z','Agendada','','',0); exception when others then denied:=true; end;
  if not denied then raise exception 'Private property title could leak'; end if;
  perform set_config('request.jwt.claim.sub',outsider::text,true);
  if exists(select 1 from public.client_visits where id=v) then raise exception 'Visit leaked'; end if;
  insert into public.clients(nome,visibilidade) values('Standalone intake','Privado');
  if not exists(select 1 from public.clients where corretor_id=outsider and nome='Standalone intake') then raise exception 'Personal intake failed'; end if;
  execute 'reset role';
end;
$test$;
rollback;
select 'PASS: visits, results, retry, version, scope and contact semantics; fixtures rolled back' as smoke_test;
