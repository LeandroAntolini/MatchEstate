# MCP do MatchEstate — plano e andamento

**Estado:** implementação em andamento. O documento de setup contém o estado da
conexão Gemini, ferramentas de leitura e validações já feitas. Esta página mantém
o escopo original e as decisões para as etapas seguintes.

## Objetivo

Permitir que assistentes consultem o CRM e executem ações específicas autorizadas,
preservando as permissões de corretoras, imobiliárias e parceiras.

## Integrações consideradas

- Gemini CLI: suporte documentado a servidores MCP.
- Gemini web/app: suporte a apps MCP personalizados, com restrições de conta,
  idioma e região. Revalidar disponibilidade no Brasil quando iniciarmos.
- Muse da Meta: conectores personalizados documentados; confirmar no produto se
  aceita diretamente nosso endpoint MCP. Uma API do CRM pode ser alternativa.
- O servidor deve ser reutilizável por diferentes clientes compatíveis.

Referências consultadas:
- https://geminicli.com/docs/tools/mcp-server/
- https://support.google.com/gemini/answer/17209137?hl=en
- https://www.meta.com/en-gb/help/superintelligence/1687253048996149/

## Primeira entrega sugerida: consultas

- Buscar clientes e imóveis por filtros.
- Consultar imóveis compatíveis com o perfil de um cliente.
- Resumir histórico de atendimento autorizado.
- Listar clientes sem contato recente e produzir relatórios da imobiliária.

## Segunda entrega sugerida: alterações limitadas

- Registrar interação de atendimento.
- Atualizar uma etapa do funil.
- Exigir confirmação para ações de maior impacto, conforme o cliente utilizado.
- Registrar pessoa, ação, registro afetado, horário e resultado.

## Arquitetura e segurança

Criar uma camada de API autenticada e um servidor MCP próprio do produto, separado
do conector administrativo Supabase utilizado no desenvolvimento. Preferir OAuth
por usuária, escopos explícitos e revogação, mantendo RLS e regras de negócio.

Não conceder acesso irrestrito ao banco nem expor chaves administrativas ao modelo.
Uma parceira só acessa registros expressamente liberados. Validar entradas, limitar
volume/custo de consultas, tratar saídas de IA como dados e minimizar dados pessoais
enviados aos assistentes. Registrar acesso e definir retenção.

## Próximas decisões e etapas

Revalidar protocolos, autenticação e suporte dos clientes escolhidos; selecionar
o próximo conjunto de ferramentas com a Vanessa; concluir credenciais OAuth do
Google Agenda; e autorizar separadamente qualquer escopo que altere dados. Manter
homologação isolada da produção e testar isolamento antes de cada liberação.
# Base de atendimento disponível para a integração futura

Na primeira etapa de rotina, o CRM ganhou operações de banco autenticadas para
registrar atendimento (`register_client_contact`), definir/concluir próximo retorno
(`save_client_followup`) e localizar possíveis duplicados (`find_duplicate_clients`).
O adaptador MCP futuro poderá reutilizar essas regras via API do produto, com
identidade da usuária e RLS. Não entregar chave administrativa ao assistente.
Atendimento e retorno são atômicos; ID de requisição evita duplicação em repetição;
versão impede sobrescrever um retorno alterado enquanto o formulário estava aberto.
As datas desta etapa são dias do calendário de São Paulo, sem horário. O assistente
deverá esclarecer nomes/datas ambíguos antes de alterar os registros.

Visitas também têm comando autenticado `save_client_visit`: vincula cliente e
imóvel, agenda/reagenda/cancela e registra resultado com histórico atômico.
O adaptador futuro deve enviar UUID estável por visita, versão de origem e
data/hora ISO explícita. A tela trabalha com horário de Brasília; não inferir
horário ambíguo de comandos de voz. Repetir o mesmo payload é seguro. Nome do
imóvel deve ser resolvido pelo acesso atual, sem copiar dados privados para
históricos que possam ser compartilhados depois.

