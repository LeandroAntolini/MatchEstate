import test from 'node:test';
import assert from 'node:assert/strict';
import { createMcpReadTools } from '../server/mcp/data';
import { calculateMcpMatch } from '../server/mcp/matching';

type Row = Record<string, any>;
class FakeQuery {
  private predicates: Array<(row: Row) => boolean> = [];
  private sort?: { field: string; ascending: boolean };
  private maximum = Infinity;
  constructor(private readonly source: Row[]) {}
  select(_columns: string) { return this; }
  eq(field: string, value: unknown) { this.predicates.push(row => row[field] === value); return this; }
  not(field: string, _operator: string, value: unknown) { this.predicates.push(row => row[field] !== value); return this; }
  in(field: string, values: unknown[]) { this.predicates.push(row => values.includes(row[field])); return this; }
  ilike(field: string, pattern: string) {
    const needle = pattern.replace(/^%|%$/g, '').toLocaleLowerCase();
    this.predicates.push(row => String(row[field] ?? '').toLocaleLowerCase().includes(needle)); return this;
  }
  lte(field: string, value: number) { this.predicates.push(row => Number(row[field]) <= value); return this; }
  gte(field: string, value: number) { this.predicates.push(row => Number(row[field]) >= value); return this; }
  order(field: string, options: { ascending: boolean }) { this.sort = { field, ascending: options.ascending }; return this; }
  limit(value: number) { this.maximum = value; return this; }
  then(resolve: (result: { data: Row[]; error: null }) => unknown, reject?: (error: unknown) => unknown) {
    try {
      let result = this.source.filter(row => this.predicates.every(predicate => predicate(row)));
      if (this.sort) {
        const { field, ascending } = this.sort;
        result = [...result].sort((a, b) => (Date.parse(a[field] ?? '') - Date.parse(b[field] ?? '')) * (ascending ? 1 : -1));
      }
      return Promise.resolve(resolve({ data: result.slice(0, this.maximum), error: null }));
    } catch (error) { return reject ? Promise.resolve(reject(error)) : Promise.reject(error); }
  }
}

const date = '2026-12-08T12:00:00.000Z';
const clients = [
  { id: 'own-private', corretor_id: 'broker-a', agency_id: 'agency-a', visibilidade: 'Privado', nome: 'Ana', status: 'Ativo', funnel_stage: 'Em Atendimento', origem: 'Direto', perfil_interesse: { cidade: 'Vila Velha', orcamentoMax: 600000, quartosMin: 2, areaMin: 75, caracteristicas: ['Piscina'] }, permitir_match: true, data_cadastro: date, ultimo_contato: date, cpf: 'MUST-NOT-LEAK' },
  { id: 'other-private', corretor_id: 'broker-b', agency_id: 'agency-a', visibilidade: 'Privado', nome: 'Bia', status: 'Ativo', funnel_stage: 'Novo Lead', data_cadastro: date },
  { id: 'agency-client', corretor_id: 'broker-b', agency_id: 'agency-a', visibilidade: 'Agencia', nome: 'Caio', status: 'Ativo', funnel_stage: 'Proposta Enviada', origem: 'Portal', perfil_interesse: {}, permitir_match: true, data_cadastro: date },
  { id: 'other-agency', corretor_id: 'broker-c', agency_id: 'agency-b', visibilidade: 'Agencia', nome: 'Dora', status: 'Ativo', funnel_stage: 'Novo Lead', data_cadastro: date },
];
const properties = [
  { id: 'own-property', corretor_id: 'broker-a', agency_id: 'agency-a', visibilidade: 'Privado', titulo: 'Praia Azul', descricao: 'Perto do mar', tipo: 'Apartamento', finalidade: 'Venda', status: 'Disponível', preco: 500000, bairro: 'Praia da Costa', cidade: 'Vila Velha', estado: 'ES', quartos: 2, suites: 1, vagas: 1, area_util: 80, caracteristicas: ['Piscina'], permitir_match: true, data_cadastro: date, availability_confirmed_at: date, endereco: 'Rua Secreta 123', fotos: ['private/path'] },
  { id: 'agency-property', corretor_id: 'broker-b', agency_id: 'agency-a', visibilidade: 'Agencia', titulo: 'Centro Compacto', descricao: '', tipo: 'Apartamento', finalidade: 'Venda', status: 'Disponível', preco: 300000, bairro: 'Centro', cidade: 'Vila Velha', estado: 'ES', quartos: 1, suites: 0, vagas: 1, area_util: 50, caracteristicas: [], permitir_match: true, data_cadastro: date },
  { id: 'foreign-property', corretor_id: 'broker-c', agency_id: 'agency-b', visibilidade: 'Agencia', titulo: 'Longe', descricao: '', tipo: 'Casa', finalidade: 'Venda', status: 'Disponível', preco: 100000, bairro: 'Itapuã', cidade: 'Vila Velha', estado: 'ES', quartos: 3, area_util: 100, data_cadastro: date },
];
const tables: Record<string, Row[]> = { clients, properties, client_followups: [{ client_id: 'own-private', action: 'Ligar', due_on: '2026-12-09' }], client_evolution: [{ client_id: 'own-private', descricao: 'Gostou da localização', data: date, tipo: 'Atendimento' }], resource_shares: [{ user_id: 'partner', agency_id: 'agency-a', client_id: 'agency-client', property_id: null }] };
const database = { from: (table: string) => new FakeQuery(tables[table] ?? []) } as any;
const identity = { issuer: 'https://issuer.example/', subject: 'subject', clientId: 'gemini', scopes: ['crm:read'] };
const connection = (role: 'Dono' | 'Parceiro' | 'Autônomo', brokerId = 'broker-a') => ({
  brokerId, name: 'Test Broker', role, agencyId: role === 'Autônomo' ? null : 'agency-a',
  portfolios: ['pessoal'], permissions: ['crm:read'] as ['crm:read'],
});

