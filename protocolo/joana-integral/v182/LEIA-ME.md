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

## Provas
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
`node --test protocolo/joana-integral/v182/testes/v182.test.mjs` · `node --test protocolo/joana-integral/v182/testes/regressao-v18.test.mjs` · `bash protocolo/joana-integral/v182/testes/sql.sh <worktree com ritmo-central/> <clone com e8b99c1>`
