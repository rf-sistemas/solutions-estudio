# Proposta de contrato · C-2 — histórico persistente de aprovações, validado pelo servidor e integrado ao D4

Contrato `sol.aprovacoes-visuais/1` · D6 · Demanda nº 20, etapa 8 · 21/12/2026.
**Só proposta e simulação.** Nada foi implantado, nenhum banco foi alterado, nenhuma rota foi criada. A rota e o SQL são do **D4**
(dono do servidor do Estúdio e do canal Joana); a decisão de adotar é da **coordenação** (C-2 do parecer D5). Sem despesas: usa o mesmo
servidor e o mesmo banco do canal Joana.

## 1. O problema (C-2 e o limite do C-3)

Hoje a decisão visual (aprovar, pedir ajuste, aceitar a entrega) fica **só no aparelho** (localStorage/IndexedDB). O Sair do Estúdio apaga,
outro aparelho não vê, e a cadeia local (mesmo SHA-256 com sal, depois do C-3) pode ser refeita do zero por quem tem o aparelho.
Para virar **demanda encaminhada ao desenvolvedor**, a aprovação precisa ser um fato do servidor: quem aprovou, o quê (hash do conteúdo),
em qual versão da tela, quando — sem poder ser trocada depois.

## 2. Regras

1. **Quem decide vem do login**, nunca do corpo (campo `por` no corpo = 422). Sem sessão = 401.
2. **Lista fechada de campos** (`idem, tipo, projeto, revisao, demanda, protocolo, hash_conteudo, versao, nota`); qualquer outro = 422.
3. **C-1 no servidor:** decide só quem tem cadastro com papel `dono` ou `coordenacao` (cadastro individual do D4, `estudio_joana.acessos`)
   **e** está na lista de revisores do projeto. A lista `data-revisores` da página passa a ser só a cópia para a tela; a fonte é o servidor.
4. **Só inserção:** cada decisão é um evento numa cadeia SHA-256 (`anterior` → `hash`); nada é alterado nem apagado (gatilho no banco).
5. **Assinatura do servidor:** cada evento é assinado (ECDSA P-256). O aparelho guarda o **recibo** `{evento, assinatura, kid}` e confere
   com a **chave pública** — sem segredo no aparelho. Recibo mexido, refeito ou de outro servidor não confere.
6. **Idempotente:** `idem = "apv-" + SHA-256(contrato, pessoa, tipo, demanda, hash)[0..24]`. Mesmo `idem` e mesmo conteúdo = 200 com o
   mesmo recibo; mesmo `idem` com outro conteúdo = 409.
7. **Nunca autoriza publicação:** `publicacao_autorizada: false` em todo evento. Aprovar visual não é aprovar merge nem implantação.
8. **Guarda do Maestro (integração D4):** `estudio_encaminhar` (MCP da Joana) e a emissão da ordem só seguem se a **última** decisão da
   demanda no servidor for `aprovacao` (ou `pedido_correcao` da entrega) **do mesmo `hash_conteudo`**. Sem registro = 428; conteúdo
   diferente ou revogado = 409. É a mesma ideia da guarda do Motor (autorização para aquele protocolo e texto exato).

## 3. Rotas (servidor do Estúdio, ao lado de `rota/estudio-joana.ts` do D4)

| Método e caminho | Corpo | Respostas |
|---|---|---|
| `POST /estudio/v1/aprovacoes` | `{idem, tipo, projeto, revisao, demanda, protocolo?, hash_conteudo, versao:{marcada, entregue?}, nota?}` | `201 {recibo}` · `200 {ja_existia, recibo}` · `401` · `403` sem cadastro ou não revisor · `409` idem com outro conteúdo · `422` |
| `GET /estudio/v1/aprovacoes?projeto=&revisao=` | — | `200 {eventos[], cadeia:{ok, eventos}}` (membro do projeto lê) · `403` |
| `GET /estudio/v1/aprovacoes/chave` | — | `200 {kid, chave_publica (JWK)}` (pública; a privada fica no cofre do servidor) |

`tipo`: `aprovacao` (passo 5) · `pedido_correcao` (passo 8, exige `versao.entregue` e `nota`) · `aceite_entrega` (passo 8, exige
`versao.entregue`) · `revogacao` (desfaz uma aprovação antes do encaminhamento).

