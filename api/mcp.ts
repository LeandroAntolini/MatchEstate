import type { IncomingMessage, ServerResponse } from 'node:http';

export default async function handler(request: IncomingMessage & { body?: unknown }, response: ServerResponse) {
  const functionUrl = process.env.MCP_FUNCTION_URL;
  if (!functionUrl) {
    response.writeHead(503, { 'Cache-Control': 'no-store', 'Content-Type': 'application/json' });
    response.end(JSON.stringify({ error: 'integration_not_configured' }));
    return;
  }

  let destination: URL;
  try {
    destination = new URL(functionUrl);
    if (destination.protocol !== 'https:' || destination.username || destination.password || destination.search || destination.hash) {
      throw new Error('Invalid MCP function URL');
    }
  } catch {
    response.writeHead(503, { 'Cache-Control': 'no-store', 'Content-Type': 'application/json' });
    response.end(JSON.stringify({ error: 'integration_not_configured' }));
    return;
  }

  if (request.method !== 'POST') {
    response.setHeader('Allow', 'POST');
    response.writeHead(405, { 'Cache-Control': 'no-store' }).end();
    return;
  }

  const authorization = request.headers.authorization;
  if (typeof authorization !== 'string' || !/^Bearer [^\s]+$/i.test(authorization)) {
    response.writeHead(401, { 'Cache-Control': 'no-store', 'Content-Type': 'application/json' });
    response.end(JSON.stringify({ error: 'invalid_token' }));
    return;
  }

  try {
    const upstream = await fetch(destination, {
      method: 'POST',
      headers: {
        Authorization: authorization,
        'Content-Type': typeof request.headers['content-type'] === 'string' ? request.headers['content-type'] : 'application/json',
        Accept: typeof request.headers.accept === 'string' ? request.headers.accept : 'application/json, text/event-stream',
        ...(typeof request.headers['mcp-protocol-version'] === 'string'
          ? { 'MCP-Protocol-Version': request.headers['mcp-protocol-version'] } : {}),
        ...(typeof request.headers.origin === 'string' ? { Origin: request.headers.origin } : {}),
      },
      body: typeof request.body === 'string' ? request.body : JSON.stringify(request.body ?? {}),
      signal: AbortSignal.timeout(30000),
    });

    const forwardedHeaders: Record<string, string> = { 'Cache-Control': 'no-store' };
    for (const name of ['content-type', 'www-authenticate', 'access-control-allow-origin', 'access-control-allow-headers', 'access-control-allow-methods', 'vary']) {
      const value = upstream.headers.get(name);
      if (value) forwardedHeaders[name] = value;
    }
    response.writeHead(upstream.status, forwardedHeaders);
    response.end(Buffer.from(await upstream.arrayBuffer()));
  } catch {
    if (response.headersSent) { response.end(); return; }
    response.writeHead(503, { 'Cache-Control': 'no-store', 'Content-Type': 'application/json' });
    response.end(JSON.stringify({ error: 'service_unavailable' }));
  }
}

