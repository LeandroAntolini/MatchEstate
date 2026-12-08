import type { IncomingMessage, ServerResponse } from 'node:http';
import { protectedResourceMetadata, readMcpConfig } from '../server/mcp/config.js';

export default function handler(request: IncomingMessage, response: ServerResponse) {
  const config = readMcpConfig(process.env);
  response.setHeader('Cache-Control', 'no-store');
  if (request.method !== 'GET') { response.writeHead(405, { Allow: 'GET' }).end(); return; }
  response.setHeader('Content-Type', 'application/json');
  response.writeHead(config ? 200 : 503);
  response.end(JSON.stringify(config ? protectedResourceMetadata(config) : { error: 'integration_not_configured' }));
}
