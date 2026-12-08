# Base para imobiliárias — plano de implementação

> Execução nesta sessão, com testes e revisão do conjunto ao final.

**Objetivo:** estabelecer configuração e vínculos seguros para proprietária,
colaboradoras e parceiras, com gestão de equipe funcional.
**Arquitetura:** React/Vite existente; Supabase Auth; tabelas agencies, profiles,
agency_members e agency_invitations. RLS protege tabelas e RPCs fazem mudanças de
vínculo atomicamente. Schema novo, destinado a um Supabase vazio.
**Stack:** TypeScript, React, Supabase, testes Node e PostgreSQL embarcado PGlite.
**Spec:** `docs/escopo.md`.

## Restrições globais

- Sem conexão automática ao Supabase antigo, sem deploy remoto nesta entrega.
- Sem publicar dados privados nem enviar emails.
- Construtoras são etapa 2.
- Não atribuir papéis a partir de metadados editáveis ou do estado do navegador.
- Ausência de `.git`: manter arquivos originais no local; não criar histórico artificial.

## Foco da revisão

- Outra imobiliária não pode ler equipe, convites ou dados cadastrais privados.
- Usuária não pode promover a si própria ou alterar agency_id pelo perfil.
- Convite é aceito apenas pela destinatária, sem trocar o papel definido.
- Proprietária permanece proprietária; colaboradoras não gerenciam equipe.
- Troca de sessão limpa cache e estado para evitar dados da usuária anterior.

## Tarefas

- [x] 1. Normalizar instalação npm, retirar scripts de instalação indiscriminados,
  configurar URL/chave pública por ambiente e tela de configuração ausente.
- [x] 2. Escrever testes PostgreSQL de isolamento e acompanhar falha inicial.
  Gerar migração com CLI, implementar schema/RLS/RPCs e executar os testes.
- [x] 3. Integrar papéis reais e gestão de equipe ao frontend, sem alterações de
  vínculos diretas em profiles. Testar permissões e compilação.
- [x] 4. Isolar SQL legados inseguros, documentar implantação do schema novo e
  pendências; rodar testes, TypeScript, build e auditoria de dependências.

## Registro de execução

- Decisão: esta entrega cobre a fundação de imobiliárias/equipe; schema de carteira,
  Storage e captação pública terão entregas próprias, para não aplicar um schema
  incompleto como se o CRM inteiro estivesse pronto.
- A CLI global tentou criar arquivos em `C:\Users\leand\.supabase`, fora da área
  de escrita. Usar configuração local/sandbox ou CLI npm oficial, se necessário.

- Validação final: 19 testes passaram; TypeScript e build passaram; npm audit sem
  vulnerabilidades conhecidas. O build ainda sinaliza um bundle grande (otimização futura).
- A revisão encontrou uma corrida de refresh de perfil após troca de conta. Corrigida
  com verificação antecipada da identidade; o teste falhou sem a correção e passou com ela.
- CLI inicializada e migração gerada localmente após autorização automática da
  execução fora do sandbox. Nenhum projeto remoto foi vinculado ou alterado.
- Exportação XLSX vulnerável substituída por CSV com escape de fórmulas.
- Chrome DevTools indisponível e navegador integrado sem acesso ao localhost:
  validação visual e fluxo HTTP real do Supabase permanecem pendentes.
- Projeto Supabase informado depois: kwydnukezwtvxoyqhalr. Acesso negado nas três
  conexões do plugin; requer reconexão autorizando a organização desse projeto.
