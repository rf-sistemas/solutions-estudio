# D2 no Solutions Estúdio — ordem de ativação

Nada disto foi feito. Cada passo depende do anterior. Sem despesa nova: a rotina usa o plano Claude já contratado, com teto de 12 acionamentos por dia.

| # | Quem | O quê | Como conferir |
|---|---|---|---|
| 1 | D3 | Auditar este ramo | parecer APROVADO no commit |
| 2 | Renato | Autorizar a mescla no `main` e a instalação em HML, desligada | mensagem dele citando o commit |
| 2b | Coordenação | Decidir entre D2 e D8. A v24 e o isolamento já estão no ar (27/12, 12h55) | função no ar = v24; "pacote do D8 instalado" `false` |
| 2c | D2 | Conferir que nenhuma missão do D1 mudou o banco desde 27/12 14h | `sql/conferir.sql` → 15 iguais; menos que isso, parar e refazer a base |
| 3 | D2 (sessão assistida) | `sql/conferir.sql` → 15 iguais; `sql/d2_integracao.sql`; `conferir.sql` de novo → 15 do D2 no lugar | "coluna executor" `true`, "pedidos ao D2" `false` |
| 4 | D2 (sessão assistida) | `node funcao/encaixar.mjs <função em uso> <pasta nova>` e publicar a `joana-integral-tst` | um pedido comum ao D1 segue igual; "Encaminhe ao D2:" responde que ainda não está ligado |
| 5 | Renato | `credencial-d2.html` (não usar o botão "Entregar credencial" de `atividade.html`). Guardar: `PTS_D2_TOKEN` e `PTS_D2_HMAC` no GitHub (ambiente **ponte**); `PTS_HMAC_D2_HML` no Supabase; mandar ao D2 só a parte pública | nada de segredo em chat |
| 6 | Renato | Criar a rotina do D2 (`docs/acionamento/d2-rotina.md`, Configuração) com as duas `PONTE_D2_ROTINA_*`; gravar o endereço e o token do gatilho no Supabase: `CENTRAL_FIRE_URL_DESENVOLVEDOR_2` e `CENTRAL_FIRE_TOKEN_DESENVOLVEDOR_2` | prontidão "rotina": certo |
| 7 | D2 → Renato mescla | `ponte/v2/chaves/d2-rotina.json` = parte pública + `"pedido_cifrado_obrigatorio": true, "ativa": true` | prontidão "ponte": certo |
| 8 | D2 (sessão assistida), com autorização | `set d2.token_sha256 = '<token_sha256 da parte pública>';` + `sql/ligar.sql` | emissor ativo, bloqueado `false` |
| 9 | Renato (passkey) | Nova delegação de janelas incluindo o D2, **mantendo D1 e D3** como estão | "delegação inclui o D2": `true` |
| 10 | Renato | Prova real, no projeto teste: `Encaminhe ao D2: crie uma prévia HTML simples de um relógio, só em laboratório.` | D2 entrega → D3 audita → a Joana Nativa avisa na conversa, sem ninguém no meio |

**Parar na hora:** `sql/desligar.sql`. **Voltar tudo:** desligar → republicar a v24 do D1 → `sql/d2_integracao_volta.sql` (recusa se já houver pedido do D2 na trilha; nesse caso, desligado basta). Isso vem **antes** de voltar a missão ou os limites do D1.
**Validade:** a credencial do D2 vence em 90 dias.
