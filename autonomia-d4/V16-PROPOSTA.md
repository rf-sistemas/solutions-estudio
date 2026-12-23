# D4 · DEV102 (terceira missão) · item 3 — Proposta consolidada v16

**Base:** `51e61a1` do D1. **Entrega:** `v16/mcp-estudio-v16.patch` (73 linhas, só `index.ts`; revisto na 4ª missão) + `sql/d4_fila_classificada.sql`
+ `sql/d4_central_seguro.sql` + `mcp/central-fila.ts`, `fila/`, `coordenacao/`. Nada aplicado, nada implantado.

## O que o patch faz em `index.ts`
1. `VERSAO = "mcp-estudio v2.8 (v16 candidata, D1 v15 + D4)"`.
2. Porta `centralD4(op, p)` para `pts_central_d4` (mesmo `rpc` da porta `central`).
3. M-4: troca a leitura `leitura("abertas")` por `centralD4("abertas_chave", {para, tarefa, tipo, texto})`; `conferirDuplicata` do D1 não muda.
4. `ordem_emitir`: TODA emissão (inclusive controle) por `centralComTravas` → `emitir_unico`, levando `conhecidas` do M-4; o acionamento
   logo depois usa `acionar_seguro` (trava por agente). Nenhuma chamada direta a `central("emitir")` sobra no MCP (H-3, H3-3).
5. Registra `central_fila`, `central_proximo_passo` (histórico INTEIRO da tarefa por `historico_tarefa` e `parecer_autenticado`, H-2/V-5;
   a Joana recebe só o passo derivado), `central_retomaveis`, `ordem_retomar_pendente`.

## Garantias testadas (`testes/v16.sh`, contra um arquivo do 51e61a1, nunca no ramo do D1)
(renomeados P16-* para não confundir com o V-1..V-6 do parecer do D3)
P16-1 aplica limpo · P16-2 sintaxe TS válida · P16-3 imports existem · P16-4 roteamento, janela-leitura, protecao-dados e protecao-atividade
idênticos byte a byte · P16-5 M-4 do D1 com as duas leituras · P16-6 `conhecidas` exata aceita, errada recusada · P16-7 classificação igual
com e sem a proteção do D3 · P16-8 leituras do D1 e do D4 coexistem e nenhuma escreve.

## Ordem de aplicação no HML (depende do Renato)
`pts_hml_joana_v2.sql` (falta no ORDEM.txt, O-1) → `pts_hml_v15_leitura_mcp.sql` (D1) → `d4_fila_classificada.sql` → `d4_central_seguro.sql`
→ (opcional, H-3) `d4_ordem_unica.sql` → MCP v16. Volta: `d4_ordem_unica_volta.sql` (se aplicado) → `d4_volta.sql` (as 4 funções, H-4)
+ volta da v15 do D1.
