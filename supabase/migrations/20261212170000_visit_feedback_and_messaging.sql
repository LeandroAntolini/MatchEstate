begin;

alter table public.client_visits
  add column feedback_reason text check (feedback_reason in ('Preço','Tamanho','Bairro','Outro')),
  add column show_only_neighborhood boolean not null default true;

alter table public.clients
  add column match_feedback jsonb not null default '[]'::jsonb
    check (jsonb_typeof(match_feedback) = 'array');

create or replace function private.save_client_visit_with_feedback(
  p_id uuid, p_client_id uuid, p_property_id uuid, p_scheduled_at timestamptz,
  p_status text, p_outcome text, p_notes text, p_feedback_reason text,
  p_show_only_neighborhood boolean, p_expected_version integer
)
returns void language plpgsql security definer set search_path='' as $$
declare
  v_client public.clients;
  v_property public.properties;
  v_feedback jsonb;
begin
  if auth.uid() is null then raise exception 'Faça login para salvar a visita'; end if;
  if p_feedback_reason not in ('Preço','Tamanho','Bairro','Outro') then
    if p_feedback_reason is not null then raise exception 'Motivo do feedback inválido'; end if;
  end if;
  if p_status='Realizada' and p_outcome='Descartou' and p_feedback_reason is null then
    raise exception 'Informe o motivo para ajustar os próximos matches';
  end if;
  if p_status<>'Realizada' or p_outcome<>'Descartou' then p_feedback_reason:=null; end if;

  perform private.save_client_visit(p_id,p_client_id,p_property_id,p_scheduled_at,p_status,p_outcome,p_notes,p_expected_version);

  update public.client_visits
    set feedback_reason=p_feedback_reason,
        show_only_neighborhood=coalesce(p_show_only_neighborhood,true),
        version=version + case when feedback_reason is distinct from p_feedback_reason
          or show_only_neighborhood is distinct from coalesce(p_show_only_neighborhood,true) then 1 else 0 end,
        updated_at=case when feedback_reason is distinct from p_feedback_reason
          or show_only_neighborhood is distinct from coalesce(p_show_only_neighborhood,true) then now() else updated_at end,
        updated_by=case when feedback_reason is distinct from p_feedback_reason
          or show_only_neighborhood is distinct from coalesce(p_show_only_neighborhood,true) then auth.uid() else updated_by end
    where id=p_id and client_id=p_client_id;
  if not found then raise exception 'Visita indisponível'; end if;

  select * into v_client from public.clients where id=p_client_id;
  select * into v_property from public.properties where id=p_property_id;
  if v_client.id is null or v_property.id is null then raise exception 'Cliente ou imóvel indisponível'; end if;

  select coalesce(jsonb_agg(entry), '[]'::jsonb) into v_feedback
    from jsonb_array_elements(v_client.match_feedback) as entries(entry)
    where entry->>'visit_id' <> p_id::text;

  if p_feedback_reason is not null then
    v_feedback:=v_feedback || jsonb_build_array(jsonb_build_object(
      'visit_id',p_id::text,
      'reason',p_feedback_reason,
      'price',v_property.preco,
      'area',v_property.area_util,
      'neighborhood',v_property.bairro,
      'created_at',now()
    ));
  end if;
  update public.clients set match_feedback=v_feedback where id=p_client_id;
end;
$$;
revoke all on function private.save_client_visit_with_feedback(uuid,uuid,uuid,timestamptz,text,text,text,text,boolean,integer) from public,anon,authenticated;
grant execute on function private.save_client_visit_with_feedback(uuid,uuid,uuid,timestamptz,text,text,text,text,boolean,integer) to authenticated;

create or replace function public.save_client_visit_with_feedback(
  p_id uuid, p_client_id uuid, p_property_id uuid, p_scheduled_at timestamptz,
  p_status text, p_outcome text, p_notes text, p_feedback_reason text,
  p_show_only_neighborhood boolean, p_expected_version integer
)
returns void language sql security invoker set search_path='' as $$
  select private.save_client_visit_with_feedback(p_id,p_client_id,p_property_id,p_scheduled_at,p_status,p_outcome,p_notes,p_feedback_reason,p_show_only_neighborhood,p_expected_version)
$$;
revoke all on function public.save_client_visit_with_feedback(uuid,uuid,uuid,timestamptz,text,text,text,text,boolean,integer) from public,anon,authenticated;
grant execute on function public.save_client_visit_with_feedback(uuid,uuid,uuid,timestamptz,text,text,text,text,boolean,integer) to authenticated;

commit;
