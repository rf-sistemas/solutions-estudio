# Coordenador do D4 como Edge Function (D1, ORD-20261224-62JH7Y5P)

**Situação: laboratório.** Nada implantado, aplicado, ligado ou lido no HML. Custo zero, nenhuma credencial nova, D3 não acionado.
Só empacotamento: as regras continuam em `coordenar()` (D4 `25bf7d2`) e em `atender()`/`continuar()` (`57f3741`), copiados byte a byte.
Nenhum arquivo existente do ramo mudou; só esta pasta é nova.

**Duplicidade com o D4:** em 24/12/2026 nenhum ramo do `solutions-estudio` no GitHub tinha este pacote. O último ramo do D4 é
`claude/d4-interromper`, parado em `25bf7d2`. Trabalho não enviado ao GitHub não é visível daqui.

## O que tem aqui

| Caminho | O que é |
|---|---|
| `pacote/` | a função pronta: 21 arquivos, entrada `index.ts`, nenhuma dependência externa (só `node:crypto` e `node:fs`) |
| `fonte/` | o que esta entrega escreveu: `index.ts` (entrada), `portas.ts` (banco, assinatura, `/fire`, passkey) e `pecas.mjs` |
| `ORIGENS.txt`, `MANIFESTO.txt` | commit de cada arquivo copiado; SHA-256 de cada arquivo do pacote |
| `montar.sh` | refaz o pacote a partir do git; `--conferir` acusa qualquer byte diferente |
| `sql/agendar.sql`, `agendar_volta.sql` | recuperação a cada 5 min pelo `pg_cron`, e a volta |

`pecas.mjs` troca o carregador do D4, que lia pastas e variáveis montadas por `preparar.sh`, por imports fixos das mesmas peças nos mesmos commits.
O `/fire` e a custódia são os da `pts-hml` (`central.ts` e `custodia.ts`), sem mudança.

## Como é chamado

| Chamada | Quem | O que faz |
|---|---|---|
| `POST /joana-coordenador` | campainha do banco (`d1_ce_campainha`) | `atender()`: trata os eventos novos |
| `POST /joana-coordenador/agenda` | `pg_cron`, a cada 5 min | `continuar(…, { agenda: true })`: recuperação |

As duas usam a mesma vez exclusiva do despachante (`d4_ac_vez`). O corpo nunca é lido, a resposta só traz contagens e o motivo de uma falha vai para o log da função.
Sem segredo, custódia, delegação ou SQL, a função recusa e não emite.

## Provas (saídas em `evidencias/`)

| Prova | Resultado |
|---|---|
| `testes/rodar.sh` no Deno 2.1.4 e no 2.9.10: o pacote num processo próprio, PostgreSQL 16 real, papel `service_role` | 18/18 em cada um |
| `testes/mutacoes.sh`: defeitos plantados no que esta entrega escreveu | 14/14 pegos |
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

Simulados: agentes, D3, `pg_net`, `pg_cron`, as rotinas (em 127.0.0.1) e, fora do ED-14, o Registro com D4 a D8 ativos.
**Não provado:** o Edge Runtime da própria Supabase, que não roda neste ambiente. O Deno é o real; o `EdgeRuntime.waitUntil` é simulado.

## O que ainda impede o uso no HML

1. **Delegação da Joana (Renato).** `custodia/chaves-ordens.json` do `main` só inclui D1, D2 e D3. Ordem para D4 a D8 é recusada antes de chegar ao banco até ele assinar uma nova (ED-11, ED-16).
2. **Registro de agentes (Renato e D7).** No commit fixado `6e2cadf`, D4 a D8 estão "propostos" e bloqueados. O Registro vai dentro do pacote: mudou, tem de fixar o commit novo em `preparar.sh`, `ORIGENS.txt` e `montar.sh`, remontar e publicar de novo.
3. **SQL ainda não aplicado:** C-8, os passos de `coordenacao-d4/ORDEM-HML.txt` e `continuacao_eventos.sql`.
4. **Auditoria do D3** e autorização do Renato para implantar.

Com D1 e D3 o ciclo anda já com o Registro real (ED-14, no laboratório).

## Para o D3 olhar

- A função precisa ser publicada **sem exigir JWT**, porque a campainha não leva credencial. Qualquer um pode chamar os dois endereços. Isso não escolhe nem autoriza ordem, mas `/agenda` faz uma rodada a cada chamada. É o mesmo modelo do `central/ciclo` da `pts-hml`.
- A assinatura usa a chave atual da Joana (`JOANA_ORD_CHAVE`), porque a ordem proíbe credencial nova. `autonomia-d4/DISPARADOR-JOANA.md` recomendava uma chave própria para a rotina.
- Com `d1_continuacao` desligada, `/agenda` faz a rodada, mas responde `executou: false`. O defeito é só de relato, vem de `continuar()` (`57f3741`) e não foi mexido. Para parar tudo, o interruptor é `d4_acionamento`.

## Instalação (futura; cada passo com autorização do Renato)

1. Aplicar o SQL pendente do item 3. Conferir `select public.pts_d1_continuacao('estado')`: tudo `false`.
2. `bash protocolo/coordenador-edge/montar.sh --conferir`.
3. Publicar **só** o conteúdo de `pacote/` como função `joana-coordenador`, entrada `index.ts`, verificação de JWT desligada. Pela CLI: copiar `pacote/` para `supabase/functions/joana-coordenador/` e `supabase functions deploy joana-coordenador --no-verify-jwt --project-ref <HML>`.
4. Segredos: os que a `pts-hml` e o MCP já usam no mesmo projeto (`JOANA_ORD_CHAVE`, `JOANA_ORD_CHAVE_ID`, `CENTRAL_FIRE_URL_*`, `CENTRAL_FIRE_TOKEN_*`). `SUPABASE_*` vêm da plataforma. Conferir só os nomes.
5. Com tudo desligado, um POST em cada endereço tem de responder `200 {"executou":false,"tratados":0}`. `503` = falta segredo ou SQL: parar.
6. Gravar a `url` da função em `d1_continuacao`, ainda com `"ligado": false`. Aplicar `sql/agendar.sql`. Não agendar nenhuma outra rodada do D4: o despachante é um só.
7. Ligar na ordem do roteiro de `protocolo/continuacao-eventos/LEIA-ME.md`.

**Parar na hora:** `d4_acionamento = {"ligado": false}` para campainha e agenda.
**Volta:** `sql/agendar_volta.sql`; `d1_continuacao = {"ligado": false}`; apagar a função `joana-coordenador`; depois, se for o caso, `continuacao_eventos_volta.sql`. O pacote não cria tabela nem função no banco.

## Como rodar

Node 22, PostgreSQL 16 e Deno (`npm i deno@2.1.4` em pasta fora do repositório; `DENO=/caminho/deno`), a partir da raiz:
`bash protocolo/coordenador-edge/testes/rodar.sh`, `mutacoes.sh`, `regressao.sh d4|continuacao`. `PORTA` separa execuções ao mesmo tempo.
