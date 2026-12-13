import { useEffect, useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { CalendarCheck, ArrowRight, Loader2, MessageCircle, Check, X } from 'lucide-react';
import toast from 'react-hot-toast';
import { MyDayVisits } from '../components/MyDayVisits';
import { ContactEditor } from '../components/ContactEditor';
import { supabase } from '../integrations/supabase/client';
import { useAppStore } from '../store';
import { displayFollowupDate, followupGroup, todayInSaoPaulo, FOLLOWUP_TEMPLATE_DEFINITIONS, followupTemplateKey, renderFollowupMessage, whatsappMessageUrl, daysSinceLastContact } from '../lib/client-followups';
import type { ClientFollowup, ClientMessageTemplate } from '../lib/client-followups';
import { recordAutomatedWhatsApp } from '../lib/client-followup-actions';

type DayClient = { id: string; nome: string; status: string; corretor_id: string; telefone: string | null; funnel_stage: string; attendance_status: string; ultimo_contato: string | null; data_cadastro: string | null; perfil_interesse: Record<string, unknown> | null; client_visits?: { status: string }[] };
type DayEntry = ClientFollowup & { clients: DayClient };
type PendingWhatsApp = { task: DayEntry; templateKey: string; message: string; requestId: string };
export default function MeuDia() {
  const { user, globalViewMode } = useAppStore();
  const [searchParams] = useSearchParams();
  const todayOnly = searchParams.get('filtro') === 'hoje';
  const cache = useQueryClient();
  const [today, setToday] = useState(() => todayInSaoPaulo());
  const [editor, setEditor] = useState<DayEntry | null>(null);
  const [sendingId, setSendingId] = useState<string | null>(null);
  const [pendingWhatsApp, setPendingWhatsApp] = useState<PendingWhatsApp | null>(null);
  const [confirmingWhatsApp, setConfirmingWhatsApp] = useState(false);
  useEffect(() => {
    const update = () => setToday(todayInSaoPaulo());
    const timer = window.setInterval(update, 60_000);
    window.addEventListener('focus', update);
    return () => { window.clearInterval(timer); window.removeEventListener('focus', update); };
  }, []);
  const tasks = useQuery({
    queryKey: ['my_day', user?.id, globalViewMode], enabled: !!user?.id,
    queryFn: async () => {
      let query = supabase.from('client_followups')
        .select('*, clients!inner(id,nome,status,corretor_id,telefone,funnel_stage,attendance_status,ultimo_contato,data_cadastro,perfil_interesse,client_visits(status))')
        .neq('clients.status', 'Inativo').not('due_on', 'is', null);
      query = globalViewMode === 'agencia' ? query.eq('clients.visibilidade', 'Agencia') : query.eq('clients.corretor_id', user!.id);
      const { data, error } = await query.order('due_on').returns<DayEntry[]>();
      if (error) throw error;
      return data.filter(task => !['Venda Concluída', 'Perdido / Arquivado'].includes(task.clients.funnel_stage));
    },
  });
  const responsibleIds = [...new Set((tasks.data ?? []).map(task => task.clients.corretor_id))];
  const responsibleProfiles = useQuery({
    queryKey: ['my_day_responsibles', responsibleIds],
    enabled: responsibleIds.length > 0,
    queryFn: async () => {
      const { data, error } = await supabase.from('profiles').select('id,full_name').in('id', responsibleIds);
      if (error) throw error;
      return Object.fromEntries((data ?? []).map(profile => [profile.id, profile.full_name]));
    },
  });
  const templates = useQuery({
    queryKey: ['client_message_templates', user?.id], enabled: !!user?.id,
    queryFn: async () => {
      const { data, error } = await supabase.from('client_message_templates').select('template_key,message').eq('broker_id', user!.id);
      if (error) throw error;
      return data as ClientMessageTemplate[];
    },
  });
  const visibleTasks = (tasks.data ?? []).filter(task => !todayOnly || task.due_on === today);

  async function openWhatsApp(task: DayEntry) {
    const urlBase = task.clients.telefone;
    if (!urlBase || !task.is_automatic || task.due_on! > today || task.cadence_step === null) return;
    const popup = window.open('about:blank', '_blank');
    if (!popup) { toast.error('Permita a abertura de nova janela para continuar no WhatsApp.'); return; }
    setSendingId(task.client_id);
    try {
      const hasCompletedVisit = task.clients.client_visits?.some(visit => visit.status === 'Realizada') ?? false;
      const key = followupTemplateKey(task.clients.funnel_stage, task.cadence_step, hasCompletedVisit);
      const defaultTemplate = FOLLOWUP_TEMPLATE_DEFINITIONS.find(item => item.key === key)?.message ?? '';
      const template = templates.data?.find(item => item.template_key === key)?.message ?? defaultTemplate;
      const message = renderFollowupMessage(template, task.clients, user?.nome ?? '', user?.cidade ?? '');
      const url = whatsappMessageUrl(urlBase, message);
      if (!url || !message) throw new Error('Confira o telefone e os dados de contato do cliente.');
      popup.opener = null;
      popup.location.href = url;
      setPendingWhatsApp({ task, templateKey: key, message, requestId: crypto.randomUUID() });
      toast('WhatsApp aberto. Confirme o envio aqui depois de enviar a mensagem.');
    } catch (error) {
      popup.close();
      toast.error(error instanceof Error ? error.message : 'Não foi possível abrir o WhatsApp.');
    } finally { setSendingId(null); }
  }

  async function confirmWhatsAppSent() {
    if (!pendingWhatsApp || confirmingWhatsApp) return;
    setConfirmingWhatsApp(true);
    const task = pendingWhatsApp.task;
    try {
      await recordAutomatedWhatsApp({ clientId: task.client_id, templateKey: pendingWhatsApp.templateKey, message: pendingWhatsApp.message, requestId: pendingWhatsApp.requestId });
      setPendingWhatsApp(null);
      await Promise.all([
        cache.invalidateQueries({ queryKey: ['my_day'] }),
        cache.invalidateQueries({ queryKey: ['client_followup', task.client_id] }),
        cache.invalidateQueries({ queryKey: ['client_followup_history', task.client_id] }),
        cache.invalidateQueries({ queryKey: ['client', task.client_id] }),
        cache.invalidateQueries({ queryKey: ['clients'] }),
        cache.invalidateQueries({ queryKey: ['dashboard_indicators'] }),
      ]);
      toast.success('Envio confirmado. O histórico foi atualizado e o próximo retorno agendado.');
    } catch (error) {
      toast.error(error instanceof Error ? error.message : 'Não foi possível registrar o envio. O retorno continua pendente.');
    } finally { setConfirmingWhatsApp(false); }
  }

  return <div className="max-w-5xl space-y-6">
    <header className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between"><div><h1 className="flex items-center gap-2 text-2xl font-bold"><CalendarCheck className="text-secondary" /> Meu dia</h1><p className="mt-2 text-sm text-gray-600">{displayFollowupDate(today)} · Retornos dos clientes sob sua responsabilidade.</p></div><Link to="/clientes" className="flex items-center gap-2 text-sm font-semibold text-secondary">Ver clientes <ArrowRight size={16} /></Link></header>
    <MyDayVisits today={today} />
    <div className="flex flex-col gap-1 sm:flex-row sm:items-end sm:justify-between"><h2 className="font-bold text-lg">{todayOnly ? 'Retornos de hoje' : 'Próximos retornos'}</h2>{todayOnly && <Link to="/meu-dia" className="text-sm font-semibold text-secondary underline">Ver todos os retornos</Link>}</div>
    {tasks.isLoading ? <p role="status" className="flex gap-2 text-gray-500"><Loader2 size={18} className="animate-spin" /> Carregando retornos...</p>
      : tasks.error || templates.error ? <div role="alert" className="rounded-xl border bg-white p-5"><p>Não foi possível carregar os retornos e modelos.</p><button onClick={() => { void tasks.refetch(); void templates.refetch(); }} className="mt-3 underline">Tentar novamente</button></div>
      : !visibleTasks.length ? <div className="space-y-3 rounded-2xl border bg-white p-8"><h2 className="text-lg font-semibold">{todayOnly ? 'Nenhum retorno programado para hoje' : 'Você ainda não tem retornos agendados'}</h2><p className="text-sm text-gray-600">Ao cadastrar um cliente ou avançar a etapa, o primeiro retorno D0 será criado automaticamente.</p><Link to="/clientes" className="inline-block text-sm font-semibold text-secondary underline">Abrir meus clientes</Link></div>
      : <div className="space-y-6">{(['Primeiro contato', 'Atrasados', 'Hoje', 'Próximos'] as const).map(group => {
        const entries = visibleTasks.filter(task => group === 'Primeiro contato'
          ? task.clients.attendance_status === 'Aguardando primeiro contato'
          : task.clients.attendance_status !== 'Aguardando primeiro contato' && followupGroup(task.due_on!, today) === group);
        return <section key={group} aria-label={group} className="space-y-3"><h2 className={'font-semibold ' + (group === 'Atrasados' ? 'text-red-700' : 'text-gray-900')}>{group} <span className="text-sm text-gray-500">({entries.length})</span></h2>
          {!entries.length ? <p className="text-sm text-gray-500">{group === 'Primeiro contato' ? 'Nenhum lead aguardando o primeiro contato.' : `Nenhum retorno ${group === 'Hoje' ? 'para hoje' : 'nesta lista'}.`}</p> : entries.map(task => {
            const profile = task.clients.perfil_interesse ?? {};
            const neighborhoods = Array.isArray(profile.bairros) ? profile.bairros.join(', ') : '';
            const propertyTypes = Array.isArray(profile.tipos) ? profile.tipos.join(' / ') : '';
            const city = typeof profile.cidade === 'string' ? profile.cidade : '';
            const interestLocation = [propertyTypes, neighborhoods, city].filter(Boolean).join(' · ');
            const days = daysSinceLastContact(task.clients, task.cadence_anchor, today);
            const dueNow = task.due_on! <= today;
            return <article key={task.client_id} className="flex flex-col justify-between gap-4 rounded-xl border bg-white p-4 sm:flex-row sm:items-center">
              <div className="min-w-0 space-y-1"><Link to={'/clientes/' + task.client_id} className="font-bold text-gray-900 underline underline-offset-4">{task.clients.nome}</Link><p className="text-sm text-gray-700">{task.clients.funnel_stage}</p><span className="inline-flex rounded-full bg-blue-50 px-2 py-0.5 text-xs font-semibold text-blue-800">{task.clients.attendance_status}</span><p className="text-xs text-gray-500">Responsável: {responsibleProfiles.data?.[task.clients.corretor_id] || (task.clients.corretor_id === user?.id ? user.nome : 'verificando')}</p><p className="text-sm text-gray-600">{interestLocation || 'Imóvel ou bairro não informado'} · há {days} {days === 1 ? 'dia' : 'dias'} sem retorno</p><p className="text-xs text-gray-500">{task.action} · {displayFollowupDate(task.due_on!)}</p></div>
              <div className="w-full shrink-0 space-y-2 sm:w-auto">{task.is_automatic ? <button disabled={!dueNow || !task.clients.telefone || sendingId === task.client_id || templates.isLoading || !!pendingWhatsApp} onClick={() => void openWhatsApp(task)} className="inline-flex min-h-11 w-full items-center justify-center gap-2 rounded-lg bg-green-700 px-4 py-2 text-sm font-semibold text-white hover:bg-green-800 disabled:cursor-not-allowed disabled:opacity-50 sm:w-auto">{sendingId === task.client_id ? <Loader2 className="animate-spin" size={17} /> : <MessageCircle size={17} />}{pendingWhatsApp?.task.client_id === task.client_id ? 'Confirme o envio abaixo' : dueNow ? 'Abrir WhatsApp' : `Disponível em ${displayFollowupDate(task.due_on!)}`}</button> : <button className="min-h-11 w-full rounded-lg border px-4 py-2 text-sm font-semibold hover:bg-gray-50 sm:w-auto" onClick={() => setEditor(task)}>Registrar atendimento</button>}{pendingWhatsApp?.task.client_id === task.client_id && <div className="w-full rounded-xl border border-amber-200 bg-amber-50 p-3 sm:w-64"><p className="text-xs leading-relaxed text-amber-950">O WhatsApp abriu. Confirme somente depois de enviar a mensagem.</p><div className="mt-2 grid grid-cols-2 gap-2"><button type="button" disabled={confirmingWhatsApp} onClick={() => void confirmWhatsAppSent()} className="inline-flex min-h-10 items-center justify-center gap-1 rounded-lg bg-green-700 px-2 text-xs font-bold text-white disabled:opacity-50">{confirmingWhatsApp ? <Loader2 size={14} className="animate-spin" /> : <Check size={14} />}Enviei</button><button type="button" disabled={confirmingWhatsApp} onClick={() => { setPendingWhatsApp(null); toast('O retorno continua aberto para você tentar depois.'); }} className="inline-flex min-h-10 items-center justify-center gap-1 rounded-lg border border-amber-300 bg-white px-2 text-xs font-semibold text-amber-900 disabled:opacity-50"><X size={14} />Não enviei</button></div></div>}{!task.clients.telefone && <p className="mt-1 text-xs text-red-700">Cadastre o telefone para usar o WhatsApp.</p>}</div>
            </article>;
          })}
        </section>;
      })}</div>}
    {editor && <ContactEditor clientId={editor.client_id} clientName={editor.clients.nome} followup={editor} mode="contact" onClose={() => setEditor(null)} />}
  </div>;
}

