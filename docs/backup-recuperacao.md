# Backup e recuperação do MatchEstate

## Estado verificado

Em 7/12/2026, painel autenticado do projeto kwydnukezwtvxoyqhalr, organização
Leandro Antolini: plano Free. Backups agendados de projeto não estão disponíveis.
Não houve upgrade, contratação, restauração ou cópia de credenciais.
O conector atual não oferece exportação/listagem de backups.

Página verificada: https://supabase.com/dashboard/project/kwydnukezwtvxoyqhalr/database/backups/scheduled.
Documentação: https://supabase.com/docs/guides/platform/backups.

## O que já protege contra erros comuns

- Cliente arquivado pode ser restaurado sem perder histórico e retornos.
- Imóveis e arquivos anteriores são preservados no fluxo de edição/arquivamento.
- Versões evitam substituir uma edição mais recente silenciosamente.
- Migrações e código local reproduzem a estrutura; não substituem os dados.

Essas proteções não recuperam um projeto/bucket perdido. CSV também não é backup
integral: não inclui contas, vínculos, políticas, históricos e bytes dos arquivos.

## Próxima implantação operacional

Escolher backups gerenciados do banco em um plano que os ofereça, ou definir
uma rotina externa de exportação com credenciais administrativas restritas ao
ambiente de backup. Nunca usar service_role no navegador nem em variáveis VITE_.
Mesmo com backup de banco, copiar os arquivos do Storage separadamente: o backup
do banco mantém os metadados, não o conteúdo dos objetos. Incluir property-media,
client-documents e avatars, com caminho original e verificação de integridade.

Guardar cópias criptografadas fora do projeto, com retenção e acesso definidos.
Definir frequência conforme a quantidade de dados que se aceita perder e emitir
alerta quando o job falhar. Não gravar dumps/dados pessoais no repositório ou Vercel.

## Ensaio de recuperação

1. Escolher uma cópia datada e conferir que banco e arquivos pertencem ao mesmo período.
2. Restaurar em ambiente isolado, nunca sobre o projeto em produção como teste.
3. Conferir estrutura, políticas, perfis/vínculos e dados; restaurar os objetos
   nos mesmos caminhos e conferir tamanhos/hashes.
4. Testar login autorizado, leitura entre equipes, cliente/histórico/retornos,
   visitas, materiais e fotos; garantir que visitante anônimo continua sem acesso.
5. Registrar duração, contagens, divergências e correções. Só considerar o backup
   operacional depois desse ensaio e de uma rotina verificada de novas cópias.

Pendência aberta: backup integral automatizado e ensaio em ambiente isolado ainda
não implementados. Nenhum teste de restauração foi feito sobre os dados reais.
