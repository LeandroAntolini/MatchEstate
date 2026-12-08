begin;

create table public.client_followups (
  client_id uuid primary key references public.clients(id) on delete cascade,
  action text not null default '' check(length(action)<=500),
  due_on date,
  version integer not null default 1,
  updated_at timestamptz not null default now(),
  updated_by uuid not null references public.profiles(id) default auth.uid(),
  check((action='' and due_on is null) or (length(trim(action)) between 1 and 500 and due_on is not null))
);
create index followups_due_idx on public.client_followups(due_on) where due_on is not null;
create index followups_author_idx on public.client_followups(updated_by);
alter table public.client_followups enable row level security;
revoke all on public.client_followups from public,anon,authenticated;
grant select on public.client_followups to authenticated;
grant insert(client_id,action,due_on),update(action,due_on) on public.client_followups to authenticated;
grant all on public.client_followups to service_role;
create policy followups_read on public.client_followups for select to authenticated using(private.record_access('client',client_id,true));
create policy followups_insert on public.client_followups for insert to authenticated with check(private.record_access('client',client_id,true));
create policy followups_update on public.client_followups for update to authenticated using(private.record_access('client',client_id,true)) with check(private.record_access('client',client_id,true));
create function private.version_client_followup() returns trigger language plpgsql set search_path='' as $$
begin new.version:=old.version+1; new.updated_at:=now(); new.updated_by:=auth.uid(); return new; end;
$$;
revoke all on function private.version_client_followup() from public,anon,authenticated;
create trigger followup_version before update on public.client_followups for each row execute function private.version_client_followup();

create function public.save_client_followup(p_client_id uuid,p_action text,p_due_on date,p_expected_version integer)
returns void language plpgsql security invoker set search_path='' as $$
declare v_version integer;
begin
  if not private.record_access('client',p_client_id,true) then raise exception 'Sem permissão para este cliente'; end if;
  -- Same client lock serializes initial inserts and competing contact requests.
  perform id from public.clients where id=p_client_id for update;
  if not found then raise exception 'Cliente indisponível'; end if;
  if p_action is null or length(trim(p_action))>500 or (trim(p_action)<>'' and p_due_on is null) or (trim(p_action)='' and p_due_on is not null) then
    raise exception 'Preencha a próxima ação e a data, ou deixe ambos vazios';
  end if;
  select version into v_version from public.client_followups where client_id=p_client_id;
  if coalesce(v_version,0) is distinct from p_expected_version then raise exception 'A próxima ação foi alterada. Recarregue antes de salvar'; end if;
  if v_version is null then
    insert into public.client_followups(client_id,action,due_on) values(p_client_id,trim(p_action),p_due_on);
  else
    update public.client_followups set action=trim(p_action),due_on=p_due_on where client_id=p_client_id;
  end if;
end;
$$;

create function public.register_client_contact(p_client_id uuid,p_description text,p_next_action text,p_due_on date,p_expected_version integer,p_request_id uuid)
returns void language plpgsql security invoker set search_path='' as $$
declare v_existing public.client_evolution;
begin
  if not private.record_access('client',p_client_id,true) then raise exception 'Sem permissão para este cliente'; end if;
  if p_description is null or length(trim(p_description)) not between 1 and 5000 or p_request_id is null then raise exception 'Descreva o atendimento em até 5000 caracteres'; end if;
  perform id from public.clients where id=p_client_id for update;
  if not found then raise exception 'Cliente indisponível'; end if;
  select * into v_existing from public.client_evolution where id=p_request_id;
  if found then
    if v_existing.client_id=p_client_id and v_existing.corretor_id=auth.uid() and v_existing.descricao=trim(p_description) then return; end if;
    raise exception 'Requisição já utilizada. Reabra o atendimento';
  end if;
  if p_next_action is not null then
    perform public.save_client_followup(p_client_id,p_next_action,p_due_on,p_expected_version);
  elsif p_due_on is not null then raise exception 'Preencha a próxima ação para esta data';
  end if;
  insert into public.client_evolution(id,client_id,corretor_id,descricao) values(p_request_id,p_client_id,auth.uid(),trim(p_description));
end;
$$;

create function private.contact_phone(p_phone text) returns text language sql immutable set search_path='' as $$
  select case when length(n) in (12,13) and left(n,2)='55' then substring(n from 3) else n end
  from (select regexp_replace(coalesce(p_phone,''),'[^0-9]','','g') n) s
$$;
revoke all on function private.contact_phone(text) from public,anon,authenticated;
grant execute on function private.contact_phone(text) to authenticated;

create function public.find_duplicate_clients(p_phone text,p_email text,p_exclude_id uuid default null)
returns table(id uuid,nome text,status text) language sql stable security invoker set search_path='' as $$
  select c.id,c.nome,c.status from public.clients c
  where (p_exclude_id is null or c.id<>p_exclude_id)
    and private.record_access('client',c.id,true)
    and ((length(private.contact_phone(p_phone))>=10 and private.contact_phone(c.telefone)=private.contact_phone(p_phone))
      or (length(trim(coalesce(p_email,'')))>0 and lower(trim(c.email))=lower(trim(p_email))))
  order by c.nome,c.id limit 10
$$;
revoke all on function public.save_client_followup(uuid,text,date,integer),public.register_client_contact(uuid,text,text,date,integer,uuid),public.find_duplicate_clients(text,text,uuid) from public,anon,authenticated;
grant execute on function public.save_client_followup(uuid,text,date,integer),public.register_client_contact(uuid,text,text,date,integer,uuid),public.find_duplicate_clients(text,text,uuid) to authenticated;
-- Client removal is reversible in this stage; keep history and document paths.
revoke delete on public.clients from authenticated;
commit;
