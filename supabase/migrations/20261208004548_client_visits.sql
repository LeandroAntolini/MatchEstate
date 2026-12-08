begin;
-- Personal intake is available without internal agency privileges. Agency
-- scope still requires staff membership, including when promoting a private row.
alter policy clients_insert on public.clients with check(
  corretor_id=(select auth.uid()) and (
    (visibilidade='Privado' and (agency_id is null or agency_id=(select private.current_agency())))
    or (visibilidade='Agencia' and agency_id=(select private.current_agency()) and private.agency_role(agency_id) in ('Dono','Colaborador'))
  )
);
alter policy clients_update on public.clients with check(
  (visibilidade='Privado' and corretor_id=(select auth.uid()) and (agency_id is null or agency_id=(select private.current_agency())))
  or (visibilidade='Agencia' and private.agency_role(agency_id) in ('Dono','Colaborador'))
);
alter table public.client_evolution add column tipo text not null default 'Atendimento' check(tipo in ('Atendimento','Visita'));
create or replace function private.touch_client_contact() returns trigger language plpgsql security definer set search_path='' as $$
begin
  if new.tipo='Atendimento' then update public.clients set ultimo_contato=new.data where id=new.client_id; end if;
  return new;
end;
$$;
alter policy history_update on public.client_evolution
using(tipo='Atendimento' and corretor_id=(select auth.uid()) and private.record_access('client',client_id,true))
with check(tipo='Atendimento' and corretor_id=(select auth.uid()) and private.record_access('client',client_id,true));

create table public.client_visits (
  id uuid primary key default gen_random_uuid(),
  client_id uuid not null references public.clients(id),
  property_id uuid not null references public.properties(id),
  scheduled_at timestamptz not null,
  status text not null default 'Agendada' check(status in ('Agendada','Realizada','Cancelada')),
  outcome text not null default '', notes text not null default '' check(length(notes)<=3000),
  version integer not null default 1,
  created_by uuid not null references public.profiles(id),
  updated_by uuid not null references public.profiles(id),
  created_at timestamptz not null default now(), updated_at timestamptz not null default now(),
  check((status='Realizada' and outcome in ('Gostou','Descartou','Quer negociar','Aguarda retorno')) or (status<>'Realizada' and outcome=''))
);
create index visits_client_idx on public.client_visits(client_id);
create index visits_property_idx on public.client_visits(property_id);
create index visits_creator_idx on public.client_visits(created_by);
create index visits_editor_idx on public.client_visits(updated_by);
create index visits_schedule_idx on public.client_visits(scheduled_at) where status='Agendada';
alter table public.client_visits enable row level security;
revoke all on public.client_visits from public,anon,authenticated;
grant select on public.client_visits to authenticated;
grant all on public.client_visits to service_role;
create policy visits_read on public.client_visits for select to authenticated
using(private.record_access('client',client_id,true) and private.record_access('property',property_id));

-- Controlled command owns visit writes and their atomic history event. Explicit
-- authorization is required because this private implementation runs as owner.
create function private.save_client_visit(p_id uuid,p_client_id uuid,p_property_id uuid,p_scheduled_at timestamptz,p_status text,p_outcome text,p_notes text,p_expected_version integer)
returns void language plpgsql security definer set search_path='' as $$
declare
  actor uuid:=auth.uid(); c public.clients; p public.properties; old_visit public.client_visits;
  v_notes text:=trim(coalesce(p_notes,'')); v_outcome text:=trim(coalesce(p_outcome,''));
  event_text text;
