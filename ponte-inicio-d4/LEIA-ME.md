# Ponte v2 · início rápido do D1 (D4, 25/12/2026) — LABORATÓRIO, NÃO PUBLICADO

Ordem do Renato de 25/12/2026: reduzir a latência entre o D1 e a Central (itens 1 e 2 do diagnóstico), sem mexer em assinatura, cifra ou sequência das fases.
Ramo `claude/d4-ponte-inicio-rapido`, sobre o `main` `88d94fd`. Nada de banco, Edge Function, workflow, segredo ou Joana nativa.

## O que muda
| Arquivo | Mudança |
|---|---|
| `ponte/v2/inicio.mjs` (novo) | ações `iniciar` e `fases`; dona de cada ordem; conferência das ordens, antes escrita dentro do `executar.mjs` |
| `ponte/v2/executar.mjs` | chama as duas ações; anota no livro a dona da ordem; aceita `iniciar` sem cifra, como já aceitava `chave_pedido` |
| `ponte/v2/agente.mjs` | `ler` esconde a chave dos pedidos |
| `ponte/v2/sessao.mjs` | o agente põe a sessão real também em `iniciar` e `fases` |
| `docs/acionamento/dev1-rotina.md` | passos 2 a 4 e 6: caminho novo, com a volta ao antigo escrita |

- **`iniciar`**: devolve a chave dos pedidos e as ordens conferidas e grava `recebida` em UMA ordem: válida, do próprio agente, ainda `acionada`, com o código igual ao assinado; a de maior prioridade, e no empate a mais antiga. Se já houver ordem do agente recebida ou em execução, não grava nada. Cada ordem volta com `proximas`: o que esta sessão ainda pode gravar nela.
- **`fases`**: relê a ordem na Central, grava só as fases que faltam, uma de cada vez, e para na primeira recusa. Depois devolve a tarefa. Não aceita `conclusao` nem `impedimento`.

## Correções do parecer do D3 (`solutions-tests` `1cd571a`)
Delta de E-1 a E-3: `3e09ac3..278e121`. Delta do N-1: `git diff 278e1215d1f466f50b4eccd79afe67b29f9f621b..HEAD`.

| Achado | Correção | Prova |
|---|---|---|
| E-1 / P-1: push perdido, segunda ordem marcada | `iniciar` não marca outra ordem se já houver uma em curso | PP-04, PP-10 |
| E-1 / P-2: salto de fase | `fases` confere a ordem e o estado dela antes de gravar; fora da sequência dá 409. Vale para a ordem, não só para a lista do pedido | PP-11 |
| E-1 / P-3: outra sessão reabre a ordem | só a sessão dona continua; a outra recebe 409 e `proximas: null` | PP-12, IN-07 |
| E-1 / P-4: fases repetidas | o que está confirmado desta sessão não se repete: volta 200 | PP-13 |
| E-2: abandono em resposta incerta | `incerto: true`; a rotina manda o mesmo pedido mais uma vez, e a ponte continua do ponto real | PP-14, IN-10 |
| N-1 (parecer final, `f2cebb5`): `execucao` sem `sessao_iniciada` confirmada | fase incerta não é anotada como gravada; a sessão continua dona, e o reenvio manda essa fase antes de `execucao` | IN-09, PP-14, PP-16 |
| E-3: textos | sessão pública e "não aceita pular", corrigidos neste arquivo | — |

**Reaproveitado do D3:** a leitura das ordens dentro da mesma execução e a trava do `iniciar`. O fluxo normal continua com 2 idas à ponte.

**Acrescentado à sugestão dele:** a identidade da sessão. A sugestão conferia só o estado, então outra sessão ainda poderia continuar uma ordem `recebida`. A Central não informa a dona ao agente; por isso a ponte a anota em `ponte/processados.txt`, no fim da linha do pedido (`dona=…`). São só HMACs com o segredo que a ponte já tem: não mostram ordem, sessão nem fase. O workflow não muda, e a ponte antiga lê o mesmo livro sem problema.

