import { createClient } from '@supabase/supabase-js';
import {
  buildCalendarEvent, decryptRefreshToken, deterministicCalendarEventId,
  encryptRefreshToken, googleAuthorizationUrl, hashOAuthState,
} from '../../../server/integrations/google-calendar.ts';
import { GOOGLE_DRIVE_READONLY_SCOPE } from '../../../server/integrations/google-drive.ts';

const supabaseUrl = Deno.env.get('SUPABASE_URL')!;
const serviceKey = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!;
const clientId = Deno.env.get('GOOGLE_CLIENT_ID') ?? '';
const clientSecret = Deno.env.get('GOOGLE_CLIENT_SECRET') ?? '';
const encryptionKey = Deno.env.get('GOOGLE_TOKEN_ENCRYPTION_KEY') ?? '';
const redirectUri = Deno.env.get('GOOGLE_CALENDAR_REDIRECT_URI') ?? `${supabaseUrl}/functions/v1/google-calendar`;
const appOrigin = Deno.env.get('GOOGLE_CALENDAR_APP_ORIGIN') ?? '';
const allowedOrigins = new Set([appOrigin, ...(Deno.env.get('GOOGLE_CALENDAR_ALLOWED_ORIGINS') ?? '').split(',')].map(x => x.trim()).filter(Boolean));
const database = createClient(supabaseUrl, serviceKey, { auth: { persistSession: false, autoRefreshToken: false } });

function cors(origin: string | null) {
  const headers = new Headers({ 'Cache-Control': 'no-store', Vary: 'Origin' });
  if (origin && allowedOrigins.has(origin)) headers.set('Access-Control-Allow-Origin', origin);
  headers.set('Access-Control-Allow-Headers', 'authorization, apikey, content-type, x-client-info, x-supabase-api-version');
  headers.set('Access-Control-Allow-Methods', 'POST, GET, OPTIONS');
  return headers;
}
function json(body: unknown, status: number, headers: Headers) {
  headers.set('Content-Type', 'application/json');
  return new Response(JSON.stringify(body), { status, headers });
}
function redirect(path: string) {
  const destination = new URL(path, appOrigin);
  if (!appOrigin || destination.origin !== appOrigin) return new Response('Calendar OAuth is not configured', { status: 503 });
  return new Response(null, { status: 302, headers: { Location: destination.toString(), 'Cache-Control': 'no-store' } });
}
function oauthFailure(reason: string, detail?: Record<string, string | number>) {
  console.error('google_calendar_oauth_failure', { reason, ...detail });
  return redirect('/integracoes?googleCalendar=error');
}
function stateString() {
  const bytes = crypto.getRandomValues(new Uint8Array(32));
  return btoa(String.fromCharCode(...bytes)).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/g, '');
}
async function brokerFor(request: Request) {
  const header = request.headers.get('authorization') ?? '';
  if (!/^Bearer [^\s]+$/i.test(header)) return null;
  const { data, error } = await database.auth.getUser(header.slice(7));
  return error || !data.user ? null : data.user.id;
}
async function googleToken(brokerId: string) {
  const { data: connection, error } = await database.from('google_calendar_connections')
    .select('calendar_id,refresh_token_ciphertext').eq('broker_id', brokerId).is('disconnected_at', null).maybeSingle();
  if (error || !connection?.refresh_token_ciphertext) throw new Error('calendar_not_connected');
  const refreshToken = await decryptRefreshToken(connection.refresh_token_ciphertext, encryptionKey);
  const response = await fetch('https://oauth2.googleapis.com/token', {
    method: 'POST', headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
    body: new URLSearchParams({ client_id: clientId, client_secret: clientSecret, refresh_token: refreshToken, grant_type: 'refresh_token' }),
  });
  const result = await response.json();
  if (!response.ok || typeof result.access_token !== 'string') throw new Error('calendar_token_refresh_failed');
  return { accessToken: result.access_token as string, calendarId: connection.calendar_id as string };
}
async function googleFetch(accessToken: string, path: string, init: RequestInit = {}) {
  return fetch(`https://www.googleapis.com/calendar/v3${path}`, {
    ...init,
    headers: { Authorization: `Bearer ${accessToken}`, 'Content-Type': 'application/json', ...(init.headers ?? {}) },
  });
}
async function deleteEvent(accessToken: string, calendarId: string, eventId: string) {
  const response = await googleFetch(`/calendars/${encodeURIComponent(calendarId)}/events/${encodeURIComponent(eventId)}`, { method: 'DELETE' });
  if (!response.ok && response.status !== 404) throw new Error('calendar_event_delete_failed');
}

