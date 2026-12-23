# Recebimento automático da Joana · canal D4 v5.2 — pacote de integração (contrato `estudio_joana.recebimento/1`)

> **v5.3:** o recebimento automático v0.2 do D1 foi localizado (f3e6a01, ramo `claude/d1-eventos-estudio`) e integrado como está.
> Ver `INTEGRACAO-RECEBIMENTO-V02.md` (confirmação técnica, monitor do D5 e validação da trava ENTREGA do D1).

Demanda nº 20 · D4 · ordem "ROBUSTEZ DA COMUNICAÇÃO JOANA × SOLUTIONS". Ramo isolado `claude/d4-recebimento-joana`
(base `fe1f0a3`, v5.1). Nada aplicado, implantado, publicado ou ativado. Sem credencial nova, sem despesa, sem merge. Dados fictícios.

## Situação do recebimento v0.2 do D1

O "recebimento automático v0.2" do D1 **não está em nenhum repositório autorizado** (procurado em `solutions-estudio` e
`solutions-tests`, todos os ramos). Do D1 existem só o disparador de ORDENS (`joana-disparador` 0.2/0.3) e uma proposta em texto.
Por isso o D4 entrega o lado do canal pronto e um **recebedor de referência** que o v0.2 pode usar como está ou imitar:
ele só precisa chamar 4 operações com o login MCP próprio da Joana. Nada do D1, D7 ou D8 foi alterado.

## Os 6 pontos

| # | Ponto | Onde já existia (v5.1) | O que a v5.2 acrescenta | Prova |
|---|---|---|---|---|
| 1 | Sem resposta duplicada em reentregas | `idem` por resposta (mesmo idem = mesma resposta) | `responder` com `responde_a = evento`: a linha da mensagem é travada; já respondida = 200 `ja_respondida` com a 1ª resposta, **mesmo com outro texto e outro idem**; tratada = 409. O item traz `idem_resposta` fixo por mensagem | R03 (inclui corrida de 2 psql), R05, R08, R10 · mutações S108, S117, S118, S121, S122, J61–J63 |
| 2 | Histórico e contexto da conversa | eventos só de inserção, em cadeia SHA-256 | cada item entrega o `pedido` (projeto, demanda, solicitante, demanda visual, tarefas) e o `contexto` (últimas 30 falas, com as respostas) | R04 |
| 3 | Recebidas, respondidas e pendentes | caixa incremental (`caixa_joana`) | tabela `estudio_joana.recebimento` (uma linha por mensagem/aviso, gatilho na gravação do evento) e `recebimento_situacao`: pendentes, recebidas, respondidas, tratadas, reentregues e a lista das abertas. Resposta pelo `comentar_demanda` do D1 (login dela) também marca | R04, R08 · S109, S114–S116 |
| 4 | Recuperação após falha de conexão | cursor da caixa | sem cursor a perder: o item fica **reservado** ao recebedor (`reserva_s`, 30–3600 s); se ele cair, a reserva vence e o item volta (`reentrega: true`, `entregas` conta). Dois recebedores não pegam o mesmo item. O recebedor repete só falha de rede (espera exponencial); queda no meio não marca nada | R01, R02, R05, R10 · S110, S113, J64 |
| 5 | Uma solicitação = uma demanda/ordem | `pedido_id` e apelidos (mesmo pedido = mesmo protocolo); ordem única é do D1 (`conferirDuplicata`, `d4_ordem_unica`) | `reservar_encaminhamento`: só uma tentativa de encaminhar ao Maestro por vez (outra = 409); já encaminhado devolve as tarefas; falha antes de criar solta só a própria reserva; `vincular` apaga a reserva | R07 (duas tentativas simultâneas pelo MCP = 1 tarefa), R10 · S112, S119, S120, J59, J60 |
| 6 | Tempo entre recebimento e resposta | — | `disponivel_em`, `primeira_entrega`, `respondido_em` pela hora do servidor; `recebimento_tempos`: mediana, p90 e máximo até a resposta, mediana até a entrega, pendentes e a pendente mais antiga; por item quando se passa o protocolo | R05, R06 (120 s e 300 s exatos) |

