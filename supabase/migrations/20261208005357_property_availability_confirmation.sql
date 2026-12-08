begin;

alter table public.properties
  add column availability_confirmed_at timestamptz;

comment on column public.properties.availability_confirmed_at is
  'Momento em que proprietário ou integrante interno confirmou manualmente o status atual do imóvel; NULL significa que nunca foi confirmado neste CRM.';

create function private.confirm_property_availability(p_property_id uuid)
returns timestamptz
language plpgsql
security definer
set search_path = ''
as $$
declare
  actor uuid := auth.uid();
  confirmed_at timestamptz;
begin
  if actor is null or not private.record_access('property', p_property_id, true) then
    raise exception 'Sem permissão para confirmar este imóvel';
  end if;

  update public.properties
  set availability_confirmed_at = now()
  where id = p_property_id and status <> 'Inativo'
  returning public.properties.availability_confirmed_at into confirmed_at;

  if confirmed_at is null then
    raise exception 'Imóvel arquivado ou indisponível';
  end if;

  return confirmed_at;
end;
$$;
revoke all on function private.confirm_property_availability(uuid) from public, anon, authenticated;
grant execute on function private.confirm_property_availability(uuid) to authenticated;

create function public.confirm_property_availability(p_property_id uuid)
returns timestamptz
language sql
security invoker
set search_path = ''
as $$
  select private.confirm_property_availability(p_property_id)
$$;
revoke all on function public.confirm_property_availability(uuid) from public, anon, authenticated;
grant execute on function public.confirm_property_availability(uuid) to authenticated;

commit;