async function canAccessClient(brokerId: string, client: { id: string; corretor_id: string; agency_id: string | null; visibilidade: string }) {
  if (client.corretor_id === brokerId && client.visibilidade === 'Privado') return true;
  if (!client.agency_id || client.visibilidade !== 'Agencia') return false;
  const { data: membership } = await database.from('agency_members').select('agency_id,role').eq('user_id', brokerId).maybeSingle();
  if (membership?.agency_id !== client.agency_id) return false;
  if (['Dono', 'Colaborador'].includes(membership.role ?? '')) return true;
  if (membership.role !== 'Parceiro') return false;
  const { data: share } = await database.from('resource_shares').select('client_id').eq('user_id', brokerId)
    .eq('agency_id', client.agency_id).eq('client_id', client.id).maybeSingle();
  return !!share;
}

async function canAccessProperty(brokerId: string, property: { id: string; corretor_id: string; agency_id: string | null; visibilidade: string }) {
  if (property.corretor_id === brokerId && property.visibilidade === 'Privado') return true;
  if (!property.agency_id || property.visibilidade !== 'Agencia') return false;
  const { data: membership } = await database.from('agency_members').select('agency_id,role').eq('user_id', brokerId).maybeSingle();
  if (membership?.agency_id !== property.agency_id) return false;
  if (['Dono', 'Colaborador'].includes(membership.role ?? '')) return true;
  if (membership.role !== 'Parceiro') return false;
  const { data: share } = await database.from('resource_shares').select('property_id').eq('user_id', brokerId)
    .eq('agency_id', property.agency_id).eq('property_id', property.id).maybeSingle();
  return !!share;
}

async function loadActivity(brokerId: string, kind: 'followup' | 'visit', recordId: string) {
  if (kind === 'followup') {
    const { data, error } = await database.from('client_followups')
      .select('client_id,action,due_on,clients!inner(id,nome,corretor_id,agency_id,visibilidade,status)')
      .eq('client_id', recordId).neq('clients.status', 'Inativo').maybeSingle();
    if (error || !data) throw new Error('activity_unavailable');
    const client = data.clients as { id: string; nome: string; corretor_id: string; agency_id: string | null; visibilidade: string; status: string };
    if (!await canAccessClient(brokerId, client)) throw new Error('activity_unavailable');
    if (!data.due_on || !data.action) throw new Error('activity_not_schedulable');
    return { kind: 'followup' as const, recordId: data.client_id, action: data.action, dueOn: data.due_on, clientName: client.nome };
  }

  const { data, error } = await database.from('client_visits')
    .select('id,client_id,property_id,scheduled_at,status,clients!inner(id,nome,corretor_id,agency_id,visibilidade,status),properties!inner(id,titulo,bairro,cidade,corretor_id,agency_id,visibilidade)')
    .eq('id', recordId).maybeSingle();
  if (error || !data) throw new Error('activity_unavailable');
  const client = data.clients as { id: string; nome: string; corretor_id: string; agency_id: string | null; visibilidade: string; status: string };
  const property = data.properties as { id: string; titulo: string; bairro: string; cidade: string; corretor_id: string; agency_id: string | null; visibilidade: string };
  if (client.status === 'Inativo' || !await canAccessClient(brokerId, client)) throw new Error('activity_unavailable');
  if (!await canAccessProperty(brokerId, property)) throw new Error('activity_unavailable');
  return {
    kind: 'visit' as const, recordId: data.id, scheduledAt: data.scheduled_at,
    clientName: client.nome, propertyTitle: property.titulo, neighborhood: property.bairro, city: property.cidade,
    status: data.status,
  };
}

