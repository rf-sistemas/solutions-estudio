# Primeira utilização ASSISTIDA pelo Renato — roteiro mínimo, limitações e dependências (2ª missão, itens 2 e 8)

> **SUBSTITUÍDO na 3ª missão** por `pacote-1a-utilizacao/ROTEIRO.md`. Atenção: o §0.2 abaixo ("`ANTHROPIC_API_KEY` ausente") NÃO basta —
> o Motor lê também o cofre (I-1 do D3 0281c11). Mantido só como histórico.

Escopo da primeira vez: **um solicitante (o próprio Renato), projeto `teste`, um pedido pequeno, Motor pago fora**. Cada passo diz quem faz,
o que conferir e como voltar. Nada disso foi feito por esta entrega: sem implantação, alteração real, credencial nova, ativação ou despesa.

## 0. Antes de ligar qualquer tela (condição A-11 do D5)
| # | Quem | Ação | Conferir |
|---|---|---|---|
| 0.1 | Renato | Decidir qual linha vai ao ar: SOL v11 (`main` 418354e) ou v10 (ec0bc55) | — |
| 0.2 | Renato | Aplicar a guarda do Motor da linha escolhida: `git apply joana-estudio-d4/motor/estudio-motor-guarda-sol-v11.patch` **ou** `…-ec0bc55.patch` (só depois do passo 1, que cria `consumir_motor`) — **ou** confirmar que o Motor está sem chaves (`ANTHROPIC_API_KEY` ausente) | pedido ao Motor sem protocolo → 428 "Motor pago está BLOQUEADO" |
| 0.3 | Renato | Pedir o parecer do D3 sobre este ramo (`claude/d4-joana-estudio-maestro`) | parecer registrado |

## 1. Banco (HML)
| # | Quem | Ação | Conferir | Volta |
|---|---|---|---|---|
| 1.1 | Renato | Aplicar `sql/d4_joana_estudio.sql` | `select public.estudio_joana('conferir_cadeia')` → `ok:true, eventos:0` | `sql/d4_joana_estudio_volta.sql` |
| 1.2 | Renato | Criar o bucket **privado** `estudio-joana` no Storage (sem política pública) | só `service_role` lê/grava | apagar o bucket |

## 2. Servidor e tela
| # | Quem | Ação | Conferir |
|---|---|---|---|
| 2.1 | D8 | Ligar `rota/estudio-joana.ts` numa função do Estúdio (login do Estúdio → `usuario`; `service_role` → `rpc`; Storage `estudio-joana` → `armazem`) | `GET /estudio/v1/pedidos` com a sessão do Renato → 200 |
| 2.2 | D8 | Trocar `CanalJoana.JoanaSimulada` pelo `criarCanalJoanaD4` (contrato §1) e "Automático" → canal Joana (`escolherCanal`) | selo azul "Joana · resposta agendada" |
| 2.3 | Renato | Implantar a função (decisão dele) | — |
| 2.4 | Renato | (opcional) aplicar `mcp/integracao-mcp-v16-5e13325.patch` na v16 do D1 5e13325 (ou `integracao-mcp-v16.patch` em e68da73) quando ela for implantada — ordem completa em `IMPLANTACAO-E-REVERSAO.md` | a Joana lista `estudio_caixa`… |

