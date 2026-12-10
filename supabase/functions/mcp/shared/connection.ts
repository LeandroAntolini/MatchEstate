import type { SupabaseClient } from '@supabase/supabase-js';
import { McpAccessError } from './auth.ts';
import type { McpIdentity } from './auth.ts';

export interface BrokerConnection {
  brokerId: string;
  name: string;
  role: 'Autônomo' | 'Dono' | 'Colaborador' | 'Parceiro';
  agencyId: string | null;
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
      database.from('agency_members').select('role,agency_id').eq('user_id', grant.broker_id).maybeSingle(),
    ]);
    if (profileError || memberError) throw new Error('Broker lookup failed');
    if (!profile) throw new McpAccessError(403, 'connection_required');
    const role = membership?.role ?? 'Autônomo';
    if (!['Autônomo', 'Dono', 'Colaborador', 'Parceiro'].includes(role)) {
      throw new McpAccessError(403, 'connection_required');
    }
    return {
      brokerId: profile.id, name: profile.full_name, role, agencyId: membership?.agency_id ?? null,
      portfolios: role === 'Parceiro' ? ['compartilhada'] : membership ? ['pessoal', 'agencia'] : ['pessoal'],
      permissions: ['crm:read'],
    };
  };
}


