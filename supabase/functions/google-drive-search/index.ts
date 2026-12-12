import { createClient } from '@supabase/supabase-js';
import { getDocument } from 'pdfjs-dist';
import { decryptRefreshToken, encryptRefreshToken, hashOAuthState } from '../../../server/integrations/google-calendar.ts';
import { googleDriveAuthorizationUrl, googleDriveFolderId, GOOGLE_DRIVE_READONLY_SCOPE } from '../../../server/integrations/google-drive.ts';

const supabaseUrl = Deno.env.get('SUPABASE_URL')!;
const serviceKey = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!;
const clientId = Deno.env.get('GOOGLE_CLIENT_ID') ?? '';
const clientSecret = Deno.env.get('GOOGLE_CLIENT_SECRET') ?? '';
const encryptionKey = Deno.env.get('GOOGLE_TOKEN_ENCRYPTION_KEY') ?? '';
const appOrigin = Deno.env.get('GOOGLE_CALENDAR_APP_ORIGIN') ?? '';
const allowedOrigins = new Set([appOrigin, ...(Deno.env.get('GOOGLE_CALENDAR_ALLOWED_ORIGINS') ?? '').split(',')].map(value => value.trim()).filter(Boolean));
const callbackUri = Deno.env.get('GOOGLE_CALENDAR_REDIRECT_URI') ?? `${supabaseUrl}/functions/v1/google-calendar`;
const database = createClient(supabaseUrl, serviceKey, { auth: { persistSession: false, autoRefreshToken: false } });
const MAX_FILES = 7000;
const MAX_FOLDERS = 120;
const MAX_DOCUMENTS_TO_READ = 12;
const MAX_RESULTS = 15;
const FOLDER_CACHE_TTL = 20_000;
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;
const IMAGE_MIME = new Set(['image/jpeg', 'image/png', 'image/webp', 'image/gif']);
const DOCUMENT_MIME = new Set(['application/pdf', 'application/vnd.google-apps.document', 'application/vnd.google-apps.spreadsheet']);

type DriveFile = { id: string; name: string; mimeType: string; parents?: string[]; webViewLink?: string; thumbnailLink?: string; modifiedTime?: string; size?: string; description?: string };
type CompanyRow = { id: string; created_by: string; agency_id: string | null; visibilidade: string; nome: string; materiais: unknown };
type SearchResult = { id: string; title: string; company: string; mimeType: string; modifiedTime?: string; url: string; snippet: string; images: Array<{ title: string; dataUrl: string; url: string }> };
const folderListingCache = new Map<string, { expiresAt: number; files: DriveFile[]; truncated: boolean }>();

function cors(origin: string | null) {
  const headers = new Headers({ 'Cache-Control': 'no-store', Vary: 'Origin' });
  if (origin && allowedOrigins.has(origin)) headers.set('Access-Control-Allow-Origin', origin);
  headers.set('Access-Control-Allow-Headers', 'authorization, apikey, content-type, x-client-info, x-supabase-api-version');
  headers.set('Access-Control-Allow-Methods', 'POST, OPTIONS');
  return headers;
}
function json(body: unknown, status: number, headers: Headers) {
  headers.set('Content-Type', 'application/json');
  return new Response(JSON.stringify(body), { status, headers });
}
async function brokerFor(request: Request) {
  const header = request.headers.get('authorization') ?? '';
  if (!/^Bearer [^\s]+$/i.test(header)) return null;
  const { data, error } = await database.auth.getUser(header.slice(7));
  return error || !data.user ? null : data.user.id;
}
function stateString() {
  const bytes = crypto.getRandomValues(new Uint8Array(32));
  return btoa(String.fromCharCode(...bytes)).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/g, '');
}
function normalize(value: string) { return value.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLocaleLowerCase('pt-BR'); }

async function getAccessToken(brokerId: string) {
  const { data, error } = await database.from('google_drive_connections')
    .select('refresh_token_ciphertext,granted_scopes').eq('broker_id', brokerId).is('disconnected_at', null).maybeSingle();
  if (error) throw new Error('drive_connection_unavailable');
  if (!data?.refresh_token_ciphertext || !data.granted_scopes?.includes(GOOGLE_DRIVE_READONLY_SCOPE)) throw new Error('drive_not_connected');
  const refreshToken = await decryptRefreshToken(data.refresh_token_ciphertext, encryptionKey);
  const response = await fetch('https://oauth2.googleapis.com/token', {
    method: 'POST', headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
    body: new URLSearchParams({ client_id: clientId, client_secret: clientSecret, refresh_token: refreshToken, grant_type: 'refresh_token' }),
  });
  const token = await response.json();
  if (!response.ok || typeof token.access_token !== 'string') throw new Error('drive_token_refresh_failed');
  return token.access_token as string;
}

