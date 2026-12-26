# Preflight das janelas autônomas da Joana e ensaio do B-1 (D1, ORD-20261226-1FSWN2FC, TSK-20261217-G1EB1T)

**Laboratório.** Nada foi instalado, ativado, publicado ou mesclado. O HML não foi lido. A nativa r7 foi só lida do git; r8 e r9 não foram abertas para mudança nem testadas.
Base conferida: `claude/d1-janelas-joana-integracao` @ `0671bb0f035cf4423d12aa9e44674614138e4f27`.

## Resultado
1. **B-1 reproduzido.** Quando o titular reduz um limite (`limitar`), sete efeitos não são os esperados (tabela da seção 1). O mais grave: a ordem que passa a esperar o teto do dia **não é retomada sozinha** quando as 24 h liberam. Há uma proposta de correção, testada e **não aplicada**.
2. **Condições do D5: 4 cobertas, 3 parciais, 1 com lacuna** (seção 2). As partes que faltam dependem do `solutions-tests` (privado) ou do HML.
3. **Este relatório não declara APTO.** Restam 5 decisões do titular (seção 5) e as dependências da seção 4.

**Limite de fonte.** A nota PTS 29 (D5), o parecer SVAK8V9G (D3) e o parecer I-2 `1983ea2` não estão ao alcance desta rotina: a tarefa respondeu 404 pela ponte. Trabalhei com o que a ordem diz deles:
- a ordem lista oito assuntos para I1–I8; a numeração abaixo segue essa sequência e é **inferência minha**;
- o B-1 foi reproduzido pela descrição da ordem ("redução de limite pelo titular versus retomada automática"). O D3 precisa confirmar qual dos efeitos é o dele.

## 1. B-1
Testes: `testes/b1.test.mjs`, os mesmos 12 casos no SQL atual e com a proposta. Os casos "atual" registram o efeito de hoje: passar neles significa que o defeito foi reproduzido.

| Caso | O que acontece hoje | Com a proposta |
|---|---|---|
| B1-06 | Teto do dia reduzido com ordem esperando. A ordem espera, certo. Depois de 60 min sem acionamento, a janela fecha como "sem trabalho", e a rodada deixa de enxergar a ordem. **Liberadas as 24 h, ela não sai.** Só sai de carona, quando outra ordem abre a janela, ou vence | Fecha como "limite de 24 h usado" e a ordem sai sozinha quando libera |
| B1-12 | O mesmo **sem redução nenhuma**: basta usar o teto do dia assinado | Idem |
| B1-01 | Janela de 6 aberta, reduzida para 2: ainda saem 6 | Trocada na hora por uma de 2 |
| B1-02 | Janela de 12 h, reduzida para 1 h: 90 min depois ainda aciona | Não aciona |
| B1-03 | `limitar` com origem `rotina` **desfaz a redução do titular**. Só a chave de serviço chega lá, e nenhum código do pacote faz isso hoje | Recusado (`so_renato`), como pausar e retomar |
| B1-04 | Reduzir o dia e depois a janela apaga a redução do dia | Cada campo fica até ser mudado; `limitar` sem campo nenhum volta ao assinado |
| B1-08 | A resposta ao titular não espera um disparo que está sendo gravado | Espera, como revogar e encerrar |
| B1-09 | Reduzir com o dia já gasto mantém a janela aberta, sem acionar | Fecha a janela; a ordem espera |

Iguais nos dois, e corretos: o teto do dia vale na hora, inclusive com a ordem já solta; pausa, retomada, nova delegação e capacidade 100 não desfazem a redução; a janela assinada pelo Renato não é tocada.

Dois pontos que a proposta **não** muda:
- **"Por janela" não é total (B1-05).** Com 2 por janela, a renovação automática chega aos 24 do dia. Quem limita o total é o campo `dia`. É decisão, não defeito.
- **Não há comando de reduzir limite na conversa (B1-11).** "Reduza a janela do D1 para 2" não é reconhecido. O LEIA-ME da integração diz que limitar "é feito pela conversa"; isso só vale para pausar e retomar. Hoje só a rota do painel reduz, e a tela do D7 não tem o botão.

**Por que o CT-04 do D4 não pegou o B1-06:** ele anda 24 h de uma vez; a janela acaba por prazo, e não por falta de trabalho. Aqui o relógio anda de 10 em 10 min.

**Proposta:** `proposta/b1-limitar.patch`, só em `janelas_delegadas.sql` (rodada e operação `limitar`). Nenhum valor de política, limite, assinatura ou formato assinado muda. Dono do arquivo: D4. Com ela, passam 89 testes já existentes (87 do D4 e JR-13/14 do D1), rodados de novo porque o SQL mudou; inclui ida e volta idênticas (IN-01).
Efeito a saber: trocar a janela começa contagem nova. Com 5 de 6 usados e redução para 2, ainda podem sair 2, sempre dentro do teto do dia.

