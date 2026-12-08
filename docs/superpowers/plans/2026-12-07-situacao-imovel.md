# Situação e conferência dos imóveis

Continuação simples do roteiro profissional do CRM. A lista e o detalhe mostram
quando a situação atual do imóvel foi conferida. Imóveis sem conferência e
conferências de 30 dias ou mais recebem aviso. Criar um imóvel ativo, mudar seu
status ou confirmar pelo detalhe registra a conferência; edições de preço e
descrição não renovam a data.

- [x] Criar coluna de última conferência sem preencher registros antigos.
- [x] Proteger confirmação com permissão de edição e bloquear imóveis inativos.
- [x] Registrar a data na criação/alteração explícita de status.
- [x] Mostrar idade da conferência na lista e ação de confirmação no detalhe.
- [x] Atualizar README e executar verificação TypeScript/build.
- [x] Aplicar migrations, verificar schema/RPC e advisors no Supabase.
- [x] Publicar em produção e abrir a lista do CRM.

Resultado Supabase: migrations `20261208005714` e `20261208010151` aplicadas. A
coluna, wrapper RPC e gatilho estão presentes; `anon` não pode executar,
`authenticated` pode, e nenhum imóvel recebeu confirmação histórica presumida.
Advisor de segurança segue com o alerta anterior de proteção contra senhas
vazadas desativada. Avisos de índice não usado são informativos e anteriores à
adoção do CRM.

TypeScript e build de produção passaram. Bundle atual: 1.32 MB antes de gzip; o
aviso de tamanho já aparecia nas publicações anteriores.

Deployment `dpl_AnvmvCsTiUEUzsxiv6i7ee4eNH5y` READY em produção, alias
https://matchestate-delta.vercel.app, snapshot SHA256
`2e641748da4df0b1d8217f0e360b3ebdfec10183c675bda8a662274e2caba278`.
Inspeção autenticada abriu a lista de imóveis sem erros. A conta não tem imóveis,
portanto o detalhe e a ação de conferência aguardam o primeiro cadastro real;
nenhum registro de demonstração foi criado.
