begin;

create table public.client_public_selections (
  id uuid primary key default gen_random_uuid(),
  client_id uuid not null references public.clients(id) on delete cascade,
  created_by uuid not null references public.profiles(id) on delete cascade,
  property_ids uuid[] not null check (cardinality(property_ids) between 3 and 5),
  token_hash text not null unique check (token_hash ~ '^[a-f0-9]{64}$'),
  created_at timestamptz not null default now(),
  expires_at timestamptz not null,
  revoked_at timestamptz,
  last_viewed_at timestamptz,
  check (expires_at > created_at),
  check (revoked_at is null or revoked_at >= created_at)
);
create index client_public_selections_client_idx on public.client_public_selections(client_id, created_at desc);
alter table public.client_public_selections enable row level security;
revoke all on public.client_public_selections from public, anon, authenticated;
grant select (id,client_id,created_by,property_ids,created_at,expires_at,revoked_at,last_viewed_at)
  on public.client_public_selections to authenticated;
grant all on public.client_public_selections to service_role;
create policy client_public_selections_read_owner on public.client_public_selections
  for select to authenticated
  using (created_by=(select auth.uid()) and private.record_access('client',client_id,true));

create table public.client_public_selection_views (
  id bigint generated always as identity primary key,
  selection_id uuid not null references public.client_public_selections(id) on delete cascade,
  viewed_at timestamptz not null default now()
);
create index client_public_selection_views_latest_idx on public.client_public_selection_views(selection_id, viewed_at desc);
alter table public.client_public_selection_views enable row level security;
revoke all on public.client_public_selection_views from public, anon, authenticated;
grant select on public.client_public_selection_views to authenticated;
grant all on public.client_public_selection_views to service_role;
create policy client_public_selection_views_read_owner on public.client_public_selection_views
  for select to authenticated
  using (exists (
    select 1 from public.client_public_selections selection
    where selection.id=client_public_selection_views.selection_id and selection.created_by=(select auth.uid())
      and private.record_access('client',selection.client_id,true)
  ));

commit;