async function syncActivity(brokerId: string, kind: 'followup' | 'visit', recordId: string, enabled: boolean) {
  const { data: existing, error: existingError } = await database.from('google_calendar_items').select('event_id')
    .eq('broker_id', brokerId).eq('kind', kind).eq('record_id', recordId).maybeSingle();
  if (existingError) throw new Error('calendar_sync_state_unavailable');
  if (!enabled) {
    const { data: connection, error: connectionError } = await database.from('google_calendar_connections').select('calendar_id').eq('broker_id', brokerId).is('disconnected_at', null).maybeSingle();
    if (connectionError) throw new Error('calendar_status_unavailable');
    if (connection?.calendar_id) {
      const { accessToken } = await googleToken(brokerId);
      const eventId = existing?.event_id ?? deterministicCalendarEventId(kind, recordId);
      await deleteEvent(accessToken, connection.calendar_id, eventId);
    }
    const { error: deleteError } = await database.from('google_calendar_items').delete()
      .eq('broker_id', brokerId).eq('kind', kind).eq('record_id', recordId);
    if (deleteError) throw new Error('calendar_sync_state_failed');
    return { synced: false };
  }

  const connection = await googleToken(brokerId);
  const activity = await loadActivity(brokerId, kind, recordId);
  if ('status' in activity && activity.status === 'Cancelada') {
    const eventId = deterministicCalendarEventId(kind, recordId);
    await deleteEvent(connection.accessToken, connection.calendarId, eventId);
    await database.from('google_calendar_items').delete().eq('broker_id', brokerId).eq('kind', kind).eq('record_id', recordId);
    return { synced: false };
  }
  const event = buildCalendarEvent(activity);
  const eventPath = `/calendars/${encodeURIComponent(connection.calendarId)}/events/${encodeURIComponent(event.id)}`;
  const existingEvent = await googleFetch(connection.accessToken, eventPath);
  let response: Response;
  if (existingEvent.ok) {
    response = await googleFetch(connection.accessToken, eventPath, { method: 'PATCH', body: JSON.stringify(event) });
  } else if (existingEvent.status === 404) {
    response = await googleFetch(connection.accessToken, `/calendars/${encodeURIComponent(connection.calendarId)}/events`, { method: 'POST', body: JSON.stringify(event) });
    if (response.status === 409) response = await googleFetch(connection.accessToken, eventPath, { method: 'PATCH', body: JSON.stringify(event) });
  } else throw new Error('calendar_event_lookup_failed');
  if (!response.ok) throw new Error('calendar_event_sync_failed');
  const eventId = deterministicCalendarEventId(kind, recordId);
  const { error } = await database.from('google_calendar_items').upsert({ broker_id: brokerId, kind, record_id: recordId, event_id: eventId, updated_at: new Date().toISOString() });
  if (error) throw new Error('calendar_sync_state_failed');
  return { synced: true };
}

