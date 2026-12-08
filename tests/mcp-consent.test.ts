import test from 'node:test';
import assert from 'node:assert/strict';
import type { SupabaseClient } from '@supabase/supabase-js';
import { linkBrokerIdentity } from '../server/mcp/consent';
import { createAccountBridge } from '../server/mcp/bridge';
import { McpAccessError } from '../server/mcp/auth';

const identity = { issuer: 'https://identity.example/', subject: 'auth0|one', clientId: 'web-app', scopes: ['crm:read'] };

test('consent uses the CRM user validated by Auth, independent of caller-supplied broker IDs', async () => {
  let saved: Record<string, unknown> | undefined;
  const database = {
    auth: { getUser: async (token: string) => ({
      data: { user: token === 'valid-crm-session' ? { id: 'broker-one' } : null }, error: null,
    }) },
    rpc: async (_name: string, params: Record<string, unknown>) => { saved = params; return { data: 'connection-one', error: null }; },
  } as unknown as SupabaseClient;
  const result = await linkBrokerIdentity(database, 'valid-crm-session', identity);
  assert.equal(result.brokerId, 'broker-one');
  assert.deepEqual(saved, {
    p_broker_id: 'broker-one', p_issuer: identity.issuer, p_subject: identity.subject, p_client_id: identity.clientId,
  });
  saved = undefined;
  await assert.rejects(linkBrokerIdentity(database, 'expired', identity), McpAccessError);
  assert.equal(saved, undefined);
});

test('account bridge validates OAuth, blocks hostile browser origins and never leaks upstream errors', async () => {
  let linked = 0;
  let targetClient: string | undefined;
  const handler = createAccountBridge({
    origins: ['https://crm.example'],
    linkTargets: { gemini: 'dedicated-gemini-client' },
    verifyIdentity: async headers => {
      if (headers.authorization !== 'Bearer valid') throw new McpAccessError(401, 'invalid_token');
      return identity;
    },
    identify: async () => { throw new Error('secret database diagnostic'); },
    link: async (token, verified, clientId) => {
      assert.equal(token, 'crm-token');
      assert.equal(verified.subject, identity.subject);
      linked++;
      targetClient = clientId;
      return { connectionId: 'connection', brokerId: 'broker-one' };
    },
  });
  const call = (body: unknown, origin = 'https://crm.example', bearer = 'Bearer valid') => handler(new Request('https://edge.example', {
    method: 'POST', headers: { Origin: origin, Authorization: bearer }, body: JSON.stringify(body),
  }));
  assert.equal((await call({ action: 'link' }, 'https://hostile.example')).status, 403);
  assert.equal((await call({ action: 'link' }, 'https://crm.example', 'Bearer invalid')).status, 401);
  assert.equal(linked, 0);
  const linkedResult = await call({ action: 'link', crmToken: 'crm-token', brokerId: 'attacker' });
  assert.equal(linkedResult.status, 200);
  assert.equal((await linkedResult.json()).brokerId, 'broker-one');
  assert.equal(linkedResult.headers.get('access-control-allow-origin'), 'https://crm.example');
  assert.equal(targetClient, identity.clientId);
  assert.equal((await call({ action: 'link', crmToken: 'crm-token', target: 'gemini' })).status, 200);
  assert.equal(targetClient, 'dedicated-gemini-client');
  const previousLinks = linked;
  assert.equal((await call({ action: 'link', crmToken: 'crm-token', target: 'attacker-client' })).status, 400);
  assert.equal(linked, previousLinks);
  const failed = await call({ action: 'identify' });
  assert.equal(failed.status, 503);
  assert.deepEqual(await failed.json(), { error: 'service_unavailable' });
  assert.equal((await call(null)).status, 400);
  assert.equal((await call({ action: 'unknown' })).status, 400);
});
