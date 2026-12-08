begin;

create table public.agency_join_requests (
  id uuid primary key default gen_random_uuid(),
  agency_id uuid not null references public.agencies(id) on delete cascade,
  user_id uuid not null references public.profiles(id) on delete cascade,
  requested_by_name text not null default '',
  requested_by_creci text not null default '',
  status text not null default 'Pendente' check (status in ('Pendente', 'Aceito', 'Recusado')),
  role text check (role is null or role in ('Colaborador', 'Parceiro')),
  created_at timestamptz not null default now(),
  reviewed_at timestamptz,
  reviewed_by uuid references public.profiles(id)
);

create unique index pending_agency_join_request
  on public.agency_join_requests(agency_id, user_id) where status = 'Pendente';
create index agency_join_requests_owner_idx
  on public.agency_join_requests(agency_id, created_at desc) where status = 'Pendente';
create index agency_join_requests_user_idx
  on public.agency_join_requests(user_id, created_at desc);

alter table public.agency_join_requests enable row level security;
revoke all on public.agency_join_requests from public, anon, authenticated;
grant select on public.agency_join_requests to authenticated;
grant all on public.agency_join_requests to service_role;

create policy agency_join_requests_read on public.agency_join_requests for select to authenticated
using (user_id = (select auth.uid()) or private.agency_role(agency_id) = 'Dono');

create function private.search_agencies(p_query text)
returns table(id uuid, nome text)
language plpgsql stable security definer set search_path = '' as $$
begin
  if auth.uid() is null then raise exception 'Autenticação necessária'; end if;
  if length(trim(coalesce(p_query, ''))) < 2 then return; end if;
  return query
    select a.id, a.nome from public.agencies a
    where strpos(lower(a.nome), lower(trim(p_query))) > 0
    order by lower(a.nome), a.id limit 20;
end;
$$;

create function private.request_agency_join(p_agency_id uuid) returns uuid
language plpgsql security definer set search_path = '' as $$
declare
  v_user uuid := auth.uid();
  v_email text;
  v_name text;
  v_creci text;
  v_request_id uuid;
begin
  if v_user is null then raise exception 'Autenticação necessária'; end if;
  v_email := private.current_email();
  if v_email is null then raise exception 'Confirme seu email antes de solicitar entrada'; end if;
  if exists (select 1 from public.agency_members where user_id = v_user) then
    raise exception 'Você já possui um vínculo ativo';
  end if;
  if not exists (select 1 from public.agencies where id = p_agency_id) then
    raise exception 'Imobiliária não encontrada';
  end if;
  if exists (
    select 1 from public.agency_invitations i
    where i.agency_id = p_agency_id and i.email = v_email
      and i.status = 'Pendente' and i.expires_at > now()
  ) then raise exception 'Você já tem um convite desta imobiliária. Consulte os convites recebidos.'; end if;

  select coalesce(nullif(p.full_name, ''), v_email), p.creci
    into v_name, v_creci from public.profiles p where p.id = v_user;
  insert into public.agency_join_requests(agency_id, user_id, requested_by_name, requested_by_creci)
    values (p_agency_id, v_user, coalesce(v_name, v_email), coalesce(v_creci, ''))
    on conflict (agency_id, user_id) where status = 'Pendente' do nothing
    returning id into v_request_id;
  if v_request_id is null then
    select id into v_request_id from public.agency_join_requests
    where agency_id = p_agency_id and user_id = v_user and status = 'Pendente';
  end if;
  return v_request_id;
end;
$$;

create function private.review_agency_join_request(p_request_id uuid, p_accept boolean, p_role text)
returns void
language plpgsql security definer set search_path = '' as $$
declare
  v_request public.agency_join_requests%rowtype;
  v_user uuid := auth.uid();
begin
  if v_user is null then raise exception 'Autenticação necessária'; end if;
  select * into v_request from public.agency_join_requests where id = p_request_id for update;
  if not found or v_request.status <> 'Pendente' then raise exception 'Solicitação indisponível'; end if;
  if private.agency_role(v_request.agency_id) is distinct from 'Dono' then
    raise exception 'Somente a gestora da imobiliária pode responder à solicitação';
  end if;
  if p_accept is null then raise exception 'Resposta inválida'; end if;

  if p_accept then
    if p_role is null or p_role not in ('Colaborador', 'Parceiro') then raise exception 'Vínculo inválido'; end if;
    perform 1 from public.profiles where id = v_request.user_id for update;
    if exists (select 1 from public.agency_members where user_id = v_request.user_id) then
      raise exception 'Esta corretora já possui um vínculo ativo';
    end if;
    insert into public.agency_members(agency_id, user_id, role)
      values (v_request.agency_id, v_request.user_id, p_role);
    update public.profiles set agency_id = v_request.agency_id, updated_at = now()
      where id = v_request.user_id;
    update public.agency_join_requests set status = 'Aceito', role = p_role,
      reviewed_at = now(), reviewed_by = v_user where id = p_request_id;
  else
    update public.agency_join_requests set status = 'Recusado', role = null,
      reviewed_at = now(), reviewed_by = v_user where id = p_request_id;
  end if;
end;
$$;

create function public.search_agencies(p_query text)
returns table(id uuid, nome text)
language sql security invoker set search_path = '' as $$
  select * from private.search_agencies(p_query)
$$;
create function public.request_agency_join(p_agency_id uuid) returns uuid
language sql security invoker set search_path = '' as $$
  select private.request_agency_join(p_agency_id)
$$;
create function public.review_agency_join_request(p_request_id uuid, p_accept boolean, p_role text)
returns void
language sql security invoker set search_path = '' as $$
  select private.review_agency_join_request(p_request_id, p_accept, p_role)
$$;

revoke all on function private.search_agencies(text), private.request_agency_join(uuid),
  private.review_agency_join_request(uuid,boolean,text) from public, anon, authenticated;
grant execute on function private.search_agencies(text), private.request_agency_join(uuid),
  private.review_agency_join_request(uuid,boolean,text) to authenticated;
revoke all on function public.search_agencies(text), public.request_agency_join(uuid),
  public.review_agency_join_request(uuid,boolean,text) from public, anon, authenticated;
grant execute on function public.search_agencies(text), public.request_agency_join(uuid),
  public.review_agency_join_request(uuid,boolean,text) to authenticated;

commit;

