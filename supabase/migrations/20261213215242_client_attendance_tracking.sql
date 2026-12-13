begin;

alter table public.clients
  add column attendance_status text not null default 'Aguardando primeiro contato',
  add column first_contact_at timestamptz,
  add column attendance_status_updated_at timestamptz not null default now();

update public.clients
set attendance_status = case
      when funnel_stage = 'Novo Lead' and ultimo_contato is null then 'Aguardando primeiro contato'
      when ultimo_contato is null then 'Em atendimento'
      else 'Em atendimento'
    end,
    first_contact_at = coalesce(ultimo_contato, case when funnel_stage <> 'Novo Lead' then data_cadastro else null end),
    attendance_status_updated_at = coalesce(ultimo_contato, data_cadastro, now());

alter table public.clients
  add constraint clients_attendance_status_check
  check (attendance_status in ('Aguardando primeiro contato', 'Em atendimento', 'Aguardando cliente'));

grant update(attendance_status, first_contact_at) on public.clients to authenticated;

create or replace function private.touch_attendance_status_timestamp()
returns trigger language plpgsql set search_path='' as $$
begin
  if new.attendance_status is distinct from old.attendance_status then
    new.attendance_status_updated_at := now();
  end if;
  return new;
end;
$$;
revoke all on function private.touch_attendance_status_timestamp() from public,anon,authenticated;
create trigger clients_attendance_status_timestamp
  before update of attendance_status on public.clients
  for each row execute function private.touch_attendance_status_timestamp();

-- Old browser sessions can still omit the new parameter; they retain the safe default.
drop function public.register_client_contact(uuid,text,text,date,integer,uuid);
create function public.register_client_contact(
  p_client_id uuid,
  p_description text,
  p_next_action text,
  p_due_on date,
  p_expected_version integer,
  p_request_id uuid,
  p_attendance_status text default 'Em atendimento'
)
returns void language plpgsql security invoker set search_path='' as $$
declare v_existing public.client_evolution;
begin
  if not private.record_access('client',p_client_id,true) then raise exception 'Sem permissão para este cliente'; end if;
  if p_description is null or length(trim(p_description)) not between 1 and 5000 or p_request_id is null then raise exception 'Descreva o atendimento em até 5000 caracteres'; end if;
  if p_attendance_status not in ('Em atendimento','Aguardando cliente') then raise exception 'Selecione uma situação de atendimento válida'; end if;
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
  update public.clients set attendance_status=p_attendance_status,
    first_contact_at=coalesce(first_contact_at,now()) where id=p_client_id;
end;
$$;
revoke all on function public.register_client_contact(uuid,text,text,date,integer,uuid,text) from public,anon,authenticated;
grant execute on function public.register_client_contact(uuid,text,text,date,integer,uuid,text) to authenticated;

create or replace function public.record_automated_whatsapp(p_client_id uuid,p_template_key text,p_message text,p_request_id uuid)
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
  update public.clients set ultimo_contato=now(),
    attendance_status='Aguardando cliente', first_contact_at=coalesce(first_contact_at,now())
    where id=p_client_id;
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

commit;

