# D4 · DEV102 (quarta missão) · item 9 — Matriz H-1..H-6 e V-1..V-6 do parecer D3 (solutions-tests 0316ba8)

Objeto auditado pelo D3: `8abf33b`. Esta matriz responde sobre o commit desta entrega (ver LEIA-ME). Reproduzir: `bash autonomia-d4/testes/rodar.sh`
(saída completa em `evidencias/saida-rodar-4a-missao.txt`). "Contraprova" = o mesmo teste com a correção retirada mostra o defeito.

| Item | Achado | Correção | Onde | Testes | Contraprova | Situação |
|---|---|---|---|---|---|---|
| H-1 | A-1 MÉDIO: ordens diferentes do mesmo agente escapam da trava | trava por agente (`central-acionamento:<agente>`, a do gatilho, reentrante) em `emitir_unico`, `acionar_retomada` e no novo `acionar_seguro`; reserva de 2 min no adiamento | `sql/d4_central_seguro.sql` | X-5a, X-5b, X-5c, X-5d (duas sessões reais, sem fixture) | X-5a', X-5b', X-5c' (proposta sem a trava = 8abf33b: `true true 2`) | **resolvido** |
| H-2 | A-2: histórico cortado em 3 dias/200 linhas; ciclo longo reexecuta e zera rodadas | `historico_tarefa` (tarefa inteira, texto inteiro, marca `completo`); `proximoPasso` falha fechado sem a marca da mesma tarefa; laço e v16 usam a leitura por tarefa | SQL + `coordenacao/proximo-passo.mjs`, `laco.mjs`, `mcp/central-fila.ts`, patch v16 | H2-7, H2-15, H2-30 (MAX_RODADAS mantido), H2-T (>1.000 ordens), H2-1, M-3, L-1, MUT-15 | em cada H2-N: o painel de 3 dias volta a `1-emitir-d1`, rodada 1 (o S-2 do D3) | **resolvido** |
| H-3 | A-8: `pts_central('emitir')` aberto em outras rotas | v16: TODA emissão do MCP por `centralComTravas` (inclusive controle) e acionamento por `acionar_seguro`; gatilho OPCIONAL `d4_ordem_unica` fecha painel/agente/RPC no insert (exceção: ordem assinada pelo Renato, que fica visível como duplicada) | patch v16, `mcp/central-fila.ts`, `sql/d4_ordem_unica.sql` | H3-1 (5 rotas), H3-2 (M-4 exato passa), H3-3 (inventário: 3 chamadas em 51e61a1), H3-X (rota crua concorrente: 201 + recusa), M-4 | H3-1 sem o gatilho: agente e RPC duplicam (201) | **resolvido** (gatilho é decisão do Renato) |
| H-4 | A-6: cabeçalho da volta sem `d4_finalidade` | cabeçalhos com as 4 funções; `sql/d4_volta.sql`; volta do gatilho à parte (2 drops) | `sql/*.sql` | H4-1 (cabeçalhos = arquivo = 4), H4-2 (aplica 2× e volta: funções e gatilhos idênticos), X-4, F-S4 | H4-3 (seguindo os cabeçalhos ao pé da letra, sem sobra) | **resolvido** |
| H-5 | Ensaio no HML sem fixture | roteiro pronto (abaixo); os testes sem fixture X-5, H3-X, E-1..E-3, CD-*, V5-2 antecipam o comportamento | — | — | — | **depende do Renato** (autorização e janela) |
| H-6 | APROVADO só leva ao Renato | `consequencia_automatica: false` em todo `fim-aprovado`; nenhum caminho age sobre APROVADO | `proximo-passo.mjs` | H6-1, C-2, V5-2 | — | **resolvido** |
| V-1 | ENTREGA com repo/ramo/sha40 | `lerEntrega`; sem a linha → `entrega-sem-vinculo` (decisão) | `proximo-passo.mjs` | V1-1, K-2, MUT-21 | formato antigo "ENTREGA: commit abc123" recusado | **resolvido** |
| V-2 | auditar copia os 3 campos e cita a execução | texto da ordem: `AUDITAR ENTREGA: repo=… ramo=… commit=… execucao=ORD-…` | `proximo-passo.mjs` | K-2, V1-1, C-2, H2-* | — | **resolvido** |
| V-3 | cabeçalho do parecer | `lerParecerVinculado` exige ordem, commit, parecer=repo@sha40/caminho, sha256 | `proximo-passo.mjs`, `testes/apoio/vinculo.mjs` | V4-1 | só o prefixo "PARECER: APROVADO" → `parecer-divergente` | **resolvido** |
| V-4 | ordem = própria; commit = o da V-2 = entrega mais recente | três conferências; divergência → `pedir_decisao` ("nenhum parecer aprova entrega diferente da auditada") | `proximo-passo.mjs` | V4-1 (o S-3 do D3 reproduzido), MUT-16/17/18 | cenário S-3: antes `fim-aprovado`, agora decisão | **resolvido** |
| V-5 | só vale pelo `d3_direto` Ed25519 | `parecer_autenticado` lê `d3_registros` do D1 (`d3_registro_vale` + corpo = conclusão); modo estrito por padrão; transição explícita (`aceitarSemEd25519`) até o T3 | SQL + `proximo-passo.mjs`, `laco.mjs` | V5-1, V5-2 (SQL real do D1 @a8c8798), CD-2, L-1, MUT-19 | caminho antigo (HMAC) e registro em quarentena → não autenticado | **resolvido no código**; no HML depende de T1–T3 do canal direto |
| V-6 | D3 não audita código próprio | porta de autoria (git: autor/committer/sessão Claude do D3); conflito ou dúvida → decisão; sem porta → "conferir" | `coordenacao/autoria.mjs`, `proximo-passo.mjs` | V6-1, V6-2 (git real), MUT-20 | entrega com commit da sessão do D3 → `conflito-de-interesse` | **resolvido** (lista de sessões do D3 a confirmar pelo Renato) |

Baixos do parecer: **A-4** resolvido (sem atalho `renato.couto` na retomada; S-4 agora recusa; C-4). **A-5** resolvido (sem política = bloqueado nos
dois lados). **A-9** sem objeto: `abrir` recusa quando já há janela aberta, então há no máximo uma. **O-2** (`recusada` na `_fase`) é da Central (D1).

## Roteiro H-5 (ensaio no HML, sem fixture — só com autorização do Renato)
1. Aplicar `d4_fila_classificada.sql` + `d4_central_seguro.sql` (e, se decidido, `d4_ordem_unica.sql`); implantar o MCP v16.
2. Renato abre JANELA/2 só com `dev1-claude` (≈4), escopo = 1 tarefa sintética, 4 h.
3. Joana segue `central_proximo_passo` (ou o disparador, se já existir) até a auditoria ficar pendente para a rotina do D3.
4. D3 conclui pelo canal que estiver valendo; com `so_ed25519=false`, o próximo passo pede decisão (V-5) — esperado.
5. Critério: 0 acionamentos do D3 pela Central, 0 ordens esquecidas (`central_fila`), 0 impedimentos novos; o D3 confere o `central_atividade`.
6. Volta: `d4_ordem_unica_volta.sql` (se aplicado) → `d4_volta.sql` → MCP v15.
