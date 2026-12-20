# Disparador da Joana (`joana-disparador`) 0.3.2 — roteiro de implantação, ensaio V-5 e reversão (D1, 20/12/2026)

Ramo `claude/d1-disparador-emissor`, sobre `9dcfb66`, que fica preservado; o `9dcfb66` está sobre o `211b4ea`, também preservado.
**Esta versão substitui o roteiro do `9dcfb66`**, que usava o emissor `joana` (C-1 do D5 `01f9383`; nota 404: não usar aquele para assinar ou implantar).
Código da função: commit `bf0535b8a311ae4eebbc333f82341d1631c94394`, carregado pelo wrapper com SHA fixo.
**Nada foi implantado, agendado, assinado ou ativado.** ★ = passo do Renato (credencial, passkey, implantação ou ativação).

## O que mudou da 0.2 para a 0.3 (D5 `01f9383` C-1..C-6, O-1; D3 `a9ce45f` §8 K-1..K-6)
| Achado | Como ficou |
|---|---|
| C-1 / K-1, K-2 | Emissor **próprio** `joana-disparador` (`chave_id` `jdisp1`), com delegação **restrita** e assinada: `classes [hml_baixo_risco]`, `para [dev1-claude, desenvolvedor-3]`, `tipos_por_agente {dev1-claude: [executar], desenvolvedor-3: [auditar]}`, `validade_max_horas 24`. Proposta em `supabase/disparador/delegacao-joana-disparador.json`. A delegação da Joana humana não muda. Na assinatura, sem a porta, os 6 casos da sonda KD do D5 + `informar` + `executar` ao D3 + `janela` são recusados (lab C-1) |
| C-2 / K-3 | **No banco:** `pts_disparador('emitir')` confere a janela aberta, a tarefa no escopo, a validade até o fim da janela, a classe, o destino e o tipo. O gatilho `d1_disparador_guarda` recusa ordem desse emissor por qualquer outra via (MCP, painel, `emitir_unico` ou `pts_central` direto), como controle ou fora da janela (lab C-2) |
| C-3 / K-4 | A marca de rotina, o `humano = joana-disparador` e a origem vêm do **emissor assinado**, no banco; `rotina`, `humano`, `origem` e `conhecidas` do corpo são ignorados. Na trilha, o disparador se distingue da Joana pelo emissor e pelo humano (lab C-3, L-1) |
| C-4 | Tipos = K-2 na porta, na delegação e no banco (lab C-4) |
| C-5 / K-5 | Revogação testada: tirar a chave do arquivo ou vencer `valida_ate` → emissão recusada em **até 2 min**. Dentro dos 120 s do cache da Central a chave antiga ainda vale; está registrado. O disparador também para (lab C-5) |
| C-6 | Implantação por **wrapper com SHA fixo** (`implantacao/joana-disparador-wrapper.ts`), com manifesto de 12 módulos (`implantacao/SHA256SUMS-DISPARADOR`) e conferência pós-implantação (`implantacao/conferir-disparador.sh`, 12/12) |
| EN-a (nota 410) | 0.3.1: o pedido é validado **antes** de qualquer leitura, escrita ou /fire (`pedido.mjs`). JSON quebrado, mais de 2000 bytes, não objeto, campo desconhecido, ensaio ≠ true, tarefas ou estrito fora do formato = **400** sem chamada de rede. Corpo `{}` ou vazio = rodada (contrato do agendador, `body '{}'`) |
| R-1 (D3 `98ab274`, Q5) | 0.3.2: antes de **retomar**, a Edge lê a ORD gravada (`pts_disparador('para_retomar')`) e a confere pela **delegação vigente**. Chave revogada ou vencida = **não retoma, não aciona** e grava aviso `levar_ao_renato` / etapa `revogacao` com o código da ordem (lab R1 4/4; sondas do D3 Q5 invertida) |
| Q4 (D3 `98ab274`) | 0.3.2: `d1_disparador_volta.sql` também tira a agenda `joana-disparador`, se existir (repetível; sem pg_cron não faz nada) |
| R-2 (D3, BAIXO) | **Aceito como modelo:** o banco confia em quem tem `service_role` (como toda a Central). A fronteira é o `service_role`, que só as Edge Functions têm |
| O-1 | `implantacao/mcp-estudio-wrapper-v16.ts`: o mesmo import que está no ar, com o comentário de volta correto (v14 `a06ec39`). Usar na próxima vez que a `mcp-estudio` for implantada |
| retomada | Só das ordens **próprias** (`pts_disparador('retomaveis')`): o disparador nunca retoma ordem da Joana humana (lab RETOMADA) |

