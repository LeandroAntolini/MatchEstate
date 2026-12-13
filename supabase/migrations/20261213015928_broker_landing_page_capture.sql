begin;

alter table public.broker_landing_pages
  add column if not exists pixel_id text not null default '' check (pixel_id = '' or pixel_id ~ '^[0-9]{5,20}$');

alter table public.clients
  add column if not exists utm_source text check (utm_source is null or length(utm_source) <= 255),
  add column if not exists utm_medium text check (utm_medium is null or length(utm_medium) <= 255),
  add column if not exists utm_campaign text check (utm_campaign is null or length(utm_campaign) <= 255),
  add column if not exists instagram_handle text check (instagram_handle is null or length(instagram_handle) <= 80),
  add column if not exists instagram_post_url text check (instagram_post_url is null or (length(instagram_post_url) <= 2000 and instagram_post_url ~* '^https?://'));
grant update(utm_source,utm_medium,utm_campaign,instagram_handle,instagram_post_url) on public.clients to authenticated;

create table public.broker_landing_page_events (
  id bigint generated always as identity primary key,
  broker_id uuid not null references public.profiles(id) on delete cascade,
  property_id uuid references public.properties(id) on delete set null,
  event_type text not null check (event_type in ('page_view','interest_click','whatsapp_click','lead')),
  session_id uuid,
  created_at timestamptz not null default now()
);
create index broker_landing_page_events_broker_date_idx on public.broker_landing_page_events(broker_id,created_at desc);
create index broker_landing_page_events_property_date_idx on public.broker_landing_page_events(property_id,created_at desc);
create unique index broker_landing_page_events_one_view_session_idx on public.broker_landing_page_events(broker_id,session_id)
  where event_type='page_view' and session_id is not null;
alter table public.broker_landing_page_events enable row level security;
revoke all on public.broker_landing_page_events from public,anon,authenticated;
grant all on public.broker_landing_page_events to service_role;

create function public.track_broker_landing_page_event(
  p_slug text,p_event_type text,p_property_id uuid default null,p_session_id uuid default null
) returns void language plpgsql security definer set search_path='' as $$
declare page_row public.broker_landing_pages;
begin
  if p_event_type not in ('page_view','interest_click','whatsapp_click') then return; end if;
  select * into page_row from public.broker_landing_pages where slug=lower(trim(coalesce(p_slug,''))) and published=true;
  if not found then return; end if;
  if p_event_type='page_view' and p_property_id is not null then return; end if;
  if p_event_type='interest_click' and (p_property_id is null or not (p_property_id=any(page_row.property_ids))) then return; end if;
  if p_event_type='whatsapp_click' and p_property_id is not null and not (p_property_id=any(page_row.property_ids)) then return; end if;
  insert into public.broker_landing_page_events(broker_id,property_id,event_type,session_id)
    values(page_row.broker_id,p_property_id,p_event_type,p_session_id) on conflict do nothing;
end;
$$;
revoke all on function public.track_broker_landing_page_event(text,text,uuid,uuid) from public;
grant execute on function public.track_broker_landing_page_event(text,text,uuid,uuid) to anon,authenticated;

create function public.create_broker_landing_page_lead(
  p_slug text,p_nome text,p_telefone text,p_property_id uuid default null,
  p_utm_source text default null,p_utm_medium text default null,p_utm_campaign text default null,p_session_id uuid default null
) returns uuid language plpgsql security definer set search_path='' as $$
declare
  page_row public.broker_landing_pages;
  property_row public.properties;
  agency uuid;
  visibility text := 'Privado';
  normalized_phone text := private.contact_phone(p_telefone);
  lead_profile jsonb;
  new_client_id uuid;
  campaign text := nullif(left(trim(coalesce(p_utm_campaign,'')),255),'');
