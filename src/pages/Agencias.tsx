import { useState } from 'react';
import { Building2, Users, Loader2, Mail, Search, MessageCircle } from 'lucide-react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import toast from 'react-hot-toast';
import { supabase } from '../integrations/supabase/client';
import { useAuth } from '../components/AuthProvider';
import { useAppStore } from '../store';

const inputClass = 'w-full border border-gray-300 rounded-lg px-3 py-2 focus:outline-none focus:ring-2 focus:ring-secondary';
const buttonClass = 'px-4 py-2 rounded-lg bg-secondary text-white font-semibold disabled:opacity-50 disabled:cursor-not-allowed';
const roleLabels = { Dono: 'Responsável', Colaborador: 'Colaborador(a)', Parceiro: 'Parceiro(a)' };

function getWhatsappNumber(value?: string | null) {
  const raw = value?.trim() || '';
  const digits = raw.replace(/\D/g, '');
  const number = raw.startsWith('+') ? digits : [10, 11].includes(digits.length) ? `55${digits}` : digits;
  return /^\d{10,15}$/.test(number) ? number : null;
}

export default function Agencias() {
  const { user, refreshProfile } = useAuth();
  const { user: broker } = useAppStore();
  const queryClient = useQueryClient();
  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [role, setRole] = useState('Colaborador');
  const [agencySearch, setAgencySearch] = useState('');
  const [searchResults, setSearchResults] = useState<Array<{ id: string; nome: string }>>([]);
  const [hasSearched, setHasSearched] = useState(false);
  const [searching, setSearching] = useState(false);
  const [requestRoles, setRequestRoles] = useState<Record<string, 'Colaborador' | 'Parceiro'>>({});

  const agencyQuery = useQuery({
    queryKey: ['agency', user.id],
    queryFn: async () => {
      const { data, error } = await supabase.from('agencies').select('*').maybeSingle();
      if (error) throw error;
      return data;
    },
  });
  const agency = agencyQuery.data;
  const isOwner = broker?.role === 'Dono' && broker.agencyId === agency?.id;
  const membersQuery = useQuery({
    queryKey: ['agency_members', user.id, agency?.id],
    queryFn: async () => {
      const { data, error } = await supabase.from('agency_members')
        .select('user_id, role, profiles:user_id(full_name, creci, telefone, avatar_url)')
        .eq('agency_id', agency.id).order('created_at');
      if (error) throw error;
      return data;
    },
    enabled: !!agency?.id,
  });
  const invitationsQuery = useQuery({
    queryKey: ['agency_invitations', user.id],
    queryFn: async () => {
      const { data, error } = await supabase.from('agency_invitations').select('*')
        .eq('status', 'Pendente').order('created_at', { ascending: false });
      if (error) throw error;
      return data;
    },
  });
  const joinRequestsQuery = useQuery({
    queryKey: ['agency_join_requests', user.id, agency?.id],
    queryFn: async () => {
      const { data, error } = await supabase.from('agency_join_requests')
        .select('id,agency_id,user_id,requested_by_name,requested_by_creci,status,role,created_at')
        .order('created_at', { ascending: false });
      if (error) throw error;
      return data;
    },
  });
  const action = useMutation({
    mutationFn: async ({ rpc, args }: { rpc: string; args: Record<string, unknown> }) => {
      const { error } = await supabase.rpc(rpc, args);
      if (error) throw error;
    },
    onSuccess: async (_data, variables) => {
      if (variables.rpc === 'invite_agency_member') setEmail('');
      if (variables.rpc === 'create_agency') setName('');
      await Promise.all([
        queryClient.invalidateQueries({ queryKey: ['agency'] }),
        queryClient.invalidateQueries({ queryKey: ['agency_members'] }),
        queryClient.invalidateQueries({ queryKey: ['agency_invitations'] }),
        queryClient.invalidateQueries({ queryKey: ['agency_join_requests'] }),
        queryClient.invalidateQueries({ queryKey: ['profiles_all'] }),
        queryClient.invalidateQueries({ queryKey: ['brokers'] }),
      ]);
      await refreshProfile();
      toast.success(variables.rpc === 'request_agency_join' ? 'Solicitação enviada para a imobiliária.' : 'Alteração salva.');
    },
    onError: (error: any) => toast.error(error.message || 'Não foi possível concluir a alteração.'),
  });
  const pending = action.isPending;
  const invitations = invitationsQuery.data ?? [];
  const received = invitations.filter(i => i.email.toLowerCase() === user.email?.toLowerCase());
  const sent = invitations.filter(i => i.agency_id === agency?.id);
  const joinRequests = joinRequestsQuery.data ?? [];
  const myRequests = joinRequests.filter(request => request.user_id === user.id);
  const pendingManagerRequests = joinRequests.filter(request => request.agency_id === agency?.id && request.status === 'Pendente');

  const handleAgencySearch = async (event: React.FormEvent) => {
    event.preventDefault();
    const query = agencySearch.trim();
    if (query.length < 2) { toast.error('Digite ao menos 2 letras para buscar.'); return; }
    setSearching(true);
    setHasSearched(true);
    try {
      const { data, error } = await supabase.rpc('search_agencies', { p_query: query });
      if (error) throw error;
      setSearchResults(data ?? []);
    } catch (error: any) {
      setSearchResults([]);
      toast.error(error.message || 'Não foi possível buscar imobiliárias.');
    } finally { setSearching(false); }
  };

  if (agencyQuery.isLoading || invitationsQuery.isLoading || joinRequestsQuery.isLoading) return <div role="status" className="py-16 flex justify-center"><Loader2 className="animate-spin" aria-label="Carregando imobiliária" /></div>;
  if (agencyQuery.error || invitationsQuery.error || joinRequestsQuery.error) return <div role="alert" className="space-y-3 p-6 bg-white rounded-xl border">
    <p>Não foi possível carregar a imobiliária e os convites.</p>
    <button className={buttonClass} onClick={() => { void agencyQuery.refetch(); void invitationsQuery.refetch(); void joinRequestsQuery.refetch(); }}>Tentar novamente</button>
  </div>;

  return <div className="max-w-4xl space-y-6">
    <header>
      <h1 className="text-2xl font-bold text-gray-900 flex items-center gap-2"><Building2 aria-hidden="true" /> Minha imobiliária</h1>
      <p className="text-gray-600 mt-2">Organize sua equipe e acompanhe os vínculos da imobiliária.</p>
    </header>

    {received.length > 0 && <section aria-labelledby="received-title" className="bg-white border border-gray-200 rounded-xl p-6 space-y-4">
      <h2 id="received-title" className="text-lg font-bold">Convites recebidos</h2>
      {received.map(invitation => {
        const expired = new Date(invitation.expires_at) <= new Date();
        return <div key={invitation.id} className="flex flex-wrap items-center justify-between gap-3 border-t pt-4">
          <div><p className="font-semibold">{invitation.agency_name}</p><p className="text-sm text-gray-600">{roleLabels[invitation.role]} · {expired ? 'Convite expirado' : 'Válido até ' + new Date(invitation.expires_at).toLocaleDateString('pt-BR')}</p></div>
          {!expired && <div className="flex gap-2">
            <button className={buttonClass} disabled={pending || !!broker?.agencyId} onClick={() => action.mutate({ rpc: 'respond_agency_invitation', args: { p_invitation_id: invitation.id, p_accept: true } })}>Aceitar</button>
            <button className="px-4 py-2 border rounded-lg disabled:opacity-50" disabled={pending} onClick={() => action.mutate({ rpc: 'respond_agency_invitation', args: { p_invitation_id: invitation.id, p_accept: false } })}>Recusar</button>
          </div>}
        </div>;
      })}
      {!!broker?.agencyId && <p className="text-sm text-gray-600">Você já tem um vínculo ativo. Para aceitar outro convite, primeiro é necessário encerrar o vínculo atual.</p>}
    </section>}

    {!agency && <section aria-labelledby="search-agency-title" className="bg-white border border-gray-200 rounded-xl p-6 space-y-4">
      <h2 id="search-agency-title" className="text-lg font-bold flex items-center gap-2"><Search size={20} aria-hidden="true" /> Encontrar uma imobiliária</h2>
      <p className="text-sm text-gray-600">Busque pelo nome e envie um pedido. A gestora decide se aceita e qual será seu vínculo.</p>
      <form className="flex flex-col sm:flex-row gap-3" onSubmit={handleAgencySearch}>
        <label className="sr-only" htmlFor="agency-search">Nome da imobiliária</label>
        <input id="agency-search" className={inputClass} value={agencySearch} onChange={e => setAgencySearch(e.target.value)} minLength={2} maxLength={160} placeholder="Ex.: Imobiliária Costa" disabled={searching} />
        <button className={buttonClass + ' inline-flex items-center justify-center gap-2 whitespace-nowrap'} disabled={searching || agencySearch.trim().length < 2}>
          {searching ? <Loader2 size={18} className="animate-spin" aria-hidden="true" /> : <Search size={18} aria-hidden="true" />} Buscar
        </button>
      </form>
      {hasSearched && !searching && searchResults.length === 0 && <p role="status" className="text-sm text-gray-500">Nenhuma imobiliária encontrada com esse nome.</p>}
      {searchResults.length > 0 && <ul className="divide-y divide-gray-100">
        {searchResults.map(result => {
          const existingRequest = myRequests.find(request => request.agency_id === result.id && request.status === 'Pendente');
          const wasDeclined = myRequests.some(request => request.agency_id === result.id && request.status === 'Recusado');
          return <li key={result.id} className="py-3 flex flex-wrap items-center justify-between gap-3">
            <div><p className="font-semibold">{result.nome}</p>{existingRequest && <p className="text-sm text-amber-700">Pedido enviado · aguardando resposta da gestora</p>}{!existingRequest && wasDeclined && <p className="text-sm text-gray-600">Seu pedido anterior foi recusado.</p>}</div>
            <button type="button" className={buttonClass} disabled={pending || !!existingRequest || !!broker?.agencyId} onClick={() => action.mutate({ rpc: 'request_agency_join', args: { p_agency_id: result.id } })}>
              {existingRequest ? 'Aguardando resposta' : wasDeclined ? 'Solicitar novamente' : 'Solicitar entrada'}
            </button>
          </li>;
        })}
      </ul>}
      {myRequests.length > 0 && <div className="space-y-2 pt-2"><h3 className="font-semibold">Meus pedidos anteriores</h3>{myRequests.filter(request => request.status !== 'Pendente').slice(0, 5).map(request => <p key={request.id} className="text-sm text-gray-600">{request.status === 'Aceito' ? 'Aceito' : 'Recusado'} · {new Date(request.created_at).toLocaleDateString('pt-BR')}</p>)}</div>}
    </section>}

    {!agency && <section className="bg-white border border-gray-200 rounded-xl p-6 space-y-4">
      <h2 className="text-lg font-bold">Cadastre sua imobiliária</h2>
      <p className="text-gray-600">Você será a proprietária e poderá convidar sua equipe. Se recebeu um convite, aceite-o acima para participar de uma imobiliária existente.</p>
      <form className="space-y-3" onSubmit={e => { e.preventDefault(); action.mutate({ rpc: 'create_agency', args: { p_nome: name.trim() } }); }}>
        <label className="block font-medium" htmlFor="agency-name">Nome da imobiliária</label>
        <input id="agency-name" className={inputClass} value={name} onChange={e => setName(e.target.value)} minLength={2} maxLength={160} required disabled={pending} />
        <button className={buttonClass} disabled={pending}>Criar imobiliária</button>
      </form>
      {received.length === 0 && <p className="text-sm text-gray-500">Nenhum convite recebido. Convites aparecem nesta conta após a confirmação do email.</p>}
    </section>}

    {agency && <>
      <section className="bg-white border border-gray-200 rounded-xl p-6">
        <h2 className="text-xl font-bold">{agency.nome}</h2>
        <p className="text-gray-600 mt-1">Seu vínculo: {roleLabels[broker?.role] || 'Integrante'}</p>
        {broker?.role === 'Parceiro' && <p className="text-sm text-gray-600 mt-3">A parceria não libera acesso automático à carteira nem à equipe completa.</p>}
      </section>

      {isOwner && <section aria-labelledby="join-requests-title" className="bg-white border border-gray-200 rounded-xl p-6 space-y-4">
        <h2 id="join-requests-title" className="text-lg font-bold">Pedidos para entrar {pendingManagerRequests.length > 0 ? '(' + pendingManagerRequests.length + ')' : ''}</h2>
        {joinRequestsQuery.isLoading && <p role="status">Carregando pedidos...</p>}
        {!joinRequestsQuery.isLoading && pendingManagerRequests.length === 0 && <p className="text-sm text-gray-600">Nenhum pedido pendente. Novos pedidos aparecerão aqui para aprovação.</p>}
        <ul className="divide-y divide-gray-100">
          {pendingManagerRequests.map(request => <li key={request.id} className="py-4 space-y-3">
            <div><p className="font-semibold">{request.requested_by_name}</p><p className="text-sm text-gray-600">CRECI {request.requested_by_creci || 'não informado'} · Pedido em {new Date(request.created_at).toLocaleDateString('pt-BR')}</p></div>
            <div className="flex flex-col sm:flex-row gap-3 sm:items-end">
              <div className="flex-1"><label className="block font-medium mb-1" htmlFor={'request-role-' + request.id}>Vínculo ao aceitar</label><select id={'request-role-' + request.id} className={inputClass} value={requestRoles[request.id] || 'Colaborador'} onChange={e => setRequestRoles(current => ({ ...current, [request.id]: e.target.value as 'Colaborador' | 'Parceiro' }))} disabled={pending}><option value="Colaborador">Colaboradora</option><option value="Parceiro">Parceira</option></select></div>
              <div className="flex gap-2"><button type="button" className={buttonClass} disabled={pending} onClick={() => action.mutate({ rpc: 'review_agency_join_request', args: { p_request_id: request.id, p_accept: true, p_role: requestRoles[request.id] || 'Colaborador' } })}>Aceitar pedido</button><button type="button" className="px-4 py-2 border rounded-lg disabled:opacity-50" disabled={pending} onClick={() => action.mutate({ rpc: 'review_agency_join_request', args: { p_request_id: request.id, p_accept: false, p_role: null } })}>Recusar</button></div>
            </div>
          </li>)}
        </ul>
      </section>}

      <section aria-labelledby="team-title" className="bg-white border border-gray-200 rounded-xl p-6 space-y-4">
        <h2 id="team-title" className="text-lg font-bold flex items-center gap-2"><Users size={20} aria-hidden="true" /> Equipe</h2>
        {membersQuery.isLoading && <p role="status">Carregando equipe...</p>}
        {membersQuery.error && <p role="alert">Não foi possível carregar a equipe. <button className="underline" onClick={() => void membersQuery.refetch()}>Tentar novamente</button></p>}
        <ul className="divide-y divide-gray-100">
          {(membersQuery.data ?? []).map((member: any) => {
            const name = member.profiles?.full_name || 'Integrante';
            const whatsappNumber = getWhatsappNumber(member.profiles?.telefone);
            return <li key={member.user_id} className="py-3 flex flex-wrap items-center justify-between gap-3">
              <div className="flex min-w-0 items-center gap-3">
                <img
                  src={member.profiles?.avatar_url || `https://i.pravatar.cc/150?u=${member.user_id}`}
                  alt=""
                  aria-hidden="true"
                  className="h-8 w-8 shrink-0 rounded-full border border-gray-200 object-cover"
                />
                <div className="min-w-0">
                <div className="flex flex-wrap items-center gap-2">
                  <p className="font-medium">{name}{member.user_id === user.id ? ' (você)' : ''}</p>
                  {member.user_id !== user.id && (whatsappNumber ? (
                    <a
                      href={`https://wa.me/${whatsappNumber}`}
                      target="_blank"
                      rel="noopener noreferrer"
                      aria-label={`Conversar com ${name} pelo WhatsApp`}
                      className="inline-flex items-center gap-1.5 rounded-lg bg-green-50 px-2.5 py-1 text-sm font-medium text-green-700 transition-colors hover:bg-green-100"
                    >
                      <MessageCircle size={16} aria-hidden="true" /> WhatsApp
                    </a>
                  ) : (
                    <button
                      type="button"
                      disabled
                      title="Telefone não cadastrado ou inválido"
                      aria-label={`WhatsApp indisponível para ${name}: telefone não cadastrado ou inválido`}
                      className="inline-flex cursor-not-allowed items-center gap-1.5 rounded-lg bg-gray-50 px-2.5 py-1 text-sm font-medium text-gray-400"
                    >
                      <MessageCircle size={16} aria-hidden="true" /> WhatsApp
                    </button>
                  ))}
                </div>
                <p className="text-sm text-gray-600">{roleLabels[member.role]}</p>
                </div>
              </div>
              {isOwner && member.role !== 'Dono' && <button className="text-red-700 px-3 py-2 border border-red-200 rounded-lg disabled:opacity-50" disabled={pending} onClick={() => {
                if (window.confirm('Remover este vínculo e revogar o acesso à imobiliária?')) action.mutate({ rpc: 'remove_agency_member', args: { p_agency_id: agency.id, p_user_id: member.user_id } });
              }}>Remover vínculo</button>}
            </li>;
          })}
        </ul>
        {!isOwner && <button className="text-red-700 px-3 py-2 border border-red-200 rounded-lg disabled:opacity-50" disabled={pending} onClick={() => {
          if (window.confirm('Encerrar seu vínculo com esta imobiliária?')) action.mutate({ rpc: 'remove_agency_member', args: { p_agency_id: agency.id, p_user_id: user.id } });
        }}>Sair da imobiliária</button>}
      </section>

      {isOwner && <section className="bg-white border border-gray-200 rounded-xl p-6 space-y-4">
        <h2 className="text-lg font-bold flex items-center gap-2"><Mail size={20} aria-hidden="true" /> Convidar integrante</h2>
        <form className="space-y-4" onSubmit={e => { e.preventDefault(); action.mutate({ rpc: 'invite_agency_member', args: { p_agency_id: agency.id, p_email: email.trim(), p_role: role } }); }}>
          <div><label className="block font-medium mb-1" htmlFor="invite-email">Email da corretora</label><input id="invite-email" className={inputClass} type="email" maxLength={254} value={email} onChange={e => setEmail(e.target.value)} required disabled={pending} /></div>
              <div><label className="block font-medium mb-1" htmlFor="invite-role">Vínculo</label><select id="invite-role" className={inputClass} value={role} onChange={e => setRole(e.target.value)} disabled={pending}><option value="Colaborador">Colaborador(a)</option><option value="Parceiro">Parceiro(a)</option></select></div>
              <p className="text-sm text-gray-600">Colaborador(a) participa da equipe. Parceiro(a) tem acesso restrito. O convite ficará disponível na conta com esse email confirmado; nenhum email é enviado por este formulário.</p>
          <button className={buttonClass} disabled={pending}>Criar convite</button>
        </form>
        {sent.length > 0 && <div className="space-y-3 pt-4"><h3 className="font-semibold">Convites pendentes</h3>{sent.map(i => <div key={i.id} className="flex flex-wrap justify-between items-center gap-2 border-t pt-3"><div><p className="break-all">{i.email}</p><p className="text-sm text-gray-600">{roleLabels[i.role]} · {new Date(i.expires_at) <= new Date() ? 'Expirado' : 'Aguardando resposta'}</p></div><button className="px-3 py-2 border rounded-lg disabled:opacity-50" disabled={pending} onClick={() => action.mutate({ rpc: 'cancel_agency_invitation', args: { p_invitation_id: i.id } })}>Cancelar</button></div>)}</div>}
      </section>}
    </>}
  </div>;
}