async function driveList(accessToken: string, query: string, params: Record<string, string> = {}) {
  const url = new URL('https://www.googleapis.com/drive/v3/files');
  url.search = new URLSearchParams({
    q: query,
    fields: 'nextPageToken,files(id,name,mimeType,parents,webViewLink,thumbnailLink,modifiedTime,size,description)',
    pageSize: '1000',
    supportsAllDrives: 'true',
    includeItemsFromAllDrives: 'true',
    ...params,
  }).toString();
  const response = await fetch(url, { headers: { Authorization: `Bearer ${accessToken}` } });
  if (!response.ok) throw new Error('drive_search_failed');
  return await response.json() as { nextPageToken?: string; files?: DriveFile[] };
}
async function driveFolderChildren(accessToken: string, brokerId: string, folderId: string) {
  const key = `${brokerId}:${folderId}`;
  const cached = folderListingCache.get(key);
  if (cached && cached.expiresAt > Date.now()) return cached;
  const result = await driveList(accessToken, `'${folderId}' in parents and trashed = false`);
  const entry = { expiresAt: Date.now() + FOLDER_CACHE_TTL, files: result.files ?? [], truncated: !!result.nextPageToken };
  folderListingCache.set(key, entry);
  return entry;
}

async function readBytesLimited(response: Response, limit: number) {
  if (!response.body) return null;
  const declaredLength = Number(response.headers.get('content-length') ?? 0);
  if (declaredLength > limit) { await response.body.cancel(); return null; }
  const reader = response.body.getReader();
  const chunks: Uint8Array[] = [];
  let total = 0;
  while (true) {
    const { done, value } = await reader.read();
    if (done) break;
    total += value.length;
    if (total > limit) { await reader.cancel(); return null; }
    chunks.push(value);
  }
  const bytes = new Uint8Array(total);
  let offset = 0;
  for (const chunk of chunks) { bytes.set(chunk, offset); offset += chunk.length; }
  return bytes;
}
async function readTextLimited(response: Response, limit: number) {
  const bytes = await readBytesLimited(response, limit);
  return bytes ? new TextDecoder().decode(bytes) : '';
}

async function getLinkedFolders(brokerId: string) {
  const { data: membership, error: membershipError } = await database.from('agency_members').select('agency_id,role').eq('user_id', brokerId).maybeSingle();
  if (membershipError) throw new Error('company_list_unavailable');
  let companyQuery = database.from('construction_companies').select('id,created_by,agency_id,visibilidade,nome,materiais');
  if (membership?.agency_id && ['Dono', 'Colaborador'].includes(membership.role)) {
    companyQuery = companyQuery.or(`and(visibilidade.eq.Privado,created_by.eq.${brokerId}),and(visibilidade.eq.Agencia,agency_id.eq.${membership.agency_id})`);
  } else {
    companyQuery = companyQuery.eq('created_by', brokerId).eq('visibilidade', 'Privado');
  }
  const { data, error } = await companyQuery.order('nome').limit(200);
  if (error) throw new Error('company_list_unavailable');
  const companies = (data ?? []) as CompanyRow[];
  const roots: Array<{ id: string; company: string }> = [];
  for (const company of companies) {
    if (!Array.isArray(company.materiais)) continue;
    for (const material of company.materiais) {
      if (!material || typeof material !== 'object' || typeof (material as { url?: unknown }).url !== 'string') continue;
      const id = googleDriveFolderId((material as { url: string }).url);
      if (id) roots.push({ id, company: company.nome });
    }
  }
  return roots.filter((root, index, all) => all.findIndex(item => item.id === root.id) === index);
}

