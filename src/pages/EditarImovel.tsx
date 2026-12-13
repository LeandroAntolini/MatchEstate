import { PrivateImage } from '../components/PrivateImage';
"use client";

import React, { useState, useEffect, useRef } from 'react';
import { useParams, useNavigate } from 'react-router-dom';
import { 
  Save, 
  ChevronLeft, 
  Home, 
  MapPin, 
  Maximize2, 
  BedDouble, 
  Car, 
  DollarSign, 
  Shield, 
  Zap, 
  Users,
  Lock,
  Camera,
  Loader2,
  Trash2,
  Layers,
  Sun,
  X,
  Image as ImageIcon,
  Plus
} from 'lucide-react';
import { cn } from '../lib/utils';
import { useAuth } from '../components/AuthProvider';
import { supabase } from '../integrations/supabase/client';
import { PropertyType, PropertyStatus } from '../types';
import { useMutation, useQueryClient, useQuery } from '@tanstack/react-query';
import { compressImage } from '../lib/image';
import { savePropertyWithPhotos } from '../lib/property-media';
import { ConstructionCompanySelect } from '../components/ConstructionCompanySelect';
import { useAppStore } from '../store';
import toast from 'react-hot-toast';

const ESTADOS = [
  'AC', 'AL', 'AP', 'AM', 'BA', 'CE', 'DF', 'ES', 'GO', 'MA', 'MT', 'MS', 'MG', 'PA', 'PB', 'PR', 'PE', 'PI', 'RJ', 'RN', 'RS', 'RO', 'RR', 'SC', 'SP', 'SE', 'TO'
];

const CARACTERISTICAS_OPCOES = [
  'Piscina', 'Academia', 'Churrasqueira', 'Salão de Festas', 'Sauna', 'Playground', 
  'Portaria 24h', 'Elevador', 'Varanda Gourmet', 'Suíte Master', 'Closet', 'Ar Condicionado'
];

