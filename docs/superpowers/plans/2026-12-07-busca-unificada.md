# Busca unificada

Etapa 10 de 12 do roteiro simples. Ampliar a busca global já presente sem criar
novos fluxos: clientes, imóveis, construtoras e títulos dos materiais.

- [x] Buscar construtoras e materiais junto aos resultados existentes.
- [x] Ignorar acentos ao comparar nomes, localidades e títulos.
- [x] Usar consultas autenticadas; o conjunto de resultados continua limitado
      pelas políticas RLS do Supabase.
- [x] Exibir estado de carregamento, erro e ausência de resultados.
- [x] Atualizar README e validar TypeScript/build.
- [x] Publicar e conferir o deployment principal sem salvar dados fictícios.

Resultados de construtora/material abrem a seção Construtoras para localizar o
link externo. A busca não abre Drive diretamente nem altera o compartilhamento
dos diretórios.

## Estado desta etapa

A busca foi implementada localmente para nomes e contatos de clientes,
características de imóveis, nomes de construtoras e títulos de materiais. A
consulta de construtoras lê somente id, nome e materiais; os demais dados seguem
protegidos pelas políticas RLS e não são trazidos para esta busca.

`npm run lint` e `npm run build` passaram. O painel autenticado da Vercel confirmou a publicação `dpl_K59U4r4TU2JFNTuXzw8yurA2RRTJ` como Ready e associada ao domínio principal. A busca foi aberta no CRM; o estado vazio apareceu para uma consulta sem correspondências. A conta não possui construtoras/materiais cadastrados, portanto uma correspondência desse tipo aguarda o primeiro dado real.

Depois da publicação, uma otimização adicional local limitou a consulta de construtoras aos campos usados pela busca. A Vercel MCP respondeu 403 ao tentar publicar essa revisão e o CLI não está instalado; essa otimização pequena ainda não está no deployment. A versão publicada preserva RLS e a funcionalidade da busca. Nenhum dado de teste foi criado.
