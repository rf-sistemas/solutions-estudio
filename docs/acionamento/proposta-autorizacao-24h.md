# Proposta · autorização de 24 h revogável para a central (ORD-20261214-SEW4K2EM)

**Situação: PROPOSTA. Não ativada.** Ativar é decisão do Renato, depois da auditoria do D3. Nada neste arquivo liga canal, muda permissão ou cria segredo.

## Por que
Hoje cada janela é assinada pelo Renato com a passkey e dura no máximo 12 h (v5.8). Para a operação noturna contínua, a proposta é uma
**autorização de até 24 h**, com os mesmos limites, que pode ser revogada a qualquer momento e que se desliga sozinha.

## Como seria
1. **Documento assinado** (classe nova `autorizacao_24h` no `custodia/ordens-core.mjs`, assinatura só da passkey do Renato — a Joana não emite):
   `{ versao, ordem_id, classe: "autorizacao_24h", inicio, fim (≤ inicio + 24 h), agentes: { "dev1-claude": { teto, intervaloMin } , … }, teto_usd: 0, tipos: ["informar","executar","revisar","auditar","parar"], revogacao: "painel|ordem" }`.
2. **Na central**: vira uma sequência de janelas de no máximo 12 h (a regra de 12 h da v5.8 continua valendo); a segunda janela só abre se a primeira fechou sem `limite_custo`, sem impedimento por falha de canal repetida e sem alerta aberto.
3. **Limites preservados**: teto por agente por janela, intervalo mínimo, validade ≥ 25 min, retomada 1x, teto financeiro US$ 0, fila com exclusão mútua (`central/fila-core.mjs`).
4. **Revogação** (qualquer um basta, efeito imediato):
   - botão "Revogar" no painel (passkey do Renato) → `janela_fechar` + marca a autorização como revogada;
   - ordem `parar` assinada pelo Renato ou pela Joana;
   - automática: `limite_custo`, 3 impedimentos seguidos do mesmo agente, ou alerta de identidade (chave publicada ≠ chave da sessão).
   Revogada, a autorização não reabre: precisa de documento novo.
5. **Registro**: abertura, cada janela, cada revogação e o motivo ficam na cadeia de hash da central e numa nota na tarefa da ordem.

## O que NÃO entra
Produção, sistema de cliente (MR/CPE, NAFS, RF), provedor pago, credencial, troca de chave, publicação de página ou função. Esses continuam só do Renato, caso a caso.

## Para ativar (se aprovado)
D3 audita → Renato aprova → D1 implementa em ramo próprio (classe no núcleo + função SQL + botão) → D3 audita de novo → Renato publica.
