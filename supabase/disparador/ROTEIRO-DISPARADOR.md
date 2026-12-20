# Disparador da Joana (`joana-disparador`) — roteiro de implantação, ensaio V-5 e reversão (D1, 20/12/2026)

Ramo `claude/d1-disparador-ensaio`, sobre `claude/d1-disparador-lab` @ `211b4ea`, que fica preservado para a auditoria.
Esta revisão acrescenta o **modo ensaio** (somente leitura) e este roteiro.
**Nada foi implantado, agendado ou ativado.** Cada passo marcado com ★ depende do Renato (credencial, passkey, implantação ou ativação).

## 0. Pré-requisitos (conferir antes; nada aqui muda o HML)
| # | O quê | Como conferir |
|---|---|---|
| 0.1 | v16 implantada (`mcp-estudio` → `5e13325`), SQL v16 + D4 aplicados | RA-14 (`conferir-v16.sh`) 22/22; `md5(pg_get_functiondef)` das 7 funções (relatório de autonomia §1) |
| 0.2 | ciclos `pg_cron` da Central ativos | `cron.job`: `pts-hml-central`, `pts-hml-central-funcao`, `pts-hml-janela` ativos, sem falha na última hora |
| 0.3 | canal direto do D3 instalado | `to_regclass('pts_hml.d3_registros')` não nulo; `config.d3_direto` (hoje `so_ed25519=false`) |
| 0.4 | conector da Joana com a lista da v16 | `tools/list` mostra `central_janela`, `central_fila`, `central_retomaveis`, `ordem_retomar_pendente` |
| 0.5 | auditoria D3 do `211b4ea` + desta revisão | parecer D3 |

## 1. Implantação com o INTERRUPTOR DESLIGADO (sem efeito nenhum)
1. ★ **Chave própria do disparador:**
   - gerar um par Ed25519 fora do repositório;
   - incluir a pública como `emissor: "joana"`, `chave_id: "jdisp1"` no `custodia/chaves-ordens.json`;
   - nova `autorizacao` pela passkey do Renato (PTS-DELEG/1).
   - Conferir com `ordens-core.conferirArquivoChaves` (o L-4 do laboratório mostra a recusa de chave intrusa e de `chave_id` trocado).
2. ★ **Segredos da Edge** (nunca no banco, log ou repositório):
   - `DISPARADOR_CHAMADA`, com 32 caracteres ou mais;
   - `DISPARADOR_ORD_CHAVE` (pkcs8) e `DISPARADOR_ORD_CHAVE_ID=jdisp1`;
   - os mesmos `CENTRAL_FIRE_URL_DEV1_CLAUDE` e `CENTRAL_FIRE_TOKEN_DEV1_CLAUDE` da `pts-hml`;
   - opcionais: `D4_AUTORIA_GITHUB_LEITURA` e `D4_AUTORIA_IDENTIDADES_D3` (V-6); `DISPARADOR_ESTRITO_ED25519` (só `nao` na transição).
   - No Vault: `disparador_chamada`, com o mesmo valor de `DISPARADOR_CHAMADA`.
3. ★ **Banco:** aplicar `supabase/disparador/d1_disparador.sql` numa transação. Depois conferir:
   - `select public.pts_disparador('interruptor','{}')` → `{"ligado": false}`;
   - `anon` e `authenticated` sem execução na função.
4. ★ **Edge:** implantar `joana-disparador` (este ramo) **sem** `verify_jwt` (a porta é o segredo `x-disparador`). Fumaça:
   - sem cabeçalho → 401; `GET` com cabeçalho → 405;
   - `POST` com cabeçalho e o interruptor desligado → 200 `executou:false`, com uma única leitura no banco (laboratório E-1..E-5).
5. **Não** aplicar ainda `d1_disparador_agenda.sql`.