async function readText(accessToken: string, file: DriveFile) {
  if (file.mimeType === 'application/pdf') {
    const response = await fetch(`https://www.googleapis.com/drive/v3/files/${encodeURIComponent(file.id)}?alt=media`, { headers: { Authorization: `Bearer ${accessToken}` } });
    if (!response.ok) return '';
    const size = Number(file.size ?? 0);
    if (size > 8_000_000) return '';
    const bytes = await readBytesLimited(response, 8_000_000);
    if (!bytes) return '';
    try {
      const pdf = await getDocument({ data: bytes, useWorkerFetch: false, isEvalSupported: false, disableFontFace: true }).promise;
      const pages: string[] = [];
      for (let pageNumber = 1; pageNumber <= Math.min(pdf.numPages, 35); pageNumber++) {
        const page = await pdf.getPage(pageNumber);
        const content = await page.getTextContent();
        const rows = new Map<number, Array<{ x: number; text: string }>>();
        for (const item of content.items) {
          if (!('str' in item) || !item.str.trim() || !('transform' in item) || !Array.isArray(item.transform)) continue;
          const transform = item.transform as number[];
          const y = Math.round((transform[5] ?? 0) * 2) / 2;
          const row = rows.get(y) ?? [];
          row.push({ x: transform[4] ?? 0, text: item.str });
          rows.set(y, row);
        }
        pages.push([...rows.entries()].sort((left, right) => right[0] - left[0])
          .map(([, row]) => row.sort((left, right) => left.x - right.x).map(item => item.text).join(' ')).join('\n'));
      }
      await pdf.destroy();
      return pages.join('\n').slice(0, 100_000);
    } catch { return ''; }
  }
  if (!file.mimeType.startsWith('application/vnd.google-apps.')) return '';
  const mimeType = file.mimeType === 'application/vnd.google-apps.spreadsheet' ? 'text/csv' : 'text/plain';
  const response = await fetch(`https://www.googleapis.com/drive/v3/files/${encodeURIComponent(file.id)}/export?mimeType=${encodeURIComponent(mimeType)}`, { headers: { Authorization: `Bearer ${accessToken}` } });
  if (!response.ok) return '';
  return (await readTextLimited(response, 2_000_000)).slice(0, 100_000);
}

function excerpt(text: string, query: string) {
  const lines = text.split(/\r?\n/).map(line => line.replace(/\s+/g, ' ').trim()).filter(Boolean);
  if (!lines.length) return '';
  const terms = query.split(/\s+/).filter(word => word.length > 2).map(normalize);
  const queryLines = lines.filter(line => terms.some(term => normalize(line).includes(term))).slice(0, 2);
  const keyLines = lines.filter(line => /R\$|\d{2,3}[,.]\d{2}\s*(?:m²|m2)|\b(?:área|quartos|vagas|unidade)\b/i.test(line));
  const picked = [...new Set([...queryLines, ...keyLines.slice(0, queryLines.length ? 5 : 7)])];
  return (picked.length ? picked : lines.slice(0, 6)).join('\n').slice(0, 1400);
}

async function imageData(accessToken: string, url: string) {
  const thumbnail = new URL(url);
  if (thumbnail.protocol !== 'https:' || !(thumbnail.hostname === 'googleusercontent.com' || thumbnail.hostname.endsWith('.googleusercontent.com'))) return null;
  const response = await fetch(url, { headers: { Authorization: `Bearer ${accessToken}` } });
  if (!response.ok || !response.headers.get('content-type')?.startsWith('image/')) return null;
  const bytes = await readBytesLimited(response, 140_000);
  if (!bytes) return null;
  let binary = '';
  for (let index = 0; index < bytes.length; index += 0x8000) binary += String.fromCharCode(...bytes.subarray(index, index + 0x8000));
  return `data:${response.headers.get('content-type')};base64,${btoa(binary)}`;
}

