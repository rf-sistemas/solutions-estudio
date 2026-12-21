# Integração ponta a ponta · v2: só as diferenças (D8, 21/12/2026)

A base é a ponte `77a13ec` (v1, preservada). O que mudou:

| Componente | Antes | Agora |
|---|---|---|
| Maestro (D1) | `82592d5` | `040253f`, ramo `claude/d1-maestro-piloto` |
| SOL v17 (D7) | `5e12400` | `bbe6bb0` |
| main | — | já tem os PR #14 (SOL v16) e #16 (regra ENTREGA) |

O canal do D4 continua na v4 `9835cf8`. Nada foi implantado ou acionado, e não houve despesa.

## 1. O que mudou nas versões e o efeito na ponte

| Mudança de origem | Efeito na ponte | Ajuste do D8 |
|---|---|---|
| **FS-5** (D1, `entrega.mjs`): ENTREGA só em repositório de classe execução (E-4), no ramo da **própria ordem** `entrega/<código>` (E-6) e na **ponta** do ramo quando há evidência do git (E-7) | Com o ramo antigo (`claude/…`), a entrega do laboratório ficaria em decisão | Agente simulado entrega em `entrega/<código>`. A ponte passa `pontas` (evidência do git) ao `distribuir`. No laboratório é um "git remoto" fictício. Sem essa leitura, o E-7 fica com a V-6 do D4 |
| **FS-6** (D1, `proximoPassoConferido`) | O passo do D4 pode andar com entrega fora do padrão | A ponte calcula o passo **conferido** de cada tarefa do Estúdio, pela leitura do histórico da tarefa (`ler.historico`). Fora do padrão, segura e mostra os dois passos (P-11) |
| **FS-9** (D1, `distribuir` + `verificarDecisaoPTS`): decisão do Renato só com **prova** = linha de `pts_hml.decisoes` da mesma tarefa, motivo `aprovacao`, por `renato.couto`, decidida **depois** da aprovação independente | O `APROVO <versão>` da v1 não encerra mais nada. Pelo próprio D1, ele ficaria "sem prova" | **Removido** o caminho do APROVO. A ponte lê as decisões da PTS das tarefas que aguardam o Renato e as entrega ao Maestro com `prova: { tipo: "pts_decisao", id }`. O verificador do D1 decide. "APROVO" na conversa só gera uma explicação de onde aprovar |
| D1 grava `aprovacao.em` (hora do parecer) | O verificador compara a hora da decisão com a da aprovação | A ponte passa a hora real da conclusão (`em`) em cada conclusão |
| **Vínculo à ordem e ao commit** | A linha da PTS não guarda ordem nem commit | O vínculo é: ordem e commit da aprovação registrada no estado do Maestro (F-2/F-3, com sha256) + decisão da mesma tarefa, posterior a essa aprovação (FS-9). Uma nova entrega tira a demanda de "aprovada", e a decisão anterior deixa de valer (P-04, P-05c) |
| SOL v17 `bbe6bb0` (Central Hoje 2.3.0 do D5, acompanhamento D1–D8 do D6) | Nenhum na conversa nem na rota | Tela refeita no `bbe6bb0`: 5/5 |

## 2. Novas exigências testadas

| Exigência | Teste | Resultado |
|---|---|---|
| FS-5: ramo da ordem e ponta do ramo | P-01 (`entrega/<código>`), P-04 (correção no ramo da nova ordem), P-11 (ramo errado → E-6; fora da ponta → E-7; sem auditoria) | ok |
| FS-6: passo do D4 conferido | P-11: o passo do D4 andaria; o conferido diz `entrega-fora-do-padrao` | ok |
| FS-9 e APROVO isolado | P-05 cobre:<br>• APROVO na conversa não encerra;<br>• decisão de outra pessoa não encerra;<br>• decisão anterior à aprovação não encerra;<br>• APROVO de outro aparelho não vira demanda;<br>• só a decisão válida encerra, com a prova na trilha.<br>P-08: rejeitada na PTS → em decisão. T-04: o mesmo na tela | ok |
| Estado persistido | P-09: arquivo adulterado → falha fechada. P-03: nova ponte com o mesmo arquivo retoma | ok |
| **Retomada após interrupção** | P-13: queda logo depois de emitir, antes de salvar → a nova ponte **religa** a ordem existente, não emite outra e conclui. P-14: queda logo depois do encaminhamento → reusa a **mesma** tarefa e emite uma ordem só | ok |
| **Duas demandas simultâneas** | P-15: duas pontes ao mesmo tempo, D1 e D2 disponíveis → uma ordem por demanda, agentes e tarefas diferentes, as duas encerradas, nenhuma tarefa duplicada. P-07: mesmo especialista → a 2ª espera | ok |

