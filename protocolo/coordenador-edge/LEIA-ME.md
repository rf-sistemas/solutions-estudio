# Coordenador do D4 como Edge Function (D1, ORD-20261224-62JH7Y5P, ORD-20261224-A8VZH7ZB e ORD-20261225-PWAXJT89)

**Situação: laboratório.** Nada implantado, aplicado, ligado ou lido no HML. Custo zero, nenhuma credencial nova, D3 não acionado.
Só empacotamento: as regras continuam em `coordenar()` (D4 `25bf7d2`) e em `atender()`/`continuar()` (`57f3741`), copiados byte a byte.
Nenhum arquivo existente do ramo mudou; só esta pasta é nova.

**Duplicidade com o D4:** em 24/12/2026 nenhum ramo do `solutions-estudio` no GitHub tinha este pacote. O último ramo do D4 é
`claude/d4-interromper`, parado em `25bf7d2`. Trabalho não enviado ao GitHub não é visível daqui.

## R-1: o que mudou sobre o `cdd24de` (parecer do D3, ORD-20261224-D078X6G5)

**Defeito:** o preflight respondia `pronto: true` com o canal do D3 desligado ou com o emissor dele vencido. Ele só lia o **tipo** do canal.

| Situação do D3 | Canal desligado (`canais.ativo`) | Emissor vencido, desligado ou ausente | Estado que não dá para verificar |
|---|---|---|---|
| Acionado pela Central | não está pronto | não está pronto | não está pronto |
| Canal segregado (bloqueado na Central) | **pronto**: a Central não usa esse campo | não está pronto | emissor: não está pronto |
| Bloqueado e sem canal direto | não está pronto (já era assim) | não está pronto | não está pronto |

- **Função:** duas linhas em `fonte/preflight.ts`. O motivo vai só para o log (`desligado`, `vencido`, `ausente`, `estado não verificado`), sem nome do emissor nem data.
- **SQL, proposta não aplicada:** `sql/preflight_r1.sql`, depois de `protecao.sql`. Nenhuma leitura que a função já fazia traz a validade do emissor. A peça troca só o corpo de
  `pts_d1_coordenador`, que passa a devolver a situação já calculada: `"d3": {"ativo": true, "emissor": "valido"}`. Validade pelo relógio do banco e com a regra da `pts_api` (sem data = não vence).
- **Pinos** (`md5(prosrc)`): antes `fe6f783b76a3987b9f5da140ab4a9099`, depois `7241e928b56dd045e3051d59e66ab4ae`. Corpo diferente do esperado: a peça e a volta recusam.
- **Volta:** `sql/preflight_r1_volta.sql` devolve o corpo anterior byte a byte. Função nova com SQL antigo responde "não está pronto", nunca o contrário.

**Consequência a decidir (Renato e D3):** é a janela assinada que liga `canais.ativo`. Com o D3 desbloqueado na Central, o preflight só fica pronto com o canal dele ligado, ou seja,
em geral com a janela aberta. Com o D3 no canal segregado, nada muda na instalação.

**Limites:** o texto do parecer (`solutions-tests@767b912`) está fora do alcance da rotina; o trabalho partiu do resumo na ordem. O estado vivo do HML não foi lido. A guarda é só do D3, como a
ordem pede: canal desligado ou emissor vencido de outro agente (por exemplo o D1) ainda não é acusado. O preflight é uma foto: o emissor pode vencer depois dele.

## O que mudou sobre o `7b0186d` (parecer do D3, ORD-20261224-FBS7PX0E)

Motor `57f3741`, coordenador do D4 e Registro `6e2cadf` seguem byte a byte iguais. Mudaram só `fonte/`, `sql/`, `testes/` e `montar.sh` desta pasta.

