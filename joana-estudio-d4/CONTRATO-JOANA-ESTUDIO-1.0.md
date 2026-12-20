# Contrato de integração `estudio.joana/1` · versão 1.0.0 (item 7)

Para: **D8** (desenvolvimento integral, `claude/d8-estudio-integral` @0ccaff0), **D6** (aprovação visual, `claude/d6-aprovacao-visual` @4820b1a) e **D7** (painéis, `claude/d7-paineis-estudio` @57d6a35).
De: D4. Nada destes ramos foi alterado. Este contrato descreve o que o canal Joana oferece e o que cada um precisa fazer do seu lado. **A interface do D8 não foi desenvolvida aqui.**

## 1. Rota HTTP (servidor do Estúdio) — `rota/estudio-joana.ts`

O solicitante é **sempre** o login da sessão (o servidor confere o token). Corpo com campo fora da lista é recusado (422). Nenhuma rota chega ao Motor.

| Método e caminho | Corpo (lista fechada) | Resposta |
|---|---|---|
| `POST /estudio/v1/pedidos` | `{pedido_id, projeto, texto}` | `201 {protocolo, demanda, situacao, ja_existia:false}` · `200 {…, ja_existia:true[, provavel_duplicata, aviso]}` · `409` pedido_id com outro conteúdo · `403/404/409/422` |
| `GET /estudio/v1/pedidos?projeto=` | — | `200 {pedidos:[{protocolo, projeto, demanda, criado_em, situacao}]}` (só os do próprio login) |
| `GET /estudio/v1/pedidos/{protocolo}?desde=N` | — | `200 {protocolo, demanda, projeto, situacao, motor_autorizado, tarefas[], eventos[]}` (só o solicitante) |
| `POST /estudio/v1/pedidos/{protocolo}/mensagens` | `{idem, texto}` | `201` · `200 {ja_existia:true}` (mesmo idem, ou o mesmo texto há menos de 2 min) · `409` idem com outro texto |
| `POST /estudio/v1/pedidos/{protocolo}/correcoes` | `{idem, texto}` | igual a mensagens; `409` se ainda não houve entrega |

Formatos: `pedido_id` = `ped-` + 24 hex (o mesmo `novoPedidoId()` da SOL v10) · `idem` = `msg-`/`cor-` + 24 hex · `protocolo` = `DEM-AAAAMMDD-XXXXXXXX` (determinístico pelo `pedido_id`).
Falha do banco = `503` "tente de novo (o mesmo pedido não duplica)".

### Situação (derivada só dos eventos)
`recebido` → `aguardando_joana` (mensagem do solicitante) → `em_conversa` (Joana respondeu) → `encaminhado` (tarefa PTS ligada) → `em_execucao` → `impedido` | `entregue` → `correcao_solicitada` → … → `entregue`.

### Eventos (`eventos[]`, projeção fechada)
`{seq, tipo, autor, por, texto, em, ordem?, fase?, tarefa?, commit?}`. Tipos: `pedido`, `mensagem_solicitante`, `resposta_joana`, `encaminhado`, `andamento`, `entrega`, `impedimento`, `correcao_solicitada`, `motor_autorizado`, `motor_recusado`. Autores: `solicitante`, `joana`, `maestro`, `revisor`, `renato`, `sistema`.
Nunca vêm: texto da ordem, selo, sessão do agente, segredo. Use `desde = último seq` para buscar só o novo (sugestão: a cada 15 s, como o `acompanharSol` da v10).

## 2. Cliente para a tela — `nucleo/cliente-estudio.mjs`

```js
import { criarCliente, escolherCanal } from "./cliente-estudio.mjs";
const cli = criarCliente({ chamar, guarda: { ler, pôr }, aleatorio: (n) => crypto.getRandomValues(new Uint8Array(n)) });
await cli.retomar(projeto);                         // ao abrir a tela: reenvia o pendente com o MESMO pedido_id
const r = await cli.enviarPedido({ projeto, texto }); // r.protocolo; r.pendente=true se a rede caiu (o texto fica guardado)
await cli.enviarMensagem(protocolo, texto); await cli.pedirCorrecao(protocolo, texto); await cli.acompanhar(protocolo, desde);
```
Chaves de memória usadas: `joana_pendente:<projeto>`, `joana_ultimo:<projeto>`, `joana_mensagem:<protocolo>`, `joana_correcao:<protocolo>` (não colidem com `sol_*` da v10 nem `sol_paineis_v1:*` do D7).

