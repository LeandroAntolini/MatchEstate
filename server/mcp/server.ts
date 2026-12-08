import { McpServer } from '@modelcontextprotocol/sdk/server/mcp.js';
import type { McpIdentity } from './auth.js';
import type { BrokerConnection } from './connection.js';

export function createIdentityServer(identity: McpIdentity, resolveConnection: (identity: McpIdentity) => Promise<BrokerConnection>) {
  const server = new McpServer({ name: 'matchestate', version: '0.1.0' });
  server.registerTool('minha_conexao', {
    description: 'Consulta o corretor autenticado, suas carteiras disponíveis e as permissões desta conexão.',
    inputSchema: {},
    annotations: { readOnlyHint: true, destructiveHint: false, idempotentHint: true, openWorldHint: false },
  }, async () => {
    try {
      const broker = await resolveConnection(identity);
      return { content: [{ type: 'text' as const, text: JSON.stringify(broker) }], structuredContent: { ...broker } };
    } catch {
      return { isError: true, content: [{ type: 'text' as const, text: 'A conexão perdeu acesso. Conecte novamente pelo MatchEstate.' }] };
    }
  });
  return server;
}
