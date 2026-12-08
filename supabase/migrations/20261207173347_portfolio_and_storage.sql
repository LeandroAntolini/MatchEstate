begin;

create function private.current_agency() returns uuid language sql stable security definer set search_path='' as $$
  select agency_id from public.agency_members where user_id=(select auth.uid())
$$;

create table public.clients (
  id uuid primary key default gen_random_uuid(),
  agency_id uuid references public.agencies(id) default private.current_agency(),
  corretor_id uuid not null references public.profiles(id) default auth.uid(),
  nome text not null check(length(trim(nome)) between 1 and 160),
  telefone text not null default '' check(length(telefone)<=40),
  email text not null default '' check(length(email)<=254),
  cpf text check(length(cpf)<=20), foto text,
  origem text not null default 'Direto', campanha text default '',
  status text not null default 'Ativo' check(status in ('Ativo','Inativo','Negociando','Fechado')),
  funnel_stage text not null default 'Novo Lead' check(funnel_stage in ('Novo Lead','Em Atendimento','Visita Agendada','Proposta Enviada','Aguardando Resposta','Assinando Contrato','Finalizando Compra','Venda Concluída','Perdido / Arquivado')),
  visibilidade text not null default 'Agencia' check(visibilidade in ('Agencia','Privado')),
  permitir_match boolean not null default true,
  perfil_interesse jsonb not null default '{}' check(jsonb_typeof(perfil_interesse)='object'),
  data_cadastro timestamptz not null default now(), ultimo_contato timestamptz,
  check(visibilidade='Privado' or agency_id is not null)
);

create function private.valid_property_photos(p_id uuid,p_photos text[],p_main text) returns boolean
language sql immutable set search_path='' as $$
  select coalesce(cardinality(p_photos),0)<=20
    and not exists(select 1 from unnest(p_photos) p where p is null or p !~ ('^'||p_id::text||'/[a-f0-9-]+\.(jpg|png|webp)$'))
    and (p_main='' or p_main=any(p_photos))
$$;

create table public.properties (
  id uuid primary key default gen_random_uuid(),
  version integer not null default 1,
  agency_id uuid references public.agencies(id) default private.current_agency(),
  corretor_id uuid not null references public.profiles(id) default auth.uid(),
  titulo text not null check(length(trim(titulo)) between 1 and 200),
  unidade text default '', descricao text default '',
  tipo text not null default 'Apartamento', finalidade text not null default 'Venda' check(finalidade in ('Venda','Aluguel')),
  origem text not null default 'Interno' check(origem in ('Interno','Parceria')),
  status text not null default 'Disponível' check(status in ('Disponível','Reservado','Vendido','Locação','Inativo')),
  preco numeric(16,2) not null default 0 check(preco>=0),
  condominio numeric(14,2) default 0 check(condominio>=0), iptu numeric(14,2) default 0 check(iptu>=0),
  endereco text not null default '', bairro text not null default '', cidade text not null default '', estado text default '',
  quartos integer not null default 0 check(quartos>=0), suites integer not null default 0 check(suites>=0),
  vagas integer not null default 0 check(vagas>=0), area_util numeric(14,2) not null default 0 check(area_util>=0),
  sol text, andar integer, lazer_localizacao text, coordenadas jsonb,
  caracteristicas text[] not null default '{}',
  visibilidade text not null default 'Agencia' check(visibilidade in ('Agencia','Privado')),
  permitir_match boolean not null default true, exclusivo boolean not null default false,
  foto_principal text not null default '', fotos text[] not null default '{}',
  data_cadastro timestamptz not null default now(),
  constraint valid_property_photos check(private.valid_property_photos(id,fotos,foto_principal)),
  check(visibilidade='Privado' or agency_id is not null)
);

create index clients_agency_idx on public.clients(agency_id);
create index clients_broker_idx on public.clients(corretor_id);
create index properties_agency_idx on public.properties(agency_id);
create index properties_broker_idx on public.properties(corretor_id);

create function private.increment_property_version() returns trigger language plpgsql set search_path='' as $$
begin new.version:=old.version+1; return new; end;
$$;
revoke all on function private.increment_property_version() from public,anon,authenticated;
create trigger property_version before update on public.properties for each row execute function private.increment_property_version();

create table public.resource_shares (
  id uuid primary key default gen_random_uuid(),
  agency_id uuid not null references public.agencies(id),
  user_id uuid not null references public.profiles(id),
  client_id uuid references public.clients(id) on delete cascade,
  property_id uuid references public.properties(id) on delete cascade,
  created_at timestamptz not null default now(),
  check((client_id is null) <> (property_id is null)),
  unique(user_id,client_id), unique(user_id,property_id)
);
create index shares_agency_idx on public.resource_shares(agency_id);
create index shares_client_idx on public.resource_shares(client_id);
create index shares_property_idx on public.resource_shares(property_id);

