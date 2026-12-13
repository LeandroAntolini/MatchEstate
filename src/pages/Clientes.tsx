"use client";

import React, { useState, useMemo, useRef } from 'react';
import { 
  Users, 
  Plus, 
  Search, 
  Edit2, 
  Archive,
  RotateCcw,
  LayoutGrid, 
  List as ListIcon,
  Columns3,
  Phone,
  Zap,
  ArrowRight,
  Loader2,
  Lock,
  Building,
  Filter,
  Home,
  DollarSign,
  MapPin,
  Calendar,
  User,
  History,
  Globe,
  AlertTriangle
} from 'lucide-react';
import { useNavigate, useSearchParams } from 'react-router-dom';
import { supabase } from '../integrations/supabase/client';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { cn, formatDate, formatCurrency, formatBrazilianPhone } from '../lib/utils';
import { useAppStore } from '../store';
import { useMatchCalculator } from '../hooks/useMatchCalculator';
import toast from 'react-hot-toast';
import { FunnelStage } from '../types';
import { daysSinceLastContact, todayInSaoPaulo } from '../lib/client-followups';

const FUNNEL_STAGES: FunnelStage[] = [
  'Novo Lead', 
  'Em Atendimento', 
  'Visita Agendada', 
  'Proposta Enviada', 
  'Aguardando Resposta', 
  'Assinando Contrato', 
  'Finalizando Compra', 
  'Venda Concluída', 
  'Perdido / Arquivado'
];

const CLIENT_STAGE_TABS = [
  { id: 'todos', label: 'Todos', stages: [] },
  { id: 'aguardando-primeiro-contato', label: 'Aguardando 1º contato', stages: [], attendanceStatus: 'Aguardando primeiro contato' },
  { id: 'aguardando-cliente', label: 'Aguardando cliente', stages: [], attendanceStatus: 'Aguardando cliente' },
  { id: 'leads', label: 'Leads e visitas', stages: ['Novo Lead', 'Em Atendimento', 'Visita Agendada'] },
  { id: 'propostas', label: 'Propostas abertas', stages: ['Proposta Enviada', 'Aguardando Resposta', 'Assinando Contrato', 'Finalizando Compra'] },
  { id: 'vendas', label: 'Vendas concluídas', stages: ['Venda Concluída'] },
  { id: 'sem-retorno', label: 'Sem retorno', stages: [] },
  { id: 'sem-retorno-3dias', label: '+3 dias sem retorno', stages: [] },
  { id: 'perdidos', label: 'Perdidos', stages: ['Perdido / Arquivado'] },
  { id: 'arquivados', label: 'Arquivados', stages: [] },
] as const;
const TERMINAL_CLIENT_STAGES = new Set(['Venda Concluída', 'Perdido / Arquivado']);

