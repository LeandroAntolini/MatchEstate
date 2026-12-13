import { PrivateImage } from '../components/PrivateImage';
"use client";

import React, { useState, useEffect, useRef } from 'react';
import { 
  Home, 
  MapPin, 
  Maximize2, 
  DollarSign, 
  Shield, 
  Zap, 
  Users,
  Lock,
  Camera,
  Loader2,
  Layers,
  Sun,
  ChevronLeft,
  Plus,
  X,
  Image as ImageIcon
} from 'lucide-react';
import { useNavigate } from 'react-router-dom';
import { cn } from '../lib/utils';
import { useAppStore } from '../store';
import { supabase } from '../integrations/supabase/client';
import { PropertyType, PropertyStatus } from '../types';
import { compressImage } from '../lib/image';
import { savePropertyWithPhotos } from '../lib/property-media';
import { ConstructionCompanySelect } from '../components/ConstructionCompanySelect';
import toast from 'react-hot-toast';

const ESTADOS = [
  'AC', 'AL', 'AP', 'AM', 'BA', 'CE', 'DF', 'ES', 'GO', 'MA', 'MT', 'MS', 'MG', 'PA', 'PB', 'PR', 'PE', 'PI', 'RJ', 'RN', 'RS', 'RO', 'RR', 'SC', 'SP', 'SE', 'TO'
];

const CARACTERISTICAS_OPCOES = [
  'Piscina', 'Academia', 'Churrasqueira', 'Salão de Festas', 'Sauna', 'Playground', 
  'Portaria 24h', 'Elevador', 'Varanda Gourmet', 'Suíte Master', 'Closet', 'Ar Condicionado'
];

