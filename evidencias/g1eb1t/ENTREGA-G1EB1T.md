# TSK-20261217-G1EB1T — Janela de acionamento personalizada, individual e com saldo real

**D1 · 17/12/2026 · ramo `entrega/g1eb1t-janela` (a partir do `od015` 4b75844, que é o código da pts-hml v2.12 no ar)**
**Situação:** preparado. **Sem merge, sem implantação, sem escrita no banco real, sem segredo novo, sem mudança de permissão, sem aumento de teto real, sem despesa. Nenhum agente acionado.**

## 1. O problema observado
- A janela "teste" ligava D1 e D3 com `limite_dia = 2` (o banco trocava o teto do canal pelo número da janela).
- O D1 já tinha 7 acionamentos nas últimas 24 h e o D3 tinha 4.
- A tela não mostrava saldo, misturava teto diário com quantidade da janela e reativava sozinha as ordens antigas ao abrir.

## 2. O que muda
| Camada | Antes (v5.10 / cen 5) | Agora |
|---|---|---|
| Texto assinado | `JANELA/1 agente=teto`, até 12 h | `JANELA/2 agente=n \| teto24 agente=t \| escopo … \| obs`. A passkey cobre agentes, quantidade da janela, teto das 24 h que o Renato viu, escopo e validade. Duração de **1 a 24 h, em qualquer horário**. O JANELA/1 continua aceito, até 12 h, para a volta. |
| Teto | o número da janela virava `limite_dia` do canal | **Dois contadores separados.** A quantidade autorizada na janela é assinada. O teto das últimas 24 h vem da política e **não zera ao reabrir**. O `limite_dia` não muda mais. |
| Política | não havia | `config.central_politica` por agente, decisão humana: teto 24 h (1..24), máximo por janela (1..12), custo por acionamento, orçamento das 24 h e bloqueio. Sem política ou com valor fora dos limites, o agente não é acionado. **Não existe modo ilimitado.** Valores iniciais = tetos vigentes: **D1 12**; **D2 e D3 bloqueados**. |
| Abrir | conferia só canal e tipo | Confere, com trava: bloqueio, política igual à assinada, saldo das 24 h, orçamento e quantidade ≤ máximo. Recusa com o motivo, por exemplo: "saldo insuficiente: usados 9 de 12 nas últimas 24 h, saldo 3, pedido 4". |
| Ordens antigas | reativadas ao abrir (`reacionar = true`) | **Não são reativadas.** Para tentar de novo, emite-se uma ordem nova assinada. |
| Antes do /fire | `acionar_checar` (teto desde o início da janela) | `avaliar` antes. Sem saldo, fora do escopo ou bloqueado, a ordem vira **impedimento com motivo** e nota à Joana; não aciona. |
| Última trava | nenhuma | **Gatilho `acionamento_guarda`** em `acionamentos_central`, com trava por agente. Nenhum acionamento entra sem janela, escopo, saldo, orçamento e agente desbloqueado. Vale para o painel, o ciclo, o MCP da Joana e qualquer `pts_central` futuro (v5.11..v5.15 reescrevem essa função, não o gatilho). |
| Ciclo | fechava no fim ou ao terminar | Fecha também se um agente da janela for bloqueado. |
| Tela (cen 6) | 3 opções fixas (teste, noite, excepcional) | Tabela de saldo real por agente (usados 24 h, teto, saldo, janela, "libera às"); atalho **Só D1**; escolha individual de D1/D2/D3, com os bloqueados desabilitados e o motivo; quantidade limitada ao saldo; duração de 1 a 24 h; escopo de tarefas; **prévia do texto exato que a passkey assina**. Sem saldo verificável, a tela não abre janela. |

## 3. Arquivos
- `supabase/pts_hml_janela2_g1eb1t.sql` — migração aditiva. Não toca `pts_central` nem `central_ciclo`.
- `supabase/procedimentos/g1eb1t_volta_janela2.sql` — volta. O `pts_central_janela` é o texto exato do ar (md5 `1d8882fd…`).
- `custodia/ordens-core.mjs` — `lerJanela` com JANELA/2.
- `supabase/functions/pts-hml/index.ts` — v2.13: repassa ao banco só o que saiu do texto assinado.
- `supabase/functions/pts-hml/central.ts` — `avaliar` antes do /fire; recusa do gatilho vira "não acionado", sem derrubar o ciclo.
- `atividade.html` — cen 6.
- `supabase/testes/janela2/` — `rodar.sh`, cenários SQL, concorrência, mutações, testes JS, `apoio/`.
- `evidencias/g1eb1t/` — imagens, saída completa dos testes e este documento.

**Não alterado:** `mcp-estudio` (Joana), `central_ciclo`, `pts_central`, Maestro, MR, IAP, D2. No caminho do MCP, a trava é o gatilho do banco.

