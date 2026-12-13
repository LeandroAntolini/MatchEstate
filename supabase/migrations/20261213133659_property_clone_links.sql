create table if not exists public.property_clone_links (
  id uuid primary key default gen_random_uuid(),
  source_property_id uuid not null references public.properties(id) on delete cascade,
  clone_property_id uuid not null unique references public.properties(id) on delete cascade,
  target_scope text not null check (target_scope in ('Agencia', 'Privado')),
  target_id uuid not null,
  cloned_by uuid not null references auth.users(id) on delete cascade,
  created_at timestamptz not null default now(),
  unique (source_property_id, target_scope, target_id)
);

create index if not exists property_clone_links_target_idx
  on public.property_clone_links (target_scope, target_id);

alter table public.property_clone_links enable row level security;
revoke all on public.property_clone_links from anon, authenticated;
grant all on public.property_clone_links to service_role;

