export const GOOGLE_CALENDAR_SCOPE = 'https://www.googleapis.com/auth/calendar.app.created';

export type FollowupActivity = { kind: 'followup'; recordId: string; action: string; dueOn: string; clientName: string };
export type VisitActivity = {
  kind: 'visit'; recordId: string; scheduledAt: string; clientName: string;
  propertyTitle: string; neighborhood: string; city: string;
};
export type CalendarActivity = FollowupActivity | VisitActivity;

function base64(bytes: Uint8Array) {
  let binary = '';
  for (let index = 0; index < bytes.length; index += 1) binary += String.fromCharCode(bytes[index]);
  return btoa(binary);
}
function fromBase64(value: string) {
  return Uint8Array.from(atob(value), character => character.charCodeAt(0));
}
function hex(bytes: Uint8Array) { return Array.from(bytes, byte => byte.toString(16).padStart(2, '0')).join(''); }

export async function hashOAuthState(state: string) {
  return hex(new Uint8Array(await crypto.subtle.digest('SHA-256', new TextEncoder().encode(state))));
}

export function deterministicCalendarEventId(kind: CalendarActivity['kind'], recordId: string) {
  const prefix = kind === 'followup' ? 'f' : 'v';
  const id = recordId.replace(/[^a-f0-9]/gi, '').toLowerCase();
  if (id.length !== 32) throw new Error('Invalid activity id');
  return prefix + id;
}

export function buildCalendarEvent(activity: CalendarActivity) {
  const privateProperties = { matchestateKind: activity.kind, matchestateId: activity.recordId };
  if (activity.kind === 'followup') {
    const nextDay = new Date(`${activity.dueOn}T00:00:00.000Z`);
    if (!Number.isFinite(nextDay.getTime())) throw new Error('Invalid follow-up date');
    nextDay.setUTCDate(nextDay.getUTCDate() + 1);
    const endDate = nextDay.toISOString().slice(0, 10);
    return {
      id: deterministicCalendarEventId(activity.kind, activity.recordId),
      summary: `Retorno · ${activity.clientName}`.slice(0, 120),
      description: activity.action.slice(0, 1000),
      start: { date: activity.dueOn }, end: { date: endDate },
      extendedProperties: { private: privateProperties },
    };
  }
  const startDate = new Date(activity.scheduledAt);
  if (!Number.isFinite(startDate.getTime())) throw new Error('Invalid visit time');
  const endDate = new Date(startDate.getTime() + 60 * 60 * 1000);
  const location = [activity.neighborhood, activity.city].filter(Boolean).join(', ');
  return {
    id: deterministicCalendarEventId(activity.kind, activity.recordId),
    summary: `Visita · ${activity.propertyTitle}`.slice(0, 120),
    description: `Atendimento de ${activity.clientName}`.slice(0, 1000),
    location: location.slice(0, 250),
    start: { dateTime: startDate.toISOString(), timeZone: 'America/Sao_Paulo' },
    end: { dateTime: endDate.toISOString(), timeZone: 'America/Sao_Paulo' },
    extendedProperties: { private: privateProperties },
  };
}

export function googleAuthorizationUrl(input: { clientId: string; redirectUri: string; state: string }) {
  const url = new URL('https://accounts.google.com/o/oauth2/v2/auth');
  url.search = new URLSearchParams({
    client_id: input.clientId,
    redirect_uri: input.redirectUri,
    response_type: 'code',
    scope: GOOGLE_CALENDAR_SCOPE,
    state: input.state,
    access_type: 'offline',
    prompt: 'consent',
    include_granted_scopes: 'true',
  }).toString();
  return url.toString();
}

export async function encryptRefreshToken(token: string, keyBase64: string) {
  const keyBytes = fromBase64(keyBase64);
  if (keyBytes.length !== 32) throw new Error('Calendar encryption key must be 32 bytes');
  const key = await crypto.subtle.importKey('raw', keyBytes, 'AES-GCM', false, ['encrypt']);
  const iv = crypto.getRandomValues(new Uint8Array(12));
  const ciphertext = await crypto.subtle.encrypt({ name: 'AES-GCM', iv }, key, new TextEncoder().encode(token));
  return `${base64(iv)}.${base64(new Uint8Array(ciphertext))}`;
}

export async function decryptRefreshToken(ciphertext: string, keyBase64: string) {
  const [ivText, encryptedText, ...extra] = ciphertext.split('.');
  const keyBytes = fromBase64(keyBase64);
  if (keyBytes.length !== 32 || !ivText || !encryptedText || extra.length) throw new Error('Invalid encrypted token');
  const key = await crypto.subtle.importKey('raw', keyBytes, 'AES-GCM', false, ['decrypt']);
  const plaintext = await crypto.subtle.decrypt({ name: 'AES-GCM', iv: fromBase64(ivText) }, key, fromBase64(encryptedText));
  return new TextDecoder().decode(plaintext);
}
