begin;

alter table public.client_followups
  add column cadence_step smallint,
  add column cadence_anchor date,
  add column is_automatic boolean not null default false,
  add column completed_at timestamptz;

alter table public.client_followups
  add constraint client_followups_cadence_step_check
  check (cadence_step is null or cadence_step between 0 and 5);

create or replace function private.version_client_followup()
returns trigger language plpgsql set search_path='' as $$
begin
  new.version:=old.version+1;
  new.updated_at:=now();
  new.updated_by:=coalesce(auth.uid(),new.updated_by,old.updated_by);
  return new;
end;
$$;

create table public.client_interactions (
  id uuid primary key,
  client_id uuid not null references public.clients(id) on delete cascade,
  created_by uuid not null references public.profiles(id),
  channel text not null check(channel in ('whatsapp')),
  template_key text not null check(length(template_key) between 1 and 80),
  message text not null check(length(message) between 1 and 3000),
  created_at timestamptz not null default now()
);
create index client_interactions_client_date_idx on public.client_interactions(client_id, created_at desc);
alter table public.client_interactions enable row level security;
revoke all on public.client_interactions from public, anon, authenticated;
grant select on public.client_interactions to authenticated;
grant all on public.client_interactions to service_role;
create policy client_interactions_read on public.client_interactions
  for select to authenticated using(private.record_access('client', client_id, true));

create table public.client_message_templates (
  broker_id uuid not null references public.profiles(id) on delete cascade,
  template_key text not null check(length(template_key) between 1 and 80),
  message text not null check(length(message) between 1 and 3000),
  updated_at timestamptz not null default now(),
  primary key(broker_id, template_key)
);
alter table public.client_message_templates enable row level security;
revoke all on public.client_message_templates from public, anon, authenticated;
grant select, insert, update on public.client_message_templates to authenticated;
grant all on public.client_message_templates to service_role;
create policy client_message_templates_read on public.client_message_templates
  for select to authenticated using(broker_id=(select auth.uid()));
create policy client_message_templates_insert on public.client_message_templates
  for insert to authenticated with check(broker_id=(select auth.uid()));
create policy client_message_templates_update on public.client_message_templates
  for update to authenticated using(broker_id=(select auth.uid())) with check(broker_id=(select auth.uid()));

create function private.start_client_followup_cadence(p_client_id uuid)
returns void language plpgsql security definer set search_path='' as $$
declare
  c public.clients;
  v_today date := (now() at time zone 'America/Sao_Paulo')::date;
begin
  select * into c from public.clients where id=p_client_id;
  if not found then return; end if;
  if c.status='Inativo' or c.funnel_stage in ('Venda Concluída','Perdido / Arquivado') then
    insert into public.client_followups(client_id,action,due_on,cadence_step,cadence_anchor,is_automatic,completed_at,updated_by)
      values(c.id,'',null,5,v_today,true,now(),c.corretor_id)
    on conflict(client_id) do update set action='',due_on=null,cadence_step=5,
      cadence_anchor=v_today,is_automatic=true,completed_at=now();
  else
    insert into public.client_followups(client_id,action,due_on,cadence_step,cadence_anchor,is_automatic,completed_at,updated_by)
      values(c.id,'Retorno automático · D0',v_today,0,v_today,true,null,c.corretor_id)
    on conflict(client_id) do update set action='Retorno automático · D0',due_on=v_today,
      cadence_step=0,cadence_anchor=v_today,is_automatic=true,completed_at=null;
  end if;
end;
$$;
revoke all on function private.start_client_followup_cadence(uuid) from public,anon,authenticated;

create function public.restart_client_followup_cadence(p_client_id uuid)
returns void language plpgsql security definer set search_path='' as $$
begin
  if auth.uid() is null or not private.record_access('client',p_client_id,true) then raise exception 'Sem permissão para este cliente'; end if;
  perform private.start_client_followup_cadence(p_client_id);
end;
$$;
revoke all on function public.restart_client_followup_cadence(uuid) from public,anon,authenticated;
grant execute on function public.restart_client_followup_cadence(uuid) to authenticated;

create function private.reset_client_followup_after_stage_change()
returns trigger language plpgsql security definer set search_path='' as $$
begin
  if tg_op='INSERT' or new.funnel_stage is distinct from old.funnel_stage or new.status is distinct from old.status then
    perform private.start_client_followup_cadence(new.id);
  end if;
  return new;
end;
$$;
revoke all on function private.reset_client_followup_after_stage_change() from public,anon,authenticated;
create trigger clients_followup_cadence
  after insert or update of funnel_stage,status on public.clients
  for each row execute function private.reset_client_followup_after_stage_change();

create or replace function private.save_client_followup(p_client_id uuid,p_action text,p_due_on date,p_expected_version integer)
returns void language plpgsql security definer set search_path='' as $$
declare v_version integer;
begin
  if not private.record_access('client',p_client_id,true) then raise exception 'Sem permissão para este cliente'; end if;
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
    update public.client_followups set action=trim(p_action),due_on=p_due_on,
      cadence_step=null,cadence_anchor=null,is_automatic=false,completed_at=case when p_due_on is null then now() else null end
      where client_id=p_client_id;
  end if;
