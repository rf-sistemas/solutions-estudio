# D4 · DEV102 (terceira missão) · item 3 — Proposta consolidada v16

**Base:** `51e61a1` do D1. **Entrega:** `v16/mcp-estudio-v16.patch` (65 linhas, só `index.ts`) + `sql/d4_fila_classificada.sql`
+ `sql/d4_central_seguro.sql` + `mcp/central-fila.ts`, `fila/`, `coordenacao/`. Nada aplicado, nada implantado.

## O que o patch faz em `index.ts`
1. `VERSAO = "mcp-estudio v2.8 (v16 candidata, D1 v15 + D4)"`.
2. Porta `centralD4(op, p)` para `pts_central_d4` (mesmo `rpc` da porta `central`).
3. M-4: troca a leitura `leitura("abertas")` por `centralD4("abertas_chave", {para, tarefa, tipo, texto})`; `conferirDuplicata` do D1 não muda.
4. `ordem_emitir`: emite por `emitir_unico` levando `conhecidas` do M-4; classes de controle seguem por `central("emitir")`.
5. Registra `central_fila`, `central_proximo_passo` (painel protegido + situação + retomáveis), `central_retomaveis`, `ordem_retomar_pendente`.

## Garantias testadas (`testes/v16.sh`, contra um arquivo do 51e61a1, nunca no ramo do D1)
V-1 aplica limpo · V-2 sintaxe TS válida · V-3 imports existem · V-4 roteamento, janela-leitura, protecao-dados e protecao-atividade
idênticos byte a byte · V-5 M-4 do D1 com as duas leituras · V-6 `conhecidas` exata aceita, errada recusada · V-7 classificação igual
com e sem a proteção do D3 · V-8 leituras do D1 e do D4 coexistem e nenhuma escreve.

## Ordem de aplicação no HML (depende do Renato)
`pts_hml_joana_v2.sql` (falta no ORDEM.txt, O-1) → `pts_hml_v15_leitura_mcp.sql` (D1) → `d4_fila_classificada.sql` → `d4_central_seguro.sql`
→ MCP v16. Volta: `drop function` das 3 funções do D4 (X-4, F-S4) + volta da v15 do D1.
