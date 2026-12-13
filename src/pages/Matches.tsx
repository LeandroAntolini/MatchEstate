import { PrivateImage } from '../components/PrivateImage';
"use client";

import React, { useState, useMemo } from 'react';
import { 
  Zap, 
  ChevronDown, 
  ChevronUp, 
  Phone, 
  Loader2,
  Filter,
  Lock,
  CheckCircle2,
  XCircle,
  MapPin,
  DollarSign,
  BedDouble,
  Car,
  Ban
} from 'lucide-react';
import { supabase } from '../integrations/supabase/client';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { cn, formatCurrency } from '../lib/utils';
import { motion, AnimatePresence } from 'framer-motion';
import { useAppStore } from '../store';
import { useMatchCalculator } from '../hooks/useMatchCalculator';
import { explainMatch } from '../lib/match-explanation';
import toast from 'react-hot-toast';
import { DiscardMatchDialog, type MatchDiscardCategory } from '../components/DiscardMatchDialog';

export default function Matches() {
  const { user } = useAppStore();
  const queryClient = useQueryClient();
  const { calculateMatchScore } = useMatchCalculator();
  const [expandedMatch, setExpandedMatch] = useState<string | null>(null);
  const [minScore, setMinScore] = useState(50);
  const [statusFilter, setStatusFilter] = useState<string>('Ativos');
  const [matchToDiscard, setMatchToDiscard] = useState<any | null>(null);
  const [isDiscardingMatch, setIsDiscardingMatch] = useState(false);

  const discardMatch = async (match: any, category: MatchDiscardCategory, note: string) => {
    setIsDiscardingMatch(true);
    try {
      const existing = persistedMatches.find(item => item.client_id === match.client.id && item.property_id === match.property.id);
      const payload = { status: 'Descartado', score: match.score, detalhes: { ...match.details, discard_reason_category: category, discard_reason: note.slice(0, 500) } };
      const result = existing
        ? await supabase.from('matches').update(payload).eq('id', existing.id)
        : await supabase.from('matches').insert([{ client_id: match.client.id, property_id: match.property.id, ...payload }]);
      if (result.error) throw result.error;
      await Promise.all([
        queryClient.invalidateQueries({ queryKey: ['persisted_matches'] }),
        queryClient.invalidateQueries({ queryKey: ['persisted_matches_count'] }),
        queryClient.invalidateQueries({ queryKey: ['sidebar_persisted_matches'] }),
        queryClient.invalidateQueries({ queryKey: ['client_matches'] }),
      ]);
      setMatchToDiscard(null);
      toast.success('Match descartado e registrado no histórico do cliente.');
    } catch (error: any) {
      toast.error(`Não foi possível descartar: ${error.message}`);
    } finally { setIsDiscardingMatch(false); }
  };

  // Busca Perfis
  const { data: profiles = [] } = useQuery({
    queryKey: ['profiles_all'],
    queryFn: async () => {
      const { data, error } = await supabase.from('profiles').select('*');
      if (error) throw error;
      return data || [];
    }
  });

  // Busca Clientes
  const { data: clients = [], isLoading: loadingClients } = useQuery({
    queryKey: ['matches_clients_all'],
    queryFn: async () => {
      const { data, error } = await supabase.from('clients').select('*').neq('status', 'Inativo').eq('permitir_match', true);
      if (error) throw error;
      return data || [];
    }
  });

  // Busca Imóveis
  const { data: properties = [], isLoading: loadingProperties } = useQuery({
    queryKey: ['matches_properties_all'],
    queryFn: async () => {
      const { data, error } = await supabase.from('properties').select('*').eq('status', 'Disponível').eq('permitir_match', true);
      if (error) throw error;
      return data || [];
    }
  });

  // Busca Matches persistidos
  const { data: persistedMatches = [] } = useQuery({
    queryKey: ['persisted_matches'],
    queryFn: async () => {
      const { data, error } = await supabase.from('matches').select('*');
      if (error) throw error;
      return data || [];
    }
  });

  // Mutation para salvar/atualizar o status do match
  const updateMatchStatus = useMutation({
    mutationFn: async ({ clientId, propertyId, score, status }: { clientId: string, propertyId: string, score: number, status: string }) => {
      const existing = persistedMatches.find(m => m.client_id === clientId && m.property_id === propertyId);
      
      if (existing) {
        const { error } = await supabase
          .from('matches')
          .update({ status, score })
          .eq('id', existing.id);
        if (error) throw error;
      } else {
        const { error } = await supabase
          .from('matches')
          .insert([{ client_id: clientId, property_id: propertyId, score, status }]);
        if (error) throw error;
      }
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['persisted_matches'] });
      toast.success('Match classificado!');
    },
    onError: (error: any) => {
      toast.error('Erro ao salvar classificação: ' + error.message);
    }
  });

  // Calcula Matches em tempo real
  const calculatedMatches = useMemo(() => {
    if (clients.length === 0 || properties.length === 0 || !user) return [];

    const allMatches: any[] = [];

    clients.forEach(client => {
      properties.forEach(property => {
        const isClientOwner = client.corretor_id === user.id;
        const isPropertyOwner = property.corretor_id === user.id;

        if (user.role !== 'Parceiro') {
          const canSeeClient = isClientOwner || client.visibilidade === 'Agencia';
          const canSeeProperty = isPropertyOwner || property.visibilidade === 'Agencia';

          if (canSeeClient && canSeeProperty) {
            const result = calculateMatchScore(client, property);
            const persisted = persistedMatches.find(m => m.client_id === client.id && m.property_id === property.id);
            const score = result.total;
            const status = persisted?.status || 'Novo';

            if (status === 'Descartado') return;

            if (score >= minScore) {
              if (statusFilter === 'Ativos' && (status === 'Concluído' || status === 'Terminado')) return;
              if (statusFilter === 'Concluídos' && status !== 'Concluído') return;
              if (statusFilter === 'Terminados' && status !== 'Terminado') return;

              const clientBroker = profiles.find(p => p.id === client.corretor_id);
              
              // Lógica para definir o nome do responsável pelo imóvel
              const propertyOwnerName = profiles.find(p => p.id === property.corretor_id)?.full_name || 'Corretor';

              allMatches.push({
                id: `${client.id}-${property.id}`,
                client,
                property,
                score,
                details: result.details,
                explanation: explainMatch(client, property, result.details),
                status,
                isClientOwner,
                isPropertyOwner,
                clientBrokerName: clientBroker?.full_name || 'Corretor',
                propertyOwnerName,
                clientBrokerPhone: clientBroker?.telefone || '',
                propertyBrokerPhone: property.origem === 'Construtora' ? '' : (profiles.find(p => p.id === property.corretor_id)?.telefone || '')
              });
            }
          }
        }
      });
    });

    return allMatches.sort((a, b) => b.score - a.score);
  }, [clients, properties, profiles, user, minScore, calculateMatchScore, persistedMatches, statusFilter]);

  const isLoading = loadingClients || loadingProperties;

  if (isLoading) return (
    <div className="flex flex-col items-center justify-center py-20 space-y-4">
      <Loader2 className="animate-spin text-secondary" size={40} />
      <p className="text-gray-500 font-medium animate-pulse">Processando combinações inteligentes...</p>
    </div>
  );

  return (
    <div className="space-y-6 animate-in fade-in slide-in-from-bottom-4 duration-700">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold text-gray-900 flex items-center gap-2">
            Central de Matches
            <Zap className="text-amber-500 fill-amber-500" size={24} />
          </h1>
          <p className="text-gray-500 text-sm">Gerencie suas parcerias e classifique o progresso das conexões.</p>
        </div>
        
        <div className="flex flex-wrap items-center gap-3">
          <div className="flex bg-white p-1 rounded-xl border border-gray-100 shadow-sm">
            {['Ativos', 'Concluídos', 'Terminados'].map(s => (
              <button 
                key={s}
                onClick={() => setStatusFilter(s)}
                className={cn(
                  "px-3 py-1.5 rounded-lg text-xs font-bold transition-all",
                  statusFilter === s ? "bg-secondary text-white shadow-sm" : "text-gray-500 hover:text-gray-700"
                )}
              >
                {s}
              </button>
            ))}
          </div>

          <div className="flex items-center gap-3 bg-white p-2 rounded-2xl border border-gray-100 shadow-sm">
            <Filter size={16} className="text-gray-400 ml-2" />
            <span className="text-xs font-bold text-gray-500 uppercase">Score Mín:</span>
            <select 
              value={minScore} 
              onChange={(e) => setMinScore(Number(e.target.value))}
              className="bg-gray-50 border-none rounded-lg px-3 py-1 text-sm font-bold text-secondary outline-none"
            >
              <option value={80}>80%+</option>
              <option value={70}>70%+</option>
              <option value={60}>60%+</option>
              <option value={50}>50%+</option>
              <option value={0}>Todos</option>
            </select>
          </div>
        </div>
      </div>

      <div className="space-y-4">
        {calculatedMatches.length === 0 ? (
          <div className="bg-white rounded-[32px] border border-dashed border-gray-200 p-20 text-center">
            <Zap size={48} className="mx-auto text-gray-300 mb-4" />
            <h3 className="text-lg font-bold text-gray-900">Nenhum match nesta categoria</h3>
            <p className="text-sm text-gray-500 mt-1">Tente ajustar o filtro de status ou o score mínimo.</p>
          </div>
        ) : (
          calculatedMatches.map((match) => {
            const isExpanded = expandedMatch === match.id;
            const displayClientName = match.isClientOwner ? match.client.nome : "Cliente Privado";
            const displayPropertyName = match.isPropertyOwner || match.property.origem === 'Construtora' ? match.property.titulo : "Imóvel Privado";
            const partnerPhone = match.isClientOwner ? match.propertyBrokerPhone : match.clientBrokerPhone;
            const partnerName = match.propertyOwnerName;
            const whatsappLink = partnerPhone ? `https://wa.me/55${partnerPhone.replace(/\D/g, '')}?text=Olá ${partnerName}, vi que temos um match no MatchEstate entre meu ${match.isClientOwner ? 'cliente' : 'imóvel'} e seu ${match.isClientOwner ? 'imóvel' : 'cliente'}. Vamos conversar?` : '#';

            return (
              <div 
                key={match.id} 
                className={cn(
                  "bg-white rounded-3xl border transition-all duration-300 overflow-hidden group", 
                  isExpanded ? "border-secondary shadow-xl ring-1 ring-secondary/10" : "border-gray-100 shadow-sm hover:border-secondary/30",
                  match.status === 'Concluído' && "border-emerald-200 bg-emerald-50/10",
                  match.status === 'Terminado' && "opacity-60 grayscale-[0.5]"
                )}
              >
                <div 
                  className="p-6 cursor-pointer" 
                  onClick={() => setExpandedMatch(isExpanded ? null : match.id)}
                >
                  <div className="flex flex-col lg:flex-row items-center gap-6 lg:gap-4">
                    <div className="flex-1 flex items-center gap-4 w-full">
                      <div className="w-14 h-14 rounded-2xl bg-indigo-50 flex items-center justify-center text-indigo-600 font-black text-xl shrink-0">
                        {match.isClientOwner ? match.client.nome.charAt(0) : <Lock size={20} />}
                      </div>
                      <div className="flex-1 min-w-0">
                        <div className="flex items-center gap-2">
                          <h3 className={cn("font-bold truncate", match.isClientOwner ? "text-gray-900" : "text-gray-400 italic")}>
                            {displayClientName}
                          </h3>
                          {match.status === 'Concluído' && <CheckCircle2 className="text-emerald-500 shrink-0" size={16} />}
                        </div>
                        <p className="text-[10px] text-gray-400 font-bold uppercase tracking-wider mt-1">
                          Corretor: <span className="text-indigo-600">{match.clientBrokerName}</span>
                        </p>
                      </div>
                    </div>

                    <div className="flex flex-col items-center justify-center shrink-0 px-4">
                      <div className={cn(
                        "w-20 h-20 rounded-full border-4 flex flex-col items-center justify-center relative transition-transform group-hover:scale-110", 
                        match.score >= 80 ? "border-emerald-100 bg-emerald-50" : "border-amber-100 bg-amber-50"
                      )}>
                        <span className={cn("text-2xl font-black", match.score >= 80 ? "text-emerald-600" : "text-amber-600")}>
                          {match.score}%
                        </span>
                        <span className="text-[8px] font-black uppercase text-gray-400">Match</span>
                      </div>
                    </div>

                    <div className="flex-1 flex items-center gap-4 w-full lg:flex-row-reverse lg:text-right">
                      <div className="w-14 h-14 rounded-2xl overflow-hidden border-2 border-gray-50 shrink-0 bg-gray-50 flex items-center justify-center">
                        {match.isPropertyOwner || match.property.origem === 'Construtora' ? (
                          <PrivateImage src={match.property.foto_principal || 'https://picsum.photos/200'} alt="" className="w-full h-full object-cover" />
                        ) : (
                          <Lock size={20} className="text-gray-300" />
                        )}
                      </div>
                      <div className="min-w-0 flex-1">
                        <h3 className={cn("font-bold truncate", (match.isPropertyOwner || match.property.origem === 'Construtora') ? "text-gray-900" : "text-gray-400 italic")}>
                          {displayPropertyName}
                        </h3>
                        <p className="text-[10px] text-gray-400 font-bold uppercase tracking-wider mt-1">
                          {match.property.origem === 'Construtora' ? 'Construtora: ' : 'Corretor: '}
                          <span className="text-secondary">{match.propertyOwnerName}</span>
                        </p>
                      </div>
                    </div>
                  </div>

                  <p className="mx-auto mt-3 max-w-3xl text-center text-xs leading-relaxed text-gray-600">
                    <span className="font-bold text-indigo-600">Por que combina: </span>{match.explanation.summary}
                  </p>
                  
                  <div className="mt-4 flex justify-center text-gray-300">
                    {isExpanded ? <ChevronUp size={20} /> : <ChevronDown size={20} />}
                  </div>
                </div>

                <AnimatePresence>
                  {isExpanded && (
                    <motion.div 
                      initial={{ height: 0, opacity: 0 }} 
                      animate={{ height: 'auto', opacity: 1 }} 
                      exit={{ height: 0, opacity: 0 }} 
                      className="border-t border-gray-50 bg-gray-50/50 p-8"
                    >
                      <div className="grid grid-cols-1 lg:grid-cols-3 gap-8">
                        <div className="lg:col-span-2 space-y-6">
                          <h4 className="text-xs font-black text-gray-400 uppercase tracking-widest">Análise Técnica</h4>
                          <div className="grid grid-cols-2 sm:grid-cols-3 gap-4">
                            <div className="bg-white p-4 rounded-2xl border border-gray-100">
                              <div className="flex items-center justify-between mb-2">
                                <MapPin size={14} className="text-rose-500" />
                                <span className="text-xs font-black text-gray-900">{match.details.localizacao}%</span>
                              </div>
                              <p className="text-[10px] font-bold text-gray-400 uppercase">Localização</p>
                            </div>
                            <div className="bg-white p-4 rounded-2xl border border-gray-100">
                              <div className="flex items-center justify-between mb-2">
                                <DollarSign size={14} className="text-emerald-500" />
                                <span className="text-xs font-black text-gray-900">{match.details.preco}%</span>
                              </div>
                              <p className="text-[10px] font-bold text-gray-400 uppercase">Preço</p>
                            </div>
                            <div className="bg-white p-4 rounded-2xl border border-gray-100">
                              <div className="flex items-center justify-between mb-2">
                                <BedDouble size={14} className="text-indigo-500" />
                                <span className="text-xs font-black text-gray-900">{match.details.quartos}%</span>
                              </div>
                              <p className="text-[10px] font-bold text-gray-400 uppercase">Quartos</p>
                            </div>
                            {match.details.vagas > 0 && <div className="bg-white p-4 rounded-2xl border border-gray-100">
                              <div className="flex items-center justify-between mb-2">
                                <Car size={14} className="text-amber-500" />
                                <span className="text-xs font-black text-gray-900">{match.details.vagas}%</span>
                              </div>
                              <p className="text-[10px] font-bold text-gray-400 uppercase">Vagas</p>
                            </div>}
                          </div>
                          <div className="rounded-2xl border border-indigo-100 bg-indigo-50/70 p-4">
                            <p className="text-[10px] font-black uppercase tracking-widest text-indigo-500">Por que combina</p>
                            <p className="mt-2 text-sm leading-relaxed text-gray-700">{match.explanation.summary}</p>
                          </div>
                        </div>

                        <div className="flex flex-col gap-3">
                          <p className="text-[10px] font-bold text-gray-400 uppercase tracking-widest text-center">Classificar Parceria</p>
                          
                          <div className="flex flex-col gap-2">
                            <button 
                              onClick={() => updateMatchStatus.mutate({ 
                                clientId: match.client.id, 
                                propertyId: match.property.id, 
                                score: match.score, 
                                status: 'Concluído' 
                              })}
                              disabled={updateMatchStatus.isPending || match.status === 'Concluído'}
                              className={cn(
                                "flex items-center justify-center gap-2 px-4 py-3 rounded-2xl font-bold text-sm transition-all",
                                match.status === 'Concluído' 
                                  ? "bg-emerald-500 text-white shadow-lg shadow-emerald-500/20" 
                                  : "bg-white border border-emerald-200 text-emerald-600 hover:bg-emerald-50"
                              )}
                            >
                              <CheckCircle2 size={18} />
                              {match.status === 'Concluído' ? 'Parceria Concluída' : 'Marcar como Concluída'}
                            </button>

                            <button
                              onClick={(event) => {
                                event.stopPropagation();
                                setMatchToDiscard(match);
                              }}
                              className="flex items-center justify-center gap-2 rounded-2xl border border-rose-200 bg-white px-4 py-3 text-sm font-bold text-rose-600 transition-all hover:bg-rose-50"
                            >
                              <Ban size={17} /> Não serve · descartar
                            </button>

                            <button 
                              onClick={() => updateMatchStatus.mutate({ 
                                clientId: match.client.id, 
                                propertyId: match.property.id, 
                                score: match.score, 
                                status: 'Terminado' 
                              })}
                              disabled={updateMatchStatus.isPending || match.status === 'Terminado'}
                              className={cn(
                                "flex items-center justify-center gap-2 px-4 py-3 rounded-2xl font-bold text-sm transition-all",
                                match.status === 'Terminado' 
                                  ? "bg-gray-400 text-white" 
                                  : "bg-white border border-gray-200 text-gray-500 hover:bg-gray-50"
                              )}
                            >
                              <XCircle size={18} />
                              {match.status === 'Terminado' ? 'Match Terminado' : 'Terminar sem Parceria'}
                            </button>

                            {match.status !== 'Novo' && (
                              <button 
                                onClick={() => updateMatchStatus.mutate({ 
                                  clientId: match.client.id, 
                                  propertyId: match.property.id, 
                                  score: match.score, 
                                  status: 'Novo' 
                                })}
                                className="text-[10px] font-bold text-gray-400 hover:text-gray-600 underline"
                              >
                                Reverter para Ativo
                              </button>
                            )}
                          </div>

                          <div className="mt-2 pt-4 border-t border-gray-100">
                            {!(match.isClientOwner && match.isPropertyOwner) && match.property.origem !== 'Construtora' && (
                              <a 
                                href={whatsappLink}
                                target="_blank"
                                rel="noopener noreferrer"
                                className="flex items-center justify-center gap-2 w-full p-3 bg-emerald-500 text-white rounded-xl font-bold text-xs shadow-md shadow-emerald-500/20 hover:bg-emerald-600 transition-all"
                              >
                                <Phone size={14} /> Falar com {partnerName}
                              </a>
                            )}
                            {match.property.origem === 'Construtora' && (
                              <div className="p-3 bg-indigo-50 rounded-xl text-center">
                                <p className="text-[10px] font-bold text-indigo-600 uppercase">Empreendimento Oficial</p>
                              </div>
                            )}
                          </div>
                        </div>
                      </div>
                    </motion.div>
                  )}
                </AnimatePresence>
              </div>
            );
          })
        )}
      </div>
      {matchToDiscard && <DiscardMatchDialog propertyTitle={matchToDiscard.property?.titulo || 'Imóvel'} busy={isDiscardingMatch} onCancel={() => setMatchToDiscard(null)} onConfirm={(category, note) => discardMatch(matchToDiscard, category, note)} />}
    </div>
  );
}
