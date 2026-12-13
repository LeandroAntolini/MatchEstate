"use client";

import React, { useState, useEffect, useRef } from 'react';
import { useParams, useNavigate } from 'react-router-dom';
import { 
  Building2, 
  Plus, 
  ChevronLeft, 
  Edit2, 
  Trash2, 
  Loader2,
  BedDouble,
  Maximize2,
  DollarSign,
  MapPin,
  Save,
  X,
  ExternalLink,
  Clock,
  Camera,
  Layers,
  Sun,
  Image as ImageIcon,
  Share2,
  Copy,
  MessageSquare,
  Globe,
  Car
} from 'lucide-react';
import { supabase } from '../integrations/supabase/client';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { cn, formatCount, formatCurrency, formatDate } from '../lib/utils';
import { useAuth } from '../components/AuthProvider';
import { compressImage } from '../lib/image';
import { motion, AnimatePresence } from 'framer-motion';
import toast from 'react-hot-toast';

const ESTADOS = [
  'AC', 'AL', 'AP', 'AM', 'BA', 'CE', 'DF', 'ES', 'GO', 'MA', 'MT', 'MS', 'MG', 'PA', 'PB', 'PR', 'PE', 'PI', 'RJ', 'RN', 'RS', 'RO', 'RR', 'SC', 'SP', 'SE', 'TO'
];

const CARACTERISTICAS_OPCOES = [
  'Piscina', 'Academia', 'Churrasqueira', 'Salão de Festas', 'Sauna', 'Playground', 
  'Portaria 24h', 'Elevador', 'Varanda Gourmet', 'Suíte Master', 'Closet', 'Ar Condicionado'
];

const OPCOES_QUARTOS = ['Studio', '1 Quarto', '2 Quartos', '3 Quartos', '4+ Quartos'];

