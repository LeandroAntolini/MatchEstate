begin;

-- Refresh tokens are encrypted by the Edge Function before persistence. These
-- rows are deliberately inaccessible through the browser/Data API.
create table public.google_calendar_connections (
  broker_id uuid primary key references public.profiles(id) on delete cascade,
  calendar_id text not null,
  refresh_token_ciphertext text,
  connected_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  disconnected_at timestamptz
);
alter table public.google_calendar_connections enable row level security;
revoke all on public.google_calendar_connections from public,anon,authenticated;
grant all on public.google_calendar_connections to service_role;

-- OAuth state is single-use, short lived, and contains no user-controlled URL.
create table public.google_calendar_oauth_states (
  state_hash text primary key check(state_hash ~ '^[a-f0-9]{64}$'),
  broker_id uuid not null references public.profiles(id) on delete cascade,
  expires_at timestamptz not null,
  consumed_at timestamptz,
  created_at timestamptz not null default now(),
  check(expires_at > created_at)
);
create index google_calendar_oauth_states_expiry_idx on public.google_calendar_oauth_states(expires_at);
alter table public.google_calendar_oauth_states enable row level security;
revoke all on public.google_calendar_oauth_states from public,anon,authenticated;
grant all on public.google_calendar_oauth_states to service_role;

-- An item row means the CRM activity is selected for synchronization. The
-- primary key makes one Google event per broker/activity and supports retries.
create table public.google_calendar_items (
  broker_id uuid not null references public.profiles(id) on delete cascade,
  kind text not null check(kind in ('followup','visit')),
  record_id uuid not null,
  event_id text not null,
  updated_at timestamptz not null default now(),
  primary key(broker_id,kind,record_id),
  unique(broker_id,event_id)
);
alter table public.google_calendar_items enable row level security;
revoke all on public.google_calendar_items from public,anon,authenticated;
grant all on public.google_calendar_items to service_role;

commit;
