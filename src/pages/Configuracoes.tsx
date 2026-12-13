"use client";

import React, { useState, useEffect, useRef } from 'react';
import { 
  User, 
  Save, 
  Camera, 
  Loader2, 
  Mail,
  Phone,
  MapPin,
  Shield,
  Settings,
  Bell,
  MessageSquare,
} from 'lucide-react';
import { useAppStore } from '../store';
import { supabase } from '../integrations/supabase/client';
import { useMutation } from '@tanstack/react-query';
import { cn } from '../lib/utils';
import { useAuth } from '../components/AuthProvider';
import toast from 'react-hot-toast';
import { Link, useSearchParams } from 'react-router-dom';
import { ClientMessageTemplates } from '../components/ClientMessageTemplates';

const ESTADOS = [
  'AC', 'AL', 'AP', 'AM', 'BA', 'CE', 'DF', 'ES', 'GO', 'MA', 'MT', 'MS', 'MG', 'PA', 'PB', 'PR', 'PE', 'PI', 'RJ', 'RN', 'RS', 'RO', 'RR', 'SC', 'SP', 'SE', 'TO'
];

export default function Configuracoes() {
  const [searchParams] = useSearchParams();
  const { user: storeUser } = useAppStore();
  const { user: authUser, refreshProfile } = useAuth();
  const fileInputRef = useRef<HTMLInputElement>(null);
  
  const [activeSection, setActiveSection] = useState('perfil');
  const [isSaving, setIsSaving] = useState(false);
  const [isUploading, setIsUploading] = useState(false);

  useEffect(() => {
    const requestedSection = searchParams.get('secao');
    if (requestedSection && ['perfil', 'matching', 'seguranca', 'notificacoes', 'mensagens'].includes(requestedSection)) {
      setActiveSection(requestedSection);
    }
  }, [searchParams]);

  const [formData, setFormData] = useState({
    nome: '',
    email: '',
    telefone: '',
    creci: '',
    agencyId: 'autonomo',
    estado: 'ES',
    cidade: ''
  });

  useEffect(() => {
    if (storeUser || authUser) {
      setFormData(prev => ({
        ...prev,
        nome: storeUser?.nome || prev.nome,
        email: storeUser?.email || authUser?.email || prev.email,
        telefone: storeUser?.telefone || prev.telefone,
        creci: storeUser?.creci || prev.creci,
        agencyId: storeUser?.agencyId || 'autonomo',
        estado: storeUser?.estado || prev.estado,
        cidade: storeUser?.cidade || prev.cidade
      }));
    }
  }, [storeUser, authUser]);

  const handleAvatarClick = () => fileInputRef.current?.click();

  const handleFileChange = async (event: React.ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0];
    if (!file || !authUser) return;
    if (!['image/jpeg', 'image/png', 'image/webp'].includes(file.type) || file.size > 5 * 1024 * 1024) { toast.error('Use JPG, PNG ou WebP de até 5 MB.'); return; }
    setIsUploading(true);
    try {
      const fileExt = file.name.split('.').pop();
      const fileName = `${authUser.id}-${Math.random()}.${fileExt}`;
      const filePath = `${authUser.id}/${crypto.randomUUID()}.${fileExt}`;
      const { error: uploadError } = await supabase.storage.from('avatars').upload(filePath, file);
      if (uploadError) throw uploadError;
      const { data: { publicUrl } } = supabase.storage.from('avatars').getPublicUrl(filePath);
      const { error: profileError } = await supabase.from('profiles').update({ avatar_url: publicUrl }).eq('id', authUser.id);
      if (profileError) throw profileError;
      await refreshProfile();
      toast.success('Foto atualizada!');
    } catch (error: any) {
      toast.error('Erro ao enviar foto.');
    } finally {
      setIsUploading(false);
    }
  };

  const saveMutation = useMutation({
    mutationFn: async () => {
      if (!authUser) return;
      setIsSaving(true);
      const { error } = await supabase.from('profiles').update({
        full_name: formData.nome,
        creci: formData.creci,
        telefone: formData.telefone,
        estado: formData.estado,
        cidade: formData.cidade,
        updated_at: new Date().toISOString()
      }).eq('id', authUser.id);
      if (error) throw error;
    },
    onSuccess: async () => {
      await refreshProfile();
      toast.success('Perfil salvo!');
      setIsSaving(false);
    },
    onError: (err: any) => {
      toast.error('Erro ao salvar: ' + err.message);
      setIsSaving(false);
    }
  });

  return (
    <div className="max-w-5xl mx-auto space-y-8 animate-in fade-in slide-in-from-bottom-4 duration-700">
      <div className="flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold text-gray-900">Configurações</h1>
          <p className="text-gray-500 text-sm">Personalize seu perfil e vínculos profissionais.</p>
            <Link to="/integracoes" className="inline-block mt-3 text-secondary underline">Assistentes de IA e integrações</Link>
        </div>
        {activeSection === 'perfil' && <button
          onClick={() => saveMutation.mutate()} 
          disabled={isSaving} 
          className="w-full sm:w-auto flex items-center justify-center gap-2 px-6 py-2.5 bg-secondary text-white rounded-xl font-bold text-sm shadow-lg shadow-secondary/20 hover:bg-secondary/90 transition-all disabled:opacity-50"
        >
          {isSaving ? <Loader2 className="animate-spin" size={18} /> : <Save size={18} />}
          Salvar Alterações
        </button>}
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-4 gap-8">
        <div className="lg:col-span-1 space-y-2">
          {[
            { id: 'perfil', label: 'Meu Perfil', icon: User },
            { id: 'matching', label: 'Preferências', icon: Settings },
            { id: 'seguranca', label: 'Segurança', icon: Shield },
            { id: 'notificacoes', label: 'Notificações', icon: Bell },
            { id: 'mensagens', label: 'Modelos de mensagem', icon: MessageSquare },
          ].map((s) => (
            <button 
              key={s.id} 
              onClick={() => setActiveSection(s.id)} 
              className={cn(
                "w-full flex items-center gap-3 px-4 py-3 rounded-xl text-sm font-bold transition-all", 
                activeSection === s.id ? "bg-white text-secondary shadow-sm" : "text-gray-500 hover:bg-white/50"
              )}
            >
              <s.icon size={20} />
              {s.label}
            </button>
          ))}
        </div>

        <div className="lg:col-span-3">
          {activeSection === 'perfil' && (
            <div className="space-y-6">
              <div className="bg-white rounded-3xl border border-gray-100 shadow-sm p-8 space-y-8">
                {/* Header do Perfil com Avatar */}
                <div className="flex flex-col sm:flex-row items-center gap-6">
                  <div className="relative group cursor-pointer" onClick={handleAvatarClick}>
                    <input type="file" ref={fileInputRef} onChange={handleFileChange} className="hidden" accept="image/*" />
                    <img 
                      src={storeUser?.foto || 'https://i.pravatar.cc/150?u=default'} 
                      alt="" 
                      className={cn("w-24 h-24 rounded-3xl object-cover border-4 border-gray-50", isUploading && "opacity-50")} 
                    />
                    <div className="absolute inset-0 bg-black/20 rounded-3xl opacity-0 group-hover:opacity-100 transition-opacity flex items-center justify-center">
                      <Camera className="text-white" size={24} />
                    </div>
                  </div>
                  <div className="flex-1 space-y-1 text-center sm:text-left">
                    <h2 className="text-xl font-bold text-gray-900">{formData.nome || 'Seu Nome'}</h2>
                    <p className="text-sm text-gray-500">{formData.email}</p>
                    <div className="inline-flex items-center gap-1.5 px-3 py-1 bg-indigo-50 text-indigo-600 rounded-full text-[10px] font-black uppercase tracking-wider mt-2">
                      CRECI: {formData.creci || 'Não informado'}
                    </div>
                  </div>
                </div>

                {/* Grid de Informações Editáveis */}
                <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
                  <div className="space-y-1.5">
                    <label className="text-[10px] font-bold text-gray-400 uppercase tracking-widest ml-1">Nome Completo</label>
                    <div className="relative">
                      <User className="absolute left-4 top-1/2 -translate-y-1/2 text-gray-400" size={16} />
                      <input 
                        type="text" 
                        value={formData.nome} 
                        onChange={e => setFormData({...formData, nome: e.target.value})} 
                        className="w-full pl-10 pr-4 py-3 bg-gray-50 border-none rounded-xl text-sm font-medium focus:ring-2 focus:ring-secondary/20 outline-none" 
                      />
                    </div>
                  </div>

                  <div className="space-y-1.5">
                    <label className="text-[10px] font-bold text-gray-400 uppercase tracking-widest ml-1">Número do CRECI</label>
                    <div className="relative">
                      <Shield className="absolute left-4 top-1/2 -translate-y-1/2 text-gray-400" size={16} />
                      <input 
                        type="text" 
                        value={formData.creci} 
                        onChange={e => setFormData({...formData, creci: e.target.value})} 
                        className="w-full pl-10 pr-4 py-3 bg-gray-50 border-none rounded-xl text-sm font-medium focus:ring-2 focus:ring-secondary/20 outline-none" 
                      />
                    </div>
                  </div>

                  <div className="space-y-1.5">
                    <label className="text-[10px] font-bold text-gray-400 uppercase tracking-widest ml-1">WhatsApp / Telefone</label>
                    <div className="relative">
                      <Phone className="absolute left-4 top-1/2 -translate-y-1/2 text-gray-400" size={16} />
                      <input 
                        type="text" 
                        value={formData.telefone} 
                        onChange={e => setFormData({...formData, telefone: e.target.value})} 
                        placeholder="(00) 00000-0000"
                        className="w-full pl-10 pr-4 py-3 bg-gray-50 border-none rounded-xl text-sm font-medium focus:ring-2 focus:ring-secondary/20 outline-none" 
                      />
                    </div>
                  </div>

                  <div className="space-y-1.5">
                    <label className="text-[10px] font-bold text-gray-400 uppercase tracking-widest ml-1">E-mail (Login)</label>
                    <div className="relative">
                      <Mail className="absolute left-4 top-1/2 -translate-y-1/2 text-gray-300" size={16} />
                      <input 
                        type="email" 
                        value={formData.email} 
                        disabled
                        className="w-full pl-10 pr-4 py-3 bg-gray-100 border-none rounded-xl text-sm font-medium text-gray-400 cursor-not-allowed outline-none" 
                      />
                    </div>
                  </div>

                  <div className="space-y-1.5">
                    <label className="text-[10px] font-bold text-gray-400 uppercase tracking-widest ml-1">Estado (UF)</label>
                    <select 
                      value={formData.estado} 
                      onChange={e => setFormData({...formData, estado: e.target.value})} 
                      className="w-full px-4 py-3 bg-gray-50 border-none rounded-xl text-sm font-medium focus:ring-2 focus:ring-secondary/20 outline-none appearance-none"
                    >
                      {ESTADOS.map(uf => <option key={uf} value={uf}>{uf}</option>)}
                    </select>
                  </div>

                  <div className="space-y-1.5">
                    <label className="text-[10px] font-bold text-gray-400 uppercase tracking-widest ml-1">Cidade Principal</label>
                    <div className="relative">
                      <MapPin className="absolute left-4 top-1/2 -translate-y-1/2 text-gray-400" size={16} />
                      <input 
                        type="text" 
                        value={formData.cidade} 
                        onChange={e => setFormData({...formData, cidade: e.target.value})} 
                        className="w-full pl-10 pr-4 py-3 bg-gray-50 border-none rounded-xl text-sm font-medium focus:ring-2 focus:ring-secondary/20 outline-none" 
                      />
                    </div>
                  </div>
                </div>

                <section className="p-6 bg-indigo-50/50 rounded-3xl border border-indigo-100 space-y-3">
                  <h3 className="font-bold text-gray-900">Vínculo profissional</h3>
                  <p className="text-sm text-gray-600">Gerencie sua imobiliária, equipe e convites na área de imobiliárias.</p>
                  <Link to="/imobiliarias" className="inline-block font-semibold text-secondary underline">Minha imobiliária</Link>
                </section>
              </div>
            </div>
          )}
          
          {activeSection === 'mensagens' ? <ClientMessageTemplates /> : activeSection !== 'perfil' && (
            <div className="bg-white rounded-3xl border border-gray-100 shadow-sm p-20 text-center">
              <Settings className="mx-auto text-gray-200 mb-4" size={48} />
              <h3 className="text-lg font-bold text-gray-900">Em breve</h3>
              <p className="text-sm text-gray-500">Esta seção de configurações está em desenvolvimento.</p>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
