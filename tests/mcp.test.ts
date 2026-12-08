import test from 'node:test';
import assert from 'node:assert/strict';
import { createServer } from 'node:http';
import { generateKeyPair, SignJWT } from 'jose';
import { Client } from '@modelcontextprotocol/sdk/client/index.js';
import { StreamableHTTPClientTransport } from '@modelcontextprotocol/sdk/client/streamableHttp.js';
import { createIdentityVerifier, McpAccessError } from '../server/mcp/auth';
import { readMcpConfig, protectedResourceMetadata } from '../server/mcp/config';
import { createMcpHandler } from '../server/mcp/handler';

const config = {
  resource: 'https://crm.example/api/mcp', issuer: 'https://identity.example/',
  jwksUrl: 'https://identity.example/.well-known/jwks.json', clientIds: ['assistant'],
};
const keys = await generateKeyPair('RS256');
async function token(overrides: Record<string, unknown> = {}) {
  return new SignJWT({
    sub: 'external-a', iss: config.issuer, aud: config.resource, azp: 'assistant',
    scope: 'crm:read', iat: Math.floor(Date.now() / 1000), exp: Math.floor(Date.now() / 1000) + 300,
    ...overrides,
  }).setProtectedHeader({ alg: 'RS256' }).sign(keys.privateKey);
}
const verify = createIdentityVerifier(config, async () => keys.publicKey);

test('MCP stays disabled until its resource, issuer and approved clients are configured', () => {
  assert.equal(readMcpConfig({}), null);
  assert.equal(readMcpConfig({ MCP_ENABLED: 'true' }), null);
  const env = {
    MCP_ENABLED: 'true', MCP_RESOURCE_URL: config.resource, MCP_OAUTH_ISSUER: config.issuer,
    MCP_OAUTH_JWKS_URL: config.jwksUrl, MCP_OAUTH_CLIENT_IDS: 'assistant',
  };
  assert.deepEqual(readMcpConfig(env), config);
  assert.equal(readMcpConfig({ ...env, MCP_RESOURCE_URL: 'http://crm.example/api/mcp' }), null);
  assert.equal(readMcpConfig({ ...env, MCP_OAUTH_JWKS_URL: 'https://other.example/keys' }), null);
  assert.deepEqual(protectedResourceMetadata(config).scopes_supported, ['crm:read']);
  assert.equal(readMcpConfig({ ...env, MCP_BROWSER_ORIGINS: 'https://crm.example/path' }), null);
  assert.deepEqual(readMcpConfig({ ...env, MCP_BROWSER_ORIGINS: 'https://preview.example' })?.browserOrigins, ['https://preview.example']);
});

test('only signed tokens for this resource, issuer, client and scope identify the caller', async () => {
  assert.equal((await verify({ authorization: 'Bearer ' + await token() })).subject, 'external-a');
  for (const claims of [
    { aud: 'authenticated' }, { iss: 'https://other.example/' }, { azp: 'unapproved' },
    { exp: 1 }, { scope: 'openid' }, { sub: '' }, { client_id: 'conflicting' },
  ]) {
    await assert.rejects(verify({ authorization: 'Bearer ' + await token(claims) }), McpAccessError);
  }
  await assert.rejects(verify({}), McpAccessError);
  await assert.rejects(verify({ authorization: 'Bearer fake' }), McpAccessError);
  const otherKeys = await generateKeyPair('RS256');
  const forged = await new SignJWT({ sub: 'external-a' }).setProtectedHeader({ alg: 'RS256' }).sign(otherKeys.privateKey);
  await assert.rejects(verify({ authorization: 'Bearer ' + forged }), McpAccessError);
});

test('official MCP client discovers identity tool and isolates two brokers across requests', async () => {
  const revoked = new Set<string>();
  const handler = createMcpHandler(config, {
    verifyIdentity: verify,
    resolveConnection: async identity => {
      if (revoked.has(identity.subject)) throw new McpAccessError(403, 'connection_required');
      const brokerId = identity.subject === 'external-a' ? 'broker-a' : 'broker-b';
      return { brokerId, name: brokerId, role: 'Autônomo', agencyId: null, portfolios: ['pessoal'], permissions: ['crm:read'] };
    },
  });
  const http = createServer((request, response) => { void handler(request, response); });
  await new Promise<void>(resolve => http.listen(0, '127.0.0.1', resolve));
  const address = http.address() as { port: number };
  const url = new URL('http://127.0.0.1:' + address.port + '/api/mcp');
  const clients: Client[] = [];
  try {
    const unauthorized = await fetch(url, { method: 'POST' });
    assert.equal(unauthorized.status, 401);
    assert.match(unauthorized.headers.get('www-authenticate')!, /oauth-protected-resource/);
    const hostileOrigin = await fetch(url, { method: 'POST', headers: { Origin: 'https://attacker.example' } });
    assert.equal(hostileOrigin.status, 403);
    for (const subject of ['external-a', 'external-b']) {
      const accessToken = await token({ sub: subject });
      const client = new Client({ name: 'test-assistant', version: '1' });
      clients.push(client);
      await client.connect(new StreamableHTTPClientTransport(url, {
        requestInit: { headers: { Authorization: 'Bearer ' + accessToken } },
      }));
      const listed = await client.listTools();
      assert.deepEqual(listed.tools.map(tool => tool.name), ['minha_conexao']);
      assert.equal(listed.tools[0].annotations?.readOnlyHint, true);
      const result = await client.callTool({ name: 'minha_conexao', arguments: {} });
      assert.equal((result.structuredContent as Record<string, unknown>)?.brokerId, subject === 'external-a' ? 'broker-a' : 'broker-b');
    }
    revoked.add('external-a');
    await assert.rejects(clients[0].callTool({ name: 'minha_conexao', arguments: {} }));
    const secondResult = await clients[1].callTool({ name: 'minha_conexao', arguments: {} });
    assert.equal((secondResult.structuredContent as Record<string, unknown>)?.brokerId, 'broker-b');
  } finally {
    await Promise.allSettled(clients.map(client => client.close()));
    await new Promise<void>((resolve, reject) => http.close(error => error ? reject(error) : resolve()));
  }
});