end;
$$;
revoke all on function private.save_client_followup(uuid,text,date,integer) from public,anon,authenticated;
grant execute on function private.save_client_followup(uuid,text,date,integer) to authenticated;

create or replace function public.save_client_followup(p_client_id uuid,p_action text,p_due_on date,p_expected_version integer)
returns void language sql security invoker set search_path='' as $$
  select private.save_client_followup(p_client_id,p_action,p_due_on,p_expected_version)
$$;
revoke all on function public.save_client_followup(uuid,text,date,integer) from public,anon,authenticated;
grant execute on function public.save_client_followup(uuid,text,date,integer) to authenticated;

create or replace function public.register_client_contact(p_client_id uuid,p_description text,p_next_action text,p_due_on date,p_expected_version integer,p_request_id uuid)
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
  else
    perform public.restart_client_followup_cadence(p_client_id);
  end if;
  insert into public.client_evolution(id,client_id,corretor_id,descricao) values(p_request_id,p_client_id,auth.uid(),trim(p_description));
end;
$$;

create function public.record_automated_whatsapp(p_client_id uuid,p_template_key text,p_message text,p_request_id uuid)
returns table(next_due_on date,next_step smallint)
language plpgsql security definer set search_path='' as $$
declare
  actor uuid:=auth.uid();
  c public.clients;
  f public.client_followups;
  v_today date:=(now() at time zone 'America/Sao_Paulo')::date;
  v_next smallint;
  v_offsets integer[]:=array[0,1,3,7,15];
  v_due date;
  v_today_offset integer;
begin
  if actor is null or not private.record_access('client',p_client_id,true) then raise exception 'Sem permissão para este cliente'; end if;
  if p_request_id is null or p_template_key is null or length(p_template_key)>80 or p_message is null or length(trim(p_message)) not between 1 and 3000 then raise exception 'Mensagem de WhatsApp inválida'; end if;
  select * into c from public.clients where id=p_client_id for update;
  if not found or c.status='Inativo' or c.funnel_stage in ('Venda Concluída','Perdido / Arquivado') then raise exception 'Este cliente não tem retornos ativos'; end if;
  select * into f from public.client_followups where client_id=p_client_id for update;
  if exists(select 1 from public.client_interactions where id=p_request_id and client_id=p_client_id and created_by=actor) then
    return query select f.due_on,f.cadence_step; return;
  end if;
  if f.client_id is null or not f.is_automatic or f.cadence_step not between 0 and 4 or f.due_on is null or f.due_on>v_today then raise exception 'Este retorno ainda não está disponível'; end if;
  insert into public.client_interactions(id,client_id,created_by,channel,template_key,message)
    values(p_request_id,p_client_id,actor,'whatsapp',p_template_key,trim(p_message));
  update public.clients set ultimo_contato=now() where id=p_client_id;
  v_next:=f.cadence_step+1;
  if v_next<5 then
    v_today_offset:=v_offsets[f.cadence_step+1];
    v_due:=greatest(f.cadence_anchor+v_offsets[v_next+1],v_today+(v_offsets[v_next+1]-v_today_offset));
    update public.client_followups set action='Retorno automático · D'||v_offsets[v_next+1],due_on=v_due,
      cadence_step=v_next,completed_at=null where client_id=p_client_id;
  else
    update public.client_followups set action='',due_on=null,cadence_step=5,completed_at=now() where client_id=p_client_id;
  end if;
  return query select due_on,cadence_step from public.client_followups where client_id=p_client_id;
end;
$$;
revoke all on function public.record_automated_whatsapp(uuid,text,text,uuid) from public,anon,authenticated;
grant execute on function public.record_automated_whatsapp(uuid,text,text,uuid) to authenticated;

create function public.defer_client_followup(p_client_id uuid,p_days integer)
returns void language plpgsql security definer set search_path='' as $$
begin
  if p_days not in (1,3,7) or not private.record_access('client',p_client_id,true) then raise exception 'Adie o retorno para amanhã, 3 ou 7 dias'; end if;
  update public.client_followups set due_on=(now() at time zone 'America/Sao_Paulo')::date+p_days
    where client_id=p_client_id and due_on is not null;
  if not found then raise exception 'Não há retorno aberto para adiar'; end if;
end;
$$;
create function public.complete_client_followup(p_client_id uuid)
returns void language plpgsql security definer set search_path='' as $$
begin
  if not private.record_access('client',p_client_id,true) then raise exception 'Sem permissão para este cliente'; end if;
  update public.client_followups set action='',due_on=null,cadence_step=5,completed_at=now()
    where client_id=p_client_id and due_on is not null;
  if not found then raise exception 'Não há retorno aberto para concluir'; end if;
end;
$$;
revoke all on function public.defer_client_followup(uuid,integer),public.complete_client_followup(uuid) from public,anon,authenticated;
grant execute on function public.defer_client_followup(uuid,integer),public.complete_client_followup(uuid) to authenticated;

commit;
