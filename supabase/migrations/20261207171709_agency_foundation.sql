-- Fresh projects only. Legacy scripts are not part of this migration chain.
begin;

create schema if not exists private;
revoke all on schema private from public;
grant usage on schema private to authenticated;

create table public.agencies (
  id uuid primary key default gen_random_uuid(),
  nome text not null check (length(trim(nome)) between 2 and 160),
  cnpj text not null default '',
  email text not null default '',
  telefone text not null default '',
  endereco text not null default '',
  cnpj_privado boolean not null default true,
  created_by uuid not null references auth.users(id),
  created_at timestamptz not null default now()
);

create table public.profiles (
  id uuid primary key references auth.users(id) on delete cascade,
  full_name text not null default '' check (length(full_name) <= 160),
  creci text not null default '',
  telefone text not null default '',
  avatar_url text,
  estado text not null default '',
  cidade text not null default '',
  agency_id uuid references public.agencies(id),
  updated_at timestamptz not null default now()
);

create table public.agency_members (
  agency_id uuid not null references public.agencies(id),
  user_id uuid not null references public.profiles(id),
  role text not null check (role in ('Dono', 'Colaborador', 'Parceiro')),
  created_at timestamptz not null default now(),
  primary key (agency_id, user_id),
  unique (user_id)
);
create unique index one_owner_per_agency on public.agency_members(agency_id) where role = 'Dono';

create table public.agency_invitations (
  id uuid primary key default gen_random_uuid(),
  agency_id uuid not null references public.agencies(id),
  agency_name text not null,
  email text not null check (email = lower(trim(email)) and length(email) <= 254),
  role text not null check (role in ('Colaborador', 'Parceiro')),
  status text not null default 'Pendente' check (status in ('Pendente', 'Aceito', 'Recusado', 'Cancelado')),
  invited_by uuid not null references public.profiles(id),
  expires_at timestamptz not null default now() + interval '7 days',
  created_at timestamptz not null default now(),
  responded_at timestamptz
);
create unique index pending_invitation_per_email on public.agency_invitations(agency_id, email) where status = 'Pendente';
create index invitations_email_idx on public.agency_invitations(email);
create index profiles_agency_idx on public.profiles(agency_id);

-- Only identity/display fields are copied. Metadata never grants a role or agency.
create function private.create_profile() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  insert into public.profiles(id, full_name, creci, estado, cidade)
  values (new.id, left(coalesce(new.raw_user_meta_data->>'full_name', ''), 160),
    left(coalesce(new.raw_user_meta_data->>'creci', ''), 40),
    left(coalesce(new.raw_user_meta_data->>'estado', ''), 2),
    left(coalesce(new.raw_user_meta_data->>'cidade', ''), 160));
  return new;
end;
$$;
create trigger on_auth_user_created after insert on auth.users
for each row execute function private.create_profile();

-- Support Auth users created before this fresh schema is applied.
insert into public.profiles(id, full_name)
select id, left(coalesce(raw_user_meta_data->>'full_name', ''),160) from auth.users;

create function private.current_email() returns text
language sql stable security definer set search_path = '' as $$
  select lower(email) from auth.users where id = (select auth.uid()) and email_confirmed_at is not null
$$;

create function private.agency_role(p_agency_id uuid) returns text
language sql stable security definer set search_path = '' as $$
  select role from public.agency_members
  where agency_id = p_agency_id and user_id = (select auth.uid())
$$;

create function private.can_view_profile(p_user_id uuid) returns boolean
language sql stable security definer set search_path = '' as $$
  select p_user_id = (select auth.uid()) or exists (
    select 1 from public.agency_members me
    join public.agency_members colleague on colleague.agency_id = me.agency_id
    where me.user_id = (select auth.uid()) and colleague.user_id = p_user_id
    and me.role in ('Dono', 'Colaborador')
  )
$$;

alter table public.profiles enable row level security;
alter table public.agencies enable row level security;
alter table public.agency_members enable row level security;
alter table public.agency_invitations enable row level security;

