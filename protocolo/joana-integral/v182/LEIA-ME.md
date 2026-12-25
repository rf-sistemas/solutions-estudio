# Joana nativa v1.8.2 — estado operacional real antes do modelo (D1, 25/12/2026, TSK-20261225-DKWANV)

LABORATÓRIO. Nada implantado, sem despesa. Base: a v1.8.1 **implantada** (`joana-integral-tst` v9 → `824ca80`, conferido no HML) — este ramo parte dela.

## O que estava errado (conferido no HML, só leitura)
1. **Ordem ≠ tarefa.** A Joana nativa só lia o painel do Maestro (tarefas TSK). A ordem da Central (ORD) e a fase não chegavam ao modelo. Pergunta real DEM-20261222-P13X34WJ seq 144 → resposta seq 145 com a TSK do painel, sem a ordem `ORD-20261225-85V8U8X5`.
2. **Caminho rápido sem ferramentas.** `joana_memoria.config ferramentas = false`: o `atender` tira as ferramentas, mas as instruções mandavam "use consultar_maestro / buscar_memoria". Daí o "posso consultar?".
3. **Diretriz do Renato invisível.** O contexto só leva memória **aprovada**. A determinação de autonomia de hoje (#107, global, 15:01) está **pendente** — só aparecia como contagem.

## Correção
| Peça | O que faz |
|---|---|
| `joana_integral_v1_8_2_estado.sql` (novo, aditivo) | `public.joana_integral_estado({protocolo, seq})`, só `service_role`, só leitura. Identidade e projeto vêm do **pedido no banco**. Para o titular: ordem em curso por desenvolvedor com última fase do agente, 2 últimas concluídas, janela, abertas de 48 h, contagem das antigas e propostas de memória **pendentes** do escopo (global, projeto, demanda). Para outro solicitante: `autorizado = false`, nada da Central. Lê pela mesma porta da Joana do ChatGPT (`joana_operacional`, e8b99c1, já no HML). Volta: `…_volta.sql`. |
| `funcao/nucleo.mjs` | Lê o estado **em paralelo** com contexto e painel, **antes** do modelo, e põe a seção ESTADO OPERACIONAL DA CENTRAL antes do painel (ORD, estado, fase, horário da Bahia, fonte). Seção de PROPOSTAS PENDENTES com #id, data e PENDENTE. Sem ferramentas: instruções sem nenhuma menção a ferramenta. Resposta que pede autorização para **leitura** é refeita uma vez (ação continua pedindo confirmação). Aviso quando a conversa bate no limite de 30. |
| `funcao/atender.mjs` | Passa ao núcleo se há ferramentas. |
| `funcao/index.ts` | Registra `estado` e `refeita` no log. |

Sem a função do banco, a v1.8.2 responde como a v1.8.1, com o aviso "estado indisponível" (JN-09).

## r2 — correção de M-1 e M-2 (ORD-20261225-A6992TN3)
Parecer do D3 na ORD-20261225-88HV5US6 (APTO para HML, dois achados médios). Base: `6eaef1c`, importada sem alteração no commit anterior deste ramo; o delta é só o commit seguinte.

| Achado | Causa | Correção |
|---|---|---|
| **M-1** ordem recente aberta some sem aviso | O SQL filtrava as 48 h **depois** da 1ª página de `joana_operacional` (vencida, id): com 40+ antigas na frente, a recente nem chegava. O núcleo cortava de novo em 8, das mais antigas, sem dizer. | O SQL lê as abertas de 48 h direto de `pts_hml.ordens` (corte de tempo antes do limite de 40), vigentes e mais novas primeiro, com `abertas_recentes_total` e `abertas_recentes_vigentes`. O texto mostra 8 e, se algo ficou de fora, diz "LISTA DE ABERTAS INCOMPLETA: 8 de N". Sem o total: "POSSIVELMENTE INCOMPLETA". |
| **M-2** ordem em curso vencida aparece como atual | `em_curso` não trazia a validade. | `em_curso` traz `expira_em` e `vencida`. O texto diz "ORDEM VENCIDA … (venceu em …) · fase real registrada: …"; a vigente segue "ORDEM ATUAL … · válida até …"; sem o dado, "validade não informada". Vale também com `ferramentas = false`. A instrução diz que fase e validade são coisas diferentes. |

**Sem mudança:** assinatura e permissões da função (só `service_role`), filtro do titular, só leitura, projeção sem texto de ordem, memória pendente como dado, volta SQL, `index.ts`, `imagens.mjs`. A versão no log passa a `1.8.2-r2`.

**Compatibilidade:** Edge r2 com o SQL de `6eaef1c` funciona e avisa que faltam o total e a validade; Edge de `6eaef1c` com o SQL r2 ignora os campos novos. O SQL r2 também PARA se faltar `pts_hml._joana_nome` (vem no mesmo arquivo de `joana_operacional`). Reversão: a mesma `…_volta.sql` e a entrada anterior.

**Provas:** `saidas/v182.txt` 14/14 (JN-10..14 novos), `saidas/sql.txt` 10/10 (SQ-06..09 novos, PG16 descartável), `saidas/regressao-v18.txt` 12/12, `saidas/contraprovas-r2.txt` 9/9 (o código de `6eaef1c` e sete mutações fazem os testes novos falhar). As provas com dados reais (PR-01..06) não foram repetidas: o repositório privado e o HML estão fora desta ordem.

**Limite conhecido:** "recente" continua sendo 48 h; as mais antigas seguem só como contagem.

## Provas da v1.8.2 original (6eaef1c)
- `saidas/v182.txt`: JN-01..09 **9/9** (ordem ≠ tarefa; diretriz pendente rotulada; caminho rápido sem ferramentas; não titular; leitura antes do modelo; refazer pedido de leitura; detector; conversa truncada; sem a função).
- `saidas/regressao-v18.txt`: a suíte da v1.8.1 contra o núcleo novo, **12/12**.
- `saidas/sql.txt`: SQ-01..05 **5/5** sobre a Central real da bancada + `joana_operacional` de e8b99c1. Titular recebe a ordem atual, a fase e as pendentes do escopo. Outro solicitante não recebe nada. Só `service_role`. Só leitura. Volta.
- Dados reais (privado, `solutions-tests` `claude/d1-canal-direto`, `homologacao/od016/joana-nativa-v182-20261225/d1/`): PR-01..06 **6/6** com a pergunta real seq 144. O pedido da v1.8.2 traz `ORD-20261225-85V8U8X5` em execução (fase às 14:57) e a #107 PENDENTE; o da v1.8.1 não trazia.

## Implantar (só com autorização do Renato) e voltar
1. Banco: `joana_integral_v1_8_2_estado.sql` (PARA se faltar `joana_operacional` ou a base da Joana).
2. Função `joana-integral-tst`: a entrada passa a importar `protocolo/joana-integral/v182/funcao/index.ts` **fixada no commit deste ramo** (igual à v1.8.1, que importa 824ca80). `ferramentas` pode continuar `false`.
3. Aceite: repetir no Solutions a pergunta de DEM-20261222-P13X34WJ. Esperado, sem pergunta intermediária: ordem e fase da Central e a diretriz #107 como PENDENTE, com fonte e horário. O log mostra `estado: "titular"`.

**Volta:** reimplantar a entrada da v1.8.1 (import de `824ca80`, `protocolo/joana-integral/v18/funcao/index.ts`) e rodar `joana_integral_v1_8_2_estado_volta.sql`.

## Reproduzir
`node --test protocolo/joana-integral/v182/testes/v182.test.mjs` · `node --test protocolo/joana-integral/v182/testes/regressao-v18.test.mjs` · `bash protocolo/joana-integral/v182/testes/sql.sh <worktree com ritmo-central/> <clone com e8b99c1>` · `bash protocolo/joana-integral/v182/testes/contraprovas.sh <o mesmo worktree> <clone com e8b99c1 e 6eaef1c>`