| Item | Causa | Correção | Prova |
|---|---|---|---|
| E-1 | O Registro fixado traz o D3 bloqueado. Desbloqueado na Central, a auditoria não saía por nenhum dos dois caminhos | `guarda.ts`: a cada chamada, lê a política do D3 na Central. Se ela o desbloqueia **e** cabe nos tetos do Registro (24 h, janela, custo, orçamento), o bloqueio do Registro cede. Só o D3, só esse campo | ED-19 a ED-22 |
| E-2 | Com `d4_acionamento=false`, a rodada ainda criava tarefa e avisava na conversa | O interruptor é conferido na entrada e de novo antes de cada gravação, emissão e acionamento. Sozinho, ele para tudo nesta função | ED-23 |
| E-3 | Cada chamada de fora em `/agenda` fazia uma rodada inteira | `sql/protecao.sql`: a rodada só anda com uma **ficha** que o cron pede no banco, válida uma vez e por 10 min. De fora, a chamada custa uma leitura. Sem credencial nova | ED-24, ED-15 |
| E-4 | O teste da instalação respondia 200 com chave, delegação ou URL erradas | `POST /joana-coordenador/preflight`, também com ficha: não grava, não emite, não aciona | ED-25, ED-26, ED-28 |

**Por que não foi trocado o Registro fixado:** nenhuma versão dele no git desbloqueia o D3, nem a mais nova (`b53edd6`, 22/12). Mudar isso à mão seria editar o
Registro. Quem desbloqueia o D3 continua sendo o Renato, na política da Central. O pacote só deixou de contradizê-la, e segue bloqueado se ela faltar, for
inválida ou passar do teto. Janela assinada, cotas, canal e guardas do banco não mudaram.

E-5 a E-9 não foram tratados, como a ordem manda. **Limite desta entrega:** o arquivo do parecer (`solutions-tests@27a6099`) está fora do alcance da rotina. O
trabalho partiu do resumo do D3 na nota seq 6 da tarefa. A sonda original dele não foi rodada; o E-1 foi reproduzido com o ED-19.

## O que tem aqui

| Caminho | O que é |
|---|---|
| `pacote/` | a função pronta: 23 arquivos, entrada `index.ts`, nenhuma dependência externa (só `node:crypto` e `node:fs`) |
| `fonte/` | o que esta entrega escreveu: `index.ts` (entrada), `portas.ts` (banco, assinatura, `/fire`, passkey), `guarda.ts` (E-1 e E-2), `preflight.ts` (E-4) e `pecas.mjs` |
| `ORIGENS.txt`, `MANIFESTO.txt` | commit de cada arquivo copiado; SHA-256 de cada arquivo do pacote |
| `montar.sh` | refaz o pacote a partir do git; `--conferir` acusa qualquer byte diferente |
| `sql/protecao.sql`, `protecao_volta.sql` | as fichas e a porta `pts_d1_coordenador` (E-2 a E-4), e a volta |
| `sql/preflight_r1.sql`, `preflight_r1_volta.sql` | R-1: a leitura do canal e do emissor do D3, e a volta |
| `sql/agendar.sql`, `agendar_volta.sql` | recuperação a cada 5 min pelo `pg_cron`, e a volta |

`pecas.mjs` troca o carregador do D4, que lia pastas e variáveis montadas por `preparar.sh`, por imports fixos das mesmas peças nos mesmos commits.
O `/fire` e a custódia são os da `pts-hml` (`central.ts` e `custodia.ts`), sem mudança.

## Como é chamado

| Chamada | Quem | O que faz |
|---|---|---|
| `POST /joana-coordenador` | campainha do banco (`d1_ce_campainha`) | `atender()`: trata os eventos novos |
| `POST /joana-coordenador/agenda` | `pg_cron`, a cada 5 min, com ficha | `continuar(…, { agenda: true })`: recuperação |
| `POST /joana-coordenador/preflight` | quem instala, com ficha | confere a instalação; motivos no log da função |