## 2. ENSAIO V-5 com o interruptor DESLIGADO (somente leitura, sem janela, sem /fire)
O pedido é `POST /functions/v1/joana-disparador`, cabeçalho `x-disparador`, corpo `{"ensaio": true, "tarefas": ["TSK-…"], "estrito": true}`.
A resposta traz `escreveu:false`, o interruptor, as intenções (emitir/retomar), o V-5 por ordem e o que iria ao humano. **Nada é gravado.**

| Passo | Tarefa | Esperado |
|---|---|---|
| V5-1 | a tarefa da ordem do D3 `ORD-20261220-Y2YZ1Q3U`, cuja conclusão veio pelo canal direto. Leitura de 20/12: `parecer_autenticado` → `autenticado:true`, `so_ed25519:false` | `v5[].autenticado = true` para essa ordem; o passo seguinte do D4 aparece como intenção ou espera, sem `pedir_decisao` por V-5 |
| V5-2 | uma tarefa com parecer do D3 **sem** canal direto | estrito: `v5[].autenticado = false` e `para_humano` com `pedir_decisao`; com `"estrito": false`, a intenção de correção (transição) |
| V5-3 | repetir V5-1 e V5-2 três vezes | o mesmo resultado; `md5` de ordens, fases, eventos, alertas e acionamentos igual antes e depois (o laboratório EN-1 prova `escreveu:false`) |
| V5-4 | escolher o modo | com V5-1 e V5-2 conferidos, o Renato escolhe estrito (recomendado) ou transição para o passo 3 |

## 3. Primeira operação controlada (interruptor LIGADO, janela curta)
1. ★ Abrir a JANELA/2: só `dev1-claude` (≈ 4), escopo = **1 tarefa sintética**, 2 a 4 h.
2. Ensaio (passo 2) na tarefa sintética: deve aparecer a intenção `emitir` para `dev1-claude`, `executar`, `finalidade execucao`.
3. ★ Aplicar `d1_disparador_agenda.sql` e ligar: `update pts_hml.config set valor='{"ligado": true}' where chave='d4_disparador'`.
4. Observar a cada 5 min:
   - `central_atividade` mostra a sequência do L-1;
   - `pts_hml.alertas` (tipo `disparador`) traz cada aviso uma vez;
   - em `acionamentos_central`, nenhum do D3;
   - nenhuma ordem duplicada.
5. Fim: desligar (`ligado:false`) e encerrar a janela. Conferir que a próxima rodada responde `executou:false`.

## 4. Reversão (em qualquer ponto; cada passo é independente)
| Situação | Volta |
|---|---|
| comportamento inesperado com o interruptor ligado | `update pts_hml.config set valor='{"ligado": false}' where chave='d4_disparador'`: a próxima rodada não faz nada (G-2); a ordem em curso segue pela Central |
| parar o agendamento | `select cron.unschedule(jobid) from cron.job where jobname = 'joana-disparador'` |
| tirar a Edge | despublicar `joana-disparador` (ou remover o segredo `DISPARADOR_CHAMADA`: toda chamada vira 401) |
| tirar o banco | `supabase/disparador/d1_disparador_volta.sql`: remove a função, a tabela da vez e o interruptor. É repetível; as demais funções ficam idênticas (L-14). Os alertas gravados ficam (histórico imutável) |
| revogar a chave própria | ★ tirar `jdisp1` da delegação (nova autorização pela passkey): ordem assinada com ela deixa de conferir (L-4) |
| ordem já emitida pelo disparador | é ordem comum da Joana: `ordem_cancelar` ou `reabrir` assinados, como qualquer outra |
Ordem recomendada da volta completa: interruptor → agenda → Edge → banco → chave.

## 5. Limites conhecidos (não são defeitos)
- A delegação é por emissor: a `jdisp1` herda a delegação da `joana`. A restrição (só `hml_baixo_risco`, só D1/D3, só o escopo) está na porta e na marca de rotina do banco.
- Agente fora: a Central reaciona 1× após 20 min sem sessão; depois, impedimento e decisão `agente_parado`. Agente silencioso: decisão em 2 h.
- D3 bloqueado: a ordem `auditar` fica pendente para a rotina externa do D3. O disparador não aciona o D3.
