# Contrato mínimo do D2 no MAESTRO/1 (proposta — D2 continua DESLIGADO)

**Etapa 2 · ordem `ORD-20261216-W21J101Q` · tarefa `TSK-20261213-DEV102` · homologação · autor: D1 (rotina).**
Este documento **não ativa** o D2. Ele fixa o mínimo que precisa valer **antes** de qualquer autorização do Renato, para que a
ativação seja uma mudança de configuração auditável e não de código.

## 1. Quem é o D2 aqui
- Agente `desenvolvedor-2`, emissor `d2-hml`, chaves públicas em `custodia/agentes/desenvolvedor-2.json`
  (privadas no cofre do `ia-propria-hml`, lidas só pela função `ia-vigia` do IAP).
- No MAESTRO/1 o D2 é **executor alternativo** (pode receber ordem `executar` em que `ordem.para = desenvolvedor-2`). Nunca revisor.

## 2. Enquanto desligado (situação atual)
| Pode | Não pode |
|---|---|
| o `ia-vigia` **ler** o registro (sinais para a Joana, `prova/fluxo.mjs › vigiar`) | emitir qualquer evento MAESTRO/1 — M7 recusa o D2 como emissor **e** como destino, mesmo com chave ativa (D3-M2) |
| nada mais | gravar na PTS, pedir fase, nota, conclusão; receber ordem; usar a ponte v2 (não há `ponte/v2/chaves/desenvolvedor-2.json`) |

Testado em `teste/etapa2.test.mjs` ("D2 (ia-vigia) não consegue emitir…", "papéis: … D2 recusado como destino").

## 3. Requisitos para ativar (todos obrigatórios, nenhum feito agora)
1. **Autorização do Renato** registrada: nota na PTS + ordem ORD/1 assinada citando a ativação. Só então
   `papeis-maestro-1.json › agentes.desenvolvedor-2` pode ter `"ativo": true` com `"autorizacao": { "por": "renato", "nota": <n>, "ordem": "ORD-…" }` —
   sem isso `carregarPapeis` **lança** (regra P3).
   **E2-06 (nota 139):** além do formato, a autorização precisa de `emitida_em`, `identidade` e `assinatura` Ed25519 do Renato sobre
   `AUTORIZA-D2/1` + `config_sha256` (configuração inteira sem a autorização); editar o arquivo depois da assinatura desliga o D2 (`papeis.mjs`).
2. **Auditoria do D3** do ramo que muda a configuração (o arquivo de papéis é código revisado, não dado de banco).
3. **Identidade de ponte própria** (`ponte/v2/chaves/<identidade>.json` com `agente: desenvolvedor-2`), publicada com `"ativa": false` e liberada só depois de (1) e (2).
4. **Mesmas regras do D1**: só no ramo `entrega/<ordem>` (M8), testes aprovados com evidência do commit (M9), P0.3 com `seq_esperada` (M12, agora respeitado pela ponte — `ponte/v2/nota-core.mjs`), teto US$ 0 (M14), idempotência por `chave_idempotencia`.
5. **Revogação pronta**: a chave do D2 pode ser revogada por `revogada_em` (M5); eventos depois do instante são recusados, o histórico fica.
6. **Sem custo novo**: o `ia-vigia` roda no plano já existente do IAP; qualquer provedor pago precisa de nova autorização.

## 4. O que o D2 recebe e devolve (quando ligado)
- **Recebe**: ordem `executar` conferida (`pode_executar = true` para `desenvolvedor-2`), e pareceres do D3 (`para = desenvolvedor-2`).
- **Devolve**: `entrega`, `correcao`, `impedimento` — exatamente os tipos e campos de `maestro-1.schema.json`; nenhum tipo novo.
- **Nunca**: parecer (R-PTS-02/09), conclusão, publicação, implantação, aprovação — continuam do D3/Renato.

## 5. Fluxo com confirmação (não contornável)
`evento → vigia (só lê) → Joana (reconfere e propõe a escrita) → plano` — o plano só fica `autorizado` com confirmação
**assinada pelo Renato** sobre o sha256 exato do plano, dentro da validade e com chave não revogada (`prova/fluxo.mjs › autorizarPlano`).
Passos reservados (fase `conclusao`, publicar, implantar…) fazem o plano inteiro ser recusado. Nada disso executa: quem executa
continua sendo a ponte v2, com pedidos assinados do próprio agente.