export default function EditarImovel() {
  const { id } = useParams();
  const navigate = useNavigate();
  const { user } = useAuth();
  const broker = useAppStore(state => state.user);
  const queryClient = useQueryClient();
  const fileInputRef = useRef<HTMLInputElement>(null);
  
  const [isUploading, setIsUploading] = useState(false);
  const [permanentDeleteOpen, setPermanentDeleteOpen] = useState(false);
  const [deleteConfirmation, setDeleteConfirmation] = useState('');
  const [expectedVersion, setExpectedVersion] = useState<number | null>(null);
  const loadedPropertyId = useRef<string | null>(null);
  const [formData, setFormData] = useState({
    titulo: '',
    unidade: '',
    tipo: 'Apartamento' as PropertyType,
    finalidade: 'Venda' as 'Venda' | 'Aluguel',
    preco: '',
    comissaoPercentual: '0',
    status: 'Disponível' as PropertyStatus,
    endereco: '',
    bairro: '',
    cidade: '',
    estado: '',
    googleMapsUrl: '',
    quartos: '',
    suites: '',
    vagas: '',
    areaUtil: '',
    sol: '' as 'Manhã' | 'Tarde' | '',
    andar: '',
    lazerLocalizacao: '' as 'Térreo' | 'Cobertura' | '',
    caracteristicas: [] as string[],
    visibilidade: 'Agencia' as 'Privado' | 'Agencia',
    permitirMatch: true,
    construtoraId: '',
    fotoPrincipal: '',
    fotos: [] as string[]
  });

  const maskCurrency = (v: string) => {
    const n = v.replace(/\D/g, '');
    if (!n) return '';
    return new Intl.NumberFormat('pt-BR', { style: 'currency', currency: 'BRL' }).format(parseFloat(n) / 100);
  };

  const { isLoading: isLoadingProperty, error: propertyError } = useQuery({
    queryKey: ['property', id],
    queryFn: async () => {
      if (!id) return null;
      const { data, error } = await supabase.from('properties').select('*').eq('id', id).single();
      if (error) throw error;
      if (data && loadedPropertyId.current !== id) {
        loadedPropertyId.current = id;
        setExpectedVersion(data.version);
        setFormData({
          titulo: data.titulo || '',
          unidade: data.unidade || '',
          tipo: data.tipo as PropertyType,
          finalidade: (data.finalidade as any) || 'Venda',
          preco: maskCurrency((data.preco * 100).toString()),
          comissaoPercentual: String(data.comissao_percentual ?? 0),
          status: data.status as PropertyStatus,
          endereco: data.endereco || '',
          bairro: data.bairro || '',
          cidade: data.cidade || '',
          estado: data.estado || '',
          googleMapsUrl: data.coordenadas?.google_maps_url || '',
          quartos: data.quartos?.toString() || '',
          suites: data.suites?.toString() || '',
          vagas: data.vagas?.toString() || '',
          areaUtil: data.area_util?.toString() || '',
          sol: data.sol || '',
          andar: data.andar?.toString() || '',
          lazerLocalizacao: data.lazer_localizacao || '',
          caracteristicas: data.caracteristicas || [],
          visibilidade: data.visibilidade as 'Privado' | 'Agencia',
          permitirMatch: data.permitir_match ?? true,
          construtoraId: data.construtora_id || '',
          fotoPrincipal: data.foto_principal || '',
          fotos: data.fotos || []
        });
      }
      return data;
    },
    enabled: !!id
  });

  const updateMutation = useMutation({
    mutationFn: async () => {
      if (!id || !user) return;
      const precoClean = parseFloat(formData.preco.replace(/\D/g, '')) / 100;
      await savePropertyWithPhotos({ id, expectedVersion, values: {
        titulo: formData.titulo,
        unidade: formData.unidade,
        tipo: formData.tipo,
        finalidade: formData.finalidade,
        preco: precoClean || 0,
        comissao_percentual: Number(formData.comissaoPercentual) || 0,
        status: formData.status,
        endereco: formData.endereco,
        bairro: formData.bairro,
        cidade: formData.cidade,
        estado: formData.estado,
        coordenadas: formData.googleMapsUrl ? { google_maps_url: formData.googleMapsUrl } : null,
        quartos: parseInt(formData.quartos) || 0,
        suites: parseInt(formData.suites) || 0,
        vagas: parseInt(formData.vagas) || 0,
        area_util: parseFloat(formData.areaUtil) || 0,
        sol: formData.sol || null,
        andar: parseInt(formData.andar) || null,
        lazer_localizacao: formData.lazerLocalizacao || null,
        caracteristicas: formData.caracteristicas,
        visibilidade: formData.visibilidade,
        permitir_match: formData.permitirMatch,
        construtora_id: formData.construtoraId || null,

      }, photos: formData.fotos, main: formData.fotoPrincipal });
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['properties_list'] });
      queryClient.invalidateQueries({ queryKey: ['property', id] });
      toast.success('Imóvel atualizado com sucesso!');
      navigate('/imoveis');
    },
    onError: (err: any) => {
      toast.error('Erro ao atualizar: ' + err.message);
    }
  });

  const deleteMutation = useMutation({
    mutationFn: async () => {
      if (!id || !user) return;
      const { error } = await supabase
        .from('properties')
        .update({ status: 'Inativo' })
        .eq('id', id).select('id').single();
      if (error) throw error;
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['properties_list'] });
      toast.success('Imóvel arquivado. As fotos foram preservadas.');
      navigate('/imoveis');
    },
    onError: (error: any) => {
      toast.error('Erro ao arquivar: ' + error.message);
    }
  });

  const permanentDeleteMutation = useMutation({
    mutationFn: async () => {
      if (!id || !user) throw new Error('Não foi possível identificar este imóvel.');
      const { data, error } = await supabase.functions.invoke('delete-property', { body: { propertyId: id } });
      if (error) {
        const response = (error as any).context;
        const payload = await response?.json?.().catch(() => null);
        throw new Error(payload?.error || error.message || 'Não foi possível excluir o imóvel.');
      }
      if (!data?.deleted) throw new Error('O imóvel não foi excluído. Tente novamente.');
      return data as { deleted: boolean; photosRemoved: boolean; warning: string | null };
    },
    onSuccess: async result => {
      await Promise.all([
        queryClient.invalidateQueries({ queryKey: ['properties_list'] }),
        queryClient.invalidateQueries({ queryKey: ['property', id] }),
        queryClient.invalidateQueries({ queryKey: ['my_day_visits'] }),
      ]);
      if (result.photosRemoved && !result.warning) toast.success('Imóvel e fotos excluídos permanentemente.');
      else toast.error(result.warning || 'Imóvel excluído, mas não foi possível confirmar a remoção de todas as fotos.');
      navigate('/imoveis');
    },
    onError: (error: any) => toast.error(error.message || 'Não foi possível excluir o imóvel.')
  });

  const handleFileUpload = async (event: React.ChangeEvent<HTMLInputElement>) => {
    const files = event.target.files;
    if (!files || files.length === 0 || !user) return;

    setIsUploading(true);
    const newPhotos: string[] = [];

    try {
      for (let i = 0; i < files.length; i++) {
        const file = files[i];
        
        // Compacta e converte localmente para Base64 otimizado
        const base64 = await compressImage(file);
        newPhotos.push(base64);
      }

      setFormData(prev => ({
        ...prev,
        fotos: [...prev.fotos, ...newPhotos],
        fotoPrincipal: prev.fotoPrincipal || newPhotos[0]
      }));
      toast.success(`${newPhotos.length} foto(s) adicionada(s) e otimizada(s)!`);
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
      fotoPrincipal: prev.fotoPrincipal === url ? (prev.fotos.find(f => f !== url) || '') : prev.fotoPrincipal
    }));
  };

  const handleDelete = () => {
    if (window.confirm('Arquivar este imóvel? Os dados e as fotos serão preservados, e ele poderá ser reativado.')) {
      deleteMutation.mutate();
    }
  };

  const toggleCaracteristica = (item: string) => {
    setFormData(prev => ({
      ...prev,
      caracteristicas: prev.caracteristicas.includes(item)
        ? prev.caracteristicas.filter(i => i !== item)
        : [...prev.caracteristicas, item]
    }));
  };

  if (isLoadingProperty) return <div className="flex items-center justify-center py-20"><Loader2 className="animate-spin text-secondary" size={32} /></div>;
  if (propertyError) return <div role="alert" className="p-6">Imóvel indisponível ou sem permissão para edição. <button className="underline" onClick={() => navigate('/imoveis')}>Voltar para imóveis</button></div>;

  return (
    <div className="max-w-4xl mx-auto space-y-8 animate-in fade-in slide-in-from-bottom-4 duration-700 pb-20">
      <div className="flex items-center justify-between">
        <button onClick={() => navigate('/imoveis')} className="flex items-center gap-2 text-gray-500 font-bold"><ChevronLeft size={20} /> Voltar</button>
        <div className="flex flex-wrap justify-end gap-2 sm:gap-3">
          <button 
            onClick={handleDelete}
            disabled={deleteMutation.isPending}
            className="flex min-h-10 items-center gap-2 rounded-xl bg-rose-50 px-3 py-2 text-sm font-bold text-rose-600 transition-all hover:bg-rose-100 disabled:opacity-50 sm:px-4 sm:py-2.5"
          >
            {deleteMutation.isPending ? <Loader2 className="animate-spin" size={18} /> : <Trash2 size={18} />}
            Arquivar
          </button>
          <button
            type="button"
            onClick={() => { setDeleteConfirmation(''); setPermanentDeleteOpen(true); }}
            disabled={permanentDeleteMutation.isPending}
            className="flex min-h-10 items-center gap-2 rounded-xl border border-rose-200 px-3 py-2 text-sm font-bold text-rose-700 transition-colors hover:bg-rose-50 disabled:opacity-50 sm:px-4 sm:py-2.5"
          >
            <Trash2 size={18} /> Excluir
          </button>
          <button onClick={() => updateMutation.mutate()} disabled={updateMutation.isPending || isUploading || !expectedVersion} className="flex items-center gap-2 px-6 py-2.5 bg-secondary text-white rounded-xl font-bold shadow-lg shadow-secondary/20 disabled:opacity-50">
            {updateMutation.isPending ? <Loader2 className="animate-spin" size={18} /> : <Save size={18} />} Salvar
          </button>
        </div>
      </div>

      {permanentDeleteOpen && <div className="fixed inset-0 z-[300] flex items-center justify-center bg-black/50 p-4" onMouseDown={event => { if (event.target === event.currentTarget && !permanentDeleteMutation.isPending) setPermanentDeleteOpen(false); }}>
        <section role="dialog" aria-modal="true" aria-labelledby="delete-property-title" className="w-full max-w-md space-y-4 rounded-2xl bg-white p-5 shadow-xl sm:p-6">
          <div className="space-y-2">
            <h2 id="delete-property-title" className="text-lg font-bold text-gray-900">Excluir imóvel permanentemente?</h2>
            <p className="text-sm text-gray-600">Esta ação apaga o cadastro e suas fotos da Storage. Seleções públicas que incluam este imóvel serão revogadas e ele será removido das LandingPages.</p>
            <p className="text-sm font-semibold text-rose-700">A exclusão não pode ser desfeita. Se houver visitas registradas, o sistema vai impedir a exclusão para preservar o histórico; nesse caso, arquive o imóvel.</p>
          </div>
          <label htmlFor="confirm-property-delete" className="block text-sm font-medium text-gray-700">Digite <span className="font-bold">EXCLUIR</span> para confirmar</label>
          <input
            id="confirm-property-delete"
            autoComplete="off"
            value={deleteConfirmation}
            onChange={event => setDeleteConfirmation(event.target.value)}
            disabled={permanentDeleteMutation.isPending}
            className="w-full rounded-lg border border-gray-300 px-3 py-2.5 focus:border-rose-500 focus:outline-none focus:ring-2 focus:ring-rose-200"
          />
          <div className="flex flex-col-reverse gap-2 sm:flex-row sm:justify-end">
            <button type="button" onClick={() => setPermanentDeleteOpen(false)} disabled={permanentDeleteMutation.isPending} className="min-h-10 rounded-lg border border-gray-300 px-4 py-2 font-semibold text-gray-700 disabled:opacity-50">Cancelar</button>
            <button type="button" onClick={() => permanentDeleteMutation.mutate()} disabled={permanentDeleteMutation.isPending || deleteConfirmation.trim().toUpperCase() !== 'EXCLUIR'} className="inline-flex min-h-10 items-center justify-center gap-2 rounded-lg bg-rose-700 px-4 py-2 font-semibold text-white hover:bg-rose-800 disabled:cursor-not-allowed disabled:opacity-50">
              {permanentDeleteMutation.isPending && <Loader2 className="animate-spin" size={16} />} Excluir definitivamente
            </button>
          </div>
        </section>
      </div>}

      <div className="bg-white rounded-[40px] border border-gray-100 shadow-xl p-8 space-y-10">
        <section className="space-y-6">
          <h3 className="text-lg font-bold text-gray-900 flex items-center gap-2 border-b pb-4"><Home size={20} className="text-secondary" /> Dados Básicos</h3>
          <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
            <div className="md:col-span-2 space-y-1.5">
              <label className="text-xs font-bold text-gray-400 uppercase">Título</label>
              <input type="text" value={formData.titulo} onChange={e => setFormData({...formData, titulo: e.target.value})} className="w-full px-5 py-4 bg-gray-50 border-none rounded-2xl font-medium" />
            </div>
            <div className="space-y-1.5">
              <label className="text-xs font-bold text-gray-400 uppercase">Unidade / Torre</label>
              <input type="text" value={formData.unidade} onChange={e => setFormData({...formData, unidade: e.target.value})} className="w-full px-5 py-4 bg-gray-50 border-none rounded-2xl font-medium" />
            </div>
            <div className="space-y-1.5">
              <label className="text-xs font-bold text-gray-400 uppercase">Finalidade</label>
              <div className="flex gap-2">
                {['Venda', 'Aluguel'].map(f => (
                  <button 
                    key={f} 
                    type="button" 
                    onClick={() => setFormData({...formData, finalidade: f as any})} 
                    className={cn(
                      "flex-1 py-4 rounded-2xl text-sm font-bold border transition-all",
                      formData.finalidade === f ? "bg-secondary text-white border-secondary shadow-lg shadow-secondary/20" : "bg-gray-50 text-gray-500 border-transparent hover:bg-gray-100"
                    )}
                  >
                    {f}
                  </button>
                ))}
              </div>
            </div>
            <div className="space-y-1.5">
              <label className="text-xs font-bold text-gray-400 uppercase">Preço</label>
              <div className="relative">
                <DollarSign className="absolute left-5 top-1/2 -translate-y-1/2 text-gray-400" size={18} />
                <input type="text" value={formData.preco} onChange={e => setFormData({...formData, preco: maskCurrency(e.target.value)})} className="w-full pl-12 pr-5 py-4 bg-gray-50 border-none rounded-2xl font-medium" />
              </div>
            </div>
            <div className="space-y-1.5">
              <label className="text-xs font-bold text-gray-400 uppercase">Comissão prevista (%)</label>
              <div className="relative"><input type="number" min="0" max="100" step="0.01" inputMode="decimal" value={formData.comissaoPercentual} onChange={e => setFormData({...formData, comissaoPercentual: e.target.value})} className="w-full rounded-2xl border-none bg-gray-50 px-5 py-4 pr-12 font-medium outline-none focus:ring-2 focus:ring-secondary/20" /><span className="absolute right-5 top-1/2 -translate-y-1/2 text-gray-400">%</span></div>
              <p className="text-[11px] text-gray-400">Usada para estimar a comissão de propostas neste imóvel.</p>
            </div>
            <div className="space-y-1.5">
              <label className="text-xs font-bold text-gray-400 uppercase">Status</label>
              <select value={formData.status} onChange={e => setFormData({...formData, status: e.target.value as PropertyStatus})} className="w-full px-5 py-4 bg-gray-50 border-none rounded-2xl appearance-none font-medium">
                {['Disponível', 'Reservado', 'Vendido', 'Locação'].map(s => <option key={s} value={s}>{s}</option>)}
              </select>
            </div>
            <ConstructionCompanySelect
              userId={user?.id ?? broker?.id}
              agencyId={broker?.agencyId}
              visibility={formData.visibilidade}
              value={formData.construtoraId}
              onChange={construtoraId => setFormData(prev => ({...prev, construtoraId}))}
            />
          </div>
        </section>

        <section className="space-y-6">
          <h3 className="text-lg font-bold text-gray-900 flex items-center gap-2 border-b pb-4"><MapPin size={20} className="text-rose-500" /> Localização</h3>
          <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
            <div className="md:col-span-2 space-y-1.5">
              <label className="text-xs font-bold text-gray-400 uppercase">Endereço</label>
              <input type="text" value={formData.endereco} onChange={e => setFormData({...formData, endereco: e.target.value})} className="w-full px-5 py-4 bg-gray-50 border-none rounded-2xl font-medium" />
            </div>
            <div className="space-y-1.5">
              <label className="text-xs font-bold text-gray-400 uppercase">Estado</label>
              <select value={formData.estado} onChange={e => setFormData({...formData, estado: e.target.value})} className="w-full px-5 py-4 bg-gray-50 border-none rounded-2xl appearance-none font-medium">
                {ESTADOS.map(uf => <option key={uf} value={uf}>{uf}</option>)}
              </select>
            </div>
            <div className="space-y-1.5">
              <label className="text-xs font-bold text-gray-400 uppercase">Cidade</label>
              <input type="text" value={formData.cidade} onChange={e => setFormData({...formData, cidade: e.target.value})} className="w-full px-5 py-4 bg-gray-50 border-none rounded-2xl font-medium" />
            </div>
            <div className="md:col-span-2 space-y-1.5">
              <label className="text-xs font-bold text-gray-400 uppercase">Bairro</label>
              <input type="text" value={formData.bairro} onChange={e => setFormData({...formData, bairro: e.target.value})} className="w-full px-5 py-4 bg-gray-50 border-none rounded-2xl font-medium" />
            </div>
            <div className="md:col-span-2 space-y-1.5">
              <label className="text-xs font-bold text-gray-400 uppercase">Link de Localização do Google Maps</label>
              <input type="text" value={formData.googleMapsUrl} onChange={e => setFormData({...formData, googleMapsUrl: e.target.value})} placeholder="https://goo.gl/maps/... ou link de compartilhamento" className="w-full px-5 py-4 bg-gray-50 border-none rounded-2xl font-medium focus:ring-2 focus:ring-secondary/20 outline-none" />
            </div>
          </div>
        </section>

        <section className="space-y-6">
          <h3 className="text-lg font-bold text-gray-900 flex items-center gap-2 border-b pb-4"><Camera size={20} className="text-blue-500" /> Fotos do Imóvel</h3>
          
          <div 
            onClick={() => fileInputRef.current?.click()}
            className="border-2 border-dashed border-gray-200 rounded-3xl p-12 flex flex-col items-center justify-center text-center hover:border-secondary/30 transition-all cursor-pointer group bg-gray-50/50"
          >
            <input 
              type="file" 
              ref={fileInputRef} 
              onChange={handleFileUpload} 
              multiple 
              accept="image/*" 
              className="hidden" 
            />
            <div className="w-16 h-16 bg-white rounded-2xl flex items-center justify-center text-gray-400 group-hover:text-secondary group-hover:scale-110 transition-all mb-4 shadow-sm">
              {isUploading ? <Loader2 className="animate-spin" size={32} /> : <Plus size={32} />}
            </div>
            <h4 className="font-bold text-gray-900">Adicionar Fotos</h4>
            <p className="text-sm text-gray-500 mt-1">Selecione várias imagens de uma vez.</p>
          </div>

          {formData.fotos.length > 0 && (
            <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 gap-4">
              {formData.fotos.map((url, index) => (
                <div key={index} className="relative aspect-square rounded-2xl overflow-hidden group border border-gray-100">
                  <PrivateImage src={url} className="w-full h-full object-cover" alt="" />
                  <div className="absolute inset-0 bg-black/40 opacity-0 group-hover:opacity-100 transition-opacity flex items-center justify-center gap-2">
                    <button 
                      type="button"
                      onClick={() => setFormData({...formData, fotoPrincipal: url})}
                      className={cn(
                        "p-2 rounded-lg transition-all",
                        formData.fotoPrincipal === url ? "bg-emerald-500 text-white" : "bg-white text-gray-700 hover:bg-emerald-50"
                      )}
                      title="Definir como principal"
                    >
                      <ImageIcon size={16} />
                    </button>
                    <button 
                      type="button"
                      onClick={() => removePhoto(url)}
                      className="p-2 bg-white text-rose-500 rounded-lg hover:bg-rose-50 transition-all"
                      title="Remover foto"
                    >
                      <X size={16} />
                    </button>
                  </div>
                  {formData.fotoPrincipal === url && (
                    <div className="absolute top-2 left-2 px-2 py-0.5 bg-emerald-500 text-white text-[8px] font-black uppercase rounded shadow-sm">
                      Principal
                    </div>
                  )}
                </div>
              ))}
            </div>
          )}
        </section>

        <section className="space-y-6">
          <h3 className="text-lg font-bold text-gray-900 flex items-center gap-2 border-b pb-4"><Maximize2 size={20} className="text-emerald-500" /> Características</h3>
          <div className="grid grid-cols-1 md:grid-cols-3 gap-8">
            <div className="space-y-3">
              <label className="text-xs font-bold text-gray-400 uppercase">Sol</label>
              <div className="flex gap-2">
                {['Manhã', 'Tarde'].map(s => (
                  <button key={s} type="button" onClick={() => setFormData({...formData, sol: formData.sol === s ? '' : s as any})} className={cn("flex-1 py-3 rounded-xl text-xs font-bold border transition-all", formData.sol === s ? "bg-secondary text-white border-secondary" : "bg-gray-50 text-gray-500 border-transparent")}>{s}</button>
                ))}
              </div>
            </div>
            <div className="space-y-3">
              <label className="text-xs font-bold text-gray-400 uppercase">Andar</label>
              <input type="number" value={formData.andar} onChange={e => setFormData({...formData, andar: e.target.value})} className="w-full px-5 py-3 bg-gray-50 border-none rounded-xl text-xs font-bold" />
            </div>
            <div className="space-y-3">
              <label className="text-xs font-bold text-gray-400 uppercase">Posição</label>
              <div className="flex gap-2">
                {['Térreo', 'Cobertura'].map(l => (
                  <button key={l} type="button" onClick={() => setFormData({...formData, lazerLocalizacao: formData.lazerLocalizacao === l ? '' : l as any})} className={cn("flex-1 py-3 rounded-xl text-xs font-bold border transition-all", formData.lazerLocalizacao === l ? "bg-secondary text-white border-secondary" : "bg-gray-50 text-gray-500 border-transparent")}>{l}</button>
                ))}
              </div>
            </div>
          </div>
          <div className="space-y-4">
            <label className="text-xs font-bold text-gray-400 uppercase">Comodidades</label>
            <div className="grid grid-cols-2 md:grid-cols-3 gap-3">
              {CARACTERISTICAS_OPCOES.map(item => (
                <button key={item} type="button" onClick={() => toggleCaracteristica(item)} className={cn("px-4 py-3 rounded-xl text-xs font-bold transition-all border text-left", formData.caracteristicas.includes(item) ? "bg-secondary/10 border-secondary text-secondary" : "bg-gray-50 border-transparent text-gray-500 hover:bg-gray-100")}>{item}</button>
              ))}
            </div>
          </div>
        </section>
      </div>
    </div>
  );
}

