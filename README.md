# MatchEstate CRM

CRM para imobiliárias, em retomada. React 18, TypeScript, Vite e Supabase.
Escopo confirmado: [docs/escopo.md](docs/escopo.md).

## Ambiente inicial publicado

- Aplicação: https://matchestate-delta.vercel.app
- Vercel: https://vercel.com/fiftys-projects-d9fd4675/matchestate
- Supabase: https://supabase.com/dashboard/project/kwydnukezwtvxoyqhalr
- Conta/conexão autorizada: Leandro Pessoal (outlook).

Publicação piloto para validação, ainda sem clientes reais. Não equivale a uma
liberação completa para operação. O projeto da Vercel está conectado ao
repositório [LeandroAntolini/MatchEstate](https://github.com/LeandroAntolini/MatchEstate).
Os pushes para `main` acionam deploy automático de produção. O commit `1cc7c71`
foi publicado com sucesso; o endereço da aplicação permanece
https://matchestate-delta.vercel.app.

## O que está implementado

- Cadastro e login pelo Supabase Auth, com confirmação de email mantida habilitada.
- Imobiliária com proprietária, colaboradoras e parceiras. Convites internos,
  aceitação, recusa, cancelamento e remoção transacional de vínculos.
- Clientes, funil, interesses, histórico de atendimento e matches.
- Cadastro curto: nome e telefone obrigatórios, demais dados opcionais. Contas
  sem vínculo e parceiras podem criar clientes pessoais; publicação para equipe
  exige papel interno. Preferências não informadas não geram matches artificiais.
- WhatsApp normalizado com/sem +55 e apresentação de imóvel copiada como texto,
  sem envio automático ou links privados apresentados como públicos.
- Visitas ligadas ao cliente e imóvel: agendar/reagendar, cancelar ou registrar
  resultado; eventos atômicos no histórico, sem alterar último contato manual.
  Visitas pendentes aparecem em Meu dia, com horário de Brasília.
- Meu dia na entrada: retornos atrasados, de hoje e futuros dos clientes sob
  responsabilidade da conta, com datas no calendário de São Paulo.
- Uma próxima ação por cliente, reagendamento/conclusão e atendimento rápido
  com próximo retorno opcional. Histórico e retorno são gravados atomicamente;
  repetição da mesma requisição não duplica o atendimento.
- Aviso de telefone/email duplicado no cadastro/edição, apenas para registros
  que a conta pode editar. Telefones com/sem +55 são comparados, email sem caixa.
- Arquivamento/restauração de clientes na lista; exclusão definitiva bloqueada
  para contas do aplicativo. Restaurar define status Ativo e mantém o funil.
- Formulários de cliente/atendimento avisam antes de sair com alterações não
  salvas; durante salvamento, campos e navegação são bloqueados.
- Imóveis com até 20 fotos; arquivos no Storage privado e somente caminhos no banco.
- Vínculo de imóvel com construtora da mesma imobiliária ou lista pessoal da
  responsável. Os materiais dessa construtora aparecem no detalhe e abrem em aba
  externa; o vínculo não libera diretórios internos para parceiras.
- Situação do imóvel com registro de última conferência. A lista alerta imóveis
  sem confirmação ou conferidos há 30 dias; responsável ou equipe interna pode
  confirmar no detalhe do imóvel.
- Compartilhamento expresso de clientes/imóveis com parceiras, somente leitura.
- Histórico e documentos de clientes restritos à equipe interna, inclusive quando
  o cadastro do cliente foi compartilhado com uma parceira.
- Construtoras no menu: listas pessoal e da imobiliária, busca e até 30 links
  identificados por cadastro (Drive, tabelas e divulgação), abertos em outra aba.
  A lista interna é consultada pela equipe; autora e proprietária podem editar.
- Busca global por clientes, imóveis, construtoras e títulos dos materiais. Os
  resultados seguem as permissões de linha do Supabase e ignoram diferenças de
  acentuação; selecionar construtora/material abre o diretório correspondente.
- Dashboard enxuto com clientes sem retorno futuro, visitas agendadas, negócios
  com proposta em andamento e vendas concluídas. Os números seguem a carteira
  selecionada e RLS; parceiras não recebem indicadores internos de retornos/visitas.
- RLS em todas as doze tabelas públicas. Identidade/imobiliária dos registros não
  podem ser trocadas por UPDATE direto no navegador.
- Transferência de cliente pela responsável/proprietária, somente para a equipe
  interna da mesma imobiliária. Remoção de colaboradora transfere registros Agencia
  à proprietária e preserva registros Privado como carteira pessoal.
- Links de fotos assinados por 60 segundos; URLs já emitidas podem funcionar até
  expirar mesmo depois de revogar um compartilhamento.
- Avatares em bucket público próprio; documentos e fotos de imóveis em buckets privados.
- Exportação CSV com escape de fórmulas. Biblioteca XLSX vulnerável removida.

## Instalação local

Requisitos: Node.js 22 e npm. Usar somente o package-lock.json da raiz.

1. Execute `npm ci --ignore-scripts`.
2. Configure `.env.local` conforme `.env.example`.
3. Execute `npm run dev` e abra http://127.0.0.1:3000.

O checkout está configurado para o projeto novo; .env.local é ignorado pelo Git.
Nunca colocar chaves secretas/service_role/IA em variáveis VITE_. Na Vercel estão
configurados somente o endereço do projeto e sua chave pública publishable.

## Primeiro uso

Crie sua própria conta pela aplicação e confirme o email. Ao entrar sem vínculo,
a página inicial leva a Minha imobiliária. Crie a imobiliária para receber o papel
Proprietária e depois convide outras corretoras pelo email de suas próprias contas.
O convite aparece internamente após login com email confirmado; o formulário não
envia emails. Cada conta tem uma imobiliária ativa nesta versão.

Configuração Auth verificada e salva pelo painel autenticado em 7/12/2026:
Site URL: https://matchestate-delta.vercel.app; Redirect URL autorizada:
https://matchestate-delta.vercel.app/login. A configuração persistida foi confirmada
após recarregar o painel. O conector não expõe esse ajuste; foi feito pelo navegador.
O teste de cadastro/login com email real é feito pela pessoa que cria a conta;
automação não criou credenciais reais nem enviou emails nesta entrega.

## Arquivos, rascunhos e concorrência

As fotos são compactadas localmente apenas para a prévia. No salvamento são
convertidas em arquivos e enviadas ao bucket property-media. O banco rejeita Base64,
caminhos de outros imóveis e galerias com mais de 20 fotos.

Novos imóveis começam como Inativo durante o envio de fotos. Se ocorrer falha, o
registro é preservado como rascunho e a aplicação direciona à edição para revisar.
A edição usa a versão que originou o formulário; gravações concorrentes não são
sobrescritas silenciosamente. Recarregar antes de tentar salvar após conflito.

Arquivar preserva fotos e dados. Substituir/remover uma foto da galeria também
preserva o arquivo privado: ainda não há coleta física de órfãos. Isso evita apagar
arquivos quando uma resposta de rede é perdida ou outra edição está em andamento.
Parceiras não podem ler fotos antigas/rascunhos fora da galeria compartilhada.
Definir retenção e implementar coleta segura de arquivos antes do uso continuado.
O bucket client-documents está preparado; a interface de anexos será outra entrega.

## Banco e implantação

As nove migrações em supabase/migrations foram aplicadas no projeto novo. Os nomes
locais foram alinhados às versões registradas no Supabase para evitar reaplicação.
O schema private não deve ser exposto na Data API. Wrappers públicos de RPC usam
SECURITY INVOKER e implementações privadas validam a identidade/permissão.

A publicação usa o grafo real de imports, coletado por scripts/deployment-manifest.mjs.
Não envia .env, docs, testes, dumps nem SQL legados. O build remoto usa Node 22 e npm.
O repositório GitHub foi criado a partir deste checkout. `.env.local`, dependências,
builds, logs e capturas locais permanecem ignorados. O primeiro envio está na branch
`main`; o deploy automático da Vercel foi confirmado no projeto novo.

## Verificações

- `npm test`: 65 testes de equipe, carteira, RLS, sessão/cache, mídia, CSV, construtoras,
  atendimento/visitas atômicos, repetição, datas, cadastro simples e navegação.
- `npm run lint`: TypeScript (não é uma configuração ESLint).
- `npm run build`: build local de produção. Ainda há aviso de bundle grande.
- `npm audit`: sem vulnerabilidades conhecidas na verificação desta entrega.
- `node scripts/verify-live.mjs`: verifica acesso anônimo e headers na publicação,
  sem criar contas nem gravar dados. Requer acesso de rede e .env.local.
- supabase/tests/remote-smoke.sql: testes reais de Auth trigger/RLS/convites/carteira
  em uma transação com ROLLBACK. Executado com sucesso, sem dados fictícios persistidos.
- supabase/tests/construction-directory-smoke.sql: CRUD, isolamento, versão e URLs
  no banco real, com ROLLBACK. Tela e formulário publicados verificados com sessão autenticada.
- supabase/tests/client-followups-smoke.sql: atendimento/retorno, repetição,
  conflitos, duplicados, arquivamento e isolamento verificados no banco real;
  todos os registros de teste revertidos com ROLLBACK.
- supabase/tests/visits-smoke.sql: visitas, resultado, repetição, versão, escopo
  e cadastro pessoal no banco real, com todos os registros revertidos.
- Advisors de segurança: políticas do diretório sem alertas; em 7/12/2026 o Auth
  apontou proteção contra senhas vazadas desativada. Pendência de configuração:
  https://supabase.com/docs/guides/auth/password-security#password-strength-and-leaked-password-protection.
- Login e tela de cadastro publicados inspecionados visualmente no navegador.

O upload autenticado de foto e o fluxo completo com uma conta real ainda precisam
ser validados no piloto. Os testes SQL verificam as políticas; testes de helper
simulam a rede e não substituem um upload real pelo serviço Storage.

Backup: painel do Supabase verificado; o plano Free atual não inclui backups
agendados de projeto. Nenhum upgrade contratado. Ver [backup-recuperacao.md](docs/backup-recuperacao.md)
para estado, procedimento e pendências de banco/Storage. Backup completo e ensaio
de recuperação continuam pendentes; arquivamento e CSV não são substitutos.

## Fora deste piloto

Sites públicos, landing pages, captação de leads, importação/contas de construtoras
ficam desabilitados nas rotas/menu. As fontes antigas foram preservadas para
retomada posterior. Não publicar a carteira privada para fazer essas telas funcionarem.
Os SQL antigos, a função insegura de IA e os arquivos pnpm foram preservados como
texto em docs/legacy: não executar nem implantar esses arquivos.

Planejamento do MCP adiado: [docs/planejamento-mcp.md](docs/planejamento-mcp.md).
O diretório de materiais já está ativo; contas operadas por construtoras e
importação automática continuam fora desta entrega. Os links mantêm as permissões
do Drive original; o CRM não copia nem importa os arquivos.
