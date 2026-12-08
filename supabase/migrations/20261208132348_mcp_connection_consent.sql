begin;
-- Two proofs are checked in the Edge Function before this service-only RPC.
create function public.link_mcp_identity(p_broker_id uuid, p_issuer text, p_subject text, p_client_id text)
returns uuid language plpgsql security invoker set search_path='' as $$
declare v_connection public.mcp_connections; v_id uuid;
begin
  if p_issuer is null or p_subject is null or p_client_id is null or
     length(trim(p_subject))=0 or length(trim(p_client_id))=0 then
    raise exception 'Identidade inválida';
  end if;
  -- A unique row and row lock serialize first consent and retries.
  insert into public.mcp_connections(broker_id,oauth_issuer,oauth_subject,oauth_client_id,expires_at)
    values(p_broker_id,p_issuer,p_subject,p_client_id,now()+interval '30 days')
    on conflict(oauth_issuer,oauth_subject,oauth_client_id) do nothing;
  select * into v_connection from public.mcp_connections
    where oauth_issuer=p_issuer and oauth_subject=p_subject and oauth_client_id=p_client_id for update;
  if v_connection.broker_id<>p_broker_id then raise exception 'Esta identidade já está vinculada a outra conta'; end if;
  update public.mcp_connections set revoked_at=null, expires_at=now()+interval '30 days'
    where id=v_connection.id returning id into v_id;
  return v_id;
end;
$$;
revoke all on function public.link_mcp_identity(uuid,text,text,text) from public,anon,authenticated;
grant execute on function public.link_mcp_identity(uuid,text,text,text) to service_role;
commit;
