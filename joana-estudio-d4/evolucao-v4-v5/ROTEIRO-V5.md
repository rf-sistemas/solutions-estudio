# Evolução segura do canal v4 (implantado) para a v5.1/v5.2/v5.3/v5.4/v5.5 — D4 · Demanda nº 20

Nada aqui foi aplicado. Tudo foi ensaiado só no Postgres 16 descartável (`testes/conferencia-4040970.test.mjs`, V01–V04).
A v4 implantada (`9835cf8`, SQL sha256 `604090d1…a95be0`) **não é alterada** por este roteiro até o passo 1, e o passo 4 a devolve.

## O que a v5.1 muda em relação à v4, e por que não quebra nada

| Ponto | v4 implantada | v5.1 |
|---|---|---|
| Contrato do canal | `estudio_joana/4` | `estudio_joana/4` (igual) + `aprovacoes: estudio_joana.aprovacoes/1`. A guarda do Motor implantada continua aceitando. |
| Tabelas da v4 | — | Nenhuma linha muda. Só colunas novas, vazias: `pedidos.demanda_visual`, `pedidos.revisao_visual`, `encaminhamentos.aprovacao`. |
| Tabelas novas | — | `revisores_visuais`, `aprovacoes_visuais` (vazias, só de inserção) |
| Rota e tela da v4 | — | Continuam funcionando sobre o SQL v5.1 (teste V02 roda a rota da v4 de `9835cf8` contra o banco evoluído) |
| Resposta da Joana (CV-2) | qualquer login do MCP grava como Joana | só o login de papel `joana` em `mcp_acessos`. **Conferir no passo 0 que ele existe.** |
| Recebimento (v5.2) | — | tabelas `recebimento` e `reservas_encaminhamento` com **carga inicial** na aplicação: mensagem já respondida = respondida, sem resposta = pendente, aviso antigo = tratada. Nenhuma linha da v4 muda (teste R09). Ver `../RECEBIMENTO-AUTOMATICO.md` |
| Integração v0.2 do D1 (v5.3) | — | colunas `recebimento.confirmado_em`/`confirmacao`, tipo de evento `recebimento_confirmado`, `_confirmar_pelos_eventos` (só LÊ `prova_eventos`, se existir) e o monitor `public.estudio_joana_monitor` com o papel sem login `estudio_monitor_leitura`. A volta v5→v4 apaga as funções e mantém colunas e papel. Ver `../INTEGRACAO-RECEBIMENTO-V02.md` |
| Sessões e recuperação (v5.4) | — | tabela `sessoes_saida` (vazia; caixa de saída das sessões manuais para o D1) e colunas `recebimento.recuperacoes`/`recuperado_em` (0/vazio). A volta v5→v4 tira o gatilho `_sessao_protegida` e mantém tabela e colunas. Ver `../V54-SESSOES-E-RECUPERACAO.md` |
| Ajuste da Joana (v5.5) | — | tabela `anexos_mensagens` (carga com os vínculos já existentes) e coluna `recebimento.confirmacao_origem` (vazia). A porta passa a aceitar a Joana integral do D1 só com a trava dela. A volta v5→v4 tira as 3 funções novas e mantém tabela e coluna. Ver `../V55-AJUSTE-JOANA.md` |
| Permissões (I-1) | porta só do service_role | idem + sequências e privilégios padrão cobertos + conferência que **aborta** a aplicação se sobrar permissão |

## Passos

| # | Quem | Passo | Conferir | Volta |
|---|---|---|---|---|
| 0 | Renato | `00-conferir-antes-v5.sql` (só SELECT). Anotar os números de pedidos e eventos. | v4 presente; cadeia ok; **≥ 1 login ativo com papel `joana`** (senão parar: as respostas dela sumiriam da conversa) | — |
| 1 | Renato | `psql -1 -v ON_ERROR_STOP=1 -f ../sql/d4_joana_estudio.sql`, em **uma transação**. Se a conferência I-1 do fim falhar, nada é aplicado. | sem erro | passo 4 |
| 2 | Renato | `02-conferir-depois-v5.sql` (só SELECT) | contrato `estudio_joana/4`; C-2 presente; cadeia ok; pedidos e eventos iguais ao passo 0; só o service_role executa | passo 4 |
| 3 | D8 | Rota v5.1 (`../rota/estudio-joana.ts` + `aprovacoes.ts`) **sem** a chave do C-2. Patch do MCP (`../mcp/integracao-mcp-v16-5e13325.patch`, agora com `loginMcp: uid`), só se a coordenação decidir. | tudo como na v4; `POST /estudio/v1/aprovacoes` → 503 (nada gravado) | voltar a rota da v4 (ela funciona sobre a v5.1) |
| 4 | Renato | **Volta**: `psql -1 -v ON_ERROR_STOP=1 -f ../sql/d4_joana_estudio_volta_v5_para_v4.sql` | `versao` → só `estudio_joana/4`; pedidos e eventos iguais | reaplicar o passo 1 |

O ligamento do C-2 (revisores visuais e a chave `C2_CHAVE_PRIVADA_JWK`) continua sendo o passo 8 do `../pacote-1a-utilizacao/ROTEIRO.md`,
decisão do Renato. Sem implantação, credencial nova ou despesa nesta entrega.
