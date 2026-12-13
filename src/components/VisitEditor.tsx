import { useEffect, useRef, useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Loader2, X } from 'lucide-react';
import toast from 'react-hot-toast';
import { supabase } from '../integrations/supabase/client';
import { saveClientVisit, VISIT_OUTCOMES } from '../lib/client-visits';
import type { ClientVisit } from '../lib/client-visits';
import { visitInputToIso, visitIsoToInput } from '../lib/visit-dates';
import { useUnsavedChanges } from '../hooks/useUnsavedChanges';
import { googleCalendarItemStatus, googleCalendarStatus, setGoogleCalendarItem } from '../lib/google-calendar';
import { Link } from 'react-router-dom';

export interface VisitClient { id: string; nome: string; telefone?: string | null; visibilidade: string; agency_id: string | null; status: string }
const field = 'w-full rounded-lg border border-gray-300 px-3 py-2 text-sm focus:ring-2 focus:ring-secondary';
export function VisitEditor({ client, visit, fixedPropertyId, fixedPropertyTitle, onClose }: { client: VisitClient; visit?: ClientVisit; fixedPropertyId?: string; fixedPropertyTitle?: string; onClose: () => void }) {
  const dialog = useRef<HTMLDialogElement>(null);
  const cache = useQueryClient();
  const [initial] = useState(visit);
  const [id] = useState(() => visit?.id ?? crypto.randomUUID());
  const [propertyId, setPropertyId] = useState(visit?.property_id ?? fixedPropertyId ?? '');
  const [date, setDate] = useState(visit ? visitIsoToInput(visit.scheduled_at) : '');
  const [status, setStatus] = useState<ClientVisit['status']>(visit?.status ?? 'Agendada');
  const [outcome, setOutcome] = useState(visit?.outcome ?? '');
  const [feedbackReason, setFeedbackReason] = useState<ClientVisit['feedback_reason']>(visit?.feedback_reason ?? null);
  const [notes, setNotes] = useState(visit?.notes ?? '');
  const [showOnlyNeighborhood, setShowOnlyNeighborhood] = useState(visit?.show_only_neighborhood ?? true);
  const [calendarConnected, setCalendarConnected] = useState(false);
  const [calendarSync, setCalendarSync] = useState(false);
  const [initialCalendarSync, setInitialCalendarSync] = useState(false);
  const [calendarLoading, setCalendarLoading] = useState(true);
  const [calendarSyncError, setCalendarSyncError] = useState('');
  const dirty = propertyId !== (initial?.property_id ?? fixedPropertyId ?? '') || date !== (initial ? visitIsoToInput(initial.scheduled_at) : '') || status !== (initial?.status ?? 'Agendada') || outcome !== (initial?.outcome ?? '') || feedbackReason !== (initial?.feedback_reason ?? null) || notes !== (initial?.notes ?? '') || showOnlyNeighborhood !== (initial?.show_only_neighborhood ?? true) || calendarSync !== initialCalendarSync;
  useEffect(() => { const element = dialog.current!; element.showModal(); return () => element.close(); }, []);
  useEffect(() => {
    let active = true;
    void Promise.all([googleCalendarStatus(), ...(initial ? [googleCalendarItemStatus('visit', initial.id)] : [])]).then(([connection, synced]) => {
      if (active) { setCalendarConnected(connection.connected); setCalendarSync(initial ? !!synced : connection.connected); setInitialCalendarSync(!!synced); }
    }).catch(() => { if (active) setCalendarConnected(false); }).finally(() => { if (active) setCalendarLoading(false); });
    return () => { active = false; };
  }, [initial]);
  const properties = useQuery({
    queryKey: ['visit_properties', client.id], enabled: !initial && !fixedPropertyId,
    queryFn: async () => {
      let query = supabase.from('properties').select('id,titulo').in('status', ['Disponível', 'Reservado']).order('titulo');
      if (client.visibilidade === 'Agencia') query = query.eq('visibilidade', 'Agencia').eq('agency_id', client.agency_id!);
      const { data, error } = await query;
      if (error) throw error;
      return data ?? [];
    },
  });
  const save = useMutation({
    mutationFn: () => saveClientVisit({ id, client_id: client.id, property_id: propertyId, scheduled_at: visitInputToIso(date), status, outcome: status === 'Realizada' ? outcome : '', feedback_reason: status === 'Realizada' && outcome === 'Descartou' ? feedbackReason : null, show_only_neighborhood: showOnlyNeighborhood, notes }, initial?.version ?? 0),
    onSuccess: async () => {
      markSaved();
      await Promise.all([['client_visits', client.id], ['my_day_visits'], ['client_evolution', client.id], ['client', client.id], ['clients'], ['client_matches', client.id], ['matches_clients_all'], ['matches_clients_count'], ['persisted_matches_count'], ['sidebar_persisted_matches']].map(queryKey => cache.invalidateQueries({ queryKey })));
      if (calendarSync || initialCalendarSync) {
        try { await setGoogleCalendarItem('visit', id, status !== 'Cancelada' && calendarSync); }
        catch { setCalendarSyncError('A visita foi salva, mas a sincronização falhou. Tente novamente.'); return; }
      }
      toast.success('Visita salva no histórico do cliente.');
      onClose();
    },
  });
  const markSaved = useUnsavedChanges(dirty, save.isPending);
  const dismiss = () => { if (!save.isPending && (!dirty || window.confirm('Descartar as alterações desta visita?'))) onClose(); };
  async function retryCalendarSync() {
    try { await setGoogleCalendarItem('visit', id, status !== 'Cancelada' && calendarSync); setCalendarSyncError(''); toast.success('Visita sincronizada.'); onClose(); }
    catch { setCalendarSyncError('Ainda não foi possível sincronizar. Tente novamente mais tarde.'); }
  }
  return <dialog ref={dialog} aria-labelledby="visit-title" onCancel={event => { event.preventDefault(); dismiss(); }} className="m-auto w-[calc(100%_-_2rem)] max-w-xl max-h-[90dvh] overflow-y-auto rounded-2xl p-6 backdrop:bg-black/40">
    <form onSubmit={event => { event.preventDefault(); save.mutate(); }}><fieldset disabled={save.isPending} className="min-w-0 space-y-4">
      <header className="flex justify-between gap-4"><div><h2 id="visit-title" className="text-xl font-bold">{initial ? 'Atualizar visita' : 'Agendar visita'}</h2><p className="text-sm text-gray-600 mt-1">{client.nome}</p></div><button aria-label="Fechar visita" type="button" onClick={dismiss}><X size={20} /></button></header>
      <div><label htmlFor="visit-property" className="block text-sm font-semibold mb-1">Imóvel</label>{fixedPropertyId && !initial ? <p id="visit-property" className="rounded-lg bg-gray-50 px-3 py-2 text-sm">{fixedPropertyTitle || 'Imóvel selecionado'}</p> : <select id="visit-property" required disabled={!!initial || properties.isLoading || !!properties.error} value={propertyId} onChange={event => setPropertyId(event.target.value)} className={field}>
        {initial ? <option value={initial.property_id}>{initial.properties?.titulo ?? 'Imóvel da visita'}</option> : <><option value="">Selecione um imóvel</option>{properties.data?.map(property => <option key={property.id} value={property.id}>{property.titulo}</option>)}</>}
      </select>}{!initial && !fixedPropertyId && properties.error && <p role="alert" className="text-sm text-red-700 mt-2">Não foi possível carregar os imóveis. <button type="button" onClick={() => void properties.refetch()} className="underline">Tentar novamente</button></p>}
        {!initial && !fixedPropertyId && !properties.isLoading && !properties.error && !properties.data?.length && <p className="text-sm text-gray-500 mt-2">Cadastre um imóvel disponível ou reservado{client.visibilidade === 'Agencia' ? ' na carteira da imobiliária' : ''} para agendar a visita.</p>}</div>
      <div><label htmlFor="visit-date" className="block text-sm font-semibold mb-1">Data e horário (Brasília)</label><input id="visit-date" type="datetime-local" required value={date} onChange={event => setDate(event.target.value)} className={field} /></div>
      {initial && <div><label htmlFor="visit-status" className="block text-sm font-semibold mb-1">Situação</label><select id="visit-status" value={status} onChange={event => setStatus(event.target.value as ClientVisit['status'])} className={field}><option>Agendada</option><option>Realizada</option><option>Cancelada</option></select></div>}
      {status === 'Realizada' && <div><label htmlFor="visit-outcome" className="block text-sm font-semibold mb-1">Feedback do cliente</label><select id="visit-outcome" required value={outcome} onChange={event => { setOutcome(event.target.value); if (event.target.value !== 'Descartou') setFeedbackReason(null); }} className={field}><option value="">Selecione o feedback</option>{VISIT_OUTCOMES.map(option => <option key={option} value={option}>{option === 'Descartou' ? 'Não gostou / descartou' : option}</option>)}</select></div>}
      {status === 'Realizada' && outcome === 'Descartou' && <div><label htmlFor="visit-feedback-reason" className="block text-sm font-semibold mb-1">O que não combinou?</label><select id="visit-feedback-reason" required value={feedbackReason ?? ''} onChange={event => setFeedbackReason((event.target.value || null) as ClientVisit['feedback_reason'])} className={field}><option value="">Selecione o motivo</option>{(['Preço','Tamanho','Bairro','Outro'] as const).map(reason => <option key={reason}>{reason}</option>)}</select><p className="mt-1 text-xs text-gray-500">Preço, tamanho e bairro ajustam a pontuação dos próximos matches. “Outro” fica registrado no histórico.</p></div>}
      <div><label htmlFor="visit-notes" className="block text-sm font-semibold mb-1">Observações (opcional)</label><textarea id="visit-notes" maxLength={3000} rows={3} value={notes} onChange={event => setNotes(event.target.value)} className={field} /></div>
      <label className="flex items-start gap-2 rounded-xl border p-3 text-sm"><input type="checkbox" checked={showOnlyNeighborhood} onChange={event => setShowOnlyNeighborhood(event.target.checked)} /><span>Na confirmação do WhatsApp, mostrar só o bairro (recomendado)</span></label>
      {status !== 'Cancelada' && <div className="rounded-xl border p-3 space-y-2"><label className="flex gap-2 items-start text-sm"><input type="checkbox" checked={calendarSync} disabled={save.isPending || calendarLoading || !calendarConnected} onChange={event => setCalendarSync(event.target.checked)} /><span>Sincronizar esta visita com a Agenda do Google</span></label>{calendarLoading ? <p className="text-xs text-gray-500">Conferindo a conexão...</p> : !calendarConnected ? <p className="text-xs text-gray-600">Conecte sua agenda para sincronizar. <Link className="underline text-secondary" to="/integracoes">Abrir integrações</Link></p> : <p className="text-xs text-gray-500">A atividade aparecerá no calendário MatchEstate.</p>}</div>}
      {calendarSyncError && <div role="alert" className="text-sm text-amber-800"><p>{calendarSyncError}</p><button type="button" className="underline mt-1" onClick={() => void retryCalendarSync()}>Tentar sincronizar</button></div>}
      {save.error && <p role="alert" className="text-sm text-red-700">{save.error.message}</p>}
      <footer className="flex justify-end gap-3"><button type="button" onClick={dismiss} className="border px-4 py-2 rounded-lg">Cancelar</button><button disabled={!propertyId || (!initial && !fixedPropertyId && (properties.isLoading || !!properties.error))} className="inline-flex items-center gap-2 rounded-lg bg-secondary text-white px-4 py-2 disabled:opacity-50">{save.isPending && <Loader2 size={16} className="animate-spin" />} Salvar visita</button></footer>
    </fieldset></form>
  </dialog>;
}
