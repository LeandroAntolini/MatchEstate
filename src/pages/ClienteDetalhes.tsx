import { ClientVisits } from '../components/ClientVisits';
import { whatsappUrl } from '../lib/simple-client';
import { RecordSharing } from '../components/RecordSharing';
import { PrivateImage } from '../components/PrivateImage';
import { ClientFollowupPanel } from '../components/ClientFollowupPanel';
import { DiscardMatchDialog, type MatchDiscardCategory } from '../components/DiscardMatchDialog';
"use client";

import React, { useMemo, useState } from 'react';
import { useParams, useNavigate } from 'react-router-dom';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { supabase } from '../integrations/supabase/client';
import { 
  ChevronLeft, 
  Phone, 
  Mail, 
  Zap, 
  MapPin, 
  Building2,
  Loader2,
  Calendar,
  Lock,
  Edit2,
  History,
  Send,
  Plus,
  ArrowRightLeft,
  User,
  Check,
  Globe,
  Tag,
  X,
  Save,
  ChevronDown,
  MessageSquare
} from 'lucide-react';
import { cn, formatCurrency, formatDate, formatTime, formatCount } from '../lib/utils';
import { useAuth } from '../components/AuthProvider';
import { useAppStore } from '../store';
import toast from 'react-hot-toast';
import { FunnelStage } from '../types';
import { useMatchCalculator } from '../hooks/useMatchCalculator';
import { explainMatch } from '../lib/match-explanation';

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

