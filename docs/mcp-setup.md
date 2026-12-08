# MCP do MatchEstate · implementação e homologação

## Estado atual

O endpoint Vercel `/api/mcp` continua para ChatGPT e clientes compatíveis. A Edge
Function Supabase `mcp` no projeto separado de homologação está na versão 5 e
publica `minha_conexao`, `buscar_clientes`, `consultar_cliente`, `buscar_imoveis`
e `recomendar_imoveis`. As ferramentas de leitura aplicam carteira, agência e
compartilhamento explícito; omitem telefone, e-mail, CPF, endereço exato e caminhos
internos de imagens. Gemini confirmou a identidade; a busca nova executou consultas
no banco e obteve lista vazia para o corretor fictício, mas a interface do Gemini
ficou em “Conectando” e não exibiu a resposta final. A chamada ponta a ponta segue
pendente.

O Google Agenda tem migração e Edge Function preparadas, além do controle de
sincronização em retornos/visitas. Ainda faltam Client ID/secret do Google,
configuração dos secrets e publicação no Supabase de homologação; consulte
`google-calendar-setup.md`. Não conectar produção.

## Já implementado

Endpoint Node na Vercel em `/api/mcp` com SDK oficial MCP 1.32.2 e transporte HTTP stateless. Cada requisição valida assinatura, emissor, audience, expiração, aplicativo autorizado e escopo. Cada chamada relê vínculo e papel.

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

O Preview tem proteção de acesso da Vercel. Uma chamada externa sem a sessão do Preview recebe a autenticação da Vercel antes do MCP. Essa proteção foi preservada. Para o Gemini, a função Edge `mcp` expõe o transporte HTTP Web Standard do mesmo SDK em `https://vtbcgisbglopgfmbfdbh.supabase.co/functions/v1/mcp`, autenticado com OAuth. O gateway remove `/functions/v1` antes de encaminhar a requisição; o handler recebe explicitamente o mount `/mcp`, preservando o endereço público na audience e no desafio OAuth. A descoberta em `/mcp/.well-known/oauth-protected-resource` retornou 200 e o endpoint sem token retornou 401 em verificação externa.

### Aplicativo exclusivo Gemini

- API `MatchEstate MCP — Homologação Gemini`, ID `6b180f713be53fc1260c70e3`, audience igual ao endpoint público da função `mcp`.
- RFC 9068 / RS256, autorização delegada por aplicativo e acesso machine-to-machine bloqueado.
- Aplicativo público Native `MatchEstate — Gemini`, Client ID `tpc_9akpomxXxKkLm7V6qGrBWX`, terceiro em modo estrito. Nenhum segredo foi revelado ou usado.
- Criação e concessão delegada apenas de `crm:read` aprovadas pelo usuário. O painel confirmou 1/1 permissão delegada e nenhum acesso anônimo ou de máquina.
- O token first-party continua servindo como prova de identidade para o consentimento no CRM. O servidor traduz a seleção `gemini` para o Client ID fixo acima. Client IDs arbitrários enviados pelo navegador não são aceitos. O vínculo Gemini é separado do vínculo de teste interno e pode ser revogado individualmente.
- O frontend mostra o aplicativo escolhido antes de confirmar, duração de 30 dias e nome do aplicativo na lista de conexões.
- O cadastro no Gemini chegou à tela de consentimento. Callback real, parâmetro `resource`, PKCE e chamada autenticada por esse host ainda precisam de validação. Ainda não anunciar conexão concluída.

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

1. Os aplicativos first-party e Gemini já existem. Configurar o retorno real do Gemini. Preferir registro manual e lista explícita de aplicativos no piloto. Confirmar PKCE S256 e compatibilidade do parâmetro resource com a audience Auth0.
2. Consentimento, chamada MCP real e bloqueio após revogação foram verificados. Provar renovação e revogação da autorização delegada antes de expor as consultas de dados da etapa 2.
3. O retorno de login, a lista de conexões e a revogação foram homologados. Ainda exercitar troca de conta durante o redirecionamento e retorno expirado na interface.
4. Validar o fluxo real em uma IA. Os testes com o cliente oficial MCP e identidades assinadas fictícias não comprovam a conexão com ChatGPT, Gemini ou Muse. O endpoint Edge de homologação e sua API Auth0 têm o mesmo resource/audience. O Preview protegido serve a interface do piloto, não o endpoint distribuído ao Gemini.
5. A ferramenta só anuncia consulta. Escrever no CRM pertence à etapa 4 e depende do fluxo de confirmação planejado.

## Verificação

`npm test` inclui teste de transporte com cliente MCP oficial, tokens inválidos e duas identidades, além de isolamento/revogação das conexões em PostgreSQL via PGlite. `npm run lint` cobre aplicação e servidor Node. Edge Functions Deno usam seus próprios imports e ficam fora da configuração TypeScript Node.
