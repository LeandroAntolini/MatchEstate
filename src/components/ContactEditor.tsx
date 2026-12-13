import { useEffect, useRef, useState } from 'react';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import toast from 'react-hot-toast';
import { Loader2, X } from 'lucide-react';
import { Link } from 'react-router-dom';
import { registerContact, saveFollowup } from '../lib/client-attendance';
import type { ClientFollowup } from '../lib/client-followups';
import { googleCalendarItemStatus, googleCalendarStatus, setGoogleCalendarItem } from '../lib/google-calendar';
import { useUnsavedChanges } from '../hooks/useUnsavedChanges';

const field = 'w-full rounded-lg border border-gray-300 px-3 py-2 focus:ring-2 focus:ring-secondary text-sm';
export function ContactEditor({ clientId, clientName, followup, mode, onClose }: {
  clientId: string; clientName: string; followup: ClientFollowup | null;
  mode: 'contact' | 'followup'; onClose: () => void;
}) {
  const dialog = useRef<HTMLDialogElement>(null);
  const cache = useQueryClient();
  const [initialFollowup] = useState(followup);
  const [description, setDescription] = useState('');
  const [attendanceStatus, setAttendanceStatus] = useState<'Em atendimento' | 'Aguardando cliente'>('Em atendimento');
  const [schedule, setSchedule] = useState(mode === 'followup');
  const [action, setAction] = useState(followup?.action ?? '');
  const [dueOn, setDueOn] = useState(followup?.due_on ?? '');
  const [calendarConnected, setCalendarConnected] = useState(false);
  const [calendarSync, setCalendarSync] = useState(false);
  const [initialCalendarSync, setInitialCalendarSync] = useState(false);
  const [calendarLoading, setCalendarLoading] = useState(true);
  const [calendarSyncError, setCalendarSyncError] = useState('');
  const request = useRef({ signature: '', id: crypto.randomUUID() });
  const dirty = !!description || attendanceStatus !== 'Em atendimento' || schedule !== (mode === 'followup') || action !== (initialFollowup?.action ?? '') || dueOn !== (initialFollowup?.due_on ?? '') || calendarSync !== initialCalendarSync;
  useEffect(() => { const element = dialog.current!; element.showModal(); return () => element.close(); }, []);
  useEffect(() => {
    let active = true;
    void Promise.all([googleCalendarStatus(), googleCalendarItemStatus('followup', clientId)]).then(([status, synced]) => {
      if (active) { setCalendarConnected(status.connected); setCalendarSync(synced); setInitialCalendarSync(synced); }
    }).catch(() => { if (active) setCalendarConnected(false); }).finally(() => { if (active) setCalendarLoading(false); });
    return () => { active = false; };
  }, [clientId]);
  const save = useMutation({
    mutationFn: async () => {
      if (mode === 'followup') return saveFollowup(clientId, action, dueOn || null, initialFollowup?.version ?? 0);
      const signature = JSON.stringify([description.trim(), schedule, action, dueOn]);
      if (request.current.signature !== signature) request.current = { signature, id: crypto.randomUUID() };
      await registerContact({ clientId, description, action: schedule ? action.trim() : null, dueOn: schedule ? dueOn || null : null, version: initialFollowup?.version ?? 0, requestId: request.current.id, attendanceStatus });
    },
    onSuccess: async () => {
      markSaved();
      await Promise.all([['client', clientId], ['clients'], ['client_evolution', clientId], ['client_followup', clientId], ['my_day']].map(queryKey => cache.invalidateQueries({ queryKey })));
      if (schedule || initialCalendarSync) {
        try { await setGoogleCalendarItem('followup', clientId, schedule && calendarSync); }
        catch { setCalendarSyncError('O atendimento foi salvo, mas o retorno não sincronizou. Tente novamente.'); return; }
      }
      toast.success(mode === 'contact' ? 'Atendimento registrado.' : 'Próxima ação salva.');
      onClose();
    },
  });
  const markSaved = useUnsavedChanges(dirty, save.isPending);
  const dismiss = () => { if (!save.isPending && (!dirty || window.confirm('Descartar as alterações deste atendimento?'))) onClose(); };
  async function retryCalendarSync() {
    try { await setGoogleCalendarItem('followup', clientId, calendarSync); setCalendarSyncError(''); toast.success('Retorno sincronizado.'); onClose(); }
    catch { setCalendarSyncError('Ainda não foi possível sincronizar. Tente novamente mais tarde.'); }
  }
  return <dialog ref={dialog} aria-labelledby="contact-title" onCancel={event => { event.preventDefault(); dismiss(); }} className="m-auto w-[calc(100%_-_2rem)] max-w-xl max-h-[90dvh] overflow-y-auto rounded-2xl p-6 backdrop:bg-black/40">
    <form className="space-y-5" onSubmit={event => { event.preventDefault(); save.mutate(); }}>
      <header className="flex items-start justify-between gap-4"><div><h2 id="contact-title" className="font-bold text-xl">{mode === 'contact' ? 'Registrar atendimento' : 'Próxima ação'}</h2><p className="text-sm text-gray-600 mt-1">{clientName}</p></div><button type="button" aria-label="Fechar atendimento" disabled={save.isPending} onClick={dismiss}><X size={20} /></button></header>
      {mode === 'contact' && <div><label htmlFor="contact-description" className="block text-sm font-semibold mb-2">O que aconteceu?</label><textarea id="contact-description" required maxLength={5000} rows={4} className={field} disabled={save.isPending} value={description} onChange={event => setDescription(event.target.value)} placeholder="Ex.: gostou do imóvel e pediu a tabela atualizada." /></div>}
      {mode === 'contact' && <div><label htmlFor="attendance-status" className="mb-1 block text-sm font-semibold">Situação depois deste contato</label><select id="attendance-status" value={attendanceStatus} disabled={save.isPending} onChange={event => setAttendanceStatus(event.target.value as typeof attendanceStatus)} className={field}><option value="Em atendimento">Conversei com o cliente / recebi resposta</option><option value="Aguardando cliente">Enviei mensagem e aguardo resposta</option></select></div>}
      {mode === 'contact' && <label className="flex gap-2 items-center text-sm"><input type="checkbox" checked={schedule} disabled={save.isPending} onChange={event => setSchedule(event.target.checked)} /> Agendar ou atualizar próximo retorno</label>}
      {schedule && <div className="space-y-3"><div><label htmlFor="followup-action" className="block text-sm font-semibold mb-1">Próxima ação</label><input id="followup-action" required maxLength={500} value={action} disabled={save.isPending} onChange={event => setAction(event.target.value)} placeholder="Ex.: enviar tabela ou ligar para confirmar visita" className={field} /></div><div><label htmlFor="followup-date" className="block text-sm font-semibold mb-1">Data do retorno</label><input id="followup-date" type="date" required value={dueOn} disabled={save.isPending} onChange={event => setDueOn(event.target.value)} className={field} /></div></div>}
      {schedule && <div className="rounded-xl border p-3 space-y-2"><label className="flex gap-2 items-start text-sm"><input type="checkbox" checked={calendarSync} disabled={save.isPending || calendarLoading || !calendarConnected} onChange={event => setCalendarSync(event.target.checked)} /><span>Sincronizar este retorno com a Agenda do Google</span></label>{calendarLoading ? <p className="text-xs text-gray-500">Conferindo a conexão...</p> : !calendarConnected ? <p className="text-xs text-gray-600">Conecte sua agenda para sincronizar. <Link className="underline text-secondary" to="/integracoes">Abrir integrações</Link></p> : <p className="text-xs text-gray-500">A atividade aparecerá no calendário MatchEstate.</p>}</div>}
      {calendarSyncError && <div role="alert" className="text-sm text-amber-800"><p>{calendarSyncError}</p><button type="button" className="underline mt-1" onClick={() => void retryCalendarSync()}>Tentar sincronizar</button></div>}
      {mode === 'contact' && !schedule && <p className="text-xs text-gray-500">O registro confirma uma interação real. A régua automática recomeça em D0 a partir de hoje.</p>}
      {save.error && <p role="alert" className="text-sm text-red-700">{save.error.message}</p>}
      <footer className="flex justify-end gap-3"><button type="button" onClick={dismiss} disabled={save.isPending} className="rounded-lg border px-4 py-2">Cancelar</button><button disabled={save.isPending} className="inline-flex items-center gap-2 bg-secondary text-white px-4 py-2 rounded-lg">{save.isPending && <Loader2 size={16} className="animate-spin" />} Salvar</button></footer>
    </form>
  </dialog>;
}

