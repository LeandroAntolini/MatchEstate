import { MyDayVisits } from '../components/MyDayVisits';
import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { useQuery } from '@tanstack/react-query';
import { CalendarCheck, ArrowRight, Loader2 } from 'lucide-react';
import { supabase } from '../integrations/supabase/client';
import { useAppStore } from '../store';
import { ContactEditor } from '../components/ContactEditor';
import { displayFollowupDate, followupGroup, todayInSaoPaulo } from '../lib/client-followups';
import type { ClientFollowup } from '../lib/client-followups';

type DayEntry = ClientFollowup & { clients: { id: string; nome: string; status: string; corretor_id: string } };
export default function MeuDia() {
  const user = useAppStore(state => state.user);
  const [today, setToday] = useState(() => todayInSaoPaulo());
  const [editor, setEditor] = useState<DayEntry | null>(null);
  useEffect(() => {
    const update = () => setToday(todayInSaoPaulo());
    const timer = window.setInterval(update, 60_000);
    window.addEventListener('focus', update);
    return () => { window.clearInterval(timer); window.removeEventListener('focus', update); };
  }, []);
  const tasks = useQuery({
    queryKey: ['my_day', user?.id], enabled: !!user?.id,
    queryFn: async () => {
      const { data, error } = await supabase.from('client_followups')
        .select('*, clients!inner(id,nome,status,corretor_id)')
        .eq('clients.corretor_id', user!.id).neq('clients.status', 'Inativo')
        .not('due_on', 'is', null).order('due_on').returns<DayEntry[]>();
      if (error) throw error;
      return data;
    },
  });
  return <div className="max-w-5xl space-y-6">
    <header className="flex flex-col sm:flex-row sm:items-center justify-between gap-4"><div><h1 className="text-2xl font-bold flex gap-2 items-center"><CalendarCheck className="text-secondary" /> Meu dia</h1><p className="text-sm text-gray-600 mt-2">{displayFollowupDate(today)} · Retornos dos clientes sob sua responsabilidade.</p></div><Link to="/clientes" className="text-sm font-semibold text-secondary flex items-center gap-2">Ver clientes <ArrowRight size={16} /></Link></header>
    <MyDayVisits today={today} />
    <h2 className="font-bold text-lg">Próximos retornos</h2>
    {tasks.isLoading ? <p role="status" className="flex gap-2 text-gray-500"><Loader2 size={18} className="animate-spin" /> Carregando retornos...</p>
      : tasks.error ? <div role="alert" className="bg-white border rounded-xl p-5"><p>Não foi possível carregar seus retornos.</p><button onClick={() => void tasks.refetch()} className="underline mt-3">Tentar novamente</button></div>
      : !tasks.data?.length ? <div className="bg-white border rounded-2xl p-8 space-y-3"><h2 className="font-semibold text-lg">Você ainda não tem retornos agendados</h2><p className="text-gray-600 text-sm">Abra um cliente e use “Agendar retorno” para definir sua próxima ação.</p><Link to="/clientes" className="inline-block text-secondary font-semibold text-sm underline">Abrir meus clientes</Link></div>
      : <div className="space-y-6">{(['Atrasados', 'Hoje', 'Próximos'] as const).map(group => {
        const entries = tasks.data.filter(task => followupGroup(task.due_on!, today) === group);
        return <section key={group} aria-label={group} className="space-y-3"><h2 className={'font-semibold ' + (group === 'Atrasados' ? 'text-red-700' : 'text-gray-900')}>{group} <span className="text-gray-500 text-sm">({entries.length})</span></h2>
          {!entries.length ? <p className="text-sm text-gray-500">Nenhum retorno {group === 'Hoje' ? 'para hoje' : 'nesta lista'}.</p> : entries.map(task => <article key={task.client_id} className="bg-white rounded-xl border p-4 flex flex-col sm:flex-row gap-4 sm:items-center justify-between"><div className="min-w-0"><Link to={'/clientes/' + task.client_id} className="font-bold text-gray-900 underline underline-offset-4">{task.clients.nome}</Link><p className="text-sm mt-2 break-words">{task.action}</p><p className="text-xs text-gray-500 mt-1">{displayFollowupDate(task.due_on!)}</p></div><button className="shrink-0 text-sm font-semibold border rounded-lg px-4 py-2 hover:bg-gray-50" onClick={() => setEditor(task)}>Registrar atendimento</button></article>)}
        </section>;
      })}</div>}
    {editor && <ContactEditor clientId={editor.client_id} clientName={editor.clients.nome} followup={editor} mode="contact" onClose={() => setEditor(null)} />}
  </div>;
}
