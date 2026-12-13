import { DuplicateClientNotice } from '../components/DuplicateClientNotice';
import { confirmDuplicateClient } from '../lib/client-attendance';
import { useUnsavedChanges } from '../hooks/useUnsavedChanges';
"use client";

import React, { useState, useEffect } from 'react';
import { useParams, useNavigate } from 'react-router-dom';
import { useQueryClient } from '@tanstack/react-query';
import { supabase } from '../integrations/supabase/client';
import { 
  ChevronLeft, 
  Save, 
  Loader2,
  Lock,
  Users,
  Zap,
  DollarSign,
  Globe,
  Tag,
  Check,
  Sun,
  Layers,
  Dribbble
} from 'lucide-react';
import { cn } from '../lib/utils';
import { maskBrazilianPhoneInput } from '../lib/utils';
import toast from 'react-hot-toast';
import { FunnelStage } from '../types';
import { normalizeWhatsAppNumber } from '../lib/simple-client';

const FUNNEL_STAGES: FunnelStage[] = [
  'Novo Lead', 
  'Em Atendimento', 
  'Visita Agendada', 
  'Proposta Enviada', 
  'Aguardando Resposta', 
  'Assinando Contrato', 
  'Finalizando Compra', 
  'Venda Concluída', 
  'Perdido / Arquivado'
];

const CARACTERISTICAS_OPCOES = [
  'Piscina', 'Academia', 'Churrasqueira', 'Salão de Festas', 'Sauna', 'Playground', 
  'Portaria 24h', 'Elevador', 'Varanda Gourmet', 'Suíte Master', 'Closet', 'Ar Condicionado'
];

