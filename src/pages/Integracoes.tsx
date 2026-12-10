import { useEffect, useState } from 'react';
import { Link, useLocation, useNavigate } from 'react-router-dom';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { useAuth } from '../components/AuthProvider';
import { supabase } from '../integrations/supabase/client';
import { readSupabaseConfig } from '../integrations/supabase/config';
import { finishMcpLogin, getMcpAuthClient, mcpAuthConfig } from '../lib/mcp-auth';
import toast from 'react-hot-toast';
import { disconnectGoogleCalendar, googleCalendarStatus, startGoogleCalendarConnection } from '../lib/google-calendar';
import { disconnectGoogleDrive, googleDriveStatus, startGoogleDriveConnection } from '../lib/google-drive';

const targets = [
  { key: 'internal', label: 'Verificação no MatchEstate', clientId: mcpAuthConfig.clientId },
  ...(mcpAuthConfig.geminiClientId && mcpAuthConfig.geminiResourceUrl ? [
    { key: 'gemini', label: 'Gemini', clientId: mcpAuthConfig.geminiClientId },
  ] : []),
];

export default function Integracoes() {
  const { user, session, loading } = useAuth();
  const location = useLocation();
  const navigate = useNavigate();
  const queryClient = useQueryClient();
  const isCallback = location.pathname === '/integracoes/auth0/callback';
  const [identity, setIdentity] = useState<string | null>(null);
  const [problem, setProblem] = useState('');
  const [busy, setBusy] = useState(false);
  const [accessResult, setAccessResult] = useState('');
  const [calendarBusy, setCalendarBusy] = useState(false);
  const [driveBusy, setDriveBusy] = useState(false);
  const calendar = useQuery({ queryKey: ['google_calendar_status', user?.id], enabled: !!user, queryFn: googleCalendarStatus, retry: false });
  const drive = useQuery({ queryKey: ['google_drive_status', user?.id], enabled: !!user, queryFn: googleDriveStatus, retry: false });
  const [target, setTarget] = useState(() => sessionStorage.getItem('matchestate-mcp-target') ??
    (mcpAuthConfig.geminiClientId ? 'gemini' : 'internal'));
  const selectedTarget = targets.find(item => item.key === target);
  const configured = !!(mcpAuthConfig.domain && mcpAuthConfig.clientId && mcpAuthConfig.audience);
  const connections = useQuery({
    queryKey: ['mcp_connections', user?.id], enabled: !!user && configured,
    queryFn: async () => {
      const { data, error } = await supabase.from('mcp_connections')
        .select('id,created_at,expires_at,revoked_at,oauth_client_id').eq('broker_id', user!.id)
        .order('created_at', { ascending: false });
      if (error) throw error;
      return data ?? [];
    },
  });
  useEffect(() => {
    if (!isCallback || !configured) return;
    let active = true;
    void finishMcpLogin().then(async () => {
      const profile = await getMcpAuthClient().getUser();
      if (active) {
        setIdentity(profile?.name ?? profile?.sub ?? 'Identidade autenticada');
        window.history.replaceState(null, '', '/integracoes/auth0/callback');
      }
    }).catch(() => { if (active) setProblem('O login expirou ou foi cancelado. Volte às integrações para tentar novamente.'); });
    return () => { active = false; };
  }, [isCallback, configured]);
  useEffect(() => {
    const result = new URLSearchParams(location.search).get('googleCalendar');
    if (!result) return;
    if (result === 'connected') { toast.success('Agenda do Google conectada.'); void queryClient.invalidateQueries({ queryKey: ['google_calendar_status'] }); }
    else if (result === 'cancelled') toast('Conexão com o Google Agenda cancelada.');
    else toast.error('Não foi possível conectar a Agenda do Google. Confira as credenciais OAuth.');
    navigate('/integracoes', { replace: true });
  }, [location.search, navigate, queryClient]);

  useEffect(() => {
    const result = new URLSearchParams(location.search).get('googleDrive');
    if (!result) return;
    if (result === 'connected') { toast.success('Google Drive conectado para pesquisa.'); void queryClient.invalidateQueries({ queryKey: ['google_drive_status'] }); }
    else if (result === 'cancelled') toast('Conexão com o Google Drive cancelada.');
    else toast.error('Não foi possível conectar o Google Drive. Confira as credenciais OAuth.');
    navigate('/integracoes', { replace: true });
  }, [location.search, navigate, queryClient]);

  async function connectCalendar() {
    setCalendarBusy(true);
    try { window.location.assign(await startGoogleCalendarConnection()); }
    catch (error) { toast.error((error as Error).message); setCalendarBusy(false); }
  }
  async function disconnectCalendar() {
    setCalendarBusy(true);
    try { await disconnectGoogleCalendar(); await queryClient.invalidateQueries({ queryKey: ['google_calendar_status'] }); toast.success('Agenda desconectada.'); }
    catch (error) { toast.error((error as Error).message); }
    finally { setCalendarBusy(false); }
  }

  async function connectDrive() {
    setDriveBusy(true);
    try { window.location.assign(await startGoogleDriveConnection()); }
    catch (error) { toast.error((error as Error).message); setDriveBusy(false); }
  }
  async function disconnectDrive() {
    setDriveBusy(true);
    try { await disconnectGoogleDrive(); await queryClient.invalidateQueries({ queryKey: ['google_drive_status'] }); toast.success('Google Drive desconectado do MatchEstate.'); }
    catch (error) { toast.error((error as Error).message); }
    finally { setDriveBusy(false); }
  }

  async function start() {
    setBusy(true); setProblem('');
    try {
      sessionStorage.setItem('matchestate-mcp-broker', user!.id);
      sessionStorage.setItem('matchestate-mcp-target', target);
      await getMcpAuthClient().loginWithRedirect();
    } catch { setProblem('Não foi possível abrir o login. Tente novamente.'); setBusy(false); }
  }
  async function link() {
    setBusy(true); setProblem('');
    try {
      if (!session || !selectedTarget || sessionStorage.getItem('matchestate-mcp-broker') !== user?.id) {
        throw new Error('A conta do CRM mudou. Reinicie a conexão nas integrações.');
      }
      const oauthToken = await getMcpAuthClient().getTokenSilently();
      const crm = readSupabaseConfig(import.meta.env).config;
      if (!crm) throw new Error('Não foi possível acessar o CRM.');
      const response = await fetch(crm.url + '/functions/v1/mcp-account', {
        method: 'POST', headers: { Authorization: 'Bearer ' + oauthToken, 'Content-Type': 'application/json' },
        body: JSON.stringify({ action: 'link', crmToken: session.access_token, target }),
      });
      if (!response.ok) throw new Error('Não foi possível vincular. Confira sua sessão e tente novamente.');
      sessionStorage.removeItem('matchestate-mcp-broker');
      sessionStorage.removeItem('matchestate-mcp-target');
      await queryClient.invalidateQueries({ queryKey: ['mcp_connections'] });
      toast.success(selectedTarget.label + ' autorizado para consulta.');
      navigate('/integracoes', { replace: true });
    } catch (error) { setProblem((error as Error).message); } finally { setBusy(false); }
  }
  async function revoke(id: string) {
    setBusy(true); setProblem(''); setAccessResult('');
    try {
      const { data, error } = await supabase.from('mcp_connections').update({ revoked_at: new Date().toISOString() })
        .eq('id', id).eq('broker_id', user!.id).select('id').maybeSingle();
      if (error || !data) throw new Error();
      await queryClient.invalidateQueries({ queryKey: ['mcp_connections'] });
      toast.success('Conexão revogada.');
    } catch { setProblem('Não foi possível revogar. Atualize e tente novamente.'); } finally { setBusy(false); }
  }
  async function checkAccess() {
    setBusy(true); setProblem(''); setAccessResult('');
    let client: import('@modelcontextprotocol/sdk/client/index.js').Client | undefined;
    try {
      const oauthToken = await getMcpAuthClient().getTokenSilently();
      const [{ Client }, { StreamableHTTPClientTransport }] = await Promise.all([
        import('@modelcontextprotocol/sdk/client/index.js'),
        import('@modelcontextprotocol/sdk/client/streamableHttp.js'),
      ]);
      client = new Client({ name: 'matchestate-access-check', version: '1.0.0' });
      await client.connect(new StreamableHTTPClientTransport(new URL('/api/mcp', window.location.origin), {
        requestInit: { headers: { Authorization: 'Bearer ' + oauthToken } },
      }));
      const result = await client.callTool({ name: 'minha_conexao', arguments: {} });
      const broker = result.structuredContent as { name?: string; role?: string } | undefined;
      if (result.isError || !broker?.name || !broker.role) throw new Error('invalid_identity');
      setAccessResult('Acesso autorizado para ' + broker.name + ' · ' + broker.role + '.');
    } catch (error) {
      if ((error as { code?: number }).code === 403) {
        setAccessResult('Acesso bloqueado. Não há vínculo ativo para esta identidade.');
      } else {
        setProblem('Não foi possível verificar a identidade. Conecte sua identidade novamente e tente verificar o acesso.');
      }
    } finally {
      if (client) await client.close().catch(() => undefined);
      setBusy(false);
    }
  }
  if (loading) return <p role="status" className="p-8">Carregando sua conta...</p>;
  if (!user) return <main className="p-8 space-y-4"><p>Entre na sua conta do CRM e reinicie a conexão nas integrações.</p><Link to="/login" className="underline">Entrar no MatchEstate</Link></main>;
  return <main className="max-w-3xl mx-auto p-6 space-y-6">
    <Link to="/configuracoes" className="text-secondary underline">Voltar às configurações</Link>
    <h1 className="text-2xl font-bold">Assistentes de IA</h1>
    <section className="bg-white border rounded-2xl p-6 space-y-3"><h2 className="font-semibold">Google Agenda</h2><p className="text-sm text-gray-600">Sincronize retornos e visitas escolhidos em Meu dia. O MatchEstate usa um calendário próprio chamado “MatchEstate”.</p>
      {calendar.isLoading ? <p role="status">Verificando conexão...</p> : calendar.data?.connected ? <div className="flex items-center justify-between gap-3"><p role="status">Conectado · {calendar.data.calendarName ?? 'MatchEstate'}</p><button disabled={calendarBusy} onClick={() => void disconnectCalendar()} className="underline disabled:opacity-50">Desconectar</button></div> : <><p className="text-sm">{calendar.error ? 'A integração ainda não está configurada no servidor.' : 'Nenhuma agenda conectada.'}</p><button disabled={calendarBusy || !!calendar.error} onClick={() => void connectCalendar()} className="bg-secondary text-white rounded-lg px-4 py-2 disabled:opacity-50">{calendarBusy ? 'Abrindo Google...' : 'Conectar Google Agenda'}</button></>}
    </section>
    <section className="bg-white border rounded-2xl p-6 space-y-3"><h2 className="font-semibold">Pesquisa nas pastas do Google Drive</h2>
      <p className="text-sm text-gray-600">Permite pesquisar o conteúdo de pastas do Drive cadastradas em Construtoras, incluindo subpastas, tabelas e imagens. O MatchEstate só apresenta resultados que estejam dentro desses links cadastrados e não altera os arquivos.</p>
      <p className="text-sm text-gray-600">A autorização do Google é somente leitura. A tela do Google pode descrever um acesso mais amplo à conta Drive; no CRM, a busca fica limitada às pastas cadastradas. Para usar a busca por conteúdo de arquivos, o Google exige a permissão Drive de leitura ampla, que pode exigir validação e avaliação de segurança se o app for liberado para todos os corretores.</p>
      {drive.isLoading ? <p role="status">Verificando conexão...</p> : drive.data?.connected ? <div className="flex items-center justify-between gap-3"><p role="status">Google Drive conectado</p><button disabled={driveBusy} onClick={() => void disconnectDrive()} className="underline disabled:opacity-50">Desconectar</button></div> : <><p className="text-sm">{drive.error ? 'A integração ainda não está configurada no servidor.' : 'Nenhum Google Drive conectado.'}</p><button disabled={driveBusy || !!drive.error} onClick={() => void connectDrive()} className="bg-secondary text-white rounded-lg px-4 py-2 disabled:opacity-50">{driveBusy ? 'Abrindo Google...' : 'Conectar Google Drive'}</button></>}
      <p className="text-xs text-gray-500">A desconexão remove o acesso do MatchEstate; para revogar também a autorização Google, faça isso nas configurações da sua Conta Google.</p>
    </section>
    {!configured ? <p role="status">A conexão com assistentes está sendo configurada.</p> : <>
      <section className="bg-white border rounded-2xl p-6 space-y-4">
        {isCallback ? <>
          <h2 className="font-semibold">Confirmar vínculo com o CRM</h2>
          {identity ? <><p>Autorizar {selectedTarget?.label ?? 'aplicativo selecionado'} com a identidade {identity} para consultar a conta {user.email}.</p>
            <p className="text-sm text-gray-600">Permissão de consulta, válida por 30 dias. Você pode revogar a qualquer momento.</p>
            <button disabled={busy} onClick={() => void link()} className="bg-secondary text-white rounded-lg px-4 py-2 disabled:opacity-50">Confirmar vínculo</button></> : !problem && <p role="status">Concluindo o login...</p>}
          <Link to="/integracoes" className="block underline">Cancelar e voltar</Link>
        </> : <>
          <label className="block space-y-2"><span>Aplicativo que poderá consultar sua conta</span>
            <select value={target} disabled={busy} onChange={event => setTarget(event.target.value)} className="block w-full border rounded-lg px-3 py-2">
              {targets.map(item => <option key={item.key} value={item.key}>{item.label}</option>)}
            </select>
          </label>
          <button disabled={busy || !selectedTarget} onClick={() => void start()} className="bg-secondary text-white rounded-lg px-4 py-2 disabled:opacity-50">Autorizar {selectedTarget?.label ?? 'aplicativo'}</button>
          {target === 'gemini' && <p className="text-sm text-gray-600 break-all">Endereço MCP · {mcpAuthConfig.geminiResourceUrl}</p>}
        </>}
      </section>
      <section className="space-y-3"><h2 className="font-semibold">Conexões autorizadas</h2>
        <button disabled={busy} onClick={() => void checkAccess()} className="text-secondary underline disabled:opacity-50">Verificar acesso do teste no MatchEstate</button>
        {accessResult && <p role="status">{accessResult}</p>}
        {connections.isLoading ? <p role="status">Carregando conexões...</p> : connections.error ? <p role="alert">Não foi possível carregar as conexões.</p> : !connections.data?.length ? <p>Você ainda não tem conexões autorizadas.</p> :
          connections.data.map(connection => {
            const active = !connection.revoked_at && new Date(connection.expires_at).getTime() > Date.now();
            return <div key={connection.id} className="bg-white border rounded-xl p-4 flex items-center justify-between gap-3">
              <div><p>{targets.find(item => item.clientId === connection.oauth_client_id)?.label ?? 'Aplicativo de consulta'}</p><p className="text-sm text-gray-500">{connection.revoked_at ? 'Revogada' : active ? 'Ativa até ' + new Date(connection.expires_at).toLocaleDateString('pt-BR') : 'Expirada'}</p></div>
              {active && <button disabled={busy} onClick={() => void revoke(connection.id)} className="underline disabled:opacity-50">Revogar</button>}
            </div>;
          })}
      </section>
    </>}
    {problem && <p role="alert" className="text-red-700">{problem}</p>}
  </main>;
}
