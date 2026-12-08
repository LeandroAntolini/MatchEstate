"use client";

import React from 'react';
import { useNavigate } from 'react-router-dom';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { 
  Layout, 
  Plus, 
  ExternalLink, 
  Copy, 
  Trash2, 
  Loader2,
  Globe,
  Settings2,
  MousePointer2
} from 'lucide-react';
import { supabase } from '../integrations/supabase/client';
import { useAuth } from '../components/AuthProvider';
import { cn, formatDate } from '../lib/utils';
import toast from 'react-hot-toast';

export default function ListarSites() {
  const navigate = useNavigate();
  const { user } = useAuth();
  const queryClient = useQueryClient();

  const { data: sites = [], isLoading } = useQuery({
    queryKey: ['personal_sites', user?.id],
    queryFn: async () => {
      const { data, error } = await supabase
        .from('personal_sites')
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
      const { error } = await supabase.from('personal_sites').delete().eq('id', id);
      if (error) throw error;
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['personal_sites'] });
      toast.success('Site removido!');
    }
  });

  const copyLink = (slug: string) => {
    const url = `${window.location.origin}/site/${slug}`;
    navigator.clipboard.writeText(url);
    toast.success('Link do seu site copiado!');
  };

  if (isLoading) return <div className="flex justify-center py-20"><Loader2 className="animate-spin text-secondary" size={32} /></div>;

  return (
    <div className="max-w-5xl mx-auto space-y-8 animate-in fade-in slide-in-from-bottom-4 duration-700">
      <div className="flex items-center justify-between">
        <div>
          <h1 className="text-2xl font-bold text-gray-900">Meus Sites</h1>
          <p className="text-gray-500 text-sm">Visualize e gerencie seus endereços públicos.</p>
        </div>
        <button 
          onClick={() => navigate('/sites/criar')}
          className="flex items-center gap-2 px-6 py-2.5 bg-secondary text-white rounded-xl font-bold shadow-lg shadow-secondary/20"
        >
          <Plus size={18} /> Novo Site
        </button>
      </div>

      <div className="grid grid-cols-1 gap-4">
        {sites.map((site: any) => (
          <div key={site.id} className="bg-white p-6 rounded-3xl border border-gray-100 shadow-sm hover:shadow-md transition-all flex flex-col md:flex-row md:items-center justify-between gap-6">
            <div className="flex items-center gap-4">
              <div className="w-14 h-14 rounded-2xl bg-indigo-50 flex items-center justify-center text-indigo-600 shrink-0">
                <Globe size={28} />
              </div>
              <div>
                <h3 className="font-bold text-gray-900">{site.titulo}</h3>
                <div className="flex items-center gap-3 mt-1">
                  <span className="text-xs text-secondary font-bold">/{site.slug}</span>
                  <span className="text-xs text-gray-400">• Criado em {formatDate(site.created_at)}</span>
                </div>
              </div>
            </div>

            <div className="flex items-center gap-2">
              <button 
                onClick={() => copyLink(site.slug)}
                className="flex items-center gap-2 px-4 py-2 bg-gray-50 text-gray-600 rounded-xl text-xs font-bold hover:bg-gray-100 transition-all"
              >
                <Copy size={14} /> Copiar Link
              </button>
              <a 
                href={`/site/${site.slug}`} 
                target="_blank" 
                rel="noopener noreferrer"
                className="flex items-center gap-2 px-4 py-2 bg-indigo-50 text-indigo-600 rounded-xl text-xs font-bold hover:bg-indigo-100 transition-all"
              >
                <ExternalLink size={14} /> Visualizar Site
              </a>
              <button 
                onClick={() => window.confirm('Excluir este site?') && deleteMutation.mutate(site.id)}
                className="p-2 text-gray-400 hover:text-rose-500 transition-colors"
              >
                <Trash2 size={18} />
              </button>
            </div>
          </div>
        ))}

        {sites.length === 0 && (
          <div className="py-20 text-center bg-white rounded-[40px] border border-dashed border-gray-200">
            <MousePointer2 size={48} className="mx-auto text-gray-200 mb-4" />
            <h3 className="text-lg font-bold text-gray-900">Você ainda não tem um site</h3>
            <p className="text-gray-500 text-sm mt-1">Clique no botão "Novo Site" para criar sua vitrine online personalizada.</p>
          </div>
        )}
      </div>
    </div>
  );
}