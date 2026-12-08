import type { IncomingMessage, ServerResponse } from 'node:http';
import { McpServer } from '@modelcontextprotocol/sdk/server/mcp.js';
import { StreamableHTTPServerTransport } from '@modelcontextprotocol/sdk/server/streamableHttp.js';
import { McpAccessError } from './auth.js';
import type { McpIdentity } from './auth.js';
import type { McpConfig } from './config.js';
import type { BrokerConnection } from './connection.js';

export interface McpDependencies {
  verifyIdentity: (headers: IncomingMessage['headers']) => Promise<McpIdentity>;
  resolveConnection: (identity: McpIdentity) => Promise<BrokerConnection>;
}

export function createMcpHandler(config: McpConfig, dependencies: McpDependencies) {
  return async (request: IncomingMessage & { body?: unknown }, response: ServerResponse) => {
    response.setHeader('Cache-Control', 'no-store');
    if (!['POST', 'GET', 'DELETE'].includes(request.method ?? '')) {
      response.setHeader('Allow', 'POST, GET, DELETE');
      response.writeHead(405).end();
      return;
    }
    // Native clients may omit Origin. Browsers may call from the CRM only.
    const browserOrigins = [new URL(config.resource).origin, ...(config.browserOrigins ?? [])];
    if (request.headers.origin && !browserOrigins.includes(request.headers.origin)) {
      response.writeHead(403).end();
      return;
    }
    try {
      const identity = await dependencies.verifyIdentity(request.headers);
      await dependencies.resolveConnection(identity);
      if (request.method !== 'POST') {
        response.setHeader('Allow', 'POST');
        response.writeHead(405).end();
        return;
      }
      const server = new McpServer({ name: 'matchestate', version: '0.1.0' });
      server.registerTool('minha_conexao', {
        description: 'Consulta o corretor autenticado, suas carteiras disponíveis e as permissões desta conexão.',
        inputSchema: {},
        annotations: { readOnlyHint: true, destructiveHint: false, idempotentHint: true, openWorldHint: false },
      }, async () => {
        try {
          const broker = await dependencies.resolveConnection(identity);
          return { content: [{ type: 'text' as const, text: JSON.stringify(broker) }], structuredContent: { ...broker } };
        } catch {
          return { isError: true, content: [{ type: 'text' as const, text: 'A conexão perdeu acesso. Conecte novamente pelo MatchEstate.' }] };
        }
      });
      const transport = new StreamableHTTPServerTransport({ sessionIdGenerator: undefined, enableJsonResponse: true });
      response.on('close', () => { void server.close(); });
      await server.connect(transport);
      await transport.handleRequest(request, response, request.body);
    } catch (error) {
      if (response.headersSent) { response.end(); return; }
      const status = error instanceof McpAccessError ? error.status : 503;
      if (status === 401) {
        response.setHeader('WWW-Authenticate',
          `Bearer resource_metadata="${new URL('/.well-known/oauth-protected-resource', config.resource).href}", error="invalid_token"`);
      }
      response.writeHead(status, { 'Content-Type': 'application/json' });
      response.end(JSON.stringify({ error: error instanceof McpAccessError ? error.code : 'service_unavailable' }));
    }
  };
}
