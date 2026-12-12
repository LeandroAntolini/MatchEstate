import type { McpIdentity } from './auth.js';
import { McpAccessError } from './auth.js';
import type { BrokerConnection } from './connection.js';

export interface AccountBridgeDependencies {
  origins: string[];
  verifyIdentity: (headers: { authorization?: string }) => Promise<McpIdentity>;
  identify: (identity: McpIdentity) => Promise<BrokerConnection>;
  linkTargets?: Record<string, string>;
  link: (crmToken: unknown, identity: McpIdentity, targetClientId: string) => Promise<{ connectionId: string; brokerId: string }>;
}

export function createAccountBridge(dependencies: AccountBridgeDependencies) {
  return async (request: Request): Promise<Response> => {
    const origin = request.headers.get('origin');
    const headers = new Headers({ 'Content-Type': 'application/json', 'Cache-Control': 'no-store', Vary: 'Origin' });
    if (origin && !dependencies.origins.includes(origin)) return new Response(null, { status: 403, headers });
    if (origin) headers.set('Access-Control-Allow-Origin', origin);
    headers.set('Access-Control-Allow-Headers', 'authorization, content-type');
    headers.set('Access-Control-Allow-Methods', 'POST, OPTIONS');
    if (request.method === 'OPTIONS') return new Response(null, { status: 204, headers });
    if (request.method !== 'POST') return new Response(null, { status: 405, headers });
    try {
      const identity = await dependencies.verifyIdentity({ authorization: request.headers.get('authorization') ?? undefined });
      const text = await request.text();
      if (text.length > 20000) return Response.json({ error: 'request_too_large' }, { status: 413, headers });
      let body;
      try { body = JSON.parse(text); } catch { return Response.json({ error: 'invalid_request' }, { status: 400, headers }); }
      if (!body || typeof body !== 'object') return Response.json({ error: 'invalid_request' }, { status: 400, headers });
      if (body.action === 'identify') {
        return Response.json(await dependencies.identify(identity), { headers });
      }
      if (body.action === 'link') {
        const targetClientId = body.target === undefined ? identity.clientId :
          typeof body.target === 'string' && Object.hasOwn(dependencies.linkTargets ?? {}, body.target) ? dependencies.linkTargets![body.target] : undefined;
        if (!targetClientId) return Response.json({ error: 'invalid_target' }, { status: 400, headers });
        return Response.json(await dependencies.link(body.crmToken, identity, targetClientId), { headers });
      }
      return Response.json({ error: 'invalid_action' }, { status: 400, headers });
    } catch (error) {
      return Response.json({ error: error instanceof McpAccessError ? error.code : 'service_unavailable' },
        { status: error instanceof McpAccessError ? error.status : 503, headers });
    }
  };
}
