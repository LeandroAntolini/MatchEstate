begin;

create function private.track_property_status_confirmation()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  if tg_op = 'INSERT' then
    if new.status <> 'Inativo' then
      new.availability_confirmed_at := coalesce(new.availability_confirmed_at, now());
    end if;
  elsif new.status is distinct from old.status then
    new.availability_confirmed_at := now();
  end if;
  return new;
end;
$$;
revoke all on function private.track_property_status_confirmation() from public, anon, authenticated;

create trigger properties_track_status_confirmation
before insert or update of status on public.properties
for each row execute function private.track_property_status_confirmation();

commit;