## 3. D8 — o que muda na tela (proposta; a tela é do D8)

| Hoje (ec0bc55) | Proposta |
|---|---|
| "Automático" manda ao Motor pago | `escolherCanal({ia, projeto, motorAutorizado})`: Automático e Joana → **canal Joana**; Motor só com escolha explícita **e** protocolo autorizado pelo Renato; SOL segue pelo PTS |
| Opção Joana desligada | Joana ligada: "o pedido vira demanda com protocolo; a Joana responde quando a sessão dela rodar" |
| Sem protocolo visível | Mostrar `DEM-…` assim que `enviarPedido` responder |

Mapeamento para os estados do `fluxo-core.js` do D8:

| `situacao` / evento | Estado do D8 |
|---|---|
| `recebido`, `aguardando_joana` | `enviada` |
| `em_conversa` | `em_analise` |
| `encaminhado` | `pronta_para_ordem` (sem ordem ainda) |
| `andamento` com `fase:"emitida"` | `ordem_emitida` |
| `em_execucao` | `em_execucao` |
| `impedido` | `impedida` |
| `entregue` | `entregue` → `em_revisao` (D3) |
| `correcao_solicitada` (autor `revisor`) | `correcao_solicitada` vinda do D3 |
| `correcao_solicitada` (autor `solicitante`) | `correcao_solicitada` vinda do teste humano |

`pedirCorrecao(u, id, nota)` do D8 → `POST …/correcoes`. `registrarTeste` → `POST …/mensagens` com `[TESTE HUMANO] …`. **Aprovar e publicar não passam por este canal** (continuam com o Renato e a passkey presa ao commit).

## 4. D6 — aprovação visual

| Evento do D6 (`sol.aprovacao-visual/1`) | Chamada no canal Joana |
|---|---|
| `decisao: solicitar_ajustes` | `pedirCorrecao(protocolo, nota + " · imagem " + envio.hash_marcada)` |
| `decisao: rejeitar` | `pedirCorrecao(protocolo, "rejeitada: " + nota)` |
| `decisao: aprovar` | `enviarMensagem(protocolo, "[TESTE HUMANO] aprovado visualmente · versão " + versao + " · " + hash_versao)` — **nunca** aprova nem publica |
| `envio` (PNG marcado) | o arquivo fica no D6; no canal vai só `hash_marcada` e a referência (anexo real depende de armazenamento, ver PRIMEIRA-UTILIZACAO-REAL.md) |
| entrega nova (`evento entrega`, `ordem`, `commit` quando houver) | gatilho para `importarVersao(papel:"proposta")` |

## 5. D7 — painéis

A conversa do canal Joana pode morar num painel do D7 (iframe), com mensagens no mesmo molde do D6:
- do canal para o painel: `{origem:"sol-d4-joana", formato:"estudio.joana/1", tipo:"situacao"|"evento"|"protocolo", dados}`;
- do painel para o canal: `{destino:"sol-d4-joana", tipo:"abrir", protocolo}` e `{tipo:"pessoa"}` (o D7 passa a pessoa autenticada).
Regras: origem **fixa** nos dois lados (nada de `"*"`, pendência (a) do D6); tamanho mínimo recomendado 360×300; o componente do D7 não recria nós, então o texto em digitação e o pendente sobrevivem a redimensionar.

## 6. Joana (MCP) — opcional, `mcp/joana-estudio.ts`

Sem mudar o MCP, a Joana já trabalha com `demandas` (origem `estudio`), `demanda_detalhe`, `comentar_demanda`, `pts_criar_tarefa(demanda)` e `ordem_emitir`. Com o patch de 2 linhas (`mcp/integracao-mcp.patch`, aplica sobre a 51e61a1 **e** sobre a v16 sem alterá-la) ganha: `estudio_caixa` (novidades com cursor), `estudio_pedido` (conversa + Maestro) e `estudio_responder` (resposta idempotente).

## 7. Garantias testadas (ver `evidencias/`)
Protocolo único por `pedido_id`; mesmo pedido após recarregar, segundo toque, rede caída ou 12 envios simultâneos = 1 demanda; outro conteúdo no mesmo `pedido_id` = 409; só o solicitante lê e escreve; Motor pago bloqueado até o Renato autorizar aquele protocolo com passkey; cadeia SHA-256 só de inserção; navegador não acessa as tabelas nem a função.