test('read tools constrain staff to own private and current agency, and omit client PII', async () => {
  const tools = createMcpReadTools(database, async () => connection('Dono'), identity);
  const result = await tools.searchClients({ limit: 20 }) as { clients: Row[] };
  assert.deepEqual(result.clients.map(client => client.id).sort(), ['agency-client', 'own-private']);
  assert.equal(result.clients[0].cpf, undefined);
  assert.equal(result.clients.find(client => client.id === 'own-private')?.proxima_acao, 'Ligar');
  const detail = await tools.getClient({ name: 'Ana' }) as { clients: Row[] };
  assert.deepEqual(detail.clients[0].historico_recente.map((item: Row) => item.descricao), ['Gostou da localização']);
  assert.equal(detail.clients[0].telefone, undefined);
});

test('partner reads only private records they own or explicitly shared resources', async () => {
  const partnerTables = { ...tables, clients: [...clients, { ...clients[0], id: 'partner-private', corretor_id: 'partner', nome: 'Elisa' }] };
  const partnerDb = { from: (table: string) => new FakeQuery(partnerTables[table] ?? []) } as any;
  const tools = createMcpReadTools(partnerDb, async () => connection('Parceiro', 'partner'), identity);
  const result = await tools.searchClients({ limit: 20 }) as { clients: Row[] };
  assert.deepEqual(result.clients.map(client => client.id).sort(), ['agency-client', 'partner-private']);
});

test('property search enforces portfolio access, filters requested criteria and omits exact address and photo paths', async () => {
  const tools = createMcpReadTools(database, async () => connection('Dono'), identity);
  const result = await tools.searchProperties({ city: 'Vila Velha', neighborhood: 'Praia', maxPrice: 600000, limit: 10 }) as { properties: Row[] };
  assert.deepEqual(result.properties.map(property => property.id), ['own-property']);
  assert.equal(result.properties[0].endereco, undefined);
  assert.equal(result.properties[0].fotos, undefined);
});

test('recommendations match the CRM score, reject incompatible properties and avoid partners', async () => {
  const tools = createMcpReadTools(database, async () => connection('Dono'), identity);
  const result = await tools.recommendProperties({ clientName: 'Ana' }) as { clients: Row[] };
  assert.equal(result.clients[0].matches[0].id, 'own-property');
  assert.equal(result.clients[0].matches[0].compatibilidade, 100);
  assert.equal(result.clients[0].matches[0].endereco, undefined);
  assert.equal(calculateMcpMatch({ cidade: 'Vitória' }, properties[0]).total, 0);
  const partnerTools = createMcpReadTools(database, async () => connection('Parceiro', 'partner'), identity);
  const partnerResult = await partnerTools.recommendProperties({ clientName: 'Ana' }) as { total: number };
  assert.equal(partnerResult.total, 0);
});
