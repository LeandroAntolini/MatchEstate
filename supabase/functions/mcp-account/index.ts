import { createClient } from '@supabase/supabase-js';
import { createIdentityVerifier } from '../../../server/mcp/auth.ts';
import { createConnectionResolver } from '../../../server/mcp/connection.ts';
import { linkBrokerIdentity } from '../../../server/mcp/consent.ts';
import { createAccountBridge } from '../../../server/mcp/bridge.ts';

const database = createClient(Deno.env.get('SUPABASE_URL')!, Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!, {
  auth: { persistSession: false, autoRefreshToken: false },
});
const issuer = 'https://matchestate-dev-leandro.us.auth0.com/';
const config = {
  resource: 'https://matchestate-delta.vercel.app/api/mcp',
  issuer, jwksUrl: issuer + '.well-known/jwks.json',
  clientIds: ['nwv7SMkyerG34rOnBmreqIfJtSju1QBD'],
};
// Development tenant. A host-specific OAuth client is authorized separately.
const handler = createAccountBridge({
  origins: [
    'https://matchestate-git-feat-crm-mcp-fo-072710-fiftys-projects-d9fd4675.vercel.app',
    'http://127.0.0.1:3000',
  ],
  verifyIdentity: createIdentityVerifier(config),
  identify: createConnectionResolver(database),
  linkTargets: { internal: 'nwv7SMkyerG34rOnBmreqIfJtSju1QBD', gemini: 'tpc_9akpomxXxKkLm7V6qGrBWX' },
  link: (crmToken, identity, targetClientId) => linkBrokerIdentity(database, crmToken, identity, targetClientId),
});
Deno.serve(handler);