begin
  if actor is null or not private.record_access('client',p_client_id,true) or not private.record_access('property',p_property_id) then raise exception 'Sem permissão para agendar este cliente e imóvel'; end if;
  select * into c from public.clients where id=p_client_id for update;
  select * into p from public.properties where id=p_property_id for share;
  if c.id is null or p.id is null then raise exception 'Cliente ou imóvel indisponível'; end if;
  if c.status='Inativo' then raise exception 'Restaure o cliente arquivado antes de alterar visitas'; end if;
  if c.visibilidade='Agencia' and (p.visibilidade<>'Agencia' or p.agency_id is distinct from c.agency_id) then raise exception 'Escolha um imóvel compartilhado com a mesma imobiliária'; end if;
  if p_id is null or p_scheduled_at is null or not isfinite(p_scheduled_at) or p_scheduled_at<'2000-01-01'::timestamptz or p_scheduled_at>'2100-12-31'::timestamptz then raise exception 'Confira a data e o horário da visita'; end if;
  if p_status is null or p_status not in ('Agendada','Realizada','Cancelada') then raise exception 'Status da visita inválido'; end if;
  if length(v_notes)>3000 then raise exception 'Use até 3000 caracteres nas observações'; end if;
  if (p_status='Realizada' and v_outcome not in ('Gostou','Descartou','Quer negociar','Aguarda retorno')) or (p_status<>'Realizada' and v_outcome<>'') then raise exception 'Confira o resultado da visita'; end if;

  select * into old_visit from public.client_visits where id=p_id for update;
  if found then
    if old_visit.client_id<>p_client_id or old_visit.property_id<>p_property_id then raise exception 'Os vínculos da visita não podem ser alterados'; end if;
    -- Same payload after an uncertain response is a no-op, not another event.
    if old_visit.scheduled_at=p_scheduled_at and old_visit.status=p_status and old_visit.outcome=v_outcome and old_visit.notes=v_notes then return; end if;
    if old_visit.version is distinct from p_expected_version then raise exception 'A visita foi alterada. Recarregue antes de salvar'; end if;
    update public.client_visits set scheduled_at=p_scheduled_at,status=p_status,outcome=v_outcome,notes=v_notes,
      version=version+1,updated_at=now(),updated_by=actor where id=p_id;
  else
    if p_expected_version is distinct from 0 then raise exception 'A visita foi alterada. Recarregue antes de salvar'; end if;
    insert into public.client_visits(id,client_id,property_id,scheduled_at,status,outcome,notes,created_by,updated_by)
      values(p_id,p_client_id,p_property_id,p_scheduled_at,p_status,v_outcome,v_notes,actor,actor);
  end if;
  event_text:=case p_status when 'Realizada' then 'Visita realizada — '||v_outcome when 'Cancelada' then 'Visita cancelada' else case when old_visit.id is null then 'Visita agendada' else 'Visita atualizada' end end
    -- A personal client may later be shared. Resolve property titles through
    -- the RLS-protected visit relation instead of copying them into history.
    ||' — '||to_char(p_scheduled_at at time zone 'America/Sao_Paulo','DD/MM/YYYY HH24:MI')||' (Brasília)'
    ||case when v_notes<>'' then E'\n'||v_notes else '' end;
  insert into public.client_evolution(client_id,corretor_id,descricao,tipo) values(p_client_id,actor,event_text,'Visita');
end;
$$;
revoke all on function private.save_client_visit(uuid,uuid,uuid,timestamptz,text,text,text,integer) from public,anon,authenticated;
grant execute on function private.save_client_visit(uuid,uuid,uuid,timestamptz,text,text,text,integer) to authenticated;
create function public.save_client_visit(p_id uuid,p_client_id uuid,p_property_id uuid,p_scheduled_at timestamptz,p_status text,p_outcome text,p_notes text,p_expected_version integer)
returns void language sql security invoker set search_path='' as $$
  select private.save_client_visit(p_id,p_client_id,p_property_id,p_scheduled_at,p_status,p_outcome,p_notes,p_expected_version)
$$;
revoke all on function public.save_client_visit(uuid,uuid,uuid,timestamptz,text,text,text,integer) from public,anon,authenticated;
grant execute on function public.save_client_visit(uuid,uuid,uuid,timestamptz,text,text,text,integer) to authenticated;
commit;
