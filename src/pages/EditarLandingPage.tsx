"use client";

import React, { useState, useRef, useEffect } from 'react';
import { useNavigate, useParams } from 'react-router-dom';
import { 
  Layout, 
  Save, 
  ChevronLeft, 
  Image as ImageIcon, 
  Video, 
  MessageSquare, 
  Target, 
  Loader2,
  Plus,
  X,
  Globe,
  MapPin,
  Building2,
  DollarSign,
  BedDouble
} from 'lucide-react';
import { supabase } from '../integrations/supabase/client';
import { useAuth } from '../components/AuthProvider';
import { useAppStore } from '../store';
import { cn } from '../lib/utils';
import { useQuery } from '@tanstack/react-query';
import { compressImage } from '../lib/image';
import toast from 'react-hot-toast';

export default function EditarLandingPage() {
  const { id } = useParams();
  const navigate = useNavigate();
  const { user } = useAuth();
  const { agency, user: storeUser } = useAppStore();
  const [isLoading, setIsLoading] = useState(true);
  const [isSaving, setIsSaving] = useState(false);
  const [isUploading, setIsUploading] = useState(false);
  const fileInputRef = useRef<HTMLInputElement>(null);

  const [formData, setFormData] = useState({
    titulo: '',
    slug: '',
    descricao: '',
    informacoes_tecnicas: '',
    fluxo_pagamento: '',
    video_url: '',
    whatsapp_numero: '',
    pixel_id: '',
    google_tag_id: '',
    lead_visibilidade: 'Privado' as 'Privado' | 'Agencia',
    imagens: [] as string[],
    google_maps_url: '',
    property_id: '',
    nome_exibicao_tipo: 'corretor' as 'corretor' | 'agencia',
    preco: '',
    preco_tipo: 'unico' as 'unico' | 'multi',
    valores_tipologias: [] as Array<{ quartos: string, preco: string }>,
    site_slug: ''
  });

  const maskCurrency = (v: string) => {
    const n = v.replace(/\D/g, '');
    if (!n) return '';
    return new Intl.NumberFormat('pt-BR', { style: 'currency', currency: 'BRL' }).format(parseFloat(n) / 100);
  };

  // Busca sites pessoais criados pelo corretor
  const { data: personalSites = [] } = useQuery({
    queryKey: ['personal_sites_selection_edit', user?.id],
    queryFn: async () => {
      const { data, error } = await supabase
        .from('personal_sites')
        .select('id, titulo, slug')
        .eq('corretor_id', user?.id)
        .order('created_at', { ascending: false });
      if (error) throw error;
      return data || [];
    },
    enabled: !!user?.id
  });

  useEffect(() => {
    async function loadPage() {
      if (!id) return;
      const { data, error } = await supabase
        .from('landing_pages')
        .select('*')
        .eq('id', id)
        .single();
      
      if (error) {
        toast.error('Erro ao carregar landing page');
        navigate('/landing-pages/ver');
        return;
      }

      if (data) {
        // Separamos as strings combinadas salvas dentro de video_url
        const [videoUrl, googleMapsUrl, nomeExibicaoTipo, savedDisplayName, savedPreco, siteSlug] = (data.video_url || '').split('|||');

        // Analisa se o preço é único ou múltiplo (contém :::)
        const isMulti = (savedPreco || '').includes(':::');
        let precosTipologias = [
          { quartos: '2 Quartos', preco: '' },
          { quartos: '3 Quartos', preco: '' }
        ];
        let singlePreco = savedPreco || '';

        if (isMulti) {
          precosTipologias = savedPreco.split(':::').map((item: string) => {
            const [q, p] = item.split(':');
            return { quartos: q || '', preco: p || '' };
          });
          singlePreco = '';
        }

        setFormData({
          titulo: data.titulo || '',
          slug: data.slug || '',
          descricao: data.descricao || '',
          informacoes_tecnicas: data.informacoes_tecnicas || '',
          fluxo_pagamento: data.fluxo_pagamento || '',
          video_url: videoUrl || '',
          whatsapp_numero: data.whatsapp_numero || '',
          pixel_id: data.pixel_id || '',
          google_tag_id: data.google_tag_id || '',
          lead_visibilidade: data.lead_visibilidade as any || 'Privado',
          imagens: data.imagens || [],
          google_maps_url: googleMapsUrl || '',
          property_id: data.property_id || '',
          nome_exibicao_tipo: (nomeExibicaoTipo as any) || 'corretor',
          preco: singlePreco,
          preco_tipo: isMulti ? 'multi' : 'unico',
          valores_tipologias: precosTipologias,
          site_slug: siteSlug || ''
        });
      }
      setIsLoading(false);
    }
    loadPage();
  }, [id, navigate]);

  const handleFileUpload = async (event: React.ChangeEvent<HTMLInputElement>) => {
    const files = event.target.files;
    if (!files || files.length === 0 || !user) return;

    setIsUploading(true);
    const newPhotos: string[] = [];

    try {
      for (let i = 0; i < files.length; i++) {
        const file = files[i];
        const base64 = await compressImage(file);
        newPhotos.push(base64);
      }

      setFormData(prev => ({ ...prev, imagens: [...prev.imagens, ...newPhotos] }));
      toast.success(`${newPhotos.length} foto(s) adicionada(s) e otimizada(s)!`);
    } catch (error: any) {
      toast.error('Erro ao processar fotos: ' + error.message);
    } finally {
      setIsUploading(false);
      if (fileInputRef.current) fileInputRef.current.value = '';
    }
  };

  const handleAddTipologia = () => {
    setFormData(prev => ({
      ...prev,
      valores_tipologias: [...prev.valores_tipologias, { quartos: '', preco: '' }]
    }));
  };

  const handleRemoveTipologia = (index: number) => {
    setFormData(prev => ({
      ...prev,
      valores_tipologias: prev.valores_tipologias.filter((_, idx) => idx !== index)
    }));
  };

  const handleTipologiaChange = (index: number, field: 'quartos' | 'preco', value: string) => {
    const updated = [...formData.valores_tipologias];
    updated[index] = {
      ...updated[index],
      [field]: field === 'preco' ? maskCurrency(value) : value
    };
    setFormData(prev => ({ ...prev, valores_tipologias: updated }));
  };

  const handleSave = async () => {
    if (!formData.titulo || !formData.slug) return toast.error('Título e Link (Slug) são obrigatórios');
    
    setIsSaving(true);
    try {
      const resolvedDisplayName = formData.nome_exibicao_tipo === 'agencia' && agency?.nome 
        ? agency.nome 
        : (storeUser?.nome || 'Corretor Associado');

      // Se for múltiplos preços, serializamos usando o delimitador :::
      const finalPreco = formData.preco_tipo === 'multi'
        ? formData.valores_tipologias
            .filter(t => t.quartos && t.preco)
            .map(t => `${t.quartos}:${t.preco}`)
            .join(':::')
        : formData.preco;

      // Combinamos video_url, google_maps_url, nome_exibicao_tipo, resolvedDisplayName, preco e site_slug usando o delimitador |||
      const combinedVideoUrl = [
        formData.video_url,
        formData.google_maps_url,
        formData.nome_exibicao_tipo,
        resolvedDisplayName,
        finalPreco,
        formData.site_slug
      ].join('|||');

      const { error } = await supabase
        .from('landing_pages')
        .update({
          titulo: formData.titulo,
          slug: formData.slug.toLowerCase().replace(/\s+/g, '-'),
          descricao: formData.descricao,
          informacoes_tecnicas: formData.informacoes_tecnicas,
          fluxo_pagamento: formData.fluxo_pagamento,
          video_url: combinedVideoUrl,
          whatsapp_numero: formData.whatsapp_numero,
          pixel_id: formData.pixel_id,
          google_tag_id: formData.google_tag_id,
          lead_visibilidade: formData.lead_visibilidade,
          imagens: formData.imagens,
          property_id: formData.property_id || null
        })
        .eq('id', id);

      if (error) throw error;
      toast.success('Landing Page atualizada com sucesso!');
      navigate('/landing-pages/ver');
    } catch (error: any) {
      toast.error('Erro ao salvar: ' + error.message);
    } finally {
      setIsSaving(false);
    }
  };

  if (isLoading) return <div className="flex justify-center py-20"><Loader2 className="animate-spin text-secondary" size={32} /></div>;

  return (
    <div className="w-full min-w-0 max-w-4xl mx-auto px-1 sm:px-0 space-y-6 sm:space-y-8 animate-in fade-in slide-in-from-bottom-4 duration-700 pb-20">
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3 min-w-0">
        <button onClick={() => navigate(-1)} className="flex items-center gap-2 text-gray-500 font-bold self-start shrink-0">
          <ChevronLeft size={20} /> Voltar
        </button>
        <h1 className="text-xl sm:text-2xl font-bold text-gray-900 min-w-0 break-words">Editar Landing Page</h1>
        <button 
          onClick={handleSave} 
          disabled={isSaving}
          className="flex items-center justify-center gap-2 w-full sm:w-auto px-4 sm:px-6 py-2.5 bg-secondary text-white rounded-xl font-bold shadow-lg shadow-secondary/20 disabled:opacity-50"
        >
          {isSaving ? <Loader2 className="animate-spin" size={18} /> : <Save size={18} />}
          Salvar Alterações
        </button>
      </div>

      <div className="min-w-0 bg-white rounded-2xl sm:rounded-[32px] border border-gray-100 shadow-sm p-4 sm:p-8 space-y-8 sm:space-y-10">
        {/* Informações Principais */}
        <section className="space-y-6">
          <h3 className="text-lg font-bold text-gray-900 flex items-center gap-2 border-b pb-4">
            <Globe size={20} className="text-secondary" /> Conteúdo da Página
          </h3>
          <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
            <div className="space-y-1.5">
              <label className="text-xs font-bold text-gray-400 uppercase">Nome do Empreendimento</label>
              <input 
                type="text" 
                value={formData.titulo} 
                onChange={e => setFormData({...formData, titulo: e.target.value})}
                placeholder="Ex: Residencial Mar Azul"
                className="w-full px-5 py-4 bg-gray-50 border-none rounded-2xl font-medium focus:ring-2 focus:ring-secondary/20 outline-none" 
              />
            </div>
            <div className="space-y-1.5">
              <label className="text-xs font-bold text-gray-400 uppercase">Link da Página (Slug)</label>
              <div className="relative">
                <span className="absolute left-5 top-1/2 -translate-y-1/2 text-gray-400 text-sm">/lp/</span>
                <input 
                  type="text" 
                  value={formData.slug} 
                  onChange={e => setFormData({...formData, slug: e.target.value})}
                  placeholder="meu-empreendimento"
                  className="w-full pl-12 pr-5 py-4 bg-gray-50 border-none rounded-2xl font-medium focus:ring-2 focus:ring-secondary/20 outline-none" 
                />
              </div>
            </div>
            <div className="md:col-span-2 space-y-1.5">
              <label className="text-xs font-bold text-gray-400 uppercase">Descrição de Venda</label>
              <textarea 
                value={formData.descricao} 
                onChange={e => setFormData({...formData, descricao: e.target.value})}
                className="w-full px-5 py-4 bg-gray-50 border-none rounded-2xl font-medium h-32 resize-none" 
                placeholder="Texto persuasivo para atrair o cliente..."
              />
            </div>
          </div>
        </section>

        {/* Configuração de Preço Flexível (Único ou Múltiplo) */}
        <section className="space-y-6">
          <h3 className="text-lg font-bold text-gray-900 flex items-center gap-2 border-b pb-4">
            <DollarSign size={20} className="text-emerald-500" /> Configurações de Valores
          </h3>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <button 
              type="button"
              onClick={() => setFormData(prev => ({ ...prev, preco_tipo: 'unico' }))}
              className={cn(
                "p-4 rounded-2xl border text-left transition-all flex items-center justify-between",
                formData.preco_tipo === 'unico' ? "border-secondary bg-secondary/5 ring-1 ring-secondary/5" : "border-gray-100 hover:border-gray-200"
              )}
            >
              <div>
                <p className="font-bold text-gray-900 text-sm">Preço Único</p>
                <p className="text-[10px] text-gray-400 mt-0.5">Exibe apenas um valor global ou inicial.</p>
              </div>
              <div className={cn("w-4 h-4 rounded-full border-4", formData.preco_tipo === 'unico' ? "border-secondary" : "border-gray-200")} />
            </button>

            <button 
              type="button"
              onClick={() => setFormData(prev => ({ ...prev, preco_tipo: 'multi' }))}
              className={cn(
                "p-4 rounded-2xl border text-left transition-all flex items-center justify-between",
                formData.preco_tipo === 'multi' ? "border-secondary bg-secondary/5 ring-1 ring-secondary/5" : "border-gray-100 hover:border-gray-200"
              )}
            >
              <div>
                <p className="font-bold text-gray-900 text-sm">Preços por Dormitórios / Tipologia</p>
                <p className="text-[10px] text-gray-400 mt-0.5">Permite preencher valores diferentes para 2 quartos, 3 quartos, etc.</p>
              </div>
              <div className={cn("w-4 h-4 rounded-full border-4", formData.preco_tipo === 'multi' ? "border-secondary" : "border-gray-200")} />
            </button>
          </div>

          <div className="pt-2 animate-in fade-in duration-300">
            {formData.preco_tipo === 'unico' ? (
              <div className="space-y-1.5 max-w-md">
                <label className="text-xs font-bold text-gray-400 uppercase">Valor do Empreendimento</label>
                <div className="relative">
                  <DollarSign className="absolute left-5 top-1/2 -translate-y-1/2 text-gray-400" size={18} />
                  <input 
                    type="text" 
                    value={formData.preco} 
                    onChange={e => setFormData({...formData, preco: maskCurrency(e.target.value)})}
                    placeholder="R$ 0,00"
                    className="w-full pl-12 pr-5 py-4 bg-gray-50 border-none rounded-2xl font-medium focus:ring-2 focus:ring-secondary/20 outline-none" 
                  />
                </div>
              </div>
            ) : (
              <div className="space-y-4">
                <div className="flex items-center justify-between">
                  <span className="text-xs font-bold text-gray-400 uppercase">Tipologias de Preços Cadastradas</span>
                  <button 
                    type="button" 
                    onClick={handleAddTipologia}
                    className="text-xs font-bold text-indigo-600 hover:underline flex items-center gap-1"
                  >
                    <Plus size={14} /> Adicionar Tipologia
                  </button>
                </div>

                <div className="space-y-3">
                  {formData.valores_tipologias.map((item, idx) => (
                    <div key={idx} className="flex flex-col sm:flex-row gap-3 sm:gap-4 sm:items-center min-w-0 bg-gray-50 p-3 sm:p-4 rounded-2xl border border-gray-100 animate-in slide-in-from-top-2 duration-200">
                      <div className="w-full min-w-0 flex-1 space-y-1">
                        <label className="text-[9px] font-bold text-gray-400 uppercase tracking-wider ml-1">Tipologia / Dormitórios</label>
                        <div className="relative">
                          <BedDouble className="absolute left-4 top-1/2 -translate-y-1/2 text-gray-400" size={16} />
                          <input 
                            type="text" 
                            value={item.quartos}
                            onChange={e => handleTipologiaChange(idx, 'quartos', e.target.value)}
                            placeholder="Ex: Unidade 2 Quartos, Cobertura, etc."
                            className="w-full pl-10 pr-4 py-2.5 bg-white border border-gray-200 rounded-xl text-xs font-bold outline-none"
                          />
                        </div>
                      </div>

                      <div className="w-full min-w-0 flex-1 space-y-1">
                        <label className="text-[9px] font-bold text-gray-400 uppercase tracking-wider ml-1">Preço (A partir de)</label>
                        <div className="relative">
                          <DollarSign className="absolute left-4 top-1/2 -translate-y-1/2 text-gray-400" size={16} />
                          <input 
                            type="text" 
                            value={item.preco}
                            onChange={e => handleTipologiaChange(idx, 'preco', e.target.value)}
                            placeholder="R$ 0,00"
                            className="w-full pl-9 pr-4 py-2.5 bg-white border border-gray-200 rounded-xl text-xs font-bold outline-none"
                          />
                        </div>
                      </div>

                      {formData.valores_tipologias.length > 1 && (
                        <button 
                          type="button"
                          onClick={() => handleRemoveTipologia(idx)}
                          className="self-end sm:self-auto p-2 text-gray-400 hover:text-rose-500 transition-colors"
                        >
                          <X size={18} />
                        </button>
                      )}
                    </div>
                  ))}
                </div>
              </div>
            )}
          </div>
        </section>

        {/* Vínculo de Vitrine de Vendas */}
        <section className="space-y-6">
          <h3 className="text-lg font-bold text-gray-900 flex items-center gap-2 border-b pb-4">
            <Layout size={20} className="text-indigo-500" /> Vinculação ao Meu Site (Vitrine Virtual)
          </h3>
          <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
            <div className="space-y-1.5">
              <label className="text-xs font-bold text-gray-400 uppercase">Selecione seu Site Criado (Opcional)</label>
              <select 
                value={formData.site_slug} 
                onChange={e => setFormData({...formData, site_slug: e.target.value})}
                className="w-full px-5 py-4 bg-gray-50 border-none rounded-2xl font-medium appearance-none"
              >
                <option value="">Não vincular a nenhum site</option>
                {personalSites.map((site: any) => (
                  <option key={site.id} value={site.slug}>
                    {site.titulo} (/{site.slug})
                  </option>
                ))}
              </select>
              <p className="text-[10px] text-gray-400 font-bold ml-1">
                Dica: Se selecionado, exibirá um botão na Landing Page permitindo ao visitante navegar para sua carteira completa de imóveis.
              </p>
            </div>
          </div>
        </section>

        {/* Configurações de Identidade Visual */}
        <section className="space-y-6">
          <h3 className="text-lg font-bold text-gray-900 flex items-center gap-2 border-b pb-4">
            <Building2 size={20} className="text-indigo-500" /> Identidade Visual e Nome no Topo
          </h3>
          <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
            <div className="space-y-1.5">
              <label className="text-xs font-bold text-gray-400 uppercase">Qual nome quer usar no topo?</label>
              <select 
                value={formData.nome_exibicao_tipo} 
                onChange={e => setFormData({...formData, nome_exibicao_tipo: e.target.value as any})}
                className="w-full px-5 py-4 bg-gray-50 border-none rounded-2xl font-medium appearance-none"
              >
                <option value="corretor">Nome do Corretor ({storeUser?.nome || 'Meu Nome'})</option>
                <option value="agencia">Nome da Imobiliária ({agency?.nome || 'Se houver vínculo'})</option>
              </select>
            </div>
          </div>
        </section>

        {/* Detalhes Técnicos */}
        <section className="space-y-6">
          <h3 className="text-lg font-bold text-gray-900 flex items-center gap-2 border-b pb-4">
            <Layout size={20} className="text-indigo-500" /> Detalhes e Pagamento
          </h3>
          <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
            <div className="space-y-1.5">
              <label className="text-xs font-bold text-gray-400 uppercase">Informações Técnicas</label>
              <textarea 
                value={formData.informacoes_tecnicas} 
                onChange={e => setFormData({...formData, informacoes_tecnicas: e.target.value})}
                className="w-full px-5 py-4 bg-gray-50 border-none rounded-2xl font-medium h-32 resize-none" 
                placeholder="Metragem, quartos, lazer, localização..."
              />
            </div>
            <div className="space-y-1.5">
              <label className="text-xs font-bold text-gray-400 uppercase">Fluxo de Pagamento</label>
              <textarea 
                value={formData.fluxo_pagamento} 
                onChange={e => setFormData({...formData, fluxo_pagamento: e.target.value})}
                className="w-full px-5 py-4 bg-gray-50 border-none rounded-2xl font-medium h-32 resize-none" 
                placeholder="Ex: Entrada 10% + 60 mensais..."
              />
            </div>
          </div>
        </section>

        {/* Localização e Google Maps */}
        <section className="space-y-6">
          <h3 className="text-lg font-bold text-gray-900 flex items-center gap-2 border-b pb-4">
            <MapPin size={20} className="text-rose-500" /> Localização no Google Maps
          </h3>
          <div className="space-y-1.5">
            <label className="text-xs font-bold text-gray-400 uppercase">Link de Compartilhamento ou Iframe de Incorporação</label>
            <input 
              type="text" 
              value={formData.google_maps_url} 
              onChange={e => setFormData({...formData, google_maps_url: e.target.value})}
              placeholder="Cole o link do endereço ou o código <iframe> de incorporação do Google Maps..."
              className="w-full px-5 py-4 bg-gray-50 border-none rounded-2xl font-medium focus:ring-2 focus:ring-secondary/20 outline-none" 
            />
            <p className="text-[10px] text-gray-400 font-bold ml-1">
              Dica: Você pode copiar o link do Maps diretamente ou ir em "Compartilhar" → "Incorporar um mapa" e colar o código aqui.
            </p>
          </div>
        </section>

        {/* Mídia */}
        <section className="space-y-6">
          <h3 className="text-lg font-bold text-gray-900 flex items-center gap-2 border-b pb-4">
            <ImageIcon size={20} className="text-emerald-500" /> Mídia e Vídeo
          </h3>
          <div className="space-y-4">
            <div className="space-y-1.5">
              <label className="text-xs font-bold text-gray-400 uppercase">URL do Vídeo (YouTube/Vimeo)</label>
              <div className="relative">
                <Video className="absolute left-5 top-1/2 -translate-y-1/2 text-gray-400" size={18} />
                <input 
                  type="text" 
                  value={formData.video_url} 
                  onChange={e => setFormData({...formData, video_url: e.target.value})}
                  className="w-full pl-12 pr-5 py-4 bg-gray-50 border-none rounded-2xl font-medium" 
                />
              </div>
            </div>
            
            <div 
              onClick={() => fileInputRef.current?.click()}
              className="border-2 border-dashed border-gray-200 rounded-3xl p-8 text-center hover:border-secondary/30 transition-all cursor-pointer bg-gray-50/50"
            >
              <input type="file" ref={fileInputRef} onChange={handleFileUpload} multiple className="hidden" accept="image/*" />
              <Plus className="mx-auto text-gray-400 mb-2" />
              <p className="text-sm font-bold text-gray-900">Adicionar Imagens do Empreendimento</p>
            </div>

            <div className="grid grid-cols-4 gap-4">
              {formData.imagens.map((img, i) => (
                <div key={i} className="relative aspect-video rounded-xl overflow-hidden group">
                  <img src={img} className="w-full h-full object-cover" alt="" />
                  <button 
                    onClick={() => setFormData(prev => ({ ...prev, imagens: prev.imagens.filter((_, idx) => idx !== i) }))}
                    className="absolute top-1 right-1 p-1 bg-rose-500 text-white rounded-lg opacity-0 group-hover:opacity-100 transition-opacity"
                  >
                    <X size={12} />
                  </button>
                </div>
              ))}
            </div>
          </div>
        </section>

        {/* Conversão e Tracking */}
        <section className="space-y-6">
          <h3 className="text-lg font-bold text-gray-900 flex items-center gap-2 border-b pb-4">
            <Target size={20} className="text-rose-500" /> Conversão e Marketing
          </h3>
          <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
            <div className="space-y-1.5">
              <label className="text-xs font-bold text-gray-400 uppercase">WhatsApp para Contato</label>
              <div className="relative">
                <MessageSquare className="absolute left-5 top-1/2 -translate-y-1/2 text-gray-400" size={18} />
                <input 
                  type="text" 
                  value={formData.whatsapp_numero} 
                  onChange={e => setFormData({...formData, whatsapp_numero: e.target.value})}
                  placeholder="27999990000"
                  className="w-full pl-12 pr-5 py-4 bg-gray-50 border-none rounded-2xl font-medium" 
                />
              </div>
            </div>
            <div className="space-y-1.5">
              <label className="text-xs font-bold text-gray-400 uppercase">Visibilidade dos Leads</label>
              <select 
                value={formData.lead_visibilidade} 
                onChange={e => setFormData({...formData, lead_visibilidade: e.target.value as any})}
                className="w-full px-5 py-4 bg-gray-50 border-none rounded-2xl font-medium appearance-none"
              >
                <option value="Privado">Privado (Só eu vejo)</option>
                <option value="Agencia">Agência (Toda a imobiliária)</option>
              </select>
            </div>
            <div className="space-y-1.5">
              <label className="text-xs font-bold text-gray-400 uppercase">Facebook Pixel ID (opcional)</label>
              <input 
                type="text" 
                inputMode="numeric"
                maxLength={20}
                value={formData.pixel_id} 
                onChange={e => setFormData({...formData, pixel_id: e.target.value.replace(/\D/g, '').slice(0, 20)})}
                placeholder="Somente números"
                className="w-full px-5 py-4 bg-gray-50 border-none rounded-2xl font-medium" 
              />
            </div>
            <div className="space-y-1.5">
              <label className="text-xs font-bold text-gray-400 uppercase">Google Tag ID</label>
              <input 
                type="text" 
                value={formData.google_tag_id} 
                onChange={e => setFormData({...formData, google_tag_id: e.target.value})}
                className="w-full px-5 py-4 bg-gray-50 border-none rounded-2xl font-medium" 
              />
            </div>
          </div>
        </section>
      </div>
    </div>
  );
}
