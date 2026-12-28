# Consolidação para a v28: missão (D2), MATERIAL/1 (D4) e orçamento + histórico (D1)

ORD-20261228-8Z2MWN56 · TSK-20261225-WR6XAD · D1. **LABORATÓRIO: nada instalado, ligado, publicado, mesclado ou gasto. O HML não foi lido nem tocado; a mensagem 589 real não foi reprocessada e a MIS-20261227-86F65C não foi reaberta.**
Base: `main` 90031dc118d4f6b10cbfd4a84992c2b3261be135, conferida.

## Manifesto
| Pacote | Origem | O que mudou aqui | Parecer |
|---|---|---|---|
| `integridade-missao-d2/` | 45850c7edbf3056d28ee03608bc7c500a01356ac | nada, byte a byte | D3 S6Q9FH78 |
| `material-d4/` e as linhas dele em `docs/acionamento/` | 4584f834e6bed981e0af7d5d04a39f2660f20748 | nada, byte a byte | D3 B2XLMB9A |
| `paineis/estudio-joana-{historico,rapida}.js`, `testes/joana-rapida/` (JNA-001) | 02a80184e1ee34d0b37f629b9ba3f5e07af39cd0 | nada, byte a byte | D3 XJ2Y8ZFL, sem achado |
| `joana-orcamento/` | 02a80184 | **só o C-1** | reprovado em XJ2Y8ZFL; **falta reauditar o delta** |
| `consolidacao-v28/` | novo | conferidor e ensaio de convivência | falta auditar |

Conferir o delta: `git diff 02a80184 HEAD -- joana-orcamento/sql` e `git diff --stat <origem> HEAD -- <pasta>` (vazio nas três linhas sem mudança). Somas: `SHA256SUMS` de cada pasta; a de `joana-orcamento` e a desta usam caminhos a partir da raiz.

**Ficou de fora: registros-reais 782ab71a.** Sem auditoria específica e ultrapassado: o `registros.mjs` dele tem sha256 `a02cfa2d…`, e o da função v21 pública já é outro (`8ae21d84…`), igual ao do ramo posterior `claude/d1-registros-reais-a1-a2-a3`. O da v28 não foi visto por esta rotina. Não sobrescrever: antes de qualquer troca, comparar o sha256 do que está na v28 com esses dois.

**AZSFZ5:** a trava de vínculo não foi alterada. A TSK-20261227-AZSFZ5 não está ligada a nenhuma conversa; se a demanda dela for outra, a adoção será **recusada com esse motivo, sem criar tarefa**. É o esperado (IM-29): não duplicar nem vincular à mão.

## C-1
Com mensagem posterior que a nativa não leu, a retomada só barrava os comandos conhecidos; texto de missão passava. Agora só passa o que com certeza não manda fazer nada. Detalhe e efeito colateral em `joana-orcamento/LEIA-ME.md`.

| Caso, nos três pacotes juntos | Resultado |
|---|---|
| S-01 missão sem mensagem posterior | volta, nasce uma vez (CV-03) |
| S-02 desistência lida pela nativa | não volta, aviso `veto` (CV-04) |
| **S-03 desistência respondida pelo ChatGPT** | sem missão, sem tarefa, `nao_retomada`, aviso `nao_lida` (CV-05) |
| S-04 pedido comum / pergunta simples | não volta / volta (CV-06) |
| "Pode seguir", "Pode fazer", "Aprovo", "Abra a janela do D1" | incluídos (OR-14) |

Contraprova: com o SQL reprovado, no mesmo banco, **só** a S-03 falha, e nascem uma missão e uma tarefa (`evidencias/contraprova-c1.txt`). Os cenários S foram montados pela descrição da nota 62: o arquivo do parecer está no `solutions-tests`, fora desta rotina.

## Testes refeitos
| Suíte | Resultado |
|---|---|
| Convivência (`rodar.sh convivencia`) | 6 de 6 |
| Suítes originais no banco com os três: orçamento, missão, MATERIAL/1 | 15 de 15, 32 de 32, 19 de 19 |
| MATERIAL/1: junção com o D2 e ferramenta | 14 de 14 |
| Orçamento sozinho; defeitos plantados no SQL dele | 15 de 15; 24 de 24 |
| Suítes antigas do D1, sem e com o orçamento | 35 ok e as mesmas 8 falhas antigas nos dois lados |
| Painel em Chromium | 59 de 59 |

Não refeitos, por não haver mudança: defeitos plantados do D2 (61), do D4 (36 + 7) e do painel (7).

