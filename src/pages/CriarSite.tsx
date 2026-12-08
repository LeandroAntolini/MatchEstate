"use client";

import React, { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { 
  Save, 
  ChevronLeft, 
  Layout, 
  Star, 
  List, 
  Plus, 
  X, 
  Search, 
  Building2, 
  Home, 
  Loader2,
  ChevronRight
} from 'lucide-react';
import { supabase } from '../integrations/supabase/client';
import { useAuth } from '../components/AuthProvider';
import { useQuery } from '@tanstack/react-query';
import { cn, formatCurrency } from '../lib/utils';
import { motion, AnimatePresence } from 'framer-motion';
import toast from 'react-hot-toast';

export default function CriarSite() {
  const navigate = useNavigate();
  const { user } = useAuth();
  const [isSaving, setIsSaving] = useState(false);
  const [isModalOpen, setIsModalOpen] = useState(false);
  const [modalType, setModalType] = useState<'featured' | 'all'>('featured');
  const [searchTerm, setSearchQuery] = useState('');

  const [formData, setFormData] = useState({
    titulo: '',
    slug: '',
    descricao: '',
    featured_properties: [] as any[],
    all_properties: [] as any[]
  });

  const { data: properties = [] } = useQuery({
    queryKey: ['properties_for_site'],
    queryFn: async () => {
      const { data, error } = await supabase
        .from('properties')
        .select('*')
        .order('data_cadastro', { ascending: false });
      if (error) throw error;
      return data || [];
    }
  });

  const filteredProperties = properties.filter(p => 
    p.titulo.toLowerCase().includes(searchTerm.toLowerCase()) || 
    p.bairro.toLowerCase().includes(searchTerm.toLowerCase())
  );

  const handleToggleProperty = (prop: any) => {
    if (modalType === 'featured') {
      if (formData.featured_properties.find(p => p.id === prop.id)) {
        setFormData(prev => ({ ...prev, featured_properties: prev.featured_properties.filter(p => p.id !== prop.id) }));
      } else {
        if (formData.featured_properties.length >= 3) {
          toast.error('Você só pode ter 3 imóveis em destaque.');
          return;
        }
        setFormData(prev => ({ ...prev, featured_properties: [...prev.featured_properties, prop] }));
      }
    } else {
      if (formData.all_properties.find(p => p.id === prop.id)) {
        setFormData(prev => ({ ...prev, all_properties: prev.all_properties.filter(p => p.id !== prop.id) }));
      } else {
        setFormData(prev => ({ ...prev, all_properties: [...prev.all_properties, prop] }));
      }
    }
  };

  const handleSave = async () => {
    if (!formData.titulo || !formData.slug) return toast.error('Título e Endereço (Slug) são obrigatórios');
    
    setIsSaving(true);
    try {
      const { error } = await supabase.from('personal_sites').insert([{
        titulo: formData.titulo,
        slug: formData.slug.toLowerCase().replace(/\s+/g, '-').replace(/[^\w-]/g, ''),
        descricao: formData.descricao,
        featured_properties: formData.featured_properties.map(p => p.id),
        all_properties: formData.all_properties.map(p => p.id),
        corretor_id: user?.id
      }]);

      if (error) throw error;
      toast.success('Site criado com sucesso!');
      navigate('/sites/ver');
    } catch (error: any) {
      toast.error('Erro ao salvar: ' + error.message);
    } finally {
      setIsSaving(false);
    }
  };

  return (
    <div className="max-w-4xl mx-auto space-y-8 animate-in fade-in slide-in-from-bottom-4 duration-700 pb-20">
      <div className="flex items-center justify-between">
        <button onClick={() => navigate(-1)} className="flex items-center gap-2 text-gray-500 font-bold">
          <ChevronLeft size={20} /> Voltar
        </button>
        <h1 className="text-2xl font-bold text-gray-900">Configurar Meu Site</h1>
        <button 
          onClick={handleSave} 
          disabled={isSaving}
          className="flex items-center gap-2 px-6 py-2.5 bg-secondary text-white rounded-xl font-bold shadow-lg shadow-secondary/20 disabled:opacity-50"
        >
          {isSaving ? <Loader2 className="animate-spin" size={18} /> : <Save size={18} />}
          Publicar Site
        </button>
      </div>

      <div className="bg-white rounded-[32px] border border-gray-100 shadow-sm p-8 space-y-10">
        <section className="space-y-6">
          <h3 className="text-lg font-bold text-gray-900 flex items-center gap-2 border-b pb-4">
            <Layout size={20} className="text-secondary" /> Identidade do Site
          </h3>
          <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
            <div className="space-y-1.5">
              <label className="text-xs font-bold text-gray-400 uppercase">Título do Site</label>
              <input 
                type="text" 
                value={formData.titulo} 
                onChange={e => setFormData({...formData, titulo: e.target.value})}
                placeholder="Ex: Leandro Antolini Corretor"
                className="w-full px-5 py-4 bg-gray-50 border-none rounded-2xl font-medium focus:ring-2 focus:ring-secondary/20 outline-none" 
              />
            </div>
            <div className="space-y-1.5">
              <label className="text-xs font-bold text-gray-400 uppercase">Endereço do Site (Slug)</label>
              <div className="relative">
                <span className="absolute left-5 top-1/2 -translate-y-1/2 text-gray-400 text-sm">/</span>
                <input 
                  type="text" 
                  value={formData.slug} 
                  onChange={e => setFormData({...formData, slug: e.target.value})}
                  placeholder="leandroantolini"
                  className="w-full pl-8 pr-5 py-4 bg-gray-50 border-none rounded-2xl font-medium focus:ring-2 focus:ring-secondary/20 outline-none" 
                />
              </div>
            </div>
            <div className="md:col-span-2 space-y-1.5">
              <label className="text-xs font-bold text-gray-400 uppercase">Bio / Descrição</label>
              <textarea 
                value={formData.descricao} 
                onChange={e => setFormData({...formData, descricao: e.target.value})}
                className="w-full px-5 py-4 bg-gray-50 border-none rounded-2xl font-medium h-24 resize-none" 
                placeholder="Fale um pouco sobre seu atendimento..."
              />
            </div>
          </div>
        </section>

        <section className="space-y-6">
          <div className="flex items-center justify-between border-b pb-4">
            <h3 className="text-lg font-bold text-gray-900 flex items-center gap-2">
              <Star size={20} className="text-amber-500" /> Imóveis em Destaque (Máx 3)
            </h3>
            <button 
              onClick={() => { setModalType('featured'); setIsModalOpen(true); }}
              className="text-xs font-bold text-secondary flex items-center gap-1 hover:underline"
            >
              <Plus size={14} /> Selecionar
            </button>
          </div>
          <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
            {formData.featured_properties.map(p => (
              <div key={p.id} className="relative bg-gray-50 rounded-2xl p-4 flex flex-col gap-3 group">
                <img src={p.foto_principal} className="w-full h-24 object-cover rounded-xl" alt="" />
                <p className="text-xs font-bold text-gray-900 truncate">{p.titulo}</p>
                <button 
                  onClick={() => setFormData(prev => ({ ...prev, featured_properties: prev.featured_properties.filter(item => item.id !== p.id) }))}
                  className="absolute -top-2 -right-2 p-1 bg-white border border-gray-100 text-rose-500 rounded-full shadow-sm"
                >
                  <X size={12} />
                </button>
              </div>
            ))}
            {formData.featured_properties.length === 0 && (
              <div className="col-span-3 py-10 text-center border-2 border-dashed border-gray-100 rounded-2xl text-gray-400 text-sm">
                Nenhum imóvel selecionado para destaque.
              </div>
            )}
          </div>
        </section>

        <section className="space-y-6">
          <div className="flex items-center justify-between border-b pb-4">
            <h3 className="text-lg font-bold text-gray-900 flex items-center gap-2">
              <List size={20} className="text-indigo-500" /> Todos os Imóveis do Site
            </h3>
            <button 
              onClick={() => { setModalType('all'); setIsModalOpen(true); }}
              className="text-xs font-bold text-secondary flex items-center gap-1 hover:underline"
            >
              <Plus size={14} /> Adicionar Imóveis
            </button>
          </div>
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            {formData.all_properties.map(p => (
              <div key={p.id} className="flex items-center gap-4 bg-gray-50 rounded-2xl p-3 relative group">
                <img src={p.foto_principal} className="w-12 h-12 object-cover rounded-lg" alt="" />
                <div className="flex-1 min-w-0">
                  <p className="text-xs font-bold text-gray-900 truncate">{p.titulo}</p>
                  <p className="text-[10px] text-gray-400">{p.bairro}</p>
                </div>
                <button 
                  onClick={() => setFormData(prev => ({ ...prev, all_properties: prev.all_properties.filter(item => item.id !== p.id) }))}
                  className="p-1.5 text-gray-400 hover:text-rose-500"
                >
                  <X size={16} />
                </button>
              </div>
            ))}
            {formData.all_properties.length === 0 && (
              <div className="col-span-2 py-10 text-center border-2 border-dashed border-gray-100 rounded-2xl text-gray-400 text-sm">
                Selecione os imóveis que deseja exibir no catálogo do seu site.
              </div>
            )}
          </div>
        </section>
      </div>

      {/* Modal de Seleção */}
      <AnimatePresence>
        {isModalOpen && (
          <div className="fixed inset-0 z-50 flex items-center justify-center p-4">
            <motion.div initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} onClick={() => setIsModalOpen(false)} className="absolute inset-0 bg-black/40 backdrop-blur-sm" />
            <motion.div initial={{ scale: 0.95, opacity: 0, y: 20 }} animate={{ scale: 1, opacity: 1, y: 0 }} exit={{ scale: 0.95, opacity: 0, y: 20 }} className="relative w-full max-w-2xl bg-white rounded-[32px] shadow-2xl overflow-hidden flex flex-col max-h-[80vh]">
              <div className="p-6 border-b border-gray-100 flex items-center justify-between bg-white sticky top-0 z-10">
                <div>
                  <h2 className="text-xl font-bold text-gray-900">Selecionar Imóveis</h2>
                  <p className="text-xs text-gray-500">Escolha entre suas captações e empreendimentos oficiais.</p>
                </div>
                <button onClick={() => setIsModalOpen(false)} className="p-2 hover:bg-gray-100 rounded-full text-gray-400"><X size={20} /></button>
              </div>
              
              <div className="p-4 bg-gray-50 border-b border-gray-100">
                <div className="relative">
                  <Search className="absolute left-3 top-1/2 -translate-y-1/2 text-gray-400" size={18} />
                  <input 
                    type="text" 
                    placeholder="Buscar por título ou bairro..." 
                    value={searchTerm}
                    onChange={(e) => setSearchQuery(e.target.value)}
                    className="w-full pl-10 pr-4 py-2 bg-white border border-gray-200 rounded-xl text-sm focus:ring-2 focus:ring-secondary/20 outline-none"
                  />
                </div>
              </div>

              <div className="flex-1 overflow-y-auto p-6 grid grid-cols-1 sm:grid-cols-2 gap-4">
                {filteredProperties.map(prop => {
                  const isSelected = modalType === 'featured' 
                    ? formData.featured_properties.find(p => p.id === prop.id)
                    : formData.all_properties.find(p => p.id === prop.id);
                  
                  return (
                    <button 
                      key={prop.id}
                      onClick={() => handleToggleProperty(prop)}
                      className={cn(
                        "p-4 bg-white border rounded-2xl hover:shadow-md transition-all flex items-center gap-4 text-left group",
                        isSelected ? "border-secondary ring-1 ring-secondary/10" : "border-gray-100"
                      )}
                    >
                      <div className="w-16 h-16 rounded-xl overflow-hidden shrink-0 bg-gray-100">
                        <img src={prop.foto_principal} className="w-full h-full object-cover" alt="" />
                      </div>
                      <div className="flex-1 min-w-0">
                        <h4 className="font-bold text-gray-900 truncate text-sm">{prop.titulo}</h4>
                        <p className="text-[10px] text-gray-400 mt-0.5">{prop.bairro}, {prop.cidade}</p>
                        <p className="text-[10px] font-bold text-emerald-600 mt-1">{formatCurrency(prop.preco)}</p>
                      </div>
                      <div className={cn(
                        "w-6 h-6 rounded-full flex items-center justify-center border transition-all",
                        isSelected ? "bg-secondary border-secondary text-white" : "border-gray-200 text-transparent"
                      )}>
                        <ChevronRight size={14} />
                      </div>
                    </button>
                  );
                })}
              </div>
              
              <div className="p-6 bg-gray-50 border-t border-gray-100 flex justify-end">
                <button onClick={() => setIsModalOpen(false)} className="px-8 py-3 bg-secondary text-white rounded-xl font-bold shadow-lg shadow-secondary/20 transition-all">
                  Concluir Seleção
                </button>
              </div>
            </motion.div>
          </div>
        )}
      </AnimatePresence>
    </div>
  );
}