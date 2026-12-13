create or replace function private.save_client_followup(p_client_id uuid,p_action text,p_due_on date,p_expected_version integer)
returns void language plpgsql security definer set search_path='' as $$
declare current_version integer;
begin
  if auth.uid() is null or not private.record_access('client',p_client_id,true) then raise exception 'Sem permissão para este cliente'; end if;
  perform id from public.clients where id=p_client_id for update;
  if not found then raise exception 'Cliente indisponível'; end if;
  if p_action is null or length(trim(p_action))>500 or (trim(p_action)<>'' and p_due_on is null) or (trim(p_action)='' and p_due_on is not null) then
    raise exception 'Preencha a próxima ação e a data, ou deixe ambos vazios';
  end if;
  select version into current_version from public.client_followups where client_id=p_client_id;
  if coalesce(current_version,0) is distinct from p_expected_version then raise exception 'A próxima ação foi alterada. Recarregue antes de salvar'; end if;
  if current_version is null then
    insert into public.client_followups(client_id,action,due_on) values(p_client_id,trim(p_action),p_due_on);
  else
    update public.client_followups set action=trim(p_action),due_on=p_due_on,
      cadence_step=null,cadence_anchor=null,is_automatic=false,
      completed_at=case when p_due_on is null then now() else null end
    where client_id=p_client_id;
  end if;
end;
$$;
revoke all on function private.save_client_followup(uuid,text,date,integer) from public,anon,authenticated;
grant execute on function private.save_client_followup(uuid,text,date,integer) to authenticated;
create or replace function public.save_client_followup(p_client_id uuid,p_action text,p_due_on date,p_expected_version integer)
returns void language sql security invoker set search_path='' as $$
  select private.save_client_followup(p_client_id,p_action,p_due_on,p_expected_version)
$$;
revoke all on function public.save_client_followup(uuid,text,date,integer) from public,anon,authenticated;
grant execute on function public.save_client_followup(uuid,text,date,integer) to authenticated;
grant execute on function public.register_client_contact(uuid,text,text,date,integer,uuid) to authenticated;
