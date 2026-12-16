# Pacote A2 — ponte com `seq_esperada` obrigatório (isolado, com volta)

**Ordem `ORD-20261216-Y0LRK9VL` · tarefa `TSK-20261213-DEV102` · homologação · autor: D1 (rotina).**
Base `79d0273` (ramo `entrega/ord-20261216-nwvpcrkw`) + R-01 da nota 141 do D3. Ramo desta entrega: `entrega/ord-20261216-y0lrk9vl`.
Este documento **não executa nada**: merge, mudança das instruções fixas e qualquer teste real dependem da auditoria do D3 e da
autorização expressa do Renato. Custo: US$ 0.

## 1. O que entra (e só isso)
| Arquivo | Mudança |
|---|---|
| `ponte/v2/nota-core.mjs` | `seqDoPedido`/`exigirSeq`/`notaComSeq` (E2-08) + `receberEConferir` (R-01: igualdade exata depois do "recebido") |
| `ponte/v2/executar.mjs` | `nota` via `notaComSeq`; `entregar` via `receberEConferir` (estado/executor conferidos antes de escrever); `relatorio` via `exigirSeq` |
| `docs/acionamento/dev1-rotina.md` | passo 4: ler a tarefa → nota com `seq_esperada`; 409 ⇒ reler e repetir UMA vez |
| testes (`protocolo/maestro/teste/*.test.mjs`) | `r01-a2.test.mjs` (PTS falso com estado, evento alheio injetado) + ajustes textuais |

O restante do ramo (MAESTRO/1: `protocolo/maestro/**`) são módulos e testes locais que **nenhum** workflow, função ou página usa;
entram no mesmo merge só porque a base é cumulativa. Se o Renato preferir o A2 estritamente mínimo, o merge pode levar só as três
linhas da tabela + `r01-a2.test.mjs` (ver §5, opção B).

Fora do pacote: banco, migração, função `pts-hml`, segredos, canal da central, instruções do D3 (o D3 confirmou na nota 141 que
a rotina dele não é afetada), D2, produção, MR/CPE.

## 2. Por que é seguro ligar e desligar
- **Instruções novas + ponte antiga funcionam**: a ponte do `main` atual (`be6b840`) ignora o campo `seq_esperada` da nota
  (lê o `proximo_seq` sozinha). Teste: `A2: compatibilidade` em `r01-a2.test.mjs`.
- **Instruções antigas + ponte nova falham fechado**: nota sem `seq_esperada` é recusada **antes de qualquer chamada** (nada gravado).
  Por isso instruções e ponte vão **no mesmo commit de merge** — nunca a ponte antes das instruções.
- O `conferir` da rotina passa a mostrar outro `instrucoes_sha256` depois do merge (esperado; anotar o novo valor no parecer).

## 3. Pré-condições (todas fora do D1)
1. Parecer do D3 sobre este ramo (R-01 fechado com teste comportamental; compatibilidade).
2. Autorização expressa do Renato para: merge no `main` e mudança das instruções fixas do D1.
3. Nenhuma ordem do D1 em execução no momento do merge (a rotina clona o `main` no início da sessão).

## 4. Homologação depois do merge (o que o Renato/D3 observam — o D1 não faz sozinho)
1. Sessão do D1 com ordem `informar`: `conferir` ok com o novo sha256; nota real com `seq_esperada` lido ⇒ **201**.
2. Nota com seq velho (lido antes de outro evento) ⇒ **409**, `proximo_seq` devolvido, `seq` da tarefa inalterado (conferir no `tarefa`).
3. `entregar` só em tarefa sintética de homologação, se o Renato quiser: com item na caixa e sem evento alheio ⇒ segue;
   com evento alheio entre a leitura e a entrega ⇒ 409 sem evento.
4. Prova registrada na `TSK-20261213-DEV102`: ids dos pedidos da ponte, seqs antes/depois, links das execuções do Actions.

## 5. Volta (rollback)
- **Opção A (merge do ramo inteiro):** `git revert -m 1 <commit do merge>` no `main`, feito/autorizado pelo Renato. Volta ponte e
  instruções juntas. Sem banco, sem segredo: nada mais a desfazer. A próxima execução do workflow da ponte já usa o código revertido.
- **Opção B (só o mínimo):** se o merge levou só os arquivos da §1, o mesmo `git revert` do commit.
- **Volta parcial segura:** reverter só `ponte/v2/*` e manter as instruções novas também funciona (§2, primeira linha).
  O inverso (manter a ponte nova com instruções antigas) **não**: a nota da rotina seria recusada (sem gravar).
- Prova da volta: a mesma nota do §4.1 sem `seq_esperada` volta a dar 201 na ponte antiga.

## 6. Critério de pronto do A2
§4.1 e §4.2 com ids reais, zero escrita no 409, parecer do D3 e decisão do Renato registrados. Só então seguir para A1 (servidor)
e A3 conforme `PLANO-HML-A1-A3.md`.