create function private.record_access(p_kind text,p_id uuid,p_edit boolean default false,p_delete boolean default false) returns boolean
language plpgsql stable security definer set search_path='' as $$
declare v_user uuid:=auth.uid(); v_owner uuid; v_agency uuid; v_visibility text; v_role text;
begin
  if v_user is null then return false; end if;
  if p_kind='client' then
    select corretor_id,agency_id,visibilidade into v_owner,v_agency,v_visibility from public.clients where id=p_id;
  elsif p_kind='property' then
    select corretor_id,agency_id,visibilidade into v_owner,v_agency,v_visibility from public.properties where id=p_id;
  else return false;
  end if;
  if not found then return false; end if;
  v_role:=private.agency_role(v_agency);
  if v_owner=v_user and (v_visibility='Privado' or v_role in ('Dono','Colaborador')) then return true; end if;
  if v_visibility='Agencia' and v_role in ('Dono','Colaborador') then return not p_delete or v_role='Dono'; end if;
  if not p_edit and not p_delete and v_visibility='Agencia' and v_role='Parceiro' then
    return exists(select 1 from public.resource_shares where user_id=v_user and agency_id=v_agency
      and ((p_kind='client' and client_id=p_id) or (p_kind='property' and property_id=p_id)));
  end if;
  return false;
end;
$$;

-- Column grants prohibit reassigning identity/agency through direct browser updates.
do $$
declare t text; k text;
begin
  foreach t in array array['clients','properties'] loop
    k:=case when t='clients' then 'client' else 'property' end;
    execute format('alter table public.%I enable row level security',t);
    execute format('revoke all on public.%I from public,anon,authenticated',t);
    execute format('grant select,insert,delete on public.%I to authenticated',t);
    -- Anon SELECT returns zero rows; public pages cannot expose the private CRM.
    execute format('grant select on public.%I to anon',t);
    execute format('grant all on public.%I to service_role',t);
    execute format('create policy %I on public.%I for select to authenticated using((corretor_id=(select auth.uid()) and (visibilidade=''Privado'' or private.agency_role(agency_id) in (''Dono'',''Colaborador''))) or (visibilidade=''Agencia'' and private.agency_role(agency_id) in (''Dono'',''Colaborador'')) or private.record_access(%L,id))',t||'_read',t,k);
    execute format('create policy %I on public.%I for insert to authenticated with check(corretor_id=(select auth.uid()) and agency_id=(select private.current_agency()) and private.agency_role(agency_id) in (''Dono'',''Colaborador''))',t||'_insert',t);
    execute format('create policy %I on public.%I for update to authenticated using(private.record_access(%L,id,true)) with check(corretor_id=(select auth.uid()) or (visibilidade=''Agencia'' and private.agency_role(agency_id) in (''Dono'',''Colaborador'')))',t||'_update',t,k);
    execute format('create policy %I on public.%I for delete to authenticated using(private.record_access(%L,id,true,true))',t||'_delete',t,k);
  end loop;
end;
$$;
grant update(nome,telefone,email,cpf,foto,origem,campanha,status,funnel_stage,visibilidade,permitir_match,perfil_interesse,ultimo_contato) on public.clients to authenticated;
grant update(titulo,unidade,descricao,tipo,finalidade,origem,status,preco,condominio,iptu,endereco,bairro,cidade,estado,quartos,suites,vagas,area_util,sol,andar,lazer_localizacao,coordenadas,caracteristicas,visibilidade,permitir_match,exclusivo,foto_principal,fotos) on public.properties to authenticated;

alter table public.resource_shares enable row level security;
revoke all on public.resource_shares from public,anon,authenticated;
grant select on public.resource_shares to authenticated;
grant all on public.resource_shares to service_role;
create policy shares_read on public.resource_shares for select to authenticated using (
  user_id=(select auth.uid()) or private.record_access(case when client_id is not null then 'client' else 'property' end,coalesce(client_id,property_id),true)
);

create table public.client_evolution (
  id uuid primary key default gen_random_uuid(), client_id uuid not null references public.clients(id) on delete cascade,
  corretor_id uuid not null default auth.uid() references public.profiles(id),
  descricao text not null check(length(trim(descricao)) between 1 and 10000), data timestamptz not null default now()
);
create index evolution_client_idx on public.client_evolution(client_id);
create index evolution_broker_idx on public.client_evolution(corretor_id);
alter table public.client_evolution enable row level security;
revoke all on public.client_evolution from public,anon,authenticated;
grant select,insert on public.client_evolution to authenticated;
grant update(descricao) on public.client_evolution to authenticated;
grant all on public.client_evolution to service_role;
create policy history_read on public.client_evolution for select to authenticated using(private.record_access('client',client_id,true));
create policy history_insert on public.client_evolution for insert to authenticated with check(corretor_id=(select auth.uid()) and private.record_access('client',client_id,true));
create policy history_update on public.client_evolution for update to authenticated using(corretor_id=(select auth.uid()) and private.record_access('client',client_id,true)) with check(corretor_id=(select auth.uid()) and private.record_access('client',client_id,true));

