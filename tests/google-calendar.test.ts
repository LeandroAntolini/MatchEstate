import test from 'node:test';
import assert from 'node:assert/strict';
import {
  buildCalendarEvent, decryptRefreshToken, deterministicCalendarEventId,
  encryptRefreshToken, GOOGLE_CALENDAR_SCOPE, googleAuthorizationUrl, hashOAuthState,
} from '../server/integrations/google-calendar';

const recordId = 'c1a8edca-0474-4f89-8b39-29dcb03d7f58';

test('OAuth requests only the app-created calendar scope with offline access and state', () => {
  const url = new URL(googleAuthorizationUrl({
    clientId: 'client-id', redirectUri: 'https://project.supabase.co/functions/v1/google-calendar', state: 'random-state',
  }));
  assert.equal(url.origin, 'https://accounts.google.com');
  assert.equal(url.searchParams.get('scope'), GOOGLE_CALENDAR_SCOPE);
  assert.equal(url.searchParams.get('access_type'), 'offline');
  assert.equal(url.searchParams.get('state'), 'random-state');
});

test('OAuth state is hashed and event IDs are deterministic Google-safe IDs', async () => {
  assert.equal(await hashOAuthState('random-state'), await hashOAuthState('random-state'));
  assert.notEqual(await hashOAuthState('random-state'), 'random-state');
  assert.equal(deterministicCalendarEventId('visit', recordId), 'vc1a8edca04744f898b3929dcb03d7f58');
  assert.throws(() => deterministicCalendarEventId('visit', 'invalid'));
});

test('follow-ups become all-day events without exporting the client name into the description', () => {
  const event = buildCalendarEvent({ kind: 'followup', recordId, action: 'Retornar ligação', dueOn: '2026-12-09', clientName: 'Ana Silva' });
  assert.equal(event.summary, 'Retorno · Ana Silva');
  assert.equal(event.description, 'Retornar ligação');
  assert.deepEqual(event.start, { date: '2026-12-09' });
  assert.deepEqual(event.end, { date: '2026-12-10' });
});

test('visits use São Paulo time and expose only neighborhood-level location', () => {
  const event = buildCalendarEvent({ kind: 'visit', recordId, scheduledAt: '2026-12-10T15:00:00-03:00', clientName: 'Ana Silva', propertyTitle: 'Apartamento Praia Azul', neighborhood: 'Praia da Costa', city: 'Vila Velha' });
  assert.equal(event.location, 'Praia da Costa, Vila Velha');
  assert.deepEqual(event.start, { dateTime: '2026-12-10T18:00:00.000Z', timeZone: 'America/Sao_Paulo' });
  assert.deepEqual(event.end, { dateTime: '2026-12-10T19:00:00.000Z', timeZone: 'America/Sao_Paulo' });
});

test('refresh tokens are encrypted at rest and tampering is rejected', async () => {
  const key = btoa(String.fromCharCode(...new Uint8Array(32).fill(7)));
  const encrypted = await encryptRefreshToken('refresh-token-value', key);
  assert.notEqual(encrypted, 'refresh-token-value');
  assert.equal(await decryptRefreshToken(encrypted, key), 'refresh-token-value');
  await assert.rejects(decryptRefreshToken(encrypted, btoa(String.fromCharCode(...new Uint8Array(32).fill(8)))));
});
