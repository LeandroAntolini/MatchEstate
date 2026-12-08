import type { SupabaseClient } from '@supabase/supabase-js';
import type { McpIdentity } from './auth.js';
import { McpAccessError } from './auth.js';

export async function linkBrokerIdentity(database: SupabaseClient, crmToken: unknown, identity: McpIdentity) {
  if (typeof crmToken !== 'string' || crmToken.length > 16000) throw new McpAccessError(401, 'invalid_token');
  const { data, error } = await database.auth.getUser(crmToken);
  if (error || !data.user) throw new McpAccessError(401, 'invalid_token');
  const { data: connectionId, error: linkError } = await database.rpc('link_mcp_identity', {
    p_broker_id: data.user.id, p_issuer: identity.issuer,
    p_subject: identity.subject, p_client_id: identity.clientId,
  });
  if (linkError) throw new McpAccessError(403, 'connection_required');
  return { connectionId, brokerId: data.user.id };
}
