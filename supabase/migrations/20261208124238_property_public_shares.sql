begin;

create table public.property_public_shares (
  id uuid primary key default gen_random_uuid(),
  property_id uuid not null references public.properties(id) on delete cascade,
  created_by uuid not null references public.profiles(id) on delete cascade,
  token_hash text not null unique check (token_hash ~ '^[a-f0-9]{64}$'),
  created_at timestamptz not null default now(),
  expires_at timestamptz not null,
  revoked_at timestamptz,
  check (expires_at > created_at),
  check (revoked_at is null or revoked_at >= created_at)
);

create index property_public_shares_property_idx
  on public.property_public_shares(property_id, created_at desc);
create index property_public_shares_creator_idx
  on public.property_public_shares(created_by, created_at desc);
alter table public.property_public_shares enable row level security;
revoke all on public.property_public_shares from public, anon, authenticated;
grant select (id, property_id, expires_at, revoked_at, created_at), update (revoked_at)
  on public.property_public_shares to authenticated;
grant all on public.property_public_shares to service_role;

create policy property_public_shares_read_creator
  on public.property_public_shares for select to authenticated
  using (
    created_by = (select auth.uid())
    and private.record_access('property', property_id, true)
  );

create policy property_public_shares_revoke_creator
  on public.property_public_shares for update to authenticated
  using (
    created_by = (select auth.uid())
    and private.record_access('property', property_id, true)
  )
  with check (
    created_by = (select auth.uid())
    and private.record_access('property', property_id, true)
    and revoked_at is not null
  );

commit;
