# Link público de imóvel — especificação

## Intenção
Permitir que a corretora gere um link individual para compartilhar um imóvel com um cliente. A página pública apresenta um resumo e fotos sem endereço exato.

## Conteúdo permitido
- Título, finalidade, tipo, preço, cidade, bairro, quartos, suítes, vagas, área e características do imóvel.
- As fotos vinculadas à galeria, servidas por URLs assinadas temporárias.

## Conteúdo proibido
- Rua, número, unidade, coordenadas, CPF, dados de clientes, material privado da construtora e IDs internos.
- Leitura anônima de tabelas ou do bucket privado.
- Envio automático de mensagem. O WhatsApp abre com um rascunho que a corretora pode revisar.

## Comportamento
- A corretora responsável cria um token aleatório de 256 bits; o banco guarda somente SHA-256 do token.
- Cada link expira em 30 dias e pode ser revogado individualmente. Um imóvel pode ter vários links ativos independentes.
- Só imóveis com status Disponível podem gerar ou resolver link. Uma mudança de status torna o link indisponível.
- A Edge Function de criação exige uma sessão válida e confirma que o usuário pode editar o imóvel.
- A resolução pública valida token, expiração, revogação e status; retorna somente os campos permitidos e URLs assinadas por 1 hora.
- Resolução usa resposta sem cache e 404 genérico para token inválido, expirado, revogado ou imóvel inelegível.
- Na tela autenticada, a corretora pode criar links, copiar, abrir o rascunho do WhatsApp e revogar cada link individualmente.
- Revogar bloqueia novas resoluções; URLs assinadas anteriormente podem permanecer acessíveis por até 1 hora.

## Abordagem e restrições
- Edge Functions do Supabase para criação autenticada e resolução anônima; tabela de share com RLS e sem acesso anon.
- O bucket property-media permanece privado.
- Não aplicar migração nem publicar funções no Supabase de produção nesta entrega; trabalhar na branch e Preview.