## 0. Pré-requisitos (conferir; nada aqui muda o HML)
| # | O quê | Como conferir |
|---|---|---|
| 0.1 | v16 implantada, SQL v16 + D4 aplicados | RA-14 22/22; `md5(pg_get_functiondef)` das 7 funções |
| 0.2 | ciclos `pg_cron` da Central ativos | `cron.job`: `pts-hml-central`, `-central-funcao`, `-janela` ativos, sem falha |
| 0.3 | canal direto do D3 instalado | `to_regclass('pts_hml.d3_registros')`; `config.d3_direto` |
| 0.4 | conector da Joana com a lista da v16 (B1) | reconectar (D5 `01f9383` §2); uma chamada a `central_janela` aparece no `mcp_log` |
| 0.5 | auditoria D3 do delta 0.3 → 0.3.2 (código `bf0535b`: EN-a `e106cdd` + R-1/Q4); revalidação D5 do delta | pareceres |

## 1. Implantação com o INTERRUPTOR DESLIGADO (sem efeito nenhum)
1. ★ **Par Ed25519 do disparador**, gerado fora do repositório. Preencher `publica_b64url`, `impressao` e `valida_ate` na entrada de `delegacao-joana-disparador.json`.
   - Mesclar `chave` em `chaves[]` e `delegacao` em `delegacoes{}` do `custodia/chaves-ordens.json`.
   - Assinar o arquivo inteiro com a passkey (PTS-DELEG/1).
   - **Não** acrescentar `jdisp1` ao emissor `joana`.
2. ★ **Segredos da Edge** (nunca no banco, log ou repositório):
   - `DISPARADOR_CHAMADA` (≥ 32 caracteres; também no Vault como `disparador_chamada`);
   - `DISPARADOR_ORD_CHAVE` (pkcs8 da privada) e `DISPARADOR_ORD_CHAVE_ID=jdisp1`;
   - `CENTRAL_FIRE_URL_DEV1_CLAUDE` e `CENTRAL_FIRE_TOKEN_DEV1_CLAUDE`, os mesmos da `pts-hml`;
   - opcionais: `D4_AUTORIA_GITHUB_LEITURA` e `D4_AUTORIA_IDENTIDADES_D3` (V-6); `DISPARADOR_ESTRITO_ED25519=nao` só se o modo de transição for escolhido.
   - Registro K-6: a privada fica nos segredos do mesmo projeto. Quem administra os segredos consegue assinar, então a independência vale só dentro do HML.
3. ★ **Banco:** aplicar `supabase/disparador/d1_disparador.sql` numa transação. Depois conferir:
   - `pts_disparador('interruptor')` → `{"ligado": false}`;
   - o gatilho `d1_disparador_guarda` existe;
   - `anon` e `authenticated` sem execução nas 3 funções novas.
4. ★ **Edge:** publicar `joana-disparador` com o conteúdo de `implantacao/joana-disparador-wrapper.ts` (import no SHA fixo), **sem** `verify_jwt`. Depois:
   - `bash implantacao/conferir-disparador.sh implantacao/SHA256SUMS-DISPARADOR bf0535b8a311ae4eebbc333f82341d1631c94394` → **12/12**;
   - fumaça: sem cabeçalho → 401; GET → 405; POST com o interruptor desligado → 200 `executou:false` (uma leitura no banco).
5. **Não** aplicar ainda `d1_disparador_agenda.sql`.

## 2. ENSAIO V-5 com o interruptor DESLIGADO (somente leitura)
O pedido é `POST /functions/v1/joana-disparador`, cabeçalho `x-disparador`, corpo `{"ensaio": true, "tarefas": ["TSK-…"], "estrito": true}`.
A resposta traz `escreveu:false`, o interruptor, as intenções, o V-5 por ordem e o que iria ao humano. Nada é assinado ou gravado: o ensaio não recebe chave nenhuma (lab EN-1/EN-1b).