async function searchDrive(accessToken: string, brokerId: string, query: string) {
  const roots = await getLinkedFolders(brokerId);
  if (!roots.length) return { results: [], truncated: false, reason: 'no_drive_folders' as const };
  const queryNorm = normalize(query);
  const stopWords = new Set(['de', 'do', 'da', 'dos', 'das', 'e', 'em', 'com', 'para', 'por', 'ate', 'até', 'um', 'uma']);
  const terms = [...new Set(queryNorm.split(/\s+/).filter(term => (term.length > 2 || /^\d{1,4}$/.test(term)) && !stopWords.has(term)))].sort((a, b) => b.length - a.length).slice(0, 4);
  const rootsById = new Map(roots.map(root => [root.id, root.company]));
  const folderNames = new Map<string, string>();
  const folderCompanies = new Map<string, string>();
  const folderParents = new Map<string, string>();
  const fileCompanies = new Map<string, string>();
  const files = new Map<string, DriveFile>();
  const queue = [...roots];
  const visited = new Set<string>();
  let truncated = false;
  while (queue.length && visited.size < MAX_FOLDERS && files.size < MAX_FILES) {
    const batch = queue.splice(0, 8).filter(folder => !visited.has(folder.id));
    for (const folder of batch) visited.add(folder.id);
    const lists = await Promise.all(batch.map(async folder => {
      try {
        if (rootsById.has(folder.id)) {
          const metadata = await fetch(`https://www.googleapis.com/drive/v3/files/${encodeURIComponent(folder.id)}?fields=id,name,mimeType&supportsAllDrives=true`, { headers: { Authorization: `Bearer ${accessToken}` } });
          if (!metadata.ok || (await metadata.json()).mimeType !== 'application/vnd.google-apps.folder') return { folder, files: [] as DriveFile[], truncated: false };
        }
        const result = await driveFolderChildren(accessToken, brokerId, folder.id);
        return { folder, files: result.files, truncated: result.truncated };
      } catch { return { folder, files: [] as DriveFile[], truncated: false }; }
    }));
    for (const { folder, files: children, truncated: pageTruncated } of lists) {
      if (pageTruncated) truncated = true;
      folderNames.set(folder.id, rootsById.has(folder.id) ? folder.company : folderNames.get(folder.id) ?? '');
      folderCompanies.set(folder.id, folder.company);
      for (const file of children) {
        if (files.size >= MAX_FILES) { truncated = true; break; }
        if (file.mimeType === 'application/vnd.google-apps.folder') {
          folderNames.set(file.id, file.name);
          folderCompanies.set(file.id, folder.company);
          folderParents.set(file.id, folder.id);
          if (!visited.has(file.id)) queue.push({ id: file.id, company: folder.company });
        } else {
          files.set(file.id, file);
          fileCompanies.set(file.id, folder.company);
        }
      }
    }
  }
  if (queue.length) truncated = true;
  const folderMatches = new Set([...folderNames].filter(([, name]) => terms.some(term => normalize(name).includes(term))).map(([id]) => id));
  const withinFolder = (parents: string[] = [], targets: Set<string>) => parents.some(parent => {
    let current: string | undefined = parent;
    const seenParents = new Set<string>();
    while (current && !seenParents.has(current)) {
      if (targets.has(current)) return true;
      seenParents.add(current);
      current = folderParents.get(current);
    }
    return false;
  });
  const docs = [...files.values()].filter(file => DOCUMENT_MIME.has(file.mimeType));
  const filenameMatches = docs.filter(file => terms.some(term => normalize(file.name).includes(term)));
  const folderDocs = docs.filter(file => !filenameMatches.some(match => match.id === file.id) && withinFolder(file.parents, folderMatches));
  const remainingDocs = folderMatches.size ? [] : docs.filter(file => !filenameMatches.some(match => match.id === file.id))
    .sort((a, b) => (b.modifiedTime ?? '').localeCompare(a.modifiedTime ?? '')).slice(0, MAX_DOCUMENTS_TO_READ);
  const selectedDocs = [...new Map([...filenameMatches, ...folderDocs, ...remainingDocs].map(file => [file.id, file])).values()];
  if (selectedDocs.length > MAX_DOCUMENTS_TO_READ) truncated = true;
  const parsed = await Promise.all(selectedDocs.slice(0, MAX_DOCUMENTS_TO_READ).map(async file => ({ file, text: (await readText(accessToken, file)).slice(0, 100_000) })));
  const matches = parsed.filter(({ file, text }) => {
    const haystack = normalize(`${file.name} ${text}`);
    return terms.some(term => haystack.includes(term)) || normalize(file.name).includes(queryNorm);
  });
  const results: SearchResult[] = matches.slice(0, MAX_RESULTS).map(({ file, text }) => ({
    id: file.id, title: file.name, company: fileCompanies.get(file.id) ?? 'Construtora', mimeType: file.mimeType, modifiedTime: file.modifiedTime,
    url: file.webViewLink ?? `https://drive.google.com/open?id=${encodeURIComponent(file.id)}`,
    snippet: excerpt(text || file.description || file.name, query), images: [],
  }));

  const imageFiles = [...files.values()].filter(file => IMAGE_MIME.has(file.mimeType) && (withinFolder(file.parents, folderMatches) || terms.some(term => normalize(file.name).includes(term)))).slice(0, 4);
  if (!results.length && folderMatches.size) {
    const folderId = [...folderMatches][0];
    const company = folderCompanies.get(folderId) ?? 'Construtora';
    results.push({ id: folderId, title: folderNames.get(folderId) || query, company, mimeType: 'application/vnd.google-apps.folder', url: `https://drive.google.com/drive/folders/${encodeURIComponent(folderId)}`, snippet: 'Pasta do empreendimento no Google Drive.', images: [] });
  }
  if (!results.length && imageFiles.length) {
    const image = imageFiles[0];
    results.push({ id: image.id, title: image.name, company: fileCompanies.get(image.id) ?? 'Construtora', mimeType: image.mimeType, modifiedTime: image.modifiedTime, url: image.webViewLink ?? `https://drive.google.com/open?id=${encodeURIComponent(image.id)}`, snippet: 'Imagem encontrada nas pastas das construtoras.', images: [] });
  }
  if (results.length && imageFiles.length) {
    const previews = await Promise.all(imageFiles.slice(0, 4).map(async file => file.thumbnailLink ? imageData(accessToken, file.thumbnailLink) : null));
    results[0].images = imageFiles.slice(0, 4).flatMap((file, index) => previews[index] ? [{ title: file.name, dataUrl: previews[index]!, url: file.webViewLink ?? `https://drive.google.com/open?id=${encodeURIComponent(file.id)}` }] : []);
  }
  return { results, truncated, reason: null };
}

