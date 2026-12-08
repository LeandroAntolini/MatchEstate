# Etapa 12 de 12: indicadores úteis

Resumo visual enxuto, sem gráficos, com quatro contagens que ajudam a decidir o
próximo passo da carteira.

- [x] Clientes ativos/negociando sem retorno futuro agendado.
- [x] Visitas com status Agendada, incluindo pendências de resultado.
- [x] Propostas abertas: proposta enviada, aguardando resposta, assinatura e
      finalização da compra.
- [x] Vendas concluídas conforme a etapa do funil do cliente.
- [x] Filtrar Meus/Imobiliária respeitando RLS e não mostrar retornos/visitas às
      parceiras, cujos dados são internos.
- [x] Estados de carregamento, falha com nova tentativa e valores zero reais.
- [x] Atualizar README e validar TypeScript/build.
- [ ] Publicar e conferir a tela de indicadores no ambiente de produção.

As contagens usam apenas IDs, etapa, status, visibilidade e datas necessárias;
não carregam nomes/contatos para a visão geral. Os links levam às respectivas
carteiras ou ao Meu dia, onde os registros podem ser consultados.

TypeScript e build de produção passaram. O build removeu o dashboard de gráficos
legado, reduzindo o bundle principal de aproximadamente 1,326 kB para 968 kB;
ainda existe aviso acima do limite de 500 kB. A publicação não foi criada: a
Vercel MCP respondeu 403 na chamada de criação; estar logado no dashboard web
não renovou a permissão da integração. Não há CLI Vercel instalada aqui. O CRM
de produção ainda não inclui esta tela simplificada.
