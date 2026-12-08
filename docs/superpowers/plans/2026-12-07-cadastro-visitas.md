# Cadastro simples, WhatsApp e visitas

Execução inline com implementação incremental, TDD e revisão independente final.
Continuação autorizada do roteiro: itens 4, 6 e 7, mantendo MCP para depois.

Decisões: novo cliente em uma tela, nome/telefone obrigatórios, interesse e demais
preferências opcionais. Não presumir orçamento/quartos/tipo que não foram informados.
Salvar diretamente no cadastro do cliente; pode complementar pelo perfil existente.
WhatsApp apenas abre conversa; apresentação do imóvel é texto copiado, sem envio.
Visita liga cliente e imóvel, com data/hora de São Paulo, status e resultado.
Agendamento/reagendamento/cancelamento/resultado entram no histórico uma vez;
não contam como contato manual. Sem agenda externa ou notificações automáticas.
Meu dia reúne visitas agendadas da responsável, além dos retornos existentes.

Segurança: autorização de edição ao cliente e leitura do imóvel. Cliente de
imobiliária só pode usar imóvel compartilhado da mesma imobiliária, para não
vazar título de imóvel privado no histórico interno. Parceiras não têm acesso às
visitas internas. RPC atômico, versão capturada ao abrir formulário, repetição
idempotente; campos/vínculos imutáveis após criação; sem exclusão de visitas.

- [x] Testar e implementar helpers de cadastro/WhatsApp/apresentação e datas.
- [x] Simplificar cadastro e completar preferências no editor existente.
- [x] Testar e implementar migração/RPC de visitas e histórico de eventos.
- [x] Formulário/lista de visitas no cliente e seção no Meu dia.
- [x] Revisão independente, testes completos, TypeScript/build e smoke remoto.
- [x] Migração Supabase, publicação Vercel e inspeção autenticada.

## Backup: verificação separada

Painel autenticado inspecionado: projeto kwydnukezwtvxoyqhalr na organização
Leandro Antolini, plano Free. A página Backups informa que o plano não inclui
backups de projeto; oferece upgrade para backups agendados. Nenhum plano alterado.
O conector não expõe listagem/exportação de backups. Documentar recuperação e
pendência de backup separado de banco/Storage; não declarar backup configurado.
Fonte: https://supabase.com/docs/guides/platform/backups.

## Decisões de revisão

O fluxo legado só permitia INSERT de cliente por staff. A migração permite
cadastro pessoal de Autônomo/Parceiro com autora autenticada e agência nula/atual,
e impede promover para Agência sem papel interno. Testes cobrem ambos os papéis.
Eventos automáticos de visita usam texto neutro, sem copiar o título do imóvel,
para preservar sua privacidade mesmo se um cliente pessoal for compartilhado
depois. Nome do imóvel é resolvido pela relação protegida por RLS na lista.
O cadastro apenas com contato não gera matches antes de haver preferências reais.

## Resultado

65 testes passaram; TypeScript e build de produção passaram. Revisão independente
concluída sem bloqueadores após corrigir cadastro pessoal e privacidade do título.
Migração 20261208004548 aplicada; smoke real de visitas, resultado, repetição,
versão, isolamento e cadastro pessoal passou com ROLLBACK de todos os fixtures.
Advisors de segurança: só permanece o aviso anterior de senhas vazadas no Auth.
Deployment dpl_D9AUK2gFqzs65Ni6J5qxP5Upnver READY em production, alias
https://matchestate-delta.vercel.app; snapshot SHA256
3d14e3ed5af65e64837597dab7454445982d44a33d01017c4f8cfe752fed9f5d.

Verificação autenticada: cadastro curto com essenciais, seção opcional expandida
com valores ainda não informados; Meu dia carregou visitas e retornos sem erro.
Não foram gravados clientes ou visitas fictícias na conta. Fluxo completo de uma
visita com dados reais ainda depende de validação do piloto; operações/políticas
foram verificadas pelos testes de banco. HTTP/SDK ao vivo: acesso anônimo a visitas
negado e headers de segurança presentes. MCP/voz não implementados nesta etapa.

Backup: painel Free verificado, sem backups agendados disponíveis. Runbook e
pendências em docs/backup-recuperacao.md. Sem upgrade ou teste destrutivo em produção.
