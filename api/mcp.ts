import type { IncomingMessage, ServerResponse } from 'node:http';
import { readMcpConfig } from '../server/mcp/config.js';
import { createIdentityVerifier } from '../server/mcp/auth.js';
import { connectionResolverFromEnv } from '../server/mcp/connection.js';
import { createMcpHandler } from '../server/mcp/handler.js';

export default async function handler(request: IncomingMessage, response: ServerResponse) {
  const config = readMcpConfig(process.env);
  const resolveConnection = connectionResolverFromEnv(process.env);
  if (!config || !resolveConnection) {
    response.writeHead(503, { 'Cache-Control': 'no-store', 'Content-Type': 'application/json' });
    response.end(JSON.stringify({ error: 'integration_not_configured' }));
    return;
  }
  return createMcpHandler(config, {
    verifyIdentity: createIdentityVerifier(config), resolveConnection,
  })(request, response);
}