export default function Clientes() {
  const navigate = useNavigate();
  const [searchParams, setSearchParams] = useSearchParams();
  const selectedTab = searchParams.get('aba') === 'arquivados'
    ? CLIENT_STAGE_TABS[CLIENT_STAGE_TABS.length - 1]
    : CLIENT_STAGE_TABS.find(tab => tab.id === searchParams.get('aba')) ?? CLIENT_STAGE_TABS[0];
  const showArchived = selectedTab.id === 'arquivados';
  const { user, globalViewMode } = useAppStore();
  const queryClient = useQueryClient();
  const { calculateMatchScore } = useMatchCalculator();
  const [viewMode, setViewMode] = useState<'grid' | 'list' | 'kanban'>('list');
  const [searchTerm, setSearchTerm] = useState('');
  const [statusFilter, setStatusFilter] = useState<string>('Todos');
  const [draggedClientId, setDraggedClientId] = useState<string | null>(null);
  const [dragOverStage, setDragOverStage] = useState<string | null>(null);
  const cardWasDragged = useRef(false);


  const { data: clients = [], isLoading, error } = useQuery({
    queryKey: ['clients'],
    queryFn: async () => {
      const { data: clientsData, error: clientsError } = await supabase
        .from('clients')
        .select('*')
        .order('data_cadastro', { ascending: false });
      
      if (clientsError) throw clientsError;

      const { data: profilesData } = await supabase
        .from('profiles')
        .select('id, full_name');

      const profilesMap = (profilesData || []).reduce((acc: any, curr: any) => {
        acc[curr.id] = curr.full_name;
        return acc;
      }, {});

      return (clientsData || []).map(client => ({
        ...client,
        corretor_nome: profilesMap[client.corretor_id] || 'Desconhecido'
      }));
    }
  });

  const { data: followups = [], isLoading: followupsLoading, error: followupsError } = useQuery({
    queryKey: ['client_followups_for_tabs', user?.id, globalViewMode],
    enabled: selectedTab.id === 'sem-retorno' || selectedTab.id === 'sem-retorno-3dias' || viewMode === 'kanban',
    queryFn: async () => {
      const { data, error } = await supabase.from('client_followups').select('client_id, due_on, cadence_anchor');
      if (error) throw error;
      return data || [];
    },
  });

  const clientsWithUpcomingFollowup = useMemo(() => {
    const today = todayInSaoPaulo();
    return new Set(followups.filter(item => item.due_on && item.due_on >= today).map(item => item.client_id));
  }, [followups]);
  const clientsWithoutRecentContact = useMemo(() => {
    const anchors = new Map(followups.map(item => [item.client_id, item.cadence_anchor]));
    const today = todayInSaoPaulo();
    return new Set(clients.filter(client => !TERMINAL_CLIENT_STAGES.has(client.funnel_stage)
      && daysSinceLastContact(client, anchors.get(client.id), today) > 3).map(client => client.id));
  }, [clients, followups]);

  // Busca imóveis disponíveis para cálculo de matches em tempo real
  const { data: properties = [] } = useQuery({
    queryKey: ['properties_all_matching'],
    queryFn: async () => {
      const { data, error } = await supabase.from('properties').select('*').eq('status', 'Disponível');
      if (error) throw error;
      return data || [];
    }
  });

  // Busca matches persistidos para respeitar classificações manuais
  const { data: persistedMatches = [] } = useQuery({
    queryKey: ['persisted_matches_count'],
    queryFn: async () => {
      const { data, error } = await supabase.from('matches').select('*');
      if (error) throw error;
      return data || [];
    }
  });

  // Calcula a quantidade de matches reais por cliente em tempo real
  const realTimeMatchesCount = useMemo(() => {
    if (clients.length === 0 || properties.length === 0 || !user) return {};
    const counts: Record<string, number> = {};
    
    clients.forEach(client => {
      let count = 0;
      properties.forEach(property => {
        const isClientOwner = client.corretor_id === user.id;
        const isPropertyOwner = property.corretor_id === user.id;
        if (user.role !== 'Parceiro') {
          const canSeeClient = isClientOwner || client.visibilidade === 'Agencia';
          const canSeeProperty = isPropertyOwner || property.visibilidade === 'Agencia';
          if (canSeeClient && canSeeProperty) {
            const result = calculateMatchScore(client, property);
            const persisted = persistedMatches.find(m => m.client_id === client.id && m.property_id === property.id);
            if (persisted?.status === 'Descartado') return;
            const score = result.total;
            const status = persisted?.status || 'Novo';
            
            if (score >= 50 && status !== 'Terminado' && status !== 'Descartado') {
              count++;
            }
          }
        }
      });
      counts[client.id] = count;
    });
    return counts;
  }, [clients, properties, user, calculateMatchScore, persistedMatches]);

  const archiveClient = useMutation({
    mutationFn: async (client: {id: string; status: string}) => {
      const { error } = await supabase.from('clients').update({ status: client.status === 'Inativo' ? 'Ativo' : 'Inativo' }).eq('id', client.id).eq('status', client.status).select('id').single();
      if (error) throw new Error('Não foi possível alterar este cliente. Recarregue e tente novamente.');
    },
    onSuccess: async (_, client) => {
      await queryClient.invalidateQueries();
      toast.success(client.status === 'Inativo' ? 'Cliente restaurado.' : 'Cliente arquivado. Você pode restaurá-lo em “Arquivados”.');
    },
    onError: (error: Error) => toast.error(error.message),
  });

  const filteredClients = useMemo(() => {
    return clients.filter(client => {
      const matchesSearch = client.nome.toLowerCase().includes(searchTerm.toLowerCase()) ||
                           (client.telefone && client.telefone.includes(searchTerm));
      const matchesVisibility = user?.role === 'Parceiro' ? true : globalViewMode === 'meu'
        ? client.corretor_id === user?.id && client.visibilidade === 'Privado'
        : client.visibilidade === 'Agencia';
      const matchesStatus = statusFilter === 'Todos' || client.funnel_stage === statusFilter;
      let matchesStage = false;

      if (selectedTab.id === 'arquivados') {
        matchesStage = client.status === 'Inativo';
      } else if (client.status !== 'Inativo' && selectedTab.id === 'todos') {
        matchesStage = true;
      } else if (client.status !== 'Inativo' && selectedTab.id === 'sem-retorno') {
        matchesStage = !TERMINAL_CLIENT_STAGES.has(client.funnel_stage) && !clientsWithUpcomingFollowup.has(client.id);
      } else if (client.status !== 'Inativo' && selectedTab.id === 'sem-retorno-3dias') {
        matchesStage = clientsWithoutRecentContact.has(client.id);
      } else if (client.status !== 'Inativo' && 'attendanceStatus' in selectedTab) {
        matchesStage = client.attendance_status === selectedTab.attendanceStatus;
      } else if (client.status !== 'Inativo' && selectedTab.id === 'perdidos') {
        matchesStage = selectedTab.stages.some(stage => stage === client.funnel_stage);
      } else if (client.status !== 'Inativo') {
        matchesStage = selectedTab.stages.some(stage => stage === client.funnel_stage);
      }

      return matchesSearch && matchesVisibility && matchesStatus && matchesStage;
    });
  }, [clients, searchTerm, globalViewMode, statusFilter, user?.id, user?.role, selectedTab, clientsWithUpcomingFollowup, clientsWithoutRecentContact]);

  const kanbanClients = useMemo(() => clients.filter(client => {
    const matchesSearch = client.nome.toLowerCase().includes(searchTerm.toLowerCase())
      || (client.telefone && client.telefone.includes(searchTerm));
    const matchesVisibility = user?.role === 'Parceiro' ? true : globalViewMode === 'meu'
      ? client.corretor_id === user?.id && client.visibilidade === 'Privado'
      : client.visibilidade === 'Agencia';
    return client.status !== 'Inativo' && client.funnel_stage !== 'Perdido / Arquivado' && matchesSearch && matchesVisibility;
  }), [clients, searchTerm, globalViewMode, user?.id, user?.role]);

  const followupAnchorByClient = useMemo(() => new Map(followups.map(item => [item.client_id, item.cadence_anchor])), [followups]);

  const moveClientStage = useMutation({
    mutationFn: async ({ clientId, stage }: { clientId: string; stage: FunnelStage }) => {
      const { error } = await supabase.from('clients').update({ funnel_stage: stage }).eq('id', clientId).select('id').single();
      if (error) throw error;
    },
    onSuccess: async () => {
      await Promise.all([
        queryClient.invalidateQueries({ queryKey: ['clients'] }),
        queryClient.invalidateQueries({ queryKey: ['client_followups_for_tabs'] }),
        queryClient.invalidateQueries({ queryKey: ['my_day'] }),
        queryClient.invalidateQueries({ queryKey: ['dashboard_indicators'] }),
      ]);
      toast.success('Etapa atualizada; retorno D0 reiniciado.');
    },
    onError: (moveError: any) => toast.error(`Não foi possível mover o cliente: ${moveError.message}`),
    onSettled: () => { setDraggedClientId(null); setDragOverStage(null); },
  });

  const getDaysInStage = (client: any) => {
    const timestamp = client.funnel_stage_updated_at || client.data_cadastro;
    const parsed = timestamp ? Date.parse(timestamp) : Date.now();
    return Number.isFinite(parsed) ? Math.max(0, Math.floor((Date.now() - parsed) / 86_400_000)) : 0;
  };

  const getStatusColor = (stage: string) => {
    switch (stage) {
      case 'Novo Lead': return 'bg-blue-50 text-blue-600 border-blue-100';
      case 'Em Atendimento': return 'bg-indigo-50 text-indigo-600 border-indigo-100';
      case 'Visita Agendada': return 'bg-purple-50 text-purple-600 border-purple-100';
      case 'Proposta Enviada': return 'bg-amber-50 text-amber-600 border-amber-100';
      case 'Aguardando Resposta': return 'bg-orange-50 text-orange-600 border-orange-100';
      case 'Assinando Contrato': return 'bg-emerald-50 text-emerald-600 border-emerald-100';
      case 'Finalizando Compra': return 'bg-teal-50 text-teal-600 border-teal-100';
      case 'Venda Concluída': return 'bg-green-50 text-green-600 border-green-100';
      case 'Perdido / Arquivado': return 'bg-gray-50 text-gray-600 border-gray-100';
      default: return 'bg-gray-50 text-gray-600 border-gray-100';
    }
  };

  if (error || ((selectedTab.id === 'sem-retorno' || selectedTab.id === 'sem-retorno-3dias' || viewMode === 'kanban') && followupsError)) {
    return (
      <div className="p-12 text-center bg-white rounded-3xl border border-red-100 max-w-2xl mx-auto mt-10">
        <Users size={48} className="mx-auto text-red-200 mb-4" />
        <h2 className="text-xl font-bold text-gray-900 mb-2">Erro ao carregar clientes</h2>
        <p className="text-gray-500 mb-6">Não foi possível conectar ao banco de dados.</p>
        <button onClick={() => { void queryClient.invalidateQueries({ queryKey: ['clients'] }); if (selectedTab.id === 'sem-retorno' || selectedTab.id === 'sem-retorno-3dias' || viewMode === 'kanban') void queryClient.invalidateQueries({ queryKey: ['client_followups_for_tabs'] }); }} className="px-6 py-2 bg-secondary text-white rounded-xl font-bold">Tentar novamente</button>
      </div>
    );
  }

  return (
    <div className="space-y-6 animate-in fade-in slide-in-from-bottom-4 duration-700">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold text-gray-900">Clientes</h1>
          <p className="text-gray-500 text-sm">
            Gerenciando {globalViewMode === 'meu' ? 'suas captações privadas' : 'captações da agência'}.
          </p>
        </div>
        <div className="flex items-center gap-3">
          <button onClick={() => navigate('/clientes/novo')} className="flex items-center gap-2 px-4 py-2 bg-secondary text-white rounded-xl font-semibold text-sm hover:bg-secondary/90 shadow-md shadow-secondary/20"><Plus size={18} /> Novo Cliente</button>
        </div>
      </div>

      <div className="flex gap-2" role="group" aria-label="Situação dos clientes">
        <button
          aria-pressed={!showArchived}
          onClick={() => setSearchParams(current => { const next = new URLSearchParams(current); next.delete('aba'); return next; })}
          className={cn('px-4 py-2 rounded-lg border text-sm font-semibold', !showArchived && 'bg-primary text-white')}
        >Em atendimento</button>
        <button
          aria-pressed={showArchived}
          onClick={() => { setViewMode('list'); setSearchParams(current => { const next = new URLSearchParams(current); next.set('aba', 'arquivados'); return next; }); }}
          className={cn('px-4 py-2 rounded-lg border text-sm font-semibold', showArchived && 'bg-primary text-white')}
        >Arquivados</button>
      </div>
      {!showArchived && viewMode !== 'kanban' && (
        <div className="flex flex-wrap gap-2" role="group" aria-label="Filtrar clientes por etapa">
          {CLIENT_STAGE_TABS.filter(tab => tab.id !== 'arquivados').map(tab => {
            const isSelected = selectedTab.id === tab.id;
            return (
              <button
                key={tab.id}
                aria-pressed={isSelected}
                onClick={() => {
                  setSearchParams(current => {
                    const next = new URLSearchParams(current);
                    if (tab.id === 'todos') next.delete('aba');
                    else next.set('aba', tab.id);
                    return next;
                  });
                  setStatusFilter('Todos');
                }}
                className={cn('px-4 py-2 rounded-lg border text-sm font-semibold transition-colors', isSelected ? 'bg-primary text-white border-primary' : 'bg-white text-gray-600 hover:bg-gray-50')}
              >
                {tab.label}
              </button>
            );
          })}
        </div>
      )}
      <div className="flex flex-col md:flex-row items-center justify-between gap-4 bg-white p-2 rounded-2xl border border-gray-100 shadow-sm">
        <div className="flex min-w-0 w-full flex-col gap-3 sm:flex-row sm:items-center sm:flex-1">
          <div className="relative min-w-0 w-full flex-1">
            <Search className="absolute left-3 top-1/2 -translate-y-1/2 text-gray-400" size={16} />
            <input type="search" placeholder="Buscar cliente..." value={searchTerm} onChange={(e) => setSearchTerm(e.target.value)} className="w-full min-w-0 pl-9 pr-4 py-2 bg-gray-50 border-none rounded-xl focus:ring-2 focus:ring-secondary/20 outline-none text-sm" />
          </div>
          {viewMode !== 'kanban' && <div className="relative w-full sm:w-auto">
            <Filter className="absolute left-3 top-1/2 -translate-y-1/2 text-gray-400" size={14} />
            <select value={statusFilter} onChange={(e) => setStatusFilter(e.target.value)} className="w-full pl-9 pr-8 py-2 bg-gray-50 border-none rounded-xl focus:ring-2 focus:ring-secondary/20 outline-none text-sm font-medium appearance-none cursor-pointer sm:w-auto">
              <option value="Todos">Todos Status</option>
              {FUNNEL_STAGES.map(stage => <option key={stage} value={stage}>{stage}</option>)}
            </select>
          </div>}
        </div>
        <div className="flex self-end bg-gray-50 p-1 rounded-xl md:self-auto">
          <button onClick={() => setViewMode('list')} className={cn("p-1.5 rounded-lg", viewMode === 'list' ? "bg-white text-secondary shadow-sm" : "text-gray-400")}><ListIcon size={16} /></button>
          <button onClick={() => setViewMode('grid')} className={cn("p-1.5 rounded-lg", viewMode === 'grid' ? "bg-white text-secondary shadow-sm" : "text-gray-400")}><LayoutGrid size={16} /></button>
          {!showArchived && <button aria-label="Visão Kanban" title="Visão Kanban" onClick={() => { setStatusFilter('Todos'); setSearchParams(current => { const next = new URLSearchParams(current); next.delete('aba'); return next; }); setViewMode('kanban'); }} className={cn("p-1.5 rounded-lg", viewMode === 'kanban' ? "bg-white text-secondary shadow-sm" : "text-gray-400")}><Columns3 size={16} /></button>}
        </div>
      </div>

      {isLoading || ((selectedTab.id === 'sem-retorno' || selectedTab.id === 'sem-retorno-3dias' || viewMode === 'kanban') && followupsLoading) ? (
        <div className="flex items-center justify-center py-20"><Loader2 className="w-8 h-8 text-secondary animate-spin" /></div>
      ) : viewMode === 'kanban' ? (
        <div className="-mx-2 overflow-x-auto px-2 pb-4">
          <div className="flex min-h-[65vh] gap-4">
            {FUNNEL_STAGES.filter(stage => stage !== 'Perdido / Arquivado').map(stage => {
              const stageClients = kanbanClients.filter(client => client.funnel_stage === stage);
              return <section
                key={stage}
                aria-label={`${stage}: ${stageClients.length} clientes`}
                onDragOver={event => { event.preventDefault(); setDragOverStage(stage); }}
                onDragLeave={() => setDragOverStage(current => current === stage ? null : current)}
                onDrop={event => {
                  event.preventDefault();
                  const clientId = event.dataTransfer.getData('text/plain') || draggedClientId;
                  setDragOverStage(null);
                  if (clientId && clients.find(client => client.id === clientId)?.funnel_stage !== stage) moveClientStage.mutate({ clientId, stage });
                }}
                className={cn('w-[280px] shrink-0 rounded-2xl border p-3 transition-colors sm:w-[300px]', dragOverStage === stage ? 'border-secondary bg-secondary/5' : 'border-gray-200 bg-gray-50/80')}
              >
                <header className="sticky top-0 z-10 mb-3 flex items-center justify-between gap-2 rounded-xl bg-white/95 px-3 py-2 shadow-sm backdrop-blur">
                  <h2 className="text-xs font-bold text-gray-800">{stage}</h2>
                  <span className="rounded-full bg-gray-100 px-2 py-0.5 text-[10px] font-black text-gray-600">{stageClients.length}</span>
                </header>
                <div className="space-y-3">
                  {stageClients.map(client => {
                    const profile = client.perfil_interesse || {};
                    const types = Array.isArray(profile.tipos) ? profile.tipos.join(', ') : String(profile.tipos || '');
                    const neighborhoods = Array.isArray(profile.bairros) ? profile.bairros.join(', ') : String(profile.bairros || '');
                    const interest = profile.descricao_livre || [types, neighborhoods].filter(Boolean).join(' · ') || 'Interesse não informado';
                    const idleDays = daysSinceLastContact(client, followupAnchorByClient.get(client.id), todayInSaoPaulo());
                    const daysInStage = getDaysInStage(client);
                    return <article
                      key={client.id}
                      draggable={!moveClientStage.isPending}
                      onDragStart={event => { cardWasDragged.current = true; setDraggedClientId(client.id); event.dataTransfer.setData('text/plain', client.id); event.dataTransfer.effectAllowed = 'move'; }}
                      onDragEnd={() => { setDraggedClientId(null); setDragOverStage(null); window.setTimeout(() => { cardWasDragged.current = false; }, 250); }}
                      onClick={() => { if (cardWasDragged.current) { cardWasDragged.current = false; return; } navigate(`/clientes/${client.id}`); }}
                      onKeyDown={event => { if (event.key === 'Enter' || event.key === ' ') navigate(`/clientes/${client.id}`); }}
                      role="link"
                      tabIndex={0}
                      className={cn('cursor-grab rounded-xl border bg-white p-3 shadow-sm transition hover:border-secondary/40 hover:shadow-md active:cursor-grabbing', draggedClientId === client.id && 'opacity-50')}
                    >
                      <div className="flex items-start justify-between gap-2">
                        <div className="min-w-0"><h3 className="truncate text-sm font-bold text-gray-900">{client.nome}</h3><p className="mt-0.5 truncate text-[11px] text-gray-500">Origem: {client.origem || 'Direto'}</p></div>
                        <button type="button" aria-label={`Abrir ${client.nome}`} onClick={event => { event.stopPropagation(); navigate(`/clientes/${client.id}`); }} className="rounded p-1 text-gray-400 hover:text-secondary"><ArrowRight size={15} /></button>
                      </div>
                      <p className="mt-3 line-clamp-2 text-xs leading-relaxed text-gray-600">{interest}</p>
                      <div className="mt-3 flex flex-wrap items-center gap-2 text-[10px]">
                        <span className="rounded-full bg-blue-50 px-2 py-1 font-semibold text-blue-800">{client.attendance_status || 'Em atendimento'}</span>
                        <span className="rounded-full bg-gray-100 px-2 py-1 font-semibold text-gray-600">{daysInStage} {daysInStage === 1 ? 'dia' : 'dias'} na etapa</span>
                        {idleDays > 3 && client.funnel_stage !== 'Venda Concluída' && <span className="inline-flex items-center gap-1 rounded-full bg-rose-50 px-2 py-1 font-bold text-rose-700"><AlertTriangle size={11} /> {idleDays} dias sem retorno</span>}
                      </div>
                      <label className="sr-only" htmlFor={`move-client-${client.id}`}>Mover {client.nome} para outra etapa</label>
                      <select id={`move-client-${client.id}`} value="" disabled={moveClientStage.isPending} onClick={event => event.stopPropagation()} onChange={event => { event.stopPropagation(); if (event.target.value) moveClientStage.mutate({ clientId: client.id, stage: event.target.value as FunnelStage }); }} className="mt-3 w-full rounded-lg border border-gray-200 bg-white px-2 py-2 text-xs font-semibold text-gray-600 sm:hidden">
                        <option value="">Mover para…</option>
                        {FUNNEL_STAGES.filter(nextStage => nextStage !== stage).map(nextStage => <option key={nextStage} value={nextStage}>{nextStage}</option>)}
                      </select>
                    </article>;
                  })}
                  {stageClients.length === 0 && <p className="rounded-xl border border-dashed border-gray-300 px-3 py-8 text-center text-xs text-gray-400">Nenhum cliente nesta etapa</p>}
                </div>
              </section>;
            })}
          </div>
        </div>
      ) : filteredClients.length > 0 ? (
        <div className={cn("grid gap-4", viewMode === 'grid' ? "grid-cols-1 md:grid-cols-2 lg:grid-cols-3" : "grid-cols-1")}>
          {filteredClients.map((client) => {
            const mCount = realTimeMatchesCount[client.id] || 0;
            const isMe = client.corretor_id === user?.id;
            const perfil = client.perfil_interesse || {};

            return (
              <div key={client.id} className="bg-white rounded-2xl border border-gray-100 shadow-sm p-4 hover:shadow-md transition-all group relative flex flex-col">
                {/* Header: Nome, Status e Ações */}
                <div className="flex items-start justify-between gap-2">
                  <div className="flex items-center gap-3 min-w-0">
                    <div className="w-10 h-10 rounded-xl bg-indigo-50 flex items-center justify-center text-indigo-600 font-bold text-lg shrink-0">
                      {client.nome ? client.nome.charAt(0) : '?'}
                    </div>
                    <div className="min-w-0">
                      <div className="flex items-center gap-1.5">
                        <h3 className="font-bold text-gray-900 truncate text-sm group-hover:text-secondary transition-colors">{client.nome}</h3>
                        {client.visibilidade === 'Privado' ? <Lock size={10} className="text-gray-400" /> : <Building size={10} className="text-indigo-400" />}
                      </div>
                      <p className="text-[11px] text-gray-500 flex items-center gap-1"><Phone size={10} /> {formatBrazilianPhone(client.telefone)}</p>
                    </div>
                  </div>
                  <div className="flex items-center gap-0.5 shrink-0">
                    {(isMe || (user?.role === 'Dono' && client.agency_id === user.agencyId && client.visibilidade === 'Agencia')) && (
                      <>
                        <button onClick={() => navigate(`/clientes/editar/${client.id}`)} className="p-1.5 text-gray-400 hover:text-secondary rounded-lg transition-all"><Edit2 size={14} /></button>
                        <button aria-label={(showArchived ? 'Restaurar ' : 'Arquivar ') + client.nome} title={showArchived ? 'Restaurar cliente' : 'Arquivar cliente'} disabled={archiveClient.isPending} onClick={() => { if (showArchived || window.confirm('Arquivar ' + client.nome + '? Seu histórico será preservado e o cadastro poderá ser restaurado.')) archiveClient.mutate(client); }} className="p-1.5 text-gray-500 hover:text-secondary rounded-lg transition-all disabled:opacity-50">{showArchived ? <RotateCcw size={16} /> : <Archive size={16} />}</button>
                      </>
                    )}
                  </div>
                </div>

                {/* Status Badge */}
                <div className="mt-3">
                  <span className={cn("px-2 py-0.5 rounded-full text-[10px] font-bold border inline-block", getStatusColor(client.funnel_stage))}>
                    {client.funnel_stage}
                  </span>
                  <span className="ml-1.5 rounded-full border border-blue-100 bg-blue-50 px-2 py-0.5 text-[10px] font-bold text-blue-800 inline-block">{client.attendance_status || 'Em atendimento'}</span>
                </div>

                {/* Perfil de Interesse Compacto */}
                <div className="mt-3 grid grid-cols-1 gap-1.5 py-2.5 border-y border-gray-50">
                  <div className="flex items-center gap-2 text-[11px]">
                    <Home size={12} className="text-indigo-400 shrink-0" />
                    <span className="font-semibold text-gray-700 truncate">{perfil.tipos?.join(', ') || '---'}</span>
                    <span className="text-gray-300 mx-1">|</span>
                    <DollarSign size={12} className="text-emerald-500 shrink-0" />
                    <span className="font-bold text-gray-900">{formatCurrency(perfil.orcamentoMax || 0)}</span>
                  </div>
                  <div className="flex items-center gap-2 text-[11px]">
                    <MapPin size={12} className="text-rose-400 shrink-0" />
                    <span className="text-gray-600 truncate">{perfil.bairros?.join(', ') || 'Qualquer bairro'}</span>
                  </div>
                </div>

                {/* Metadata Grid */}
                <div className="mt-3 grid grid-cols-2 gap-x-4 gap-y-2">
                  <div className="min-w-0">
                    <p className="text-[9px] text-gray-400 uppercase font-bold tracking-wider flex items-center gap-1"><Globe size={9} /> Origem</p>
                    <p className="text-[11px] font-medium text-gray-700 truncate">{client.origem} {client.campanha && `• ${client.campanha}`}</p>
                  </div>
                  <div className="min-w-0">
                    <p className="text-[9px] text-gray-400 uppercase font-bold tracking-wider flex items-center gap-1"><User size={9} /> Responsável</p>
                    <p className="text-[11px] font-medium text-gray-700 truncate">{client.corretor_nome}</p>
                  </div>
                  <div className="min-w-0">
                    <p className="text-[9px] text-gray-400 uppercase font-bold tracking-wider flex items-center gap-1"><Calendar size={9} /> Cadastro</p>
                    <p className="text-[11px] font-medium text-gray-700">{formatDate(client.data_cadastro)}</p>
                  </div>
                  <div className="min-w-0">
                    <p className="text-[9px] text-gray-400 uppercase font-bold tracking-wider flex items-center gap-1"><History size={9} /> Último Contato</p>
                    <p className="text-[11px] font-medium text-gray-700">{client.ultimo_contato ? formatDate(client.ultimo_contato) : 'N/A'}</p>
                  </div>
                </div>

                {/* Footer */}
                <div className="mt-4 pt-3 border-t border-gray-50 flex items-center justify-between">
                  {mCount > 0 ? (
                    <div className="flex items-center gap-1 bg-amber-50 text-amber-600 px-2 py-0.5 rounded-md">
                      <Zap size={12} className="fill-amber-600" />
                      <span className="text-[10px] font-black">{mCount} Match{mCount > 1 ? 'es' : ''}</span>
                    </div>
                  ) : (
                    <span className="text-[10px] text-gray-400 italic">Sem Matches</span>
                  )}
                  <button onClick={() => navigate(`/clientes/${client.id}`)} className="flex items-center gap-1 text-[11px] font-bold text-secondary hover:translate-x-0.5 transition-transform">
                    Ver Perfil <ArrowRight size={12} />
                  </button>
                </div>
              </div>
            );
          })}
        </div>
      ) : (
        <div className="p-16 text-center bg-white rounded-3xl border border-dashed border-gray-200">
          <Users size={40} className="mx-auto text-gray-300 mb-3" />
          <h3 className="text-base font-bold text-gray-900">Nenhum cliente encontrado</h3>
          <button onClick={() => navigate('/clientes/novo')} className="mt-4 px-5 py-2 bg-secondary text-white rounded-xl font-bold text-sm">Novo Cliente</button>
        </div>
      )}
    </div>
  );
}