## Operações novas (porta única `public.estudio_joana(op, p)`, só service_role; todas exigem `login_mcp` com papel `joana` — senão 403)

| op | Entrada | Saída |
|---|---|---|
| `recebimento_proximos` | `consumidor` (a-z0-9._-), `limite` 1–50 (10), `reserva_s` 30–3600 (300) | `itens[]`: evento, protocolo, tipo, exige (`resposta`/`tratamento`), situacao, entregas, reentrega, tempos, `idem_resposta`, mensagem, pedido, contexto |
| `responder` (já existia) | + `responde_a` opcional | 201 gravada · 200 `ja_respondida` · 404 fora da caixa do pedido · 422 é aviso · 409 já tratada |
| `recebimento_tratar` | `evento`, `motivo` (3–500), `tarefa` opcional | 201 · 200 `ja_tratada` · 409 já respondida |
| `recebimento_situacao` | `protocolo` opcional | `contagem` + `abertas` |
| `recebimento_tempos` | `protocolo`, `desde` opcionais | `tempos` (+ itens com `ate_entrega_s`/`ate_resposta_s`) |
| `reservar_encaminhamento` | `protocolo`, `chave`, `nova`, `liberar` | `reservado` · `ja_encaminhado` + tarefas · 409 em andamento · `liberado` |

`versao` → `{contrato: "estudio_joana/4", aprovacoes: "estudio_joana.aprovacoes/1", recebimento: "estudio_joana.recebimento/1"}`.
O contrato do canal e a guarda do Motor **não mudam** (Motor Claude e chaves preservados).

## MCP da Joana (`mcp/joana-estudio.ts`)

Novas: `estudio_recebimento`, `estudio_tratar`, `estudio_recebimento_situacao`, `estudio_tempos`. `estudio_responder` aceita
`responde_a` (e então usa o idem da mensagem). `estudio_encaminhar` reserva o encaminhamento depois da guarda do Maestro e solta a
reserva se o PTS falhar.

## Como o recebimento v0.2 do D1 se liga (`recebimento/recebedor-joana.mjs`)

```js
import { criarRecebedor } from "./recebedor-joana.mjs";
const r = criarRecebedor({
  rpc: (op, p) => supabase.rpc("estudio_joana", { op, p }).then((x) => x.data),   // service_role, só no servidor
  loginMcp: UID_DO_LOGIN_DA_JOANA,           // papel 'joana' em mcp_acessos (CV-2)
  consumidor: "d1-recebimento",
  decidir: async (item) => ({ responder: "texto" }) /* ou { tratar: "motivo", tarefa } ou null (adia; volta depois) */,
});
const resumo = await r.rodada();            // { entregues, respondidas, ja_respondidas, tratadas, adiadas, falhas }
```

Regras para o v0.2: rodar a rodada em laço (ou no disparador do D1); nunca guardar cursor; responder sempre com `responde_a` e
`idem_resposta` do item; mensagem que ainda depende de outra pessoa = `null` (volta quando a reserva vence).

## Aplicação (quando a coordenação decidir; nada foi aplicado)

Entra pelo mesmo `evolucao-v4-v5/ROTEIRO-V5.md` (passo 1, `psql -1`). Na aplicação o SQL faz a **carga inicial**: mensagem já seguida
de resposta da Joana = respondida; sem resposta = pendente; aviso antigo = tratada ("anterior ao recebimento/1"). Nenhuma linha da v4 muda
(R09 roda sobre o SQL da v4 `9835cf8`). Volta: `sql/d4_joana_estudio_volta_v5_para_v4.sql` (remove gatilhos e funções da v5.2; as tabelas
ficam, sem perda de dado).

## Mutações

20 novas (S108–S122 menos S111, e J59–J64) + controle C04. S111 (tirar `skip locked`) é **equivalente** hoje: a trava `estudio_joana.marca`
de `_sincronizar_novidades` já serializa os recebedores; o `skip locked` fica como segunda camada e o R10 prova o comportamento.
