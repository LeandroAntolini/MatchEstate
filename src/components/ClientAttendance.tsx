import { useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { CalendarCheck, Check, Loader2, MessageSquare } from 'lucide-react';
import toast from 'react-hot-toast';
import { getFollowup, saveFollowup } from '../lib/client-attendance';
import { displayFollowupDate } from '../lib/client-followups';
import { ContactEditor } from './ContactEditor';

export function ClientAttendance({ clientId, clientName, archived = false }: { clientId: string; clientName: string; archived?: boolean }) {
  const cache = useQueryClient();
  const [mode, setMode] = useState<'contact' | 'followup' | null>(null);
  const followup = useQuery({ queryKey: ['client_followup', clientId], queryFn: () => getFollowup(clientId) });
  const complete = useMutation({
    mutationFn: () => saveFollowup(clientId, '', null, followup.data!.version),
    onSuccess: async () => {
      await Promise.all([['client_followup', clientId], ['my_day']].map(queryKey => cache.invalidateQueries({ queryKey })));
      toast.success('Próxima ação concluída.');
    },
    onError: (error: Error) => { toast.error(error.message); void followup.refetch(); },
  });
  if (followup.isLoading) return <p role="status" className="text-sm text-gray-500">Carregando próximo retorno...</p>;
  if (followup.error) return <div role="alert" className="text-sm space-y-2"><p>Não foi possível carregar o próximo retorno.</p><button className="underline" onClick={() => void followup.refetch()}>Tentar novamente</button></div>;
  return <section aria-label="Próxima ação e atendimento" className="rounded-2xl border border-gray-200 bg-white p-5 space-y-4">
    <h3 className="font-bold flex items-center gap-2"><CalendarCheck size={20} className="text-secondary" /> Próxima ação</h3>
    {followup.data?.action ? <div><p className="font-medium break-words">{followup.data.action}</p><p className="text-sm text-gray-500 mt-1">Retorno em {displayFollowupDate(followup.data.due_on!)} · responsável pelo cliente</p></div> : <p className="text-sm text-gray-500">Nenhum retorno agendado.</p>}
    {archived ? <p className="text-sm text-amber-800">Cliente arquivado. Restaure-o na lista de clientes para retomar os atendimentos.</p> : <div className="flex flex-wrap gap-2">
      <button disabled={complete.isPending} className="inline-flex gap-2 items-center rounded-lg bg-secondary px-4 py-2 text-sm font-semibold text-white" onClick={() => setMode('contact')}><MessageSquare size={16} /> Registrar atendimento</button>
      <button disabled={complete.isPending} className="border rounded-lg px-4 py-2 text-sm" onClick={() => setMode('followup')}>{followup.data?.action ? 'Reagendar' : 'Agendar retorno'}</button>
      {followup.data?.action && <button disabled={complete.isPending} onClick={() => complete.mutate()} className="inline-flex items-center gap-2 border rounded-lg px-4 py-2 text-sm">{complete.isPending ? <Loader2 size={16} className="animate-spin" /> : <Check size={16} />} Concluir</button>}
    </div>}
    {mode && <ContactEditor clientId={clientId} clientName={clientName} followup={followup.data ?? null} mode={mode} onClose={() => setMode(null)} />}
  </section>;
}
