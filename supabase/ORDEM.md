# Como reconstruir o banco do Solutions Estúdio (E-N4, OD 009)

O banco implantado (Supabase `solutions-estudio`, ref `lxotkjkthjviuectamtl`) é reconstruído aplicando os arquivos de `supabase/` **na ordem de `ORDEM.txt`**. Desde a OD 009 tudo o que existe no banco implantado está versionado: as funções `pts_hml.revogar`, `revogar_vencidos`, `vencimento_no_log`, a coluna `emissores.expira_em`, as ferramentas da bateria (`_chamar`, `_env`, `_ev`, `_teste`, `_teste2`), o cadastro dos agentes de teste e o agendamento do motor.

## Prova de equivalência

`solutions-tests/homologacao/od009/testes-d1-od009/d1-01-reconstrucao.test.mjs` aplica a `ORDEM.txt` num PostgreSQL 16 vazio (com a simulação mínima do Supabase em `lib/stubs-supabase.sql`) e compara, item a item, com a impressão do banco implantado tirada depois da aplicação da v3 (`evidencias/od009/impressao-implantado.json`):

- definição de cada função de `pts_hml` e `public.pts_*`/`mcp_*` (MD5 do texto, sem comentários e espaços);
- colunas, restrições, índices, gatilhos e permissões de `pts_hml`.

## O que não vem do SQL (por desenho)

- **Segredos**: tokens e chaves HMAC são gerados no próprio banco (Vault) ou ficam como segredo de função (`origem = env`). Nenhum vai para o repositório.
- **Dados**: tarefas, eventos, decisões e logs de homologação não fazem parte da reconstrução.
- **Funções de borda**: o código está em `supabase/functions/*/index.ts`; a versão implantada de cada uma está no relatório da OD 009.

## Arquivos

| Arquivo | Origem |
|---|---|
| `schema.sql`, `mcp_joana.sql` | SOL v1 e MCP da Joana (OD 001) |
| `pts_hml.sql`, `pts_hml_complementos.sql`, `pts_hml_joana.sql` | registro de homologação (OD 005) |
| `pts_hml_v1_validade.sql` | validade e revogação de credenciais (OD 006) — **novo no repositório na OD 009** |
| `pts_hml_v2_seguranca.sql`, `pts_hml_v2_motor.sql`, `pts_hml_v2_complementos.sql`, `pts_hml_v2_api.sql` | registro v2/v2.1 (OD 007) |
| `pts_hml_v2_faltantes.sql` | o que estava só no banco (OD 005/007) — **novo no repositório na OD 009** |
| `pts_hml_v3.sql` | correções da OD 009 |
| `mcp_estudio_v3.sql` | preparado, **não aplicado** (aguarda o Renato) |