**Limites:**
- Se a Central gravar `sessao_iniciada` e só a resposta se perder, o reenvio a grava de novo: ela aparece duas vezes na mesma ordem, da mesma sessão. Nunca falta. `recebida` e `execucao` não se repetem, porque o estado da ordem mostra se entraram.
- Ordem `recebida` sem dona anotada (push do `iniciar` perdido): a primeira sessão que continuar vira a dona.
- Ordem reaberta que também perca o push do novo `iniciar`: a dona anotada ainda é a da rodada anterior, e a sessão nova é recusada. A ordem precisa ser reaberta ou reemitida.
- A ação antiga `fase` não mudou: continua usada para `conclusao` e `impedimento` e não tem estas travas.
- Duas execuções da ponte ao mesmo tempo ainda gravariam em dobro. Quem impede é o grupo `ponte-agentes` do workflow, que não pode ser retirado (S-09 do D3).

**Diferença em relação ao diagnóstico:** lá eram três pedidos no mesmo commit, com ids em sequência. Assim, se um fosse recusado, a ponte ainda gravaria os seguintes. Com o pedido único `fases`, a sequência para.

## Segurança e rastreabilidade
- Continuam iguais: assinatura Ed25519, resposta cifrada, validade de 30 minutos, processamento único, conferência com `custodia/ordens-core.mjs` e registro com HMAC na Central.
- `iniciar` vai sem cifra porque o agente ainda não tem a chave. Só pode levar a sessão; qualquer outro campo é recusado.
- O identificador da sessão no pedido `iniciar` passa a ser público. **Não** é o mesmo que já aparece nos commits: lá está `session_…`; aqui vai o uuid de `CLAUDE_CODE_SESSION_ID`, que hoje não aparece no ramo. Não é credencial: sem a chave de assinatura não serve para nada (aceito pelo D3).
- Sem sessão real, `iniciar` e `fases` não gravam nada. O horário e a sessão de cada fase continuam gravados separadamente pela Central.
- Cada fase é gravada quando acontece: `recebida` quando a sessão viva pede; `sessao_iniciada` e `execucao` quando ela vai começar aquela ordem.

## Provas
```
node --test ponte/v2/inicio.test.mjs ponte/v2/sessao.test.mjs protocolo/maestro/teste/r01-a2.test.mjs
node ponte-inicio-d4/mutacoes.mjs
node ponte-inicio-d4/comparar.mjs
TESTS=<clone solutions-tests> DENO=<deno 2.9.10> bash ponte-inicio-d4/sondas-d3.sh
node ponte-inicio-d4/volta.mjs 88d94fd80e6bc3f77476f22abab99ce20c9978b2
```
Saídas em `evidencias/`. Os testes PP usam o `agente.mjs` e o `executar.mjs` reais, com Central de mentira em 127.0.0.1 e chaves geradas na hora. As sondas do D3 rodam sem alteração sobre o SQL real da Central, em PostgreSQL descartável.
O **antes** foi medido no HML; o **depois** é projeção com os tempos reais de cada ordem. O ganho real só se confirma depois da publicação.

## Fora do alcance
- Atraso da nuvem para abrir a sessão (caso `ORD-20261225-G1LBNYQK`) continua.
- Espera do GitHub Actions por ida e volta (mediana de 38 s) continua; o que cai é a quantidade de idas.

## Publicação (só com autorização do Renato, depois do D3)
1. Conferir que não há ordem do D1 em `acionada`, `recebida` ou `em_execucao`.
2. Merge no `main` num único merge: rotina e ponte entram juntas. Não há migração nem implantação.
3. Medir as 5 ordens seguintes do D1: `recebida`, `sessao_iniciada` e `execucao` presentes, nessa sequência, com a mesma sessão; mediana até `recebida` perto de 1 minuto.

## Volta
1. Sem ordem do D1 em curso, `git revert -m 1 <commit do merge>` no `main`. A próxima execução da ponte já usa o código antigo.
2. Nada a desfazer: não há mudança de banco ou chave. As marcas `dona=…` já escritas no livro são ignoradas pela ponte antiga.
3. Sessão que já tinha lido a rotina nova: a ponte antiga recusa `iniciar` sem gravar, e a rotina manda usar `chave_pedido`, `ordens` e `fase`.

**Voltar se:** faltar fase ou sair da sequência; `recebida` em ordem errada; sessão misturada; `iniciar` recusado em ordem válida; ou mediana pior que os 3 minutos de hoje.
