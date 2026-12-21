# Resumo automático para a Joana: contrato (D6, 21/12/2026)

Pedido: Joana (Coordenação Geral), via Renato, "MONITORAMENTO OPERACIONAL". O objetivo é que a Joana receba o Resumo e o aviso de conclusão **sem o Renato copiar e encaminhar**.
Situação: **PROPOSTA, NÃO LIGADA**. Nada foi aplicado no banco real nem implantado, e não houve despesa. Ramo isolado `claude/d6-resumo-automatico`. A v17 do D7 e a validação do D5 não foram tocadas. O painel mantém a mesma estrutura visual (4×2, as mesmas situações e os mesmos filtros).

## 1. O que já existe e é reaproveitado (nada duplicado)

| Já existe | Dono | Como é usado aqui |
|---|---|---|
| `pts_hml.alertas` com **chave única** (`alertas_chave_key`); a vigia da Central já grava `impedida:…`, `pendente:…` | Central / D1 | Os eventos do acompanhamento viram **linhas novas nessa mesma tabela** (tipos `dev_*`). Não há tabela nova. A chave única é a trava contra duplicidade. |
| `public.pts_central_avisos(p)` + ferramenta `central_avisos` (B9, ramo `claude/d1-mcp-avisos` 5301294) | D1 | A Joana já lê os avisos por ali. A proposta só acrescenta 4 resumos fixos e um campo `acompanhamento` com dados validados por formato (diff em `sql/` e `mcp/`). |
| `pts_novidades` / `pts_decisoes_pendentes` (MCP da Joana) | D1 | Ficam como estão. |
| MCP Events v0.2 (pg_cron + pg_net, `eventId` determinístico, janela de 24 h; ramo `claude/d1-eventos-estudio` f3e6a01) | D1 | É o caminho de **empurrar** o aviso ao ChatGPT da Joana. Aqui ele aparece só como extensão documentada (§6), sem ensaio. A decisão é do D1, e os atos são do Renato. |
| `central_fila` / `central_proximo_passo` / `travaDuplicidade` (agente + tarefa + finalidade) | D4 | **Toda ordem continua passando por ali.** O acompanhamento nunca emite ordem (`geraOrdem=false`). |
| Regra DS-A6 do Maestro: retrato sem data ou com mais de 10 min = ninguém livre | D1 | É a mesma regra para "disponível": vale por 10 min (`validoAte`), e leitura velha não gera nada. |
| `SESSAO-MANUAL/1` (contrato já entregue ao D1 e ao D4) | D6 | É usado como fonte. **Nenhum contrato novo de sessão.** |
| `ACOMPANHAMENTO-RESUMO/1` (`resumoParaJoana`) | D6 | É o mesmo resumo do painel, agora servido pelo MCP. |

## 2. Consulta automática pelo MCP: `acompanhamento_resumo` (só leitura)

O registro segue a mesma assinatura `reg(nome, desc, schema, fn, escrita)` de `central_avisos` e de `central_fila`. O arquivo é `mcp/acompanhamento.ts`.

Argumentos (todos opcionais):
- `dev`: `^D[1-8]$`;
- `desde`: ISO 8601, que é o `cursor` da resposta anterior;
- `texto`: `true` inclui o texto pronto.

A resposta `ACOMPANHAMENTO-CONSULTA/1` traz:

```
{ formato, lido_em,
  situacoes: {trabalhando, impedido, aguardando, disponivel, sem_info},
  alertas[], conflitos[], desenvolvedores[]   ← os mesmos campos do ACOMPANHAMENTO-RESUMO/1
  mudancas: { estado: ok|leitura_antiga|fonte_com_falha|sem_leitura|simulacao, motivo, eventos[], cursor },
  fontes[], regra, texto?, aviso }
```

- Sem `desde`, a resposta traz as mudanças das últimas 2 h. Com `desde`, traz as mudanças **estritamente depois** do cursor (até 7 dias).
- Quando a leitura não está `ok`, o cursor devolvido é o mesmo que foi recebido, para não pular nada.
- Uma fonte que falha aparece em `fontes` e não derruba a consulta. Se a fonte que falha for a Central ou o Registro do PTS, `mudancas.estado` fica `fonte_com_falha` e não sai nenhum evento.

## 3. Evento de mudança: `ACOMPANHAMENTO-EVENTO/1` (`mudancas.js`)

| tipo | sai quando (só com evidência datada) | alerta à Joana |
|---|---|---|
| `inicio` | a situação é 🟢 trabalhando (ordem da Central em curso ou sessão manual aberta): horário de início | não |
| `conclusao` | conclusão registrada **pelo próprio dev** (fase da Central ou sessão manual `conclusao`): horário da conclusão + entrega | **sim** (`alertar=true`) |
| `impedimento` | a situação é 🔴 impedido: horário do motivo | não |
| `disponivel` | a situação é 🔵 disponível, que só acontece quando uma fonte afirma (sessão concluída com `disponivel=true`, Maestro REAL livre, ou Central ativo + canal ligado + conclusão própria ≤12 h). Vale até `validoAte` (+10 min). | não |

**Chave:** `acomp:<Dn>:<tipo>:<fonte>:<ref>:<instante ISO da evidência>`. Ela é montada só com a evidência, nunca com o horário da leitura. Ler de novo a mesma conclusão dá sempre a mesma chave.

