import { Auth0Client } from '@auth0/auth0-spa-js';

export const mcpAuthConfig = {
  domain: import.meta.env.VITE_MCP_AUTH0_DOMAIN as string | undefined,
  clientId: import.meta.env.VITE_MCP_AUTH0_CLIENT_ID as string | undefined,
  audience: import.meta.env.VITE_MCP_RESOURCE_URL as string | undefined,
  geminiClientId: import.meta.env.VITE_MCP_GEMINI_CLIENT_ID as string | undefined,
  geminiResourceUrl: import.meta.env.VITE_MCP_GEMINI_RESOURCE_URL as string | undefined,
};
let client: Auth0Client | undefined;
let callback: Promise<unknown> | undefined;
export function getMcpAuthClient() {
  if (!mcpAuthConfig.domain || !mcpAuthConfig.clientId || !mcpAuthConfig.audience) {
    throw new Error('A conexão com assistentes ainda está sendo configurada.');
  }
  client ??= new Auth0Client({
    domain: mcpAuthConfig.domain, clientId: mcpAuthConfig.clientId,
    cacheLocation: 'memory', useRefreshTokens: false,
    authorizationParams: { audience: mcpAuthConfig.audience, scope: 'openid profile crm:read',
      redirect_uri: window.location.origin + '/integracoes/auth0/callback' },
  });
  return client;
}
export function finishMcpLogin() {
  // React StrictMode and rerenders must consume the code only once.
  callback ??= getMcpAuthClient().handleRedirectCallback();
  return callback;
}
