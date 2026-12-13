begin;

-- Some installations created this table outside the migration history.
-- Keep the public page schema available for new environments as well.
create table if not exists public.landing_pages (
  id uuid primary key default gen_random_uuid(),
  corretor_id uuid not null references public.profiles(id) on delete cascade,
  titulo text not null,
  slug text not null unique,
  descricao text not null default '',
  informacoes_tecnicas text not null default '',
  fluxo_pagamento text not null default '',
  video_url text not null default '',
  whatsapp_numero text not null default '',
  pixel_id text not null default '',
  google_tag_id text not null default '',
  lead_visibilidade text not null default 'Privado' check (lead_visibilidade in ('Privado','Agencia')),
  imagens text[] not null default '{}',
  property_id uuid references public.properties(id) on delete set null,
  created_at timestamptz not null default now()
);

alter table public.landing_pages
  add column if not exists pixel_id text not null default '',
  add column if not exists google_tag_id text not null default '',
  add column if not exists lead_visibilidade text not null default 'Privado',
  add column if not exists property_id uuid references public.properties(id) on delete set null;

alter table public.landing_pages enable row level security;
revoke all on public.landing_pages from public, anon, authenticated;
grant select, insert, update, delete on public.landing_pages to authenticated;

do $$
begin
  if not exists (select 1 from pg_policies where schemaname='public' and tablename='landing_pages' and policyname='landing_pages_owner_select') then
    execute 'create policy landing_pages_owner_select on public.landing_pages for select to authenticated using (corretor_id=(select auth.uid()))';
  end if;
  if not exists (select 1 from pg_policies where schemaname='public' and tablename='landing_pages' and policyname='landing_pages_owner_insert') then
    execute 'create policy landing_pages_owner_insert on public.landing_pages for insert to authenticated with check (corretor_id=(select auth.uid()))';
  end if;
  if not exists (select 1 from pg_policies where schemaname='public' and tablename='landing_pages' and policyname='landing_pages_owner_update') then
    execute 'create policy landing_pages_owner_update on public.landing_pages for update to authenticated using (corretor_id=(select auth.uid())) with check (corretor_id=(select auth.uid()))';
  end if;
  if not exists (select 1 from pg_policies where schemaname='public' and tablename='landing_pages' and policyname='landing_pages_owner_delete') then
    execute 'create policy landing_pages_owner_delete on public.landing_pages for delete to authenticated using (corretor_id=(select auth.uid()))';
  end if;
end;
$$;

alter table public.clients
  add column if not exists utm_source text,
  add column if not exists utm_medium text,
  add column if not exists utm_campaign text;

create table if not exists public.landing_page_events (
  id bigint generated always as identity primary key,
  landing_page_id uuid not null references public.landing_pages(id) on delete cascade,
  property_id uuid references public.properties(id) on delete set null,
  event_type text not null check (event_type in ('page_view','interest_click','whatsapp_click','lead')),
  session_id uuid,
  created_at timestamptz not null default now()
);
create index if not exists landing_page_events_page_date_idx on public.landing_page_events(landing_page_id, created_at desc);
create index if not exists landing_page_events_property_date_idx on public.landing_page_events(property_id, created_at desc);
create unique index if not exists landing_page_events_one_view_per_session_idx
  on public.landing_page_events(landing_page_id, session_id) where event_type='page_view' and session_id is not null;
alter table public.landing_page_events enable row level security;
revoke all on public.landing_page_events from public, anon, authenticated;
grant all on public.landing_page_events to service_role;

create or replace function public.get_public_landing_page(p_slug text)
returns jsonb language plpgsql security definer set search_path='' as $$
declare
  page_row public.landing_pages;
  property_data jsonb;
