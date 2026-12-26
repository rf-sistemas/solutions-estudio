# D1 · integração das janelas autônomas e da delegação permanente da Joana (TSK-20261217-G1EB1T)

**LABORATÓRIO.** Ramo separado (`claude/d1-janelas-joana-integracao`), sem merge, sem implantação, sem despesa. Nada foi aplicado no HML.

A Joana nativa r7 (`53fdbcc`, em auditoria no D3) **não foi alterada**. O encaixe nela é um patch à parte (`nativa/nativa-r7.patch`), aplicado só em cópia, nos testes.

## O que entra no pacote
| Peça | Origem | Situação aqui |
|---|---|---|
| Banco: janelas por desenvolvedor, abertura e renovação automática, capacidade, delegação permanente, prontidão | D4 `8c498ab` (`janelas-delegadas-d4/sql/`) | Igual ao do D4, byte a byte (`SHA256SUMS` dele) |
| Tela de assinatura: delegação permanente e capacidade 24/50/100/200, com uma digital por passo | D7 `97f9eaa6` (`assinatura-delegacao/`) | Igual à do D7 |
| Rotas `janelas-joana` na `pts-hml`, ciclo com a medição de prontidão, conferência antes do disparo | D4 `painel/*.patch` + `prontidao.mjs` | Aplicados na **pts-hml real da Central v2.14-d3**: montada só a partir do git, no `solutions-tests` (privado). Ver abaixo |
| Encaixe da Joana nativa: abre a janela do D1 ao encaminhar, comandos de janela na conversa, retomada pelo banco | D4 `nativa-r5.patch`, refeito pelo D1 para a r7 | `nativa/nativa-r7.patch` (novo) + `nativa/janelas.mjs` (igual ao do D4) |

### Rotas (prefixo `/pts/v1/painel/central/janelas-joana/`; só o Renato do login; a passkey é conferida no banco)
| Rota | Uso |
|---|---|
| `GET …/situacao` | janelas de cada desenvolvedor, uso, pausa, faltas de prontidão, `capacidade: { nivel, janela, niveis }` |
| `POST …/capacidade` | `{ ordem, assinatura }`, texto `CAPACIDADE-JANELA/1 nivel=24\|50\|100\|200 …` |
| `POST …/delegar` | `{ ordem, assinatura }`, texto `DELEGACAO-JANELA/1 joana-nativa … ate permanente` (ou data) |
| `POST …/revogar` | `{ motivo }`: imediata, sem digital |
| `POST …/abrir`, `renovar`, `encerrar`, `pausar`, `retomar`, `limitar` | ajustes dentro da delegação em vigor; não ampliam nada |

Abertura e renovação automáticas:
- Quem decide é o banco (`joana_janelas`, `jd_*`). Ele abre quando há trabalho, renova 30 min antes do fim ou quando a quantidade se esgota, e fecha depois de 60 min sem trabalho.
- O ciclo da função (`/pts/v1/central/ciclo`, a cada 2 min) mede a prontidão de cada agente e grava só sim ou não.
- Uma janela assinada pelo Renato prevalece sobre a da Joana.

## Funções montadas (no `solutions-tests`, privado)
`homologacao/od016/janelas-joana-v2.14-d3-20261225/` (ramo `claude/d1-janelas-joana-v2.14-d3`). O `montar.sh` de lá gera duas versões:

| Versão | Base | Uso |
|---|---|---|
| `pts-hml v2.14-d3-m1-jj1` | v2.14-d3 do ar (D7 `bf70796`) + rota de aprovação I-2 (D4 `8c5430d`, APTO do D3) + janelas | se a v2.14-d3.1 ainda não estiver aprovada |
| `pts-hml v2.14-d3.1-m1-jj1` | o mesmo sobre a v2.14-d3.1 do D1 (`01a09cb`) | quando a `01a09cb` for aprovada |

Nas duas versões, o canal direto do D3 (`pts-hml/d3/`) fica idêntico ao da base; o `montar.sh` para se ele mudar. O `deno check` acusa o mesmo único erro de tipo da base, que já existia, e nenhum novo.

## Achados da integração
1. **A v2.14-d3 conferida pelo D4 não era a v2.14-d3.**
   - A bancada do D4 aplicou os patches do painel na `8c5430d` pública, cuja `pts-hml` é anterior à v2.14-d3. A v2.14-d3 real só existe no `solutions-tests`.
   - Na função real, os patches entram com deslocamento: um trecho com fuzz 2 e outro com fuzz 1.
   - Conferi trecho a trecho: imports, `joanaJanelas` e `ligarProntidao`, a medição no ciclo, `lerJanela` com os limites da capacidade e as rotas `janelas-joana`. Nada fora do lugar.
   - Os testes PN e PR do D4 agora rodam sobre a função real (`JJ_FUNCAO`).
2. **O encaixe do D4 não entra na r7.** Na r7, 5 dos 6 trechos do `nativa-r5.patch` falham. Refiz o encaixe com uma diferença deliberada:
   - O comando de janela só é atendido **depois** que a leitura da mensagem do titular foi gravada (contrato r6/r7).
   - Resultado: "Não abra a janela do D1" com pedido parado não muda janela e também **suspende** o pedido até o "prossiga". Na r5, o pedido seguia livre. É o lado seguro: o veto prevalece. Teste JR-14.