## 4. Testes (`./supabase/testes/janela2/rodar.sh`, Postgres 16 descartável com a cadeia do ORDEM.txt)
- **J2-M1..M3:**
  - migração idempotente;
  - a volta devolve exatamente as funções do ar;
  - o `pts_central_janela` da volta tem o md5 do ar.
- **Cenários: 33/33.** Entre eles, os pedidos pela Joana:

| Cenário | Resultado |
|---|---|
| D1 com 7 usados pede 2 a mais sob teto 12 | abre; 8º e 9º entram; o 10º é recusado (J2-01) |
| Reabrir não zera | 9 usados → só cabem 3 (J2-02) |
| Autorização insuficiente | J2-03 |
| Política mudou depois da assinatura | J2-04 |
| Validade expirada; 25 h; 24 h em qualquer horário | J2-05 |
| D3 bloqueado, inclusive por janela antiga | J2-06 |
| D2 bloqueado | J2-07 |
| Agente fora da janela | J2-08 |
| Orçamento zero e orçamento parcial | J2-09 |
| Política ausente ou fora dos limites | J2-10 |
| Escopo | J2-11 |
| Não reativa ordens antigas | J2-12 |
| Sem janela | J2-13 |
| Janela vencida | J2-14 |
| Teto 24 h com "libera às" | J2-15 |
| Saldo na situação | J2-16 |
| Imutabilidade | J2-17 |

- **Concorrência:** saldo 1 e 20 acionamentos simultâneos → **1 entra**. Contraprova sem a trava: 20 entram.
- **Mutações: 10/10 pegas** (MX1..MX10, cada regra desligada derruba ao menos um cenário).
- **JS: 12/12** (JW-01..12). Formato JANELA/2, duração e limites, e **assinatura adulterada** (quantidade, teto24, escopo ou validade mudados depois de assinar), bytes trocados, outra origem, sem verificação do usuário, ordem vencida e outro emissor. A passkey é **simulada** (P-256, formato WebAuthn), nunca a do Renato.
- `deno check` da pts-hml: só o erro TS2345 que **já existe** na v2.12 (tipagem do Deno 2.9); nenhum erro novo.

## 5. Imagens (dados sintéticos, API simulada; nenhuma chamada ao Supabase)
- `01-computador-janela-fechada.png`
- `02-celular-janela-fechada.png`
- `03-computador-janela-aberta.png`
- `04-computador-teto-24h.png`

## 6. Impacto e riscos
- **Volta ao antigo:** com a migração, a janela antiga `JANELA/1 dev1-claude=2 desenvolvedor-3=2` **não abre mais**, porque o D3 está bloqueado. É o efeito pedido.
- **Política inicial:** reflete os tetos vigentes e não eleva nada. Mudar teto, orçamento ou bloqueio é decisão humana, por `update` em `pts_hml.config`.
  - **Sugestão (decisão do Renato):** no futuro, gravar a política também assinada pela passkey.
- **Custo e orçamento:** o custo por acionamento do D1 está declarado R$ 0, porque a rotina usa o plano Claude já contratado. Com custo > 0, o orçamento passa a limitar.
- **Ordem com tarefa fora do escopo:** vira impedimento visível; não é silenciosa.
- **Migrações pendentes v5.11..v5.15:** não conflitam com estes arquivos. O gatilho continua valendo depois delas.
  - **Ao aplicar a v5.12 (fila):** conferir com o D3 se ela grava em `acionamentos_central` fora de uma janela; se gravar, o gatilho vai recusar, como deve.
- **Rotina por API:** o `/fire` só existe com segredos `CENTRAL_FIRE_*`. Esta entrega não cria nenhum.

## 7. Volta
1. Aplicar `supabase/procedimentos/g1eb1t_volta_janela2.sql`.
2. Reimplantar a pts-hml v2.12 (import do commit `56ce71c`).
3. A tela volta ao cen 5 com `git revert`.

As colunas novas e a política ficam, mas não têm efeito no código antigo.

## 8. Roteiro HML (quando autorizado, uma etapa de cada vez)
1. Backup das funções da central: `pg_get_functiondef` + md5.
2. Aplicar a migração, com a sua confirmação no Supabase.
3. Conferir que `select public.pts_central_janela('situacao','{}')` traz `saldos`.
4. Publicar a pts-hml v2.13.
5. Publicar `atividade.html` (cen 6), depois da aprovação da imagem.
6. **Primeiro ensaio, só D1, dentro do teto vigente:**
   - abrir 1 h, quantidade 1, escopo = 1 tarefa;
   - conferir saldo e "libera às";
   - encerrar.
7. Se algo sair do esperado, aplicar a volta (item 7).

