"use client";

import React from 'react';
import { 
  ShieldCheck, 
  Check, 
  X, 
  Building2, 
  Mail, 
  Phone, 
  Calendar,
  Loader2,
  AlertCircle,
  RefreshCcw,
  User
} from 'lucide-react';
import { supabase } from '../integrations/supabase/client';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { cn, formatDate } from '../lib/utils';
import { useAuth } from '../components/AuthProvider';
import { Navigate } from 'react-router-dom';
import toast from 'react-hot-toast';

const MASTER_EMAIL = "leandro.antolini@outlook.com";

export default function Autorizacoes() {
  const { user } = useAuth();
  const queryClient = useQueryClient();

  // Proteção de rota
  if (user?.email !== MASTER_EMAIL) {
    return <Navigate to="/" replace />;
  }

  const { data: pendingCompanies = [], isLoading, refetch } = useQuery({
    queryKey: ['pending_verified_companies'],
    queryFn: async () => {
      console.log("[Autorizacoes] Buscando empresas pendentes...");
      
      // Busca apenas as empresas primeiro para garantir visibilidade
      const { data: companies, error: companiesError } = await supabase
        .from('construction_companies')
        .select('*')
        .eq('type', 'Verified')
        .eq('status', 'Pendente')
        .order('created_at', { ascending: false });
      
      if (companiesError) {
        console.error("[Autorizacoes] Erro ao buscar empresas:", companiesError);
        throw companiesError;
      }

      if (!companies || companies.length === 0) return [];

      // Busca os perfis dos responsáveis separadamente
      const responsavelIds = [...new Set(companies.map(c => c.responsavel_id).filter(Boolean))];
      
      const { data: profiles, error: profilesError } = await supabase
        .from('profiles')
        .select('id, full_name')
        .in('id', responsavelIds);

      if (profilesError) {
        console.warn("[Autorizacoes] Erro ao buscar perfis dos responsáveis:", profilesError);
      }

      const profilesMap = (profiles || []).reduce((acc: any, curr: any) => {
        acc[curr.id] = curr.full_name;
        return acc;
      }, {});

      return companies.map(c => ({
        ...c,
        responsavel_nome: profilesMap[c.responsavel_id] || 'Não identificado'
      }));
    }
  });

  const handleApproval = useMutation({
    mutationFn: async ({ id, status }: { id: string, status: 'Aprovado' | 'Negado' }) => {
      const { error } = await supabase
        .from('construction_companies')
        .update({ status })
        .eq('id', id);
      if (error) throw error;
    },
    onSuccess: (_, variables) => {
      queryClient.invalidateQueries({ queryKey: ['pending_verified_companies'] });
      queryClient.invalidateQueries({ queryKey: ['construction_companies'] });
      queryClient.invalidateQueries({ queryKey: ['sidebar_authorizations_count'] });
      toast.success(variables.status === 'Aprovado' ? 'Construtora aprovada!' : 'Solicitação negada.');
    },
    onError: (err: any) => toast.error('Erro: ' + err.message)
  });

  if (isLoading) return <div className="flex items-center justify-center py-20"><Loader2 className="animate-spin text-secondary" size={32} /></div>;

  return (
    <div className="max-w-4xl mx-auto space-y-8 animate-in fade-in slide-in-from-bottom-4 duration-700">
      <div className="flex items-center justify-between">
        <div>
          <h1 className="text-2xl font-bold text-gray-900 flex items-center gap-2">
            Autorizações Pendentes
            <ShieldCheck className="text-indigo-600" size={24} />
          </h1>
          <p className="text-gray-500 text-sm">Analise e aprove solicitações de Contas Oficiais Verificadas.</p>
        </div>
        <button 
          onClick={() => refetch()} 
          className="p-2 text-gray-400 hover:text-secondary transition-colors"
          title="Atualizar lista"
        >
          <RefreshCcw size={20} />
        </button>
      </div>

      <div className="space-y-4">
        {pendingCompanies.length === 0 ? (
          <div className="bg-white rounded-[32px] border border-dashed border-gray-200 p-20 text-center">
            <Check className="mx-auto text-emerald-500 mb-4" size={48} />
            <h3 className="text-lg font-bold text-gray-900">Tudo em dia!</h3>
            <p className="text-sm text-gray-500 mt-1">Não há solicitações pendentes no momento.</p>
          </div>
        ) : (
          pendingCompanies.map((company: any) => (
            <div key={company.id} className="bg-white rounded-3xl border border-gray-100 shadow-sm p-6 flex flex-col md:flex-row md:items-center justify-between gap-6">
              <div className="flex items-center gap-4">
                <div className="w-16 h-16 rounded-2xl bg-indigo-50 flex items-center justify-center text-indigo-600 shrink-0">
                  <Building2 size={32} />
                </div>
                <div className="space-y-1">
                  <h2 className="text-lg font-bold text-gray-900">{company.nome}</h2>
                  <div className="flex flex-wrap gap-x-4 gap-y-1">
                    <div className="flex items-center gap-1 text-xs text-gray-500">
                      <Mail size={12} /> {company.email || 'E-mail não informado'}
                    </div>
                    {company.telefone && (
                      <div className="flex items-center gap-1 text-xs text-gray-500">
                        <Phone size={12} /> {company.telefone}
                      </div>
                    )}
                    <div className="flex items-center gap-1 text-xs text-gray-500">
                      <Calendar size={12} /> Solicitado em {formatDate(company.created_at)}
                    </div>
                  </div>
                  <div className="flex items-center gap-1.5 mt-1">
                    <User size={12} className="text-indigo-400" />
                    <p className="text-[10px] font-bold text-indigo-600 uppercase tracking-widest">
                      Solicitante: {company.responsavel_nome}
                    </p>
                  </div>
                  {company.drive_url && (
                    <div className="mt-2">
                      <a 
                        href={company.drive_url} 
                        target="_blank" 
                        rel="noopener noreferrer"
                        className="text-[10px] font-bold text-secondary hover:underline flex items-center gap-1"
                      >
                        Ver Drive de Materiais
                      </a>
                    </div>
                  )}
                </div>
              </div>

              <div className="flex items-center gap-3">
                <button 
                  onClick={() => handleApproval.mutate({ id: company.id, status: 'Negado' })}
                  disabled={handleApproval.isPending}
                  className="flex items-center gap-2 px-4 py-2 bg-rose-50 text-rose-600 rounded-xl font-bold text-sm hover:bg-rose-100 transition-all"
                >
                  <X size={18} /> Negar
                </button>
                <button 
                  onClick={() => handleApproval.mutate({ id: company.id, status: 'Aprovado' })}
                  disabled={handleApproval.isPending}
                  className="flex items-center gap-2 px-6 py-2 bg-emerald-500 text-white rounded-xl font-bold text-sm shadow-lg shadow-emerald-500/20 hover:bg-emerald-600 transition-all"
                >
                  <Check size={18} /> Aprovar
                </button>
              </div>
            </div>
          ))
        )}
      </div>

      <div className="p-4 bg-amber-50 rounded-2xl border border-amber-100 flex items-start gap-3">
        <AlertCircle className="text-amber-500 shrink-0 mt-0.5" size={18} />
        <p className="text-xs text-amber-700 leading-relaxed">
          Ao aprovar uma construtora, o responsável terá permissão para cadastrar empreendimentos oficiais que servirão de base para o motor de matching de todos os corretores da plataforma.
        </p>
      </div>
    </div>
  );
}