3. **`deno check` recusava o encaixe.** Com `janelas = null` no parâmetro, o tipo inferido é `null` e passar as janelas é erro.
   - O defeito também está no `nativa-r5.patch` do D4: nada dele rodou em Deno.
   - No encaixe r7, o parâmetro tem tipo explícito. Com isso, o `deno check` da nativa r7 com o encaixe sai sem erro.
4. **NA-13 do D4 na r7.** A preparação do teste grava `suspensa_em` sem `suspensa_msg`, combinação que a restrição da r6 recusa. É defeito do teste, não do comportamento. JR-13 é o mesmo caso com a mensagem que suspendeu.
5. **Saúde do conector** (`painel/conector-saude.patch`). Não foi aplicado. É opcional: D1, D2 e D3 não dependem dele. Foi escrito para a linha v28 do conector, e a do D1 já está na v31. Entra junto com o cadastro de D4 a D8.

## Testes (`testes/`)
`bash integracao-janelas-joana/testes/rodar.sh <saída>`:
- `JJ_FUNCAO` e `JJ_FUNCAO_ANTES`: as funções montadas, com e sem as janelas. Sem elas, o painel é conferido na `8712f73`, como o D4 fazia.
- `PLAYWRIGHT`: quando o Chromium do Playwright não puder ser baixado. Aqui foi usado o Chrome do sistema, por `wrap.mjs`.

| Parte | O quê |
|---|---|
| `preparar.sh` | Copia a bancada do D4 para uma pasta temporária, sem tocar na pasta dele. Põe a r7 entre as versões aceitas, faz os testes "a partir da r5" valerem também na r7, troca NA-13/14 por JR-13/14 e, com `JJ_FUNCAO`, confere o painel na função real. Para se algum arquivo do D4 mudar |
| bancada do D4 na r7 | os 92 testes do D4 (os 94 da r5 menos NA-13 e NA-14) |
| `janelas-r7.test.mjs` | JR-13 e JR-14 |
| tela do D7 | os 48 testes dele, com passkey virtual no Chrome |
| `regressao-r7.sh` | a suíte inteira da r7 (unidade e laboratório) sobre o banco com a peça, desligada e ligada |

Resultados em `evidencias/`:
- Diferenças esperadas na regressão, as mesmas que o D4 aponta:
  - SQ-01 e DG-02 comparam com um banco sem a peça.
  - EN-13 espera recusar "abra a janela do D1", que com a delegação ligada é atendido.
- Um arquivo da r7 com 8 testes passa de 2 min de duração total. Por isso, sem `--test-timeout` por arquivo.

## Roteiro de homologação (só com autorização do Renato; nada disto foi feito)
1. Pré-requisitos do D4: `d1_chave_renato()`, `d1_passkey_banco.sql` e, se usado, `d1_janela_passkey.sql` (`8712f73`). Nenhuma janela aberta.
2. Banco: `janelas-delegadas-d4/sql/janelas_delegadas.sql`, depois `conferir.sql` (tudo `t`). A peça nasce desligada.
3. Função `pts-hml`: a versão `-jj1` montada (conferir o `SHA256SUMS` da montagem). Com a peça desligada, as respostas da Central são as de antes (IN-05). Conferir no ciclo que `prontidao` aparece e que o canal direto do D3 segue respondendo.
4. Tela: `assinatura-delegacao/central.html` com `data-ligado="1"` e o link na Central.
5. Joana nativa: só **depois** que a r7 for aprovada pelo D3, a r7 com `nativa-r7.patch` + `janelas.mjs`. Depois, `retomada_nativa.sql`.
6. **Créditos extras da conta Claude desligados**, conferidos pelo Renato. Acima de 30 disparos por hora por rotina, a ordem espera. Com os créditos ligados, o excedente seria cobrado.
7. O Renato assina a capacidade (se quiser mais de 24) e depois a delegação permanente. `jd_prontidao` de cada agente sem faltas. Por último, `ligar.sql`.
8. Aceite:
   - pedido do titular sem janela aberta: a Joana abre a do D1, emite e aciona uma vez;
   - "Não abra a janela do D1" com pedido parado: nenhuma janela muda e o pedido fica suspenso até "prossiga";
   - "revogue a delegação": janelas da Joana fechadas;
   - situação mostra a capacidade assinada.

## Reversão
- **Parar na hora:** `desligar.sql` fecha só as janelas da Joana; quem já está trabalhando termina. "Revogar" na tela ou na conversa faz o mesmo e invalida a delegação.
- **Tela:** `data-ligado="0"`. Isso não revoga a delegação.
- **Função `pts-hml`:** voltar para a versão sem `-jj1` da mesma montagem (`rota` ou `completa`). Sem a peça no banco, o ciclo segue como antes (PR-10).
- **Joana nativa:** voltar para a r7 sem o encaixe. Com o banco removido, o encaixe também funciona e segue como hoje.
- **Banco:** sem janela aberta, `janelas_delegadas_volta.sql` (e `retomada_nativa_volta.sql`). Funções, permissões, gatilhos, configuração e agenda voltam idênticos (IN-01); a trilha fica em `d4_guarda`.

## Limites
- Simulados: modelo, `/fire`, relógio e passkey. HML, Deno publicado, tablet e passkey real não foram exercitados.
- O plano Claude limita a 30 disparos por hora por rotina e 100 na conta. A capacidade 100/200 em 24 h pode esbarrar nisso; aí a ordem espera.
- Pausar, retomar e limitar existem nas rotas, mas não na tela do D7. Hoje isso é feito pela conversa com a Joana.
