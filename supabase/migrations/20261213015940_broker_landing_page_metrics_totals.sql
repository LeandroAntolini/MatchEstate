create or replace function public.get_broker_landing_page_metrics()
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
      count(e.id) filter(where e.created_at>=today_start),
      count(e.id) filter(where e.created_at>=today_start-interval '6 days'),
      count(e.id) filter(where e.created_at>=today_start-interval '29 days')
    from event_types k left join public.broker_landing_page_events e on e.broker_id=owner_id and e.event_type=k.event_type
    where k.event_type in ('page_view','lead','whatsapp_click') group by k.event_type
    union all
    select p.property_id,k.event_type,
      count(e.id) filter(where e.created_at>=today_start),count(e.id) filter(where e.created_at>=today_start-interval '6 days'),
      count(e.id) filter(where e.created_at>=today_start-interval '29 days')
    from page_properties p cross join event_types k left join public.broker_landing_page_events e
      on e.broker_id=owner_id and e.property_id=p.property_id and e.event_type=k.event_type
    where k.event_type in ('interest_click','whatsapp_click','lead') group by p.property_id,k.event_type
  ) select * from metric_rows;
end;
$$;
revoke all on function public.get_broker_landing_page_metrics() from public,anon;
grant execute on function public.get_broker_landing_page_metrics() to authenticated;
