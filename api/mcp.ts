import type { IncomingMessage, ServerResponse } from 'node:http';
import { readMcpConfig } from '../server/mcp/config.js';
import { createIdentityVerifier } from '../server/mcp/auth.js';
import type { BrokerConnection } from '../server/mcp/connection.js';
import { McpAccessError } from '../server/mcp/auth.js';
import { createMcpHandler } from '../server/mcp/handler.js';

export default async function handler(request: IncomingMessage, response: ServerResponse) {
  const config = readMcpConfig(process.env);
  const bridgeUrl = process.env.MCP_BRIDGE_URL;
  if (!config || !bridgeUrl?.startsWith('https://')) {
    response.writeHead(503, { 'Cache-Control': 'no-store', 'Content-Type': 'application/json' });
    response.end(JSON.stringify({ error: 'integration_not_configured' }));
    return;
  }
  return createMcpHandler(config, {
    verifyIdentity: createIdentityVerifier(config),
    resolveConnection: async () => {
      const result = await fetch(bridgeUrl, {
        method: 'POST', headers: { Authorization: request.headers.authorization!, 'Content-Type': 'application/json' },
        body: JSON.stringify({ action: 'identify' }), signal: AbortSignal.timeout(10000),
      });
      if (result.status === 401 || result.status === 403) throw new McpAccessError(result.status, 'connection_required');
      if (!result.ok) throw new Error('Connection lookup failed');
      return await result.json() as BrokerConnection;
    },
  })(request, response);
}