async function callback(request: Request) {
  const url = new URL(request.url);
  const state = url.searchParams.get('state') ?? '';
  const code = url.searchParams.get('code') ?? '';
  const stateHash = await hashOAuthState(state);
  const { data: driveState } = await database.from('google_drive_oauth_states')
    .select('broker_id,expires_at,consumed_at').eq('state_hash', stateHash).maybeSingle();
  if (driveState) {
    if (driveState.consumed_at || Date.parse(driveState.expires_at) <= Date.now()) return redirect('/integracoes?googleDrive=error');
    const { data: consumed } = await database.from('google_drive_oauth_states').update({ consumed_at: new Date().toISOString() })
      .eq('state_hash', stateHash).is('consumed_at', null).select('broker_id').maybeSingle();
    if (!consumed) return redirect('/integracoes?googleDrive=error');
    if (url.searchParams.has('error') || !code) return redirect('/integracoes?googleDrive=cancelled');
    const exchange = await fetch('https://oauth2.googleapis.com/token', {
      method: 'POST', headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
      body: new URLSearchParams({ code, client_id: clientId, client_secret: clientSecret, redirect_uri: redirectUri, grant_type: 'authorization_code' }),
    });
    const tokenData = await exchange.json();
    const scopes = typeof tokenData.scope === 'string' ? tokenData.scope.split(' ') : [];
    if (!exchange.ok || typeof tokenData.access_token !== 'string' || !scopes.includes(GOOGLE_DRIVE_READONLY_SCOPE)) {
      console.error('google_drive_oauth_failure', { reason: 'scope_or_token_exchange_failed', status: exchange.status });
      return redirect('/integracoes?googleDrive=error');
    }
    const { data: previous } = await database.from('google_drive_connections').select('refresh_token_ciphertext')
      .eq('broker_id', consumed.broker_id).maybeSingle();
    const refreshToken = typeof tokenData.refresh_token === 'string' ? tokenData.refresh_token : null;
    if (!refreshToken && !previous?.refresh_token_ciphertext) return redirect('/integracoes?googleDrive=error');
    const tokenCipher = refreshToken ? await encryptRefreshToken(refreshToken, encryptionKey) : previous!.refresh_token_ciphertext;
    const { error } = await database.from('google_drive_connections').upsert({
      broker_id: consumed.broker_id, refresh_token_ciphertext: tokenCipher, granted_scopes: scopes,
      connected_at: new Date().toISOString(), disconnected_at: null, updated_at: new Date().toISOString(),
    });
    if (error) {
      console.error('google_drive_oauth_failure', { reason: 'connection_save_failed' });
      return redirect('/integracoes?googleDrive=error');
    }
    return redirect('/integracoes?googleDrive=connected');
  }
  const { data: oauthState, error: stateError } = await database.from('google_calendar_oauth_states')
    .select('broker_id,expires_at,consumed_at').eq('state_hash', stateHash).maybeSingle();
  if (stateError || !oauthState || oauthState.consumed_at || Date.parse(oauthState.expires_at) <= Date.now()) return oauthFailure('state_invalid');
  const { data: consumed } = await database.from('google_calendar_oauth_states').update({ consumed_at: new Date().toISOString() })
    .eq('state_hash', stateHash).is('consumed_at', null).select('broker_id').maybeSingle();
  if (!consumed) return oauthFailure('state_replay');
  if (url.searchParams.has('error') || !code) return redirect('/integracoes?googleCalendar=cancelled');

  const exchange = await fetch('https://oauth2.googleapis.com/token', {
    method: 'POST', headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
    body: new URLSearchParams({ code, client_id: clientId, client_secret: clientSecret, redirect_uri: redirectUri, grant_type: 'authorization_code' }),
  });
  const tokenData = await exchange.json();
  if (!exchange.ok || typeof tokenData.access_token !== 'string') return oauthFailure('token_exchange_failed', { status: exchange.status, providerError: typeof tokenData.error === 'string' ? tokenData.error : 'unknown' });
  if (typeof tokenData.scope !== 'string' || !tokenData.scope.split(' ').includes('https://www.googleapis.com/auth/calendar.app.created')) return oauthFailure('calendar_scope_missing');
  const { data: previous } = await database.from('google_calendar_connections').select('calendar_id,refresh_token_ciphertext')
    .eq('broker_id', consumed.broker_id).maybeSingle();
  const refreshToken = typeof tokenData.refresh_token === 'string' ? tokenData.refresh_token : null;
  if (!refreshToken && !previous?.refresh_token_ciphertext) return oauthFailure('refresh_token_missing');
  let calendarId = previous?.calendar_id as string | undefined;
  if (!calendarId) {
    const calendarResponse = await fetch('https://www.googleapis.com/calendar/v3/calendars', {
      method: 'POST', headers: { Authorization: `Bearer ${tokenData.access_token}`, 'Content-Type': 'application/json' },
      body: JSON.stringify({ summary: 'MatchEstate', timeZone: 'America/Sao_Paulo', description: 'Atividades sincronizadas pelo MatchEstate.' }),
    });
    const calendar = await calendarResponse.json();
    if (!calendarResponse.ok || typeof calendar.id !== 'string') return oauthFailure('calendar_create_failed', { status: calendarResponse.status, providerError: typeof calendar.error?.status === 'string' ? calendar.error.status : 'unknown' });
    calendarId = calendar.id;
  }
  const tokenCipher = refreshToken ? await encryptRefreshToken(refreshToken, encryptionKey) : previous!.refresh_token_ciphertext;
  const { error } = await database.from('google_calendar_connections').upsert({
    broker_id: consumed.broker_id, calendar_id: calendarId, refresh_token_ciphertext: tokenCipher,
    connected_at: new Date().toISOString(), disconnected_at: null, updated_at: new Date().toISOString(),
  });
  if (error) return oauthFailure('connection_save_failed');
  return redirect('/integracoes?googleCalendar=connected');
}