export default function ClienteDetalhes() {
  const { id } = useParams();
  const navigate = useNavigate();
  const { user } = useAuth();
  const { user: storeUser } = useAppStore();
  const queryClient = useQueryClient();
  const { calculateMatchScore } = useMatchCalculator();
  const [editingEntryId, setEditingEntryId] = useState<string | null>(null);
  const [editingContent, setEditingContent] = useState('');
  const [isUpdatingStatus, setIsUpdatingStatus] = useState(false);
  const [isSendingSelection, setIsSendingSelection] = useState(false);
  const [matchToDiscard, setMatchToDiscard] = useState<any | null>(null);
  const [isDiscardingMatch, setIsDiscardingMatch] = useState(false);

  // Busca o cliente
  const { data: client, isLoading, error: clientError } = useQuery({
    queryKey: ['client', id],
    queryFn: async () => {
      const { data, error } = await supabase
        .from('clients')
        .select('*')
        .eq('id', id)
        .maybeSingle();
      
      if (error) throw error;
      return data;
    }
  });

  // Busca o perfil do corretor
  const { data: brokerProfile } = useQuery({
    queryKey: ['broker_profile', client?.corretor_id],
    queryFn: async () => {
      if (!client?.corretor_id) return null;
      const { data, error } = await supabase
        .from('profiles')
        .select('id, full_name, agency_id')
        .eq('id', client.corretor_id)
        .single();
      if (error) return null;
      return data;
    },
    enabled: !!client?.corretor_id
  });

  // Busca todos os corretores da mesma imobiliária para transferência
  const { data: agencyBrokers = [] } = useQuery({
    queryKey: ['agency_brokers', brokerProfile?.agency_id],
    queryFn: async () => {
      if (!brokerProfile?.agency_id) return [];
      const { data, error } = await supabase
        .from('profiles')
        .select('id, full_name')
        .eq('agency_id', brokerProfile.agency_id)
        .order('full_name', { ascending: true });
      if (error) throw error;
      return data || [];
    },
    enabled: !!brokerProfile?.agency_id
  });

  const { data: evolution = [] } = useQuery({
    queryKey: ['client_evolution', id],
    queryFn: async () => {
      const { data, error } = await supabase
        .from('client_evolution')
        .select('*')
        .eq('client_id', id)
        .order('data', { ascending: false });
      if (error) throw error;
      return data;
    },
    enabled: !!client
  });

  const { data: persistedMatches = [] } = useQuery({
    queryKey: ['client_matches', id],
    queryFn: async () => {
      const { data, error } = await supabase
        .from('matches')
        .select('*')
        .eq('client_id', id);
      if (error) throw error;
      return data;
    },
    enabled: !!client
  });

  const { data: selectionLinks = [] } = useQuery({
    queryKey: ['client_public_selections', id],
    queryFn: async () => {
      const { data, error } = await supabase.from('client_public_selections')
        .select('id,created_at,last_viewed_at,expires_at')
        .eq('client_id', id)
        .order('last_viewed_at', { ascending: false, nullsFirst: false })
        .order('created_at', { ascending: false });
      if (error) throw error;
      return data || [];
    },
    enabled: !!client,
    refetchInterval: 30_000,
  });

  const { data: availableProperties = [] } = useQuery({
    queryKey: ['client_match_properties', id],
    queryFn: async () => {
      const { data, error } = await supabase
        .from('properties')
        .select('*')
        .eq('status', 'Disponível')
        .eq('permitir_match', true);
      if (error) throw error;
      return data || [];
    },
    enabled: !!client && client.permitir_match === true
  });

  const { data: proposalProperties = [] } = useQuery({
    queryKey: ['client_proposal_properties'],
    queryFn: async () => {
      const { data, error } = await supabase.from('properties')
        .select('id,titulo,preco,comissao_percentual,status')
        .order('titulo');
      if (error) throw error;
      return data || [];
    },
    enabled: !!client,
  });

  const matches = useMemo(() => {
    if (!client || !client.permitir_match || storeUser?.role === 'Parceiro') return [];
    return availableProperties
      .filter((property: any) =>
        (property.corretor_id === storeUser?.id || property.visibilidade === 'Agencia')
      )
      .map((property: any) => {
        const result = calculateMatchScore(client, property);
        const persisted = persistedMatches.find((match: any) => match.property_id === property.id);
        if (persisted?.status === 'Descartado') return null;
        return {
          id: persisted?.id || `${client.id}-${property.id}`,
          score: result.total,
          details: result.details,
          explanation: explainMatch(client, property, result.details),
          status: persisted?.status || 'Novo',
          properties: property
        };
      })
      .filter((match: any) => match && match.score >= 50)
      .sort((a: any, b: any) => b.score - a.score);
  }, [client, availableProperties, persistedMatches, calculateMatchScore, storeUser]);

  const sendMatchSelection = async () => {
    if (!client || matches.length < 3) return;
    const phone = whatsappUrl(client.telefone);
    if (!phone) {
      toast.error('Cadastre um WhatsApp válido para este cliente antes de enviar.');
      return;
    }
    const whatsAppWindow = window.open('about:blank', '_blank');
    if (!whatsAppWindow) {
      toast.error('Permita a abertura de janelas para enviar a seleção.');
      return;
    }
    setIsSendingSelection(true);
    try {
      const propertyIds = matches.slice(0, 5).map((match: any) => match.properties.id);
      const { data, error } = await supabase.functions.invoke('create-client-selection', {
        body: { clientId: client.id, propertyIds },
      });
      if (error || !data?.token) throw error || new Error('Resposta inválida ao criar a seleção.');
      const selectionUrl = `${window.location.origin}/selecao/${data.token}`;
      const message = `Oi, ${client.nome}! Separei ${propertyIds.length} imóveis que combinam com o que você procura. Veja a seleção: ${selectionUrl}`;
      const phoneDigits = phone.replace('https://wa.me/', '').split('?')[0];
      whatsAppWindow.location.href = `https://wa.me/${phoneDigits}?text=${encodeURIComponent(message)}`;
      await queryClient.invalidateQueries({ queryKey: ['client_public_selections', id] });
      toast.success('Seleção criada e WhatsApp aberto.');
    } catch (error: any) {
      whatsAppWindow.close();
      toast.error(`Não foi possível criar a seleção: ${error.message}`);
    } finally {
      setIsSendingSelection(false);
    }
  };

  const discardClientMatch = async (match: any, category: MatchDiscardCategory, note: string) => {
    if (!client) return;
    const existing = persistedMatches.find((item: any) => item.client_id === client.id && item.property_id === match.properties.id);
    setIsDiscardingMatch(true);
    try {
      const payload = { status: 'Descartado', score: match.score, detalhes: { ...match.details, discard_reason_category: category, discard_reason: note.slice(0, 500) } };
      const result = existing
        ? await supabase.from('matches').update(payload).eq('id', existing.id)
        : await supabase.from('matches').insert([{ client_id: client.id, property_id: match.properties.id, ...payload }]);
      if (result.error) throw result.error;
      await Promise.all([
        queryClient.invalidateQueries({ queryKey: ['client_matches', id] }),
        queryClient.invalidateQueries({ queryKey: ['persisted_matches'] }),
        queryClient.invalidateQueries({ queryKey: ['persisted_matches_count'] }),
        queryClient.invalidateQueries({ queryKey: ['sidebar_persisted_matches'] }),
      ]);
      setMatchToDiscard(null);
      toast.success('Imóvel descartado e registrado no histórico do cliente.');
    } catch (error: any) {
      toast.error(`Não foi possível descartar: ${error.message}`);
    } finally { setIsDiscardingMatch(false); }
  };

  const latestViewedSelection = selectionLinks.find((selection: any) => selection.last_viewed_at);

  const updateStatusMutation = useMutation({
    mutationFn: async (newStage: FunnelStage) => {
      setIsUpdatingStatus(true);
      const { error } = await supabase
        .from('clients')
        .update({ funnel_stage: newStage })
        .eq('id', id).select('id').single();
      if (error) throw error;
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['client', id] });
      queryClient.invalidateQueries({ queryKey: ['client_followup', id] });
      queryClient.invalidateQueries({ queryKey: ['my_day'] });
      queryClient.invalidateQueries({ queryKey: ['dashboard_indicators'] });
      toast.success('Status atualizado!');
      setIsUpdatingStatus(false);
    },
    onError: (error: any) => {
      toast.error('Erro ao atualizar status: ' + error.message);
      setIsUpdatingStatus(false);
    }
  });

  const updateProposalProperty = useMutation({
    mutationFn: async (propertyId: string) => {
      const { error } = await supabase.from('clients').update({ proposta_property_id: propertyId || null })
        .eq('id', id).select('id').single();
      if (error) throw error;
    },
    onSuccess: async () => {
      await queryClient.invalidateQueries({ queryKey: ['client', id] });
      await queryClient.invalidateQueries({ queryKey: ['dashboard_indicators'] });
      toast.success('Imóvel da proposta atualizado.');
    },
    onError: (error: any) => toast.error(`Não foi possível vincular o imóvel: ${error.message}`),
  });

  const transferClientMutation = useMutation({
    mutationFn: async (newCorretorId: string) => {
      const { error } = await supabase.rpc('transfer_client', { p_client_id: id, p_broker_id: newCorretorId });
      if (error) throw error;
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['client', id] });
      queryClient.invalidateQueries({ queryKey: ['broker_profile', client?.corretor_id] });
      toast.success('Lead transferido com sucesso!');
    },
    onError: (error: any) => {
      toast.error('Erro ao transferir lead: ' + error.message);
    }
  });

  const updateEvolutionMutation = useMutation({
    mutationFn: async ({ entryId, descricao }: { entryId: string, descricao: string }) => {
      if (!user) throw new Error('Usuário não autenticado');

      const { data, error } = await supabase
        .from('client_evolution')
        .update({ descricao })
        .eq('id', entryId)
        .eq('corretor_id', user.id) // Garante que só edita o que é dele
        .select();
      
      if (error) throw error;
      if (!data || data.length === 0) {
        throw new Error('Não foi possível atualizar. Verifique se você é o autor deste registro ou se a política de segurança (RLS) foi aplicada.');
      }
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['client_evolution', id] });
      setEditingEntryId(null);
      setEditingContent('');
      toast.success('Evolução atualizada!');
    },
    onError: (error: any) => {
      toast.error(error.message || 'Erro ao atualizar evolução.');
    }
  });


  const handleStartEdit = (entry: any) => {
    setEditingEntryId(entry.id);
    setEditingContent(entry.descricao);
  };

  const handleCancelEdit = () => {
    setEditingEntryId(null);
    setEditingContent('');
  };

  const handleSaveEdit = (entryId: string) => {
    if (!editingContent.trim()) return;
    updateEvolutionMutation.mutate({ entryId, descricao: editingContent });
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

  if (isLoading) return <div className="flex justify-center py-20"><Loader2 className="animate-spin text-secondary" size={32} /></div>;
  
  if (clientError || !client) {
    return (
      <div className="max-w-4xl mx-auto p-12 text-center bg-white rounded-3xl border border-gray-100 shadow-sm space-y-4">
        <User size={48} className="mx-auto text-gray-200" />
        <h2 className="text-xl font-bold text-gray-900">Cliente não encontrado</h2>
        <p className="text-gray-500">O cliente pode ter sido removido ou você não tem permissão para acessá-lo.</p>
        <button onClick={() => navigate('/clientes')} className="px-6 py-2 bg-secondary text-white rounded-xl font-bold">Voltar para Lista</button>
      </div>
    );
  }

  const isOwner = client.corretor_id === user?.id;
  const canEditClient = isOwner || (client.visibilidade === 'Agencia' && storeUser?.agencyId === client.agency_id && ['Dono', 'Colaborador'].includes(storeUser.role));
  const canView = !!client; // Includes explicitly shared partner records.

  if (!canView) {
    return (
      <div className="max-w-4xl mx-auto p-12 text-center bg-white rounded-3xl border border-gray-100 shadow-sm space-y-4">
        <Lock size={48} className="mx-auto text-gray-200" />
        <h2 className="text-xl font-bold text-gray-900">Acesso Restrito</h2>
        <p className="text-gray-500">Este cliente é privado e apenas o responsável pode visualizá-lo.</p>
        <button onClick={() => navigate('/clientes')} className="px-6 py-2 bg-secondary text-white rounded-xl font-bold">Voltar</button>
      </div>
    );
  }

  // Regra de negócio: Apenas leads vindos de Landing Page (Portal) com visibilidade Agência podem ser transferidos por membros da mesma imobiliária
  const isSameAgency = storeUser?.agencyId && brokerProfile?.agency_id && storeUser.agencyId === brokerProfile.agency_id;
  const canTransfer = client.visibilidade === 'Agencia' && isSameAgency && (isOwner || storeUser?.role === 'Dono');

  return (
    <div className="max-w-5xl mx-auto space-y-6 animate-in fade-in duration-700">
      <RecordSharing kind="client" record={client} />
      <div className="flex items-center justify-between">
        <button onClick={() => navigate('/clientes')} className="flex items-center gap-2 text-gray-500 font-bold">
          <ChevronLeft size={20} /> Voltar
        </button>
        <div className="flex gap-3">
          {canEditClient && (
            <button onClick={() => navigate(`/clientes/editar/${id}`)} className="flex items-center gap-2 px-4 py-2 bg-gray-100 text-gray-700 rounded-xl font-bold hover:bg-gray-200 transition-colors">
              <Edit2 size={18} /> Editar Perfil
            </button>
          )}
        </div>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        <div className="space-y-6">
          <div className="bg-white rounded-[32px] border border-gray-100 p-8 text-center shadow-sm">
            <div className="w-24 h-24 rounded-full bg-indigo-50 flex items-center justify-center text-indigo-600 text-3xl font-black mx-auto mb-4">
              {client.nome ? client.nome.charAt(0) : '?'}
            </div>
            <h2 className="text-xl font-bold text-gray-900">{client.nome}</h2>
            
            <div className="mt-4 flex flex-col items-center gap-3">
              <div className="relative w-full max-w-[200px]">
                {canEditClient ? (
                  <div className="relative group">
                    <select 
                      value={client.funnel_stage}
                      onChange={(e) => updateStatusMutation.mutate(e.target.value as FunnelStage)}
                      disabled={isUpdatingStatus}
                      className={cn(
                        "w-full appearance-none px-4 py-1.5 rounded-full text-xs font-bold border transition-all cursor-pointer text-center pr-8",
                        getStatusColor(client.funnel_stage),
                        isUpdatingStatus && "opacity-50 cursor-wait"
                      )}
                    >
                      {FUNNEL_STAGES.map(stage => (
                        <option key={stage} value={stage}>{stage}</option>
                      ))}
                    </select>
                    <div className="absolute right-3 top-1/2 -translate-y-1/2 pointer-events-none text-current opacity-50">
                      {isUpdatingStatus ? <Loader2 size={12} className="animate-spin" /> : <ChevronDown size={12} />}
                    </div>
                  </div>
                ) : (
                  <span className={cn("px-4 py-1.5 rounded-full text-xs font-bold border block text-center", getStatusColor(client.funnel_stage))}>
                    {client.funnel_stage}
                  </span>
                )}
              </div>
              <div className="flex items-center gap-2 text-xs text-gray-500 font-medium">
                <Globe size={12} /> {client.origem} {client.campanha ? `• ${client.campanha}` : ''}
              </div>
              {(client.utm_source || client.utm_medium || client.utm_campaign) && <p className="text-left text-[11px] leading-relaxed text-gray-500">
                UTM: {[client.utm_source && `source=${client.utm_source}`, client.utm_medium && `medium=${client.utm_medium}`, client.utm_campaign && `campaign=${client.utm_campaign}`].filter(Boolean).join(' · ')}
              </p>}
            </div>

            <div className="flex justify-center gap-2 mt-6">
              <a href={`tel:${client.telefone}`} className="p-3 bg-emerald-50 text-emerald-600 rounded-2xl hover:bg-emerald-100 transition-colors" title="Ligar para o cliente">
                <Phone size={20} />
              </a>
              {whatsappUrl(client.telefone) && (
                <a 
                  href={whatsappUrl(client.telefone)!} 
                  target="_blank" 
                  rel="noopener noreferrer" 
                  className="p-3 bg-green-50 text-green-600 rounded-2xl hover:bg-green-100 transition-colors"
                  title="Abrir conversa no WhatsApp; registre o contato depois"
                >
                  <MessageSquare size={20} />
                </a>
              )}
              <a href={`mailto:${client.email}`} className="p-3 bg-blue-50 text-blue-600 rounded-2xl hover:bg-blue-100 transition-colors" title="Mandar um e-mail">
                <Mail size={20} />
              </a>
            </div>
            {(client.instagram_handle || client.instagram_post_url || client.perfil_interesse?.descricao_livre || Number(client.perfil_interesse?.bairros?.length ?? 0) > 0) && <div className="mt-5 space-y-2 border-t border-gray-100 pt-4 text-left">
              {client.instagram_handle && <a href={`https://www.instagram.com/${encodeURIComponent(String(client.instagram_handle).replace(/^@+/, ''))}/`} target="_blank" rel="noopener noreferrer" className="block truncate text-sm font-semibold text-secondary underline">Instagram: @{String(client.instagram_handle).replace(/^@+/, '')}</a>}
              {typeof client.instagram_post_url === 'string' && /^https?:\/\//i.test(client.instagram_post_url) && <a href={client.instagram_post_url} target="_blank" rel="noopener noreferrer" className="block truncate text-sm font-semibold text-secondary underline">Abrir post/reel de origem</a>}
              {client.perfil_interesse?.descricao_livre && <p className="text-sm text-gray-700"><span className="font-semibold">O que procura:</span> {client.perfil_interesse.descricao_livre}</p>}
              {Array.isArray(client.perfil_interesse?.bairros) && client.perfil_interesse.bairros.length > 0 && <p className="text-sm text-gray-700"><span className="font-semibold">Bairros:</span> {client.perfil_interesse.bairros.join(', ')}</p>}
            </div>}
          </div>

          <div className="bg-white rounded-[32px] border border-gray-100 p-6 shadow-sm space-y-4">
            <h3 className="text-xs font-bold text-gray-400 uppercase tracking-widest">Atendimento</h3>
            <div className="space-y-3">
              <div className="flex items-center justify-between gap-3">
                <span className="text-sm text-gray-500">Situação</span>
                <span className="rounded-full border border-blue-100 bg-blue-50 px-2.5 py-1 text-xs font-bold text-blue-800">{client.attendance_status || 'Em atendimento'}</span>
              </div>
              <div className="flex items-center justify-between">
                <span className="text-sm text-gray-500">Primeiro contato</span>
                <span className="text-sm font-bold text-gray-900">{client.first_contact_at ? formatDate(client.first_contact_at) : 'Pendente'}</span>
              </div>
              <div className="flex items-center justify-between">
                <span className="text-sm text-gray-500">Responsável</span>
                {canTransfer ? (
                  <select 
                    value={client.corretor_id}
                    onChange={(e) => transferClientMutation.mutate(e.target.value)}
                    disabled={transferClientMutation.isPending}
                    className="text-sm font-bold text-gray-900 bg-gray-50 border border-gray-200 rounded-lg px-2 py-1 focus:ring-2 focus:ring-secondary/20 outline-none cursor-pointer disabled:opacity-50"
                  >
                    {agencyBrokers.map((b: any) => (
                      <option key={b.id} value={b.id}>{b.full_name}</option>
                    ))}
                  </select>
                ) : (
                  <span className="text-sm font-bold text-gray-900">{brokerProfile?.full_name || 'Desconhecido'}</span>
                )}
              </div>
              <div className="flex items-center justify-between">
                <span className="text-sm text-gray-500">Último Contato</span>
                <span className="text-sm font-bold text-gray-900">{client.ultimo_contato ? formatDate(client.ultimo_contato) : 'N/A'}</span>
              </div>
              <div className="flex items-center justify-between">
                <span className="text-sm text-gray-500">Visibilidade</span>
                <span className={cn("px-2 py-0.5 rounded text-[10px] font-bold uppercase", client.visibilidade === 'Privado' ? "bg-amber-50 text-amber-600" : "bg-indigo-50 text-indigo-600")}>
                  {client.visibilidade}
                </span>
              </div>
            </div>
          </div>
        </div>

        <div className="lg:col-span-2 space-y-6">
          <div className="bg-white rounded-[32px] border border-gray-100 p-8 shadow-sm">
            <div className="mb-8 flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
              <div className="flex items-center gap-3">
                <div className="w-10 h-10 bg-indigo-50 rounded-xl flex items-center justify-center text-indigo-600">
                  <History size={20} />
                </div>
                <h3 className="text-lg font-bold text-gray-900">Evolução do Atendimento</h3>
              </div>
            </div>

            {canEditClient && <div className="mb-8"><ClientFollowupPanel clientId={client.id} clientName={client.nome} archived={client.status === 'Inativo'} cancelled={client.status === 'Inativo' || ['Venda Concluída', 'Perdido / Arquivado'].includes(client.funnel_stage)} /></div>}

            {canEditClient && <ClientVisits client={client} />}

            <div className="space-y-6 relative before:absolute before:left-5 before:top-2 before:bottom-2 before:w-0.5 before:bg-gray-100">
              {evolution.map((entry: any) => {
                const isEditing = editingEntryId === entry.id;
                const canEdit = entry.tipo !== 'Visita' && entry.corretor_id === user?.id;

                return (
                  <div key={entry.id} className="relative pl-12">
                    <div className="absolute left-3.5 top-1.5 w-3.5 h-3.5 rounded-full bg-white border-4 border-indigo-400 z-10" />
                    <div className="p-4 bg-gray-50 rounded-2xl border border-transparent hover:border-gray-200 transition-all group/entry">
                      <div className="flex items-center justify-between mb-2">
                        <span className="text-xs font-bold text-gray-900">{entry.tipo === 'Visita' ? 'Visita' : 'Atendimento'}</span>
                        <div className="flex items-center gap-3">
                          <div className="text-right">
                            <p className="text-[10px] text-gray-400 font-bold">{formatDate(entry.data)}</p>
                            <p className="text-[10px] text-gray-400">{formatTime(entry.data)}</p>
                          </div>
                          {canEdit && !isEditing && (
                            <button 
                              onClick={() => handleStartEdit(entry)}
                              className="p-1.5 text-gray-400 hover:text-secondary hover:bg-secondary/5 rounded-lg transition-all opacity-0 group-hover/entry:opacity-100"
                              title="Editar"
                            >
                              <Edit2 size={14} />
                            </button>
                          )}
                        </div>
                      </div>
                      
                      {isEditing ? (
                        <div className="space-y-3">
                          <textarea 
                            value={editingContent}
                            onChange={(e) => setEditingContent(e.target.value)}
                            className="w-full bg-white border border-gray-200 rounded-xl p-3 text-sm font-medium focus:ring-2 focus:ring-secondary/20 outline-none resize-none h-24"
                          />
                          <div className="flex items-center justify-end gap-2">
                            <button 
                              onClick={handleCancelEdit}
                              className="flex items-center gap-1 px-3 py-1.5 bg-white border border-gray-200 text-gray-500 rounded-lg text-xs font-bold hover:bg-gray-50"
                            >
                              <X size={14} /> Cancelar
                            </button>
                            <button 
                              onClick={() => handleSaveEdit(entry.id)}
                              disabled={updateEvolutionMutation.isPending}
                              className="flex items-center gap-1 px-3 py-1.5 bg-secondary text-white rounded-lg text-xs font-bold hover:bg-secondary/90 disabled:opacity-50"
                            >
                              {updateEvolutionMutation.isPending ? <Loader2 size={14} className="animate-spin" /> : <Save size={14} />}
                              Salvar
                            </button>
                          </div>
                        </div>
                      ) : (
                        <p className="text-sm text-gray-600 leading-relaxed">{entry.descricao}</p>
                      )}
                    </div>
                  </div>
                );
              })}
              {evolution.length === 0 && (
                <div className="py-8 text-center text-gray-400 text-sm italic">Nenhum histórico registrado ainda.</div>
              )}
            </div>
          </div>

          <div className="bg-white rounded-[32px] border border-gray-100 p-8 shadow-sm">
            <div className="flex items-center justify-between mb-8">
              <div className="flex items-center gap-3">
                <div className="w-10 h-10 bg-amber-50 rounded-xl flex items-center justify-center text-amber-500">
                  <Zap size={20} fill="currentColor" />
                </div>
                <h3 className="text-lg font-bold text-gray-900">Matches Disponíveis</h3>
              </div>
              <button
                type="button"
                onClick={() => void sendMatchSelection()}
                disabled={isSendingSelection || matches.length < 3 || !client?.telefone}
                className="inline-flex w-full items-center justify-center gap-2 rounded-xl bg-emerald-600 px-4 py-2.5 text-xs font-bold text-white shadow-sm transition hover:bg-emerald-700 disabled:cursor-not-allowed disabled:opacity-50 sm:w-auto"
                title={matches.length < 3 ? 'São necessários pelo menos 3 matches disponíveis.' : undefined}
              >
                {isSendingSelection ? <Loader2 size={15} className="animate-spin" /> : <Send size={15} />}
                Enviar seleção no WhatsApp
              </button>
            </div>

            {latestViewedSelection && <p className="-mt-5 mb-5 text-xs font-medium text-emerald-700">
              Seleção visualizada em {new Date(latestViewedSelection.last_viewed_at).toLocaleString('pt-BR')}
            </p>}

            {canEditClient && ['Proposta Enviada', 'Aguardando Resposta', 'Assinando Contrato', 'Finalizando Compra'].includes(client.funnel_stage) && <div className="mb-5 rounded-2xl border border-amber-100 bg-amber-50/60 p-4">
              <label htmlFor="proposal-property" className="text-xs font-bold text-amber-800">Imóvel desta proposta</label>
              <select id="proposal-property" value={client.proposta_property_id || ''} onChange={event => updateProposalProperty.mutate(event.target.value)} disabled={updateProposalProperty.isPending} className="mt-2 w-full rounded-xl border border-amber-100 bg-white px-3 py-2.5 text-sm text-gray-800 outline-none focus:ring-2 focus:ring-amber-200">
                <option value="">Selecione o imóvel para estimar comissão</option>
                {proposalProperties.map((property: any) => <option key={property.id} value={property.id}>{property.titulo} · {formatCurrency(property.preco || 0)} · {Number(property.comissao_percentual || 0)}%</option>)}
              </select>
              <p className="mt-2 text-[11px] text-amber-800">A comissão prevista usa o preço e o percentual cadastrados no imóvel.</p>
            </div>}

            <div className="space-y-4">
              {matches.map((match: any) => (
                <div key={match.id} className="group rounded-2xl border border-transparent bg-gray-50/50 p-4 transition-all hover:border-amber-200">
                  <div className="flex items-center gap-4">
                    <div className="h-16 w-16 shrink-0 overflow-hidden rounded-xl border border-gray-100"><PrivateImage src={match.properties?.foto_principal || 'https://picsum.photos/200'} className="h-full w-full object-cover" alt="" /></div>
                    <div className="min-w-0 flex-1"><span className="rounded bg-amber-500 px-2 py-0.5 text-[10px] font-black text-white">{match.score}% MATCH</span><h4 className="mt-1 truncate font-bold text-gray-900">{match.properties?.titulo}</h4></div>
                    <div className="text-right"><p className="text-sm font-black text-gray-900">{formatCurrency(match.properties?.preco || 0)}</p><p className="mt-1 text-xs text-gray-500">{formatCount(match.properties?.quartos || 0, 'quarto')} · {formatCount(match.properties?.vagas || 0, 'vaga')} · {match.properties?.area_util || 0} m²</p></div>
                  </div>
                  <div className="mt-3 rounded-xl border border-indigo-100 bg-indigo-50/60 px-4 py-3"><p className="text-[10px] font-black uppercase tracking-widest text-indigo-500">Por que combina</p><p className="mt-1 text-sm leading-relaxed text-gray-700">{match.explanation.summary}</p></div>
                  <div className="mt-3 flex justify-end"><button type="button" onClick={() => setMatchToDiscard(match)} className="rounded-lg px-3 py-1.5 text-xs font-bold text-rose-600 hover:bg-rose-50">Não serve · descartar</button></div>
                </div>
              ))}
              {matches.length === 0 && <p className="text-center text-gray-400 text-sm italic">Nenhum imóvel disponível atende aos critérios de compatibilidade (50% ou mais).</p>}
            </div>
            {persistedMatches.some((item: any) => item.status === 'Descartado') && <section aria-label="Histórico de matches descartados" className="mt-6 border-t border-gray-200 pt-5"><h4 className="mb-3 text-sm font-bold text-gray-800">Imóveis descartados</h4><ul className="space-y-2">{persistedMatches.filter((item: any) => item.status === 'Descartado').map((item: any) => {
              const property = availableProperties.find((candidate: any) => candidate.id === item.property_id);
              return <li key={item.id} className="rounded-lg border border-rose-100 bg-rose-50/50 px-3 py-2 text-sm"><p className="font-semibold text-gray-800">{property?.titulo || 'Imóvel indisponível'}</p><p className="mt-1 text-xs text-gray-600">Motivo: {item.detalhes?.discard_reason_category || 'Outro'}{item.detalhes?.discard_reason ? ` · ${item.detalhes.discard_reason}` : ''}</p></li>;
            })}</ul></section>}
          </div>
        </div>
      </div>
      {matchToDiscard && <DiscardMatchDialog propertyTitle={matchToDiscard.properties?.titulo || 'Imóvel'} busy={isDiscardingMatch} onCancel={() => setMatchToDiscard(null)} onConfirm={(category, note) => discardClientMatch(matchToDiscard, category, note)} />}
    </div>
  );
}

