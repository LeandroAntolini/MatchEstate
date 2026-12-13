"use client";

import React, { useState } from 'react';
import { useParams, useSearchParams, useNavigate } from 'react-router-dom';
import { useQuery } from '@tanstack/react-query';
import { supabase } from '../integrations/supabase/client';
import { mockProperties, mockBrokers } from '../mock/data';
import { 
  MapPin, 
  BedDouble, 
  Car, 
  Maximize2, 
  DollarSign, 
  Phone, 
  Mail, 
  Building2, 
  Layers,
  Sun,
  CheckCircle2,
  Loader2,
  Share2,
  MessageSquare,
  X,
  ChevronLeft,
  ChevronRight,
  ClipboardList,
  ArrowLeft
} from 'lucide-react';
import { cn, formatCount, formatCurrency } from '../lib/utils';
import toast from 'react-hot-toast';

const OPCOES_QUARTOS = ['Studio', '1 Quarto', '2 Quartos', '3 Quartos', '4+ Quartos'];

const isUuid = (val: string) => {
  return /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(val);
};

export default function PublicImovelDetalhes() {
  const { id } = useParams();
  const navigate = useNavigate();
  const [searchParams] = useSearchParams();
  const sharingBrokerId = searchParams.get('via');
  const fromSiteSlug = searchParams.get('site');
  
  const [activePhoto, setActivePhoto] = useState<string>('');
  const [isLightboxOpen, setIsLightboxOpen] = useState(false);

  const propertyId = (id || '').trim();

  // Busca os dados do imóvel
  const { data: property, isLoading, error } = useQuery({
    queryKey: ['public_property_details', propertyId],
    queryFn: async () => {
      const mockProp = mockProperties.find(p => p.id === propertyId);
      if (mockProp) {
        return {
          ...mockProp,
          area_util: mockProp.areaUtil,
          foto_principal: mockProp.fotoPrincipal,
          lazer_localizacao: mockProp.lazerLocalizacao
        };
      }

      if (!isUuid(propertyId)) return null;

      try {
        const { data, error: dbError } = await supabase
          .from('properties')
          .select('*')
          .eq('id', propertyId)
          .maybeSingle();

        if (dbError) throw dbError;
        return data;
      } catch (err) {
        console.warn("[PublicImovelDetalhes] Erro ao buscar no banco:", err);
        return null;
      }
    }
  });

  // Busca o perfil do corretor que compartilhou
  const { data: sharingBrokerProfile } = useQuery({
    queryKey: ['public_sharing_broker_profile', sharingBrokerId],
    queryFn: async () => {
      if (!sharingBrokerId) return null;
      const cleanBrokerId = sharingBrokerId.trim();
      const mockBroker = mockBrokers.find(b => b.id === cleanBrokerId);
      if (mockBroker) return { full_name: mockBroker.nome, telefone: mockBroker.telefone, avatar_url: mockBroker.foto };
      if (!isUuid(cleanBrokerId)) return null;
      try {
        const { data } = await supabase.from('profiles').select('full_name, telefone, avatar_url').eq('id', cleanBrokerId).maybeSingle();
        return data;
      } catch { return null; }
    },
    enabled: !!sharingBrokerId
  });

  React.useEffect(() => {
    if (property) {
      setActivePhoto(property.foto_principal || 'https://picsum.photos/800/600');
    }
  }, [property]);

  const handleShare = () => {
    navigator.clipboard.writeText(window.location.href);
    toast.success('Link copiado com sucesso!');
  };

  if (isLoading) return <div className="min-h-screen flex items-center justify-center bg-white"><Loader2 className="animate-spin text-secondary" size={40} /></div>;
  if (error || !property) return <div className="min-h-screen flex flex-col items-center justify-center bg-gray-50 p-6 text-center"><Building2 size={64} className="text-gray-300 mb-4" /><h2 className="text-2xl font-black text-gray-900">Imóvel Indisponível</h2></div>;

  const allPhotos = [property.foto_principal, ...(property.fotos || [])].filter(Boolean);
  const activePhotoIndex = allPhotos.indexOf(activePhoto);

  const handlePrevPhoto = (e: React.MouseEvent) => {
    e.stopPropagation();
    if (allPhotos.length <= 1) return;
    setActivePhoto(activePhotoIndex > 0 ? allPhotos[activePhotoIndex - 1] : allPhotos[allPhotos.length - 1]);
  };

  const handleNextPhoto = (e: React.MouseEvent) => {
    e.stopPropagation();
    if (allPhotos.length <= 1) return;
    setActivePhoto(activePhotoIndex < allPhotos.length - 1 ? allPhotos[activePhotoIndex + 1] : allPhotos[0]);
  };

  const contactName = sharingBrokerProfile?.full_name || 'Atendimento MatchEstate';
  const contactPhone = sharingBrokerProfile?.telefone || '2733000000';
  const contactAvatar = sharingBrokerProfile?.avatar_url || null;
  const whatsappLink = `https://wa.me/55${contactPhone.replace(/\D/g, '')}?text=Olá! Gostaria de mais detalhes sobre o imóvel "${property.titulo}" que vi no portal.`;

  const tipologias = property.coordenadas?.tipologias_detalhes || {};
  const hasTipologias = Object.keys(tipologias).length > 0;

  // Dinâmico: Dorms, Vagas, Area
  let dormsDisplay = `${formatCount(Number(property.quartos) || 0, 'quarto')} (${formatCount(Number(property.suites) || 0, 'suíte')})`;
  let vagasDisplay = formatCount(Number(property.vagas) || 0, 'vaga');
  let areaDisplay = `${property.area_util} m²`;

  if (hasTipologias) {
    const roomNumbers = Object.keys(tipologias).map(k => k.toLowerCase().includes('studio') ? 1 : (parseInt(k.match(/\d+/)?.[0] || '0'))).filter(n => n > 0);
    if (roomNumbers.length > 0) dormsDisplay = Math.min(...roomNumbers) === Math.max(...roomNumbers) ? formatCount(Math.min(...roomNumbers), 'quarto') : `${Math.min(...roomNumbers)} a ${Math.max(...roomNumbers)} quartos`;
    const vagasValues = Object.values(tipologias).map((t: any) => parseInt(t.vagas) || 0);
    if (vagasValues.length > 0) vagasDisplay = Math.min(...vagasValues) === Math.max(...vagasValues) ? formatCount(Math.min(...vagasValues), 'vaga') : `${Math.min(...vagasValues)} a ${Math.max(...vagasValues)} vagas`;
    const areaValues = Object.values(tipologias).map((t: any) => parseFloat(t.area_util) || 0).filter(a => a > 0);
    if (areaValues.length > 0) areaDisplay = Math.min(...areaValues) === Math.max(...areaValues) ? `${Math.min(...areaValues)} m²` : `${Math.min(...areaValues)} a ${Math.max(...areaValues)} m²`;
  }

  return (
    <div className="min-h-screen bg-slate-50 font-sans text-gray-900 pb-20">
      <header className="bg-white border-b border-gray-100 py-4 px-6 sticky top-0 z-40 shadow-sm">
        <div className="max-w-6xl mx-auto flex items-center justify-between">
          <div className="flex items-center gap-4">
            {fromSiteSlug && (
              <button 
                onClick={() => navigate(`/site/${fromSiteSlug}`)}
                className="p-2 hover:bg-gray-100 rounded-full text-gray-600 transition-all flex items-center gap-2"
                title="Voltar para o site"
              >
                <ArrowLeft size={20} />
                <span className="hidden sm:inline text-xs font-bold uppercase tracking-widest">Voltar ao Site</span>
              </button>
            )}
            <div className="flex items-center gap-2">
              <div className="w-8 h-8 bg-secondary rounded-lg flex items-center justify-center">
                <span className="text-white font-black text-lg">M</span>
              </div>
              <span className="font-extrabold text-lg text-gray-900">MatchEstate</span>
            </div>
          </div>
          <button onClick={handleShare} className="flex items-center gap-2 px-4 py-2 bg-gray-50 text-gray-700 rounded-xl font-bold hover:bg-gray-100 transition-colors text-xs"><Share2 size={14} /> Compartilhar</button>
        </div>
      </header>

      <main className="max-w-6xl mx-auto px-4 sm:px-6 py-8 space-y-8">
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-8">
          <div className="lg:col-span-7 space-y-4">
            <div className="aspect-[16/10] rounded-[32px] overflow-hidden border border-gray-100 bg-gray-200 relative shadow-md group">
              <img src={activePhoto} onClick={() => setIsLightboxOpen(true)} className="w-full h-full object-cover transition-transform duration-500 group-hover:scale-[1.02] cursor-zoom-in" alt="" />
              <div className="absolute top-4 left-4 flex gap-2">
                <span className="px-3.5 py-1.5 bg-emerald-500 text-white text-xs font-black rounded-lg uppercase tracking-wider shadow-lg">{property.status}</span>
                {property.finalidade && <span className="px-3.5 py-1.5 bg-white text-gray-900 font-bold rounded-lg text-xs uppercase tracking-wider shadow-lg">{property.finalidade}</span>}
              </div>
              {allPhotos.length > 1 && (
                <>
                  <button onClick={handlePrevPhoto} className="absolute left-4 top-1/2 -translate-y-1/2 w-10 h-10 rounded-full bg-white/85 backdrop-blur-sm text-gray-800 flex items-center justify-center hover:bg-white transition-all shadow-md z-20"><ChevronLeft size={20} /></button>
                  <button onClick={handleNextPhoto} className="absolute right-4 top-1/2 -translate-y-1/2 w-10 h-10 rounded-full bg-white/85 backdrop-blur-sm text-gray-800 flex items-center justify-center hover:bg-white transition-all shadow-md z-20"><ChevronRight size={20} /></button>
                </>
              )}
              <div onClick={() => setIsLightboxOpen(true)} className="absolute inset-0 bg-black/10 opacity-0 group-hover:opacity-100 transition-opacity flex items-end justify-end p-6 pointer-events-none"><span className="bg-white/90 backdrop-blur px-4 py-2 rounded-xl text-xs font-bold text-gray-900 shadow">Ampliar</span></div>
            </div>
            {allPhotos.length > 1 && (
              <div className="flex gap-3 overflow-x-auto py-2 scrollbar-none">
                {allPhotos.map((photo, idx) => (
                  <button key={idx} onClick={() => setActivePhoto(photo)} className={cn("w-24 h-20 rounded-2xl overflow-hidden border-2 shrink-0 transition-all", activePhoto === photo ? "border-secondary scale-95 shadow-md" : "border-transparent opacity-70 hover:opacity-100")}><img src={photo} className="w-full h-full object-cover" alt="" /></button>
                ))}
              </div>
            )}
          </div>

          <div className="lg:col-span-5 space-y-6">
            <div className="bg-white rounded-[32px] border border-gray-100 p-8 shadow-md space-y-6">
              <div>
                <span className="text-[10px] text-gray-400 font-black uppercase tracking-widest">{property.tipo}</span>
                <h1 className="text-3xl font-black text-gray-900 mt-1 leading-tight">{property.titulo}</h1>
                <div className="mt-2">
                  {property.coordenadas?.google_maps_url ? (
                    <a href={property.coordenadas.google_maps_url} target="_blank" rel="noopener noreferrer" className="text-sm text-secondary hover:underline flex items-center gap-1.5 font-bold"><MapPin size={16} className="text-rose-500 shrink-0 animate-bounce" /> {property.endereco || property.bairro}, {property.cidade}/{property.estado}</a>
                  ) : (
                    <p className="text-sm text-gray-500 flex items-center gap-1.5"><MapPin size={16} className="text-rose-500 shrink-0" /> {property.endereco || property.bairro}, {property.cidade}/{property.estado}</p>
                  )}
                </div>
              </div>
              <div className="p-6 bg-slate-50 rounded-2xl flex items-center justify-between border border-slate-100">
                <div>
                  <p className="text-[10px] text-gray-400 font-bold uppercase tracking-wider">{hasTipologias ? 'Preço Inicial Base' : 'Valor do Imóvel'}</p>
                  <p className="text-3xl font-black text-gray-900 mt-1 flex items-baseline gap-1">{formatCurrency(property.preco)} {hasTipologias && <span className="text-xs text-gray-400 font-normal">a partir</span>}</p>
                </div>
                <div className="text-right text-xs text-gray-500 font-medium space-y-1">
                  {property.condominio > 0 && <p>Condomínio: {formatCurrency(property.condominio)}</p>}
                  {property.iptu > 0 && <p>IPTU Anual: {formatCurrency(property.iptu)}</p>}
                </div>
              </div>
              <div className="grid grid-cols-3 gap-3 text-center">
                <div className="bg-slate-50/50 p-4 rounded-2xl border border-slate-100"><BedDouble className="mx-auto text-indigo-500 mb-1" size={20} /><p className="text-sm font-black text-gray-900">{dormsDisplay}</p><p className="text-[9px] text-gray-400 uppercase font-black tracking-wider mt-0.5">Dormitórios</p></div>
                <div className="bg-slate-50/50 p-4 rounded-2xl border border-slate-100"><Car className="mx-auto text-emerald-500 mb-1" size={20} /><p className="text-sm font-black text-gray-900">{vagasDisplay}</p><p className="text-[9px] text-gray-400 uppercase font-black tracking-wider mt-0.5">Vagas Garagem</p></div>
                <div className="bg-slate-50/50 p-4 rounded-2xl border border-slate-100"><Maximize2 className="mx-auto text-orange-500 mb-1" size={20} /><p className="text-sm font-black text-gray-900">{areaDisplay}</p><p className="text-[9px] text-gray-400 uppercase font-black tracking-wider mt-0.5">Área Útil</p></div>
              </div>
            </div>
            <div className="bg-white rounded-[32px] border border-gray-100 p-6 shadow-md space-y-6">
              <div className="flex items-center gap-4">
                {contactAvatar ? <img src={contactAvatar} className="w-14 h-14 rounded-full object-cover border-2 border-white shadow-sm" alt="" /> : <div className="w-14 h-14 bg-secondary rounded-full flex items-center justify-center border-2 border-white shadow-sm text-white font-bold text-xl">{contactName.charAt(0)}</div>}
                <div className="flex-1 min-w-0"><p className="text-base font-black text-gray-900 truncate">{contactName}</p><p className="text-xs text-gray-500">Atendimento e Visitas</p></div>
              </div>
              <a href={whatsappLink} target="_blank" rel="noopener noreferrer" className="flex items-center justify-center gap-3 w-full py-4.5 bg-emerald-500 text-white rounded-2xl font-black text-base shadow-lg shadow-emerald-500/20 hover:bg-emerald-600 transition-all hover:scale-[1.02]"><MessageSquare size={20} /> WhatsApp Agora</a>
            </div>
          </div>
        </div>

        {hasTipologias && (
          <div className="bg-white rounded-[32px] border border-gray-100 p-8 shadow-md space-y-6">
            <h3 className="text-lg font-black text-gray-900 flex items-center gap-2"><ClipboardList className="text-indigo-600" size={20} /> Tabela de Preços e Tipologias</h3>
            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse">
                <thead><tr className="border-b border-gray-100"><th className="pb-3 text-xs font-black text-gray-400 uppercase tracking-wider">Tipologia</th><th className="pb-3 text-xs font-black text-gray-400 uppercase tracking-wider">Área Útil</th><th className="pb-3 text-xs font-black text-gray-400 uppercase tracking-wider">Garagem</th><th className="pb-3 text-xs font-black text-gray-400 uppercase tracking-wider text-right">A partir de</th></tr></thead>
                <tbody className="divide-y divide-gray-50">
                  {Object.keys(tipologias).map(k => (
                    <tr key={k} className="hover:bg-gray-50/50 transition-colors"><td className="py-4 font-bold text-sm text-gray-900">{k}</td><td className="py-4 text-sm text-gray-600 font-medium">{tipologias[k].area_util ? `${tipologias[k].area_util} m²` : 'Sob consulta'}</td><td className="py-4 text-sm text-gray-600 font-medium flex items-center gap-1"><Car size={14} className="text-emerald-500" /> {tipologias[k].vagas || 'Sob consulta'}</td><td className="py-4 text-sm font-black text-indigo-600 text-right">{tipologias[k].preco ? formatCurrency(tipologias[k].preco) : 'Sob consulta'}</td></tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        )}
      </main>

      {isLightboxOpen && (
        <div onClick={() => setIsLightboxOpen(false)} className="fixed inset-0 z-50 bg-black/95 backdrop-blur-md flex flex-col items-center justify-center p-4 animate-in fade-in duration-300 cursor-zoom-out">
          <button type="button" onClick={() => setIsLightboxOpen(false)} className="absolute top-6 right-6 p-3 bg-white/10 hover:bg-white/20 text-white rounded-full transition-all z-50"><X size={24} /></button>
          <div onClick={e => e.stopPropagation()} className="relative max-w-5xl max-h-[75vh] w-full flex items-center justify-center cursor-default">
            <img src={activePhoto} className="max-w-full max-h-[75vh] object-contain rounded-2xl shadow-2xl" alt="" />
            {allPhotos.length > 1 && (
              <>
                <button onClick={handlePrevPhoto} className="absolute left-4 w-12 h-12 rounded-full bg-white/10 hover:bg-white/20 text-white flex items-center justify-center transition-all shadow-lg"><ChevronLeft size={28} /></button>
                <button onClick={handleNextPhoto} className="absolute right-4 w-12 h-12 rounded-full bg-white/10 hover:bg-white/20 text-white flex items-center justify-center transition-all shadow-lg"><ChevronRight size={28} /></button>
              </>
            )}
          </div>
        </div>
      )}
      <footer className="text-center py-8 text-xs font-bold text-gray-400 uppercase tracking-widest">MatchEstate CRM • Portfólio de Imóveis</footer>
    </div>
  );
}