create function private.touch_client_contact() returns trigger language plpgsql security definer set search_path='' as $$
begin
  update public.clients set ultimo_contato=new.data where id=new.client_id;
  return new;
end;
$$;
revoke all on function private.touch_client_contact() from public,anon,authenticated;
create trigger on_client_evolution after insert on public.client_evolution for each row execute function private.touch_client_contact();

create table public.matches (
  id uuid primary key default gen_random_uuid(), client_id uuid not null references public.clients(id) on delete cascade,
  property_id uuid not null references public.properties(id) on delete cascade,
  score numeric not null check(score between 0 and 100), status text not null default 'Novo' check(length(status)<=60),
  data_geracao timestamptz not null default now(), detalhes jsonb default '{}', unique(client_id,property_id)
);
create index matches_property_idx on public.matches(property_id);
alter table public.matches enable row level security;
revoke all on public.matches from public,anon,authenticated;
grant select,insert on public.matches to authenticated;
grant update(status,score,detalhes) on public.matches to authenticated;
grant all on public.matches to service_role;
create policy matches_read on public.matches for select to authenticated using(private.record_access('client',client_id,true) and private.record_access('property',property_id));
create policy matches_insert on public.matches for insert to authenticated with check(private.record_access('client',client_id,true) and private.record_access('property',property_id));
create policy matches_update on public.matches for update to authenticated using(private.record_access('client',client_id,true) and private.record_access('property',property_id)) with check(private.record_access('client',client_id,true) and private.record_access('property',property_id));

create function private.share_record(p_kind text,p_id uuid,p_user_id uuid,p_enabled boolean) returns void
language plpgsql security definer set search_path='' as $$
declare v_agency uuid; v_owner uuid; v_visibility text;
begin
  if auth.uid() is null then raise exception 'Sem permissão para compartilhar'; end if;
  perform 1 from public.profiles where id in (auth.uid(),p_user_id) order by id for update;
  if p_kind='client' then select agency_id,corretor_id,visibilidade into v_agency,v_owner,v_visibility from public.clients where id=p_id for update;
  elsif p_kind='property' then select agency_id,corretor_id,visibilidade into v_agency,v_owner,v_visibility from public.properties where id=p_id for update;
  else raise exception 'Tipo inválido'; end if;
  if not private.record_access(p_kind,p_id,true,true) then raise exception 'Sem permissão para compartilhar'; end if;
  if v_visibility<>'Agencia' then raise exception 'Somente registros da imobiliária podem ser compartilhados'; end if;
  -- Serialize with membership removal so shares cannot survive a revoked link.
  if not exists(select 1 from public.agency_members where user_id=p_user_id and agency_id=v_agency and role='Parceiro') then raise exception 'Destinatária precisa ser parceira desta equipe'; end if;
  if p_enabled then
    if p_kind='client' then insert into public.resource_shares(agency_id,user_id,client_id) values(v_agency,p_user_id,p_id) on conflict(user_id,client_id) do nothing;
    else insert into public.resource_shares(agency_id,user_id,property_id) values(v_agency,p_user_id,p_id) on conflict(user_id,property_id) do nothing; end if;
  else delete from public.resource_shares where user_id=p_user_id and ((p_kind='client' and client_id=p_id) or (p_kind='property' and property_id=p_id));
  end if;
end;
$$;

create function private.transfer_client(p_client_id uuid,p_broker_id uuid) returns void
language plpgsql security definer set search_path='' as $$
declare v_client public.clients%rowtype;
begin
  if auth.uid() is null then raise exception 'Sem permissão para transferir'; end if;
  perform 1 from public.profiles where id in (auth.uid(),p_broker_id) order by id for update;
  select * into v_client from public.clients where id=p_client_id for update;
  if not private.record_access('client',p_client_id,true,true) then raise exception 'Sem permissão para transferir'; end if;
  if v_client.visibilidade<>'Agencia' or not exists(select 1 from public.agency_members where agency_id=v_client.agency_id and user_id=p_broker_id and role in ('Dono','Colaborador')) then raise exception 'Destino deve ser integrante da equipe interna'; end if;
  update public.clients set corretor_id=p_broker_id where id=p_client_id;
end;
$$;

