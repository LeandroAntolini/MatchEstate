import { useMemo, useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { ArrowUpRight, BarChart3, CalendarCheck, CheckCircle2, FileText, Loader2, Users } from 'lucide-react';
import { Link } from 'react-router-dom';
import { supabase } from '../integrations/supabase/client';
import { daysSinceLastContact, todayInSaoPaulo } from '../lib/client-followups';
import { formatCount, formatCurrency } from '../lib/utils';
import { useAppStore } from '../store';

type DashboardClient = {
  id: string;
  corretor_id: string;
  visibilidade: string;
  status: string;
  funnel_stage: string;
  ultimo_contato: string | null;
  data_cadastro: string | null;
  origem: string;
  proposta_property_id: string | null;
};
type FollowupRow = { client_id: string; due_on: string | null; cadence_anchor: string | null };
type DashboardVisit = {
  id: string;
  client_id: string;
  updated_at: string;
};
type StageHistoryRow = { client_id: string; funnel_stage: string; entered_at: string; is_baseline: boolean };
type DashboardProperty = { id: string; preco: number; comissao_percentual: number };

const TERMINAL_STAGES = new Set(['Venda Concluída', 'Perdido / Arquivado']);
const OPEN_PROPOSAL_STAGES = new Set([
  'Proposta Enviada',
  'Aguardando Resposta',
  'Assinando Contrato',
  'Finalizando Compra',
]);
const FUNNEL_STAGES = [
  'Novo Lead', 'Em Atendimento', 'Visita Agendada', 'Proposta Enviada',
  'Aguardando Resposta', 'Assinando Contrato', 'Finalizando Compra', 'Venda Concluída',
];
const SOURCE_LABELS = ['Instagram', 'WhatsApp', 'Indicação', 'Facebook', 'Google', 'Portal', 'Imobiliária', 'LandingPage', 'Placa', 'TikTok', 'Direto'];
type DashboardPeriod = 'month' | '30d' | '90d';

function getDashboardRange(period: DashboardPeriod) {
  const today = todayInSaoPaulo();
  if (period === 'month') return { start: `${today.slice(0, 7)}-01`, today };
  const daysBack = period === '30d' ? 29 : 89;
  const startDate = new Date(`${today}T00:00:00Z`);
  startDate.setUTCDate(startDate.getUTCDate() - daysBack);
  return { start: startDate.toISOString().slice(0, 10), today };
}

function toSaoPauloBoundary(date: string) {
  return `${date}T00:00:00-03:00`;
}

function nextDate(date: string) {
  const next = new Date(`${date}T00:00:00Z`);
  next.setUTCDate(next.getUTCDate() + 1);
  return next.toISOString().slice(0, 10);
}

function dateInSaoPaulo(value: string | null) {
  if (!value) return '';
  if (!value.includes('T')) return value.slice(0, 10);
  const parts = new Intl.DateTimeFormat('en-CA', { timeZone: 'America/Sao_Paulo', year: 'numeric', month: '2-digit', day: '2-digit' }).formatToParts(new Date(value));
  const part = (key: string) => parts.find(item => item.type === key)?.value || '';
  return `${part('year')}-${part('month')}-${part('day')}`;
}

function formatResponseTime(hours: number | null) {
  if (hours === null) return 'Sem registros';
  const minutes = Math.round(hours * 60);
  if (minutes < 60) return `${minutes} min`;
  const wholeHours = Math.floor(minutes / 60);
  const remainingMinutes = minutes % 60;
  return remainingMinutes ? `${wholeHours} h ${remainingMinutes} min` : `${wholeHours} h`;
}

export default function Dashboard() {
  const { user, globalViewMode } = useAppStore();
  const isPartner = user?.role === 'Parceiro';
  const [period, setPeriod] = useState<DashboardPeriod>('month');
  const range = useMemo(() => getDashboardRange(period), [period]);
  const startAt = toSaoPauloBoundary(range.start);
  const endAt = toSaoPauloBoundary(nextDate(range.today));

  const indicators = useQuery({
    queryKey: ['dashboard_indicators', user?.id, globalViewMode, user?.role, period],
    enabled: !!user?.id,
    staleTime: 30_000,
    queryFn: async () => {
      const { data: allClients, error: clientsError } = await supabase
        .from('clients')
        .select('id, corretor_id, visibilidade, status, funnel_stage, ultimo_contato, data_cadastro, origem, proposta_property_id')
        .neq('status', 'Inativo');
      if (clientsError) throw clientsError;

      let followupRows: FollowupRow[] = [];
      let visitRows: DashboardVisit[] = [];
      const [stageHistoryResult, realizedVisitsResult, propertyResult] = await Promise.all([
        supabase.from('client_stage_history').select('client_id,funnel_stage,entered_at,is_baseline').eq('is_baseline', false).gte('entered_at', startAt).lt('entered_at', endAt).returns<StageHistoryRow[]>(),
        supabase.from('client_visits').select('id,client_id,updated_at').eq('status', 'Realizada').gte('updated_at', startAt).lt('updated_at', endAt).returns<DashboardVisit[]>(),
        supabase.from('properties').select('id,preco,comissao_percentual').returns<DashboardProperty[]>(),
      ]);
      if (stageHistoryResult.error) throw stageHistoryResult.error;
      if (realizedVisitsResult.error) throw realizedVisitsResult.error;
      if (propertyResult.error) throw propertyResult.error;
      const stageHistory = stageHistoryResult.data;
      const realizedVisitRows = realizedVisitsResult.data;
      const propertyRows = propertyResult.data;

      if (!isPartner) {
        const [followups, visits] = await Promise.all([
          supabase.from('client_followups').select('client_id, due_on, cadence_anchor').returns<FollowupRow[]>(),
          supabase.from('client_visits')
            .select('id, client_id, clients!inner(corretor_id, visibilidade, status)')
            .eq('status', 'Agendada')
            .neq('clients.status', 'Inativo')
            .returns<Array<DashboardVisit & { clients: Pick<DashboardClient, 'corretor_id' | 'visibilidade' | 'status'> }>>(),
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
      const visibleHistory = stageHistory.filter(row => visibleIds.has(row.client_id));
      const maxReachedStage = new Map<string, number>();
      for (const row of visibleHistory) {
        const stageIndex = FUNNEL_STAGES.indexOf(row.funnel_stage as typeof FUNNEL_STAGES[number]);
        if (stageIndex < 0) continue;
        maxReachedStage.set(row.client_id, Math.max(maxReachedStage.get(row.client_id) ?? -1, stageIndex));
      }
      const funnel = FUNNEL_STAGES.map((stage, index) => {
        const reachedCount = [...maxReachedStage.values()].filter(maxIndex => maxIndex >= index).length;
        const previousReachedCount = index === 0 ? reachedCount : [...maxReachedStage.values()].filter(maxIndex => maxIndex >= index - 1).length;
        const currentCount = visibleClients.filter(client => client.funnel_stage === stage).length;
        return { stage, count: currentCount, conversion: index === 0 ? 100 : previousReachedCount > 0 ? Math.round(reachedCount / previousReachedCount * 100) : 0 };
      });
      const today = todayInSaoPaulo();
      const clientsWithUpcomingFollowup = new Set(
        followupRows.filter(followup => followup.due_on && followup.due_on >= today).map(followup => followup.client_id),
      );
      const followupsByClient = new Map(followupRows.map(row => [row.client_id, row]));

      const inRangeCreatedClients = visibleClients.filter(client => {
        const createdDate = dateInSaoPaulo(client.data_cadastro);
        return createdDate >= range.start && createdDate <= range.today;
      });
      const originTotals = new Map<string, { clients: number; sales: number }>();
      for (const source of SOURCE_LABELS) originTotals.set(source, { clients: 0, sales: 0 });
      for (const client of inRangeCreatedClients) {
        const source = client.origem || 'Direto';
        const current = originTotals.get(source) || { clients: 0, sales: 0 };
        current.clients += 1;
        originTotals.set(source, current);
      }
      const soldClientIds = new Set(visibleHistory.filter(row => row.funnel_stage === 'Venda Concluída').map(row => row.client_id));
      for (const clientId of soldClientIds) {
        const client = visibleClients.find(item => item.id === clientId);
        if (!client) continue;
        const source = client.origem || 'Direto';
        const current = originTotals.get(source) || { clients: 0, sales: 0 };
        current.sales += 1;
        originTotals.set(source, current);
      }
      const originStats = [...originTotals.entries()]
        .map(([source, counts]) => ({ source, ...counts }))
        .filter(item => item.clients > 0 || item.sales > 0)
        .sort((a, b) => b.clients - a.clients || b.sales - a.sales);

      const proposalsEnteredInRange = new Set(visibleHistory.filter(row => OPEN_PROPOSAL_STAGES.has(row.funnel_stage)).map(row => row.client_id));
      const openProposalClients = visibleClients.filter(client => OPEN_PROPOSAL_STAGES.has(client.funnel_stage));
      const propertiesById = new Map(propertyRows.map(property => [property.id, property] as [string, DashboardProperty]));
      const realizedVisits = isPartner ? null : realizedVisitRows.filter(visit => visibleIds.has(visit.client_id)).length;
      const expectedCommission = openProposalClients.reduce((sum, client) => {
        const property = client.proposta_property_id ? propertiesById.get(client.proposta_property_id) : undefined;
        return property ? sum + Number(property.preco || 0) * Number(property.comissao_percentual || 0) / 100 : sum;
      }, 0);
      const proposalsWithoutCommission = openProposalClients.filter(client => {
        const property = client.proposta_property_id ? propertiesById.get(client.proposta_property_id) : undefined;
        return !property || Number(property.comissao_percentual || 0) <= 0;
      }).length;

      const periodCohortIds = inRangeCreatedClients.map(client => client.id);
      let responseEvents: Array<{ client_id: string; at: string }> = [];
      if (!isPartner && periodCohortIds.length > 0) {
        const [evolution, interactions] = await Promise.all([
          supabase.from('client_evolution').select('client_id,data').eq('tipo', 'Atendimento').in('client_id', periodCohortIds),
          supabase.from('client_interactions').select('client_id,created_at').in('client_id', periodCohortIds),
        ]);
        if (evolution.error) throw evolution.error;
        if (interactions.error) throw interactions.error;
        responseEvents = [
          ...(evolution.data || []).map(row => ({ client_id: row.client_id, at: row.data })),
          ...(interactions.data || []).map(row => ({ client_id: row.client_id, at: row.created_at })),
        ];
      }
      const firstResponseHours = periodCohortIds.flatMap(clientId => {
        const client = inRangeCreatedClients.find(item => item.id === clientId);
        const createdAt = client?.data_cadastro ? Date.parse(client.data_cadastro) : NaN;
        if (!Number.isFinite(createdAt)) return [];
        const firstResponse = responseEvents.filter(event => event.client_id === clientId)
          .map(event => Date.parse(event.at)).filter(at => Number.isFinite(at) && at >= createdAt).sort((a, b) => a - b)[0];
        return firstResponse === undefined ? [] : [(firstResponse - createdAt) / 3_600_000];
      });

      return {
        clientsWithoutReturn: isPartner ? null : visibleClients.filter(client => {
          if (TERMINAL_STAGES.has(client.funnel_stage)) return false;
          return !clientsWithUpcomingFollowup.has(client.id);
        }).length,
        scheduledVisits: isPartner ? null : visitRows.filter(visit => visibleIds.has(visit.client_id)).length,
        openProposals: visibleClients.filter(client => OPEN_PROPOSAL_STAGES.has(client.funnel_stage)).length,
        completedSales: visibleClients.filter(client => client.funnel_stage === 'Venda Concluída').length,
        returnsToday: isPartner ? null : followupRows.filter(row => row.due_on === today && visibleIds.has(row.client_id)).length,
        noContactOver3Days: isPartner ? null : visibleClients.filter(client => !TERMINAL_STAGES.has(client.funnel_stage)
          && daysSinceLastContact(client, followupsByClient.get(client.id)?.cadence_anchor, today) > 3).length,
        analytics: {
          funnel,
          originStats,
          averageFirstResponseHours: firstResponseHours.length ? firstResponseHours.reduce((sum, hours) => sum + hours, 0) / firstResponseHours.length : null,
          firstResponseCount: firstResponseHours.length,
          realizedVisits,
          proposalsFromVisits: isPartner ? null : proposalsEnteredInRange.size,
          proposalVisitConversion: isPartner ? null : realizedVisits ? Math.round(proposalsEnteredInRange.size / realizedVisits * 100) : 0,
          expectedCommission,
          proposalsWithoutCommission,
          openProposalsCurrent: openProposalClients.length,
        },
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
      label: 'Retornos de hoje', value: indicators.data.returnsToday!,
      detail: 'Mensagens programadas para hoje', path: '/meu-dia?filtro=hoje', icon: CalendarCheck, color: 'text-emerald-700', bg: 'bg-emerald-50',
    }, {
      label: 'Sem retorno há mais de 3 dias', value: indicators.data.noContactOver3Days!,
      detail: 'Clientes que precisam de atenção', path: '/clientes?aba=sem-retorno-3dias', icon: Users, color: 'text-rose-700', bg: 'bg-rose-50',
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

    <section aria-label="Indicadores da carteira" className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-3">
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

    <section aria-label="Relatórios do período" className="space-y-5 rounded-3xl border border-gray-200 bg-white p-5 shadow-sm sm:p-7">
      <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
        <div><h2 className="flex items-center gap-2 text-lg font-bold text-gray-900"><BarChart3 size={20} className="text-secondary" /> Relatórios do período</h2><p className="mt-1 text-xs text-gray-500">Cadastros e mudanças de etapa no intervalo; a comissão considera as propostas ainda abertas na carteira.</p></div>
        <div role="group" aria-label="Período do relatório" className="flex gap-1 rounded-xl bg-gray-100 p-1">
          {([['month', 'Mês atual'], ['30d', 'Últimos 30 dias'], ['90d', 'Últimos 90 dias']] as Array<[DashboardPeriod, string]>).map(([value, label]) => <button key={value} type="button" aria-pressed={period === value} onClick={() => setPeriod(value)} className={`rounded-lg px-3 py-2 text-xs font-bold transition ${period === value ? 'bg-white text-secondary shadow-sm' : 'text-gray-500 hover:text-gray-700'}`}>{label}</button>)}
        </div>
      </div>

      <div>
        <h3 className="mb-1 text-sm font-bold text-gray-800">Funil de clientes</h3>
        <p className="mb-3 text-xs text-gray-500">A quantidade atual por etapa acompanha a carteira; conversão considera os avanços registrados no período.</p>
        <div className="grid grid-cols-2 gap-2 sm:grid-cols-4 xl:grid-cols-8">
          {indicators.data.analytics.funnel.map((step: any, index: number) => <div key={step.stage} className="min-w-0 rounded-xl border border-gray-100 bg-gray-50 p-3">
            <p className="min-h-8 text-[10px] font-semibold leading-tight text-gray-500">{step.stage}</p>
            <p className="mt-2 text-2xl font-black tabular-nums text-gray-900">{step.count}</p>
            <p className="mt-1 text-[10px] font-bold text-secondary">{index === 0 ? 'Base do funil' : `${step.conversion}% da etapa anterior`}</p>
          </div>)}
        </div>
      </div>

      <div className="grid gap-4 lg:grid-cols-3">
        <article className="rounded-2xl border border-gray-100 p-4">
          <h3 className="text-xs font-bold uppercase tracking-wide text-gray-500">Tempo médio até 1ª resposta</h3>
          <p className="mt-3 text-2xl font-black text-gray-900">{formatResponseTime(indicators.data.analytics.averageFirstResponseHours)}</p>
          <p className="mt-1 text-xs text-gray-500">Calculado em {formatCount(indicators.data.analytics.firstResponseCount, 'cliente')} com atendimento registrado.</p>
        </article>
        <article className="rounded-2xl border border-gray-100 p-4">
          <h3 className="text-xs font-bold uppercase tracking-wide text-gray-500">Visitas realizadas × propostas</h3>
          {isPartner ? <p className="mt-3 text-sm text-gray-500">Indicador disponível para corretores da carteira.</p> : <><p className="mt-3 text-xl font-black text-gray-900">{formatCount(indicators.data.analytics.realizedVisits, 'visita')} <span className="text-gray-300">→</span> {formatCount(indicators.data.analytics.proposalsFromVisits, 'proposta')}</p><p className="mt-1 text-xs text-gray-500">Propostas ÷ visitas realizadas: {indicators.data.analytics.proposalVisitConversion}%</p></>}
        </article>
        {!isPartner && <article className="rounded-2xl border border-gray-100 p-4">
          <h3 className="text-xs font-bold uppercase tracking-wide text-gray-500">Comissão prevista</h3>
          <p className="mt-3 text-2xl font-black text-gray-900">{formatCurrency(indicators.data.analytics.expectedCommission)}</p>
          <p className="mt-1 text-xs text-gray-500">{indicators.data.analytics.openProposalsCurrent} propostas abertas na carteira.</p>
          {indicators.data.analytics.proposalsWithoutCommission > 0 && <p className="mt-2 text-[11px] font-semibold text-amber-700">{indicators.data.analytics.proposalsWithoutCommission} sem imóvel vinculado ou percentual de comissão.</p>}
        </article>}
      </div>

      <div>
        <h3 className="mb-3 text-sm font-bold text-gray-800">Clientes cadastrados e vendas por origem</h3>
        {indicators.data.analytics.originStats.length === 0 ? <p className="rounded-xl bg-gray-50 p-4 text-sm text-gray-500">Nenhum cliente cadastrado neste período.</p> : <div className="overflow-x-auto rounded-xl border border-gray-100">
          <table className="w-full min-w-[440px] text-left text-sm">
            <thead className="bg-gray-50 text-[10px] font-bold uppercase tracking-wide text-gray-500"><tr><th className="px-4 py-3">Origem</th><th className="px-4 py-3 text-right">Clientes cadastrados</th><th className="px-4 py-3 text-right">Vendas</th></tr></thead>
            <tbody>{indicators.data.analytics.originStats.map((item: any) => <tr key={item.source} className="border-t border-gray-100"><td className="px-4 py-3 font-semibold text-gray-700">{item.source}</td><td className="px-4 py-3 text-right tabular-nums">{item.clients}</td><td className="px-4 py-3 text-right tabular-nums">{item.sales}</td></tr>)}</tbody>
          </table>
        </div>}
      </div>
    </section>
  </main>;
}
