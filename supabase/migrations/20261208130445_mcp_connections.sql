begin;
-- Created only by the future verified OAuth/CRM consent flow.
-- The browser cannot assert a broker/subject binding.
create table public.mcp_connections (
  id uuid primary key default gen_random_uuid(),
  broker_id uuid not null references public.profiles(id) on delete cascade,
  oauth_issuer text not null,
  oauth_subject text not null check(length(oauth_subject) between 1 and 255),
  oauth_client_id text not null check(length(oauth_client_id) between 1 and 255),
  permissions text[] not null default array['crm:read']::text[]
    check(permissions <@ array['crm:read']::text[] and cardinality(permissions)>0),
  created_at timestamptz not null default now(),
  expires_at timestamptz not null check(expires_at > created_at),
  revoked_at timestamptz,
  unique(oauth_issuer, oauth_subject, oauth_client_id)
);
create index mcp_connections_broker_idx on public.mcp_connections(broker_id);
alter table public.mcp_connections enable row level security;
revoke all on public.mcp_connections from public, anon, authenticated;
grant all on public.mcp_connections to service_role;
grant select(id,broker_id,oauth_issuer,oauth_client_id,permissions,created_at,expires_at,revoked_at)
  on public.mcp_connections to authenticated;
grant update(revoked_at) on public.mcp_connections to authenticated;
create policy mcp_connection_owner_read on public.mcp_connections for select to authenticated
  using(broker_id=(select auth.uid()));
create policy mcp_connection_owner_revoke on public.mcp_connections for update to authenticated
  using(broker_id=(select auth.uid()) and revoked_at is null)
  with check(broker_id=(select auth.uid()) and revoked_at is not null);
commit;
