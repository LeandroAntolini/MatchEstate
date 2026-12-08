"use client";

import React, { useState, useEffect } from 'react';
import { useParams } from 'react-router-dom';
import { 
  MessageSquare, 
  CheckCircle2, 
  Loader2, 
  ChevronRight,
  ChevronLeft,
  Info,
  CreditCard,
  Zap,
  MapPin,
  ExternalLink,
  Maximize2,
  X,
  Video,
  Grid,
  BedDouble
} from 'lucide-react';
import { supabase } from '../integrations/supabase/client';
import { cn, formatCurrency } from '../lib/utils';
import toast from 'react-hot-toast';

// Função robusta para gerar UUID v4 no lado do cliente
const generateUUID = () => {
  if (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function') {
    return crypto.randomUUID();
  }
  return 'xxxxxxxx-xxxx-4xxx-yxxx-xxxxxxxxxxxx'.replace(/[xy]/g, function(c) {
    const r = Math.random() * 16 | 0;
    const v = c === 'x' ? r : (r & 0x3 | 0x8);
    return v.toString(16);
  });
};

// Converte links do YouTube/Vimeo para formato embed correto
const getEmbedUrl = (url: string) => {
  if (!url) return '';
  
  // YouTube
  const regExp = /^.*(youtu.be\/|v\/|u\/\w\/|embed\/|watch\?v=|\&v=)([^#\&\?]*).*/;
  const match = url.match(regExp);
  if (match && match[2].length === 11) {
    return `https://www.youtube.com/embed/${match[2]}`;
  }
  
  // Vimeo
  const vimeoReg = /vimeo\.com\/([0-9]+)/;
  const vimeoMatch = url.match(vimeoReg);
  if (vimeoMatch) {
    return `https://player.vimeo.com/video/${vimeoMatch[1]}`;
  }
  
  return url;
};

export default function PublicLandingPage() {
  const { slug } = useParams();
  const [page, setPage] = useState<any>(null);
  const [loading, setLoading] = useState(true);
  const [submitting, setSubmitting] = useState(false);
  const [submitted, setSubmitted] = useState(false);
  const [activeMedia, setActiveMedia] = useState<string>(''); // Pode ser 'video' ou a URL de uma imagem
  const [activePhoto, setActivePhoto] = useState<string>(''); // Apenas para controle do Lightbox
  const [isLightboxOpen, setIsLightboxOpen] = useState(false);

  const [leadData, setLeadData] = useState({
    nome: '',
    email: '',
    telefone: ''
  });

  useEffect(() => {
    async function loadPage() {
      const { data, error } = await supabase
        .from('landing_pages')
        .select('*, properties(*)')
        .eq('slug', slug)
        .maybeSingle();
      
      if (error) {
        console.error(error);
      } else if (data) {
        // Separamos as strings salvas de forma combinada no campo video_url
        const [videoUrl, googleMapsUrl, nomeExibicaoTipo, savedDisplayName, savedPreco, siteSlug] = (data.video_url || '').split('|||');

        setPage({
          ...data,
          video_url: videoUrl,
          google_maps_url: googleMapsUrl,
          nome_exibicao_tipo: nomeExibicaoTipo || 'corretor',
          saved_display_name: savedDisplayName,
          custom_preco: savedPreco || '',
          site_slug: siteSlug || ''
        });

        // Inicialização do Facebook Pixel
        if (data.pixel_id) {
          const fbPixelId = data.pixel_id.trim();
          if (fbPixelId) {
            const w = window as any;
            if (!w.fbq) {
              w._fbq = function() {
                w._fbq.callMethod ? w._fbq.callMethod.apply(w._fbq, arguments) : w._fbq.queue.push(arguments);
              };
              if (!w._fbq) w._fbq = w._fbq;
              w.fbq = w._fbq;
              w.fbq.push = w._fbq;
              w.fbq.loaded = true;
              w.fbq.version = '2.0';
              w.fbq.queue = [];
              
              const t = document.createElement('script');
              t.async = true;
              t.src = 'https://connect.facebook.net/en_US/fbevents.js';
              const s = document.getElementsByTagName('script')[0];
              s.parentNode?.insertBefore(t, s);
            }
            w.fbq('init', fbPixelId);
            w.fbq('track', 'PageView');
          }
        }
      }
      setLoading(false);
    }
    loadPage();
  }, [slug]);

  // Busca o perfil do corretor e a imobiliária vinculada de forma separada
  const [brokerProfile, setBrokerProfile] = useState<any>(null);
  const [agencyName, setAgencyName] = useState<string>('');

  useEffect(() => {
    async function loadBroker() {
      if (!page?.corretor_id) return;
      try {
        const { data: profileData, error: profileError } = await supabase
          .from('profiles')
          .select('full_name, telefone, avatar_url, agency_id')
          .eq('id', page.corretor_id)
          .maybeSingle();
        
        if (!profileError && profileData) {
          setBrokerProfile(profileData);
          
          if (profileData.agency_id) {
            const { data: agencyData } = await supabase
              .from('agencies')
              .select('nome')
              .eq('id', profileData.agency_id)
              .maybeSingle();
            if (agencyData) {
              setAgencyName(agencyData.nome);
            }
          }
        }
      } catch (err) {
        console.error(err);
      }
    }
    loadBroker();
  }, [page]);

  useEffect(() => {
    if (page) {
      if (page.video_url) {
        setActiveMedia('video');
      } else {
        const firstImg = page.imagens?.[0] || 'https://images.unsplash.com/photo-1545324418-cc1a3fa10c00?auto=format&fit=crop&w=1600&q=80';
        setActiveMedia(firstImg);
        setActivePhoto(firstImg);
      }
    }
  }, [page]);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setSubmitting(true);
    try {
      const prop = page?.properties;
      
      const perfilInteresse = prop ? {
        property_id: prop.id,
        tipos: [prop.tipo],
        finalidade: [prop.finalidade || "Comprar"],
        orcamentoMax: prop.preco,
        orcamentoMin: prop.preco * 0.8,
        estado: prop.estado || "ES",
        cidade: prop.cidade || "Vila Velha",
        bairros: prop.bairro ? [prop.bairro] : [],
        bairrosEvitar: [],
        quartosMin: prop.quartos || 1,
        vagasMin: prop.vagas || 0,
        areaMin: prop.area_util || 0,
        caracteristicas: prop.caracteristicas || [],
        prioridades: { localizacao: 5, preco: 5, size: 3, lazer: 3, acabamento: 3 }
      } : {
        tipos: ["Apartamento"],
        finalidade: ["Comprar"],
        orcamentoMax: 0,
        orcamentoMin: 0,
        estado: "ES",
        cidade: "Vila Velha",
        bairros: [],
        bairrosEvitar: [],
        quartosMin: 1,
        vagasMin: 0,
        areaMin: 0,
        caracteristicas: [],
        prioridades: { localizacao: 5, preco: 5, size: 3, lazer: 3, acabamento: 3 }
      };

      const clientId = generateUUID();

      const { error: clientError } = await supabase
        .from('clients')
        .insert([{
          id: clientId,
          nome: leadData.nome,
          email: leadData.email,
          telefone: leadData.telefone,
          corretor_id: page.corretor_id,
          visibilidade: page.lead_visibilidade,
          origem: 'Portal',
          campanha: `LP: ${page.titulo}`,
          status: 'Ativo',
          funnel_stage: 'Novo Lead',
          perfil_interesse: perfilInteresse
        }]);

      if (clientError) throw clientError;

      if (page.property_id) {
        const { error: matchError } = await supabase.from('matches').insert([{
          client_id: clientId,
          property_id: page.property_id,
          score: 100,
          status: 'Novo'
        }]);
        
        if (matchError) {
          console.error("[PublicLandingPage] Erro ao criar o Match RLS:", matchError);
        }
      }

      setSubmitted(true);
      toast.success('Interesse registrado!');

      // Dispara o evento de conversão 'Lead' no Facebook Pixel
      const w = window as any;
      if (w.fbq && page?.pixel_id) {
        const numericPrice = page.custom_preco && !page.custom_preco.includes(':::')
          ? parseFloat(page.custom_preco.replace(/\D/g, '')) / 100 
          : (page.properties?.preco || 0);

        w.fbq('track', 'Lead', {
          content_name: page.titulo,
          content_category: 'Real Estate',
          value: numericPrice,
          currency: 'BRL'
        });
      }

    } catch (error: any) {
      toast.error('Erro ao enviar: ' + error.message);
    } finally {
      setSubmitting(false);
    }
  };

  const getMapsUrlInfo = (input: string) => {
    if (!input) return { isEmbed: false, url: '' };
    
    const iframeMatch = input.match(/src=["'](https:\/\/www\.google\.com\/maps\/embed[^"']+)["']/i);
    if (iframeMatch && iframeMatch[1]) {
      return { isEmbed: true, url: iframeMatch[1] };
    }

    if (input.includes('google.com/maps/embed')) {
      return { isEmbed: true, url: input };
    }

    return { isEmbed: false, url: input };
  };

  if (loading) return <div className="min-h-screen flex items-center justify-center bg-white"><Loader2 className="animate-spin text-secondary" size={40} /></div>;
  if (!page) return <div className="min-h-screen flex items-center justify-center bg-white font-bold">Página não encontrada.</div>;

  const mapsInfo = getMapsUrlInfo(page.google_maps_url || '');
  const allPhotos = page.imagens || [];
  const activePhotoIndex = allPhotos.indexOf(activePhoto);

  const handlePrevPhoto = (e: React.MouseEvent) => {
    e.stopPropagation();
    if (activePhotoIndex > 0) {
      const prevImg = allPhotos[activePhotoIndex - 1];
      setActivePhoto(prevImg);
      setActiveMedia(prevImg);
    } else {
      const lastImg = allPhotos[allPhotos.length - 1];
      setActivePhoto(lastImg);
      setActiveMedia(lastImg);
    }
  };

  const handleNextPhoto = (e: React.MouseEvent) => {
    e.stopPropagation();
    if (activePhotoIndex < allPhotos.length - 1) {
      const nextImg = allPhotos[activePhotoIndex + 1];
      setActivePhoto(nextImg);
      setActiveMedia(nextImg);
    } else {
      const firstImg = allPhotos[0];
      setActivePhoto(firstImg);
      setActiveMedia(firstImg);
    }
  };

  const displayType = page?.nome_exibicao_tipo || 'corretor';
  const displayName = page?.saved_display_name || (brokerProfile 
    ? (displayType === 'agencia' && agencyName ? agencyName : (brokerProfile.full_name || 'Corretor Associado'))
    : 'Corretor Associado');

  const targetPhone = page?.whatsapp_numero || brokerProfile?.telefone;
  const whatsappLink = targetPhone 
    ? `https://wa.me/55${targetPhone.replace(/\D/g, '')}?text=Olá ${displayName}, gostaria de mais detalhes sobre o imóvel "${page.titulo}" que vi no portal.` 
    : '#';

  // Analisa se o preço é único ou múltiplo (contém :::)
  const isMultiPrice = (page.custom_preco || '').includes(':::');
  const multiPrices = isMultiPrice 
    ? page.custom_preco.split(':::').map((item: string) => {
        const [q, p] = item.split(':');
        return { quartos: q || '', preco: p || '' };
      })
    : [];

  return (
    <div className="min-h-screen bg-slate-50 font-sans text-gray-900 pb-20">
      {/* Header Fino Público */}
      <header className="bg-white border-b border-gray-100 py-4 px-6 sticky top-0 z-40 shadow-sm">
        <div className="max-w-6xl mx-auto flex items-center justify-between gap-4">
          {/* Topo Esquerdo: Nome e Foto do Corretor */}
          <div className="flex items-center gap-3 min-w-0">
            {brokerProfile?.avatar_url ? (
              <img 
                src={brokerProfile.avatar_url} 
                alt="" 
                className="w-9 h-9 rounded-full object-cover border border-gray-100 shrink-0"
              />
            ) : (
              <div className="w-9 h-9 bg-secondary rounded-full flex items-center justify-center shrink-0">
                <span className="text-white font-black text-sm">
                  {displayName.charAt(0)}
                </span>
              </div>
            )}
            <span className="font-extrabold text-base sm:text-lg text-gray-900 truncate">
              {displayName}
            </span>
          </div>

          {/* Topo Direito: Botões de Ação */}
          <div className="flex items-center gap-2 shrink-0">
            {page.site_slug && (
              <a 
                href={`/site/${page.site_slug}`} 
                target="_blank" 
                rel="noopener noreferrer"
                className="hidden sm:flex items-center gap-1.5 px-4 py-2 bg-indigo-50 hover:bg-indigo-100 text-indigo-600 rounded-xl text-xs font-bold transition-all"
              >
                <Grid size={14} /> Ver Outros Imóveis
              </a>
            )}
            {targetPhone && (
              <a 
                href={whatsappLink} 
                target="_blank" 
                rel="noopener noreferrer"
                className="flex items-center gap-2 px-3.5 py-2 bg-emerald-50 text-white rounded-xl font-bold hover:bg-emerald-600 transition-colors text-xs shadow-sm"
              >
                <MessageSquare size={14} />
                <span className="hidden sm:inline">WhatsApp</span>
              </a>
            )}
          </div>
        </div>
      </header>

      {/* Seção de Destaque Visual no Topo (Galeria + Título) */}
      <section className="bg-white border-b border-gray-100 py-8 sm:py-12">
        <div className="max-w-6xl mx-auto px-4 sm:px-6 grid grid-cols-1 lg:grid-cols-12 gap-8">
          
          {/* Galeria de Imagens Interativa / Vídeo (Esquerda - 7 colunas) */}
          <div className="lg:col-span-7 space-y-4">
            <div 
              onClick={() => {
                if (activeMedia !== 'video') {
                  setIsLightboxOpen(true);
                }
              }}
              className={cn(
                "aspect-[16/10] rounded-[32px] overflow-hidden border border-gray-100 bg-gray-100 relative shadow-md group",
                activeMedia !== 'video' ? "cursor-zoom-in" : ""
              )}
            >
              {activeMedia === 'video' && page.video_url ? (
                <iframe 
                  src={getEmbedUrl(page.video_url)} 
                  className="w-full h-full border-none"
                  allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture"
                  allowFullScreen
                />
              ) : (
                <img src={activeMedia} className="w-full h-full object-cover transition-transform duration-500 group-hover:scale-[1.02]" alt="" />
              )}
              
              {activeMedia !== 'video' && (
                <div className="absolute inset-0 bg-gradient-to-t from-black/30 via-transparent to-transparent opacity-0 group-hover:opacity-100 transition-opacity duration-300 flex items-end justify-end p-6">
                  <div className="bg-white/90 backdrop-blur-sm p-3 rounded-2xl text-gray-900 shadow-lg flex items-center gap-2 font-bold text-xs">
                    <Maximize2 size={16} /> Ampliar Foto
                  </div>
                </div>
              )}

              {activeMedia !== 'video' && allPhotos.length > 1 && (
                <>
                  <button 
                    onClick={handlePrevPhoto}
                    className="absolute left-4 top-1/2 -translate-y-1/2 w-10 h-10 rounded-full bg-white/80 backdrop-blur-sm text-gray-800 flex items-center justify-center hover:bg-white transition-all shadow-md"
                  >
                    <ChevronLeft size={20} />
                  </button>
                  <button 
                    onClick={handleNextPhoto}
                    className="absolute right-4 top-1/2 -translate-y-1/2 w-10 h-10 rounded-full bg-white/80 backdrop-blur-sm text-gray-800 flex items-center justify-center hover:bg-white transition-all shadow-md"
                  >
                    <ChevronRight size={20} />
                  </button>
                </>
              )}
            </div>

            {/* Miniaturas */}
            {(allPhotos.length > 0 || page.video_url) && (
              <div className="flex gap-3 overflow-x-auto py-2 scrollbar-none">
                {page.video_url && (
                  <button 
                    onClick={() => setActiveMedia('video')}
                    className={cn(
                      "w-20 h-16 rounded-2xl overflow-hidden border-2 shrink-0 transition-all bg-slate-900 flex flex-col items-center justify-center text-white gap-1",
                      activeMedia === 'video' ? "border-secondary scale-95 shadow-md" : "border-transparent opacity-60 hover:opacity-100"
                    )}
                  >
                    <Video size={20} className="text-red-500 fill-red-500" />
                    <span className="text-[9px] font-bold uppercase">Vídeo</span>
                  </button>
                )}

                {allPhotos.map((photo: string, index: number) => (
                  <button 
                    key={index}
                    onClick={() => {
                      setActiveMedia(photo);
                      setActivePhoto(photo);
                    }}
                    className={cn(
                      "w-20 h-16 rounded-2xl overflow-hidden border-2 shrink-0 transition-all",
                      activeMedia === photo ? "border-secondary scale-95 shadow-md" : "border-transparent opacity-60 hover:opacity-100"
                    )}
                  >
                    <img src={photo} className="w-full h-full object-cover" alt="" />
                  </button>
                ))}
              </div>
            )}
          </div>

          {/* Informações de Destaque */}
          <div className="lg:col-span-5 flex flex-col justify-center space-y-6">
            <div className="space-y-3">
              <span className="px-4 py-1.5 bg-secondary/10 text-secondary rounded-full text-xs font-black uppercase tracking-widest inline-block">
                Oportunidade Exclusiva
              </span>
              <h1 className="text-3xl sm:text-4xl lg:text-5xl font-black text-gray-900 leading-tight">
                {page.titulo}
              </h1>
              <p className="text-base sm:text-lg text-gray-500 leading-relaxed">
                {page.descricao}
              </p>
            </div>

            {/* Renderização de Preços Inteligente (Único vs Múltiplo) */}
            {isMultiPrice ? (
              <div className="p-6 bg-slate-50 rounded-3xl border border-slate-100 space-y-4">
                <p className="text-[10px] text-gray-400 font-bold uppercase tracking-wider">Valores por Tipologia</p>
                <div className="divide-y divide-slate-200/60 space-y-3">
                  {multiPrices.map((item, idx) => (
                    <div key={idx} className={cn("flex items-center justify-between pt-3", idx === 0 && "pt-0")}>
                      <div className="flex items-center gap-2">
                        <BedDouble className="text-indigo-500 shrink-0" size={16} />
                        <span className="text-sm font-bold text-gray-800">{item.quartos}</span>
                      </div>
                      <span className="text-base font-black text-secondary">{item.preco}</span>
                    </div>
                  ))}
                </div>
              </div>
            ) : (
              page.custom_preco && (
                <div className="p-6 bg-slate-50 rounded-3xl border border-slate-100 flex items-center justify-between">
                  <div>
                    <p className="text-[10px] text-gray-400 font-bold uppercase tracking-wider">Valor</p>
                    <p className="text-3xl font-black text-gray-900 mt-1">
                      {page.custom_preco}
                    </p>
                  </div>
                  <div className="text-right text-xs text-gray-500 font-medium space-y-1">
                    {page.properties?.condominio > 0 && <p>Condominio: {formatCurrency(page.properties.condominio)}</p>}
                    {page.properties?.iptu > 0 && <p>IPTU Anual: {formatCurrency(page.properties.iptu)}</p>}
                  </div>
                </div>
              )
            )}

            {page.site_slug && (
              <div className="sm:hidden pt-2">
                <a 
                  href={`/site/${page.site_slug}`} 
                  target="_blank" 
                  rel="noopener noreferrer"
                  className="flex items-center justify-center gap-2 w-full py-4 border-2 border-indigo-100 text-indigo-600 bg-white hover:bg-indigo-50 font-bold text-sm rounded-2xl transition-all shadow-sm"
                >
                  <Grid size={16} /> Ver Outros Imóveis
                </a>
              </div>
            )}
          </div>

        </div>
      </section>

      {/* Corpo Principal da Página */}
      <main className="max-w-6xl mx-auto px-4 sm:px-6 py-12 grid grid-cols-1 lg:grid-cols-3 gap-12">
        
        {/* Conteúdo Detalhado */}
        <div className="lg:col-span-2 space-y-12">
          <section className="space-y-6">
            <h2 className="text-2xl font-black flex items-center gap-3">
              <Info className="text-secondary" /> Sobre o Empreendimento
            </h2>
            <div className="prose prose-lg text-gray-600 whitespace-pre-line leading-relaxed">
              {page.informacoes_tecnicas}
            </div>
          </section>

          <section className="p-8 bg-gray-50 rounded-[40px] space-y-6">
            <h2 className="text-2xl font-black flex items-center gap-3">
              <CreditCard className="text-emerald-500" /> Condições de Pagamento
            </h2>
            <div className="text-gray-600 whitespace-pre-line font-medium leading-relaxed">
              {page.fluxo_pagamento}
            </div>
          </section>

          {/* Localização no Google Maps */}
          {mapsInfo.url && (
            <section className="space-y-6">
              <h2 className="text-2xl font-black flex items-center gap-3">
                <MapPin className="text-rose-500" /> Localização do Empreendimento
              </h2>
              
              <div className="relative rounded-[32px] overflow-hidden border border-gray-100 shadow-md group bg-slate-50">
                {mapsInfo.isEmbed ? (
                  <div className="relative aspect-video w-full h-[400px]">
                    <iframe 
                      src={mapsInfo.url} 
                      className="w-full h-full border-none"
                      allowFullScreen={true}
                      loading="lazy"
                    />
                    <a 
                      href="https://www.google.com/maps" 
                      onClick={(e) => {
                        e.preventDefault();
                        window.open(`https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(page.titulo)}`, '_blank');
                      }}
                      className="absolute inset-0 bg-black/0 hover:bg-black/5 flex items-center justify-center transition-all cursor-pointer group-hover:backdrop-blur-[1px]"
                    >
                      <div className="bg-white/95 backdrop-blur shadow-xl px-5 py-3 rounded-2xl flex items-center gap-2 opacity-0 group-hover:opacity-100 transform translate-y-2 group-hover:translate-y-0 transition-all font-black text-sm text-gray-900 border border-gray-100">
                        <ExternalLink size={16} className="text-secondary" /> Ver no Google Maps
                      </div>
                    </a>
                  </div>
                ) : (
                  <a 
                    href={mapsInfo.url} 
                    target="_blank" 
                    rel="noopener noreferrer"
                    className="block p-10 text-center space-y-4 hover:bg-slate-100/50 transition-all"
                  >
                    <div className="w-16 h-16 bg-rose-50 rounded-2xl flex items-center justify-center mx-auto text-rose-500 shadow-sm">
                      <MapPin size={32} />
                    </div>
                    <div className="space-y-1">
                      <h4 className="font-black text-lg text-gray-900">Ver Localização Completa</h4>
                      <p className="text-sm text-gray-500">Clique para abrir este endereço no Google Maps.</p>
                    </div>
                    <span className="inline-flex items-center gap-2 px-5 py-2.5 bg-secondary text-white text-xs font-bold rounded-xl shadow-lg shadow-secondary/20">
                      <ExternalLink size={14} /> Abrir Mapa do Google
                    </span>
                  </a>
                )}
              </div>
            </section>
          )}
        </div>

        {/* Formulário de Captura */}
        <aside className="relative">
          <div className="sticky top-24 bg-white p-8 rounded-[40px] border border-gray-100 shadow-2xl space-y-8">
            <div className="text-center">
              <div className="w-16 h-16 bg-secondary/10 rounded-2xl flex items-center justify-center mx-auto mb-4 text-secondary">
                <Zap size={32} fill="currentColor" />
              </div>
              <h3 className="text-xl font-black">Tenho Interesse</h3>
              <p className="text-sm text-gray-500 mt-1">Receba a tabela completa e agende uma visita.</p>
            </div>

            {!submitted ? (
              <form onSubmit={handleSubmit} className="space-y-4">
                <input 
                  required
                  type="text" 
                  placeholder="Seu Nome"
                  value={leadData.nome}
                  onChange={e => setLeadData({...leadData, nome: e.target.value})}
                  className="w-full px-6 py-4 bg-gray-50 border-none rounded-2xl font-bold focus:ring-2 focus:ring-secondary/20 outline-none" 
                />
                <input 
                  required
                  type="email" 
                  placeholder="Seu E-mail"
                  value={leadData.email}
                  onChange={e => setLeadData({...leadData, email: e.target.value})}
                  className="w-full px-6 py-4 bg-gray-50 border-none rounded-2xl font-bold focus:ring-2 focus:ring-secondary/20 outline-none" 
                />
                <input 
                  required
                  type="tel" 
                  placeholder="Seu WhatsApp"
                  value={leadData.telefone}
                  onChange={e => setLeadData({...leadData, telefone: e.target.value})}
                  className="w-full px-6 py-4 bg-gray-50 border-none rounded-2xl font-bold focus:ring-2 focus:ring-secondary/20 outline-none" 
                />
                <button 
                  type="submit"
                  disabled={submitting}
                  className="w-full py-5 bg-secondary text-white rounded-2xl font-black text-lg shadow-xl shadow-secondary/30 hover:scale-[1.02] transition-all flex items-center justify-center gap-2"
                >
                  {submitting ? <Loader2 className="animate-spin" /> : 'Quero Saber Mais'}
                  <ChevronRight size={20} />
                </button>
              </form>
            ) : (
              <div className="text-center py-8 space-y-4 animate-in zoom-in-95">
                <div className="w-16 h-16 bg-emerald-100 text-emerald-600 rounded-full flex items-center justify-center mx-auto">
                  <CheckCircle2 size={32} />
                </div>
                <h4 className="font-black text-lg">Solicitação Enviada!</h4>
                <p className="text-sm text-gray-500">Em breve entraremos em contato com você.</p>
              </div>
            )}

            {targetPhone && (
              <div className="pt-6 border-t border-gray-50">
                <a 
                  href={whatsappLink}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="flex items-center justify-center gap-2 w-full py-4 bg-emerald-500 text-white rounded-2xl font-bold text-sm shadow-lg shadow-emerald-500/20 hover:bg-emerald-600 transition-all"
                >
                  <MessageSquare size={18} /> Falar no WhatsApp Agora
                </a>
              </div>
            )}
          </div>
        </aside>
      </main>

      {/* Lightbox / Zoom Modal */}
      {isLightboxOpen && (
        <div className="fixed inset-0 z-50 bg-black/95 backdrop-blur-md flex flex-col items-center justify-center p-4 animate-in fade-in duration-300">
          <button 
            onClick={() => setIsLightboxOpen(false)}
            className="absolute top-6 right-6 p-3 bg-white/10 hover:bg-white/20 text-white rounded-full transition-all z-50"
          >
            <X size={24} />
          </button>

          <div className="relative max-w-5xl max-h-[75vh] w-full flex items-center justify-center">
            <img src={activePhoto} className="max-w-full max-h-[75vh] object-contain rounded-2xl shadow-2xl" alt="" />

            {allPhotos.length > 1 && (
              <>
                <button 
                  onClick={handlePrevPhoto}
                  className="absolute left-4 w-12 h-12 rounded-full bg-white/10 hover:bg-white/20 text-white flex items-center justify-center transition-all shadow-lg"
                >
                  <ChevronLeft size={28} />
                </button>
                <button 
                  onClick={handleNextPhoto}
                  className="absolute right-4 w-12 h-12 rounded-full bg-white/10 hover:bg-white/20 text-white flex items-center justify-center transition-all shadow-lg"
                >
                  <ChevronRight size={28} />
                </button>
              </>
            )}
          </div>

          {allPhotos.length > 1 && (
            <div className="flex gap-3 overflow-x-auto py-4 max-w-3xl scrollbar-none mt-6">
              {allPhotos.map((photo: string, index: number) => (
                <button 
                  key={index}
                  onClick={() => setActivePhoto(photo)}
                  className={cn(
                    "w-16 h-12 rounded-xl overflow-hidden border-2 shrink-0 transition-all",
                    activePhoto === photo ? "border-secondary scale-95 shadow-md" : "border-transparent opacity-50 hover:opacity-100"
                  )}
                >
                  <img src={photo} className="w-full h-full object-cover" alt="" />
                </button>
              ))}
            </div>
          )}
        </div>
      )}

      {/* Botão Flutuante de WhatsApp */}
      {targetPhone && (
        <a 
          href={whatsappLink}
          target="_blank"
          rel="noopener noreferrer"
          className="fixed bottom-6 right-6 z-50 p-4 bg-emerald-500 text-white rounded-full shadow-2xl hover:bg-emerald-600 hover:scale-110 transition-all flex items-center justify-center"
          title="Falar no WhatsApp"
        >
          <MessageSquare size={28} />
        </a>
      )}

      <footer className="bg-gray-900 py-12 text-center text-white/40 text-xs font-bold uppercase tracking-widest">
        MatchEstate CRM • Landing Page Exclusiva
      </footer>
    </div>
  );
}