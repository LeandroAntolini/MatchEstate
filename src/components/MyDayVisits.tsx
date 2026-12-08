import { useQuery } from '@tanstack/react-query';
import { Link } from 'react-router-dom';
import { supabase } from '../integrations/supabase/client';
import { useAppStore } from '../store';
import { displayVisitTime, visitDay } from '../lib/visit-dates';
import type { ClientVisit } from '../lib/client-visits';

type DayVisit = ClientVisit & { clients: { nome: string; corretor_id: string; status: string } };
export function MyDayVisits({ today }: { today: string }) {
  const user = useAppStore(state => state.user);
  const visits = useQuery({
    queryKey: ['my_day_visits', user?.id], enabled: !!user?.id,
    queryFn: async () => {
      const { data, error } = await supabase.from('client_visits').select('*, clients!inner(nome,corretor_id,status), properties(titulo)')
        .eq('clients.corretor_id', user!.id).neq('clients.status', 'Inativo').eq('status', 'Agendada').order('scheduled_at').returns<DayVisit[]>();
      if (error) throw error;
      return data ?? [];
    },
  });
  return <section aria-label="Visitas agendadas" className="rounded-2xl border bg-white p-5 space-y-4"><h2 className="font-bold">Visitas agendadas</h2>
    {visits.isLoading ? <p role="status" className="text-sm text-gray-500">Carregando visitas...</p> : visits.error ? <div role="alert" className="text-sm"><p>Não foi possível carregar as visitas.</p><button className="underline" onClick={() => void visits.refetch()}>Tentar novamente</button></div> : !visits.data?.length ? <p className="text-sm text-gray-500">Nenhuma visita agendada. Você pode agendar no cadastro do cliente.</p> : <ul className="space-y-3">{visits.data.map(visit => {
      const day = visitDay(visit.scheduled_at);
      const label = day < today ? 'Pendente de resultado' : day === today ? 'Hoje' : 'Próxima';
      return <li key={visit.id} className="border-t pt-3 flex flex-col sm:flex-row sm:items-center justify-between gap-3"><div><p className="font-semibold text-sm">{visit.clients.nome} · {visit.properties?.titulo ?? 'Imóvel'}</p><p className={'text-sm mt-1 ' + (day < today ? 'text-amber-800' : 'text-gray-600')}>{displayVisitTime(visit.scheduled_at)} · {label}</p></div><Link className="text-secondary font-semibold text-sm shrink-0" to={'/clientes/' + visit.client_id}>Abrir cliente</Link></li>;
    })}</ul>}
  </section>;
}