begin
  select * into page_row from public.broker_landing_pages where slug=lower(trim(coalesce(p_slug,''))) and published=true;
  if not found then raise exception 'LandingPage não encontrada ou não publicada'; end if;
  if p_nome is null or length(trim(p_nome)) not between 1 and 160 then raise exception 'Informe seu nome'; end if;
  if length(normalized_phone) not in (10,11) then raise exception 'Informe um WhatsApp válido com DDD'; end if;

  select agency_id into agency from public.agency_members where user_id=page_row.broker_id limit 1;
  if p_property_id is not null then
    if not (p_property_id=any(page_row.property_ids)) then raise exception 'Imóvel não pertence a esta página'; end if;
    select * into property_row from public.properties where id=p_property_id and status='Disponível';
    if not found then raise exception 'Imóvel indisponível'; end if;
    if property_row.corretor_id<>page_row.broker_id and (agency is null or property_row.agency_id<>agency or property_row.visibilidade<>'Agencia') then
      raise exception 'Imóvel indisponível';
    end if;
    lead_profile:=jsonb_build_object(
      'property_id',property_row.id,'tipos',jsonb_build_array(property_row.tipo),
      'finalidade',jsonb_build_array(case when property_row.finalidade='Aluguel' then 'Alugar' else 'Comprar' end),
      'orcamentoMin',property_row.preco*0.8,'orcamentoMax',property_row.preco,'estado',coalesce(property_row.estado,''),
      'cidade',coalesce(property_row.cidade,''),'bairros',case when coalesce(property_row.bairro,'')='' then '[]'::jsonb else jsonb_build_array(property_row.bairro) end,
      'bairrosEvitar','[]'::jsonb,'quartosMin',property_row.quartos,'vagasMin',property_row.vagas,
      'areaMin',property_row.area_util,'caracteristicas',to_jsonb(property_row.caracteristicas),
      'descricao_livre','Interesse em '||property_row.titulo,
      'prioridades',jsonb_build_object('localizacao',5,'preco',5,'tamanho',3,'lazer',3,'acabamento',3)
    );
  else
    lead_profile:=jsonb_build_object('tipos','[]'::jsonb,'finalidade','[]'::jsonb,'orcamentoMin',0,'orcamentoMax',0,
      'estado','','cidade','','bairros','[]'::jsonb,'bairrosEvitar','[]'::jsonb,'quartosMin',0,'vagasMin',0,
      'areaMin',0,'caracteristicas','[]'::jsonb,'descricao_livre','Interesse em imóveis da LandingPage',
      'prioridades',jsonb_build_object('localizacao',5,'preco',5,'tamanho',3,'lazer',3,'acabamento',3));
  end if;

  insert into public.clients(corretor_id,agency_id,nome,telefone,email,origem,campanha,status,funnel_stage,visibilidade,permitir_match,perfil_interesse,utm_source,utm_medium,utm_campaign)
    values(page_row.broker_id,agency,trim(p_nome),normalized_phone,'','LandingPage',
      left('LandingPage'||case when campaign is null then '' else ' · '||campaign end,500),
      'Ativo','Novo Lead',visibility,true,lead_profile,
      nullif(left(trim(coalesce(p_utm_source,'')),255),''),nullif(left(trim(coalesce(p_utm_medium,'')),255),''),campaign)
    returning id into new_client_id;
  insert into public.broker_landing_page_events(broker_id,property_id,event_type,session_id)
    values(page_row.broker_id,p_property_id,'lead',p_session_id);
  return new_client_id;
end;
$$;
revoke all on function public.create_broker_landing_page_lead(text,text,text,uuid,text,text,text,uuid) from public;
grant execute on function public.create_broker_landing_page_lead(text,text,text,uuid,text,text,text,uuid) to anon,authenticated;

create function public.get_broker_landing_page_metrics()
returns table(property_id uuid,event_type text,today_count bigint,last_7_days bigint,last_30_days bigint)
language plpgsql security definer set search_path='' as $$
declare owner_id uuid:=auth.uid(); today_start timestamptz:=((now() at time zone 'America/Sao_Paulo')::date::timestamp at time zone 'America/Sao_Paulo');
begin
  if owner_id is null then raise exception 'Faça login para consultar as métricas'; end if;
  if not exists(select 1 from public.broker_landing_pages where broker_id=owner_id) then return; end if;
  return query with event_types(event_type) as (values('page_view'::text),('interest_click'::text),('whatsapp_click'::text),('lead'::text)),
  page_properties as (select unnest(property_ids) as property_id from public.broker_landing_pages where broker_id=owner_id),
  metric_rows as (
    select null::uuid as property_id,k.event_type,
      count(e.id) filter(where e.created_at>=today_start) as today_count,
      count(e.id) filter(where e.created_at>=today_start-interval '6 days') as last_7_days,
      count(e.id) filter(where e.created_at>=today_start-interval '29 days') as last_30_days
    from event_types k left join public.broker_landing_page_events e on e.broker_id=owner_id and e.event_type=k.event_type and e.property_id is null
    where k.event_type='page_view' group by k.event_type
    union all
    select p.property_id,k.event_type,
      count(e.id) filter(where e.created_at>=today_start),count(e.id) filter(where e.created_at>=today_start-interval '6 days'),
      count(e.id) filter(where e.created_at>=today_start-interval '29 days')
    from page_properties p cross join event_types k left join public.broker_landing_page_events e
      on e.broker_id=owner_id and e.property_id=p.property_id and e.event_type=k.event_type
    where k.event_type<>'page_view' group by p.property_id,k.event_type
  ) select * from metric_rows;
end;
$$;
revoke all on function public.get_broker_landing_page_metrics() from public,anon;
grant execute on function public.get_broker_landing_page_metrics() to authenticated;

commit;
