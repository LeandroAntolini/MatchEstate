# Imóvel, construtora e materiais

Etapa 9 de 12 no roteiro de evolução simples. Vincular imóveis ao diretório da
construtora para abrir os materiais em contexto, sem importar/replicar arquivos.

- [x] Relacionar imóvel com registro autorizado do diretório.
- [x] Aplicar regra de escopo no banco para listas da imobiliária e pessoais.
- [x] Oferecer seleção no cadastro e edição do imóvel.
- [x] Exibir materiais da construtora no detalhe do imóvel.
- [x] Atualizar README e executar TypeScript/build.
- [x] Aplicar migration, verificar regra e advisors do Supabase.
- [x] Publicar, abrir telas de cadastro/diretório e registrar limitações.

Supabase: migration `20261208011256` aplicada. A coluna, chave estrangeira e
gatilho estão instalados; o gatilho exige lista da mesma imobiliária para imóvel
Agência e lista pessoal da responsável para imóvel Privado. O histórico está
vazio, então nenhuma relação preexistente precisou ser migrada. Advisors mantêm
o alerta prévio de Auth e observam índices ainda sem uso; sem novo alerta de
segurança associado à mudança.

TypeScript e build passaram. A compilação continua avisando que o bundle principal
excede 500 KB, uma pendência de desempenho já conhecida.

Deployment final `dpl_AuAU8mvwW9VyJfzPtTHBeQ26mPP9` READY, alias
https://matchestate-delta.vercel.app, snapshot SHA256
`41311954b04c4fcfcc47a277bf1d138bf61a78161f3357a7eeff27a62f075a47`.
Na sessão autenticada foram conferidos os escopos Agência e Privado, o estado de
carregamento da lista e o link de cadastro no diretório. A conta não tinha
construtoras nem imóveis; nenhum dado fictício foi salvo, então a lista de links
no detalhe do imóvel aguarda o primeiro cadastro real.
