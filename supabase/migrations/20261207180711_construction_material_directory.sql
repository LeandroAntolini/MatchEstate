begin;

create function private.valid_construction_materials(p_materials jsonb) returns boolean
language plpgsql immutable set search_path='' as $$
declare material jsonb; title text; url text;
begin
  if p_materials is null or jsonb_typeof(p_materials)<>'array' then return false; end if;
  if jsonb_array_length(p_materials)>30 then return false; end if;
  for material in select value from jsonb_array_elements(p_materials) loop
    if jsonb_typeof(material)<>'object' or jsonb_typeof(material->'titulo') is distinct from 'string'
      or jsonb_typeof(material->'url') is distinct from 'string' then return false; end if;
    title:=material->>'titulo'; url:=material->>'url';
    if length(trim(title)) not between 1 and 160 or length(url) not between 1 and 2048 then return false; end if;
    -- HTTPS only, no user:password@host, no whitespace or active URL schemes.
    if url !~ '^https://[a-z0-9]([a-z0-9.-]*[a-z0-9])?(:[0-9]{1,5})?([/?#][^[:space:]]*)?$' then return false; end if;
    if exists(select 1 from jsonb_object_keys(material) k where k not in ('titulo','url')) then return false; end if;
  end loop;
  return true;
end;
$$;

create table public.construction_companies (
  id uuid primary key default gen_random_uuid(),
  created_by uuid not null default auth.uid() references public.profiles(id),
  agency_id uuid references public.agencies(id),
  visibilidade text not null default 'Privado' check(visibilidade in ('Privado','Agencia')),
  nome text not null check(length(trim(nome)) between 1 and 160),
  observacoes text not null default '' check(length(observacoes)<=3000),
  materiais jsonb not null default '[]' constraint valid_construction_materials check(private.valid_construction_materials(materiais)),
  version integer not null default 1,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  check((visibilidade='Privado' and agency_id is null) or (visibilidade='Agencia' and agency_id is not null))
);
create index construction_companies_author_idx on public.construction_companies(created_by);
create index construction_companies_agency_idx on public.construction_companies(agency_id);

create function private.can_manage_construction_company(p_author uuid,p_agency uuid,p_visibility text) returns boolean
language sql stable security invoker set search_path='' as $$
  select (p_visibility='Privado' and p_author=(select auth.uid()))
    or (p_visibility='Agencia' and private.agency_role(p_agency) in ('Dono','Colaborador')
      and (p_author=(select auth.uid()) or private.agency_role(p_agency)='Dono'))
$$;
create function private.version_construction_company() returns trigger
language plpgsql set search_path='' as $$
begin
  new.version:=old.version+1;
  new.updated_at:=now();
  return new;
end;
$$;
create trigger construction_company_version before update on public.construction_companies
for each row execute function private.version_construction_company();

alter table public.construction_companies enable row level security;
revoke all on public.construction_companies from public,anon,authenticated;
grant select,delete on public.construction_companies to authenticated;
grant insert(nome,observacoes,materiais,visibilidade,agency_id) on public.construction_companies to authenticated;
grant update(nome,observacoes,materiais) on public.construction_companies to authenticated;
grant all on public.construction_companies to service_role;

create policy construction_company_read on public.construction_companies for select to authenticated using (
  (visibilidade='Privado' and created_by=(select auth.uid()))
  or (visibilidade='Agencia' and private.agency_role(agency_id) in ('Dono','Colaborador'))
);
create policy construction_company_insert on public.construction_companies for insert to authenticated with check (
  created_by=(select auth.uid()) and (
    (visibilidade='Privado' and agency_id is null)
    or (visibilidade='Agencia' and agency_id=(select private.current_agency()) and private.agency_role(agency_id) in ('Dono','Colaborador'))
  )
);
create policy construction_company_update on public.construction_companies for update to authenticated
using(private.can_manage_construction_company(created_by,agency_id,visibilidade))
with check(private.can_manage_construction_company(created_by,agency_id,visibilidade));
create policy construction_company_delete on public.construction_companies for delete to authenticated
using(private.can_manage_construction_company(created_by,agency_id,visibilidade));

revoke all on function private.valid_construction_materials(jsonb),private.can_manage_construction_company(uuid,uuid,text),private.version_construction_company() from public,anon,authenticated;
grant execute on function private.valid_construction_materials(jsonb),private.can_manage_construction_company(uuid,uuid,text) to authenticated;

comment on table public.construction_companies is 'Personal or agency directories of external construction-company materials. No file ingestion, verified accounts or relation that deletes CRM properties.';
commit;