begin
  select * into page_row from public.landing_pages where slug=lower(trim(coalesce(p_slug,''))) limit 1;
  if not found then return null; end if;

  if page_row.property_id is not null then
    select jsonb_build_object(
      'id',p.id,'titulo',p.titulo,'tipo',p.tipo,'finalidade',p.finalidade,'preco',p.preco,
      'estado',p.estado,'cidade',p.cidade,'bairro',p.bairro,'quartos',p.quartos,
      'suites',p.suites,'vagas',p.vagas,'area_util',p.area_util,'caracteristicas',p.caracteristicas,
      'condominio',p.condominio,'iptu',p.iptu
    ) into property_data from public.properties p where p.id=page_row.property_id;
  end if;

  return jsonb_build_object(
    'id',page_row.id,'corretor_id',page_row.corretor_id,'titulo',page_row.titulo,'slug',page_row.slug,
    'descricao',page_row.descricao,'informacoes_tecnicas',page_row.informacoes_tecnicas,
    'fluxo_pagamento',page_row.fluxo_pagamento,'video_url',page_row.video_url,
    'whatsapp_numero',page_row.whatsapp_numero,'pixel_id',page_row.pixel_id,
    'google_tag_id',page_row.google_tag_id,'lead_visibilidade',page_row.lead_visibilidade,
    'imagens',page_row.imagens,'property_id',page_row.property_id,'properties',property_data
  );
end;
$$;
revoke all on function public.get_public_landing_page(text) from public;
grant execute on function public.get_public_landing_page(text) to anon, authenticated;

create or replace function public.track_public_landing_page_event(
  p_slug text, p_event_type text, p_property_id uuid default null, p_session_id uuid default null
)
returns void language plpgsql security definer set search_path='' as $$
declare page_row public.landing_pages;
begin
  if p_event_type not in ('page_view','interest_click','whatsapp_click') then return; end if;
  select * into page_row from public.landing_pages where slug=lower(trim(coalesce(p_slug,''))) limit 1;
  if not found or p_property_id is distinct from page_row.property_id then return; end if;
  insert into public.landing_page_events(landing_page_id,property_id,event_type,session_id)
    values(page_row.id,page_row.property_id,p_event_type,p_session_id)
    on conflict do nothing;
end;
$$;
revoke all on function public.track_public_landing_page_event(text,text,uuid,uuid) from public;
grant execute on function public.track_public_landing_page_event(text,text,uuid,uuid) to anon, authenticated;

create or replace function public.create_public_landing_lead(
  p_slug text,
  p_nome text,
  p_telefone text,
  p_utm_source text default null,
  p_utm_medium text default null,
  p_utm_campaign text default null,
  p_session_id uuid default null
)
returns boolean language plpgsql security definer set search_path='' as $$
declare
  page_row public.landing_pages;
  property_row public.properties;
  agency_id uuid;
  agency_role text;
  visibility text := 'Privado';
  digits text := regexp_replace(coalesce(p_telefone,''),'[^0-9]','','g');
  normalized_phone text;
  client_profile jsonb;
  client_id uuid;
  source_value text := nullif(left(trim(coalesce(p_utm_source,'')),255),'');
  medium_value text := nullif(left(trim(coalesce(p_utm_medium,'')),255),'');
  campaign_value text := nullif(left(trim(coalesce(p_utm_campaign,'')),255),'');
