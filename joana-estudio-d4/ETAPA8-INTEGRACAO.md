# Etapa 8 · integração D4 (v5) — delta sobre 9835cf8

Demanda nº 20, aprovada pelo Renato. Guia: D6 `39ef4ca` (`aprovacao-visual/demandas/INTEGRACAO-D4-D7.md`, contrato C-2
`sol.aprovacoes-visuais/1`). INT-1: parecer do D5 sobre a SOL v14 (solutions-tests `claude/d5-auditoria-sol-v14-27e5e70`).
Nada foi aplicado, implantado, publicado ou ativado. Motor Claude, chaves e controles de custo **sem mudança** (guarda, wrapper e
contrato `estudio_joana/4` do Motor intocados).

## O que mudou

| Item | Onde | O que faz |
|---|---|---|
| 1. INT-1 | `adaptador/canal-joana-d4.mjs` | O `hash`/`hash_marcada` do D6 é conferido contra o **SHA-256 dos bytes** (critério do D6 desde a etapa 6). O critério antigo (texto do data URL) agora dá 409. Hash que não confere com os bytes continua 409, e nada sobe. |
| 2. C-2 | `sql/d4_joana_estudio.sql`, `rota/aprovacoes.ts` | `POST/GET /estudio/v1/aprovacoes` e `GET /estudio/v1/aprovacoes/chave`. Tabela `aprovacoes_visuais` só de inserção (update, delete e truncate barrados), com cadeia SHA-256 e `publicacao_autorizada` sempre falso. Recibo ECDSA P-256 assinado pela chave do servidor (injetada; no real, do cofre). As 6 regras do guia §3.1 estão implementadas. |
| 3. Uma conversa por demanda | adaptador, `nucleo/cliente-estudio.mjs`, rota, SQL `registrar` | `enviar({…, demanda, revisao})` → um pedido por demanda visual (`demanda_visual` + `revisao_visual`). A mesma demanda vinda de outro aparelho cai no mesmo pedido; de outra pessoa, 409. Sem `demanda`, o comportamento é o de antes. |
| 4. Validação pelo servidor e controle do Maestro | SQL `aprovacao_preparar/gravar`, `guarda_maestro_visual`, `vincular`, `_sincronizar`; `mcp/joana-estudio.ts` | O banco confere de novo, sob trava: quem decide, papel, sequência, anterior, hora, hash = SHA-256(canônico) e canônico = evento. Decide só quem tem acesso dono/coordenacao **e** é revisor visual (cadastro com a passkey do Renato, `incluir_revisor`). O Maestro só encaminha demanda visual com aprovação deste conteúdo: sem aprovação 428, outro conteúdo ou revogada 409. A recusa acontece antes de criar a tarefa no PTS. Uma tarefa que só cita o protocolo não se liga. |
| Eventos (§3.3) | SQL | Cada decisão com protocolo entra no pedido: `aprovacao_visual` (autor `servidor`, com o hash do recibo) e `pedido_correcao` → `correcao_solicitada`. A Joana as vê na caixa. |
| 5. Teste integrado | `testes/integrado-d6-d7.test.mjs` | Usa o código real do D6 39ef4ca (fluxo dos 8 passos, `conferirRecibo`, `conferirHistoricoLocal`, `integridade-anexos`), do D7 280c991 (`paineis/estudio-joana.js`, a volta) e do D8 4cc3f05 (o encaixe, a ida) no Chromium. Tudo roda sobre o D4 v5 e o Postgres 16. O código é lido com `git show`, sem cópia; o blob é conferido. |

## Diferença em relação ao guia (decisão do D4)

A guarda é `guarda_maestro_visual(projeto, revisao, demanda, hash)`: a **revisão** entra na chave. O D6 numera DV-001… dentro de cada
revisão. Só com `(projeto, demanda)`, a aprovação da DV-001 de uma revisão liberaria a DV-001 de outra (o teste I02 mostrou isso).
Para o D6: no `enviar`, mandar `revisao` junto com `demanda`. No recibo, `por` é o **id do login** (uuid), porque quem decide vem do JWT.
O `por` do histórico local tem de ser esse id. Com o INT-1 corrigido, o D6 pode voltar a mandar o campo `hash` nos anexos (§3.4 item 2).

## Para ligar (decisão do Renato; nada disto foi feito)

1. Aplicar o SQL v5. A volta continua sendo `07-volta-completa.sql`.
2. Incluir o revisor visual pela tela de assinatura (opção "Revisor visual").
3. Criar no cofre da função a chave do C-2 (`C2_CHAVE_PRIVADA_JWK`, JWK P-256) e passá-la à rota com `criarAssinadorDeJwk`.
   É credencial nova; sem ela, `POST /aprovacoes` responde 503 e nada é gravado.

## Testes

`bash joana-estudio-d4/testes/rodar.sh` (3 bancos) e `testes/mutacoes.sh` (controles C00, C01 e C02 vivos). As saídas estão em `evidencias/`.
