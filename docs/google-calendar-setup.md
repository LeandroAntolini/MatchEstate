# Google Agenda no MatchEstate (homologação)

## Escopo

O corretor conecta a própria conta Google pela tela **Configurações → Integrações**.
O app cria um calendário secundário chamado `MatchEstate`; retornos e visitas só
são enviados quando o corretor marca a atividade. O token de atualização fica
cifrado por AES-GCM no servidor Supabase. A integração não recebe acesso à agenda
principal nem a outros calendários.

## Configuração Google Cloud

1. Crie ou selecione um projeto de homologação no Google Cloud e habilite a Google Calendar API.
2. Configure a tela de consentimento OAuth como Externa em modo de teste e adicione a conta Google que fará a homologação como test user.
3. Crie um OAuth Client ID do tipo Web application.
4. Cadastre este Authorized redirect URI exato:

   `https://vtbcgisbglopgfmbfdbh.supabase.co/functions/v1/google-calendar`

5. Guarde o Client ID e Client Secret no Supabase como secrets da Edge Function `google-calendar`. Nunca coloque esses valores em Vercel, frontend, commits ou mensagens.

## Secrets Supabase

Configure no projeto de homologação:

- `GOOGLE_CLIENT_ID`: Client ID do OAuth Web.
- `GOOGLE_CLIENT_SECRET`: segredo do OAuth Web.
- `GOOGLE_TOKEN_ENCRYPTION_KEY`: chave aleatória base64 de 32 bytes, exclusiva deste ambiente.
- `GOOGLE_CALENDAR_REDIRECT_URI`: o URI exato acima.
- `GOOGLE_CALENDAR_APP_ORIGIN`: origem do frontend de homologação que será usada no redirect de volta.
- `GOOGLE_CALENDAR_ALLOWED_ORIGINS`: lista separada por vírgula das origens autorizadas do frontend de homologação.

Exemplo de origem de homologação: `https://matchestate-git-feat-crm-mcp-fo-072710-fiftys-projects-d9fd4675.vercel.app`.
Confirme no painel Vercel qual Preview está ativo antes de configurar. Não use a origem de produção para testes.

Na homologação, a migração `20261208150632_google_calendar_sync.sql` já foi aplicada e a Edge Function `google-calendar` versão 1 já está publicada com `verify_jwt=false`. Após configurar os secrets, valide status e conexão. O callback OAuth valida state aleatório, hash, validade curta e uso único; as chamadas POST exigem JWT Supabase válido.

## Testes de homologação

1. Entre no MatchEstate com o usuário de teste e abra Integrações.
2. Conecte o Google; confira o consentimento limitado a `calendar.app.created` e a criação do calendário `MatchEstate`.
3. Marque um retorno em um atendimento de teste e confira o evento de dia inteiro.
4. Marque uma visita e confira horário de Brasília e local limitado a bairro/cidade.
5. Edite a visita e confirme que o evento é atualizado; cancele/desmarque e confirme que o evento é removido.
6. Desconecte e confirme que o refresh token foi revogado e que a interface não considera as atividades sincronizadas como conectadas.

Enquanto o app Google OAuth estiver em Testing, contas de teste são limitadas e refresh tokens com escopos além de identidade podem expirar em sete dias. Para operação externa contínua, revalidar os requisitos de publicação/verificação do Google e monitorar a validade das conexões.

Ao desconectar, o MatchEstate revoga o refresh token e remove a seleção local das atividades sincronizadas. O calendário secundário e seus eventos permanecem na conta Google. Na próxima conexão, o app reutiliza o mesmo calendário.
