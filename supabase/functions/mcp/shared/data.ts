import type { SupabaseClient } from '@supabase/supabase-js';
import type { BrokerConnection } from './connection.ts';
import { calculateMcpMatch } from './matching.ts';

type Database = Pick<SupabaseClient, 'from'>;
type Filters = (query: any) => any;

const STAFF_ROLES = new Set(['Dono', 'Colaborador']);
const MAX_ROWS = 50;

function safeSearch(value: string) {
  return value.trim().slice(0, 100).replace(/[,%()_*]/g, ' ').replace(/\s+/g, ' ').trim();
}

async function rows(query: any): Promise<any[]> {
  const { data, error } = await query;
  if (error) throw new Error('Consulta do CRM indisponível');
  return Array.isArray(data) ? data : [];
}

function filtered(query: any, filters?: Filters) {
  return filters ? filters(query) : query;
}

// service_role bypasses RLS, so every query builds its own authorized row set.
// Partner records require an explicit resource share. Internal agency roles can
// see their agency portfolio plus records they own privately.
async function accessibleRecords(
  database: Database,
  table: 'clients' | 'properties',
  columns: string,
  broker: BrokerConnection,
  limit: number,
  filters?: Filters,
) {
  const ownQuery = filtered(database.from(table).select(columns)
    .eq('corretor_id', broker.brokerId).eq('visibilidade', 'Privado'), filters);
  const own = await rows(ownQuery
    .order('data_cadastro', { ascending: false }).limit(limit));

  if (broker.agencyId && STAFF_ROLES.has(broker.role)) {
    const agencyQuery = filtered(database.from(table).select(columns)
      .eq('agency_id', broker.agencyId).eq('visibilidade', 'Agencia'), filters);
    const agency = await rows(agencyQuery.order('data_cadastro', { ascending: false }).limit(limit));
    return [...new Map([...own, ...agency].map(row => [row.id, row])).values()]
      .sort((a, b) => Date.parse(b.data_cadastro) - Date.parse(a.data_cadastro)).slice(0, limit);
  }

  if (broker.role !== 'Parceiro' || !broker.agencyId) return own;

  const shareColumn = table === 'clients' ? 'client_id' : 'property_id';
  const shares = await rows(database.from('resource_shares').select(shareColumn)
    .eq('user_id', broker.brokerId).eq('agency_id', broker.agencyId)
    .not(shareColumn, 'is', null).limit(200));
  const sharedIds = shares.map(share => share[shareColumn]).filter((id: unknown): id is string => typeof id === 'string');
  if (!sharedIds.length) return own;
  const sharedQuery = filtered(database.from(table).select(columns).in('id', sharedIds), filters);
  const shared = await rows(sharedQuery.order('data_cadastro', { ascending: false }).limit(limit));
  return [...new Map([...own, ...shared].map(row => [row.id, row])).values()]
    .sort((a, b) => Date.parse(b.data_cadastro) - Date.parse(a.data_cadastro)).slice(0, limit);
}

export interface McpReadTools {
  searchClients(input: { query?: string; stage?: string; limit?: number }): Promise<unknown>;
  countClients(input: { query?: string; stage?: string }): Promise<unknown>;
  getClient(input: { name: string }): Promise<unknown>;
  searchProperties(input: {
    query?: string; city?: string; neighborhood?: string; type?: string; purpose?: string;
    maxPrice?: number; minBedrooms?: number; minArea?: number; limit?: number;
  }): Promise<unknown>;
  recommendProperties(input: { clientName: string; limit?: number }): Promise<unknown>;
}

