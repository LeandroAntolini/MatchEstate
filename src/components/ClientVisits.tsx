import { useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { CalendarDays, MessageCircle, Plus } from 'lucide-react';
import { Link } from 'react-router-dom';
import { supabase } from '../integrations/supabase/client';
import type { ClientVisit } from '../lib/client-visits';
import { displayVisitTime } from '../lib/visit-dates';
import { visitConfirmationUrl } from '../lib/client-visits';
import { VisitEditor } from './VisitEditor';
import type { VisitClient } from './VisitEditor';

export function ClientVisits({ client }: { client: VisitClient }) {
  const [editor, setEditor] = useState<{ visit?: ClientVisit } | null>(null);
  const visits = useQuery({
    queryKey: ['client_visits', client.id],
    queryFn: async () => {
      const { data, error } = await supabase.from('client_visits').select('*, properties(titulo,bairro,endereco,cidade,estado,coordenadas)').eq('client_id', client.id).order('scheduled_at', { ascending: false }).returns<ClientVisit[]>();
      if (error) throw error;
      return data ?? [];
    },
  });
  return <section aria-label="Visitas do cliente" className="rounded-2xl border border-gray-200 p-5 space-y-4 mb-8">
    <header className="flex flex-wrap items-center justify-between gap-3"><h3 className="font-bold flex items-center gap-2"><CalendarDays size={20} className="text-secondary" /> Visitas</h3>{client.status !== 'Inativo' && <button onClick={() => setEditor({})} className="inline-flex items-center gap-2 border rounded-lg px-3 py-2 text-sm font-semibold"><Plus size={16} /> Agendar visita</button>}</header>
    {visits.isLoading ? <p role="status" className="text-sm text-gray-500">Carregando visitas...</p> : visits.error ? <div role="alert" className="text-sm"><p>Não foi possível carregar as visitas.</p><button className="underline mt-2" onClick={() => void visits.refetch()}>Tentar novamente</button></div> : !visits.data?.length ? <p className="text-sm text-gray-500">Nenhuma visita cadastrada.</p> : <ul className="space-y-3">{visits.data.map(visit => {
      const confirmUrl = visit.status === 'Agendada' && client.telefone
        ? visitConfirmationUrl({ ...visit, clients: { nome: client.nome, telefone: client.telefone } }) : null;
      return <li key={visit.id} className="border-t pt-3 flex flex-col sm:flex-row sm:items-center justify-between gap-3"><div><Link to={'/imoveis/' + visit.property_id} className="text-sm font-semibold underline">{visit.properties?.titulo ?? 'Imóvel da visita'}</Link><p className="text-sm text-gray-600 mt-1">{displayVisitTime(visit.scheduled_at)} · {visit.status}{visit.outcome ? ` · ${visit.outcome}${visit.feedback_reason ? ` (${visit.feedback_reason})` : ''}` : ''}</p>{visit.notes && <p className="text-sm text-gray-500 mt-1 whitespace-pre-wrap break-words">{visit.notes}</p>}</div><div className="flex flex-wrap items-center gap-3">{confirmUrl && <a href={confirmUrl} target="_blank" rel="noopener noreferrer" className="inline-flex min-h-10 items-center gap-2 rounded-lg bg-green-700 px-3 py-2 text-xs font-bold text-white"><MessageCircle size={15} /> Confirmar pelo WhatsApp</a>}{client.status !== 'Inativo' && <button onClick={() => setEditor({ visit })} className="text-sm font-semibold text-secondary self-start shrink-0">Atualizar visita</button>}</div></li>;
    })}</ul>}
    {editor && <VisitEditor client={client} visit={editor.visit} onClose={() => setEditor(null)} />}
  </section>;
}
