-- Safe to run in a rollback transaction; validates the public surface's grants and RLS.
begin;
do $test$
begin
  if has_table_privilege('anon', 'public.property_public_shares', 'select') then
    raise exception 'Anonymous callers can read public-share rows';
  end if;
  execute 'set local role anon';
  if exists (select 1 from public.properties) then
    raise exception 'Anonymous callers can see CRM properties';
  end if;
  execute 'reset role';
  if has_column_privilege('authenticated', 'public.property_public_shares', 'token_hash', 'select') then
    raise exception 'The browser can read stored token hashes';
  end if;
  if not has_column_privilege('authenticated', 'public.property_public_shares', 'id', 'select') then
    raise exception 'The creator cannot list their share metadata';
  end if;
  if not has_column_privilege('authenticated', 'public.property_public_shares', 'revoked_at', 'update') then
    raise exception 'The creator cannot revoke a share';
  end if;
  if has_column_privilege('authenticated', 'public.property_public_shares', 'token_hash', 'update') then
    raise exception 'The browser can change a stored token hash';
  end if;
  if has_table_privilege('authenticated', 'public.property_public_shares', 'insert') then
    raise exception 'The browser can bypass authenticated share creation';
  end if;
  if has_table_privilege('authenticated', 'public.property_public_shares', 'delete') then
    raise exception 'The browser can bypass revocation with a hard delete';
  end if;
  if not exists (
    select 1 from pg_policies
    where schemaname='public' and tablename='property_public_shares'
      and policyname='property_public_shares_read_creator'
      and qual like '%created_by%'
  ) then raise exception 'Creator-scoped read policy is missing'; end if;
  if not exists (
    select 1 from pg_policies
    where schemaname='public' and tablename='property_public_shares'
      and policyname='property_public_shares_revoke_creator'
      and qual like '%record_access%'
      and with_check like '%revoked_at%'
  ) then raise exception 'Edit permission and one-way revocation policy is missing'; end if;
end;
$test$;
rollback;
select 'PASS: share table grants and creator-scoped RLS surface' as smoke_test;
