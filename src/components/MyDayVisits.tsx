import { useQuery } from '@tanstack/react-query';
import { Link } from 'react-router-dom';
import { MessageCircle } from 'lucide-react';
import toast from 'react-hot-toast';
import { supabase } from '../integrations/supabase/client';
import { useAppStore } from '../store';
import { displayVisitTime, visitDay } from '../lib/visit-dates';
import { visitConfirmationUrl } from '../lib/client-visits';
import type { ClientVisit, VisitProperty } from '../lib/client-visits';

type DayVisit = ClientVisit & { clients: { nome: string; telefone: string | null; corretor_id: string; status: string; visibilidade: string }; properties: VisitProperty | null };
export function MyDayVisits({ today }: { today: string }) {
  const { user, globalViewMode } = useAppStore();
  const visits = useQuery({
    queryKey: ['my_day_visits', user?.id, globalViewMode], enabled: !!user?.id,
    queryFn: async () => {
      let query = supabase.from('client_visits').select('*, clients!inner(nome,telefone,corretor_id,status,visibilidade), properties(titulo,bairro,endereco,cidade,estado,coordenadas)')
        .neq('clients.status', 'Inativo').eq('status', 'Agendada');
      query = globalViewMode === 'agencia' ? query.eq('clients.visibilidade', 'Agencia') : query.eq('clients.corretor_id', user!.id);
      const { data, error } = await query.order('scheduled_at').returns<DayVisit[]>();
      if (error) throw error;
      return data ?? [];
    },
  });
  const tomorrow = (() => { const date = new Date(`${today}T00:00:00Z`); date.setUTCDate(date.getUTCDate() + 1); return date.toISOString().slice(0, 10); })();
  return <section aria-label="Visitas agendadas e confirmações" className="rounded-2xl border bg-white p-5 space-y-4"><div><h2 className="font-bold">Visitas agendadas</h2><p className="mt-1 text-xs text-gray-500">As visitas de amanhã aparecem aqui como tarefa de confirmação.</p></div>
    {visits.isLoading ? <p role="status" className="text-sm text-gray-500">Carregando visitas...</p> : visits.error ? <div role="alert" className="text-sm"><p>Não foi possível carregar as visitas...</p><button className="underline" onClick={() => void visits.refetch()}>Tentar novamente</button></div> : !visits.data?.length ? <p className="text-sm text-gray-500">Nenhuma visita agendada. Você pode agendar no cadastro do cliente ou do imóvel.</p> : <ul className="space-y-3">{visits.data.map(visit => {
      const day = visitDay(visit.scheduled_at);
      const label = day < today ? 'Pendente de resultado' : day === today ? 'Hoje' : 'Próxima';
      const confirmUrl = day >= today ? visitConfirmationUrl(visit) : null;
      return <li key={visit.id} className="border-t pt-3 flex flex-col sm:flex-row sm:items-center justify-between gap-3"><div><p className="font-semibold text-sm">{visit.clients.nome} · {visit.properties?.titulo ?? 'Imóvel'}</p><p className={'text-sm mt-1 ' + (day < today ? 'text-amber-800' : day === tomorrow ? 'font-semibold text-amber-800' : 'text-gray-600')}>{displayVisitTime(visit.scheduled_at)} · {day === tomorrow ? 'Tarefa: confirmar com o cliente amanhã' : label}</p></div><div className="flex flex-wrap items-center gap-3">{confirmUrl && <a href={confirmUrl} target="_blank" rel="noopener noreferrer" onClick={() => toast.success('WhatsApp aberto com a confirmação pronta.')} className="inline-flex min-h-10 items-center gap-2 rounded-lg bg-green-700 px-3 py-2 text-xs font-bold text-white"><MessageCircle size={15} /> Confirmar pelo WhatsApp</a>}<Link className="text-secondary font-semibold text-sm shrink-0" to={'/clientes/' + visit.client_id}>Abrir cliente</Link></div></li>;
    })}</ul>}
  </section>;
}