| Passo | Esperado |
|---|---|
| V5-1 | Tarefa da ordem do D3 `ORD-20261220-Y2YZ1Q3U` (leitura de 20/12: `autenticado:true`): `v5[].autenticado = true`. **Limite (nota 404):** isso prova a leitura V-5 de um parecer anterior, não um ciclo periódico |
| V5-2 | Tarefa com parecer do D3 sem canal direto: estrito → `autenticado:false` + `pedir_decisao`; `"estrito": false` → intenção de correção |
| V5-3 | Repetir 3× com o mesmo resultado; `md5` de ordens, fases, eventos, alertas e acionamentos igual antes e depois |
| V5-4 | ★ Renato escolhe o modo (estrito recomendado) |

## 3. Primeira operação controlada (interruptor LIGADO, janela curta)
1. ★ JANELA/2: só `dev1-claude` (≈ 4), escopo = **1 tarefa sintética**, 2 a 4 h.
2. Ensaio na tarefa sintética: intenção `emitir` → `dev1-claude`, `executar`, `execucao`.
3. ★ Aplicar `d1_disparador_agenda.sql`; ligar `config.d4_disparador = {"ligado": true}`.
4. Observar a cada 5 min:
   - a sequência do L-1 em `central_atividade`;
   - nas ordens novas, `emissor_ord = joana-disparador` e `humano = joana-disparador`;
   - `alertas` (tipo `disparador`), cada aviso uma vez;
   - nenhum acionamento do D3; nenhuma duplicata.
5. Fim: desligar; encerrar a janela; conferir `executou:false`.
6. **Prova da revogação (K-5), opcional no fim:** vencer `valida_ate` numa nova delegação assinada → em até 2 min, a rodada recusa por "chave vencida".

## 4. Reversão (cada passo é independente)
| Situação | Volta |
|---|---|
| comportamento inesperado | `config.d4_disparador = {"ligado": false}`: a rodada seguinte não faz nada |
| parar a agenda | `select cron.unschedule(jobid) from cron.job where jobname = 'joana-disparador'` |
| tirar a Edge | despublicar `joana-disparador`, ou remover `DISPARADOR_CHAMADA` (toda chamada vira 401) |
| **revogar o emissor** | ★ tirar `jdisp1` da delegação (nova autorização pela passkey) ou vencer `valida_ate`: em até 2 min nenhuma ordem nova do `joana-disparador` confere **e nenhuma pendente é retomada** (0.3.2, R-1); cada pendente vira aviso `levar_ao_renato`. ★ O Renato cancela essas pendentes (só ele controla ordem do disparador). Para parar **na hora**, desligar o interruptor antes (sem esperar os 120 s do cache) |
| tirar o banco | `d1_disparador_volta.sql`: remove a agenda (se houver), o gatilho, as 3 funções, a tabela da vez e o interruptor. É repetível; as demais funções ficam idênticas (L-14). Alertas e ordens já gravados ficam (histórico). Fazer **junto** com a revogação |
| ordem já emitida pelo disparador | só o **Renato** reabre ou cancela (classe assinada): a Joana humana não mexe em ordem de outro emissor (limite abaixo) |
Ordem da volta completa: interruptor → agenda → revogação → Edge → banco.

## 5. Limites conhecidos
- **Controle das ordens do disparador:** a Central só deixa o próprio emissor ou o Renato reabrir ou cancelar uma ordem. O disparador não tem `reabrir`/`cancelar` (K-2), então hoje **só o Renato** controla essas ordens (lab LIMITE). Se a Joana precisar fazer isso, é mudança na regra de controle da Central (decisão do Renato + D3).
- **K-5:** até 120 s de cache da delegação na Central depois da revogação (emissão e retomada). O interruptor desligado para tudo na hora.
- **R-2:** o banco não confere a assinatura Ed25519 da ORD do disparador; confia no `service_role` (mesmo modelo da Central). A conferência é na Edge, na emissão e na retomada.
- **K-6:** chave privada nos segredos do mesmo projeto.
- Agente fora: a Central reaciona 1× após 20 min; depois, impedimento + `agente_parado`. Agente silencioso: decisão em 2 h.
- D3 bloqueado: a ordem `auditar` fica pendente para a rotina externa do D3.