**Evento** (o que é assinado é o `hash`):
```json
{ "contrato": "sol.aprovacoes-visuais/1", "seq": 12, "tipo": "aprovacao", "por": "renato.couto", "papel": "dono",
  "projeto": "TST", "revisao": "REV-0001", "demanda": "DV-001", "protocolo": "DEM-20261221-1A2B3C4D",
  "hash_conteudo": "sha256:…", "versao": { "marcada": "sha256:…", "entregue": null }, "nota": null,
  "em": "2026-12-21T12:00:00.000Z", "anterior": "sha256:…", "publicacao_autorizada": false, "hash": "sha256:…" }
```
`hash = SHA-256(JSON canônico do evento sem o campo hash)` (chaves em ordem — `DemandasCore.canonico`).
`hash_conteudo` = SHA-256 do conteúdo aprovável da demanda (`DemandasCore.conteudoAprovavel`): versão analisada, observações, orientação,
transcrição e a solicitação organizada. Mudou uma vírgula = outro hash = a aprovação anterior não vale para o Maestro.

## 4. No banco (proposta para o D4 — `c2-aprovacoes-proposta.sql`; ensaiado só num PostgreSQL 16 descartável com `ensaiar-sql-c2.sh`, nunca num banco do projeto)

- Tabela `estudio_joana.aprovacoes_visuais` (só inserção: gatilho recusa `update`/`delete`; sem `grant` ao navegador).
- Função `estudio_joana.registrar_aprovacao(...)` `security definer`, chamada só pela rota com a pessoa da sessão.
- Lista de revisores por projeto: `estudio_joana.revisores_visuais(projeto, pessoa)` (o Renato cadastra, como no cadastro individual).
- Assinatura: chave privada no cofre do servidor (ex.: segredo da função), nunca no banco nem no aparelho; `kid` no evento para trocar de chave.

## 5. Integração com o D4 (canal Joana)

| Passo da etapa 8 | No canal do D4 |
|---|---|
| 4 Joana organiza | `canal.enviar({d6:{pedido}})` → pedido `DEM-…` com imagem marcada, áudio (bytes conferidos, G-10) e transcrição; a Joana responde (`estudio_responder`) |
| 5 Renato aprova | `POST /estudio/v1/aprovacoes` → recibo; o pedido ganha o evento visível `aprovacao_visual` (proposta de tipo novo, texto padronizado) |
| 6 Maestro encaminha | `estudio_encaminhar` passa pela **guarda** do item 2.8; depois `ordem_emitir` como hoje |
| 7 Retorno | eventos `andamento`/`impedimento`/`entrega` (linha `ENTREGA: repo= ramo= commit=`) → `novidades()` → a marcação recebe a nova tela |
| 8 Antes × depois | `pedido_correcao` (vira `correcao_solicitada` no pedido) ou `aceite_entrega` — ambos com recibo |

**Ponto de compatibilidade encontrado (para o D4 avaliar):** o canal (v4 `9835cf8`) abre **uma conversa por pessoa e projeto**; a etapa 8
quer **um pedido por demanda**. O protótipo resolve sem mudar o D4 (separa a chave da conversa pela demanda no `guarda`). Proposta: campo
opcional `conversa` em `enviar()`. E: o canal v4 lê o campo `hash` dos anexos do D6 como o hash antigo (texto do data URL); a etapa 8 não
manda esse campo, e o próprio canal confere os bytes (G-10) — o hash que a etapa 8 guarda.

## 6. No aparelho (D6)

- Guarda o recibo junto da decisão local; `conferirHistoricoLocal()` aponta toda decisão sem recibo válido, de outro conteúdo ou de outra
  pessoa — é o que fecha o limite do C-3 (cadeia local refeita do zero).
- Sem rede: a decisão fica “pendente de registro” e **não** libera o Maestro; nada é encaminhado sem o recibo.
- O Sair do Estúdio pode apagar tudo do aparelho: o histórico continua no servidor (`GET /estudio/v1/aprovacoes`).

## 7. Simulação e testes (este ramo)

`servidor-aprovacoes-simulado.js` faz, em memória, o que a rota faria (WebCrypto, ECDSA P-256 com chave privada não exportável).
`teste/demandas.test.mjs` E8-04, E8-05, E8-06 e E8-07 provam: login manda, lista fechada, C-1 no servidor, idempotência, recibo assinado,
recibo mexido/refeito/de outro servidor recusado, só inserção, guarda do Maestro (428/409) e decisão local forjada apontada.

## 8. Decisões para a coordenação

1. Adotar o C-2 no servidor (sim/não) e quem implementa (proposta: D4 rota e SQL; D6 cliente; D5 auditoria).
2. Lista de revisores por projeto (proposta: só o Renato, cadastrado por ele).
3. Tipo de evento novo no pedido (`aprovacao_visual`) — contrato do D4.
4. Guarda do Maestro obrigatória para demandas visuais (proposta: sim).