Para o banco, o evento vira uma linha de `pts_hml.alertas` (`paraAlerta`):
- `tipo` = `dev_iniciou|dev_concluiu|dev_impedido|dev_disponivel`;
- `agente` = id da Central só para D1–D3;
- `detalhe` = JSON curto, sem texto livre.

`transicoes(anterior, atual)` lista as passagens de situação, como "D5 🟡→🔵". É só informativo.

## 4. Travas: dado antigo não gera ordem indevida nem duplicada

| | Trava | Onde |
|---|---|---|
| T1 | Leitura com mais de 10 min, ou Central / Registro do PTS com falha → **nenhum evento**, e o cursor não anda | JS + banco (`lido_em`) |
| T2 | Simulação, dado fictício ou Maestro simulado → nenhum evento (`origem` precisa ser `real`) | JS |
| T3 | Evidência antes da janela (2 h) ou antes do cursor → vai para o `historico` com `alertar=false` | JS + banco (evidência fora de [agora − 2 h, agora + 5 min] é recusada) |
| T4 | Evidência no futuro (mais de 5 min) → descartada | JS + banco |
| T5 | Mesma evidência → mesma chave → `ON CONFLICT DO NOTHING` (a resposta diz "repetido") | chave única já existente |
| T6 | "Disponível" vale 10 min (`validoAte`, a mesma regra DS-A6). Depois disso ele não serve para escolher quem recebe ordem. | JS + `valido_ate` no aviso |
| T7 | Evidência atrasada (sessão registrada depois que o cursor andou) entra uma vez: o ciclo relê 30 min antes do cursor, e a T5 impede repetir. A consulta da Joana com `desde` é estrita. | JS |
| T8 | **Nenhum evento cria, muda ou aciona ordem** (`geraOrdem=false`). Para emitir ordem, use `central_fila` com a `travaDuplicidade` do D4. Conflito de demanda ("também com Dx") continua visível no resumo. | JS + banco (nenhum INSERT em ordens) |
| T9 | Ausência de commit ou de atualização **nunca** gera "parado" nem "disponível" | núcleo (regra do Renato) |

## 5. Como ligar (decisão do D1; atos do Renato; nada disso foi feito)

1. **MCP (D1):** copiar `acompanhamento-core.js`, `sessoes/sessoes-manuais.js` e `automatico/mudancas.js` para a pasta da função. Os três se registram em `globalThis`. Depois, em `montar()` do `index.ts`, chamar `registrarAcompanhamento(reg, { painel: (d) => painelProtegido("painel", {dias: d}), resumo, demandas, classes, sessoes }, z, { C, M })`.
2. **Banco (D1 + Renato):** aplicar `sql/acompanhamento-alertas.sql`, que cria a função `pts_hml.acompanhamento_registrar(p jsonb)`, só para service_role, sem tabela nova. Aplicar também a proposta sobre o B9 (`sql/proposta-d1-avisos-acompanhamento.diff` e `mcp/proposta-d1-avisos.diff`).
3. **Ciclo (D1):** a cada 5 min, no mesmo padrão do v0.2 (pg_cron → Edge da Central), chamar `ciclo.rodar({ ler, cursor, registrar: (linhas) => rpc("acompanhamento_registrar", {lido_em, eventos: linhas}), salvarCursor })`. Custo: nenhum serviço novo, só uma chamada a mais no cron que já existe ou que já está proposto.
4. **A Joana lê:** `central_avisos {tipo: "dev_concluiu"}` (ou todos os avisos) e `acompanhamento_resumo {desde: <cursor>}`.

Reversão: `drop function pts_hml.acompanhamento_registrar(jsonb)`, voltar o B9 para o original e remover a ferramenta do `index.ts`. As linhas `dev_*` podem ficar (são só leitura); para apagar, use `delete … where tipo like 'dev\_%'`, mas só se o D1 decidir.

## 6. Aviso empurrado ao ChatGPT da Joana (extensão do MCP Events v0.2; só documentado)

O v0.2 já entrega `solutions.estudio.mensagem` com `eventId` determinístico e janela de 24 h. A extensão proposta faz o seguinte:
- lê `pts_hml.alertas where tipo = 'dev_concluiu' and em > now() − 24 h`;
- monta o evento `solutions.equipe.conclusao` com `eventId = 'evt_acomp_' || assinatura || '_' || alerta.id`, com o mesmo cuidado de idempotência do v0.2;
- o corpo leva só `dev`, `ordem`, `demanda`, `commit` e o resumo fixo.

**Não ensaiado.** Depende do v0.2 estar aplicado (atos do Renato) e da decisão do D1.

Alternativa sem o v0.2: uma tarefa agendada no ChatGPT da Joana chama `acompanhamento_resumo {desde: <último cursor>}` e só fala quando `mudancas.eventos` tem `alertar=true`.

## 7. Provas (só dados fictícios; nada sai da máquina)

- `teste/automatico.test.mjs`: 13 testes (U01–U13), cobrindo eventos, chave, T1–T8, ciclo, ferramenta MCP, avisos e fontes. Resultado: **13/13**.
- `teste/mutacoes-automatico.mjs`: **15/15** mutações mortas. As duas guardas equivalentes estão anotadas no arquivo.
- `sql/ensaiar-sql.sh`: Postgres 16 **descartável**, com o B9 do D1 + a proposta, testes A01–A16. Resultado: **SQL OK 16/16**. Cobre leitura velha, formato, janela, repetição, agente só D1–D3, nada em ordens e texto livre fora do aviso.
- Painel sem regressão: núcleo 32/32, e2e 13/13, mutações 71/71.