Deno.serve(async (request: Request) => {
  const origin = request.headers.get('origin');
  const headers = cors(origin);
  if (origin && !allowedOrigins.has(origin)) return new Response(null, { status: 403, headers });
  if (request.method === 'OPTIONS') return new Response(null, { status: 204, headers });
  if (request.method !== 'POST') return json({ error: 'method_not_allowed' }, 405, headers);
  if (!clientId || !clientSecret || !encryptionKey || !appOrigin || !allowedOrigins.size) return json({ error: 'drive_not_configured' }, 503, headers);
  const brokerId = await brokerFor(request);
  if (!brokerId) return json({ error: 'unauthorized' }, 401, headers);
  const raw = await request.text();
  if (raw.length > 4096) return json({ error: 'request_too_large' }, 413, headers);
  let body: Record<string, unknown>;
  try { body = JSON.parse(raw); } catch { return json({ error: 'invalid_request' }, 400, headers); }

  if (body.action === 'status') {
    const { data, error } = await database.from('google_drive_connections').select('connected_at,granted_scopes').eq('broker_id', brokerId).is('disconnected_at', null).maybeSingle();
    if (error) return json({ error: 'drive_status_unavailable' }, 503, headers);
    return json({ connected: !!data?.granted_scopes?.includes(GOOGLE_DRIVE_READONLY_SCOPE), connectedAt: data?.connected_at ?? null }, 200, headers);
  }
  if (body.action === 'authorize') {
    const state = stateString();
    const stateHash = await hashOAuthState(state);
    const { error } = await database.from('google_drive_oauth_states').insert({ state_hash: stateHash, broker_id: brokerId, expires_at: new Date(Date.now() + 10 * 60_000).toISOString() });
    if (error) return json({ error: 'drive_authorization_unavailable' }, 503, headers);
    return json({ authorizationUrl: googleDriveAuthorizationUrl({ clientId, redirectUri: callbackUri, state }) }, 200, headers);
  }
  if (body.action === 'unlink') {
    const { error } = await database.from('google_drive_connections').update({ refresh_token_ciphertext: null, granted_scopes: [], disconnected_at: new Date().toISOString(), updated_at: new Date().toISOString() }).eq('broker_id', brokerId);
    if (error) return json({ error: 'drive_disconnect_failed' }, 503, headers);
    return json({ connected: false }, 200, headers);
  }
  if (body.action === 'search') {
    const query = typeof body.query === 'string' ? body.query.trim() : '';
    if (query.length < 2 || query.length > 120) return json({ error: 'invalid_query' }, 400, headers);
    try {
      const accessToken = await getAccessToken(brokerId);
      return json(await searchDrive(accessToken, brokerId, query), 200, headers);
    } catch (error) {
      const code = error instanceof Error && ['drive_not_connected', 'drive_connection_unavailable'].includes(error.message) ? error.message : 'drive_search_failed';
      return json({ error: code }, code === 'drive_not_connected' ? 412 : code === 'drive_connection_unavailable' ? 503 : 502, headers);
    }
  }
  return json({ error: 'invalid_action' }, 400, headers);
});
