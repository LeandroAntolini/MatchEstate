import { propertyPresentation } from '../lib/simple-client';
import { RecordSharing } from '../components/RecordSharing';
import { PrivateImage } from '../components/PrivateImage';
import { PropertyVisits } from '../components/PropertyVisits';
"use client";

import React, { useState } from 'react';
import { useParams, useNavigate, Link } from 'react-router-dom';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { supabase } from '../integrations/supabase/client';
import { 
  ChevronLeft, 
  MapPin, 
  BedDouble, 
  Car, 
  Maximize2, 
  DollarSign, 
  Phone, 
  User, 
  Building, 
  Layers,
  Sun,
  Lock,
  Edit2,
  CheckCircle2,
  Loader2,
  Share2,
  X,
  ChevronRight,
  ClipboardList,
  Building2,
  ExternalLink,
  Copy
} from 'lucide-react';
import { cn, formatCount, formatCurrency, formatDate } from '../lib/utils';
import { useAuth } from '../components/AuthProvider';
import { useAppStore } from '../store';
import { availabilityConfirmation, availabilityConfirmationDate } from '../lib/property-availability';
import toast from 'react-hot-toast';

const OPCOES_QUARTOS = ['Studio', '1 Quarto', '2 Quartos', '3 Quartos', '4+ Quartos'];

