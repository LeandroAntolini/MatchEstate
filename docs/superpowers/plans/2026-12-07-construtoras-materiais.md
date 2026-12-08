# Lista de construtoras e materiais

**Objetivo:** restaurar Construtoras no menu com listas pessoais e da imobiliária,
para encontrar materiais/empreendimentos sem procurar links no WhatsApp.
**Escopo autorizado:** cadastro de nome, observações e vários links identificados
por material/empreendimento; editar, pesquisar e excluir só esse cadastro.
O clique abre a origem em outra aba. Não importar, copiar ou analisar os arquivos.
Contas operadas por construtoras e extração por IA continuam para outra etapa.

## Modelo

Uma tabela construction_companies guarda nome, observações e a coleção de links
(título/URL) de cada cadastro. O salvamento da coleção é atômico, com versão para
conflitos de edição. Sem nova dependência ou serviço externo.

- Minha lista: pertence à corretora e permanece pessoal, mesmo se mudar de equipe.
- Da imobiliária: staff pode cadastrar e consultar; autora ou proprietária edita
  e exclui. Parceiras não recebem a lista interna automaticamente.
- RLS e privilégios por coluna impedem mudar autora/escopo pelo navegador.
- Exclusão afeta somente o cadastro e seus links, sem tocar na carteira de imóveis.
- URLs HTTPS sem credenciais, com título e limites de quantidade/tamanho.
- Sem requisição de backend para os links; acesso ao Drive continua dependendo das
  permissões originais concedidas pela construtora.

## Tarefas

- [x] Salvar o planejamento adiado do MCP em docs/planejamento-mcp.md.
- [x] Escrever testes de validação/CRUD/RLS/versão e acompanhar falhas iniciais.
- [x] Implementar a migração de diretório, validação e acesso tipado.
- [x] Substituir tela legada, adicionar rota e botão lateral.
- [x] Executar testes, TypeScript, build e revisão das permissões.
- [x] Aplicar migração, conferir segurança e publicar o código validado na Vercel.
- [x] Validar a publicação e registrar resultados/limitações.

## Evidências e restrições

O checkout original não contém .git; não inventar histórico ou sobrescrever repo.
Publicação atual foi feita pelo snapshot local. Usar a mesma conta/projeto já
autorizados no Supabase e Vercel, após conferir os alvos atuais.

## Revisão

Verificar outra imobiliária, registros pessoais de colegas, ex-integrante, parceira,
URL javascript/data/credenciais, edição obsoleta e exclusão sem efeitos em imóveis.

## Resultado em 7/12/2026

45 testes passaram; TypeScript e build local passaram. Revisão final sem bloqueadores.
Migração 20261207180711 aplicada no Supabase. Smoke real de CRUD, isolamento,
versão e URL passou com ROLLBACK, sem registros fictícios persistidos.
Deployment dpl_J2XGuuYWYkoUDKFhND8VpcjpYGYR READY em production, alias
https://matchestate-delta.vercel.app/construtoras. Tela autenticada, botão lateral,
listas e formulário com novo link verificados no navegador; formulário cancelado.
Advisors: proteção contra senhas vazadas desativada no Auth, registrada como
pendência geral. Nenhum alerta de política da tabela nova. Bundle grande permanece.
