# Etapa 11 de 12: proteção e recuperação

Escopo definido pelo usuário: arquivar/restaurar, aviso de alterações não
salvas, falhas de salvamento visíveis e rotina de backup/recuperação verificada.

- [x] Arquivar e restaurar registros sem exclusão definitiva.
- [x] Avisar sobre alterações não salvas nos formulários principais.
- [x] Mostrar falhas de salvamento e preservar rascunhos quando possível.
- [ ] Implementar cópia agendada do banco e dos objetos do Storage.
- [ ] Restaurar uma cópia em ambiente isolado e registrar a validação.

## Situação e decisão necessária

O projeto Supabase está no plano Free. A documentação atual informa backups
automáticos diários de banco para planos Pro ou superiores; os objetos do Storage
não são incluídos nesses backups. Para o plano Free, a recomendação é exportar o
banco com a CLI e manter cópias externas. Os arquivos de Storage precisam de uma
cópia separada.

Fontes oficiais:

- [Backups de banco no Supabase](https://supabase.com/docs/guides/platform/backups)
- [Exportar objetos do Storage](https://supabase.com/docs/guides/storage/management/download-objects)
- [Segurança de senhas](https://supabase.com/docs/guides/auth/password-security)

A rotina completa conterá clientes, contatos, históricos, visitas, imóveis,
metadados e fotos/documentos privados. A origem autorizada da cópia, destino
externo, retenção e credenciais de automação precisam ser definidos antes de
enviar esses dados a outro serviço. Não será usado o próprio projeto Supabase
como único destino de backup.

## Proposta inicial

Manter o plano Free e fazer exportação diária criptografada do banco e dos
arquivos de Storage para uma pasta privada em Drive/OneDrive. Manter 30 cópias
diárias e fazer um ensaio trimestral de restauração em um ambiente isolado, sem
escrever sobre a produção. O job terá logs sem dados pessoais e alertará quando
uma cópia ou validação falhar.

Ainda não autorizado: escolher e usar o destino externo para transferir cópias
com dados pessoais/privados. A proposta deve ser confirmada antes de conectar o
job e enviar a primeira cópia. Nenhum backup real foi gerado neste trabalho.
