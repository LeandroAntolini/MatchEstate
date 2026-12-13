import { ClientVisits } from '../components/ClientVisits';
import { whatsappUrl } from '../lib/simple-client';
import { ClientAttendance } from '../components/ClientAttendance';
import { RecordSharing } from '../components/RecordSharing';
import { PrivateImage } from '../components/PrivateImage';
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
import { cn, formatCurrency, formatDate, formatTime } from '../lib/utils';
import { useAuth } from '../components/AuthProvider';
import { useAppStore } from '../store';
import toast from 'react-hot-toast';
import { FunnelStage } from '../types';
import { useMatchCalculator } from '../hooks/useMatchCalculator';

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

  const matches = useMemo(() => {
    if (!client || !client.permitir_match || storeUser?.role === 'Parceiro') return [];
    return availableProperties
      .filter((property: any) =>
        (property.corretor_id === storeUser?.id || property.visibilidade === 'Agencia')
      )
      .map((property: any) => {
        const result = calculateMatchScore(client, property);
        const persisted = persistedMatches.find((match: any) => match.property_id === property.id);
        return {
          id: persisted?.id || `${client.id}-${property.id}`,
          score: result.total,
          status: persisted?.status || 'Novo',
          properties: property
        };
      })
      .filter((match: any) => match.score >= 50)
      .sort((a: any, b: any) => b.score - a.score);
  }, [client, availableProperties, persistedMatches, calculateMatchScore, storeUser]);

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
      toast.success('Status atualizado!');
      setIsUpdatingStatus(false);
    },
    onError: (error: any) => {
      toast.error('Erro ao atualizar status: ' + error.message);
      setIsUpdatingStatus(false);
    }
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
                  title="Mandar mensagem no WhatsApp"
                >
                  <MessageSquare size={20} />
                </a>
              )}
              <a href={`mailto:${client.email}`} className="p-3 bg-blue-50 text-blue-600 rounded-2xl hover:bg-blue-100 transition-colors" title="Mandar um e-mail">
                <Mail size={20} />
              </a>
            </div>
          </div>

          <div className="bg-white rounded-[32px] border border-gray-100 p-6 shadow-sm space-y-4">
            <h3 className="text-xs font-bold text-gray-400 uppercase tracking-widest">Atendimento</h3>
            <div className="space-y-3">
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
            <div className="flex items-center justify-between mb-8">
              <div className="flex items-center gap-3">
                <div className="w-10 h-10 bg-indigo-50 rounded-xl flex items-center justify-center text-indigo-600">
                  <History size={20} />
                </div>
                <h3 className="text-lg font-bold text-gray-900">Evolução do Atendimento</h3>
              </div>
            </div>

            {canEditClient && <div className="mb-8"><ClientAttendance clientId={client.id} clientName={client.nome} archived={client.status === 'Inativo'} /></div>}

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
            </div>

            <div className="space-y-4">
              {matches.map((match: any) => (
                <div key={match.id} className="group p-4 bg-gray-50/50 rounded-2xl border border-transparent hover:border-amber-200 transition-all flex gap-4 items-center">
                  <div className="w-16 h-16 rounded-xl overflow-hidden shrink-0 border border-gray-100">
                    <PrivateImage src={match.properties?.foto_principal || 'https://picsum.photos/200'} className="w-full h-full object-cover" alt="" />
                  </div>
                  <div className="flex-1 min-w-0">
                    <span className="px-2 py-0.5 bg-amber-500 text-white rounded text-[10px] font-black">{match.score}% MATCH</span>
                    <h4 className="font-bold text-gray-900 truncate mt-1">{match.properties?.titulo}</h4>
                  </div>
                  <div className="text-right">
                    <p className="text-sm font-black text-gray-900">{formatCurrency(match.properties?.preco || 0)}</p>
                  </div>
                </div>
              ))}
              {matches.length === 0 && <p className="text-center text-gray-400 text-sm italic">Nenhum imóvel disponível atende aos critérios de compatibilidade (50% ou mais).</p>}
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}