**O que a ponte ganhou para isso:**
- estado salvo depois do encaminhamento e de cada ordem;
- religação da demanda à tarefa e à ordem que já existem;
- conferência da Central (`conferirDuplicidade` do D4) antes de emitir;
- uma ponte por vez (`guardar.trava`; no real, `pg_advisory_lock`);
- queda de rede deixou de ser tratada como recusa do PTS.
- leitura correta do "já encaminhado" do D4 (vem `tarefas[]`, sem `tarefa`). **Falha da v1 achada pelo P-16:** com a ponte começando sem estado, ela emitiria a ordem com tarefa vazia (a Central recusava com "tarefa inexistente"). Corrigida; a contraprova M16 confere.

- registro da religação: a ponte religava a tarefa, mas comparava depois de já ter trocado o valor e não anotava a retomada. Corrigido; P-14 agora exige o registro e a contraprova M11 confere.

**P-16 (sem trava e com leitura atrasada do painel):** a religação não acha a ordem e o Maestro propõe emitir; só a conferência da Central, com leitura nova logo antes de emitir, segura a 2ª ordem.

## 3. Falhas remanescentes (para operação real)

| # | Falha | Dono |
|---|---|---|
| R1 | A decisão do Renato só existe pela rota de decisão do pts-hml, com âncora OD 013. No laboratório a linha é **simulada** (fixture). A ponte precisa de uma **leitura** das decisões com `por` e `decidido_em`: `pts_hml_joana` mostra só as pendentes, ou as da tarefa **sem** `por` | D1/D4 (RPC só de leitura) |
| R2 | A PTS não registra **ordem e commit** na decisão. O vínculo é indireto (F-2/F-3 + tempo). Proposta: a rota de decisão gravar ordem e commit no motivo ou na âncora | D4/D1 + Renato |
| R3 | FS-6 na origem: a conversa do D4 ainda mostra "Entrega registrada" para entrega fora do padrão (V-1 sem a V-1b). O Maestro segura, mas o solicitante vê a entrega | D4 (aplicar `PROPOSTA-D4-V1b.diff`) |
| R4 | E-7 real precisa da evidência do git (ls-remote) ou da V-6 do D4. A ponte só repassa | D1/D4 |
| R5 | Exclusão entre pontes: o laboratório usa trava em memória. No real, `pg_advisory_lock` ou um único agendamento | D1 (onde a ponte rodar) |
| R6 | Persistem da v1: ninguém com prova de disponibilidade (B1); Maestro não implantado (B2); emissão assinada (B3); acionamento com custo (B4); executor limitado no PTS (A3); auditor só o D3 (A4) | ver `LIGACOES-E-BLOQUEIOS.md` |

**Fechadas pelo main:** B7 (v16 publicada; a v17 continua candidata) e a regra ENTREGA da rotina do D1 (PR #16).

## 4. Resultado da rodada final

Saídas em `estudio-integrado/saidas/integracao-maestro/v2/`.

| Bateria | Resultado |
|---|---|
| Ponte P-01..P-16 | 16/16 |
| Tela v17 `bbe6bb0` T-01..T-05 | 5/5 |
| Contraprova (16 regras desligadas, uma por vez) | 16/16 pegas |
| Regressão do canal D4 v4 | 16/16 |
| Demonstração (passos 1–8b) | ok (8a: APROVO não encerra; 8b: decisão na PTS encerra) |