**Sem a proposta, o caminho seguro para reduzir:** pausar o agente, mandar `limitar` com os três campos juntos, retomar. A pausa fecha a janela antiga. Isso não resolve o B1-06 nem o B1-12: nesses, conferir as ordens pendentes depois que o teto liberar.

## 2. Matriz das condições do D5
Arquivos em `integracao-janelas-joana/` são do `0671bb0`. "Aceito" = resultado já registrado, não repetido.

| # | Condição | Prova | Situação |
|---|---|---|---|
| I1 | Rotas reais e interface `97f9eaa6` | `assinatura-delegacao/` e os testes são idênticos ao `97f9eaa6` (conferido por git). Aceito: AD-R21 e R22 (contrato), AD-B01 a B11 (tela com banco), PN-03 (rota), em `evidencias/d7-tela.txt` e `d4-r7.txt` | **Parcial.** A tela nunca falou com a função completa: os testes usam o trecho de rota numa função simulada |
| I2 | PN-10 fora do ativo | Nenhum SQL, função ou script do `0671bb0` cita a PN-10 (busca por git) | **Coberta no pacote.** Se ela está ausente do HML, só o preflight das guardas responde (`entrega/ord-20261225-85v8u8x5`) |
| I3 | Cliente D4 `8c498ab` + tela atual | `janelas-delegadas-d4/` idêntica em `8c498ab`, `97f9eaa6` e `0671bb0`, sha256 conferidos. A tela importa o cliente dessa pasta, sem cópia | **Coberta** |
| I4 | Base `bf70796`, v2.14-d3 | `d4-painel-prontidao-rota-jj.txt` (32/32, `rota-jj`) e `d4-r7.txt` (`completa-jj`, segundo `ambiente.txt`) | **Parcial.** `bf70796` e as funções montadas estão no repositório privado. O arquivo `rota-jj` não traz ambiente nem hash; que ele é a v2.14-d3 vem só do texto da entrega |
| I5 | Prontidão, Edge e painel | Aceito: PR-01 a PR-11, PN-01 a PN-05 | **Parcial.** Nada rodou em Deno publicado. A rota do ciclo foi conferida por leitura do texto |
| I6 | Valores padrão | Aceito: CA-12, IN-05, AD-R15. Novo: LC-02 (partida igual nos quatro níveis) | **Coberta, com uma diferença:** a tela sugere **2** por janela ao D3; o roteiro do D7 (`14277c8e`) registra decisão do Renato de **6** |
| I7 | Agente não cadastrado, inclusive nível >24 | Aceito: CA-03, AD-R15, AD-R16, AD-B07. Novo: LC-01 em 50, 100 e 200 | **Coberta.** A delegação aceita o agente, mas ele não abre janela; cadastrado depois, vale o menor limite. **Atenção:** a assinatura pode citar 200 para quem ainda não tem política |
| I8 | Versão inequívoca | Edge: `v2.14-d3-m1-jj1` e `v2.14-d3.1-m1-jj1`. SQL: `conferir.sql` compara o md5 das funções encaixadas | **Lacuna** (abaixo) |

Lacunas da I8:
- a nativa r7 com e sem o encaixe responde a **mesma** versão, `JOANA-INTEGRAL/1.8.3-r7`: pelo registro não dá para saber qual está no ar. No rebase, pôr um sufixo próprio;
- os sha256 das funções `-jj1` não estão neste repositório, só os das versões sem janelas (`rota-aprovacao-d4/HASHES-MONTADAS.txt`);
- `ambiente.txt` aponta o commit `8c5430d`, anterior ao `0671bb0`: as saídas foram geradas antes do commit. O conteúdo atual confere com o `SHA256SUMS`.

**Achado novo, LC-03: a ordem de instalação importa e o erro é silencioso.** Se `joana_operacional` entrar **depois** das janelas, ela fica sem o encaixe e o `conferir.sql` sai todo `t`. Pela leitura do código, ela então mostraria só a última janela aberta. A passkey já é exigida antes: sem ela, o instalador recusa (IN-04).

## 3. Roteiro para a futura homologação
Cada passo só começa com o anterior conferido. **Nenhum está autorizado por este documento.**

