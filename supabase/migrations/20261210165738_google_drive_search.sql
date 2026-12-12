begin;

-- Drive credentials and OAuth state are server-only. Refresh tokens are
-- encrypted by the Edge Function before being stored.
create table public.google_drive_connections (
  broker_id uuid primary key references public.profiles(id) on delete cascade,
  refresh_token_ciphertext text,
  granted_scopes text[] not null default '{}',
  connected_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  disconnected_at timestamptz
);
alter table public.google_drive_connections enable row level security;
revoke all on public.google_drive_connections from public,anon,authenticated;
grant all on public.google_drive_connections to service_role;

create table public.google_drive_oauth_states (
  state_hash text primary key check(state_hash ~ '^[a-f0-9]{64}$'),
  broker_id uuid not null references public.profiles(id) on delete cascade,
  expires_at timestamptz not null,
  consumed_at timestamptz,
  created_at timestamptz not null default now(),
  check(expires_at > created_at)
);
create index google_drive_oauth_states_expiry_idx on public.google_drive_oauth_states(expires_at);
alter table public.google_drive_oauth_states enable row level security;
revoke all on public.google_drive_oauth_states from public,anon,authenticated;
grant all on public.google_drive_oauth_states to service_role;

commit;