-- Remove Supabase's historical broad default grants, including TRUNCATE/TRIGGER.
revoke all on public.profiles, public.agencies, public.agency_members, public.agency_invitations from public, anon, authenticated;
grant select on public.profiles, public.agencies, public.agency_members, public.agency_invitations to authenticated;
grant update (full_name, creci, telefone, avatar_url, estado, cidade, updated_at) on public.profiles to authenticated;
grant update (nome, cnpj, email, telefone, endereco, cnpj_privado) on public.agencies to authenticated;
grant all on public.profiles, public.agencies, public.agency_members, public.agency_invitations to service_role;

create policy profile_read on public.profiles for select to authenticated
using (private.can_view_profile(id));
create policy profile_update on public.profiles for update to authenticated
using (id = (select auth.uid())) with check (id = (select auth.uid()));
create policy agency_read on public.agencies for select to authenticated
using (private.agency_role(id) is not null);
create policy agency_update on public.agencies for update to authenticated
using (private.agency_role(id) = 'Dono') with check (private.agency_role(id) = 'Dono');
create policy members_read on public.agency_members for select to authenticated
using (user_id = (select auth.uid()) or private.agency_role(agency_id) in ('Dono', 'Colaborador'));
create policy invitations_read on public.agency_invitations for select to authenticated
using (private.agency_role(agency_id) = 'Dono' or email = (select private.current_email()));

-- Privileged implementations live outside the exposed API schema. Every RPC
-- checks identity/authority; public wrappers run with invoker privileges.
create function private.create_agency(p_nome text) returns uuid
language plpgsql security definer set search_path = '' as $$
declare v_user uuid := auth.uid(); v_id uuid;
begin
  if v_user is null then raise exception 'Autenticação necessária'; end if;
  if p_nome is null or length(trim(p_nome)) not between 2 and 160 then
    raise exception 'Nome da imobiliária deve ter entre 2 e 160 caracteres';
  end if;
  perform 1 from public.profiles where id = v_user for update;
  if not found then raise exception 'Perfil não encontrado'; end if;
  if exists (select 1 from public.agency_members where user_id = v_user) then
    raise exception 'Você já possui um vínculo ativo';
  end if;
  insert into public.agencies(nome, created_by) values (trim(p_nome), v_user) returning id into v_id;
  insert into public.agency_members(agency_id, user_id, role) values (v_id, v_user, 'Dono');
  update public.profiles set agency_id = v_id, updated_at = now() where id = v_user;
  return v_id;
end;
$$;

create function private.invite_agency_member(p_agency_id uuid, p_email text, p_role text) returns uuid
language plpgsql security definer set search_path = '' as $$
declare v_id uuid; v_name text;
begin
  if auth.uid() is null or private.agency_role(p_agency_id) is distinct from 'Dono' then
    raise exception 'Somente a proprietária pode convidar integrantes';
  end if;
  if p_role is null or p_role not in ('Colaborador', 'Parceiro') then raise exception 'Papel inválido'; end if;
  if p_email is null or length(trim(p_email)) > 254 or trim(p_email) !~ '^[^[:space:]@]+@[^[:space:]@]+\.[^[:space:]@]+$' then
    raise exception 'Email inválido';
  end if;
  select nome into v_name from public.agencies where id = p_agency_id;
  insert into public.agency_invitations(agency_id, agency_name, email, role, invited_by)
  values (p_agency_id, v_name, lower(trim(p_email)), p_role, auth.uid())
  on conflict (agency_id, email) where status = 'Pendente'
  do update set role = excluded.role, expires_at = now() + interval '7 days', created_at = now()
  returning id into v_id;
  return v_id;
end;
$$;

create function private.respond_agency_invitation(p_invitation_id uuid, p_accept boolean) returns void
language plpgsql security definer set search_path = '' as $$
declare v_inv public.agency_invitations%rowtype; v_user uuid := auth.uid(); v_email text;
begin
  if v_user is null then raise exception 'Autenticação necessária'; end if;
  v_email := private.current_email();
  if v_email is null then raise exception 'Confirme seu email para responder ao convite'; end if;
  select * into v_inv from public.agency_invitations where id = p_invitation_id for update;
  if not found or v_inv.email <> v_email or v_inv.status <> 'Pendente' or v_inv.expires_at <= now() then
    raise exception 'Convite indisponível';
  end if;
  if p_accept is null then raise exception 'Resposta inválida'; end if;
  if p_accept then
    perform 1 from public.profiles where id = v_user for update;
    if exists (select 1 from public.agency_members where user_id = v_user) then
      raise exception 'Você já possui um vínculo ativo';
    end if;
    insert into public.agency_members(agency_id, user_id, role) values (v_inv.agency_id, v_user, v_inv.role);
    update public.profiles set agency_id = v_inv.agency_id, updated_at = now() where id = v_user;
  end if;
  update public.agency_invitations set status = case when p_accept then 'Aceito' else 'Recusado' end,
    responded_at = now() where id = p_invitation_id;
