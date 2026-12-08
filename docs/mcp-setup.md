# MCP do MatchEstate · etapa 1 em construção

## Já implementado

Endpoint Node na Vercel em `/api/mcp` com SDK oficial MCP 1.32.2 e transporte HTTP stateless. Uma ferramenta de leitura, `minha_conexao`, informa identidade, papel e carteiras. Cada requisição valida assinatura, emissor, audience, expiração, aplicativo autorizado e escopo. Cada chamada relê vínculo e papel.

O serviço usa a chave de servidor apenas para procurar o vínculo e o perfil nesta etapa. As próximas ferramentas de clientes e imóveis devem usar a sessão delegada e RLS previstas no plano. Não reutilizar este cliente administrativo para consultar livremente a carteira.

A migração `mcp_connections` está no repositório e deve ser aplicada em homologação. Somente o fluxo de consentimento server-side poderá criar vínculos, depois de comprovar identidade OAuth e sessão CRM. Esse fluxo ainda será implementado. E-mail informado pelo assistente não estabelece vínculo.

## Auth0 criado em 8 de dezembro de 2026

- Tenant de desenvolvimento `matchestate-dev-leandro`, região US.
- Emissor `https://matchestate-dev-leandro.us.auth0.com/`.
- API `MatchEstate MCP — Desenvolvimento`.
- Audience aprovada pelo usuário `https://matchestate-delta.vercel.app/api/mcp`.
- Perfil RFC 9068 com assinatura RS256 e escopo `crm:read`.
- Acesso delegado configurado por aplicativo, acesso machine-to-machine desabilitado.
- Aplicativo first-party SPA criado: `MatchEstate — Integrações`, Client ID público `nwv7SMkyerG34rOnBmreqIfJtSju1QBD`.
- O usuário aprovou a criação e a concessão delegada `crm:read`. A tela API Access confirmou 1/1 permissão concedida para essa API. Callbacks, vínculo com o corretor e teste por IA seguem pendentes.

## Configuração de servidor

As variáveis abaixo pertencem somente ao backend da Vercel. A habilitação começa desligada. Configurar credenciais de homologação antes do piloto.

```dotenv
MCP_ENABLED=false
MCP_RESOURCE_URL=https://matchestate-delta.vercel.app/api/mcp
MCP_OAUTH_ISSUER=https://matchestate-dev-leandro.us.auth0.com/
MCP_OAUTH_JWKS_URL=https://matchestate-dev-leandro.us.auth0.com/.well-known/jwks.json
MCP_OAUTH_CLIENT_IDS=
SUPABASE_URL=
SUPABASE_SERVICE_ROLE_KEY=
```

O resource identifica a API. Ao escolher o endpoint de homologação, ajustar audience no Auth0 e servidor de forma coerente antes de habilitar. Não usar o banco de produção para dados fictícios do piloto.

## Pendências para concluir a etapa 1

1. O aplicativo first-party de integrações já existe. Registrar separadamente o cliente apropriado ao primeiro host de IA e configurar as URLs de retorno reais de cada cliente. Preferir registro manual e lista explícita de aplicativos no piloto. Confirmar PKCE S256 e compatibilidade do parâmetro resource com a audience Auth0.
2. Criar fluxo de consentimento com vínculo de uso único entre a identidade OAuth, o aplicativo e o corretor autenticado. Criar a sessão delegada do Supabase conforme o plano, com renovação, armazenamento cifrado e revogação. Não copiar a sessão do navegador para conceder acesso permanente.
3. Mostrar e revogar as conexões em Configurações. Tratar expiração e reconexão.
4. Configurar homologação, aplicar a migração e validar o fluxo real em uma IA. Os testes com o cliente oficial MCP e identidades assinadas fictícias não comprovam a conexão com ChatGPT, Gemini ou Muse.
5. A ferramenta só anuncia consulta. Escrever no CRM pertence à etapa 4 e depende do fluxo de confirmação planejado.

## Verificação

`npm test` inclui teste de transporte com cliente MCP oficial, tokens inválidos e duas identidades, além de isolamento/revogação das conexões em PostgreSQL via PGlite. `npm run lint` cobre aplicação e servidor Node. Edge Functions Deno usam seus próprios imports e ficam fora da configuração TypeScript Node.