export function createMcpReadTools(
  database: Database,
  resolveConnection: (identity: { issuer: string; subject: string; clientId: string; scopes: string[] }) => Promise<BrokerConnection>,
  identity: { issuer: string; subject: string; clientId: string; scopes: string[] },
): McpReadTools {
  const broker = () => resolveConnection(identity);
  return {
    async countClients(input) {
      const connection = await broker();
      const search = input.query ? safeSearch(input.query) : '';
      const ids = new Set<string>();
      const collect = async (query: any) => {
        let offset = 0;
        while (true) {
          const page = await rows(query().order('id', { ascending: true }).range(offset, offset + 999));
          for (const row of page) if (typeof row.id === 'string') ids.add(row.id);
          if (page.length < 1000) break;
          offset += 1000;
        }
      };
      const filters = (query: any) => {
        if (search) query = query.ilike('nome', `%${search}%`);
        if (input.stage) query = query.eq('funnel_stage', input.stage);
        return query;
      };
      await collect(() => filtered(database.from('clients').select('id')
        .eq('corretor_id', connection.brokerId).eq('visibilidade', 'Privado'), filters));
      if (connection.agencyId && STAFF_ROLES.has(connection.role)) {
        await collect(() => filtered(database.from('clients').select('id')
          .eq('agency_id', connection.agencyId).eq('visibilidade', 'Agencia'), filters));
      } else if (connection.role === 'Parceiro' && connection.agencyId) {
        const shares: any[] = [];
        for (let offset = 0; ; offset += 1000) {
          const page = await rows(database.from('resource_shares').select('client_id')
            .eq('user_id', connection.brokerId).eq('agency_id', connection.agencyId)
            .not('client_id', 'is', null).order('client_id', { ascending: true }).range(offset, offset + 999));
          shares.push(...page);
          if (page.length < 1000) break;
        }
        const sharedIds = [...new Set(shares.map(share => share.client_id)
          .filter((id: unknown): id is string => typeof id === 'string'))];
        for (let index = 0; index < sharedIds.length; index += 500) {
          const chunk = sharedIds.slice(index, index + 500);
          await collect(() => filtered(database.from('clients').select('id').in('id', chunk), filters));
        }
      }
      return { total: ids.size, filtros: { nome: input.query || null, etapa: input.stage || null } };
    },
    async searchClients(input) {
      const connection = await broker();
      const limit = Math.min(Math.max(Math.trunc(input.limit ?? 10), 1), 20);
      const search = input.query ? safeSearch(input.query) : '';
      const clients = await accessibleRecords(database, 'clients',
        'id,nome,status,funnel_stage,origem,perfil_interesse,data_cadastro,ultimo_contato', connection, limit,
        query => {
          if (search) query = query.ilike('nome', `%${search}%`);
          if (input.stage) query = query.eq('funnel_stage', input.stage);
          return query;
        });
      if (!clients.length) return { total: 0, clients: [] };
      const followups = await rows(database.from('client_followups').select('client_id,action,due_on')
        .in('client_id', clients.map(client => client.id)));
      const next = new Map(followups.map(item => [item.client_id, item]));
      return {
        total: clients.length,
        clients: clients.map(client => {
          const followup = next.get(client.id);
          return {
            id: client.id, nome: client.nome, status: client.status, etapa: client.funnel_stage,
            origem: client.origem, perfil_interesse: client.perfil_interesse,
            data_cadastro: client.data_cadastro, ultimo_contato: client.ultimo_contato,
            proxima_acao: followup?.action || null, retorno_em: followup?.due_on || null,
          };
        }),
      };
    },
    async getClient(input) {
      const connection = await broker();
      const search = safeSearch(input.name);
      if (search.length < 2) return { total: 0, clients: [], message: 'Informe pelo menos duas letras do nome.' };
      const clients = await accessibleRecords(database, 'clients',
        'id,nome,status,funnel_stage,origem,perfil_interesse,data_cadastro,ultimo_contato', connection, 5,
        query => query.ilike('nome', `%${search}%`));
      if (!clients.length) return { total: 0, clients: [] };
      const ids = clients.map(client => client.id);
      const [history, followups] = await Promise.all([
        rows(database.from('client_evolution').select('client_id,descricao,data,tipo')
          .in('client_id', ids).order('data', { ascending: false }).limit(50)),
        rows(database.from('client_followups').select('client_id,action,due_on')
          .in('client_id', ids)),
      ]);
      const byClient = <T extends { client_id: string }>(records: T[]) => {
        const map = new Map<string, T[]>();
        for (const record of records) map.set(record.client_id, [...(map.get(record.client_id) ?? []), record]);
        return map;
      };
      const historyByClient = byClient(history);
      const followupByClient = new Map(followups.map(item => [item.client_id, item]));
      return {
        total: clients.length,
        clients: clients.map(client => ({
          id: client.id, nome: client.nome, status: client.status, etapa: client.funnel_stage,
          origem: client.origem, perfil_interesse: client.perfil_interesse,
          data_cadastro: client.data_cadastro, ultimo_contato: client.ultimo_contato,
          proxima_acao: followupByClient.get(client.id)?.action || null,
          retorno_em: followupByClient.get(client.id)?.due_on || null,
          historico_recente: (historyByClient.get(client.id) ?? []).slice(0, 10)
            .map(({ descricao, data, tipo }) => ({ descricao, data, tipo })),
        })),
      };
    },
    async searchProperties(input) {
      const connection = await broker();
      const limit = Math.min(Math.max(Math.trunc(input.limit ?? 10), 1), 20);
      const search = input.query ? safeSearch(input.query) : '';
      const properties = await accessibleRecords(database, 'properties',
        'id,titulo,descricao,tipo,finalidade,status,preco,condominio,iptu,bairro,cidade,estado,quartos,suites,vagas,area_util,caracteristicas,data_cadastro,availability_confirmed_at',
        connection, limit, query => {
          if (search) query = query.or(['titulo', 'bairro', 'cidade', 'tipo'].map(field => `${field}.ilike.%${search}%`).join(','));
          if (input.city) query = query.ilike('cidade', `%${safeSearch(input.city)}%`);
          if (input.neighborhood) query = query.ilike('bairro', `%${safeSearch(input.neighborhood)}%`);
          if (input.type) query = query.ilike('tipo', `%${safeSearch(input.type)}%`);
          if (input.purpose) query = query.eq('finalidade', input.purpose);
          if (input.maxPrice !== undefined) query = query.lte('preco', input.maxPrice);
          if (input.minBedrooms !== undefined) query = query.gte('quartos', input.minBedrooms);
          if (input.minArea !== undefined) query = query.gte('area_util', input.minArea);
          return query;
        });
      return {
        total: properties.length,
        properties: properties.map(({ id, titulo, descricao, tipo, finalidade, status, preco, condominio, iptu,
          bairro, cidade, estado, quartos, suites, vagas, area_util, caracteristicas, data_cadastro, availability_confirmed_at }) => ({
          id, titulo, descricao, tipo, finalidade, status, preco, condominio, iptu,
          bairro, cidade, estado, quartos, suites, vagas, area_util, caracteristicas, data_cadastro, availability_confirmed_at,
        })),
      };
    },
    async recommendProperties(input) {
      const connection = await broker();
      if (connection.role === 'Parceiro') return { total: 0, clients: [], message: 'A carteira de parceiro não calcula matches entre clientes e imóveis.' };
      const search = safeSearch(input.clientName);
      if (search.length < 2) return { total: 0, clients: [], message: 'Informe pelo menos duas letras do nome.' };
      const limit = Math.min(Math.max(Math.trunc(input.limit ?? 5), 1), 10);
      const clients = await accessibleRecords(database, 'clients',
        'id,nome,status,funnel_stage,perfil_interesse,permitir_match,data_cadastro', connection, 5,
        query => query.ilike('nome', `%${search}%`).eq('permitir_match', true));
      if (!clients.length) return { total: 0, clients: [] };
      const properties = await accessibleRecords(database, 'properties',
        'id,titulo,descricao,tipo,finalidade,status,preco,condominio,iptu,bairro,cidade,estado,quartos,suites,vagas,area_util,caracteristicas,data_cadastro,availability_confirmed_at,permitir_match',
        connection, 50, query => query.eq('status', 'Disponível').eq('permitir_match', true));
      const results = clients.map(client => ({
        cliente: { id: client.id, nome: client.nome, etapa: client.funnel_stage },
        matches: properties.map(property => ({ property, ...calculateMcpMatch(client.perfil_interesse ?? {}, property) }))
          .filter(match => match.total >= 50)
          .sort((a, b) => b.total - a.total)
          .slice(0, limit)
          .map(({ property, total, details }) => ({
            id: property.id, titulo: property.titulo, tipo: property.tipo, finalidade: property.finalidade,
            preco: property.preco, bairro: property.bairro, cidade: property.cidade, estado: property.estado,
            quartos: property.quartos, area_util: property.area_util, caracteristicas: property.caracteristicas,
            disponibilidade_confirmada_em: property.availability_confirmed_at,
            compatibilidade: total, criterios: details,
          })),
      }));
      return { total: results.reduce((sum, item) => sum + item.matches.length, 0), clients: results };
    },
  };
}
