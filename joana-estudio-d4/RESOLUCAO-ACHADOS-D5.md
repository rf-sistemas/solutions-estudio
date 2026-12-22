# Resolução dos achados do D5 (parecer @a6a8300 sobre c047563) · Demanda nº 20 · 2ª missão · D4

Contraprovas: `testes/contraprovas.test.mjs` (K01–K15) repete **os mesmos cenários** L01–L15 da suíte do D5 com o comportamento corrigido.
A suíte do D5 rodada sobre este commit (`evidencias/saida-lacunas-d5-sobre-v2.txt`) agora **falha** nos ensaios que registravam o defeito — é a prova de que o comportamento observado mudou.

| # | Sev. | Resolução | Onde | Prova |
|---|---|---|---|---|
| A-11 | ALTO | Guarda do Motor reescrita e **dois** patches: SOL v11 (`main` 418354e, onde nem o `bloqueio_sol.ts` existe) e ec0bc55. Os dois aplicam (`git apply --check`) e só acrescentam 3 linhas. A guarda também barra SOL. **Continua não aplicado**: antes de ligar a tela, o Renato aplica o da linha que for implantada, ou confirma que o Motor está sem chaves (roteiro, passo 0). | `motor/` | G01, G02, K08, K09, ciclo Z01/Z02 |
| A-1 | MÉDIO | Tarefa PTS só se liga ao pedido se for do **mesmo projeto** e citar o **protocolo** (título/descrição), ou se a Joana ligar com `vincular` (mesmo projeto e mesma demanda). Recusa vira aviso `vinculo_recusado` na caixa da Joana, invisível ao solicitante. Uma tarefa pertence a um pedido só. `estudio_encaminhar` cria a tarefa já com o protocolo. A conferência dentro do `pts_criar_tarefa` é do D1 (não alterado). | `sql/` `_sincronizar`, op `vincular`; `mcp/` | K01, N04, M02 |
| A-2 | MÉDIO | Autorização **individual** (protocolo + projeto + SHA-256 do texto exato), **limitada** (1–3 usos, 1–24 h, revogável) e **rastreável** (cada uso = evento `motor_uso` na cadeia; uso repetido pelo mesmo `uso` não consome). Corpo assinado `ESTUDIO-MOTOR-AUTORIZA/2` inclui usos, validade e hora (≤ 10 min). | `sql/` ops `autorizar_motor`, `consumir_motor`, `revogar_motor` | B12, N01, N02, K08, K10 |
| A-3 | MÉDIO | Caminho `autorizacao_motor:"explicita"` **removido**: sem protocolo, nunca (428). | `motor/guarda-motor.ts` | G01, K09 |
| A-4 | MÉDIO | `pedido_id` que caiu em "provável duplicata" vira **apelido** do protocolo para sempre. | tabela `pedido_apelidos` | K04, K05 |
| A-7 | MÉDIO | Cada evento guarda a **hora de origem** (`demanda_eventos.quando`, `ordem_atividade.em`, `tarefas.criado_em`, `eventos.gravado_em`), que entra no hash da cadeia; linha do tempo por hora de origem; situação por precedência (fluxo vence conversa). | `sql/` `origem_em`, `_situacao` | K12, N08, Z01 |
| A-12 | MÉDIO | Patch do MCP refeito para a **candidata v16 do D1 (e68da73)**; aplica (`--check`); a v16 do D4 (1e0fdff) segue intocada. | `mcp/integracao-mcp-v16.patch` | G02 |
| A-13 | MÉDIO | Contrato 2.0 alinhado ao D6 **e94c52e** (origem fixa já adotada pelo D6, T30) e ao pacote `sol.aprovacao-visual/1`: imagem marcada e áudio entram no canal Joana como **anexos** (`deMensagemD6`). O canal Joana não usa `postMessage`. Se o D6 integra é decisão da coordenação; o adaptador funciona com ou sem ele. | `adaptador/`, contrato §2 | A03, Z01 |
| A-6 | BAIXO | DDL fixada no contrato: `projeto_membros(projeto text, pessoa uuid, papel text)`; **papel conferido por ação**; tabela fora do contrato = 503 controlado. | `_membro`; contrato §5 | B15, K03, N09 |
| A-5 | BAIXO | Pertencer ao projeto conferido em **toda** operação do solicitante (conversa, mensagem, correção, anexo, meus pedidos, upload). | `_membro` | K02, N09 |
| A-8 | BAIXO | **Fila** de pendentes por projeto no aparelho; `pendentes(projeto)` para a tela avisar; `retomar` envia todos; formato antigo migrado. | `nucleo/cliente-estudio.mjs` | C08, C09, K11 |
| A-9 | BAIXO | Duplicata por texto **normalizado** (espaços); mensagem igual < 2 min volta com aviso e `confirmar`; reenviar com `repetir:true` passa. | `_norm`; cliente | K06, K07, N10, C10 |
| A-14 | BAIXO | Campo `trabalho` (`AGD-AAAAMMDD-NNNN` do D8) ligado um-para-um ao protocolo, no pedido ou depois (`/trabalho`). | `sql/`, rota, adaptador | N06, A03 |
| A-10 | BAIXO | `desde` inválido = **422** no banco (qualquer chamador) e na rota. | `_desde` | K15, R02 |
| A-15 | BAIXO | Mutações numa **cópia temporária** da pasta e em Postgres próprio (porta 55630); `rodar.sh` só escreve em `evidencias/` com `D4_EVIDENCIAS=1`. | `testes/` | — |
| A-16 | BAIXO | Caixa sincroniza **só pedidos com novidade** desde a marca (10 min de sobreposição); recusas do Motor: no máximo 1 evento por minuto. | `_sincronizar_novidades` | N03, N07, K10 |

## Fora do alcance do D4 (registrado, não alterado)
- `pts_criar_tarefa` (D1) continua aceitando `demanda` de outro projeto; o efeito no Estúdio está neutralizado pelo vínculo (A-1).
- `pts_hml_joana_v2.sql` segue fora do `supabase/ORDEM.txt` (D1).
- SOL v11 (`main` 418354e) foi montada sobre a v9 e **não contém a v10 do D1 (ec0bc55)**: o `estudio-motor` do `main` não tem o `bloqueio_sol.ts` (K4K2A3) e "Automático" segue indo ao Motor pago, inclusive para SOL. A guarda do D4 cobre os dois casos quando aplicada; a ordem de publicação v10/v11 é decisão do Renato com D1/D7.
- Parecer do D3 sobre esta entrega: não pedido.