export default function GestaoEmpreendimentos() {
  const { id: companyId } = useParams();
  const navigate = useNavigate();
  const { user } = useAuth();
  const queryClient = useQueryClient();
  const fileInputRef = useRef<HTMLInputElement>(null);
  
  const [isModalOpen, setIsModalOpen] = useState(false);
  const [editingProp, setEditingProp] = useState<any>(null);
  const [isUploading, setIsUploading] = useState(false);
  const [isLoadingDetails, setIsLoadingDetails] = useState(false);

  // Estados para Controle do Modal de Compartilhamento
  const [isShareModalOpen, setIsShareModalOpen] = useState(false);
  const [selectedShareProp, setSelectedShareProp] = useState<any>(null);

  const [formData, setFormData] = useState({
    titulo: '',
    endereco: '',
    bairro: '',
    cidade: '',
    estado: 'ES',
    suites: '',
    vagas: '',
    area_util: '',
    preco: '',
    condominio: '',
    iptu: '',
    sol: '' as 'Manhã' | 'Tarde' | '',
    andar: '',
    lazer_localizacao: '' as 'Térreo' | 'Cobertura' | '',
    caracteristicas: [] as string[],
    foto_principal: '',
    fotos: [] as string[],
    selecaoQuartos: [] as string[],
    googleMapsUrl: '',
    tipologias_detalhes: {} as Record<string, { preco: string; vagas: string; area_util: string }>
  });

  const maskCurrency = (v: string) => {
    const n = v.replace(/\D/g, '');
    if (!n) return '';
    return new Intl.NumberFormat('pt-BR', { style: 'currency', currency: 'BRL' }).format(parseFloat(n) / 100);
  };

  const { data: company, isLoading: loadingCompany } = useQuery({
    queryKey: ['company_gestao', companyId],
    queryFn: async () => {
      const { data, error } = await supabase.from('construction_companies').select('*').eq('id', companyId).single();
      if (error) throw error;
      return data;
    }
  });

  // OTIMIZAÇÃO: Buscando apenas colunas leves. Excluindo a coluna 'fotos' que contém arrays pesados de Base64.
  const { data: properties = [], isLoading: loadingProps } = useQuery({
    queryKey: ['company_properties', companyId],
    queryFn: async () => {
      const { data, error } = await supabase
        .from('properties')
        .select('id, titulo, foto_principal, data_cadastro, bairro, cidade, quartos, area_util, preco, caracteristicas, construtora_id, suites, vagas, sol, andar, lazer_localizacao, origem, status, endereco, iptu, condominio, coordenadas')
        .eq('construtora_id', companyId)
        .order('data_cadastro', { ascending: false });
      if (error) throw error;
      return data;
    }
  });

  const isOwner = company?.responsavel_id === user?.id || user?.email === 'leandro.antolini@outlook.com';

  useEffect(() => {
    if (editingProp) {
      const selectedRooms = editingProp.caracteristicas?.filter((c: string) => OPCOES_QUARTOS.includes(c)) || [];
      const savedDetails = editingProp.coordenadas?.tipologias_detalhes || {};
      
      // Formata os preços que vêm do banco no formato de string mascarada
      const formattedDetails: Record<string, any> = {};
      Object.keys(savedDetails).forEach(key => {
        formattedDetails[key] = {
          preco: savedDetails[key].preco ? maskCurrency((savedDetails[key].preco * 100).toString()) : '',
          vagas: savedDetails[key].vagas?.toString() || '',
          area_util: savedDetails[key].area_util?.toString() || ''
        };
      });

      setFormData({
        titulo: editingProp.titulo || '',
        endereco: editingProp.endereco || '',
        bairro: editingProp.bairro || '',
        cidade: editingProp.cidade || '',
        estado: editingProp.estado || 'ES',
        suites: editingProp.suites?.toString() || '',
        vagas: editingProp.vagas?.toString() || '',
        area_util: editingProp.area_util?.toString() || '',
        preco: editingProp.preco ? maskCurrency((editingProp.preco * 100).toString()) : '',
        condominio: editingProp.condominio?.toString() || '',
        iptu: editingProp.iptu?.toString() || '',
        sol: editingProp.sol || '',
        andar: editingProp.andar?.toString() || '',
        lazer_localizacao: editingProp.lazer_localizacao || '',
        caracteristicas: editingProp.caracteristicas?.filter((c: string) => !OPCOES_QUARTOS.includes(c)) || [],
        foto_principal: editingProp.foto_principal || '',
        fotos: editingProp.fotos || [],
        selecaoQuartos: selectedRooms,
        googleMapsUrl: editingProp.coordenadas?.google_maps_url || '',
        tipologias_detalhes: formattedDetails
      });
    } else {
      setFormData({
        titulo: '',
        endereco: '',
        bairro: '',
        cidade: '',
        estado: 'ES',
        suites: '',
        vagas: '',
        area_util: '',
        preco: '',
        condominio: '',
        iptu: '',
        sol: '',
        andar: '',
        lazer_localizacao: '',
        caracteristicas: [],
        foto_principal: '',
        fotos: [],
        selecaoQuartos: [],
        googleMapsUrl: '',
        tipologias_detalhes: {}
      });
    }
  }, [editingProp]);

  // Carrega fotos completas de um empreendimento de forma "lazy" no clique do editar
  const handleStartEdit = async (prop: any) => {
    setIsLoadingDetails(true);
    const toastId = toast.loading('Carregando galeria do empreendimento...');
    try {
      const { data, error } = await supabase
        .from('properties')
        .select('fotos')
        .eq('id', prop.id)
        .single();
      
      if (error) throw error;
      setEditingProp({ ...prop, fotos: data?.fotos || [] });
      setIsModalOpen(true);
    } catch (err: any) {
      toast.error('Erro ao carregar detalhes: ' + err.message);
    } finally {
      toast.dismiss(toastId);
      setIsLoadingDetails(false);
    }
  };

  const handleFileUpload = async (event: React.ChangeEvent<HTMLInputElement>) => {
    const files = event.target.files;
    if (!files || files.length === 0) return;

    setIsUploading(true);
    const newPhotos: string[] = [];

    try {
      for (let i = 0; i < files.length; i++) {
        const file = files[i];
        const base64 = await compressImage(file);
        newPhotos.push(base64);
      }

      setFormData(prev => ({
        ...prev,
        fotos: [...prev.fotos, ...newPhotos],
        foto_principal: prev.foto_principal || newPhotos[0]
      }));
      toast.success(`${newPhotos.length} foto(s) processada(s) e otimizada(s)!`);
    } catch (error: any) {
      toast.error('Erro ao processar fotos: ' + error.message);
    } finally {
      setIsUploading(false);
      if (fileInputRef.current) fileInputRef.current.value = '';
    }
  };

  const removePhoto = (url: string) => {
    setFormData(prev => ({
      ...prev,
      fotos: prev.fotos.filter(f => f !== url),
      foto_principal: prev.foto_principal === url ? (prev.fotos.find(f => f !== url) || '') : prev.foto_principal
    }));
  };

  const toggleCaracteristica = (item: string) => {
    setFormData(prev => ({
      ...prev,
      caracteristicas: prev.caracteristicas.includes(item)
        ? prev.caracteristicas.filter(i => i !== item)
        : [...prev.caracteristicas, item]
    }));
  };

  const upsertProperty = useMutation({
    mutationFn: async (data: any) => {
      // Processa as tipologias
      const processedDetails: Record<string, any> = {};
      let minPrice = Infinity;
      let minVagas = Infinity;
      let minArea = Infinity;

      data.selecaoQuartos.forEach((roomOpt: string) => {
        const details = data.tipologias_detalhes[roomOpt] || {};
        const numericPrice = details.preco ? parseFloat(details.preco.replace(/\D/g, '')) / 100 : 0;
        const numericVagas = parseInt(details.vagas) || 0;
        const numericArea = parseFloat(details.area_util) || 0;

        processedDetails[roomOpt] = {
          preco: numericPrice,
          vagas: numericVagas,
          area_util: numericArea
        };

        if (numericPrice > 0 && numericPrice < minPrice) minPrice = numericPrice;
        if (numericVagas < minVagas) minVagas = numericVagas;
        if (numericArea > 0 && numericArea < minArea) minArea = numericArea;
      });

      // Fallback para os valores globais caso nenhuma tipologia tenha sido preenchida detalhadamente
      const precoFinal = minPrice !== Infinity ? minPrice : (parseFloat(data.preco.replace(/\D/g, '')) / 100 || 0);
      const vagasFinal = minVagas !== Infinity ? minVagas : (parseInt(data.vagas) || 0);
      const areaFinal = minArea !== Infinity ? minArea : (parseFloat(data.area_util) || 0);

      let quartosVal = 0;
      if (data.selecaoQuartos.includes('4+ Quartos')) quartosVal = 4;
      else if (data.selecaoQuartos.includes('3 Quartos')) quartosVal = 3;
      else if (data.selecaoQuartos.includes('2 Quartos')) quartosVal = 2;
      else if (data.selecaoQuartos.includes('1 Quarto')) quartosVal = 1;
      else if (data.selecaoQuartos.includes('Studio')) quartosVal = 1;

      const cleanCaracteristicas = data.caracteristicas.filter((c: string) => !OPCOES_QUARTOS.includes(c));
      const finalCaracteristicas = [...cleanCaracteristicas, ...data.selecaoQuartos];
      
      const payload = {
        titulo: data.titulo,
        endereco: data.endereco,
        bairro: data.bairro,
        cidade: data.cidade,
        estado: data.estado,
        quartos: quartosVal,
        suites: parseInt(data.suites) || 0,
        vagas: vagasFinal,
        area_util: areaFinal,
        preco: precoFinal,
        condominio: parseFloat(data.condominio) || 0,
        iptu: parseFloat(data.iptu) || 0,
        sol: data.sol || null,
        andar: parseInt(data.andar) || null,
        lazer_localizacao: data.lazer_localizacao || null,
        caracteristicas: finalCaracteristicas,
        foto_principal: data.foto_principal,
        fotos: data.fotos,
        coordenadas: {
          google_maps_url: data.googleMapsUrl || null,
          tipologias_detalhes: processedDetails
        },
        data_cadastro: new Date().toISOString()
      };

      if (editingProp) {
        const { error } = await supabase.from('properties').update(payload).eq('id', editingProp.id);
        if (error) throw error;
      } else {
        const { error } = await supabase.from('properties').insert([{ 
          ...payload, 
          construtora_id: companyId, 
          origem: 'Construtora',
          corretor_id: user?.id,
          tipo: 'Apartamento',
          status: 'Disponível',
          visibilidade: 'Agencia',
          permitir_match: true
        }]);
        if (error) throw error;
      }
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['company_properties', companyId] });
      setIsModalOpen(false);
      setEditingProp(null);
      toast.success('Empreendimento salvo com sucesso!');
    },
    onError: (err: any) => toast.error('Erro ao salvar: ' + err.message)
  });

  const deleteProperty = useMutation({
    mutationFn: async (id: string) => {
      const { error } = await supabase.from('properties').delete().eq('id', id);
      if (error) throw error;
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['company_properties', companyId] });
      toast.success('Empreendimento excluído!');
    },
    onError: (err: any) => toast.error('Erro ao excluir: ' + err.message)
  });

  const getRoomsDisplay = (prop: any) => {
    const roomTags = prop.caracteristicas?.filter((c: string) => OPCOES_QUARTOS.includes(c)) || [];
    if (roomTags.length > 0) {
      const sorted = [...roomTags].sort((a, b) => OPCOES_QUARTOS.indexOf(a) - OPCOES_QUARTOS.indexOf(b));
      if (sorted.length === 1) return sorted[0];
      return sorted.slice(0, -1).join(', ') + ' e ' + sorted[sorted.length - 1];
    }
    return formatCount(Number(prop.quartos) || 0, 'quarto');
  };

  const handleOpenShare = (prop: any) => {
    setSelectedShareProp(prop);
    setIsShareModalOpen(true);
  };

  const copyShareLink = (id: string) => {
    const url = `${window.location.origin}/imovel/${id}?via=${user?.id || ''}`;
    navigator.clipboard.writeText(url);
    toast.success('Link copiado com sucesso!');
  };

  const getWhatsappLink = (prop: any) => {
    const url = `${window.location.origin}/imovel/${prop.id}?via=${user?.id || ''}`;
    const text = `Olá! Veja as informações completas do empreendimento "${prop.titulo}" em: ${url}`;
    return `https://wa.me/?text=${encodeURIComponent(text)}`;
  };

  return (
    <div className="max-w-5xl mx-auto space-y-8 animate-in fade-in slide-in-from-bottom-4 duration-700">
      <div className="flex items-center justify-between">
        <button onClick={() => navigate('/construtoras')} className="flex items-center gap-2 text-gray-500 font-bold">
          <ChevronLeft size={20} /> Voltar
        </button>
        {isOwner && (
          <button 
            onClick={() => { setEditingProp(null); setIsModalOpen(true); }}
            className="flex items-center gap-2 px-6 py-2.5 bg-indigo-600 text-white rounded-xl font-bold shadow-lg shadow-indigo-200"
          >
            <Plus size={18} /> Novo Empreendimento
          </button>
        )}
      </div>

      <div className="bg-white rounded-[32px] border border-gray-100 p-8 shadow-sm">
        <div className="flex items-center gap-4 mb-8">
          <div className="w-16 h-16 rounded-2xl bg-indigo-50 flex items-center justify-center text-indigo-600">
            <Building2 size={32} />
          </div>
          <div>
            <h1 className="text-2xl font-bold text-gray-900">{company?.nome}</h1>
            <p className="text-sm text-gray-500">
              {isOwner ? 'Gestão de Empreendimentos Oficiais' : 'Visualização de Empreendimentos Oficiais'}
            </p>
          </div>
        </div>

        <div className="grid grid-cols-1 gap-4">
          {properties.map((prop: any) => (
            <div 
              key={prop.id} 
              onClick={() => handleOpenShare(prop)}
              className="p-6 bg-gray-50 rounded-3xl border border-transparent hover:border-indigo-300 hover:bg-white hover:shadow-md transition-all flex flex-col md:flex-row md:items-center justify-between gap-6 cursor-pointer group"
            >
              <div className="flex items-center gap-4">
                <div className="w-20 h-16 rounded-xl overflow-hidden shrink-0 border bg-white flex items-center justify-center text-gray-300">
                  {prop.foto_principal ? <img src={prop.foto_principal} className="w-full h-full object-cover" alt="" /> : <Building2 size={24} />}
                </div>
                <div className="space-y-1">
                  <div className="flex items-center gap-3">
                    <h3 className="text-lg font-bold text-gray-900 group-hover:text-indigo-600 transition-colors">{prop.titulo}</h3>
                    <span className="flex items-center gap-1 px-2 py-0.5 bg-white border border-gray-200 rounded-full text-[10px] font-bold text-gray-400">
                      <Clock size={10} /> Atualizado em: {formatDate(prop.data_cadastro)}
                    </span>
                  </div>
                  <div className="flex flex-wrap gap-4 text-xs text-gray-500 font-medium">
                    <span className="flex items-center gap-1"><MapPin size={14} /> {prop.bairro}, {prop.cidade}</span>
                    <span className="flex items-center gap-1"><BedDouble size={14} /> {getRoomsDisplay(prop)}</span>
                    <span className="flex items-center gap-1"><Maximize2 size={14} /> {prop.area_util}m²</span>
                    <span className="flex items-center gap-1 font-bold text-gray-900"><DollarSign size={14} className="text-emerald-500" /> {formatCurrency(prop.preco)}</span>
                  </div>
                </div>
              </div>
              <div className="flex items-center gap-2" onClick={(e) => e.stopPropagation()}>
                {company?.drive_url && (
                  <a 
                    href={company.drive_url} 
                    target="_blank" 
                    rel="noopener noreferrer"
                    className="flex items-center gap-2 px-4 py-2 bg-white border border-gray-200 text-gray-600 rounded-xl text-xs font-bold hover:bg-gray-100 transition-all"
                  >
                    <ExternalLink size={14} /> Drive
                  </a>
                )}
                <button 
                  onClick={(e) => {
                    e.stopPropagation();
                    toast.success('Gerenciamento de unidades detalhado será implementado em breve.');
                  }}
                  className="px-4 py-2 bg-white border border-gray-200 text-gray-600 rounded-xl text-xs font-bold hover:bg-gray-100"
                >
                  {isOwner ? 'Gerir Unidades' : 'Ver Unidades'}
                </button>
                {isOwner && (
                  <>
                    <button 
                      disabled={isLoadingDetails}
                      onClick={(e) => {
                        e.stopPropagation();
                        handleStartEdit(prop);
                      }} 
                      className="p-2 text-gray-400 hover:text-indigo-600 transition-colors disabled:opacity-50"
                    >
                      {isLoadingDetails ? <Loader2 className="animate-spin" size={18} /> : <Edit2 size={18} />}
                    </button>
                    <button 
                      onClick={(e) => {
                        e.stopPropagation();
                        if (window.confirm('Excluir este empreendimento?')) {
                          deleteProperty.mutate(prop.id);
                        }
                      }} 
                      className="p-2 text-gray-400 hover:text-rose-500 transition-colors"
                    >
                      <Trash2 size={18} />
                    </button>
                  </>
                )}
              </div>
            </div>
          ))}
          {properties.length === 0 && (
            <div className="py-12 text-center border-2 border-dashed border-gray-200 rounded-[32px]">
              <p className="text-gray-400 italic">Nenhum empreendimento cadastrado.</p>
            </div>
          )}
        </div>
      </div>

      {/* Modal de Compartilhamento Elegante */}
      <AnimatePresence>
        {isShareModalOpen && selectedShareProp && (
          <div className="fixed inset-0 z-50 flex items-center justify-center p-4">
            <motion.div 
              initial={{ opacity: 0 }} 
              animate={{ opacity: 1 }} 
              exit={{ opacity: 0 }} 
              onClick={() => setIsShareModalOpen(false)} 
              className="absolute inset-0 bg-black/40 backdrop-blur-sm" 
            />
            <motion.div 
              initial={{ scale: 0.95, opacity: 0, y: 20 }} 
              animate={{ scale: 1, opacity: 1, y: 0 }} 
              exit={{ scale: 0.95, opacity: 0, y: 20 }} 
              className="relative w-full max-w-md bg-white rounded-[32px] shadow-2xl p-8 space-y-6"
            >
              <div className="flex items-center justify-between">
                <div className="flex items-center gap-2">
                  <Share2 className="text-indigo-600" size={20} />
                  <h2 className="text-xl font-bold text-gray-900">Compartilhar Imóvel</h2>
                </div>
                <button 
                  onClick={() => setIsShareModalOpen(false)} 
                  className="p-2 hover:bg-gray-100 rounded-full text-gray-400 transition-colors"
                >
                  <X size={20} />
                </button>
              </div>

              <div className="p-4 bg-gray-50 rounded-2xl border border-gray-100 flex items-center gap-4">
                <div className="w-16 h-12 rounded-lg overflow-hidden shrink-0 bg-white">
                  <img src={selectedShareProp.foto_principal || 'https://picsum.photos/200'} className="w-full h-full object-cover" alt="" />
                </div>
                <div className="min-w-0 flex-1">
                  <h4 className="font-bold text-gray-900 text-sm truncate">{selectedShareProp.titulo}</h4>
                  <p className="text-xs text-gray-500 truncate">{selectedShareProp.bairro}, {selectedShareProp.cidade}</p>
                </div>
              </div>

              <div className="space-y-4">
                <div className="space-y-1.5">
                  <label className="text-[10px] font-black text-gray-400 uppercase tracking-widest ml-1">Link Público do Cliente</label>
                  <div className="flex gap-2">
                    <input 
                      type="text" 
                      readOnly 
                      value={`${window.location.origin}/imovel/${selectedShareProp.id}?via=${user?.id || ''}`} 
                      className="w-full px-4 py-3 bg-gray-50 border-none rounded-xl text-xs font-semibold text-gray-600 outline-none truncate"
                    />
                    <button 
                      onClick={() => copyShareLink(selectedShareProp.id)}
                      className="p-3 bg-indigo-50 text-indigo-600 rounded-xl hover:bg-indigo-100 transition-all"
                      title="Copiar Link"
                    >
                      <Copy size={18} />
                    </button>
                  </div>
                </div>

                <div className="grid grid-cols-2 gap-3 pt-2">
                  <a 
                    href={getWhatsappLink(selectedShareProp)}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="flex items-center justify-center gap-2 py-3.5 bg-emerald-500 hover:bg-emerald-600 text-white rounded-2xl font-bold text-xs shadow-lg shadow-emerald-500/20 transition-all"
                  >
                    <MessageSquare size={16} /> WhatsApp
                  </a>
                  <a 
                    href={`/imovel/${selectedShareProp.id}?via=${user?.id || ''}`}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="flex items-center justify-center gap-2 py-3.5 bg-gray-100 hover:bg-gray-200 text-gray-700 rounded-2xl font-bold text-xs transition-all"
                  >
                    <Globe size={16} /> Visualizar
                  </a>
                </div>
              </div>
            </motion.div>
          </div>
        )}
      </AnimatePresence>

      {/* Modal de Cadastro/Edição */}
      {isModalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4">
          <div className="absolute inset-0 bg-black/40 backdrop-blur-sm" onClick={() => setIsModalOpen(false)} />
          <div className="relative w-full max-w-3xl bg-white rounded-[32px] shadow-2xl p-8 space-y-6 max-h-[90vh] overflow-y-auto">
            <div className="flex items-center justify-between">
              <h2 className="text-xl font-bold text-gray-900">{editingProp ? 'Editar Empreendimento' : 'Novo Empreendimento'}</h2>
              <button onClick={() => setIsModalOpen(false)} className="p-2 hover:bg-gray-100 rounded-full text-gray-400"><X size={20} /></button>
            </div>
            
            <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
              <div className="md:col-span-2 space-y-1.5">
                <label className="text-[10px] font-black text-gray-400 uppercase tracking-widest">Título do Empreendimento</label>
                <input 
                  type="text" 
                  value={formData.titulo} 
                  onChange={e => setFormData({...formData, titulo: e.target.value})}
                  className="w-full px-5 py-4 bg-gray-50 border-none rounded-2xl font-medium outline-none focus:ring-2 focus:ring-indigo-500/20" 
                />
              </div>

              <div className="md:col-span-2 space-y-1.5">
                <label className="text-[10px] font-black text-gray-400 uppercase tracking-widest">Endereço Completo</label>
                <input 
                  type="text" 
                  value={formData.endereco} 
                  onChange={e => setFormData({...formData, endereco: e.target.value})}
                  placeholder="Rua, número"
                  className="w-full px-5 py-4 bg-gray-50 border-none rounded-2xl font-medium outline-none" 
                />
              </div>

              <div className="space-y-1.5">
                <label className="text-[10px] font-black text-gray-400 uppercase tracking-widest">Bairro</label>
                <input 
                  type="text" 
                  value={formData.bairro} 
                  onChange={e => setFormData({...formData, bairro: e.target.value})}
                  className="w-full px-5 py-4 bg-gray-50 border-none rounded-2xl font-medium outline-none" 
                />
              </div>
              <div className="grid grid-cols-3 gap-2">
                <div className="col-span-2 space-y-1.5">
                  <label className="text-[10px] font-black text-gray-400 uppercase tracking-widest">Cidade</label>
                  <input 
                    type="text" 
                    value={formData.cidade} 
                    onChange={e => setFormData({...formData, cidade: e.target.value})}
                    className="w-full px-4 py-4 bg-gray-50 border-none rounded-2xl font-medium outline-none" 
                  />
                </div>
                <div className="space-y-1.5">
                  <label className="text-[10px] font-black text-gray-400 uppercase tracking-widest">Estado</label>
                  <select 
                    value={formData.estado} 
                    onChange={e => setFormData({...formData, estado: e.target.value})} 
                    className="w-full px-3 py-4 bg-gray-50 border-none rounded-2xl font-medium outline-none appearance-none"
                  >
                    {ESTADOS.map(uf => <option key={uf} value={uf}>{uf}</option>)}
                  </select>
                </div>
              </div>

              {/* Seletor flexível de tipologias de quartos */}
              <div className="md:col-span-2 space-y-2">
                <label className="text-[10px] font-black text-gray-400 uppercase tracking-widest">Dormitórios / Tipologias Disponíveis</label>
                <div className="flex flex-wrap gap-2">
                  {OPCOES_QUARTOS.map(roomOpt => {
                    const isSelected = formData.selecaoQuartos.includes(roomOpt);
                    return (
                      <button
                        key={roomOpt}
                        type="button"
                        onClick={() => {
                          const nextSelection = isSelected
                            ? formData.selecaoQuartos.filter(r => r !== roomOpt)
                            : [...formData.selecaoQuartos, roomOpt];
                          setFormData({ ...formData, selecaoQuartos: nextSelection });
                        }}
                        className={cn(
                          "px-4 py-3 rounded-xl text-xs font-bold transition-all border",
                          isSelected
                            ? "bg-indigo-600 text-white border-indigo-600 shadow-sm"
                            : "bg-gray-50 border-transparent text-gray-500 hover:bg-gray-100"
                        )}
                      >
                        {roomOpt}
                      </button>
                    );
                  })}
                </div>
              </div>

              {/* Configurações Avançadas por Tipologia Selecionada */}
              {formData.selecaoQuartos.length > 0 && (
                <div className="md:col-span-2 space-y-4 pt-4 border-t border-gray-100 animate-in fade-in duration-300">
                  <h4 className="text-xs font-black text-indigo-600 uppercase tracking-widest">Configurações de Preço e Garagem por Tipologia</h4>
                  <div className="space-y-4">
                    {formData.selecaoQuartos.map(roomOpt => (
                      <div key={roomOpt} className="p-4 bg-gray-50 rounded-2xl border border-gray-100 space-y-3">
                        <span className="px-2.5 py-1 bg-indigo-50 text-indigo-600 text-[10px] font-black uppercase rounded-lg">
                          {roomOpt}
                        </span>
                        
                        <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                          <div className="space-y-1">
                            <label className="text-[10px] text-gray-400 font-bold uppercase tracking-wider">Preço Base (A partir de)</label>
                            <input 
                              type="text" 
                              value={formData.tipologias_detalhes[roomOpt]?.preco || ''}
                              onChange={e => {
                                const val = maskCurrency(e.target.value);
                                setFormData(prev => ({
                                  ...prev,
                                  tipologias_detalhes: {
                                    ...prev.tipologias_detalhes,
                                    [roomOpt]: { ...(prev.tipologias_detalhes[roomOpt] || { vagas: '', area_util: '' }), preco: val }
                                  }
                                }));
                              }}
                              placeholder="R$ 0,00"
                              className="w-full px-4 py-2.5 bg-white border border-gray-200 rounded-xl text-xs font-bold outline-none focus:ring-2 focus:ring-indigo-500/20"
                            />
                          </div>

                          <div className="space-y-1">
                            <label className="text-[10px] text-gray-400 font-bold uppercase tracking-wider">Vagas de Garagem</label>
                            <input 
                              type="number" 
                              value={formData.tipologias_detalhes[roomOpt]?.vagas || ''}
                              onChange={e => {
                                const val = e.target.value;
                                setFormData(prev => ({
                                  ...prev,
                                  tipologias_detalhes: {
                                    ...prev.tipologias_detalhes,
                                    [roomOpt]: { ...(prev.tipologias_detalhes[roomOpt] || { preco: '', area_util: '' }), vagas: val }
                                  }
                                }));
                              }}
                              placeholder="Vagas"
                              className="w-full px-4 py-2.5 bg-white border border-gray-200 rounded-xl text-xs font-bold outline-none"
                            />
                          </div>

                          <div className="space-y-1">
                            <label className="text-[10px] text-gray-400 font-bold uppercase tracking-wider">Área Útil (m²)</label>
                            <input 
                              type="number" 
                              value={formData.tipologias_detalhes[roomOpt]?.area_util || ''}
                              onChange={e => {
                                const val = e.target.value;
                                setFormData(prev => ({
                                  ...prev,
                                  tipologias_detalhes: {
                                    ...prev.tipologias_detalhes,
                                    [roomOpt]: { ...(prev.tipologias_detalhes[roomOpt] || { preco: '', vagas: '' }), area_util: val }
                                  }
                                }));
                              }}
                              placeholder="Área m²"
                              className="w-full px-4 py-2.5 bg-white border border-gray-200 rounded-xl text-xs font-bold outline-none"
                            />
                          </div>
                        </div>
                      </div>
                    ))}
                  </div>
                </div>
              )}

              {/* Informações Globais (Fallbacks para tipologias não preenchidas) */}
              <div className="md:col-span-2 pt-4 border-t border-gray-100 grid grid-cols-3 gap-2">
                <div className="space-y-1.5">
                  <label className="text-[10px] font-black text-gray-400 uppercase tracking-widest">Preço Base Geral</label>
                  <input 
                    type="text" 
                    value={formData.preco} 
                    onChange={e => setFormData({...formData, preco: maskCurrency(e.target.value)})} 
                    placeholder="R$ 0,00"
                    className="w-full px-4 py-4 bg-gray-50 border-none rounded-2xl font-medium outline-none focus:ring-2 focus:ring-indigo-500/20" 
                  />
                </div>
                <div className="space-y-1.5">
                  <label className="text-[10px] font-black text-gray-400 uppercase tracking-widest">Condomínio</label>
                  <input type="number" value={formData.condominio} onChange={e => setFormData({...formData, condominio: e.target.value})} className="w-full px-4 py-4 bg-gray-50 border-none rounded-2xl font-medium outline-none" />
                </div>
                <div className="space-y-1.5">
                  <label className="text-[10px] font-black text-gray-400 uppercase tracking-widest">IPTU</label>
                  <input type="number" value={formData.iptu} onChange={e => setFormData({...formData, iptu: e.target.value})} className="w-full px-4 py-4 bg-gray-50 border-none rounded-2xl font-medium outline-none" />
                </div>
              </div>

              <div className="grid grid-cols-3 gap-2 md:col-span-2">
                <div className="space-y-1.5">
                  <label className="text-[10px] font-black text-gray-400 uppercase tracking-widest">Suítes (Geral)</label>
                  <input type="number" value={formData.suites} onChange={e => setFormData({...formData, suites: e.target.value})} className="w-full px-4 py-4 bg-gray-50 border-none rounded-2xl font-medium outline-none" />
                </div>
                <div className="space-y-1.5">
                  <label className="text-[10px] font-black text-gray-400 uppercase tracking-widest">Vagas Garagem (Geral)</label>
                  <input type="number" value={formData.vagas} onChange={e => setFormData({...formData, vagas: e.target.value})} className="w-full px-4 py-4 bg-gray-50 border-none rounded-2xl font-medium outline-none" />
                </div>
                <div className="space-y-1.5">
                  <label className="text-[10px] font-black text-gray-400 uppercase tracking-widest">Área Útil m² (Geral)</label>
                  <input type="number" value={formData.area_util} onChange={e => setFormData({...formData, area_util: e.target.value})} className="w-full px-4 py-4 bg-gray-50 border-none rounded-2xl font-medium outline-none" />
                </div>
              </div>

              <div className="grid grid-cols-3 gap-3 md:col-span-2 pt-4 border-t border-gray-100">
                <div className="space-y-1.5">
                  <label className="text-[10px] font-black text-gray-400 uppercase tracking-widest">Sol</label>
                  <select 
                    value={formData.sol} 
                    onChange={e => setFormData({...formData, sol: e.target.value as any})}
                    className="w-full px-4 py-4 bg-gray-50 border-none rounded-2xl font-medium outline-none appearance-none"
                  >
                    <option value="">Indiferente</option>
                    <option value="Manhã">Manhã</option>
                    <option value="Tarde">Tarde</option>
                  </select>
                </div>
                <div className="space-y-1.5">
                  <label className="text-[10px] font-black text-gray-400 uppercase tracking-widest">Pavimentos (Andares)</label>
                  <input type="number" placeholder="Total de andares" value={formData.andar} onChange={e => setFormData({...formData, andar: e.target.value})} className="w-full px-4 py-4 bg-gray-50 border-none rounded-2xl font-medium outline-none" />
                </div>
                <div className="space-y-1.5">
                  <label className="text-[10px] font-black text-gray-400 uppercase tracking-widest">Posição</label>
                  <select 
                    value={formData.lazer_localizacao} 
                    onChange={e => setFormData({...formData, lazer_localizacao: e.target.value as any})}
                    className="w-full px-4 py-4 bg-gray-50 border-none rounded-2xl font-medium outline-none appearance-none"
                  >
                    <option value="">Indiferente</option>
                    <option value="Térreo">Térreo</option>
                    <option value="Cobertura">Cobertura</option>
                  </select>
                </div>
              </div>

              <div className="md:col-span-2 space-y-1.5">
                <label className="text-[10px] font-black text-gray-400 uppercase tracking-widest">Link de Localização do Google Maps</label>
                <input 
                  type="text" 
                  value={formData.googleMapsUrl} 
                  onChange={e => setFormData({...formData, googleMapsUrl: e.target.value})}
                  placeholder="https://goo.gl/maps/... ou link de compartilhamento"
                  className="w-full px-5 py-4 bg-gray-50 border-none rounded-2xl font-medium focus:ring-2 focus:ring-indigo-500/20 outline-none" 
                />
              </div>

              {/* Upload de Imagens do Empreendimento */}
              <div className="md:col-span-2 pt-4 border-t border-gray-100 space-y-4">
                <h4 className="text-[10px] font-black text-gray-400 uppercase tracking-widest flex items-center gap-2">
                  <Camera size={14} /> Fotos do Empreendimento
                </h4>
                
                <div 
                  onClick={() => fileInputRef.current?.click()}
                  className="border-2 border-dashed border-gray-200 rounded-3xl p-8 flex flex-col items-center justify-center text-center hover:border-indigo-300 transition-all cursor-pointer bg-gray-50/50"
                >
                  <input 
                    type="file" 
                    ref={fileInputRef} 
                    onChange={handleFileUpload} 
                    multiple 
                    accept="image/*" 
                    className="hidden" 
                  />
                  <div className="w-12 h-12 bg-white rounded-xl flex items-center justify-center text-gray-400 mb-2 shadow-sm">
                    {isUploading ? <Loader2 className="animate-spin" size={24} /> : <Plus size={24} />}
                  </div>
                  <h4 className="font-bold text-gray-900 text-sm">Adicionar Fotos</h4>
                  <p className="text-xs text-gray-500 mt-0.5">Selecione várias imagens de uma vez.</p>
                </div>

                {formData.fotos.length > 0 && (
                  <div className="grid grid-cols-3 sm:grid-cols-4 md:grid-cols-5 gap-3">
                    {formData.fotos.map((url, index) => (
                      <div key={index} className="relative aspect-video rounded-xl overflow-hidden group border border-gray-100">
                        <img src={url} className="w-full h-full object-cover" alt="" />
                        <div className="absolute inset-0 bg-black/40 opacity-0 group-hover:opacity-100 transition-opacity flex items-center justify-center gap-2">
                          <button 
                            type="button"
                            onClick={() => setFormData({...formData, foto_principal: url})}
                            className={cn(
                              "p-1.5 rounded-lg transition-all",
                              formData.foto_principal === url ? "bg-emerald-500 text-white" : "bg-white text-gray-700 hover:bg-emerald-50"
                            )}
                            title="Definir como principal"
                          >
                            <ImageIcon size={14} />
                          </button>
                          <button 
                            type="button"
                            onClick={() => removePhoto(url)}
                            className="p-1.5 bg-white text-rose-500 rounded-lg hover:bg-rose-50 transition-all"
                            title="Remover foto"
                          >
                            <X size={14} />
                          </button>
                        </div>
                        {formData.foto_principal === url && (
                          <div className="absolute top-1 left-1 px-1.5 py-0.5 bg-emerald-500 text-white text-[8px] font-black uppercase rounded shadow-sm">
                            Principal
                          </div>
                        )}
                      </div>
                    ))}
                  </div>
                )}
              </div>

              {/* Lazer e Características */}
              <div className="md:col-span-2 pt-4 border-t border-gray-100 space-y-3">
                <label className="text-[10px] font-black text-gray-400 uppercase tracking-widest">Diferenciais e Lazer</label>
                <div className="grid grid-cols-2 sm:grid-cols-3 gap-2">
                  {CARACTERISTICAS_OPCOES.map(item => (
                    <button 
                      key={item} 
                      type="button" 
                      onClick={() => toggleCaracteristica(item)} 
                      className={cn(
                        "px-4 py-3 rounded-xl text-xs font-bold transition-all border text-left", 
                        formData.caracteristicas.includes(item) 
                          ? "bg-indigo-50 border-indigo-200 text-indigo-600" 
                          : "bg-gray-50 border-transparent text-gray-500 hover:bg-gray-100"
                      )}
                    >
                      {item}
                    </button>
                  ))}
                </div>
              </div>
            </div>

            <div className="pt-6 flex gap-3">
              <button onClick={() => setIsModalOpen(false)} className="flex-1 py-4 bg-gray-100 text-gray-600 rounded-2xl font-bold">Cancelar</button>
              <button 
                onClick={() => upsertProperty.mutate(formData)}
                disabled={upsertProperty.isPending || isUploading}
                className="flex-1 py-4 bg-indigo-600 text-white rounded-2xl font-bold shadow-lg shadow-indigo-200 disabled:opacity-50"
              >
                {upsertProperty.isPending ? <Loader2 className="animate-spin mx-auto" size={20} /> : 'Salvar Empreendimento'}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
