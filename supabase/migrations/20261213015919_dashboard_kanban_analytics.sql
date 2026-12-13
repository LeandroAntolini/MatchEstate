begin;

alter table public.clients
  add column if not exists funnel_stage_updated_at timestamptz,
  add column if not exists proposta_property_id uuid references public.properties(id) on delete set null;
update public.clients
  set funnel_stage_updated_at=coalesce(funnel_stage_updated_at,now())
  where funnel_stage_updated_at is null;
alter table public.clients alter column funnel_stage_updated_at set default now();
alter table public.clients alter column funnel_stage_updated_at set not null;
grant update(proposta_property_id) on public.clients to authenticated;

alter table public.properties
  add column if not exists comissao_percentual numeric(5,2) not null default 0
  check (comissao_percentual between 0 and 100);
grant update(comissao_percentual) on public.properties to authenticated;
grant insert(comissao_percentual) on public.properties to authenticated;

create table public.client_stage_history (
  id bigint generated always as identity primary key,
  client_id uuid not null references public.clients(id) on delete cascade,
  funnel_stage text not null,
  entered_at timestamptz not null default now(),
  changed_by uuid references public.profiles(id),
  is_baseline boolean not null default false
);
create index client_stage_history_period_idx on public.client_stage_history(entered_at desc, client_id);
create index client_stage_history_client_idx on public.client_stage_history(client_id, entered_at desc);
alter table public.client_stage_history enable row level security;
revoke all on public.client_stage_history from public, anon, authenticated;
grant select on public.client_stage_history to authenticated;
grant all on public.client_stage_history to service_role;
create policy client_stage_history_read on public.client_stage_history
  for select to authenticated using (private.record_access('client',client_id));

-- Existing clients receive a current-stage baseline; transitions are tracked from here forward.
insert into public.client_stage_history(client_id,funnel_stage,entered_at,changed_by,is_baseline)
  select id,funnel_stage,now(),corretor_id,true from public.clients;

create or replace function private.set_client_stage_timestamp()
returns trigger language plpgsql security definer set search_path='' as $$
begin
  if tg_op='INSERT' then
    new.funnel_stage_updated_at:=now();
  elsif new.funnel_stage is distinct from old.funnel_stage then
    new.funnel_stage_updated_at:=now();
  else
    new.funnel_stage_updated_at:=old.funnel_stage_updated_at;
  end if;
  return new;
end;
$$;
revoke all on function private.set_client_stage_timestamp() from public,anon,authenticated;
create trigger clients_track_funnel_stage
  before insert or update of funnel_stage on public.clients
  for each row execute function private.set_client_stage_timestamp();

create or replace function private.record_client_stage()
returns trigger language plpgsql security definer set search_path='' as $$
begin
  if tg_op='INSERT' or new.funnel_stage is distinct from old.funnel_stage then
    insert into public.client_stage_history(client_id,funnel_stage,entered_at,changed_by)
      values(new.id,new.funnel_stage,new.funnel_stage_updated_at,coalesce(auth.uid(),new.corretor_id));
  end if;
  return new;
end;
$$;
revoke all on function private.record_client_stage() from public,anon,authenticated;
create trigger clients_record_funnel_stage
  after insert or update of funnel_stage on public.clients
  for each row execute function private.record_client_stage();

commit;