Campainha e agenda usam a mesma vez exclusiva do despachante (`d4_ac_vez`). O corpo nunca é lido, a resposta só traz contagens e o motivo de uma falha vai para o log da função.
Sem segredo, custódia, delegação ou SQL, a função recusa e não emite.

## Provas (saídas em `evidencias/`)

| Prova | Resultado |
|---|---|
| `testes/rodar.sh` no Deno 2.1.4 e no 2.9.10: o pacote num processo próprio, PostgreSQL 16 real, papel `service_role` | 32/32 em cada um |
| `testes/mutacoes.sh`: defeitos plantados no que esta entrega escreveu | 46/46 pegos |
| Casos ED-29 a ED-31 (R-1) contra o pacote `cdd24de` | 3/3 reprovam (`evidencias/antes-cdd24de.txt`) |
| Casos ED-19 e ED-23 a ED-26 contra o pacote `7b0186d` | 5/5 reprovam (`evidencias/antes-7b0186d.txt`) |
| `testes/regressao.sh d4`: os casos do D4 com os módulos do pacote | 55/55 |
| `testes/regressao.sh continuacao`: os da continuação com os módulos do pacote | 22/22 |

| Pedido na ordem | Caso |
|---|---|
| Inicialização; dependências | ED-01; ED-17 |
| Evento, com o ciclo completo e correção | ED-02, ED-03 |
| Recuperação: campainha perdida, processo morto, chamada interrompida, agenda do banco | ED-05, ED-06, ED-07, ED-15 |
| Duplicata, com dois processos ao mesmo tempo | ED-04 |
| Desligado | ED-08 |
| Falha fechada: segredos, banco, custódia, delegação, canal, janela, suspensão, assinatura | ED-09 a ED-13, ED-18 |
| Pacote exato, com o Registro real | ED-14, ED-16 |

Simulados: agentes, D3, a política do piloto, `pg_net`, `pg_cron`, as rotinas (em 127.0.0.1) e, onde o caso não diz "Registro real", o Registro com D4 a D8 ativos.
**Não provado:** o Edge Runtime da própria Supabase, que não roda neste ambiente. O Deno é o real; o `EdgeRuntime.waitUntil` é simulado.

## O que ainda impede o uso no HML

1. **Delegação da Joana (Renato).** `custodia/chaves-ordens.json` do `main` só inclui D1, D2 e D3. Ordem para D4 a D8 é recusada antes de chegar ao banco até ele assinar uma nova (ED-11, ED-16).
2. **Registro de agentes (Renato e D7).** No commit fixado `6e2cadf`, D4 a D8 estão "propostos" e bloqueados. O Registro vai dentro do pacote: mudou, tem de fixar o commit novo em `preparar.sh`, `ORIGENS.txt` e `montar.sh`, remontar e publicar de novo.
3. **SQL ainda não aplicado:** C-8, os passos de `coordenacao-d4/ORDEM-HML.txt` e `continuacao_eventos.sql`.
4. **Auditoria do D3** e autorização do Renato para implantar.

Com D1 e D3 o ciclo anda já com o Registro real, com o D3 bloqueado (ED-14) ou desbloqueado na Central (ED-19), no laboratório.

## Para o D3 olhar

- A função continua publicada **sem exigir JWT**, porque a campainha não leva credencial. De fora, `/agenda` e `/preflight` custam uma leitura e a campainha custa duas, se não houver evento pendente. Evento pendente é tratado uma vez, por quem chamar primeiro. O **volume** de chamadas em si não é limitado aqui: isso é da plataforma.
- Uma chamada de fora pode gastar a ficha que o cron acabou de pedir. A rodada feita é a mesma que o cron faria.
- `registroVigente()` aceita qualquer política da Central dentro dos tetos do Registro, não só os números do piloto (`max_janela` 2). A política viva do HML **não foi lida**.
- O interruptor é conferido imediatamente antes de cada gravação. Uma operação já em curso no banco termina, e um `/fire` já registrado sai.
- A assinatura usa a chave atual da Joana (`JOANA_ORD_CHAVE`), porque a ordem proíbe credencial nova. `autonomia-d4/DISPARADOR-JOANA.md` recomendava uma chave própria para a rotina.
- Com `d1_continuacao` desligada e `d4_acionamento` ligado, `/agenda` faz a rodada, mas responde `executou: false`. O defeito é só de relato, vem de `continuar()` (`57f3741`) e não foi mexido.

