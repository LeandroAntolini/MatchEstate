# Integração Supabase, carteira e Storage

**Objetivo:** conectar o projeto autorizado kwydnukezwtvxoyqhalr e habilitar o fluxo
imobiliária → clientes → imóveis com fotos → atendimento, com isolamento no banco.
**Spec:** docs/escopo.md. Construção incremental sobre a base já revisada/testada.
**Stack:** React/Vite existente, Supabase Postgres/Auth/Storage, PGlite e Node tests.

## Decisões

- Projeto autorizado: MatchEstate, conexão Leandro Pessoal (outlook), inicialmente vazio.
- Aplicar primeiro a fundação testada; adicionar migrações versionadas para carteira.
- Cada registro tem agency_id explícito e corretor responsável. Usuárias da mesma
  imobiliária acessam a carteira Agencia; registros Privado ficam com a responsável.
- Parceiras não acessam a carteira completa. Compartilhamento expresso é somente
  leitura, por cliente/imóvel; revogar vínculo remove compartilhamentos.
- Responsável e proprietária podem excluir registros da carteira Agencia;
  colaboradoras podem atualizar, mas não trocar responsáveis ou imobiliária.
- Transferência de cliente e remoção de vínculo são RPCs transacionais, com locks.
- Fotos de imóveis e documentos ficam em buckets privados; usar caminhos no banco
  e URLs temporárias para exibição. Nenhum bucket público com fotos privadas.
- Nesta entrega, captação e sites públicos antigos ficam fora do fluxo ativo;
  publicar um imóvel e captar leads exige uma entrega posterior específica.
- Não criar contas reais nem enviar emails ou mensagens para testar.

## Tarefas

- [x] Aplicar fundação de equipe; configurar somente URL/chave pública em .env.local.
- [x] Testar schema de carteira e RLS: outra imobiliária, parceira, privadas,
  troca de proprietário, transferências e remoção de integrante.
- [x] Criar schema de clientes/imóveis/histórico/matches e compartilhamentos.
- [x] Criar buckets privados e políticas por registro; uploads validados e URLs assinadas.
- [x] Integrar cadastro/edição, fotos e compartilhamentos às telas existentes.
- [x] Aplicar migração real, conferir advisors e testar permissões com rollback.
- [x] Executar testes, TypeScript e build; registrar limitações e próximos passos.

## Revisão

Verificar transferência entre imobiliárias, reatribuição indevida, alteração de
vínculos pelo perfil, vazamento em histórico/matches, acesso a foto por caminho
conhecido, URLs assinadas expiradas e remoções interrompidas.

## Registro

- Fundação aplicada no projeto vazio após nova autorização do usuário.
- Security advisors da fundação: nenhum alerta.
- Navegador integrado não alcançou localhost anteriormente; testar novamente se
  disponível e não apresentar testes de componentes como validação visual real.

- Aplicadas três migrações no Supabase; versões locais alinhadas ao histórico remoto.
- Nove tabelas públicas com RLS. Advisors de segurança sem alertas.
- 34 testes locais passaram; TypeScript/build passaram; npm audit sem alertas.
- Smoke test no Postgres real passou e deu rollback; banco continua sem usuários/clientes.
- Verificação HTTP: carteira anônima vazia, perfil/RPC administrativa bloqueados,
  Storage não lista arquivos para visitantes; headers de segurança presentes.
- Vercel criou projeto prj_3LsA21lpJwXBGwrZSD7tq3dIB0GH na conta solicitada.
  Deployment dpl_A3rFgLpgs2nts4b24wkbPJSFKGwz READY, alias matchestate-delta.vercel.app.
- A ferramenta atribuiu o primeiro deployment a production por padrão. Nenhum
  conteúdo de cliente foi publicado; aplicação exige login. Declarar target nas próximas publicações.
- Snapshot do código publicado: bba14fd900afe3cb4f0a63259baa4bf1df38a891e1bad2029a168f0d33d6ad70.
- Revisão identificou riscos de limpeza concorrente e resposta de rede perdida:
  decisão de preservar arquivos privados/rascunhos e adiar GC. Há testes que falharam
  com a limpeza antiga e passaram com retenção. Parceiras só veem fotos da galeria.
- Edição usa expectedVersion capturado no formulário; o teste do helper falhou quando
  buscava a versão atual ao salvar e passou após a correção. RPCs revalidam após locks.
- Interface de login/cadastro verificada no navegador. Nenhuma conta real criada.
- Pendências de piloto: URL de confirmação de email no painel Auth, cadastro real e
  upload autenticado; interface de documentos, retenção/GC e GitHub em próxima entrega.

- 7/12/2026: usuário autenticou no navegador interno; Site URL alterada de localhost
  para https://matchestate-delta.vercel.app e Redirect URL /login adicionada.
  Valor persistido confirmado no painel após reload. Pendência de URL resolvida.
  Cadastro real e upload autenticado continuam como validação de piloto.