end;
$$;

create function private.cancel_agency_invitation(p_invitation_id uuid) returns void
language plpgsql security definer set search_path = '' as $$
declare v_agency uuid;
begin
  select agency_id into v_agency from public.agency_invitations where id = p_invitation_id for update;
  if auth.uid() is null or private.agency_role(v_agency) is distinct from 'Dono' then
    raise exception 'Somente a proprietária pode cancelar convites';
  end if;
  update public.agency_invitations set status = 'Cancelado', responded_at = now()
    where id = p_invitation_id and status = 'Pendente';
end;
$$;

create function private.remove_agency_member(p_agency_id uuid, p_user_id uuid) returns void
language plpgsql security definer set search_path = '' as $$
declare v_role text;
begin
  if auth.uid() is null then raise exception 'Autenticação necessária'; end if;
  if p_user_id is null or (p_user_id <> auth.uid() and private.agency_role(p_agency_id) is distinct from 'Dono') then
    raise exception 'Somente a proprietária pode remover integrantes';
  end if;
  -- Leave/remove affects only memberships in this foundation. Refuse to run on a
  -- legacy/expanded portfolio until its transfer transaction is implemented.
  if to_regclass('public.clients') is not null or to_regclass('public.properties') is not null then
    raise exception 'Remoção requer a migração de transferência da carteira';
  end if;
  perform 1 from public.profiles where id = p_user_id for update;
  select role into v_role from public.agency_members where agency_id = p_agency_id and user_id = p_user_id for update;
  if not found then raise exception 'Vínculo não encontrado'; end if;
  if v_role = 'Dono' then raise exception 'A proprietária não pode sair por este fluxo'; end if;
  delete from public.agency_members where agency_id = p_agency_id and user_id = p_user_id;
  update public.profiles set agency_id = null, updated_at = now() where id = p_user_id;
end;
$$;

create function public.create_agency(p_nome text) returns uuid
language sql security invoker set search_path = '' as $$ select private.create_agency(p_nome) $$;
create function public.invite_agency_member(p_agency_id uuid, p_email text, p_role text) returns uuid
language sql security invoker set search_path = '' as $$ select private.invite_agency_member(p_agency_id, p_email, p_role) $$;
create function public.respond_agency_invitation(p_invitation_id uuid, p_accept boolean) returns void
language sql security invoker set search_path = '' as $$ select private.respond_agency_invitation(p_invitation_id, p_accept) $$;
create function public.cancel_agency_invitation(p_invitation_id uuid) returns void
language sql security invoker set search_path = '' as $$ select private.cancel_agency_invitation(p_invitation_id) $$;
create function public.remove_agency_member(p_agency_id uuid, p_user_id uuid) returns void
language sql security invoker set search_path = '' as $$ select private.remove_agency_member(p_agency_id, p_user_id) $$;

revoke all on all functions in schema private from public, anon, authenticated;
grant execute on function private.current_email(), private.agency_role(uuid), private.can_view_profile(uuid),
  private.create_agency(text), private.invite_agency_member(uuid,text,text),
  private.respond_agency_invitation(uuid,boolean), private.cancel_agency_invitation(uuid),
  private.remove_agency_member(uuid,uuid) to authenticated;
revoke all on function public.create_agency(text), public.invite_agency_member(uuid,text,text),
  public.respond_agency_invitation(uuid,boolean), public.cancel_agency_invitation(uuid),
  public.remove_agency_member(uuid,uuid) from public, anon, authenticated;
grant execute on function public.create_agency(text), public.invite_agency_member(uuid,text,text),
  public.respond_agency_invitation(uuid,boolean), public.cancel_agency_invitation(uuid),
  public.remove_agency_member(uuid,uuid) to authenticated;

commit;