export default function EditarCliente() {
  const { id } = useParams();
  const navigate = useNavigate();
  const cache = useQueryClient();
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [originalForm, setOriginalForm] = useState('');
  
  const [formData, setFormData] = useState({
    nome: '',
    telefone: '',
    email: '',
    instagramHandle: '',
    instagramPostUrl: '',
    origem: 'Direto',
    campanha: '',
    funnelStage: 'Novo Lead' as FunnelStage,
    tipoImovel: '',
    finalidade: '',
    orcamentoMax: '',
    bairros: '',
    cidade: '',
    visibilidade: 'Agencia' as 'Privado' | 'Agencia',
    permitirMatch: true,
    quartosMin: '0',
    vagasMin: '0',
    sol: 'Indiferente',
    andar: 'Indiferente',
    lazerLocalizacao: 'Indiferente',
    caracteristicas: [] as string[]
  });

  const markSaved = useUnsavedChanges(!loading && !!originalForm && JSON.stringify(formData) !== originalForm, saving);

  const maskCurrency = (v: string) => {
    const n = v.replace(/\D/g, '');
    if (!n) return '';
    return new Intl.NumberFormat('pt-BR', { style: 'currency', currency: 'BRL' }).format(parseFloat(n) / 100);
  };

  useEffect(() => {
    async function loadClient() {
      const { data, error } = await supabase
        .from('clients')
        .select('*')
        .eq('id', id)
        .single();
      
      if (error) {
        toast.error('Erro ao carregar cliente');
        navigate('/clientes');
        return;
      }

      const perfil = data.perfil_interesse || {};

      const loadedForm = {
        nome: data.nome,
        telefone: data.telefone || '',
        email: data.email || '',
        instagramHandle: data.instagram_handle || '',
        instagramPostUrl: data.instagram_post_url || '',
        origem: data.origem || 'Direto',
        campanha: data.campanha || '',
        funnelStage: data.funnel_stage || 'Novo Lead',
        tipoImovel: perfil.tipos?.[0] || '',
        finalidade: perfil.finalidade?.[0] || '',
        orcamentoMax: maskCurrency((perfil.orcamentoMax * 100).toString() || '0'),
        bairros: perfil.bairros?.join(', ') || '',
        cidade: perfil.cidade || '',
        visibilidade: data.visibilidade || 'Agencia',
        permitirMatch: data.permitir_match ?? true,
        quartosMin: perfil.quartosMin?.toString() || '0',
        vagasMin: perfil.vagasMin?.toString() || '0',
        sol: perfil.sol || 'Indiferente',
        andar: perfil.andar || 'Indiferente',
        lazerLocalizacao: perfil.lazerLocalizacao || 'Indiferente',
        caracteristicas: perfil.caracteristicas || []
      };
      setFormData(loadedForm);
      setOriginalForm(JSON.stringify(loadedForm));
      setLoading(false);
    }
    loadClient();
  }, [id, navigate]);

  const toggleCaracteristica = (item: string) => {
    setFormData(prev => ({
      ...prev,
      caracteristicas: prev.caracteristicas.includes(item)
        ? prev.caracteristicas.filter(i => i !== item)
        : [...prev.caracteristicas, item]
    }));
  };

  const handleSave = async () => {
    if (saving) return;
    const normalizedPhone = normalizeWhatsAppNumber(formData.telefone);
    if (!normalizedPhone) { toast.error('Informe um WhatsApp válido com DDD.'); return; }
    const instagramHandle = formData.instagramHandle.trim().replace(/^@+/, '');
    const instagramPostUrl = formData.instagramPostUrl.trim();
    if (instagramHandle && !/^[a-zA-Z0-9._]{1,30}$/.test(instagramHandle)) { toast.error('Confira o @ do Instagram.'); return; }
    if (instagramPostUrl && (!/^https?:\/\//i.test(instagramPostUrl) || instagramPostUrl.length > 2000)) { toast.error('Informe um link válido do post ou reel.'); return; }
    setSaving(true);
    try {
      if (!await confirmDuplicateClient(normalizedPhone, formData.email, id)) return;
      const orcamentoClean = parseFloat(formData.orcamentoMax.replace(/\D/g, '')) / 100;
      
      const { data: currentClient } = await supabase.from('clients').select('perfil_interesse').eq('id', id).single();
      
      const updates = {
        nome: formData.nome,
        telefone: normalizedPhone,
        email: formData.email,
        instagram_handle: instagramHandle || null,
        instagram_post_url: instagramPostUrl || null,
        origem: formData.origem,
        campanha: formData.campanha,
        funnel_stage: formData.funnelStage,
        visibilidade: formData.visibilidade,
        permitir_match: formData.permitirMatch,
        perfil_interesse: {
          ...(currentClient?.perfil_interesse || {}),
          tipos: formData.tipoImovel ? [formData.tipoImovel] : [],
          finalidade: formData.finalidade ? [formData.finalidade] : [],
          orcamentoMax: orcamentoClean || 0,
          bairros: formData.bairros.split(',').map(b => b.trim()).filter(b => b),
          cidade: formData.cidade.trim(),
          quartosMin: parseInt(formData.quartosMin),
          vagasMin: parseInt(formData.vagasMin),
          sol: formData.sol,
          andar: formData.andar,
          lazerLocalizacao: formData.lazerLocalizacao,
          caracteristicas: formData.caracteristicas
        }
      };

      const { error } = await supabase
        .from('clients')
        .update(updates)
        .eq('id', id).select('id').single();

      if (error) throw error;
      markSaved();
      await cache.invalidateQueries({ queryKey: ['clients'] });
      await cache.invalidateQueries({ queryKey: ['client', id] });
      await cache.invalidateQueries({ queryKey: ['client_followup', id] });
      await cache.invalidateQueries({ queryKey: ['my_day'] });
      await cache.invalidateQueries({ queryKey: ['dashboard_indicators'] });
      toast.success('Cliente atualizado!');
      navigate('/clientes');
    } catch (e: any) {
      toast.error(e.message);
    } finally {
      setSaving(false);
    }
  };

  if (loading) return (
    <div className="flex items-center justify-center min-h-[400px]">
      <Loader2 className="animate-spin text-secondary" size={32} />
    </div>
  );

  return (
    <fieldset disabled={saving} className="min-w-0 max-w-4xl mx-auto space-y-8 animate-in fade-in slide-in-from-bottom-4 duration-700 pb-20">
      <DuplicateClientNotice phone={formData.telefone} email={formData.email} excludeId={id} />
      <div className="flex items-center justify-between">
        <button onClick={() => navigate('/clientes')} className="flex items-center gap-2 text-gray-500 font-bold">
          <ChevronLeft size={20} /> Voltar
        </button>
        <h1 className="text-2xl font-bold text-gray-900">Editar Cliente</h1>
        <button 
          onClick={handleSave} 
          disabled={saving}
          className="flex items-center gap-2 px-6 py-2.5 bg-secondary text-white rounded-xl font-bold disabled:opacity-50"
        >
          {saving ? <Loader2 className="animate-spin" size={18} /> : <Save size={18} />}
          Salvar Alterações
        </button>
      </div>

      <div className="bg-white rounded-[32px] border border-gray-100 shadow-sm p-8 space-y-8">
        <section className="space-y-6">
          <h3 className="text-lg font-bold text-gray-900 border-b pb-2">Dados Pessoais e Status</h3>
          <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
            <div className="space-y-1.5">
              <label className="text-xs font-bold text-gray-400 uppercase">Nome</label>
              <input type="text" value={formData.nome} onChange={e => setFormData({...formData, nome: e.target.value})} className="w-full bg-gray-50 border-none rounded-2xl px-5 py-4 font-medium focus:ring-2 focus:ring-secondary/20 outline-none" />
            </div>
            <div className="space-y-1.5">
              <label className="text-xs font-bold text-gray-400 uppercase">Status de Atendimento</label>
              <select 
                value={formData.funnelStage} 
                onChange={e => setFormData({...formData, funnelStage: e.target.value as FunnelStage})} 
                className="w-full bg-gray-50 border-none rounded-2xl px-5 py-4 font-medium appearance-none"
              >
                {FUNNEL_STAGES.map(stage => (
                  <option key={stage} value={stage}>{stage}</option>
                ))}
              </select>
            </div>
          </div>
          <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
            <div className="space-y-1.5">
              <label className="text-xs font-bold text-gray-400 uppercase">WhatsApp</label>
              <input type="tel" inputMode="tel" autoComplete="tel" value={formData.telefone} onChange={e => setFormData({...formData, telefone: maskBrazilianPhoneInput(e.target.value)})} className="w-full bg-gray-50 border-none rounded-2xl px-5 py-4 font-medium focus:ring-2 focus:ring-secondary/20 outline-none" />
            </div>
            <div className="space-y-1.5">
              <label className="text-xs font-bold text-gray-400 uppercase">E-mail</label>
              <input type="email" value={formData.email} onChange={e => setFormData({...formData, email: e.target.value})} className="w-full bg-gray-50 border-none rounded-2xl px-5 py-4 font-medium focus:ring-2 focus:ring-secondary/20 outline-none" />
            </div>
          </div>
          <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
            <div className="space-y-1.5"><label className="text-xs font-bold text-gray-400 uppercase">@ do Instagram</label><input type="text" maxLength={80} value={formData.instagramHandle} onChange={e => setFormData({...formData, instagramHandle: e.target.value})} placeholder="@usuario" className="w-full bg-gray-50 border-none rounded-2xl px-5 py-4 font-medium" /></div>
            <div className="space-y-1.5"><label className="text-xs font-bold text-gray-400 uppercase">Link do post/reel de origem</label><input type="url" maxLength={2000} value={formData.instagramPostUrl} onChange={e => setFormData({...formData, instagramPostUrl: e.target.value})} placeholder="https://www.instagram.com/reel/..." className="w-full bg-gray-50 border-none rounded-2xl px-5 py-4 font-medium" /></div>
          </div>
          <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
            <div className="space-y-1.5">
              <label className="text-xs font-bold text-gray-400 uppercase">Origem</label>
              <select value={formData.origem} onChange={e => setFormData({...formData, origem: e.target.value})} className="w-full bg-gray-50 border-none rounded-2xl px-5 py-4 font-medium appearance-none">
                <option>Direto</option><option>Instagram</option><option>Facebook</option><option>Google</option><option>Indicação</option><option>Portal</option><option>Imobiliária</option><option>WhatsApp</option><option>LandingPage</option><option>Placa</option><option>TikTok</option>
              </select>
            </div>
            <div className="space-y-1.5">
              <label className="text-xs font-bold text-gray-400 uppercase">Campanha / Detalhe</label>
              <input type="text" value={formData.campanha} onChange={e => setFormData({...formData, campanha: e.target.value})} className="w-full bg-gray-50 border-none rounded-2xl px-5 py-4 font-medium" />
            </div>
          </div>
        </section>

        <section className="space-y-6">
          <h3 className="text-lg font-bold text-gray-900 border-b pb-2">Perfil de Interesse</h3>
          <div className="grid grid-cols-1 md:grid-cols-4 gap-6">
            <div className="space-y-1.5">
              <label className="text-xs font-bold text-gray-400 uppercase">Finalidade</label>
              <div className="relative">
                <Tag className="absolute left-4 top-1/2 -translate-y-1/2 text-gray-400" size={14} />
                <select value={formData.finalidade} onChange={e => setFormData({...formData, finalidade: e.target.value})} className="w-full bg-gray-50 border-none rounded-2xl pl-10 pr-5 py-4 font-medium appearance-none">
                  <option value="">Ainda não informada</option><option value="Comprar">Comprar</option>
                  <option value="Alugar">Alugar</option>
                </select>
              </div>
            </div>
            <div className="space-y-1.5">
              <label className="text-xs font-bold text-gray-400 uppercase">Tipo</label>
              <select value={formData.tipoImovel} onChange={e => setFormData({...formData, tipoImovel: e.target.value})} className="w-full bg-gray-50 border-none rounded-2xl px-5 py-4 font-medium appearance-none">
                <option value="">Ainda não informado</option><option>Apartamento</option><option>Casa</option><option>Cobertura</option><option>Terreno</option><option>Comercial</option><option>Galpão</option><option>Flat</option>
              </select>
            </div>
            <div className="space-y-1.5">
              <label className="text-xs font-bold text-gray-400 uppercase">Orçamento Máximo</label>
              <div className="relative">
                <DollarSign className="absolute left-5 top-1/2 -translate-y-1/2 text-gray-400" size={16} />
                <input type="text" value={formData.orcamentoMax} onChange={e => setFormData({...formData, orcamentoMax: maskCurrency(e.target.value)})} className="w-full bg-gray-50 border-none rounded-2xl pl-12 pr-5 py-4 font-medium" />
              </div>
            </div>
            <div className="space-y-1.5">
              <label className="text-xs font-bold text-gray-400 uppercase">Bairros</label>
              <input type="text" value={formData.bairros} onChange={e => setFormData({...formData, bairros: e.target.value})} className="w-full bg-gray-50 border-none rounded-2xl px-5 py-4 font-medium" placeholder="Ex: Praia da Costa, Itapoã" />
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
            <div><label htmlFor="edit-client-city" className="text-sm font-semibold">Cidade de interesse</label><input id="edit-client-city" maxLength={160} value={formData.cidade} onChange={e => setFormData({...formData, cidade:e.target.value})} className="mt-1 w-full border rounded-lg px-3 py-2" /></div>
            <div><label htmlFor="edit-client-rooms" className="text-sm font-semibold">Quartos mínimos</label><select id="edit-client-rooms" value={formData.quartosMin} onChange={e => setFormData({...formData, quartosMin:e.target.value})} className="mt-1 w-full border rounded-lg px-3 py-2"><option value="0">Sem preferência</option>{[1,2,3,4,5].map(n=><option key={n} value={n}>{n}+</option>)}</select></div>
            <div><label htmlFor="edit-client-parking" className="text-sm font-semibold">Vagas mínimas</label><select id="edit-client-parking" value={formData.vagasMin} onChange={e => setFormData({...formData, vagasMin:e.target.value})} className="mt-1 w-full border rounded-lg px-3 py-2"><option value="0">Sem preferência</option>{[1,2,3,4].map(n=><option key={n} value={n}>{n}+</option>)}</select></div>
          </div>
          <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
            <div className="space-y-1.5">
              <label className="text-xs font-bold text-gray-400 uppercase">Sol</label>
              <div className="relative">
                <Sun className="absolute left-4 top-1/2 -translate-y-1/2 text-gray-400" size={16} />
                <select value={formData.sol} onChange={e => setFormData({...formData, sol: e.target.value})} className="w-full bg-gray-50 border-none rounded-2xl pl-10 pr-5 py-4 font-medium appearance-none">
                  <option>Indiferente</option>
                  <option>Manhã</option>
                  <option>Tarde</option>
                </select>
              </div>
            </div>
            <div className="space-y-1.5">
              <label className="text-xs font-bold text-gray-400 uppercase">Andar</label>
              <div className="relative">
                <Layers className="absolute left-4 top-1/2 -translate-y-1/2 text-gray-400" size={16} />
                <select value={formData.andar} onChange={e => setFormData({...formData, andar: e.target.value})} className="w-full bg-gray-50 border-none rounded-2xl pl-10 pr-5 py-4 font-medium appearance-none">
                  <option>Indiferente</option>
                  <option>Baixo</option>
                  <option>Médio</option>
                  <option>Alto</option>
                </select>
              </div>
            </div>
            <div className="space-y-1.5">
              <label className="text-xs font-bold text-gray-400 uppercase">Lazer</label>
              <div className="relative">
                <Dribbble className="absolute left-4 top-1/2 -translate-y-1/2 text-gray-400" size={16} />
                <select value={formData.lazerLocalizacao} onChange={e => setFormData({...formData, lazerLocalizacao: e.target.value})} className="w-full bg-gray-50 border-none rounded-2xl pl-10 pr-5 py-4 font-medium appearance-none">
                  <option>Indiferente</option>
                  <option>Térreo</option>
                  <option>Cobertura</option>
                </select>
              </div>
            </div>
          </div>

          <div className="space-y-4">
            <label className="text-xs font-bold text-gray-400 uppercase">Características Desejadas</label>
            <div className="grid grid-cols-2 sm:grid-cols-3 gap-3">
              {CARACTERISTICAS_OPCOES.map(item => (
                <button 
                  key={item}
                  type="button"
                  onClick={() => toggleCaracteristica(item)}
                  className={cn(
                    "px-4 py-3 rounded-xl text-xs font-bold transition-all border text-left",
                    formData.caracteristicas.includes(item) 
                      ? "bg-secondary/10 border-secondary text-secondary" 
                      : "bg-gray-50 border-transparent text-gray-500 hover:bg-gray-100"
                  )}
                >
                  {item}
                </button>
              ))}
            </div>
          </div>
        </section>

        <section className="space-y-6">
          <h3 className="text-lg font-bold text-gray-900 border-b pb-2">Privacidade</h3>
          <div className="flex gap-4">
            <button 
              type="button"
              onClick={() => setFormData({...formData, visibilidade: 'Privado'})}
              className={cn("flex-1 p-6 rounded-2xl border-2 text-left transition-all", formData.visibilidade === 'Privado' ? "border-primary bg-primary/5 shadow-md" : "border-gray-50")}
            >
              <Lock size={20} className={cn("mb-2", formData.visibilidade === 'Privado' ? "text-primary" : "text-gray-400")} />
              <p className="font-bold text-gray-900">Privado</p>
              <p className="text-xs text-gray-500 mt-1">Apenas você pode ver este cliente.</p>
            </button>
            <button 
              type="button"
              onClick={() => setFormData({...formData, visibilidade: 'Agencia'})}
              className={cn("flex-1 p-6 rounded-2xl border-2 text-left transition-all", formData.visibilidade === 'Agencia' ? "border-secondary bg-secondary/5 shadow-md" : "border-gray-50")}
            >
              <Users size={20} className={cn("mb-2", formData.visibilidade === 'Agencia' ? "text-secondary" : "text-gray-400")} />
              <p className="font-bold text-gray-900">Agência</p>
              <p className="text-xs text-gray-500 mt-1">Visível para toda a sua imobiliária.</p>
            </button>
          </div>
          
          <div className="p-6 bg-amber-50 rounded-3xl border border-amber-100 flex items-center justify-between">
            <div className="flex items-center gap-3">
              <Zap size={20} className="text-amber-500 fill-amber-500" />
              <div>
                <h3 className="font-bold text-gray-900">Permitir Match Automático</h3>
                <p className="text-xs text-gray-500">Exibir compatibilidade para outros corretores.</p>
              </div>
            </div>
            <button 
              type="button"
              onClick={() => setFormData({...formData, permitirMatch: !formData.permitirMatch})}
              className={cn("w-12 h-6 rounded-full relative transition-all", formData.permitirMatch ? "bg-amber-500" : "bg-gray-200")}
            >
              <div className={cn("absolute top-1 w-4 h-4 bg-white rounded-full transition-all", formData.permitirMatch ? "left-7" : "left-1")} />
            </button>
          </div>
        </section>
      </div>
    </fieldset>
  );
}
