import { useEffect, useRef, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { useQueryClient } from '@tanstack/react-query';
import { Loader2, Plus, UserRoundPlus, X } from 'lucide-react';
import toast from 'react-hot-toast';
import { supabase } from '../integrations/supabase/client';
import { useAppStore } from '../store';
import { normalizeWhatsAppNumber } from '../lib/simple-client';
import { maskBrazilianPhoneInput } from '../lib/utils';
import { useDuplicateClientLookup } from './DuplicateClientNotice';

const origins = ['WhatsApp', 'Instagram', 'Direto', 'Facebook', 'Google', 'Indicação', 'Portal', 'Imobiliária', 'LandingPage', 'Placa', 'TikTok'];
const inputClass = 'w-full min-w-0 rounded-xl border border-gray-300 bg-white px-3 py-3 text-base focus:border-secondary focus:outline-none focus:ring-2 focus:ring-secondary/20';

export function QuickLeadLauncher() {
  const navigate = useNavigate();
  const cache = useQueryClient();
  const user = useAppStore(state => state.user);
  const canUseAgency = !!user?.agencyId && ['Dono', 'Colaborador'].includes(user.role);
  const [open, setOpen] = useState(false);
  const [saving, setSaving] = useState(false);
  const [name, setName] = useState('');
  const [phone, setPhone] = useState('');
  const [origin, setOrigin] = useState('WhatsApp');
  const [visibility, setVisibility] = useState<'Agencia' | 'Privado'>(canUseAgency ? 'Agencia' : 'Privado');
  const [interest, setInterest] = useState('');
  const [neighborhoods, setNeighborhoods] = useState('');
  const [error, setError] = useState('');
  const [serverDuplicate, setServerDuplicate] = useState<{ id: string; nome: string } | null>(null);
  const nameRef = useRef<HTMLInputElement>(null);
  const phoneDigits = phone.replace(/\D/g, '');
  const duplicateLookup = useDuplicateClientLookup(phone, '');
  const duplicates = duplicateLookup.isCurrentContact ? duplicateLookup.data ?? [] : [];
  const displayedDuplicates = [...duplicates, ...(serverDuplicate && !duplicates.some(client => client.id === serverDuplicate.id) ? [serverDuplicate] : [])];

  useEffect(() => {
    if (open) nameRef.current?.focus();
  }, [open]);

  useEffect(() => {
    if (!open) return;
    const closeOnEscape = (event: KeyboardEvent) => { if (event.key === 'Escape' && !saving) setOpen(false); };
    window.addEventListener('keydown', closeOnEscape);
    return () => window.removeEventListener('keydown', closeOnEscape);
  }, [open, saving]);

  const reset = () => {
    setName(''); setPhone(''); setOrigin('WhatsApp'); setVisibility(canUseAgency ? 'Agencia' : 'Privado'); setInterest(''); setNeighborhoods(''); setError(''); setServerDuplicate(null);
  };

  async function save(event: React.FormEvent) {
    event.preventDefault();
    if (saving) return;
    setError('');
    const normalizedPhone = normalizeWhatsAppNumber(phone);
    if (!name.trim()) { setError('Informe o nome do lead.'); return; }
    if (!normalizedPhone) { setError('Informe um WhatsApp válido com DDD.'); return; }
    if (displayedDuplicates.length) { setError('Este WhatsApp já está cadastrado. Abra a ficha existente abaixo.'); return; }

    setSaving(true);
    try {
      const { data, error: saveError } = await supabase.rpc('create_quick_lead', {
        p_nome: name.trim(),
        p_telefone: normalizedPhone,
        p_origem: origin,
        p_interesse: interest.trim(),
        p_bairros: neighborhoods.split(',').map(value => value.trim()).filter(Boolean),
        p_visibilidade: visibility,
      });
      if (saveError) throw saveError;
      const result = Array.isArray(data) ? data[0] : data;
      if (result?.duplicate_id) {
        setServerDuplicate({ id: result.duplicate_id, nome: result.duplicate_name || 'Cliente existente' });
        setError('Este WhatsApp já está cadastrado. Abra a ficha existente abaixo.');
        await cache.invalidateQueries({ queryKey: ['client_duplicates'] });
        return;
      }
      if (!result?.client_id) throw new Error('O lead não foi confirmado pelo CRM.');
      await cache.invalidateQueries();
      toast.success('Lead salvo. O retorno de hoje já está em Meu dia.');
      reset();
      setOpen(false);
      navigate(`/clientes/${result.client_id}`);
    } catch (saveError) {
      setError(saveError instanceof Error ? saveError.message : 'Não foi possível salvar o lead.');
    } finally {
      setSaving(false);
    }
  }

  return <>
    <button type="button" onClick={() => setOpen(true)} className="fixed bottom-5 right-4 sm:right-6 z-[140] inline-flex min-h-12 items-center gap-2 rounded-full bg-secondary px-4 py-3 font-bold text-white shadow-lg hover:bg-secondary/90 focus:outline-none focus:ring-4 focus:ring-secondary/30" aria-haspopup="dialog">
      <UserRoundPlus size={19} /> <span>Novo lead</span>
    </button>

    {open && <div className="fixed inset-0 z-[260] flex items-end sm:items-center justify-center bg-slate-950/50 p-0 sm:p-4" onMouseDown={event => { if (event.target === event.currentTarget && !saving) setOpen(false); }}>
      <section role="dialog" aria-modal="true" aria-labelledby="quick-lead-title" className="max-h-[92dvh] w-full max-w-lg overflow-y-auto rounded-t-3xl sm:rounded-3xl bg-white p-5 sm:p-7 shadow-2xl">
        <header className="mb-5 flex items-start justify-between gap-3">
          <div><p className="text-xs font-bold uppercase tracking-wide text-secondary">Cadastro rápido</p><h2 id="quick-lead-title" className="mt-1 text-xl font-bold text-gray-900">Novo lead</h2></div>
          <button type="button" onClick={() => setOpen(false)} disabled={saving} className="rounded-lg p-2 text-gray-500 hover:bg-gray-100" aria-label="Fechar cadastro"><X size={20} /></button>
        </header>

        <form onSubmit={save} className="space-y-4">
          <div><label htmlFor="quick-lead-name" className="mb-1 block text-sm font-semibold">Nome</label><input ref={nameRef} id="quick-lead-name" autoComplete="name" maxLength={160} value={name} onChange={event => setName(event.target.value)} className={inputClass} required /></div>
          <div>
            <label htmlFor="quick-lead-phone" className="mb-1 block text-sm font-semibold">WhatsApp</label>
            <input id="quick-lead-phone" type="tel" inputMode="tel" autoComplete="tel" placeholder="(27) 99999-0000" maxLength={40} value={phone} onChange={event => { setPhone(maskBrazilianPhoneInput(event.target.value)); setServerDuplicate(null); }} className={inputClass} required />
            {!!phoneDigits && <p className="mt-1 text-xs text-gray-500">Será salvo como {normalizeWhatsAppNumber(phone) || 'número inválido'}.</p>}
          </div>
          <div><label htmlFor="quick-lead-origin" className="mb-1 block text-sm font-semibold">Origem</label><select id="quick-lead-origin" value={origin} onChange={event => setOrigin(event.target.value)} className={inputClass}>{origins.map(value => <option key={value}>{value}</option>)}</select></div>
          {canUseAgency ? <div><label htmlFor="quick-lead-visibility" className="mb-1 block text-sm font-semibold">Visibilidade do cadastro</label><select id="quick-lead-visibility" value={visibility} onChange={event => setVisibility(event.target.value as typeof visibility)} className={inputClass}><option value="Agencia">Equipe da imobiliária</option><option value="Privado">Somente eu</option></select></div> : <p className="text-sm text-gray-500">Cadastro pessoal, visível somente para você.</p>}
          <div><label htmlFor="quick-lead-interest" className="mb-1 block text-sm font-semibold">O que procura? <span className="font-normal text-gray-500">(opcional)</span></label><textarea id="quick-lead-interest" maxLength={2000} rows={2} value={interest} onChange={event => setInterest(event.target.value)} placeholder="Ex.: apartamento de 2 quartos perto da praia" className={inputClass} /></div>
          <div><label htmlFor="quick-lead-neighborhoods" className="mb-1 block text-sm font-semibold">Bairros de interesse <span className="font-normal text-gray-500">(opcional)</span></label><input id="quick-lead-neighborhoods" maxLength={1000} value={neighborhoods} onChange={event => setNeighborhoods(event.target.value)} placeholder="Ex.: Itapuã, Praia da Costa" className={inputClass} /></div>

          {displayedDuplicates.length > 0 && <aside role="status" className="rounded-xl border border-amber-200 bg-amber-50 p-3 text-sm">
            <p className="font-semibold text-amber-900">Este WhatsApp já aparece no CRM:</p>
            {displayedDuplicates.map(client => <button key={client.id} type="button" onClick={() => { setOpen(false); navigate(`/clientes/${client.id}`); }} className="mt-2 flex w-full items-center justify-between gap-3 rounded-lg bg-white px-3 py-2 text-left font-medium text-secondary hover:bg-amber-100">
              <span className="min-w-0 truncate">{client.nome}</span><span className="shrink-0 underline">Abrir ficha</span>
            </button>)}
          </aside>}
          {duplicateLookup.isCurrentContact && duplicateLookup.error && <p role="status" className="text-xs text-amber-800">A busca de duplicados está instável; o CRM ainda confere novamente antes de salvar.</p>}
          {error && <p role="alert" className="text-sm font-medium text-red-700">{error}</p>}

          <footer className="sticky bottom-0 -mx-5 -mb-5 flex gap-3 border-t bg-white p-4 sm:static sm:mx-0 sm:mb-0 sm:border-0 sm:p-0">
            <button type="button" onClick={() => setOpen(false)} disabled={saving} className="flex-1 rounded-xl border border-gray-300 px-4 py-3 font-semibold text-gray-700">Cancelar</button>
            <button type="submit" disabled={saving || displayedDuplicates.length > 0} className="flex-1 inline-flex items-center justify-center gap-2 rounded-xl bg-secondary px-4 py-3 font-bold text-white disabled:opacity-50">
              {saving ? <Loader2 className="animate-spin" size={18} /> : <Plus size={18} />} Salvar lead
            </button>
          </footer>
        </form>
      </section>
    </div>}
  </>;
}
