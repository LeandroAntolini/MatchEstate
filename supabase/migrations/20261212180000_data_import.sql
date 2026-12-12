begin;

-- Standalone/private property records are supported by the UI, so imports must
-- be allowed under the same ownership rules as private client records.
alter policy properties_insert on public.properties with check(
  corretor_id=(select auth.uid()) and (
    (visibilidade='Privado' and (agency_id is null or agency_id=(select private.current_agency())))
    or (visibilidade='Agencia' and agency_id=(select private.current_agency()) and private.agency_role(agency_id) in ('Dono','Colaborador'))
  )
);

create function public.import_client_row(
  p_nome text,
  p_telefone text,
  p_email text default '',
  p_origem text default 'Direto',
  p_interesse text default '',
  p_bairros text[] default '{}',
  p_orcamento_min numeric default 0,
  p_orcamento_max numeric default 0,
  p_visibilidade text default 'Privado'
)
returns table(client_id uuid,duplicate_id uuid,duplicate_name text)
language plpgsql security invoker set search_path='' as $$
declare
  actor uuid:=auth.uid();
  agency uuid:=private.current_agency();
  phone text:=private.contact_phone(p_telefone);
  visibility text:=coalesce(p_visibilidade,'Privado');
  origin text:=coalesce(nullif(trim(p_origem),''),'Direto');
  clean_bairros text[]:=array(select trim(item) from unnest(coalesce(p_bairros,'{}'::text[])) as entries(item) where length(trim(item))>0);
  found_id uuid;
  found_name text;
  created_id uuid;
begin
  if actor is null then raise exception 'Faça login para importar clientes'; end if;
  if p_nome is null or length(trim(p_nome)) not between 1 and 160 then raise exception 'Informe um nome com até 160 caracteres'; end if;
  if length(phone) not in (10,11) then raise exception 'WhatsApp inválido: informe DDD e número'; end if;
  if length(trim(coalesce(p_email,'')))>254 or (trim(coalesce(p_email,''))<>'' and trim(p_email) !~* '^[^[:space:]@]+@[^[:space:]@]+\.[^[:space:]@]+$') then raise exception 'E-mail inválido'; end if;
  if length(coalesce(p_interesse,''))>2000 or cardinality(clean_bairros)>30 or exists(select 1 from unnest(clean_bairros) as entries(item) where length(item)>100) then raise exception 'Interesse ou bairros excedem o limite permitido'; end if;
  if coalesce(p_orcamento_min,0)<0 or coalesce(p_orcamento_max,0)<0 or coalesce(p_orcamento_min,0)>99999999999999 or coalesce(p_orcamento_max,0)>99999999999999 then raise exception 'Faixa de preço inválida'; end if;
  if origin not in ('Direto','Instagram','Facebook','Google','Indicação','Portal','Imobiliária','WhatsApp','LandingPage','Placa','TikTok') then raise exception 'Origem inválida'; end if;
  if visibility not in ('Privado','Agencia') then raise exception 'Visibilidade inválida'; end if;
  if visibility='Agencia' and (agency is null or private.agency_role(agency) not in ('Dono','Colaborador')) then raise exception 'Seu perfil não pode importar para a imobiliária'; end if;

  perform pg_advisory_xact_lock(hashtextextended(coalesce(agency,actor)::text||':'||phone,0));
  select c.id,c.nome into found_id,found_name from public.clients c
    where private.contact_phone(c.telefone)=phone
      and private.record_access('client',c.id)
    order by c.data_cadastro desc limit 1;
  if found_id is not null then
    return query select null::uuid,found_id,found_name;
    return;
  end if;

  insert into public.clients(corretor_id,agency_id,nome,telefone,email,origem,visibilidade,perfil_interesse,status,funnel_stage)
  values(actor,agency,trim(p_nome),phone,trim(coalesce(p_email,'')),origin,visibility,
    jsonb_build_object(
      'descricao_livre',trim(coalesce(p_interesse,'')),
      'bairros',to_jsonb(clean_bairros),
      'tipos','[]'::jsonb,'finalidade','[]'::jsonb,
      'orcamentoMin',coalesce(p_orcamento_min,0),'orcamentoMax',coalesce(p_orcamento_max,0),
      'quartosMin',0,'vagasMin',0,'areaMin',0,'caracteristicas','[]'::jsonb,
      'prioridades',jsonb_build_object('localizacao',5,'preco',5,'tamanho',3,'lazer',3,'acabamento',3)
    ),'Ativo','Novo Lead')
  returning id into created_id;
  return query select created_id,null::uuid,null::text;
end;
$$;
revoke all on function public.import_client_row(text,text,text,text,text,text[],numeric,numeric,text) from public,anon;
grant execute on function public.import_client_row(text,text,text,text,text,text[],numeric,numeric,text) to authenticated;

commit;
