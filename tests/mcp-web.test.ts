import test from 'node:test';
import assert from 'node:assert/strict';
import { Client } from '@modelcontextprotocol/sdk/client/index.js';
import { StreamableHTTPClientTransport } from '@modelcontextprotocol/sdk/client/streamableHttp.js';
import { createWebMcpHandler } from '../server/mcp/web-handler';
import { McpAccessError } from '../server/mcp/auth';

test('gateway mount keeps the public audience and discovery URL while matching the internal request path', async () => {
  const resource = 'https://project.supabase.co/functions/v1/mcp';
  const handler = createWebMcpHandler({
    resource, issuer: 'https://identity.example/', jwksUrl: 'https://identity.example/keys', clientIds: ['gemini'],
  }, {
    verifyIdentity: async () => { throw new McpAccessError(401, 'invalid_token'); },
    resolveConnection: async () => { throw new Error('must not resolve anonymous identity'); },
  }, '/mcp');
  const anonymous = await handler(new Request('http://gateway/mcp', { method: 'POST' }));
  assert.equal(anonymous.status, 401);
  assert.ok(anonymous.headers.get('www-authenticate')?.includes(resource + '/.well-known/oauth-protected-resource'));
  const metadata = await handler(new Request('http://gateway/mcp/.well-known/oauth-protected-resource'));
  assert.equal(metadata.status, 200);
  assert.equal((await metadata.json()).resource, resource);
  assert.equal((await handler(new Request('http://gateway/other'))).status, 404);
});

test('public MCP exposes discovery, authenticates the official client and blocks a revoked identity', async () => {
  const resource = 'https://project.supabase.co/functions/v1/mcp';
  let revoked = false;
  const handler = createWebMcpHandler({
    resource, issuer: 'https://identity.example/', jwksUrl: 'https://identity.example/keys', clientIds: ['gemini'],
  }, {
    verifyIdentity: async headers => {
      if (headers.authorization !== 'Bearer verified-token') throw new McpAccessError(401, 'invalid_token');
      return { issuer: 'https://identity.example/', subject: 'one', clientId: 'gemini', scopes: ['crm:read'] };
    },
    resolveConnection: async () => {
      if (revoked) throw new McpAccessError(403, 'connection_required');
      return { brokerId: 'one', name: 'Corretor 1', role: 'Autônomo', agencyId: null, portfolios: ['pessoal'], permissions: ['crm:read'] };
    },
  });
  const unauthorized = await handler(new Request(resource, { method: 'POST' }));
  assert.equal(unauthorized.status, 401);
  assert.match(unauthorized.headers.get('www-authenticate')!, /functions\/v1\/mcp\/\.well-known\/oauth-protected-resource/);
  const metadata = await handler(new Request(resource + '/.well-known/oauth-protected-resource'));
  assert.equal(metadata.status, 200);
  assert.equal((await metadata.json()).resource, resource);
  const client = new Client({ name: 'test-gemini-host', version: '1' });
  try {
    await client.connect(new StreamableHTTPClientTransport(new URL(resource), {
      requestInit: { headers: { Authorization: 'Bearer verified-token' } },
      fetch: (input, init) => handler(new Request(input, init)),
    }));
    assert.equal((await client.listTools()).tools[0].name, 'minha_conexao');
    const result = await client.callTool({ name: 'minha_conexao', arguments: {} });
    assert.equal((result.structuredContent as { name: string }).name, 'Corretor 1');
    revoked = true;
    await assert.rejects(client.callTool({ name: 'minha_conexao', arguments: {} }));
  } finally { await client.close(); }
});
