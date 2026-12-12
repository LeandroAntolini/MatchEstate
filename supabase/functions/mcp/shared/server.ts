import { McpServer } from '@modelcontextprotocol/sdk/server/mcp.js';
import { z } from 'zod';
import type { SupabaseClient } from '@supabase/supabase-js';
import type { McpIdentity } from './auth.ts';
import type { BrokerConnection } from './connection.ts';
import { createMcpReadTools } from './data.ts';

const readOnly = { readOnlyHint: true, destructiveHint: false, idempotentHint: true, openWorldHint: false };
const stages = ['Novo Lead', 'Em Atendimento', 'Visita Agendada', 'Proposta Enviada', 'Aguardando Resposta', 'Assinando Contrato', 'Finalizando Compra', 'Venda Concluída', 'Perdido / Arquivado'] as const;

export function createIdentityServer(
  identity: McpIdentity,
  resolveConnection: (identity: McpIdentity) => Promise<BrokerConnection>,
  database?: Pick<SupabaseClient, 'from'>,
) {
  const server = new McpServer({ name: 'matchestate', version: '0.1.0' });
  const tool = (name: string, description: string, inputSchema: any, run: (input: any) => Promise<unknown>) => {
    server.registerTool(name, { description, inputSchema, annotations: readOnly }, async input => {
      try {
        const result = await run(input);
        return { content: [{ type: 'text' as const, text: JSON.stringify(result) }], structuredContent: result as Record<string, unknown> };
      } catch {
        return { isError: true, content: [{ type: 'text' as const, text: 'Não foi possível consultar o CRM. Tente novamente.' }] };
      }
    });
  };
  server.registerTool('minha_conexao', {
    description: 'Consulta o corretor autenticado, suas carteiras disponíveis e as permissões desta conexão.',
    inputSchema: {},
    annotations: readOnly,
  }, async () => {
    try {
      const broker = await resolveConnection(identity);
      const publicIdentity = { brokerId: broker.brokerId, name: broker.name, role: broker.role,
        portfolios: broker.portfolios, permissions: broker.permissions };
      return { content: [{ type: 'text' as const, text: JSON.stringify(publicIdentity) }], structuredContent: publicIdentity };
    } catch {
      return { isError: true, content: [{ type: 'text' as const, text: 'A conexão perdeu acesso. Conecte novamente pelo MatchEstate.' }] };
    }
  });

  if (database) {
    const readTools = createMcpReadTools(database, resolveConnection, identity);
    tool('contar_clientes', 'Conta exatamente os clientes acessíveis nesta carteira, com filtros opcionais por nome e etapa, sem listar nem expor dados pessoais.', {
      query: z.string().max(100).optional().describe('Trecho opcional do nome do cliente.'),
      stage: z.enum(stages).optional().describe('Etapa atual opcional do funil.'),
    }, input => readTools.countClients(input));
    tool('buscar_clientes', 'Lista clientes acessíveis nesta carteira por nome ou etapa do funil. Não retorna telefone, e-mail nem CPF.', {
      query: z.string().max(100).optional().describe('Nome ou trecho do nome do cliente.'),
      stage: z.enum(stages).optional().describe('Etapa atual do funil.'),
      limit: z.number().int().min(1).max(20).optional().describe('Máximo de resultados; padrão 10.'),
    }, input => readTools.searchClients(input));
    tool('consultar_cliente', 'Consulta etapa, perfil de interesse, próxima ação e histórico recente de um cliente acessível. Não retorna telefone, e-mail nem CPF.', {
      name: z.string().min(2).max(100).describe('Nome ou trecho do nome do cliente.'),
    }, input => readTools.getClient(input));
    tool('buscar_imoveis', 'Busca imóveis acessíveis por texto, localização, tipo, finalidade, preço, quartos e área. Omite endereço exato e caminhos internos de fotos.', {
      query: z.string().max(100).optional().describe('Palavras do título, tipo, bairro ou cidade.'),
      city: z.string().max(100).optional(),
      neighborhood: z.string().max(100).optional(),
      type: z.string().max(60).optional(),
      purpose: z.enum(['Venda', 'Aluguel']).optional(),
      maxPrice: z.number().nonnegative().max(1000000000).optional(),
      minBedrooms: z.number().int().nonnegative().max(30).optional(),
      minArea: z.number().nonnegative().max(100000).optional(),
      limit: z.number().int().min(1).max(20).optional().describe('Máximo de resultados; padrão 10.'),
    }, input => readTools.searchProperties(input));
    tool('recomendar_imoveis', 'Calcula compatibilidade de imóveis disponíveis com um ou mais clientes pelo nome. Usa os mesmos critérios e pesos exibidos no MatchEstate; exibe os critérios usados.', {
      clientName: z.string().min(2).max(100).describe('Nome ou trecho do nome do cliente.'),
      limit: z.number().int().min(1).max(10).optional().describe('Máximo de imóveis por cliente; padrão 5.'),
    }, input => readTools.recommendProperties(input));
  }
  return server;
}