## 9. Critérios para o parecer independente (D3, quando autorizado pelo canal segregado ou por sessão manual)
- **C1:** nenhum caminho grava acionamento sem janela, escopo, saldo 24 h, orçamento e agente desbloqueado. Inclui uma tentativa direta no banco e pelo MCP.
- **C2:** a assinatura cobre agentes, quantidade, teto24, escopo e validade. Qualquer mudança derruba a conferência.
- **C3:** os contadores da janela e das 24 h são independentes; reabrir não zera.
- **C4:** D2 e D3 não abrem nem são acionados enquanto bloqueados, inclusive por JANELA/1.
- **C5:** a volta é exata (md5 do ar) e a migração é idempotente.
- **C6:** abrir não reativa ordens antigas.
- **C7:** concorrência: o saldo nunca é ultrapassado.
- **C8:** a tela não abre janela sem saldo verificável e mostra o texto exato que será assinado.

---
## Delta do parecer D3 (17/12/2026, à noite)
Revisar **só** o que está abaixo; o resto não mudou. Commit do delta: ver `git log` deste ramo (mensagem "G1EB1T delta D3").

| Achado | Correção | Prova |
|---|---|---|
| **G-1** volta com janela aberta → código antigo aciona | a volta recusa com janela aberta (`volta recusada: há janela aberta`) e só roda depois de encerrar | J2-M4 |
| **G-2** contadores alteráveis por fora | gatilhos `acionamento_imutavel` (UPDATE/DELETE) e `acionamento_sem_truncate`: não apaga; ordem/agente/`em` não mudam; estorno é definitivo; devolver saldo só com o acionamento pendente ou na mesma transação do resultado. Vale para quem escreve com papel comum (postgres e service_role no Supabase) | J2-18a..h, MX11, MX12, MX17 |
| **G-3** compatibilidade v5.11–v5.15 | (a) regra de consumo segue a Central instalada (v5.10 / v5.11 / v5.12+); (b) JANELA/1 legada mantém o `limite_dia` e o J-01 da v5.9; (c) suítes oficiais das duas entregas rodadas sem e com a janela2: **idênticas** (v5.11 7/7, v5.12..v5.15 29/29); (d) `central_v511.patch` com `avaliar` + captura `central:` + ciclo que não cai; 5/5, e a peça original falha 3; (e) `ordens-core.mjs`/`atividade.html` das v5.11+ = main, então vale a do G1EB1T | J2-24, J2-25, `40_regressao_v511_v515.sh`, `saida-regressao-v511-v515.txt`, `saida-ts-v511.txt`, `supabase/integracao/g1eb1t/INTEGRACAO.md` |
| **G-4** teto 24 h impede de vez | o impedimento diz "libera às HH:MM (Bahia): emita nova ordem assinada depois disso". Decisão mantida: não religa sozinho | J2-23 |
| **G-5** falhas/estornos consumiam | regra = `_fila_consumo` da v5.12 (recusa comprovada e estorno não consomem; ambíguo consome) | J2-19a..g, MX13, MX13b |
| **G-6** `acionar_checar` cortaria pelo `limite_dia` | abrir recusa (422) quantidade acima do `limite_dia` do canal: não se assina o que não se cumpre | J2-20, MX14 |
| **G-7** reapresentação dava 500 | 409 "esta janela já foi usada" | J2-21, MX15 |
| **G-8** J2-M2 circular | J2-M2 compara a volta com a base **função a função**; J2-M2b compara `pts_central_janela` sem comentários; J2-M3 com o md5 do ar | J2-M2, J2-M2b, J2-M3 |
| **G-9** política sem assinatura | toda mudança em `config` vira alerta `politica_alterada` com quem, antes e depois. A política assinada por passkey fica como recomendação (precisa de decisão do Renato) | J2-22, MX16 |

**Trava nova, documentada:** a chave `pts_hml.fixture_local` só existe para rodar no PG16 local as suítes das v5.11+, que gravam fixtures direto na tabela. Ela exige as duas coisas: sessão ligada e conexão de superusuário. No Supabase ninguém conecta como superusuário. Provas: J2-18g, J2-18h, MX18, MX19, MX20.

**D1 único liberável no primeiro ensaio:** a política deixa D2 e D3 `bloqueado: true` (J2-06, J2-07); a tela oferece "Só D1".

**Procedimento final:** `evidencias/g1eb1t/ROTEIRO-HML-G1EB1T.md`.

**Resultado do delta** (`saida-rodar-delta.txt`, exit 0):
- J2-M1/M2/M2b/M4/M3 ok;
- cenários **54/54**;
- concorrência 1/20 com a trava e 20/20 sem;
- mutações **MX1–MX20 + MX13b**, todas pegas;
- JS 12/12.
