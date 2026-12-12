import { WebStandardStreamableHTTPServerTransport } from '@modelcontextprotocol/sdk/server/webStandardStreamableHttp.js';
import type { SupabaseClient } from '@supabase/supabase-js';
import { createIdentityServer } from './server.ts';
import { McpAccessError } from './auth.ts';
import type { McpIdentity } from './auth.ts';
import type { BrokerConnection } from './connection.ts';
import { protectedResourceMetadata } from './config.ts';
import type { McpConfig } from './config.ts';

interface McpDependencies {
  verifyIdentity: (headers: { authorization?: string }) => Promise<McpIdentity>;
  resolveConnection: (identity: McpIdentity) => Promise<BrokerConnection>;
  database?: Pick<SupabaseClient, 'from'>;
}

export function createWebMcpHandler(config: McpConfig, dependencies: McpDependencies, mountPath = new URL(config.resource).pathname) {
  const metadataUrl = config.resource + '/.well-known/oauth-protected-resource';
  return async (request: Request): Promise<Response> => {
    const url = new URL(request.url);
    const headers = new Headers({ 'Cache-Control': 'no-store' });
    if (url.pathname === mountPath + '/.well-known/oauth-protected-resource' && request.method === 'GET') {
      return Response.json(protectedResourceMetadata(config), { headers });
    }
    if (url.pathname.replace(/\/$/, '') !== mountPath) {
      return Response.json({ error: 'not_found' }, { status: 404, headers });
    }
    const origin = request.headers.get('origin');
    const browserOrigins = [new URL(config.resource).origin, ...(config.browserOrigins ?? [])];
    if (origin && !browserOrigins.includes(origin)) return new Response(null, { status: 403, headers });
    if (origin) { headers.set('Access-Control-Allow-Origin', origin); headers.set('Vary', 'Origin'); }
    if (request.method === 'OPTIONS') {
      headers.set('Access-Control-Allow-Headers', 'authorization, content-type, mcp-protocol-version');
      headers.set('Access-Control-Allow-Methods', 'POST, OPTIONS');
      return new Response(null, { status: 204, headers });
    }
    try {
      const identity = await dependencies.verifyIdentity({ authorization: request.headers.get('authorization') ?? undefined });
      await dependencies.resolveConnection(identity);
      if (request.method !== 'POST') return new Response(null, { status: 405, headers: { ...Object.fromEntries(headers), Allow: 'POST' } });
      const server = createIdentityServer(identity, dependencies.resolveConnection, dependencies.database);
      const transport = new WebStandardStreamableHTTPServerTransport({
        sessionIdGenerator: undefined, enableJsonResponse: true, maxRequestBodySize: 65536,
      });
      await server.connect(transport);
      try {
        const result = await transport.handleRequest(request);
        for (const [key, value] of headers) result.headers.set(key, value);
        return result;
      } finally { await server.close(); }
    } catch (error) {
      const status = error instanceof McpAccessError ? error.status : 503;
      if (status === 401 || (error instanceof McpAccessError && error.code === 'insufficient_scope')) {
        headers.set('WWW-Authenticate', `Bearer resource_metadata="${metadataUrl}", scope="crm:read"`);
      }
      return Response.json({ error: error instanceof McpAccessError ? error.code : 'service_unavailable' }, { status, headers });
    }
  };
}

