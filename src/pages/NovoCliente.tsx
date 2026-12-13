import { useRef, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { useQueryClient } from '@tanstack/react-query';
import { ChevronLeft, Loader2 } from 'lucide-react';
import toast from 'react-hot-toast';
import { supabase } from '../integrations/supabase/client';
import { useAppStore } from '../store';
import { DuplicateClientNotice } from '../components/DuplicateClientNotice';
import { findDuplicateClients } from '../lib/client-attendance';
import { prepareSimpleClient } from '../lib/simple-client';
import type { SimpleClientInput } from '../lib/simple-client';
import { useUnsavedChanges } from '../hooks/useUnsavedChanges';
import { maskBrazilianPhoneInput } from '../lib/utils';

const field = 'w-full rounded-lg border border-gray-300 px-3 py-2 text-sm focus:ring-2 focus:ring-secondary';
export default function NovoCliente() {
  const navigate = useNavigate();
  const cache = useQueryClient();
  const user = useAppStore(state => state.user);
  const canUseAgency = !!user?.agencyId && ['Dono', 'Colaborador'].includes(user.role);
  const [form, setForm] = useState<SimpleClientInput>({ nome: '', telefone: '', email: '', tipo: '', finalidade: '', orcamento: '', cidade: '', bairros: '', origem: 'Direto', visibilidade: canUseAgency ? 'Agencia' : 'Privado', instagramHandle: '', instagramPostUrl: '' });
  const initial = useRef(JSON.stringify(form));
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');
  const markSaved = useUnsavedChanges(JSON.stringify(form) !== initial.current, saving);
  const change = (key: keyof SimpleClientInput, value: string) => setForm(current => ({ ...current, [key]: value }));
  async function save(event: React.FormEvent) {
    event.preventDefault();
    if (saving) return;
    setError('');
    setSaving(true);
    try {
      const values = prepareSimpleClient(form);
      const duplicates = await findDuplicateClients(values.telefone, values.email);
      if (duplicates.length) {
        setError('Já existe um cadastro com este WhatsApp ou email. Abra a ficha existente antes de continuar.');
        return;
      }
      const { data, error } = await supabase.from('clients').insert(values).select('id').single();
      if (error) throw new Error('Não foi possível confirmar o cadastro. Seus dados foram mantidos; confira os possíveis duplicados antes de tentar novamente.');
      markSaved();
      await cache.invalidateQueries();
      toast.success('Cliente cadastrado. Você pode completar as preferências depois.');
      navigate('/clientes/' + data.id);
    } catch (error) { setError(error instanceof Error ? error.message : 'Não foi possível cadastrar o cliente.'); }
    finally { setSaving(false); }
  }
  return <div className="max-w-3xl space-y-5">
    <button onClick={() => navigate('/clientes')} className="flex items-center gap-2 text-sm font-semibold text-gray-600"><ChevronLeft size={18} /> Voltar para clientes</button>
    <header><h1 className="text-2xl font-bold">Novo cliente</h1><p className="text-sm text-gray-600 mt-2">Comece pelo contato. Você pode completar o perfil conforme o atendimento avançar.</p></header>
    <form onSubmit={save}>
      <fieldset disabled={saving} className="min-w-0 rounded-2xl bg-white border p-5 sm:p-7 space-y-5">
        <div><label htmlFor="client-name" className="block text-sm font-semibold mb-1">Nome do cliente</label><input autoFocus id="client-name" required maxLength={160} value={form.nome} onChange={e => change('nome', e.target.value)} className={field} /></div>
        <div className="grid sm:grid-cols-2 gap-4">
          <div><label htmlFor="client-phone" className="block text-sm font-semibold mb-1">Telefone / WhatsApp com DDD</label><input id="client-phone" type="tel" inputMode="tel" autoComplete="tel" required maxLength={40} value={form.telefone} onChange={e => change('telefone', maskBrazilianPhoneInput(e.target.value))} placeholder="(27) 99999-1234" className={field} /></div>
          <div><label htmlFor="client-email" className="block text-sm font-semibold mb-1">Email (opcional)</label><input id="client-email" type="email" maxLength={254} value={form.email} onChange={e => change('email', e.target.value)} className={field} /></div>
        </div>
        <DuplicateClientNotice phone={form.telefone} email={form.email} />
        <details className="border rounded-xl p-4"><summary className="font-semibold text-sm cursor-pointer">Interesse e origem (opcional)</summary><div className="mt-4 grid sm:grid-cols-2 gap-4">
          <div><label htmlFor="client-type" className="block text-sm mb-1">Tipo de imóvel</label><select id="client-type" value={form.tipo} onChange={e => change('tipo', e.target.value)} className={field}><option value="">Ainda não informado</option>{['Apartamento', 'Casa', 'Cobertura', 'Terreno', 'Comercial', 'Galpão', 'Flat'].map(x => <option key={x}>{x}</option>)}</select></div>
          <div><label htmlFor="client-purpose" className="block text-sm mb-1">Finalidade</label><select id="client-purpose" value={form.finalidade} onChange={e => change('finalidade', e.target.value)} className={field}><option value="">Ainda não informada</option><option>Comprar</option><option>Alugar</option></select></div>
          <div><label htmlFor="client-budget" className="block text-sm mb-1">Orçamento máximo</label><input id="client-budget" inputMode="numeric" value={form.orcamento} onChange={e => { const digits = e.target.value.replace(/\D/g, ''); change('orcamento', digits ? new Intl.NumberFormat('pt-BR', {style:'currency', currency:'BRL'}).format(Number(digits) / 100) : ''); }} className={field} /></div>
          <div><label htmlFor="client-city" className="block text-sm mb-1">Cidade de interesse</label><input id="client-city" maxLength={160} value={form.cidade} onChange={e => change('cidade', e.target.value)} className={field} /></div>
          <div><label htmlFor="client-neighborhoods" className="block text-sm mb-1">Bairros (separados por vírgula)</label><input id="client-neighborhoods" maxLength={1000} value={form.bairros} onChange={e => change('bairros', e.target.value)} className={field} /></div>
          <div><label htmlFor="client-source" className="block text-sm mb-1">Origem do contato</label><select id="client-source" value={form.origem} onChange={e => change('origem', e.target.value)} className={field}>{['Direto', 'Instagram', 'Facebook', 'Google', 'Indicação', 'Portal', 'Imobiliária', 'WhatsApp', 'LandingPage', 'Placa', 'TikTok'].map(x => <option key={x}>{x}</option>)}</select></div>
          <div><label htmlFor="client-instagram-handle" className="block text-sm mb-1">@ do Instagram (opcional)</label><input id="client-instagram-handle" maxLength={80} value={form.instagramHandle || ''} onChange={e => change('instagramHandle', e.target.value)} placeholder="@usuario" className={field} /></div>
          <div><label htmlFor="client-instagram-post" className="block text-sm mb-1">Link do post/reel de origem (opcional)</label><input id="client-instagram-post" type="url" maxLength={2000} value={form.instagramPostUrl || ''} onChange={e => change('instagramPostUrl', e.target.value)} placeholder="https://www.instagram.com/reel/..." className={field} /></div>
        </div></details>
        {canUseAgency ? <div><label htmlFor="client-scope" className="block text-sm font-semibold mb-1">Visibilidade do cadastro</label><select id="client-scope" value={form.visibilidade} onChange={e => change('visibilidade', e.target.value)} className={field}><option value="Agencia">Equipe da imobiliária</option><option value="Privado">Somente eu</option></select></div> : <p className="text-sm text-gray-500">Cadastro pessoal, visível somente para você.</p>}
        {error && <p role="alert" className="text-sm text-red-700">{error}</p>}
        <footer className="flex justify-end"><button className="inline-flex items-center gap-2 rounded-lg bg-secondary px-5 py-2 font-semibold text-white">{saving && <Loader2 className="animate-spin" size={17} />} Salvar cliente</button></footer>
      </fieldset>
    </form>
  </div>;
}