begin
  select * into page_row from public.landing_pages where slug=lower(trim(coalesce(p_slug,''))) limit 1;
  if not found then raise exception 'Landing Page não encontrada'; end if;
  if p_nome is null or length(trim(p_nome)) not between 1 and 160 then raise exception 'Informe seu nome'; end if;
  if length(digits) in (10,11) then
    normalized_phone := '55'||digits;
  elsif length(digits) in (12,13) and left(digits,2)='55' then
    normalized_phone := digits;
  elsif (left(trim(coalesce(p_telefone,'')),1)='+' or left(trim(coalesce(p_telefone,'')),2)='00') and length(digits) between 8 and 15 then
    normalized_phone := case when left(digits,2)='00' then substring(digits from 3) else digits end;
  else
    raise exception 'Informe um WhatsApp válido com DDD';
  end if;

  select am.agency_id,am.role into agency_id,agency_role
    from public.agency_members am where am.user_id=page_row.corretor_id limit 1;
  if page_row.lead_visibilidade='Agencia' and agency_id is not null and agency_role in ('Dono','Colaborador') then
    visibility := 'Agencia';
  end if;

  if page_row.property_id is not null then
    select * into property_row from public.properties where id=page_row.property_id;
    if found then
      client_profile := jsonb_build_object(
        'property_id',property_row.id,'tipos',jsonb_build_array(property_row.tipo),
        'finalidade',jsonb_build_array(case when property_row.finalidade='Aluguel' then 'Alugar' else 'Comprar' end),
        'orcamentoMax',property_row.preco,'orcamentoMin',property_row.preco*0.8,
        'estado',coalesce(property_row.estado,''),'cidade',coalesce(property_row.cidade,''),
        'bairros',case when coalesce(property_row.bairro,'')='' then '[]'::jsonb else jsonb_build_array(property_row.bairro) end,
        'bairrosEvitar','[]'::jsonb,'quartosMin',property_row.quartos,'vagasMin',property_row.vagas,
        'areaMin',property_row.area_util,'caracteristicas',to_jsonb(property_row.caracteristicas),
        'descricao_livre','Interesse em '||page_row.titulo,
        'prioridades',jsonb_build_object('localizacao',5,'preco',5,'tamanho',3,'lazer',3,'acabamento',3)
      );
    end if;
  end if;
  if client_profile is null then
    client_profile := jsonb_build_object(
      'tipos','[]'::jsonb,'finalidade','[]'::jsonb,'orcamentoMin',0,'orcamentoMax',0,
      'estado','','cidade','','bairros','[]'::jsonb,'bairrosEvitar','[]'::jsonb,
      'quartosMin',0,'vagasMin',0,'areaMin',0,'caracteristicas','[]'::jsonb,
      'descricao_livre','Interesse em '||page_row.titulo,
      'prioridades',jsonb_build_object('localizacao',5,'preco',5,'tamanho',3,'lazer',3,'acabamento',3)
    );
  end if;

  insert into public.clients(
    agency_id,corretor_id,nome,telefone,email,origem,campanha,status,funnel_stage,
    visibilidade,permitir_match,perfil_interesse,utm_source,utm_medium,utm_campaign
  ) values (
    agency_id,page_row.corretor_id,trim(p_nome),normalized_phone,'','LandingPage',
    left('LP: '||page_row.titulo||case when campaign_value is not null then ' · '||campaign_value else '' end,500),
    'Ativo','Novo Lead',visibility,true,client_profile,source_value,medium_value,campaign_value
  ) returning id into client_id;

  insert into public.landing_page_events(landing_page_id,property_id,event_type,session_id)
    values(page_row.id,page_row.property_id,'lead',p_session_id);
  return true;
end;
$$;
revoke all on function public.create_public_landing_lead(text,text,text,text,text,text,uuid) from public;
grant execute on function public.create_public_landing_lead(text,text,text,text,text,text,uuid) to anon, authenticated;

create or replace function public.get_landing_page_metrics(p_page_ids uuid[])
returns table(
  landing_page_id uuid, property_id uuid, event_type text,
  today_count bigint, last_7_days bigint, last_30_days bigint
)
language plpgsql security definer set search_path='' as $$
declare today_start timestamptz := ((now() at time zone 'America/Sao_Paulo')::date::timestamp at time zone 'America/Sao_Paulo');
begin
  if auth.uid() is null or coalesce(cardinality(p_page_ids),0)>100 then return; end if;
  return query
    with owned_pages as (
      select lp.id,lp.property_id from public.landing_pages lp
      where lp.corretor_id=auth.uid() and lp.id=any(coalesce(p_page_ids,'{}'::uuid[]))
    ), event_kinds(event_type) as (
      values ('page_view'::text),('interest_click'::text),('whatsapp_click'::text),('lead'::text)
    )
    select p.id,p.property_id,k.event_type,
      count(e.id) filter (where e.created_at>=today_start),
      count(e.id) filter (where e.created_at>=today_start-interval '6 days'),
      count(e.id) filter (where e.created_at>=today_start-interval '29 days')
    from owned_pages p cross join event_kinds k
    left join public.landing_page_events e on e.landing_page_id=p.id and e.event_type=k.event_type
    group by p.id,p.property_id,k.event_type;
end;
$$;
revoke all on function public.get_landing_page_metrics(uuid[]) from public, anon;
grant execute on function public.get_landing_page_metrics(uuid[]) to authenticated;

commit;