create or replace function private.remove_agency_member(p_agency_id uuid,p_user_id uuid) returns void
language plpgsql security definer set search_path='' as $$
declare v_role text; v_owner uuid;
begin
  if auth.uid() is null or p_user_id is null or (p_user_id<>auth.uid() and private.agency_role(p_agency_id) is distinct from 'Dono') then raise exception 'Somente a proprietária pode remover integrantes'; end if;
  perform 1 from public.profiles where id=p_user_id for update;
  select role into v_role from public.agency_members where agency_id=p_agency_id and user_id=p_user_id for update;
  if not found then raise exception 'Vínculo não encontrado'; end if;
  if v_role='Dono' then raise exception 'A proprietária não pode sair por este fluxo'; end if;
  select created_by into v_owner from public.agencies where id=p_agency_id;
  update public.clients set corretor_id=v_owner where agency_id=p_agency_id and corretor_id=p_user_id and visibilidade='Agencia';
  update public.properties set corretor_id=v_owner where agency_id=p_agency_id and corretor_id=p_user_id and visibilidade='Agencia';
  update public.clients set agency_id=null where agency_id=p_agency_id and corretor_id=p_user_id and visibilidade='Privado';
  update public.properties set agency_id=null where agency_id=p_agency_id and corretor_id=p_user_id and visibilidade='Privado';
  delete from public.resource_shares where agency_id=p_agency_id and user_id=p_user_id;
  delete from public.agency_members where agency_id=p_agency_id and user_id=p_user_id;
  update public.profiles set agency_id=null,updated_at=now() where id=p_user_id;
end;
$$;

create function public.share_record(p_kind text,p_id uuid,p_user_id uuid,p_enabled boolean) returns void
language sql security invoker set search_path='' as $$ select private.share_record(p_kind,p_id,p_user_id,p_enabled) $$;
create function public.transfer_client(p_client_id uuid,p_broker_id uuid) returns void
language sql security invoker set search_path='' as $$ select private.transfer_client(p_client_id,p_broker_id) $$;

-- Storage paths start with the record ID. A folder name never confers permission.
create function private.path_record_id(p_path text) returns uuid language sql immutable set search_path='' as $$
  select case when split_part(p_path,'/',1) ~ '^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$' then split_part(p_path,'/',1)::uuid else null end
$$;
insert into storage.buckets(id,name,public,file_size_limit,allowed_mime_types) values
 ('property-media','property-media',false,10485760,array['image/jpeg','image/png','image/webp']),
 ('client-documents','client-documents',false,10485760,array['application/pdf','image/jpeg','image/png']),
 ('avatars','avatars',true,5242880,array['image/jpeg','image/png','image/webp']);
create policy property_media_read on storage.objects for select to authenticated using(bucket_id='property-media' and private.record_access('property',private.path_record_id(name)) and (private.record_access('property',private.path_record_id(name),true) or exists(select 1 from public.properties where id=private.path_record_id(name) and name=any(fotos))));
create policy property_media_insert on storage.objects for insert to authenticated with check(bucket_id='property-media' and private.record_access('property',private.path_record_id(name),true));
create policy property_media_delete on storage.objects for delete to authenticated using(bucket_id='property-media' and private.record_access('property',private.path_record_id(name),true));
create policy client_documents_read on storage.objects for select to authenticated using(bucket_id='client-documents' and private.record_access('client',private.path_record_id(name),true));
create policy client_documents_insert on storage.objects for insert to authenticated with check(bucket_id='client-documents' and private.record_access('client',private.path_record_id(name),true));
create policy client_documents_delete on storage.objects for delete to authenticated using(bucket_id='client-documents' and private.record_access('client',private.path_record_id(name),true));
create policy avatars_read on storage.objects for select to authenticated using(bucket_id='avatars' and private.path_record_id(name)=(select auth.uid()));
create policy avatars_insert on storage.objects for insert to authenticated with check(bucket_id='avatars' and private.path_record_id(name)=(select auth.uid()));
create policy avatars_delete on storage.objects for delete to authenticated using(bucket_id='avatars' and private.path_record_id(name)=(select auth.uid()));

revoke all on function private.current_agency(),private.valid_property_photos(uuid,text[],text),private.record_access(text,uuid,boolean,boolean),private.share_record(text,uuid,uuid,boolean),private.transfer_client(uuid,uuid),private.path_record_id(text) from public,anon,authenticated;
grant execute on function private.current_agency(),private.valid_property_photos(uuid,text[],text),private.record_access(text,uuid,boolean,boolean),private.share_record(text,uuid,uuid,boolean),private.transfer_client(uuid,uuid),private.path_record_id(text) to authenticated;
revoke all on function public.share_record(text,uuid,uuid,boolean),public.transfer_client(uuid,uuid) from public,anon,authenticated;
grant execute on function public.share_record(text,uuid,uuid,boolean),public.transfer_client(uuid,uuid) to authenticated;

commit;
