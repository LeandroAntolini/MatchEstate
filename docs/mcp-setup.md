# MCP do MatchEstate · etapa 1 em construção

## Já implementado

Endpoint Node na Vercel em `/api/mcp` com SDK oficial MCP 1.32.2 e transporte HTTP stateless. Uma ferramenta de leitura, `minha_conexao`, informa identidade, papel e carteiras. Cada requisição valida assinatura, emissor, audience, expiração, aplicativo autorizado e escopo. Cada chamada relê vínculo e papel.

O endpoint Node valida o token e consulta a função Supabase `mcp-account`. Ela revalida o token e procura vínculo/perfil com as credenciais internas do ambiente Edge. A Vercel usa apenas configuração pública nesta etapa. As próximas ferramentas de clientes e imóveis devem usar autorização e RLS por corretor. Não reutilizar o cliente administrativo para consultar livremente a carteira.

O consentimento usa duas provas, o token Auth0 e a sessão CRM validada no Auth. O corretor confirma o vínculo na página de retorno. A RPC restrita ao servidor serializa tentativas, permite renovar a própria conexão e rejeita trocar a identidade para outro corretor. A tela de integrações lista e revoga conexões com RLS. E-mail informado pelo assistente não estabelece vínculo.

## Auth0 criado em 8 de dezembro de 2026

- Tenant de desenvolvimento `matchestate-dev-leandro`, região US.
- Emissor `https://matchestate-dev-leandro.us.auth0.com/`.
- API `MatchEstate MCP — Desenvolvimento`.
- Audience aprovada pelo usuário `https://matchestate-delta.vercel.app/api/mcp`.
- Perfil RFC 9068 com assinatura RS256 e escopo `crm:read`.
- Acesso delegado configurado por aplicativo, acesso machine-to-machine desabilitado.
- Aplicativo first-party SPA criado: `MatchEstate — Integrações`, Client ID público `nwv7SMkyerG34rOnBmreqIfJtSju1QBD`.
- O usuário aprovou a criação e a concessão delegada `crm:read`. A tela API Access confirmou 1/1 permissão concedida para essa API.
- O usuário aprovou o callback `https://matchestate-git-feat-crm-mcp-fo-072710-fiftys-projects-d9fd4675.vercel.app/integracoes/auth0/callback` e a origem desse Preview. O salvamento foi confirmado no painel.

## Homologação

Projeto separado `MatchEstate MCP Homologacao`, ref `vtbcgisbglopgfmbfdbh`, criado após cotação de US$ 0/mês e aprovação do usuário. Branching exigia Pro, então foi usado um projeto gratuito separado. As migrações até o consentimento foram aplicadas como baseline de homologação. Esse histórico de baseline é exclusivo do projeto de testes. A função `mcp-account` está ativa e rejeitou chamada sem autenticação com 401. Há dois corretores fictícios com login confirmado. Credenciais de teste ficam em arquivo local fora do repositório.

O login da conta fictícia foi conferido no Chrome e no navegador lateral. O lateral falhava enquanto o worker PWA interceptava requisições entre origens. Após restringir o worker a GET da própria origem, o login abriu o CRM. O caminho Configurações → Assistentes de IA → Conectar identidade concluiu o login Auth0 e o retorno ao CRM. O usuário aprovou o vínculo de sua identidade ao Corretor MCP 1 e o teste de revogação.

A verificação pela interface usa o cliente oficial MCP no próprio navegador. A chamada real à ferramenta `minha_conexao`, pelo endpoint Node publicado e pela função Edge, retornou Corretor MCP 1 / Autônomo. Após revogar o vínculo pela interface, a mesma consulta foi bloqueada com 403 e a tela mostrou acesso bloqueado. O vínculo de teste foi deixado revogado. Os 73 testes automatizados, a checagem TypeScript e o build passaram antes dessa verificação.

O Preview tem proteção de acesso da Vercel. Uma chamada externa sem a sessão do Preview recebe a autenticação da Vercel antes do MCP. O teste por um host externo exigirá um endpoint de homologação acessível ao host, com OAuth do MCP ativo. Manter esse item explícito antes de distribuir uma URL de conector.

## Configuração de servidor

As variáveis abaixo pertencem somente ao backend da Vercel. A habilitação começa desligada. Configurar credenciais de homologação antes do piloto.

```dotenv
MCP_ENABLED=false
MCP_RESOURCE_URL=https://matchestate-delta.vercel.app/api/mcp
MCP_OAUTH_ISSUER=https://matchestate-dev-leandro.us.auth0.com/
MCP_OAUTH_JWKS_URL=https://matchestate-dev-leandro.us.auth0.com/.well-known/jwks.json
MCP_OAUTH_CLIENT_IDS=
MCP_BRIDGE_URL=https://vtbcgisbglopgfmbfdbh.supabase.co/functions/v1/mcp-account
```

O resource identifica a API. Ao escolher o endpoint de homologação, ajustar audience no Auth0 e servidor de forma coerente antes de habilitar. Não usar o banco de produção para dados fictícios do piloto.

## Pendências para concluir a etapa 1

Requisito de experiência esclarecido pelo usuário: o corretor usa a conta existente do CRM e autoriza o assistente. A criação do tenant/aplicativos Auth0 é uma configuração administrativa central. O login separado Auth0 do piloto não é o fluxo final. Antes de liberar para corretores, integrar o login CRM por SSO/federação e demonstrar uma única autenticação, seguida do consentimento. Validar o custo e a disponibilidade dessa federação no plano escolhido antes de implementar.

1. O aplicativo first-party de integrações já existe. Registrar separadamente o cliente apropriado ao primeiro host de IA e configurar as URLs de retorno reais de cada cliente. Preferir registro manual e lista explícita de aplicativos no piloto. Confirmar PKCE S256 e compatibilidade do parâmetro resource com a audience Auth0.
2. Consentimento, chamada MCP real e bloqueio após revogação foram verificados. Provar renovação e revogação da autorização delegada antes de expor as consultas de dados da etapa 2.
3. O retorno de login, a lista de conexões e a revogação foram homologados. Ainda exercitar troca de conta durante o redirecionamento e retorno expirado na interface.
4. Validar o fluxo real em uma IA. Os testes com o cliente oficial MCP e identidades assinadas fictícias não comprovam a conexão com ChatGPT, Gemini ou Muse. O identificador canônico aprovado aponta para o domínio principal, enquanto o piloto está no Preview. Resolver o resource/audience do host alvo antes de anunciar esse Preview como conector distribuível.
5. A ferramenta só anuncia consulta. Escrever no CRM pertence à etapa 4 e depende do fluxo de confirmação planejado.

## Verificação

`npm test` inclui teste de transporte com cliente MCP oficial, tokens inválidos e duas identidades, além de isolamento/revogação das conexões em PostgreSQL via PGlite. `npm run lint` cobre aplicação e servidor Node. Edge Functions Deno usam seus próprios imports e ficam fora da configuração TypeScript Node.
