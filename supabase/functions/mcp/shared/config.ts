export interface McpConfig {
  resource: string;
  issuer: string;
  jwksUrl: string;
  clientIds: string[];
  browserOrigins?: string[];
}

function httpsUrl(value: string | undefined): URL {
  const url = new URL(value ?? '');
  if (url.protocol !== 'https:' || url.username || url.password || url.hash || url.search) {
    throw new Error('Invalid MCP configuration');
  }
  return url;
}

export function readMcpConfig(env: Record<string, string | undefined>): McpConfig | null {
  if (env.MCP_ENABLED !== 'true') return null;
  try {
    const resource = httpsUrl(env.MCP_RESOURCE_URL);
    const issuer = httpsUrl(env.MCP_OAUTH_ISSUER);
    const jwks = httpsUrl(env.MCP_OAUTH_JWKS_URL);
    const clientIds = (env.MCP_OAUTH_CLIENT_IDS ?? '').split(',').map(value => value.trim()).filter(Boolean);
    if (resource.pathname !== '/api/mcp' || issuer.origin !== jwks.origin || !clientIds.length) return null;
    const config: McpConfig = { resource: resource.href, issuer: issuer.href, jwksUrl: jwks.href, clientIds };
    if (env.MCP_BROWSER_ORIGINS) {
      config.browserOrigins = env.MCP_BROWSER_ORIGINS.split(',').map(value => {
        const origin = httpsUrl(value.trim());
        if (origin.pathname !== '/') throw new Error('Invalid browser origin');
        return origin.origin;
      });
    }
    return config;
  } catch {
    return null;
  }
}

export function protectedResourceMetadata(config: McpConfig) {
  return {
    resource: config.resource,
    authorization_servers: [config.issuer],
    scopes_supported: ['crm:read'],
    bearer_methods_supported: ['header'],
    resource_name: 'MatchEstate',
  };
}