## 3. O teste assistido (≈ 20 min, com o Renato na tela e a Joana no ChatGPT)
| # | Quem | Ação | Resultado esperado |
|---|---|---|---|
| 3.1 | Renato (tela) | Projeto `teste` → escrever um pedido curto e anexar um print | protocolo `DEM-AAAAMMDD-XXXXXXXX` na conversa; a demanda aparece em `demandas` (origem `estudio`) |
| 3.2 | Renato | Recarregar a página e tocar duas vezes em Enviar; desligar o Wi-Fi, enviar uma 2ª mensagem e religar | **uma** demanda; a mensagem sai da fila quando a rede volta; nenhuma duplicada |
| 3.3 | Renato | No D6, marcar a tela e mandar com um áudio curto | anexo "imagem marcada" + áudio na conversa |
| 3.4 | Joana | `estudio_caixa` → `estudio_pedido` → `estudio_anexo` (vê a imagem) → `estudio_responder` | a resposta aparece **uma vez** na tela do Renato |
| 3.5 | Joana | `estudio_encaminhar` (executor `dev1-claude`, revisor `revisor-auto`) e, com a JANELA/2 aberta pelo Renato, `ordem_emitir` | situação `encaminhado` → `em_execucao` na tela |
| 3.6 | Maestro/D1 | executa ou registra impedimento | a tela mostra impedimento ou entrega com o texto da fase |
| 3.7 | Renato | "Pedir correção" na entrega | a Joana vê a correção na caixa; nova ordem → nova entrega na tela |
| 3.8 | Renato | Encerrar | ver §4 |

**Sem as ferramentas novas da Joana (2.4 não aplicado):** 3.4 = `demandas` + `comentar_demanda`; 3.5 = `pts_criar_tarefa(demanda=N)` **com o protocolo `DEM-…` escrito na descrição** (senão a tarefa não se liga — A-1).

## 4. Conferências de encerramento
```sql
select public.estudio_joana('conferir_cadeia');                                  -- ok:true
select count(*) from public.pedidos where criado_em > '<início do teste>';        -- 0 (nada foi ao Motor pago)
select count(*) from estudio_joana.autorizacoes_motor;                           -- 0 (o Motor não foi autorizado)
select count(*) from estudio_joana.pedidos;                                      -- 1
```
Se algo sair errado: não apagar nada; anotar o protocolo e chamar o D4. Volta completa: `sql/d4_joana_estudio_volta.sql` (as linhas de `demandas` ficam, com o `delete` opcional comentado).

## 5. Limitações reais que continuam
| # | Limitação | Efeito | Mitigação |
|---|---|---|---|
| L1 | A Joana só age quando a sessão dela roda (caminho A, assíncrono) | sem garantia de tempo de resposta | caixa com cursor; despertar depende do disparador da v16 (não aplicado) |
| L2 | O PTS só aceita `teste`, `sol`, `iap` | pedido de outro projeto conversa mas não chega ao Maestro | `estudio_encaminhar` recusa com motivo; decisão do Renato |
| L3 | Ordem precisa de JANELA/2 aberta, login próprio da Joana e `JOANA_ORD_CHAVE` | pedido fica `encaminhado` | regra do Maestro (não tocada) |
| L4 | Hoje só o Renato entra no Estúdio | sem funcionários | `projeto_membros` (contrato §5) quando o D7/D8 criar |
| L5 | Retorno por consulta (sem empurrar) | a tela consulta a cada ~15 s | `desde` |
| L6 | Entrega do Maestro = texto da fase `conclusao` | sem ramo/commit estruturados (o commit do D3 já é) | D1/D8 |
| L7 | Áudio: a Joana lê só a transcrição do navegador | sem transcrição, só a duração | de propósito: nada de transcrição paga |
| L8 | Autorização do Motor confia no servidor que conferiu a passkey | sem a tela do Renato (D8), não há como autorizar | corpo assinado inclui protocolo, projeto, texto, usos, validade e hora |
| L9 | Imagem para a Joana até 4 MB (acima: só metadados) | — | limite do MCP |

## 6. Dependências
| Dependência | De quem | Situação |
|---|---|---|
| Parecer do D3 | D3 | não pedido |
| SQL no HML + bucket privado | Renato | **não aplicado** |
| Rota numa função do Estúdio + adaptador na tela | D8 integra · Renato implanta | **não implantado** |
| Guarda do Motor na linha que for ao ar | Renato | **não aplicado** (patches prontos para 418354e e ec0bc55) |
| Ferramentas da Joana na v16 | Renato decide (após a v16 do D1) | **não aplicado** |
| `pts_hml_joana_v2.sql` no `ORDEM.txt` | D1 | atrasado no repositório |
| `projeto_membros` e logins individuais | D7/D8 · Renato | não existe |
