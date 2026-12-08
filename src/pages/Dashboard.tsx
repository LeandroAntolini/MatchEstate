import { useQuery } from '@tanstack/react-query';
import { ArrowUpRight, CalendarCheck, CheckCircle2, FileText, Loader2, Users } from 'lucide-react';
import { Link } from 'react-router-dom';
import { supabase } from '../integrations/supabase/client';
import { todayInSaoPaulo } from '../lib/client-followups';
import { useAppStore } from '../store';

type DashboardClient = {
  id: string;
  corretor_id: string;
  visibilidade: string;
  status: string;
  funnel_stage: string;
};
type FollowupRow = { client_id: string; due_on: string | null };
type DashboardVisit = {
  id: string;
  client_id: string;
  clients: Pick<DashboardClient, 'corretor_id' | 'visibilidade' | 'status'>;
};

const TERMINAL_STAGES = new Set(['Venda Concluída', 'Perdido / Arquivado']);
const OPEN_PROPOSAL_STAGES = new Set([
  'Proposta Enviada',
  'Aguardando Resposta',
  'Assinando Contrato',
  'Finalizando Compra',
]);

export default function Dashboard() {
  const { user, globalViewMode } = useAppStore();
  const isPartner = user?.role === 'Parceiro';

  const indicators = useQuery({
    queryKey: ['dashboard_indicators', user?.id, globalViewMode, user?.role],
    enabled: !!user?.id,
    staleTime: 30_000,
    queryFn: async () => {
      const { data: allClients, error: clientsError } = await supabase
        .from('clients')
        .select('id, corretor_id, visibilidade, status, funnel_stage')
        .neq('status', 'Inativo');
      if (clientsError) throw clientsError;

      let followupRows: FollowupRow[] = [];
      let visitRows: DashboardVisit[] = [];
      if (!isPartner) {
        const [followups, visits] = await Promise.all([
          supabase.from('client_followups').select('client_id, due_on').returns<FollowupRow[]>(),
          supabase.from('client_visits')
            .select('id, client_id, clients!inner(corretor_id, visibilidade, status)')
            .eq('status', 'Agendada')
            .neq('clients.status', 'Inativo')
            .returns<DashboardVisit[]>(),
        ]);
        if (followups.error) throw followups.error;
        if (visits.error) throw visits.error;
        followupRows = followups.data;
        visitRows = visits.data;
      }

      const visibleClients = (allClients ?? []).filter(client => {
        if (isPartner) return true; // RLS returns only explicitly shared clients.
        return globalViewMode === 'meu'
          ? client.corretor_id === user!.id && client.visibilidade === 'Privado'
          : client.visibilidade === 'Agencia';
      });
      const visibleIds = new Set(visibleClients.map(client => client.id));
      const today = todayInSaoPaulo();
      const clientsWithUpcomingFollowup = new Set(
        followupRows.filter(followup => followup.due_on && followup.due_on >= today).map(followup => followup.client_id),
      );

      return {
        clientsWithoutReturn: isPartner ? null : visibleClients.filter(client => {
          if (TERMINAL_STAGES.has(client.funnel_stage)) return false;
          return !clientsWithUpcomingFollowup.has(client.id);
        }).length,
        scheduledVisits: isPartner ? null : visitRows.filter(visit => visibleIds.has(visit.client_id)).length,
        openProposals: visibleClients.filter(client => OPEN_PROPOSAL_STAGES.has(client.funnel_stage)).length,
        completedSales: visibleClients.filter(client => client.funnel_stage === 'Venda Concluída').length,
      };
    },
  });

  if (indicators.isLoading) {
    return <div role="status" className="flex items-center justify-center py-20 text-gray-500 gap-2">
      <Loader2 className="animate-spin text-secondary" size={22} /> Carregando indicadores...
    </div>;
  }

  if (indicators.error || !indicators.data) {
    return <main className="max-w-4xl space-y-4">
      <h1 className="text-2xl font-bold text-gray-900">Visão geral</h1>
      <div role="alert" className="rounded-2xl border bg-white p-6 space-y-3">
        <p className="text-gray-700">Não foi possível carregar os indicadores.</p>
        <button onClick={() => void indicators.refetch()} className="text-secondary font-semibold underline">Tentar novamente</button>
      </div>
    </main>;
  }

  const cards = [
    ...(isPartner ? [] : [{
      label: 'Clientes sem retorno', value: indicators.data.clientsWithoutReturn!,
      detail: 'Sem próxima ação futura', path: '/clientes?aba=sem-retorno', icon: Users, color: 'text-amber-700', bg: 'bg-amber-50',
    }, {
      label: 'Visitas agendadas', value: indicators.data.scheduledVisits!,
      detail: 'Inclui visitas pendentes de resultado', path: '/meu-dia', icon: CalendarCheck, color: 'text-blue-700', bg: 'bg-blue-50',
    }]),
    {
      label: 'Propostas abertas', value: indicators.data.openProposals,
      detail: 'Da proposta enviada à finalização', path: '/clientes?aba=propostas', icon: FileText, color: 'text-violet-700', bg: 'bg-violet-50',
    },
    {
      label: 'Vendas concluídas', value: indicators.data.completedSales,
      detail: 'Clientes com venda concluída', path: '/clientes?aba=vendas', icon: CheckCircle2, color: 'text-emerald-700', bg: 'bg-emerald-50',
    },
  ];

  return <main className="max-w-6xl space-y-6">
    <header>
      <h1 className="text-2xl font-bold text-gray-900">Visão geral</h1>
      <p className="mt-1 text-sm text-gray-500">
        {isPartner ? 'Indicadores dos clientes compartilhados com você.' : `Acompanhamento da carteira ${globalViewMode === 'meu' ? 'pessoal' : 'da imobiliária'}.`}
      </p>
    </header>

    <section aria-label="Indicadores da carteira" className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4">
      {cards.map(card => (
        <Link key={card.label} to={card.path} className="group rounded-2xl border border-gray-200 bg-white p-5 shadow-sm transition hover:border-secondary/30 hover:shadow-md focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-secondary">
          <div className="flex items-start justify-between gap-3">
            <span className={`rounded-xl p-3 ${card.bg}`}><card.icon size={21} className={card.color} /></span>
            <ArrowUpRight size={17} className="text-gray-300 transition group-hover:text-secondary" />
          </div>
          <p className="mt-5 text-3xl font-bold tabular-nums text-gray-900">{card.value}</p>
          <h2 className="mt-1 font-semibold text-gray-800">{card.label}</h2>
          <p className="mt-1 text-xs text-gray-500">{card.detail}</p>
        </Link>
      ))}
    </section>
  </main>;
}
