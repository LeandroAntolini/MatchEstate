# MatchEstate — retomada em 7 de dezembro de 2026

## Escopo confirmado

O produto atende imobiliárias desde a primeira versão. Vanessa é proprietária de
uma imobiliária e opera sozinha hoje; deve poder incluir corretoras colaboradoras
e parceiras sem refazer o sistema. Contas operadas por construtoras ficam para a
segunda etapa. Preservar React, Vite e TypeScript e reaproveitar as telas existentes.

## Decisões de implementação

- Cada carteira pertence explicitamente a uma imobiliária; o corretor responsável
  não define sozinho a propriedade dos dados.
- Proprietária administra a imobiliária, os vínculos e a carteira compartilhada.
- Colaboradora participa da carteira marcada como `Agencia`, podendo atualizar
  registros, sem administrar vínculos. Só a proprietária ou responsável exclui.
- Parceira tem acesso de leitura aos registros expressamente compartilhados.
  Ser parceira não libera automaticamente os clientes da imobiliária.
- Registros `Privado` ficam com a responsável. A proprietária não vê carteiras
  pessoais privadas de outras corretoras.
- Vínculo é controlado no banco, por convite e aceitação. Nesta primeira base cada
  corretora tem uma imobiliária ativa, compatível com a interface existente.
- Remover vínculo revoga o acesso imediatamente e transfere a carteira da
  imobiliária à proprietária em uma única transação. Dados privados permanecem
  pessoais. Proprietária não pode abandonar a imobiliária por esse fluxo.
- Construir primeiro a base de imobiliárias/equipe e validar antes de conectar
  infraestrutura remota e liberar dados reais.

## Estratégia

Escolhida na conversa: evolução incremental da aplicação existente. Reescrever
todas as telas aumentaria o trabalho sem resolver, por si só, as permissões.
Manter apenas os filtros no navegador também não protege o acesso pela API.
As permissões serão impostas por RLS e operações transacionais no banco.

## Próximas entregas

1. Base de imobiliárias/equipe, ambiente configurável e testes de isolamento.
2. Schema completo da carteira, Storage de imóveis/documentos e integração das telas.
3. Publicação explícita de imóveis, captação de leads com validação e proteção contra abuso.
4. Piloto com Vanessa, recuperação de backups e implantação na Vercel.
5. Contas de construtoras e importações assistidas por IA.

## Restrições conhecidas

A cópia local não contém `.git`; não há histórico disponível para comparar nela.
O conector GitHub retornou 404 ao consultar o repositório informado. Não há schema
completo versionado do banco antigo. Não aplicar os SQL legados em projeto novo.
Nenhum dado remoto foi lido, alterado ou migrado durante a inspeção inicial.

Projeto Supabase informado pelo usuário: `kwydnukezwtvxoyqhalr`.
Em 7/12/2026, as três conexões disponíveis (Fifty-Fifty, AllSports e
LeandroAntolini82) não tinham permissão nesse projeto, e ele não aparecia nas
listas de projetos acessíveis. Conexão e aplicação de migrações remotas pendentes.

## Estado após integração

Nova conexão Leandro Pessoal (outlook) autorizada e confirmada. Fundação de equipe,
carteira e Storage aplicados no Supabase kwydnukezwtvxoyqhalr. Projeto matchestate
criado na Vercel da conta leandro.antolini@outlook.com, com publicação piloto em
https://matchestate-delta.vercel.app. Login/cadastro inspecionados no navegador.
Testes SQL reais revertidos; não há contas nem clientes de teste persistidos.
Ver README.md para validações e pendências antes de uso com dados reais.
