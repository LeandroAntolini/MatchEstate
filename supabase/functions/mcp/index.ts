import { createClient } from '@supabase/supabase-js';
import { createIdentityVerifier } from '../../../server/mcp/auth.ts';
import { createConnectionResolver } from '../../../server/mcp/connection.ts';
import { createWebMcpHandler } from '../../../server/mcp/web-handler.ts';

const resource = Deno.env.get('SUPABASE_URL')! + '/functions/v1/mcp';
const issuer = 'https://matchestate-dev-leandro.us.auth0.com/';
const config = {
  resource, issuer, jwksUrl: issuer + '.well-known/jwks.json',
  clientIds: ['tpc_9akpomxXxKkLm7V6qGrBWX'],
};
const database = createClient(Deno.env.get('SUPABASE_URL')!, Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!, {
  auth: { persistSession: false, autoRefreshToken: false },
});
Deno.serve(createWebMcpHandler(config, {
  verifyIdentity: createIdentityVerifier(config),
  resolveConnection: createConnectionResolver(database),
  database,
}, '/mcp'));
