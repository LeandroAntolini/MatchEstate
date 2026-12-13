import { createClient } from '@supabase/supabase-js';
import { createIdentityVerifier } from '../../../server/mcp/auth.ts';
import { createConnectionResolver } from '../../../server/mcp/connection.ts';
import { linkBrokerIdentity } from '../../../server/mcp/consent.ts';
import { createAccountBridge } from '../../../server/mcp/bridge.ts';

const database = createClient(Deno.env.get('SUPABASE_URL')!, Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!, {
  auth: { persistSession: false, autoRefreshToken: false },
});
const issuer = Deno.env.get('MCP_OAUTH_ISSUER') ?? '';
const resource = Deno.env.get('MCP_RESOURCE_URL') ?? '';
const clientIds = (Deno.env.get('MCP_OAUTH_CLIENT_IDS') ?? '').split(',').map(value => value.trim()).filter(Boolean);
const internalClientId = Deno.env.get('MCP_INTERNAL_CLIENT_ID') ?? '';
const geminiClientId = Deno.env.get('MCP_GEMINI_CLIENT_ID') ?? '';
const config = {
  resource,
  issuer, jwksUrl: issuer + '.well-known/jwks.json',
  clientIds,
};
const handler = createAccountBridge({
  origins: (Deno.env.get('MCP_ALLOWED_ORIGINS') ?? '').split(',').map(value => value.trim()).filter(Boolean),
  verifyIdentity: createIdentityVerifier(config),
  identify: createConnectionResolver(database),
  linkTargets: { internal: internalClientId, gemini: geminiClientId },
  link: (crmToken, identity, targetClientId) => linkBrokerIdentity(database, crmToken, identity, targetClientId),
});
Deno.serve(handler);