## Preflight já feito pela Joana (28/12, texto da ordem; não verificado por mim)
- Edge v28, `ezbr_sha256` f60998e647107e0774da77e567d3bd900808488d6bcd1de98da17089991e43b3. O encaixe do D2 casou 8 âncoras, uma vez cada, e compila.
- `missao.mjs` 5c8f7aeef27817815691313f1f5dbc97cd8543c0b2802e6fdd41be4355da6e8d → 946e4420eeea2fe6d8428ad7ddfea4a6e83af5b1e5ec27dda73941d4fd3f2d8d
- `encaminhar.mjs` 30682242760a4b007534a7047142715c250f64701ae2c02f2c6cab0374434b16 → 6dff634cce3d406eb866b33cb1e56622bc1dccc1a75dd9753610b1ad02345043
- HML: D2 5/5, D4 15/15, orçamento 4/4 funções existentes, nenhum instalado. A v28 tem o motivo `teto diário` e o `atender.mjs` o repassa.

## Checklist no HML (só com parecer do D3 e autorização do Renato; cada passo tem volta)
As seis ordens de instalação dão o mesmo banco (CV-01). Esta facilita a conferência:
1. Guardar a função v28 inteira e a saída de `consolidacao-v28/sql/conferir.sql`. Algum `PARAR` = não seguir. Conferir que não há missão ativa: a 86F65C continua parada.
2. **MATERIAL/1**: `material-d4/integracao/conferir.sql` = 15 → `material-d4/sql/material.sql` → de novo 15, com 2 encaixes, modo `desligado`.
3. **Missão, banco**: `integridade-missao-d2/sql/conferir.sql` sem `PARAR` → `instalar.sql`. Nasce desligado. A partir daqui o conferidor do MATERIAL/1 diz **13** e o do D2 diz **11**: é esperado (CV-02).
4. **Orçamento**: `joana-orcamento/sql/conferir.sql` (4 funções) → `instalar.sql`. **Não tem chave: vale assim que instala.** A 589 fica como está.
5. `consolidacao-v28/sql/conferir.sql`: quatro `instalado = true`, `material modo = desligado`, `missao_integridade = false`; tetos iguais aos do passo 1.
6. **Função**: `integridade-missao-d2/funcao/encaixar.mjs` sobre a v28; os dois sha256 têm de ser os de cima. Publicar.
7. **Painel**: os dois arquivos de `paineis/`. Rotinas do D1 e do D2 e o texto do D3 antes de tirar o MATERIAL/1 de `desligado`.
8. Ligar um de cada vez: `integridade-missao-d2/sql/ligar.sql`; depois `material-d4/sql/modo.sql` com `avisar` e, só após observar, `exigir`.

**Desligar na hora:** `integridade-missao-d2/sql/desligar.sql` e `modo=desligado`. O orçamento só se desliga com a volta.

**Voltar**, na ordem inversa:
1. desligar os dois;
2. função v28 guardada e painel anterior;
3. `joana-orcamento/sql/volta.sql`: antes, ver quem espera (`chamadas.orc_desde` preenchido e sem `concluida_em`), porque essas mensagens voltam à recuperação antiga, que as devolve ao ChatGPT;
4. `integridade-missao-d2/sql/volta.sql`: para sozinha se houver missão ativa que dependa dela;
5. `material-d4/sql/material_volta.sql`;
6. `conferir.sql` tem de repetir a saída do passo 1.

Em banco sem uso, as voltas devolvem funções, permissões, colunas, regras, gatilhos e configuração idênticos (CV-01). Com uso, vetos, adoções, avisos e notas já gravados ficam: são trilha.

## O que NÃO está provado
1. **Função v28 real.** A bancada usa a v21 pública com âncoras da v28. Nenhum hash da v28 foi refeito aqui.
2. **Missão real.** `joana_missao`, `_missao_vetada` e `missao_criar_etapa` são substitutos do D2. Nos testes CV a missão é registrada direto na porta do banco depois da trava, não pelo modelo.
3. **HML**: nenhuma leitura. Função diferente da esperada faz o instalador parar.
4. **Encaminhamento desligado** (`encaminhar = false`): a proteção de mensagem não lida não atua, como antes do C-1. Supõe que, desligado, a função real não registra missão. Conferir na v28.
5. Deno, `pg_net`, `pg_cron`, Realtime, modelo e sessões reais.
6. O parecer completo do D3 e os scripts dele: não acessíveis daqui.