Deno.serve(async (request: Request) => {
  const origin = request.headers.get('origin');
  const headers = cors(origin);
  if (origin && !allowedOrigins.has(origin)) return new Response(null, { status: 403, headers });
  if (request.method === 'OPTIONS') return new Response(null, { status: 204, headers });
  if (request.method === 'GET') return callback(request);
  if (request.method !== 'POST') return json({ error: 'method_not_allowed' }, 405, headers);
  if (!clientId || !clientSecret || !encryptionKey || !appOrigin || !allowedOrigins.size) return json({ error: 'calendar_not_configured' }, 503, headers);

  const brokerId = await brokerFor(request);
  if (!brokerId) return json({ error: 'unauthorized' }, 401, headers);
  const raw = await request.text();
  if (raw.length > 8192) return json({ error: 'request_too_large' }, 413, headers);
  let body: Record<string, unknown>;
  try { body = JSON.parse(raw); } catch { return json({ error: 'invalid_request' }, 400, headers); }

  if (body.action === 'status') {
    const { data, error } = await database.from('google_calendar_connections').select('calendar_id,connected_at').eq('broker_id', brokerId).is('disconnected_at', null).maybeSingle();
    if (error) return json({ error: 'calendar_status_unavailable' }, 503, headers);
    return json({ connected: !!data, calendarName: data ? 'MatchEstate' : null }, 200, headers);
  }
  if (body.action === 'item-status') {
    if ((body.kind !== 'followup' && body.kind !== 'visit') || typeof body.recordId !== 'string' ||
      !/^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(body.recordId)) {
      return json({ error: 'invalid_activity' }, 400, headers);
    }
    const { data, error } = await database.from('google_calendar_items').select('record_id')
      .eq('broker_id', brokerId).eq('kind', body.kind).eq('record_id', body.recordId).maybeSingle();
    if (error) return json({ error: 'calendar_status_unavailable' }, 503, headers);
    return json({ synced: !!data }, 200, headers);
  }
  if (body.action === 'authorize') {
    const state = stateString();
    const stateHash = await hashOAuthState(state);
    const { error } = await database.from('google_calendar_oauth_states').insert({ state_hash: stateHash, broker_id: brokerId, expires_at: new Date(Date.now() + 10 * 60_000).toISOString() });
    if (error) return json({ error: 'calendar_authorization_unavailable' }, 503, headers);
    return json({ authorizationUrl: googleAuthorizationUrl({ clientId, redirectUri, state }) }, 200, headers);
  }
  if (body.action === 'sync') {
    if ((body.kind !== 'followup' && body.kind !== 'visit') || typeof body.recordId !== 'string' ||
      !/^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(body.recordId) || typeof body.enabled !== 'boolean') {
      return json({ error: 'invalid_activity' }, 400, headers);
    }
    try { return json(await syncActivity(brokerId, body.kind, body.recordId, body.enabled), 200, headers); }
    catch (error) {
      const code = error instanceof Error && ['activity_unavailable', 'activity_not_schedulable', 'calendar_not_connected'].includes(error.message) ? error.message : 'calendar_sync_failed';
      return json({ error: code }, code === 'calendar_not_connected' ? 412 : code === 'activity_unavailable' ? 404 : code === 'activity_not_schedulable' ? 422 : 502, headers);
    }
  }
  if (body.action === 'unlink') {
    const { data: connection, error } = await database.from('google_calendar_connections').select('refresh_token_ciphertext').eq('broker_id', brokerId).is('disconnected_at', null).maybeSingle();
    if (error) return json({ error: 'calendar_disconnect_failed' }, 503, headers);
    if (connection?.refresh_token_ciphertext) {
      const refreshToken = await decryptRefreshToken(connection.refresh_token_ciphertext, encryptionKey);
      const revoked = await fetch('https://oauth2.googleapis.com/revoke', { method: 'POST', headers: { 'Content-Type': 'application/x-www-form-urlencoded' }, body: new URLSearchParams({ token: refreshToken }) });
      if (!revoked.ok && revoked.status !== 400) return json({ error: 'calendar_disconnect_failed' }, 502, headers);
      const { error: updateError } = await database.from('google_calendar_connections').update({
        refresh_token_ciphertext: null, disconnected_at: new Date().toISOString(), updated_at: new Date().toISOString(),
      }).eq('broker_id', brokerId);
      if (updateError) return json({ error: 'calendar_disconnect_failed' }, 503, headers);
      const { error: itemsError } = await database.from('google_calendar_items').delete().eq('broker_id', brokerId);
      if (itemsError) return json({ error: 'calendar_disconnect_failed' }, 503, headers);
    }
    return json({ connected: false }, 200, headers);
  }
  return json({ error: 'invalid_action' }, 400, headers);
});