export default function NovoImovel() {
  const navigate = useNavigate();
  const { user } = useAppStore();
  const [step, setStep] = useState(1);
  const [isSaving, setIsSaving] = useState(false);
  const [isUploading, setIsUploading] = useState(false);
  const fileInputRef = useRef<HTMLInputElement>(null);
  const [requiredErrors, setRequiredErrors] = useState({ titulo: '', preco: '' });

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

  useEffect(() => {
    if (user) {
      setFormData(prev => ({
        ...prev,
        estado: prev.estado || user.estado || 'ES',
        cidade: prev.cidade || user.cidade || ''
      }));
    }
  }, [user]);

  const maskCurrency = (v: string) => {
    const n = v.replace(/\D/g, '');
    if (!n) return '';
    return new Intl.NumberFormat('pt-BR', { style: 'currency', currency: 'BRL' }).format(parseFloat(n) / 100);
  };

  const toggleCaracteristica = (item: string) => {
    setFormData(prev => ({
      ...prev,
      caracteristicas: prev.caracteristicas.includes(item)
        ? prev.caracteristicas.filter(i => i !== item)
        : [...prev.caracteristicas, item]
    }));
  };

  const handleFileUpload = async (event: React.ChangeEvent<HTMLInputElement>) => {
    const files = event.target.files;
    if (!files || files.length === 0 || !user) return;

    setIsUploading(true);
    const newPhotos: string[] = [];

    try {
      for (let i = 0; i < files.length; i++) {
        const file = files[i];
        
        // Compacta a imagem localmente e gera Base64 otimizado e leve (menos de 80KB)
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
      console.error("Upload error:", error);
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

  const validateBasicFields = () => {
    const priceValue = Number(formData.preco.replace(/\D/g, '')) / 100;
    const errors = {
      titulo: formData.titulo.trim() ? '' : 'Informe o título do imóvel.',
      preco: priceValue > 0 ? '' : 'Informe um preço maior que zero.',
    };
    setRequiredErrors(errors);
    return !errors.titulo && !errors.preco;
  };

  const handleNext = () => {
    if (step === 1 && !validateBasicFields()) return;
    if (step < 5) setStep(current => current + 1);
    else void handleSave();
  };

  const handleSave = async () => {
    if (!validateBasicFields()) {
      setStep(1);
      return;
    }

    setIsSaving(true);
    try {
      const precoClean = parseFloat(formData.preco.replace(/\D/g, '')) / 100;

      await savePropertyWithPhotos({ values: {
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
          corretor_id: user?.id,
          origem: 'Interno'

        }, photos: formData.fotos, main: formData.fotoPrincipal });

      toast.success('Imóvel cadastrado!');
      navigate('/imoveis');
    } catch (error: any) {
      toast.error('Erro ao salvar: ' + error.message);
      if (error.propertyId) navigate('/imoveis/editar/' + error.propertyId);
    } finally {
      setIsSaving(false);
    }
  };

  return (
    <div className="max-w-4xl mx-auto space-y-8 animate-in fade-in slide-in-from-bottom-4 duration-700">
      <div className="flex items-center justify-between">
        <button onClick={() => navigate('/imoveis')} className="flex items-center gap-2 text-gray-500 hover:text-gray-700 font-bold">
          <ChevronLeft size={20} /> Voltar
        </button>
        <span className="text-xs font-bold text-gray-400 uppercase tracking-widest">Passo {step} de 5</span>
      </div>

      <div className="bg-white rounded-[40px] border border-gray-100 shadow-xl overflow-hidden">
        {step === 1 && (
          <div className="p-8 space-y-8">
            <h3 className="text-lg font-bold text-gray-900 flex items-center gap-2"><Home size={20} className="text-secondary" /> Dados Básicos</h3>
            <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
              <div className="md:col-span-2 space-y-1.5">
                <label className="text-xs font-bold text-gray-400 uppercase">Título do Anúncio</label>
                <input type="text" required aria-invalid={!!requiredErrors.titulo} aria-describedby={requiredErrors.titulo ? 'property-title-error' : undefined} value={formData.titulo} onChange={e => { setFormData({...formData, titulo: e.target.value}); if (e.target.value.trim()) setRequiredErrors(current => ({ ...current, titulo: '' })); }} className={cn("w-full px-5 py-4 bg-gray-50 border-none rounded-2xl focus:ring-2 focus:ring-secondary/20 outline-none font-medium", requiredErrors.titulo && "ring-2 ring-red-500")} />
                {requiredErrors.titulo && <p id="property-title-error" role="alert" className="text-xs font-medium text-red-700">{requiredErrors.titulo}</p>}
              </div>
              <div className="space-y-1.5">
                <label className="text-xs font-bold text-gray-400 uppercase">Unidade / Torre</label>
                <input type="text" value={formData.unidade} onChange={e => setFormData({...formData, unidade: e.target.value})} placeholder="Ex: Apt 402, Torre B" className="w-full px-5 py-4 bg-gray-50 border-none rounded-2xl focus:ring-2 focus:ring-secondary/20 outline-none font-medium" />
              </div>
              <div className="space-y-1.5">
                <label className="text-xs font-bold text-gray-400 uppercase">Tipo</label>
                <select value={formData.tipo} onChange={e => setFormData({...formData, tipo: e.target.value as PropertyType})} className="w-full px-5 py-4 bg-gray-50 border-none rounded-2xl appearance-none font-medium">
                  {['Apartamento', 'Casa', 'Terreno', 'Comercial', 'Cobertura', 'Flat'].map(t => <option key={t} value={t}>{t}</option>)}
                </select>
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
                  <input type="text" required inputMode="numeric" aria-invalid={!!requiredErrors.preco} aria-describedby={requiredErrors.preco ? 'property-price-error' : undefined} value={formData.preco} onChange={e => { const value = maskCurrency(e.target.value); setFormData({...formData, preco: value}); if (Number(value.replace(/\D/g, '')) > 0) setRequiredErrors(current => ({ ...current, preco: '' })); }} placeholder="R$ 0,00" className={cn("w-full pl-12 pr-5 py-4 bg-gray-50 border-none rounded-2xl focus:ring-2 focus:ring-secondary/20 outline-none font-medium", requiredErrors.preco && "ring-2 ring-red-500")} />
                </div>
                {requiredErrors.preco && <p id="property-price-error" role="alert" className="text-xs font-medium text-red-700">{requiredErrors.preco}</p>}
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
            </div>
          </div>
        )}

        {step === 2 && (
          <div className="p-8 space-y-8">
            <h3 className="text-lg font-bold text-gray-900 flex items-center gap-2"><MapPin size={20} className="text-rose-500" /> Localização</h3>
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
          </div>
        )}

        {step === 3 && (
          <div className="p-8 space-y-10">
            <h3 className="text-lg font-bold text-gray-900 flex items-center gap-2"><Maximize2 size={20} className="text-emerald-500" /> Características e Lazer</h3>
            
            <div className="grid grid-cols-2 md:grid-cols-4 gap-4">
              <div className="space-y-1.5">
                <label className="text-xs font-bold text-gray-400 uppercase">Quartos</label>
                <input type="number" value={formData.quartos} onChange={e => setFormData({...formData, quartos: e.target.value})} className="w-full px-5 py-4 bg-gray-50 border-none rounded-2xl font-medium" />
              </div>
              <div className="space-y-1.5">
                <label className="text-xs font-bold text-gray-400 uppercase">Suítes</label>
                <input type="number" value={formData.suites} onChange={e => setFormData({...formData, suites: e.target.value})} className="w-full px-5 py-4 bg-gray-50 border-none rounded-2xl font-medium" />
              </div>
              <div className="space-y-1.5">
                <label className="text-xs font-bold text-gray-400 uppercase">Vagas</label>
                <input type="number" value={formData.vagas} onChange={e => setFormData({...formData, vagas: e.target.value})} className="w-full px-5 py-4 bg-gray-50 border-none rounded-2xl font-medium" />
              </div>
              <div className="space-y-1.5">
                <label className="text-xs font-bold text-gray-400 uppercase">Área (m²)</label>
                <input type="number" value={formData.areaUtil} onChange={e => setFormData({...formData, areaUtil: e.target.value})} className="w-full px-5 py-4 bg-gray-50 border-none rounded-2xl font-medium" />
              </div>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-3 gap-8 pt-6 border-t border-gray-50">
              <div className="space-y-3">
                <label className="text-xs font-bold text-gray-400 uppercase flex items-center gap-2"><Sun size={14} /> Sol</label>
                <div className="flex gap-2">
                  {['Manhã', 'Tarde'].map(s => (
                    <button key={s} type="button" onClick={() => setFormData({...formData, sol: formData.sol === s ? '' : s as any})} className={cn("flex-1 py-3 rounded-xl text-xs font-bold border transition-all", formData.sol === s ? "bg-secondary text-white border-secondary" : "bg-gray-50 text-gray-500 border-transparent")}>{s}</button>
                  ))}
                </div>
              </div>
              <div className="space-y-3">
                <label className="text-xs font-bold text-gray-400 uppercase flex items-center gap-2"><Layers size={14} /> Andar</label>
                <input type="number" value={formData.andar} onChange={e => setFormData({...formData, andar: e.target.value})} placeholder="Nº do andar" className="w-full px-5 py-3 bg-gray-50 border-none rounded-xl text-xs font-bold" />
              </div>
              <div className="space-y-3">
                <label className="text-xs font-bold text-gray-400 uppercase flex items-center gap-2"><Maximize2 size={14} /> Posição</label>
                <div className="flex gap-2">
                  {['Térreo', 'Cobertura'].map(l => (
                    <button key={l} type="button" onClick={() => setFormData({...formData, lazerLocalizacao: formData.lazerLocalizacao === l ? '' : l as any})} className={cn("flex-1 py-3 rounded-xl text-xs font-bold border transition-all", formData.lazerLocalizacao === l ? "bg-secondary text-white border-secondary" : "bg-gray-50 text-gray-500 border-transparent")}>{l}</button>
                  ))}
                </div>
              </div>
            </div>

            <div className="space-y-4">
              <label className="text-xs font-bold text-gray-400 uppercase">Características e Comodidades</label>
              <div className="grid grid-cols-2 md:grid-cols-3 gap-3">
                {CARACTERISTICAS_OPCOES.map(item => (
                  <button key={item} type="button" onClick={() => toggleCaracteristica(item)} className={cn("px-4 py-3 rounded-xl text-xs font-bold transition-all border text-left", formData.caracteristicas.includes(item) ? "bg-secondary/10 border-secondary text-secondary" : "bg-gray-50 border-transparent text-gray-500 hover:bg-gray-100")}>{item}</button>
                ))}
              </div>
            </div>
          </div>
        )}

        {step === 4 && (
          <div className="p-8 space-y-8">
            <h3 className="text-lg font-bold text-gray-900 flex items-center gap-2"><Camera size={20} className="text-blue-500" /> Fotos do Imóvel</h3>
            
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
          </div>
        )}

        {step === 5 && (
          <div className="p-8 space-y-8">
            <h3 className="text-lg font-bold text-gray-900 flex items-center gap-2"><Shield size={20} className="text-indigo-600" /> Privacidade</h3>
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              <button onClick={() => setFormData(prev => ({...prev, visibilidade: 'Agencia', construtoraId: ''}))} className={cn("p-6 rounded-3xl border-2 text-left transition-all", formData.visibilidade === 'Agencia' ? "border-secondary bg-secondary/5" : "border-gray-100")}>
                <Users size={20} className="mb-2 text-secondary" />
                <p className="font-bold text-gray-900">Agência</p>
                <p className="text-xs text-gray-500 mt-1">Visível para todos os corretores da agência.</p>
              </button>
              <button onClick={() => setFormData(prev => ({...prev, visibilidade: 'Privado', construtoraId: ''}))} className={cn("p-6 rounded-3xl border-2 text-left transition-all", formData.visibilidade === 'Privado' ? "border-secondary bg-secondary/5" : "border-gray-100")}>
                <Lock size={20} className="mb-2 text-secondary" />
                <p className="font-bold text-gray-900">Privado</p>
                <p className="text-xs text-gray-500 mt-1">Apenas você pode ver este imóvel.</p>
              </button>
            </div>
            <ConstructionCompanySelect
              userId={user?.id}
              agencyId={user?.agencyId}
              visibility={formData.visibilidade}
              value={formData.construtoraId}
              onChange={construtoraId => setFormData(prev => ({...prev, construtoraId}))}
            />
            <div className="p-6 bg-amber-50 rounded-3xl border border-amber-100 flex items-center justify-between">
              <div className="flex items-center gap-3">
                <Zap size={20} className="text-amber-500 fill-amber-500" />
                <div>
                  <h3 className="font-bold text-gray-900">Match Automático</h3>
                  <p className="text-xs text-gray-500">Permitir que o sistema sugira este imóvel para clientes compatíveis.</p>
                </div>
              </div>
              <button onClick={() => setFormData({...formData, permitirMatch: !formData.permitirMatch})} className={cn("w-12 h-6 rounded-full relative transition-all", formData.permitirMatch ? "bg-amber-500" : "bg-gray-200")}>
                <div className={cn("absolute top-1 w-4 h-4 bg-white rounded-full transition-all", formData.permitirMatch ? "left-7" : "left-1")} />
              </button>
            </div>
          </div>
        )}

        <div className="p-8 bg-gray-50 border-t border-gray-100 flex items-center justify-between">
          <button onClick={() => step > 1 ? setStep(s => s - 1) : navigate('/imoveis')} className="px-6 py-3 bg-white border border-gray-200 text-gray-700 rounded-2xl font-bold text-sm">Voltar</button>
          <button onClick={handleNext} disabled={isSaving || isUploading} className="px-8 py-3 bg-secondary text-white rounded-2xl font-bold text-sm flex items-center gap-2">
            {isSaving ? <Loader2 className="animate-spin" size={18} /> : (step < 5 ? 'Próximo' : 'Finalizar')}
          </button>
        </div>
      </div>
    </div>
  );
}
