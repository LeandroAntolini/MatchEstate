begin;

create table public.broker_landing_pages (
  broker_id uuid primary key references public.profiles(id) on delete cascade,
  slug text not null unique,
  headline text not null default 'Imóveis selecionados para você',
  intro text not null default '',
  whatsapp text not null default '',
  property_ids uuid[] not null default '{}',
  published boolean not null default false,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint broker_landing_pages_slug_format check (
    slug = lower(slug)
    and length(slug) between 3 and 60
    and slug ~ '^[a-z0-9]+(-[a-z0-9]+)*$'
  ),
  constraint broker_landing_pages_headline_length check (
    length(btrim(headline)) between 3 and 100
  ),
  constraint broker_landing_pages_intro_length check (length(intro) <= 320),
  constraint broker_landing_pages_whatsapp_length check (length(whatsapp) <= 40),
  constraint broker_landing_pages_property_count check (cardinality(property_ids) <= 12),
  constraint broker_landing_pages_property_ids_no_null check (array_position(property_ids, null) is null)
);

create index broker_landing_pages_published_slug_idx
  on public.broker_landing_pages(slug)
  where published = true;

alter table public.broker_landing_pages enable row level security;
revoke all on public.broker_landing_pages from public, anon, authenticated;
grant select, insert, update, delete on public.broker_landing_pages to authenticated;
grant all on public.broker_landing_pages to service_role;

create policy broker_landing_pages_read_owner
  on public.broker_landing_pages for select to authenticated
  using (broker_id = (select auth.uid()));

create policy broker_landing_pages_create_owner
  on public.broker_landing_pages for insert to authenticated
  with check (broker_id = (select auth.uid()));

create policy broker_landing_pages_update_owner
  on public.broker_landing_pages for update to authenticated
  using (broker_id = (select auth.uid()))
  with check (broker_id = (select auth.uid()));

create policy broker_landing_pages_delete_owner
  on public.broker_landing_pages for delete to authenticated
  using (broker_id = (select auth.uid()));

commit;
