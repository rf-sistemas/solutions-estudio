# MCP da Joana — troca para o v3 e volta (OD 011)

**Situação:** o conector ativo NÃO foi trocado. Este é o procedimento pronto para quando o Renato aprovar.

| | Ativo hoje | Preparado |
|---|---|---|
| Função `mcp-estudio` | código "mcp-estudio v2" (painel: versão 3, `ezbr_sha256` b84939d8…3bf), cópia em `supabase/functions/mcp-estudio-ativo/index.ts` | `supabase/functions/mcp-estudio/index.ts` + `regras.ts` (v3) |
| Banco (`public.mcp_*`) | sem colunas de nível, sem `mcp_taxa` | `supabase/mcp_estudio_v3.sql` (aditivo) |
| Cota | conta chamadas pelo `mcp_log` depois de executar (E-B3) | reserva atômica ANTES de executar, item por item de lote: 60 `tools/call` + 240 demais métodos por hora |
| Permissão | tudo ou nada (`mcp_acessos.ativo`) | por ferramenta (E-B4): `nivel` leitura/total + lista `ferramentas`. Quem já está liberado fica `total` (Joana sem mudança); **cadastro novo nasce `leitura`** (OD 013, D5-06.6) |
| Ferramentas | 23 | as mesmas 23 (+ `revisor-auto` aceito como revisor em `pts_criar_tarefa`) |

## Testes já feitos (sem tocar no ativo)
- Regras puras (`permitida`, `contar`) — suíte de unidade do v3.
- PostgreSQL 16 com `schema.sql` + `mcp_joana.sql` reais (D1-04.7): 40 reservas simultâneas de 2 ferramentas com cota 60 → **exatamente 30 aceitas, 10 recusadas, consumo 60** (recusa não consome); **rollback devolve o schema public idêntico** (impressão MD5 de funções, colunas, restrições e tabelas); troca → volta → troca → volta repetível.

## Troca (só com aprovação do Renato; janela sugerida: fora do horário da Joana)
1. Registrar a impressão do schema public (consulta de `D1-04.7`) e a versão do painel da função.
2. Aplicar `supabase/mcp_estudio_v3.sql` (aditivo; o código ativo ignora as colunas novas — pode ficar assim sem risco).
3. Publicar `supabase/functions/mcp-estudio` (v3) com `verify_jwt = false` (o OAuth é feito pela própria função, como hoje).
4. Fumaça: `GET …/mcp-estudio?saude=1` → `mcp-estudio v3`; sem login → 401 com `WWW-Authenticate`; a Joana chama `visao_geral` e `pts_tarefas`.
5. Conferir no `mcp_taxa` a reserva da chamada e no `mcp_log` o registro.

## Volta (rollback) — se qualquer passo da fumaça falhar
Ordem pensada para **nunca** existir um momento com o código antigo no ar e alguém restrito ainda ativo (OD 013, D5-06.4):
1. Guardar a lista de quem está restrito: `select user_id, nome, nivel, ferramentas from public.mcp_acessos where ativo and (nivel <> 'total' or ferramentas is not null);`
2. Aplicar `supabase/mcp_estudio_v3_rollback.sql`. Ele **desativa (`ativo = false`) todo acesso que estava restrito no v3** e grava a lista em `mcp_log` (ferramenta `rollback_v3`); depois remove as colunas. Entre este passo e o 3, o v3 ainda no ar não acha as colunas e **recusa todo mundo** (falha fechada, segundos).
3. Republicar `supabase/functions/mcp-estudio-ativo/index.ts` como `mcp-estudio` (`verify_jwt = false`).
4. `GET …?saude=1` → `mcp-estudio v2`.
5. Conferir a impressão da ESTRUTURA do schema public = a do passo 1 da troca (os dados de `mcp_acessos.ativo` e `mcp_log` mudam de propósito no passo 2). Religar alguém depois da volta só com decisão do Renato.

Tempo estimado da troca ou da volta: menos de 5 minutos. Nenhum dado de log ou de acesso é apagado.