## Instalação (futura; cada passo com autorização do Renato)

1. Aplicar o SQL pendente do item 3 e, depois dele, `sql/protecao.sql` e `sql/preflight_r1.sql`. Conferir `select public.pts_d1_continuacao('estado')`: tudo `false`.
2. `bash protocolo/coordenador-edge/montar.sh --conferir`.
3. Publicar **só** o conteúdo de `pacote/` como função `joana-coordenador`, entrada `index.ts`, verificação de JWT desligada. Pela CLI: copiar `pacote/` para `supabase/functions/joana-coordenador/` e `supabase functions deploy joana-coordenador --no-verify-jwt --project-ref <HML>`.
4. Segredos: os que a `pts-hml` e o MCP já usam no mesmo projeto (`JOANA_ORD_CHAVE`, `JOANA_ORD_CHAVE_ID`, `CENTRAL_FIRE_URL_*`, `CENTRAL_FIRE_TOKEN_*`). `SUPABASE_*` vêm da plataforma. Conferir só os nomes.
5. Gravar a `url` da função em `d1_continuacao`, ainda com `"ligado": false`.
6. **Preflight**, com tudo desligado: `select pts_hml.d1_co_pedir('preflight');` e, em até 10 min, um POST em `/joana-coordenador/preflight`.
   - `{"executou":true,"pronto":true}`: seguir.
   - `"pronto":false`: **parar**. Cada motivo está no log da função, em linhas `preflight:`.
   - `503`: falta segredo ou SQL, ver o log. `"executou":false`: faltou a ficha ou ela venceu.
7. Um POST na campainha e outro em `/agenda` têm de responder `200 {"executou":false,"tratados":0}`.
8. Aplicar `sql/agendar.sql`. Não agendar nenhuma outra rodada do D4: o despachante é um só.
9. Ligar na ordem do roteiro de `protocolo/continuacao-eventos/LEIA-ME.md`. Repetir o preflight **depois de mudar a política do D3** e a cada troca de chave, delegação, URL ou token: com o D3 desbloqueado ele passa a exigir a URL e o token do D3.

O preflight confere: SQL presente; chave da Joana, delegação e custódia, assinando e conferindo uma ordem de teste que é descartada na memória; formato, tipo do canal e
repetição de URL e token; endereço da campainha; política e canal do D3; canal do D3 ligado, se a Central o aciona; emissor do D3 dentro da validade. **Não confere** se a URL é da rotina certa nem se o token é aceito: isso só um acionamento real mostra.

**Parar na hora:** `update pts_hml.config set valor = valor || '{"ligado": false}' where chave = 'd4_acionamento';`. Basta esse: campainha e agenda param. Sessão já acionada
continua, e a `pts-hml` e o MCP têm os interruptores deles.
**Volta:** parar na hora; `sql/agendar_volta.sql`; `d1_continuacao = {"ligado": false}`; apagar a função `joana-coordenador`; `sql/protecao_volta.sql`; depois, se for o caso, `continuacao_eventos_volta.sql`. No banco, esta pasta só cria o que `protecao.sql` lista, e a volta remove tudo. Sem essa peça a função recusa toda chamada.

## Como rodar

Node 22, PostgreSQL 16 e Deno (`npm i deno@2.1.4` em pasta fora do repositório; `DENO=/caminho/deno`), a partir da raiz:
`bash protocolo/coordenador-edge/testes/rodar.sh`, `mutacoes.sh`, `regressao.sh d4|continuacao`. `PORTA` separa execuções ao mesmo tempo.