| # | Passo | Seguir só se |
|---|---|---|
| 0 | D3 confirma o B-1 e audita a versão final; nativa aprovada; Renato decide a seção 5 | aprovações registradas |
| 1 | **Rebase**, só depois da nativa aprovada: refazer o encaixe sobre ela, com sufixo de versão, e repetir a bancada inteira | 0 falhas além das esperadas |
| 2 | Renato confere que os **créditos extras** da conta Claude estão desligados | conferido por ele |
| 3 | Leitura do HML: nenhuma janela aberta, nenhuma ordem em curso, versão da Edge, PN-10 ausente; guardar cópia de funções, política e canais | tudo como esperado |
| 4 | Banco: `d1_chave_renato()` e `d1_passkey_banco.sql`; `d1_janela_passkey.sql`, se for usado; **`joana_operacional`** | os três presentes |
| 5 | Banco: `janelas_delegadas.sql` e `conferir.sql` | tudo `t` **e** `select pg_get_functiondef('public.joana_operacional(jsonb)'::regprocedure) like '%_jd_vista%'` = `t` |
| 6 | Edge `completa-jj` (ou `rota-jj`, decisão 3), com o sha256 da montagem | versão `-jj1` no ar; canal direto do D3 responde; ciclo traz `prontidao` |
| 7 | Tela `central.html` ligada; nativa com o encaixe; `retomada_nativa.sql` | versão com sufixo no registro |
| 8 | Renato assina a delegação só com **D1 e D3**, nível 24. D4 a D8 ficam fora | `jd_prontidao` dos dois sem faltas |
| 9 | `ligar.sql` | ver o aceite |

**Aceite no HML, ainda por provar:** passkey real no tablet; pedido sem janela abre uma vez e aciona uma vez; veto suspende; **reduzir limite com a janela aberta; ordem no teto do dia sai sozinha depois que libera**; revogar fecha tudo.

**Parar:** qualquer `f`, versão diferente da esperada, ordem acionada duas vezes, disparo acima do limite ou D3 sem resposta.

**Volta:** `desligar.sql` (fecha só as janelas da Joana; quem trabalha termina) → tela em `data-ligado="0"` → nativa sem o encaixe → Edge da mesma montagem sem `-jj1`, **nunca a v2.13** → `retomada_nativa_volta.sql` → `janelas_delegadas_volta.sql`, sem janela aberta. Se `joana_operacional` for trocada no meio, a volta recusa: desfazer primeiro a peça mais nova.

## 4. Dependências fora do alcance desta rotina
| O quê | Com quem |
|---|---|
| Texto da nota 29 e do parecer SVAK8V9G, para confirmar a numeração I1–I8 e o B-1 | D5 e D3 |
| **C1–C5** do parecer I-2 `1983ea2`: não lidas; **nenhuma foi avaliada aqui** | D3, D4 |
| Referência privada `06eb917b7f0fef9abefe84b533dd7e9db3b26551`: não acessada; vale a auditoria do D3 citada na ordem | D3 |
| `bf70796`, `01a09cb`, funções `-jj1` e sha256 delas | D1 com acesso ao `solutions-tests` |
| Estado do HML e créditos extras | Renato |

## 5. Decisões do titular
1. **Corrigir o B-1 antes de ligar?** Recomendo sim. O B1-12 aparece no uso normal, sem ninguém reduzir nada. Se sim, o D4 aplica a proposta e o D3 audita.
2. **"Por janela" deve continuar renovando até o teto do dia?** Recomendo manter e usar `dia` para limitar o total.
3. **`completa-jj` ou `rota-jj`?** A `completa-jj` depende da aprovação da `01a09cb`; sem ela, só a `rota-jj`.
4. **D3: 2 ou 6 por janela** na delegação. A tela sugere 2; o campo pode ser alterado antes de assinar.
5. **Reduzir limite pela tela ou pela conversa:** aceitar por enquanto só a rota do painel, ou pedir o botão ao D7.

## 6. Como repetir
`git fetch origin '+refs/heads/*:refs/remotes/origin/*'` e `bash preflight-janelas-joana/testes/rodar.sh <saída>`: menos de 2 min, PostgreSQL 16 descartável e Node 22.

| Saída em `evidencias/` | Resultado |
|---|---|
| `b1-atual.txt` | 12/12 (efeito de hoje reproduzido) |
| `b1-proposta.txt` | 12/12 |
| `lacunas.txt` | 5/5 (LC-01 em três níveis, LC-02, LC-03) |
| `d4-proposta-1.txt`, `-2`, `-3` | 43 + 32 + 14 = 89, 0 falhas |

Simulados: modelo, disparo, relógio e passkey. **Não repetidos:** painel (PN), tela do D7 e regressão da r7. A proposta não toca neles, mas a rodada final do passo 1 tem de incluí-los.
