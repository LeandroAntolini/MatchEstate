import { createClient } from '@supabase/supabase-js';
import type { SupabaseClient } from '@supabase/supabase-js';
import { McpAccessError } from './auth.js';
import type { McpIdentity } from './auth.js';

export interface BrokerConnection {
  brokerId: string;
  name: string;
  role: 'Autônomo' | 'Dono' | 'Colaborador' | 'Parceiro';
  portfolios: string[];
  permissions: ['crm:read'];
}

// Lookup runs for every tool call. Tokens alone never establish a CRM identity.
export function createConnectionResolver(database: SupabaseClient) {
  return async (identity: McpIdentity): Promise<BrokerConnection> => {
    const { data: grant, error: grantError } = await database.from('mcp_connections')
      .select('broker_id,permissions,expires_at,revoked_at')
      .eq('oauth_issuer', identity.issuer)
      .eq('oauth_subject', identity.subject)
      .eq('oauth_client_id', identity.clientId)
      .maybeSingle();
    if (grantError) throw new Error('Connection lookup failed');
    if (!grant || grant.revoked_at || Date.parse(grant.expires_at) <= Date.now() ||
        !Number.isFinite(Date.parse(grant.expires_at)) || !grant.permissions?.includes('crm:read')) {
      throw new McpAccessError(403, 'connection_required');
    }
    const [{ data: profile, error: profileError }, { data: membership, error: memberError }] = await Promise.all([
      database.from('profiles').select('id,full_name').eq('id', grant.broker_id).maybeSingle(),
      database.from('agency_members').select('role').eq('user_id', grant.broker_id).maybeSingle(),
    ]);
    if (profileError || memberError) throw new Error('Broker lookup failed');
    if (!profile) throw new McpAccessError(403, 'connection_required');
    const role = membership?.role ?? 'Autônomo';
    if (!['Autônomo', 'Dono', 'Colaborador', 'Parceiro'].includes(role)) {
      throw new McpAccessError(403, 'connection_required');
    }
    return {
      brokerId: profile.id, name: profile.full_name, role,
      portfolios: role === 'Parceiro' ? ['compartilhada'] : membership ? ['pessoal', 'agencia'] : ['pessoal'],
      permissions: ['crm:read'],
    };
  };
}

export function connectionResolverFromEnv(env: NodeJS.ProcessEnv) {
  if (!env.SUPABASE_URL || !env.SUPABASE_SERVICE_ROLE_KEY) return null;
  const database = createClient(env.SUPABASE_URL, env.SUPABASE_SERVICE_ROLE_KEY, {
    auth: { autoRefreshToken: false, persistSession: false },
  });
  return createConnectionResolver(database);
}
