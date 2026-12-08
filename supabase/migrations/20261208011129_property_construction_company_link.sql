begin;

alter table public.properties
  add column construtora_id uuid references public.construction_companies(id) on delete set null;

grant update(construtora_id) on public.properties to authenticated;
create index properties_construtora_idx on public.properties(construtora_id);

create function private.validate_property_construction_company()
returns trigger
language plpgsql
security invoker
set search_path = ''
as $$
declare
  company public.construction_companies%rowtype;
begin
  if new.construtora_id is null then
    return new;
  end if;

  select * into company
  from public.construction_companies
  where id = new.construtora_id;

  if not found then
    raise exception 'Construtora indisponível para este usuário';
  end if;

  if new.visibilidade = 'Agencia' then
    if company.visibilidade <> 'Agencia' or company.agency_id is distinct from new.agency_id then
      raise exception 'O imóvel só pode usar uma construtora da mesma imobiliária';
    end if;
  elsif new.visibilidade = 'Privado' then
    if company.visibilidade <> 'Privado' or company.created_by is distinct from new.corretor_id then
      raise exception 'O imóvel privado só pode usar a lista pessoal da responsável';
    end if;
  else
    raise exception 'Privacidade do imóvel inválida para vincular uma construtora';
  end if;

  return new;
end;
$$;
revoke all on function private.validate_property_construction_company() from public, anon, authenticated;

create trigger properties_validate_construction_company
before insert or update of construtora_id, visibilidade, agency_id, corretor_id
on public.properties
for each row execute function private.validate_property_construction_company();

comment on column public.properties.construtora_id is
  'Construtora da mesma imobiliária para imóveis Agência, ou lista pessoal da responsável para imóveis Privado.';

commit;
