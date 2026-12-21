# 1º piloto do Maestro com uma demanda real — caminho mínimo (D1, 21/12/2026)

Base: condições do §6 do parecer do D3 sobre `63a50e3` (solutions-tests `4dc818d`). Nada aqui foi implantado, ativado ou mesclado.

## Estado de cada condição do D3

| # | Condição do D3 | Estado | Quem fecha |
|---|---|---|---|
| 1 | 1 tarefa **nova**, 1 demanda, executor D1, repositório solutions-estudio, ramo `entrega/<código da ordem>` | pronto: o padrão ENTREGA exige exatamente isso (E-4, E-6, E-7) | Joana cria a tarefa e a demanda |
| 2 | Autoridade do ciclo = passo do D4 + `ciclo.encerrar` | **feito**: `proximoPassoConferido` (passo do D4 + E-1..E-7) e `encerrar` com prova (FS-9) | — |
| 3 | FS-6 fechado antes | **feito no Maestro** (`proximoPassoConferido` segura e leva à Joana). Na origem há dois caminhos: (a) o D4 aplica `PROPOSTA-D4-V1b.diff` (aplica limpo, CT-12, testes do D4 15/15 sem mudança); (b) trava SQL + `registro_escopo` | (a) **D4**, recomendado; ou (b) **Renato** autoriza no HML |
| 4 | Regra ENTREGA no `main` da rotina do D1 | **PR #16 aberto** (só a linha da regra; sem código) | **Renato**: merge |
| 5 | Auditor real acionável: canal do D3, janela assinada com D1 e D3, canal ativo, leitura ≤ 10 min | hoje: D1 e D3 com canal desligado e sem janela; D3 bloqueado na política ("só pelo canal segregado, depois da autorização") | **Renato**: liga os canais, decide o bloqueio do D3 e assina a janela; o D7 atualiza o Registro do D3 depois da decisão |
| 6 | V-5: parecer do D3 pelo canal direto Ed25519 ou `aceitarSemEd25519` por escrito | canal direto do D3 preparado (pacote T0), não ativado | **Renato**: ativa o canal direto **ou** registra por escrito o `aceitarSemEd25519` para este piloto |
| 7 | Encerramento só com decisão do Renato provada, sobre a mesma ordem auditar e o mesmo commit | **feito**: `verificarDecisaoPTS` aceita só a linha da PTS (`pts_hml.decisoes`) da mesma tarefa, motivo `aprovacao`, por `renato.couto`, decidida depois do APROVADO do D3 | **Renato**: aprova a tarefa na Central/PTS no fim |
| 8 | Aceite das 14 conciliações fora do piloto | respeitado. Quando houver: VJFB9R só com o parecer D3 existente (b033194); MRRZGC fica recusada até informarem o parecer (`auditadas-fora.json`); todo aceite exige prova (FS-9) | Joana/Renato, depois |
| 9 | Critério de sucesso: a trilha completa sem ordem duplicada; nenhuma ENTREGA fora do padrão avança; reauditoria do D3 | demonstrado no `CICLO-DEMO.md` (simulado) | D3 reaudita o resultado real |

## Passo a passo do piloto (depois das decisões acima)

1. **Joana:** cria a tarefa nova (projeto `teste` ou `sol`) e emite a ordem `executar` ao D1 com `[finalidade: execucao]`.
2. **Renato:** assina a janela (D1 e D3, 2 h, escopo = a tarefa).
3. **Central:** aciona o D1. O D1 entrega no ramo `entrega/<código>` e conclui com a linha ENTREGA.
4. **Joana acompanha:** com `maestro_sugestoes {tarefa}`, que mostra passo do D4, conferência da ENTREGA e situação. Isso exige a implantação da versão seguinte à v18 (decisão do Renato). Sem ela, o D1 roda `cicloDaTarefa` só com leitura e manda o resultado à Joana.
5. **Porta de autoria (V-6):** o D4 confere. Se estiver tudo certo, a Joana emite a ordem `auditar` ao D3 com o texto que o D4 calcula (`AUDITAR ENTREGA … execucao=<ordem>`).
6. **D3:** conclui com `PARECER: APROVADO|CORRIGIR ordem= commit= parecer= sha256=` pelo canal escolhido no item 6.
7. **Se CORRIGIR:** volta ao passo 3 com `[finalidade: correcao-1]`, numa nova auditoria (`auditoria-2`).
8. **Se APROVADO:** o Renato aprova na PTS. A demanda fica `encerrada` (F-1..F-3 e prova).
9. **D3:** reaudita a trilha.

## Depende do Renato (lista fechada)

| # | Decisão do Renato | Obrigatória? |
|---|---|---|
| R1 | Merge do PR #16 (regra ENTREGA na rotina do D1) | sim |
| R2 | Ligar os canais D1 e D3 na Central e decidir o bloqueio do D3 | sim |
| R3 | Assinar a janela do piloto (D1 e D3, escopo = a tarefa) | sim |
| R4 | V-5: ativar o canal direto Ed25519 do D3 **ou** autorizar por escrito `aceitarSemEd25519` só para este piloto | sim, uma das duas |
| R5 | Aprovar a tarefa na Central/PTS no fim (é a prova do encerramento) | sim, no fim |
| R6 | Trava SQL da ENTREGA + `registro_escopo` no HML | só se o D4 não aplicar a V-1b |
| R7 | Implantação da v18 e depois da versão com `maestro_sugestoes {tarefa}` | não: melhora o acompanhamento da Joana; sem ela o D1 reporta |

**Não dependem do Renato:**
- D4: aplicar a V-1b (decisão dele);
- D7: atualizar o Registro do D3 depois do R2;
- Joana: criar a tarefa e emitir as ordens;
- D3: reauditoria.