export default function ImovelDetalhes() {
  const { id } = useParams();
  const navigate = useNavigate();
  const { user } = useAuth();
  const queryClient = useQueryClient();
  const broker = useAppStore(state => state.user);
  const [activePhoto, setActivePhoto] = useState<string>('');
  const [isLightboxOpen, setIsLightboxOpen] = useState(false);
  const [createdShare, setCreatedShare] = useState<{ id: string; url: string; expiresAt: string } | null>(null);

  // Busca os dados do imóvel
  const { data: property, isLoading, error } = useQuery({
    queryKey: ['property_details', id],
    queryFn: async () => {
      const { data, error } = await supabase
        .from('properties')
        .select('*')
        .eq('id', id)
        .maybeSingle();

      if (error) throw error;
      return data;
    }
  });

  const confirmAvailability = useMutation({
    mutationFn: async () => {
      if (!id) throw new Error('Imóvel indisponível');
      const { error } = await supabase.rpc('confirm_property_availability', { p_property_id: id });
      if (error) throw error;
    },
    onSuccess: async () => {
      await Promise.all([
        queryClient.invalidateQueries({ queryKey: ['property_details', id] }),
        queryClient.invalidateQueries({ queryKey: ['properties_list'] }),
      ]);
      toast.success('Situação do imóvel conferida.');
    },
    onError: (error: Error) => toast.error(error.message || 'Não foi possível confirmar a situação.'),
  });

  // Busca o corretor responsável
  const { data: brokerProfile } = useQuery({
    queryKey: ['broker_profile_imovel', property?.corretor_id],
    queryFn: async () => {
      if (!property?.corretor_id) return null;
      const { data, error } = await supabase
        .from('profiles')
        .select('full_name, telefone, avatar_url')
        .eq('id', property.corretor_id)
        .maybeSingle();
      if (error) return null;
      return data;
    },
    enabled: !!property?.corretor_id
  });

  const { data: constructionCompany } = useQuery({
    queryKey: ['property_construction_company', property?.construtora_id],
    queryFn: async () => {
      if (!property?.construtora_id) return null;
      const { data, error } = await supabase.from('construction_companies')
        .select('id,nome,materiais').eq('id', property.construtora_id).maybeSingle();
      if (error) throw error;
      return data;
    },
    enabled: !!property?.construtora_id,
  });

  const { data: propertyShares = [] } = useQuery({
    queryKey: ['property_public_shares', id, user?.id],
    queryFn: async () => {
      if (!id || !user?.id) return [];
      const { data, error } = await supabase.from('property_public_shares')
        .select('id,created_at,expires_at,revoked_at')
        .eq('property_id', id)
        .eq('created_by', user.id)
        .order('created_at', { ascending: false });
      if (error) throw error;
      return data || [];
    },
    enabled: !!id && !!user?.id,
  });

  const createPublicShare = useMutation({
    mutationFn: async () => {
      if (!property?.id) throw new Error('Imóvel indisponível.');
      const { data, error } = await supabase.functions.invoke('create-property-share', { body: { propertyId: property.id } });
      if (error) throw new Error(error.message || 'Não foi possível criar o link.');
      if (!data?.token || !data?.share?.id || !data?.share?.expires_at) throw new Error('Resposta inválida ao criar o link.');
      return data;
    },
    onSuccess: async (data) => {
      setCreatedShare({
        id: data.share.id,
        url: `${window.location.origin}/imovel-compartilhado/${data.token}`,
        expiresAt: data.share.expires_at,
      });
      await queryClient.invalidateQueries({ queryKey: ['property_public_shares', id, user?.id] });
      toast.success('Link criado. Ele expira em 30 dias.');
    },
    onError: (error: Error) => toast.error(error.message || 'Não foi possível criar o link.'),
  });

  const revokePublicShare = useMutation({
    mutationFn: async (shareId: string) => {
      const { data, error } = await supabase.from('property_public_shares')
        .update({ revoked_at: new Date().toISOString() })
        .eq('id', shareId)
        .eq('created_by', user?.id)
        .select('id')
        .maybeSingle();
      if (error) throw error;
      if (!data) throw new Error('Este link não está disponível para revogação.');
      return shareId;
    },
    onSuccess: async (shareId) => {
      if (createdShare?.id === shareId) setCreatedShare(null);
      await queryClient.invalidateQueries({ queryKey: ['property_public_shares', id, user?.id] });
      toast.success('Link revogado. Novas visitas serão bloqueadas.');
    },
    onError: (error: Error) => toast.error(error.message || 'Não foi possível revogar o link.'),
  });

  // Define a foto principal ativa após o carregamento
  React.useEffect(() => {
    if (property) {
      setActivePhoto(property.foto_principal || 'https://picsum.photos/800/600');
    }
  }, [property]);

  const handleShare = async () => {
    try { await navigator.clipboard.writeText(propertyPresentation(property)); toast.success('Apresentação copiada. Cole na conversa com o cliente.'); }
    catch { toast.error('Não foi possível copiar. Confira a permissão de área de transferência do navegador.'); }
  };

  const handleCopyPublicLink = async () => {
    if (!createdShare) return;
    try {
      await navigator.clipboard.writeText(createdShare.url);
      toast.success('Link copiado.');
    } catch {
      toast.error('Não foi possível copiar o link.');
    }
  };

  if (isLoading) return <div className="flex justify-center py-20"><Loader2 className="animate-spin text-secondary" size={32} /></div>;

  if (error || !property) {
    return (
      <div className="max-w-4xl mx-auto p-12 text-center bg-white rounded-3xl border border-gray-100 shadow-sm space-y-4">
        <Building size={48} className="mx-auto text-gray-200" />
        <h2 className="text-xl font-bold text-gray-900">Imóvel não encontrado</h2>
        <p className="text-gray-500">O imóvel solicitado pode ter sido excluído ou você não tem permissão para vê-lo.</p>
        <button onClick={() => navigate('/imoveis')} className="px-6 py-2 bg-secondary text-white rounded-xl font-bold">Voltar para Lista</button>
      </div>
    );
  }

  const isOwner = property.corretor_id === user?.id;
  const canManageAgencyProperty = ['Dono', 'Colaborador'].includes(broker?.role ?? '');
  const canCreatePublicShare = property.status === 'Disponível' && (
    (isOwner && (property.visibilidade === 'Privado' || canManageAgencyProperty))
    || (property.visibilidade === 'Agencia' && canManageAgencyProperty)
  );
  const confirmation = availabilityConfirmation(property.availability_confirmed_at);
  const confirmationDate = availabilityConfirmationDate(property.availability_confirmed_at);
  const canConfirmAvailability = property.status !== 'Inativo' && (
    isOwner || (property.visibilidade === 'Agencia' && ['Dono', 'Colaborador'].includes(broker?.role ?? ''))
  );
  const canView = !!property; // The database RLS already authorized this record.

  if (!canView) {
    return (
      <div className="max-w-4xl mx-auto p-12 text-center bg-white rounded-3xl border border-gray-100 shadow-sm space-y-4">
        <Lock size={48} className="mx-auto text-gray-200" />
        <h2 className="text-xl font-bold text-gray-900">Acesso Restrito</h2>
        <p className="text-gray-500">Este imóvel é privado e apenas o corretor responsável pode visualizá-lo.</p>
        <button onClick={() => navigate('/imoveis')} className="px-6 py-2 bg-secondary text-white rounded-xl font-bold">Voltar</button>
      </div>
    );
  }

  const allPhotos = [property.foto_principal, ...(property.fotos || [])].filter(Boolean);
  const activePhotoIndex = allPhotos.indexOf(activePhoto);

  const handlePrevPhoto = (e: React.MouseEvent) => {
    e.stopPropagation();
    if (allPhotos.length <= 1) return;
    if (activePhotoIndex > 0) {
      setActivePhoto(allPhotos[activePhotoIndex - 1]);
    } else {
      setActivePhoto(allPhotos[allPhotos.length - 1]);
    }
  };

  const handleNextPhoto = (e: React.MouseEvent) => {
    e.stopPropagation();
    if (allPhotos.length <= 1) return;
    if (activePhotoIndex < allPhotos.length - 1) {
      setActivePhoto(allPhotos[activePhotoIndex + 1]);
    } else {
      setActivePhoto(allPhotos[0]);
    }
  };

  const tipologias = property.coordenadas?.tipologias_detalhes || {};
  const hasTipologias = Object.keys(tipologias).length > 0;

  // Cálculos de intervalo (faixa) para tipologias dinâmicas
  let dormsDisplay = `${formatCount(Number(property.quartos) || 0, 'quarto')} (${formatCount(Number(property.suites) || 0, 'suíte')})`;
  let vagasDisplay = formatCount(Number(property.vagas) || 0, 'vaga');
  let areaDisplay = `${property.area_util} m²`;

  if (hasTipologias) {
    // 1. Dormitórios
    const roomNumbers = Object.keys(tipologias).map(key => {
      if (key.toLowerCase().includes('studio')) return 1;
      const match = key.match(/\d+/);
      return match ? parseInt(match[0]) : 0;
    }).filter(n => n > 0);

    if (roomNumbers.length > 0) {
      const minRooms = Math.min(...roomNumbers);
      const maxRooms = Math.max(...roomNumbers);
      dormsDisplay = minRooms === maxRooms 
        ? formatCount(minRooms, 'quarto')
        : `${minRooms} a ${maxRooms} quartos`;
    }

    // 2. Vagas de Garagem
    const vagasValues = Object.values(tipologias).map((t: any) => parseInt(t.vagas) || 0);
    if (vagasValues.length > 0) {
      const minVagas = Math.min(...vagasValues);
      const maxVagas = Math.max(...vagasValues);
      vagasDisplay = minVagas === maxVagas 
        ? formatCount(minVagas, 'vaga')
        : `${minVagas} a ${maxVagas} vagas`;
    }

    // 3. Área Útil
    const areaValues = Object.values(tipologias).map((t: any) => parseFloat(t.area_util) || 0).filter(a => a > 0);
    if (areaValues.length > 0) {
      const minArea = Math.min(...areaValues);
      const maxArea = Math.max(...areaValues);
      areaDisplay = minArea === maxArea 
        ? `${minArea} m²` 
        : `${minArea} a ${maxArea} m²`;
    }
  }

  return (
    <div className="max-w-5xl mx-auto space-y-6 animate-in fade-in duration-700 pb-20">
      <RecordSharing kind="property" record={property} />
      <PropertyVisits property={property} />
      {/* Top Header Navigation */}
      <div className="flex items-center justify-between">
        <button onClick={() => navigate('/imoveis')} className="flex items-center gap-2 text-gray-500 font-bold hover:text-gray-700">
          <ChevronLeft size={20} /> Voltar
        </button>
        <div className="flex items-center gap-3">
          <button 
            onClick={handleShare}
            className="flex items-center gap-2 px-4 py-2 bg-gray-50 text-gray-700 rounded-xl font-bold hover:bg-gray-100 transition-colors text-xs"
          >
            <Share2 size={14} /> Copiar apresentação
          </button>
          {isOwner && (
            <button 
              onClick={() => navigate(`/imoveis/editar/${property.id}`)}
              className="flex items-center gap-2 px-4 py-2 bg-secondary text-white rounded-xl font-bold transition-all text-xs"
            >
              <Edit2 size={14} /> Editar
            </button>
          )}
        </div>
      </div>

      {canCreatePublicShare && (
        <section className="rounded-3xl border border-gray-100 bg-white p-6 shadow-sm space-y-4">
          <div className="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
            <div>
              <h2 className="font-bold text-gray-900">Compartilhar com cliente</h2>
              <p className="mt-1 max-w-2xl text-xs text-gray-500">
                Gera uma página com resumo e fotos, sem endereço exato. O link vale por 30 dias. Revogar bloqueia novos acessos; fotos de páginas já abertas podem continuar acessíveis por até 1 hora.
              </p>
            </div>
            <button
              onClick={() => createPublicShare.mutate()}
              disabled={createPublicShare.isPending}
              className="inline-flex shrink-0 items-center justify-center gap-2 rounded-xl bg-secondary px-4 py-2.5 text-xs font-bold text-white hover:bg-secondary/90 disabled:opacity-50"
            >
              {createPublicShare.isPending ? <Loader2 size={15} className="animate-spin" /> : <Share2 size={15} />}
              Criar link público
            </button>
          </div>

          {createdShare && (
            <div className="rounded-2xl border border-emerald-100 bg-emerald-50/60 p-4 space-y-3">
              <p className="text-xs font-bold text-emerald-800">Link pronto · válido até {new Date(createdShare.expiresAt).toLocaleDateString('pt-BR')}</p>
              <div className="flex flex-col gap-2 sm:flex-row">
                <input readOnly value={createdShare.url} aria-label="Link público do imóvel" className="min-w-0 flex-1 rounded-xl border border-emerald-100 bg-white px-3 py-2 text-xs text-gray-700" />
                <button onClick={handleCopyPublicLink} className="inline-flex items-center justify-center gap-2 rounded-xl bg-white px-3 py-2 text-xs font-bold text-gray-700 hover:bg-emerald-100">
                  <Copy size={14} /> Copiar
                </button>
                <a
                  href={`https://wa.me/?text=${encodeURIComponent(`Olá! Separei este imóvel para você: ${property.titulo} — ${createdShare.url}`)}`}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex items-center justify-center gap-2 rounded-xl bg-emerald-600 px-3 py-2 text-xs font-bold text-white hover:bg-emerald-700"
                >
                  <Phone size={14} /> Abrir WhatsApp
                </a>
              </div>
              <p className="text-[11px] text-emerald-800">O WhatsApp abre com um rascunho. A mensagem só é enviada se você confirmar no próprio WhatsApp.</p>
            </div>
          )}

          {propertyShares.length > 0 && (
            <div className="space-y-2">
              <p className="text-xs font-bold text-gray-600">Links criados por você</p>
              {propertyShares.map((share: any) => {
                const expired = new Date(share.expires_at).getTime() <= Date.now();
                const active = !share.revoked_at && !expired;
                return (
                  <div key={share.id} className="flex flex-wrap items-center justify-between gap-3 rounded-xl bg-gray-50 px-4 py-3">
                    <div>
                      <p className="text-xs font-semibold text-gray-800">{active ? 'Ativo' : share.revoked_at ? 'Revogado' : 'Expirado'}</p>
                      <p className="text-[11px] text-gray-500">Validade: {new Date(share.expires_at).toLocaleDateString('pt-BR')}</p>
                    </div>
                    {active && (
                      <button
                        onClick={() => revokePublicShare.mutate(share.id)}
                        disabled={revokePublicShare.isPending}
                        className="rounded-lg px-3 py-1.5 text-xs font-bold text-rose-600 hover:bg-rose-50 disabled:opacity-50"
                      >
                        Revogar
                      </button>
                    )}
                  </div>
                );
              })}
            </div>
          )}
        </section>
      )}

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-8">
        {/* Fotos (Esquerda) */}
        <div className="lg:col-span-7 space-y-4">
          <div 
            className="aspect-[16/10] rounded-[32px] overflow-hidden border border-gray-100 bg-gray-50 relative shadow-sm group"
          >
            <PrivateImage 
              src={activePhoto} 
              onClick={() => setIsLightboxOpen(true)}
              className="w-full h-full object-cover transition-transform duration-500 group-hover:scale-[1.02] cursor-zoom-in" 
              alt="" 
            />
            <div className="absolute top-4 left-4 flex gap-2">
              <span className={cn("px-2.5 py-1 rounded-lg text-[10px] font-bold uppercase tracking-wider shadow-sm", property.status === 'Disponível' ? 'bg-emerald-50 text-emerald-600' : 'bg-amber-50 text-amber-600')}>
                {property.status}
              </span>
              {property.finalidade && (
                <span className="px-3 py-1 bg-white text-gray-900 font-bold rounded-lg text-xs uppercase tracking-wider shadow-sm">
                  {property.finalidade}
                </span>
              )}
            </div>

            {/* Setas de navegação direta sobre a imagem principal */}
            {allPhotos.length > 1 && (
              <>
                <button 
                  type="button"
                  onClick={handlePrevPhoto}
                  className="absolute left-4 top-1/2 -translate-y-1/2 w-10 h-10 rounded-full bg-white/80 backdrop-blur-sm text-gray-800 flex items-center justify-center hover:bg-white transition-all shadow-md z-20 cursor-pointer animate-in fade-in"
                >
                  <ChevronLeft size={20} />
                </button>
                <button 
                  type="button"
                  onClick={handleNextPhoto}
                  className="absolute right-4 top-1/2 -translate-y-1/2 w-10 h-10 rounded-full bg-white/80 backdrop-blur-sm text-gray-800 flex items-center justify-center hover:bg-white transition-all shadow-md z-20 cursor-pointer animate-in fade-in"
                >
                  <ChevronRight size={20} />
                </button>
              </>
            )}

            {/* Overlay sutil de zoom no hover */}
            <div 
              onClick={() => setIsLightboxOpen(true)}
              className="absolute inset-0 bg-black/10 opacity-0 group-hover:opacity-100 transition-opacity flex items-end justify-end p-6 pointer-events-none"
            >
              <span className="bg-white/90 backdrop-blur px-4 py-2 rounded-xl text-xs font-bold text-gray-900 shadow">Ampliar</span>
            </div>
          </div>

          {/* Miniatures List */}
          {allPhotos.length > 1 && (
            <div className="flex gap-3 overflow-x-auto py-1 scrollbar-none">
              {allPhotos.map((photo, index) => (
                <button 
                  key={index}
                  onClick={() => setActivePhoto(photo)}
                  className={cn(
                    "w-20 h-20 rounded-2xl overflow-hidden border-2 shrink-0 transition-all",
                    activePhoto === photo ? "border-secondary scale-95" : "border-transparent opacity-70 hover:opacity-100"
                  )}
                >
                  <PrivateImage src={photo} className="w-full h-full object-cover" alt="" />
                </button>
              ))}
            </div>
          )}
        </div>

        {/* Info Column (Right) */}
        <div className="lg:col-span-5 space-y-6">
          <div className="bg-white rounded-[32px] border border-gray-100 p-8 shadow-sm space-y-6">
            <div className="space-y-2">
              <div className="flex items-center justify-between">
                <span className="text-[10px] text-gray-400 font-black uppercase tracking-widest">{property.tipo}</span>
                <span className={cn(
                  "px-2 py-0.5 rounded text-[10px] font-black uppercase",
                  property.visibilidade === 'Privado' ? "bg-amber-50 text-amber-600" : "bg-indigo-50 text-indigo-600"
                )}>
                  {property.visibilidade}
                </span>
              </div>
              <h1 className="text-2xl font-black text-gray-900 leading-snug">{property.titulo}</h1>
              <div className="mt-2">
                {property.coordenadas?.google_maps_url ? (
                  <a 
                    href={property.coordenadas.google_maps_url} 
                    target="_blank" 
                    rel="noopener noreferrer" 
                    className="text-sm text-secondary hover:underline flex items-center gap-1.5 font-bold"
                  >
                    <MapPin size={14} className="text-rose-500 shrink-0 animate-bounce" /> {property.endereco || property.bairro}, {property.cidade}/{property.estado}
                  </a>
                ) : (
                  <p className="text-sm text-gray-500 flex items-center gap-1.5">
                    <MapPin size={14} className="text-rose-500 shrink-0" /> {property.endereco || property.bairro}, {property.cidade}/{property.estado}
                  </p>
                )}
              </div>
            </div>

            {/* Price Box */}
            <div className="p-5 bg-gray-50 rounded-2xl flex items-center justify-between border border-gray-100">
              <div>
                <p className="text-[10px] text-gray-400 font-bold uppercase tracking-wider">
                  {hasTipologias ? 'Preço Inicial Base' : 'Valor do Imóvel'}
                </p>
                <p className="text-2xl font-black text-gray-900 mt-1">
                  {formatCurrency(property.preco)} {hasTipologias && <span className="text-xs text-gray-400 font-normal">a partir</span>}
                </p>
              </div>
              <div className="text-right text-xs text-gray-500 font-medium space-y-1">
                {property.condominio > 0 && <p>Cond.: {formatCurrency(property.condominio)}</p>}
                {property.iptu > 0 && <p>IPTU: {formatCurrency(property.iptu)}</p>}
              </div>
            </div>

            <div className={cn("rounded-2xl border px-4 py-3 flex flex-col sm:flex-row sm:items-center justify-between gap-3", confirmation.stale ? "border-amber-200 bg-amber-50/70" : "border-emerald-100 bg-emerald-50/50")}>
              <div className="flex items-start gap-2.5">
                <CheckCircle2 size={17} className={confirmation.stale ? "text-amber-700 mt-0.5" : "text-emerald-700 mt-0.5"} />
                <div>
                  <p className="text-xs font-bold text-gray-800">{confirmation.label}</p>
                  <p className="text-[11px] text-gray-600 mt-0.5">
                    {confirmationDate ? `Última conferência em ${confirmationDate}.` : 'A situação deste imóvel ainda não foi conferida.'}
                  </p>
                </div>
              </div>
              {canConfirmAvailability && (
                <button
                  type="button"
                  onClick={() => confirmAvailability.mutate()}
                  disabled={confirmAvailability.isPending}
                  className="shrink-0 px-3 py-2 rounded-xl bg-white border border-gray-200 text-xs font-bold text-gray-700 hover:border-secondary hover:text-secondary disabled:opacity-60"
                >
                  {confirmAvailability.isPending ? 'Salvando...' : 'Confirmar situação'}
                </button>
              )}
            </div>

            {/* General Specs (Dinamizado para Ranges) */}
            <div className="grid grid-cols-3 gap-4 text-center">
              <div className="bg-gray-50/50 p-4 rounded-2xl border border-gray-100/50">
                <BedDouble className="mx-auto text-indigo-500 mb-1" size={20} />
                <p className="text-xs font-black text-gray-900">{dormsDisplay}</p>
                <p className="text-[9px] text-gray-400 uppercase font-bold tracking-wider mt-0.5">Dormitórios</p>
              </div>
              <div className="bg-gray-50/50 p-4 rounded-2xl border border-gray-100/50">
                <Car className="mx-auto text-emerald-500 mb-1" size={20} />
                <p className="text-xs font-black text-gray-900">{vagasDisplay}</p>
                <p className="text-[9px] text-gray-400 uppercase font-bold tracking-wider mt-0.5">Garagem</p>
              </div>
              <div className="bg-gray-50/50 p-4 rounded-2xl border border-gray-100/50">
                <Maximize2 className="mx-auto text-orange-500 mb-1" size={20} />
                <p className="text-xs font-black text-gray-900">{areaDisplay}</p>
                <p className="text-[9px] text-gray-400 uppercase font-bold tracking-wider mt-0.5">Área Útil</p>
              </div>
            </div>
          </div>

          {/* Broker Contact Info */}
          <div className="bg-white rounded-[32px] border border-gray-100 p-6 shadow-sm space-y-4">
            <h3 className="text-xs font-black text-gray-400 uppercase tracking-widest flex items-center gap-2">
              <User size={14} /> Corretor Responsável
            </h3>
            <div className="flex items-center gap-4">
              <PrivateImage 
                src={brokerProfile?.avatar_url || 'https://i.pravatar.cc/150?u=broker'} 
                className="w-12 h-12 rounded-full object-cover border border-gray-100" 
                alt="" 
              />
              <div className="flex-1 min-w-0">
                <p className="text-sm font-bold text-gray-900 truncate">{brokerProfile?.full_name || 'Corretor Desconhecido'}</p>
                <p className="text-xs text-gray-500">Atendimento Exclusivo</p>
              </div>
              {brokerProfile?.telefone && (
                <a 
                  href={`https://wa.me/55${brokerProfile.telefone.replace(/\D/g, '')}?text=Olá ${brokerProfile.full_name}, gostaria de informações sobre o imóvel: ${property.titulo}`}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="p-3 bg-emerald-50 text-emerald-600 rounded-2xl hover:bg-emerald-100 transition-colors"
                >
                  <Phone size={18} />
                </a>
              )}
            </div>
          </div>
        </div>
      </div>

      {constructionCompany && (
        <section className="bg-white rounded-[32px] border border-gray-100 p-6 shadow-sm space-y-4">
          <header className="flex items-center justify-between gap-4">
            <div>
              <h2 className="font-bold text-gray-900 flex items-center gap-2"><Building2 size={18} className="text-secondary" /> Materiais da construtora</h2>
              <p className="text-sm text-gray-500 mt-1">{constructionCompany.nome}</p>
            </div>
            <Link to="/construtoras" className="text-xs font-semibold text-secondary hover:underline">Abrir diretório</Link>
          </header>
          {constructionCompany.materiais?.length ? (
            <ul className="grid grid-cols-1 sm:grid-cols-2 gap-2">
              {constructionCompany.materiais.map((material: { titulo: string; url: string }, index: number) => (
                <li key={`${material.url}-${index}`}>
                  <a href={material.url} target="_blank" rel="noopener noreferrer" className="flex items-center justify-between gap-3 rounded-xl border border-gray-100 px-4 py-3 text-sm font-medium text-gray-700 hover:border-secondary/40 hover:text-secondary">
                    <span className="truncate">{material.titulo}</span><ExternalLink size={14} className="shrink-0" />
                  </a>
                </li>
              ))}
            </ul>
          ) : <p className="text-sm text-gray-500">Nenhum material cadastrado para esta construtora.</p>}
        </section>
      )}

      {/* Tabela de Preço por Tipologia para Construtoras */}
      {hasTipologias && (
        <div className="bg-white rounded-[32px] border border-gray-100 p-8 shadow-sm space-y-6">
          <h3 className="text-lg font-black text-gray-900 flex items-center gap-2">
            <ClipboardList className="text-indigo-600" size={20} />
            Tabela de Preços e Tipologias Disponíveis
          </h3>
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="border-b border-gray-100">
                  <th className="pb-3 text-xs font-black text-gray-400 uppercase tracking-wider">Tipologia</th>
                  <th className="pb-3 text-xs font-black text-gray-400 uppercase tracking-wider">Área Útil</th>
                  <th className="pb-3 text-xs font-black text-gray-400 uppercase tracking-wider">Garagem</th>
                  <th className="pb-3 text-xs font-black text-gray-400 uppercase tracking-wider text-right">A partir de</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-gray-50">
                {Object.keys(tipologias).map((key) => {
                  const item = tipologias[key];
                  return (
                    <tr key={key} className="hover:bg-gray-50/50 transition-colors">
                      <td className="py-4 font-bold text-sm text-gray-900">{key}</td>
                      <td className="py-4 text-sm text-gray-600 font-medium">{item.area_util ? `${item.area_util} m²` : 'Sob consulta'}</td>
                      <td className="py-4 text-sm text-gray-600 font-medium flex items-center gap-1"><Car size={14} className="text-emerald-500" /> {item.vagas ? formatCount(Number(item.vagas), 'vaga') : 'Sob consulta'}</td>
                      <td className="py-4 text-sm font-black text-indigo-600 text-right">{item.preco ? formatCurrency(item.preco) : 'Sob consulta'}</td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* Property Details Section */}
      <div className="bg-white rounded-[32px] border border-gray-100 p-8 shadow-sm space-y-8">
        <div className="grid grid-cols-1 md:grid-cols-3 gap-8">
          {/* Adicionais Técnicos */}
          <div className="space-y-4">
            <h4 className="text-xs font-black text-gray-400 uppercase tracking-widest">Informações Técnicas</h4>
            <div className="space-y-2.5">
              <div className="flex items-center justify-between text-sm py-1.5 border-b border-gray-50">
                <span className="text-gray-500">{property.origem === 'Construtora' ? 'Total de Andares' : 'Andar'}</span>
                <span className="font-bold text-gray-900 flex items-center gap-1"><Layers size={14} className="text-gray-400" /> {property.andar || 'Não informado'}</span>
              </div>
              <div className="flex items-center justify-between text-sm py-1.5 border-b border-gray-50">
                <span className="text-gray-500">Incidência Solar</span>
                <span className="font-bold text-gray-900 flex items-center gap-1"><Sun size={14} className="text-amber-500" /> {property.sol || 'Não informado'}</span>
              </div>
              <div className="flex items-center justify-between text-sm py-1.5 border-b border-gray-50">
                <span className="text-gray-500">Posição</span>
                <span className="font-bold text-gray-900">{property.lazer_localizacao || 'Não informado'}</span>
              </div>
            </div>
          </div>

          {/* Características / Comodidades */}
          <div className="md:col-span-2 space-y-4">
            <h4 className="text-xs font-black text-gray-400 uppercase tracking-widest">Comodidades e Lazer</h4>
            <div className="flex flex-wrap gap-2">
              {property.caracteristicas && property.caracteristicas.length > 0 ? (
                property.caracteristicas.map((tag: string, idx: number) => {
                  if (OPCOES_QUARTOS.includes(tag)) return null; // Ignora as tags de quartos na lista de comodidades
                  return (
                    <span key={idx} className="px-3.5 py-1.5 bg-gray-50 border border-gray-100 text-gray-700 text-xs font-semibold rounded-xl flex items-center gap-1.5">
                      <CheckCircle2 size={12} className="text-indigo-500" /> {tag}
                    </span>
                  );
                })
              ) : (
                <span className="text-xs text-gray-400 italic">Nenhuma característica cadastrada.</span>
              )}
            </div>
          </div>
        </div>
      </div>

      {/* Lightbox / Zoom Modal em Tela Cheia */}
      {isLightboxOpen && (
        <div 
          onClick={() => setIsLightboxOpen(false)}
          className="fixed inset-0 z-50 bg-black/95 backdrop-blur-md flex flex-col items-center justify-center p-4 animate-in fade-in duration-300 cursor-zoom-out"
        >
          <button 
            type="button"
            onClick={() => setIsLightboxOpen(false)}
            className="absolute top-6 right-6 p-3 bg-white/10 hover:bg-white/20 text-white rounded-full transition-all z-50 cursor-pointer"
          >
            <X size={24} />
          </button>

          {/* Foto Principal no Lightbox */}
          <div 
            onClick={(e) => e.stopPropagation()}
            className="relative max-w-5xl max-h-[75vh] w-full flex items-center justify-center cursor-default"
          >
            <PrivateImage src={activePhoto} className="max-w-full max-h-[75vh] object-contain rounded-2xl shadow-2xl" alt="" />

            {allPhotos.length > 1 && (
              <>
                <button 
                  type="button"
                  onClick={handlePrevPhoto}
                  className="absolute left-4 w-12 h-12 rounded-full bg-white/10 hover:bg-white/20 text-white flex items-center justify-center transition-all shadow-lg cursor-pointer"
                >
                  <ChevronLeft size={28} />
                </button>
                <button 
                  type="button"
                  onClick={handleNextPhoto}
                  className="absolute right-4 w-12 h-12 rounded-full bg-white/10 hover:bg-white/20 text-white flex items-center justify-center transition-all shadow-lg cursor-pointer"
                >
                  <ChevronRight size={28} />
                </button>
              </>
            )}
          </div>

          {/* Miniaturas no Lightbox */}
          {allPhotos.length > 1 && (
            <div 
              onClick={(e) => e.stopPropagation()}
              className="flex gap-3 overflow-x-auto py-4 max-w-3xl scrollbar-none mt-6 cursor-default"
            >
              {allPhotos.map((photo: string, index: number) => (
                <button 
                  key={index}
                  onClick={() => setActivePhoto(photo)}
                  className={cn(
                    "w-16 h-12 rounded-xl overflow-hidden border-2 shrink-0 transition-all",
                    activePhoto === photo ? "border-secondary scale-95 shadow-md" : "border-transparent opacity-50 hover:opacity-100"
                  )}
                >
                  <PrivateImage src={photo} className="w-full h-full object-cover" alt="" />
                </button>
              ))}
            </div>
          )}
        </div>
      )}
    </div>
  );
}

