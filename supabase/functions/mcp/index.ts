import { createClient } from '@supabase/supabase-js';
import { createIdentityVerifier } from './shared/auth.ts';
import { createConnectionResolver } from './shared/connection.ts';
import { createWebMcpHandler } from './shared/web-handler.ts';

const resource = Deno.env.get('MCP_RESOURCE_URL') ?? '';
const issuer = Deno.env.get('MCP_OAUTH_ISSUER') ?? '';
const clientIds = (Deno.env.get('MCP_OAUTH_CLIENT_IDS') ?? '').split(',').map(value => value.trim()).filter(Boolean);
const config = {
  resource, issuer, jwksUrl: issuer + '.well-known/jwks.json',
  clientIds,
};
const database = createClient(Deno.env.get('SUPABASE_URL')!, Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!, {
  auth: { persistSession: false, autoRefreshToken: false },
});
Deno.serve(createWebMcpHandler(config, {
  verifyIdentity: createIdentityVerifier(config),
  resolveConnection: createConnectionResolver(database),
  database,
}, '/functions/v1/mcp/mcp'));

