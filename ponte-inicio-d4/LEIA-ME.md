# Ponte v2 · início rápido do D1 (D4, 25/12/2026) — LABORATÓRIO, NÃO PUBLICADO

Ordem do Renato de 25/12/2026: reduzir a latência entre o D1 e a Central (itens 1 e 2 do diagnóstico), sem mexer em assinatura, cifra ou sequência das fases.
Ramo `claude/d4-ponte-inicio-rapido`, sobre o `main` `88d94fd`. Nada de banco, Edge Function, workflow, segredo ou Joana nativa.

## O que muda
| Arquivo | Mudança |
|---|---|
| `ponte/v2/inicio.mjs` (novo) | ações `iniciar` e `fases`; conferência das ordens, antes escrita dentro do `executar.mjs` |
| `ponte/v2/executar.mjs` | chama as duas ações; aceita `iniciar` sem cifra, como já aceitava `chave_pedido` |
| `ponte/v2/agente.mjs` | `ler` esconde a chave dos pedidos |
| `ponte/v2/sessao.mjs` | o agente põe a sessão real também em `iniciar` e `fases` |
| `docs/acionamento/dev1-rotina.md` | passos 2 a 4 e 6: caminho novo, com a volta ao antigo escrita |

- **`iniciar`**: devolve a chave dos pedidos e as ordens conferidas e grava `recebida` em UMA ordem: válida, do próprio agente, ainda `acionada`, com o código igual ao assinado; a de maior prioridade, e no empate a mais antiga.
- **`fases`**: grava `sessao_iniciada` e `execucao`, uma de cada vez, e para na primeira recusa. Depois devolve a tarefa. Não aceita pular, repetir ou inverter, nem `conclusao` ou `impedimento`.

**Diferença em relação ao diagnóstico:** lá eram três pedidos no mesmo commit, com ids em sequência. Assim, se um fosse recusado, a ponte ainda gravaria os seguintes. Com o pedido único `fases`, a sequência para.

## Segurança e rastreabilidade
- Continuam iguais: assinatura Ed25519, resposta cifrada, validade de 30 minutos, processamento único, conferência com `custodia/ordens-core.mjs` e registro com HMAC na Central.
- `iniciar` vai sem cifra porque o agente ainda não tem a chave. Só pode levar a sessão; qualquer outro campo é recusado.
- **Para o D3 avaliar:** o identificador da sessão passa a aparecer no pedido público. Ele já aparece hoje nos commits do ramo `ponte-agentes` (linha `Claude-Session`).
- Sem sessão real, `iniciar` e `fases` não gravam nada. O horário e a sessão de cada fase continuam gravados separadamente pela Central.
- Cada fase é gravada quando acontece: `recebida` quando a sessão viva pede; `sessao_iniciada` e `execucao` quando ela vai começar aquela ordem.

## Provas
```
node --test ponte/v2/inicio.test.mjs ponte/v2/sessao.test.mjs protocolo/maestro/teste/r01-a2.test.mjs
node ponte-inicio-d4/mutacoes.mjs
node ponte-inicio-d4/comparar.mjs
node ponte-inicio-d4/volta.mjs 88d94fd80e6bc3f77476f22abab99ce20c9978b2
```
Saídas em `evidencias/`. Os testes PP usam o `agente.mjs` e o `executar.mjs` reais, com Central de mentira em 127.0.0.1 e chaves geradas na hora.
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
2. Nada fica para trás: não há mudança de banco, chave ou formato das respostas já gravadas.
3. Sessão que já tinha lido a rotina nova: a ponte antiga recusa `iniciar` sem gravar, e a rotina manda usar `chave_pedido`, `ordens` e `fase`.

**Voltar se:** faltar fase ou sair da sequência; `recebida` em ordem errada; sessão misturada; `iniciar` recusado em ordem válida; ou mediana pior que os 3 minutos de hoje.
