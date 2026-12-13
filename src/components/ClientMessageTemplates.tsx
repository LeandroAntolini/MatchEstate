import { useEffect, useState } from 'react';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { Loader2, Save } from 'lucide-react';
import toast from 'react-hot-toast';
import { supabase } from '../integrations/supabase/client';
import { FOLLOWUP_TEMPLATE_DEFINITIONS, renderFollowupMessage } from '../lib/client-followups';
import { useAuth } from './AuthProvider';

const sampleClient = {
  nome: 'Ana', funnel_stage: 'Novo Lead', perfil_interesse: {
    tipos: ['Apartamento'], finalidade: ['Comprar'], cidade: 'Vila Velha', bairros: ['Itapuã'],
    orcamentoMin: 400000, orcamentoMax: 700000,
  },
};

export function ClientMessageTemplates() {
  const { user } = useAuth();
  const queryClient = useQueryClient();
  const templatesQuery = useQuery({
    queryKey: ['client_message_templates', user?.id], enabled: !!user?.id,
    queryFn: async () => {
      const { data, error } = await supabase.from('client_message_templates').select('template_key,message').eq('broker_id', user!.id);
      if (error) throw error;
      return data ?? [];
    },
  });
  const [messages, setMessages] = useState<Record<string, string>>({});
  const [saving, setSaving] = useState(false);
  useEffect(() => {
    if (!templatesQuery.data) return;
    setMessages(Object.fromEntries(FOLLOWUP_TEMPLATE_DEFINITIONS.map(definition => [
      definition.key, templatesQuery.data.find(item => item.template_key === definition.key)?.message ?? definition.message,
    ])));
  }, [templatesQuery.data]);

  async function save() {
    if (!user?.id || saving) return;
    setSaving(true);
    try {
      const rows = FOLLOWUP_TEMPLATE_DEFINITIONS.map(definition => ({ broker_id: user.id, template_key: definition.key, message: messages[definition.key] ?? definition.message }));
      const { error } = await supabase.from('client_message_templates').upsert(rows, { onConflict: 'broker_id,template_key' });
      if (error) throw error;
      await queryClient.invalidateQueries({ queryKey: ['client_message_templates', user.id] });
      toast.success('Modelos de mensagem salvos.');
    } catch (error) {
      toast.error(error instanceof Error ? error.message : 'Não foi possível salvar os modelos.');
    } finally { setSaving(false); }
  }

  if (templatesQuery.isLoading) return <div role="status" className="flex items-center gap-2 p-6 text-gray-500"><Loader2 className="animate-spin" size={18} /> Carregando modelos...</div>;
  if (templatesQuery.error) return <div role="alert" className="rounded-xl border bg-white p-5"><p>Não foi possível carregar os modelos de mensagem.</p><button onClick={() => void templatesQuery.refetch()} className="mt-2 text-secondary underline">Tentar novamente</button></div>;

  return <section className="space-y-5">
    <header><h2 className="text-xl font-bold text-gray-900">Modelos de mensagem</h2><p className="mt-1 text-sm text-gray-500">Edite os textos usados nos retornos automáticos. Variáveis vazias são removidas da frase.</p></header>
    <div className="space-y-4">
      {FOLLOWUP_TEMPLATE_DEFINITIONS.map(definition => {
        const value = messages[definition.key] ?? definition.message;
        return <article key={definition.key} className="rounded-2xl border border-gray-200 bg-white p-4 sm:p-5 space-y-3">
          <label htmlFor={`template-${definition.key}`} className="block font-semibold text-gray-900">{definition.label}</label>
          <textarea id={`template-${definition.key}`} rows={3} maxLength={3000} value={value} onChange={event => setMessages(current => ({ ...current, [definition.key]: event.target.value }))} className="w-full resize-y rounded-xl border border-gray-300 p-3 text-sm leading-relaxed focus:ring-2 focus:ring-secondary" />
          <div className="rounded-xl bg-gray-50 p-3"><p className="text-[11px] font-bold uppercase tracking-wide text-gray-500">Prévia</p><p className="mt-1 whitespace-pre-wrap text-sm text-gray-800">{renderFollowupMessage(value || definition.sample, sampleClient, 'Leandro', 'Vila Velha') || definition.sample}</p></div>
        </article>;
      })}
    </div>
    <div className="rounded-xl border border-gray-200 bg-white p-4"><p className="text-xs font-semibold text-gray-700">Variáveis disponíveis</p><p className="mt-1 text-xs leading-relaxed text-gray-600">{'{nome}, {interesse}, {bairros}, {faixa_preco}, {corretor}, {cidade_corretor}'}</p></div>
    <button onClick={() => void save()} disabled={saving || templatesQuery.isLoading} className="inline-flex min-h-11 items-center justify-center gap-2 rounded-xl bg-secondary px-5 py-2.5 font-semibold text-white disabled:opacity-50"><Save size={17} />{saving ? 'Salvando...' : 'Salvar modelos'}</button>
  </section>;
}
