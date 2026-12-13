"use client";

import React from 'react';
import { useNavigate } from 'react-router-dom';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { 
  Globe, 
  Plus, 
  ExternalLink, 
  Copy, 
  Trash2, 
  Loader2,
  MousePointer2,
  Users,
  Lock,
  Edit2
} from 'lucide-react';
import { supabase } from '../integrations/supabase/client';
import { useAuth } from '../components/AuthProvider';
import { cn, formatDate } from '../lib/utils';
import toast from 'react-hot-toast';

export default function ListarLandingPages() {
  const navigate = useNavigate();
  const { user } = useAuth();
  const queryClient = useQueryClient();

  const { data: pages = [], isLoading } = useQuery({
    queryKey: ['landing_pages', user?.id],
    queryFn: async () => {
      const { data, error } = await supabase
        .from('landing_pages')
        .select('*')
        .eq('corretor_id', user?.id)
        .order('created_at', { ascending: false });
      if (error) throw error;
      return data;
    },
    enabled: !!user?.id
  });

  const deleteMutation = useMutation({
    mutationFn: async (id: string) => {
      const { error } = await supabase.from('landing_pages').delete().eq('id', id);
      if (error) throw error;
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['landing_pages'] });
      toast.success('Página removida!');
    }
  });

  const copyLink = (slug: string) => {
    const url = `${window.location.origin}/lp/${slug}`;
    navigator.clipboard.writeText(url);
    toast.success('Link copiado!');
  };

  if (isLoading) return <div className="flex justify-center py-20"><Loader2 className="animate-spin text-secondary" size={32} /></div>;

  return (
    <div className="max-w-5xl mx-auto space-y-8 animate-in fade-in slide-in-from-bottom-4 duration-700">
      <div className="flex items-center justify-between">
        <div>
          <h1 className="text-2xl font-bold text-gray-900">Minhas Landing Pages</h1>
          <p className="text-gray-500 text-sm">Gerencie seus links de captura e campanhas.</p>
        </div>
        <button 
          onClick={() => navigate('/landing-pages/criar')}
          className="flex items-center gap-2 px-6 py-2.5 bg-secondary text-white rounded-xl font-bold shadow-lg shadow-secondary/20"
        >
          <Plus size={18} /> Nova Página
        </button>
      </div>

      <div className="grid grid-cols-1 gap-4">
        {pages.map((page: any) => (
          <div key={page.id} className="bg-white p-6 rounded-3xl border border-gray-100 shadow-sm hover:shadow-md transition-all flex flex-col md:flex-row md:items-center justify-between gap-6">
            <div className="flex items-center gap-4">
              <div className="w-14 h-14 rounded-2xl bg-indigo-50 flex items-center justify-center text-indigo-600 shrink-0">
                <Globe size={28} />
              </div>
              <div>
                <h3 className="font-bold text-gray-900">{page.titulo}</h3>
                <div className="flex items-center gap-3 mt-1">
                  <span className="text-xs text-gray-400 flex items-center gap-1">
                    {page.lead_visibilidade === 'Privado' ? <Lock size={12} /> : <Users size={12} />}
                    Leads: {page.lead_visibilidade}
                  </span>
                  <span className="text-xs text-gray-400">• Criada em {formatDate(page.created_at)}</span>
                </div>
              </div>
            </div>

            <div className="flex items-center gap-2">
              <button 
                onClick={() => copyLink(page.slug)}
                className="flex items-center gap-2 px-4 py-2 bg-gray-50 text-gray-600 rounded-xl text-xs font-bold hover:bg-gray-100 transition-all"
              >
                <Copy size={14} /> Copiar Link
              </button>
              <button 
                onClick={() => navigate(`/landing-pages/editar/${page.id}`)}
                className="flex items-center gap-2 px-4 py-2 bg-white border border-gray-200 text-gray-600 rounded-xl text-xs font-bold hover:bg-gray-100 transition-all"
              >
                <Edit2 size={14} /> Editar
              </button>
              <a 
                href={`/lp/${page.slug}`} 
                target="_blank" 
                rel="noopener noreferrer"
                className="flex items-center gap-2 px-4 py-2 bg-indigo-50 text-indigo-600 rounded-xl text-xs font-bold hover:bg-indigo-100 transition-all"
              >
                <ExternalLink size={14} /> Visualizar
              </a>
              <button 
                onClick={() => window.confirm('Excluir esta página?') && deleteMutation.mutate(page.id)}
                className="p-2 text-gray-400 hover:text-rose-500 transition-colors"
              >
                <Trash2 size={18} />
              </button>
            </div>
          </div>
        ))}

        {pages.length === 0 && (
          <div className="py-20 text-center bg-white rounded-[40px] border border-dashed border-gray-200">
            <MousePointer2 size={48} className="mx-auto text-gray-200 mb-4" />
            <h3 className="text-lg font-bold text-gray-900">Nenhuma página criada</h3>
            <p className="text-gray-500 text-sm mt-1">Crie sua primeira Landing Page para começar a captar leads.</p>
          </div>
        )}
      </div>
    </div>
  );
}