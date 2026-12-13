import { useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { CalendarClock, Check, Clock3, Loader2 } from 'lucide-react';
import toast from 'react-hot-toast';
import { supabase } from '../integrations/supabase/client';
import { completeClientFollowup, deferClientFollowup } from '../lib/client-followup-actions';
import { cadenceSchedule, displayFollowupDate, todayInSaoPaulo } from '../lib/client-followups';
import type { ClientFollowup } from '../lib/client-followups';
import { ContactEditor } from './ContactEditor';

type Interaction = { id: string; channel: string; template_key: string; message: string; created_at: string };
const formatStamp = (value: string) => new Intl.DateTimeFormat('pt-BR', { dateStyle: 'short', timeStyle: 'short' }).format(new Date(value));

export function ClientFollowupPanel({ clientId, clientName, archived = false, cancelled = false }: { clientId: string; clientName: string; archived?: boolean; cancelled?: boolean }) {
  const cache = useQueryClient();
  const [editor, setEditor] = useState<'contact' | 'followup' | null>(null);
  const followup = useQuery({
    queryKey: ['client_followup', clientId],
    queryFn: async () => {
      const { data, error } = await supabase.from('client_followups').select('*').eq('client_id', clientId).maybeSingle();
      if (error) throw error;
      return data as ClientFollowup | null;
    },
  });
  const history = useQuery({
    queryKey: ['client_followup_history', clientId],
    queryFn: async () => {
      const { data, error } = await supabase.from('client_interactions').select('id,channel,template_key,message,created_at').eq('client_id', clientId).order('created_at', { ascending: false }).limit(20);
      if (error) throw error;
      return data as Interaction[];
    },
  });
  const refresh = async () => Promise.all([
    cache.invalidateQueries({ queryKey: ['client_followup', clientId] }),
    cache.invalidateQueries({ queryKey: ['client_followup_history', clientId] }),
    cache.invalidateQueries({ queryKey: ['my_day'] }),
    cache.invalidateQueries({ queryKey: ['dashboard_indicators'] }),
  ]);
  const defer = useMutation({ mutationFn: (days: 1 | 3 | 7) => deferClientFollowup(clientId, days), onSuccess: async () => { await refresh(); toast.success('Retorno adiado.'); }, onError: () => toast.error('Não foi possível adiar o retorno.') });
  const complete = useMutation({ mutationFn: () => completeClientFollowup(clientId), onSuccess: async () => { await refresh(); toast.success('Retorno concluído.'); }, onError: () => toast.error('Não foi possível concluir o retorno.') });
  const today = todayInSaoPaulo();
  const schedule = followup.data ? cadenceSchedule(followup.data) : [];
  const showCadence = !!followup.data?.is_automatic && schedule.length > 0;
  return <section aria-labelledby="followup-panel-title" className="rounded-2xl border border-gray-200 bg-white p-5 sm:p-6 space-y-5">
    <header className="flex items-center gap-3"><CalendarClock className="text-secondary" size={21} /><div><h3 id="followup-panel-title" className="font-bold text-gray-900">Cadência de retorno</h3><p className="text-xs text-gray-500">Histórico das mensagens e próxima ação.</p></div></header>
    {followup.isLoading ? <p role="status" className="text-sm text-gray-500">Carregando próximo retorno...</p> : followup.error ? <p role="alert" className="text-sm text-red-700">Não foi possível carregar o retorno.</p> : followup.data?.due_on ? <div className="rounded-xl bg-gray-50 p-4 space-y-3">
      <div className="flex flex-wrap items-center justify-between gap-2"><div><p className="text-xs text-gray-500">Próximo retorno · {followup.data.is_automatic ? `D${[0,1,3,7,15][Math.min(followup.data.cadence_step ?? 0, 4)]}` : 'manual'}</p><p className="mt-1 font-semibold text-gray-900">{followup.data.action || 'Retornar ao cliente'}</p></div><span className="inline-flex items-center gap-1 text-sm font-medium text-gray-700"><Clock3 size={15} />{displayFollowupDate(followup.data.due_on)}{followup.data.due_on < today ? ' · atrasado' : ''}</span></div>
      {!archived && <div className="flex flex-wrap gap-2"><span className="w-full text-xs text-gray-500">Adiar para:</span>{([1,3,7] as const).map(days => <button key={days} disabled={defer.isPending || complete.isPending} onClick={() => defer.mutate(days)} className="min-h-10 rounded-lg border bg-white px-3 text-sm font-medium hover:border-secondary disabled:opacity-50">{days === 1 ? 'Amanhã' : `+${days} dias`}</button>)}<button disabled={defer.isPending || complete.isPending} onClick={() => complete.mutate()} className="inline-flex min-h-10 items-center gap-1 rounded-lg bg-gray-900 px-3 text-sm font-semibold text-white disabled:opacity-50"><Check size={15} />Concluir</button></div>}
    </div> : showCadence ? <div className="rounded-xl bg-gray-50 p-4"><p className="font-semibold text-gray-800">{cancelled ? 'Cadência cancelada' : 'Cadência concluída'}</p></div> : <p className="rounded-xl bg-gray-50 p-4 text-sm text-gray-600">Nenhum retorno agendado. Uma nova interação ou mudança de etapa reinicia a régua.</p>}
    {showCadence && <ol aria-label="Agenda completa da régua de retorno" className="grid grid-cols-2 gap-2 sm:grid-cols-5">{schedule.map(item => <li key={item.day} className={`rounded-lg border px-3 py-2 text-xs ${item.state === 'próximo' ? 'border-secondary/30 bg-secondary/5' : 'border-gray-100 bg-white'}`}><span className="block font-bold text-gray-800">{item.day}</span><time className="mt-1 block text-gray-600">{displayFollowupDate(item.dueOn)}</time><span className="mt-1 block text-[10px] capitalize text-gray-400">{cancelled ? 'cancelado' : item.state}</span></li>)}</ol>}
    {!archived && !cancelled && <div className="flex flex-col gap-2 sm:flex-row"><button onClick={() => setEditor('contact')} className="min-h-10 rounded-lg bg-secondary px-4 py-2 text-sm font-semibold text-white">Registrar atendimento</button><button onClick={() => setEditor('followup')} className="min-h-10 rounded-lg border px-4 py-2 text-sm font-semibold">Personalizar retorno</button></div>}
    <div><h4 className="mb-2 text-sm font-semibold text-gray-900">Envios confirmados no WhatsApp</h4>{history.isLoading ? <Loader2 size={17} className="animate-spin text-gray-400" /> : history.error ? <p role="alert" className="text-sm text-red-700">Não foi possível carregar o histórico.</p> : !history.data?.length ? <p className="text-sm text-gray-500">Ainda não há envios confirmados. Abrir o WhatsApp não registra a mensagem.</p> : <ol className="space-y-3">{history.data.map(item => <li key={item.id} className="rounded-xl border border-gray-100 p-3"><div className="flex flex-wrap justify-between gap-2"><span className="text-xs font-semibold text-gray-800">WhatsApp · {item.template_key.replaceAll('_', ' ')}</span><time className="text-xs text-gray-500">{formatStamp(item.created_at)}</time></div><p className="mt-2 whitespace-pre-wrap text-sm text-gray-600">{item.message}</p></li>)}</ol>}</div>
    {(defer.isPending || complete.isPending) && <span role="status" className="sr-only">Atualizando retorno...</span>}
    {editor && <ContactEditor clientId={clientId} clientName={clientName} followup={followup.data ?? null} mode={editor} onClose={() => setEditor(null)} />}
  </section>;
}

