begin;

alter table public.clients
  add column instagram_handle text check (instagram_handle is null or length(instagram_handle) <= 80),
  add column instagram_post_url text check (
    instagram_post_url is null or (length(instagram_post_url) <= 2000 and instagram_post_url ~* '^https?://')
  );

grant update(instagram_handle, instagram_post_url) on public.clients to authenticated;

create function public.create_quick_lead(
  p_nome text,
  p_telefone text,
  p_origem text default 'WhatsApp',
  p_interesse text default '',
  p_bairros text[] default '{}',
  p_visibilidade text default 'Privado'
)
returns table(client_id uuid, duplicate_id uuid, duplicate_name text)
language plpgsql security invoker set search_path='' as $$
declare
  actor uuid := auth.uid();
  agency uuid := private.current_agency();
  v_phone text := private.contact_phone(p_telefone);
  v_visibility text := coalesce(p_visibilidade, 'Privado');
  v_origin text := coalesce(p_origem, 'WhatsApp');
  v_duplicate_id uuid;
  v_duplicate_name text;
  v_created_id uuid;
begin
  if actor is null then raise exception 'Faça login para cadastrar o lead'; end if;
  if p_nome is null or length(trim(p_nome)) not between 1 and 160 then raise exception 'Informe o nome do lead'; end if;
  if length(v_phone) not in (10,11) then raise exception 'Informe um WhatsApp válido com DDD'; end if;
  if length(coalesce(p_interesse,'')) > 2000 or cardinality(coalesce(p_bairros,'{}')) > 30 then raise exception 'Confira o interesse e os bairros informados'; end if;
  if v_origin not in ('Direto','Instagram','Facebook','Google','Indicação','Portal','Imobiliária','WhatsApp','LandingPage','Placa','TikTok') then
    raise exception 'Origem de lead inválida';
  end if;
  if v_visibility not in ('Privado','Agencia') then raise exception 'Visibilidade inválida'; end if;
  if v_visibility='Agencia' and (agency is null or private.agency_role(agency) not in ('Dono','Colaborador')) then
    raise exception 'Seu perfil não pode cadastrar leads para a imobiliária';
  end if;

  -- Serialize concurrent creates in the same agency so two staff members cannot
  -- create the same WhatsApp lead at the same time.
  perform pg_advisory_xact_lock(hashtextextended(coalesce(agency,actor)::text || ':' || v_phone, 0));

  select c.id, c.nome into v_duplicate_id, v_duplicate_name
  from public.clients c
  where private.contact_phone(c.telefone)=v_phone
    and private.record_access('client', c.id, true)
  order by c.data_cadastro desc
  limit 1;

  if v_duplicate_id is not null then
    return query select null::uuid, v_duplicate_id, v_duplicate_name;
    return;
  end if;

  insert into public.clients(
    corretor_id, agency_id, nome, telefone, origem, visibilidade,
    perfil_interesse, status, funnel_stage
  ) values (
    actor, agency, trim(p_nome), v_phone, v_origin, v_visibility,
    jsonb_build_object(
      'descricao_livre', trim(coalesce(p_interesse,'')),
      'bairros', to_jsonb(coalesce(p_bairros,'{}'::text[])),
      'tipos', '[]'::jsonb, 'finalidade', '[]'::jsonb,
      'orcamentoMin', 0, 'orcamentoMax', 0, 'quartosMin', 0,
      'vagasMin', 0, 'areaMin', 0, 'caracteristicas', '[]'::jsonb,
      'prioridades', jsonb_build_object('localizacao',5,'preco',5,'tamanho',3,'lazer',3,'acabamento',3)
    ),
    'Ativo', 'Novo Lead'
  ) returning id into v_created_id;

  return query select v_created_id, null::uuid, null::text;
end;
$$;

revoke all on function public.create_quick_lead(text,text,text,text,text[],text) from public, anon;
grant execute on function public.create_quick_lead(text,text,text,text,text[],text) to authenticated;

commit;
