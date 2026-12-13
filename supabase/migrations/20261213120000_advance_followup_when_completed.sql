begin;

create or replace function public.complete_client_followup(p_client_id uuid)
returns void
language plpgsql
security definer
set search_path=''
as $$
declare
  actor uuid:=auth.uid();
  c public.clients;
  f public.client_followups;
  v_offsets integer[]:=array[0,1,3,7,15];
  v_next smallint;
  v_today date:=(now() at time zone 'America/Sao_Paulo')::date;
  v_next_offset integer;
  v_current_offset integer;
  v_next_due date;
begin
  if actor is null or not private.record_access('client',p_client_id,true) then
    raise exception 'Sem permissão para este cliente';
  end if;
  select * into c from public.clients where id=p_client_id for update;
  if not found then raise exception 'Cliente indisponível'; end if;
  select * into f from public.client_followups where client_id=p_client_id for update;
  if f.client_id is null or f.due_on is null then raise exception 'Não há retorno aberto para concluir'; end if;

  if c.status='Inativo' or c.funnel_stage in ('Venda Concluída','Perdido / Arquivado') then
    update public.client_followups set action='',due_on=null,cadence_step=5,completed_at=now()
      where client_id=p_client_id;
    return;
  end if;

  if f.is_automatic and f.cadence_step between 0 and 3 then
    v_next:=f.cadence_step+1;
    v_current_offset:=v_offsets[f.cadence_step+1];
    v_next_offset:=v_offsets[v_next+1];
    v_next_due:=greatest(f.cadence_anchor+v_next_offset,v_today+(v_next_offset-v_current_offset));
    update public.client_followups set action='Retorno automático · D'||v_next_offset,
      due_on=v_next_due,cadence_step=v_next,completed_at=null where client_id=p_client_id;
  elsif f.is_automatic then
    update public.client_followups set action='',due_on=null,cadence_step=5,completed_at=now()
      where client_id=p_client_id;
  else
    update public.client_followups set action='',due_on=null,completed_at=now()
      where client_id=p_client_id;
  end if;
end;
$$;
revoke all on function public.complete_client_followup(uuid) from public,anon,authenticated;
grant execute on function public.complete_client_followup(uuid) to authenticated;

commit;
