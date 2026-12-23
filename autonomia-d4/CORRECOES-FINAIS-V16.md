# D4 · DEV102 — Correções finais V16 (pareceres D3 `db9a5df` e D5 `1e2cc2d`)

Só o delta posterior ao `1014d11`. Arquitetura aprovada mantida (fila classificada, `pts_central_d4`, laço sem estado, v16 = patch só
no `index.ts` do 51e61a1). Nada implantado, ativado, desbloqueado ou aplicado no banco real; nenhuma credencial criada; nenhuma ordem real.

## Matriz da ordem (itens 1–10)

| Item | Achado | Correção (arquivo) | Teste | Contraprova |
|---|---|---|---|---|
| 1 · G-1 MÉDIO | dono padrão `"disparador"` repetido: a 2ª rodada passava e soltava a vez da 1ª | dono = `nome:UUID` por invocação; vez exclusiva (nem o mesmo dono toma 2×); só o dono solta; SQL proposto **sem** `or dono = excluded.dono` (`coordenacao/disparador.mjs`, `DISPARADOR-JOANA.md` §4) | G-1 (disparador.test) | MUT-23, MUT-24 mortas |
| 1 · G-2 BAIXO | sem a porta do interruptor a rodada rodava | ausente, ilegível ou erro = desligado; só `=== true` roda | G-2, D-7 | MUT-22 morta |
| 1 · G-3 MÉDIO | `d4_volta` antes de `d4_ordem_unica_volta` deixava gatilho órfão e TODA emissão da Central falhava | `sql/d4_volta.sql` derruba primeiro o gatilho e a função dele; o gatilho, se as funções do D4 sumirem, deixa passar e avisa | G3-1, G3-2, G3-3, G3-4 (shell) | G3-1' (volta do 1014d11: gatilho sobra, emissão falha) |
| 1 · G-4 BAIXO | `set d4.conhecidas_ok` à mão desligava o gatilho para uma chave | a marca só vale se o insert vier de dentro de `public.pts_central_d4` (pilha `pg_context`) | G4-1 | G4-1' (gatilho do 1014d11 deixa a duplicata passar) |
| 1 · G-5 MÉDIO | o disparador podia reaproveitar a exceção de conhecidas | banco: `conhecidas` só com origem `joana_mcp` **sem** marca `rotina` (409); disparador recusa/retira `conhecidas` e emite marcado como rotina | G5-1, G-5 (unidade) | G5-1' (seguro do 1014d11 deixa a rotina emitir); MUT-25 |
| 2 | reversão sem dependência órfã | = G-3; `d4_ordem_unica_volta.sql` passa a ser opcional; ordem entre os dois arquivos não importa; volta idempotente | G3-1..G3-3, H4-1..H4-3 | G3-1' |
| 3 | exclusividade do disparador | = G-1 | G-1 | MUT-23/24 |
| 4 | interruptor ausente impede execução | = G-2 | G-2 | MUT-22 |
| 5 | proibir reutilização automática de conhecidas | = G-5 (banco + disparador) | G5-1 | G5-1' |
| 6 | duplicidade por agente, tarefa e finalidade | uma só chave `agente\|tarefa\|finalidade` em JS (`chaveDe`), `emitir_unico`, `abertas_chave`, `d4_fila_classificada` e gatilho. **Achado novo:** o `\s` do JS aceitava NBSP e o do Postgres não → chaves diferentes; agora os dois usam só espaço ASCII `[ \t\n\r\f\v]` (`fila/classificar.mjs`, `sql/d4_fila_classificada.sql`); gatilho com `coalesce(para,'?')` igual aos demais | K-PAR (15 variantes × 5 pontos), K-CON | K-PAR' (regex do 1014d11 diverge nas 2 variantes NBSP) |
| 7 | leitura do D1 já exclui vencidas (D5) | `COMPARACAO-V15.md` I-2 corrigido: `abertas` do D1 conta superada e legado sem validade, **não** vencida (`expira_em > now()`). Nenhum teste dependia do texto errado (P16-5 só afirma a superada) | P16-5 | — |
| 8 | compatibilidade com o modo C do D3 | sem mudança de arquitetura: `emitir_unico` + `acionar_seguro` deixam UMA auditoria `acionada` por vez e o acionamento devolve o `codigo` dela (o que vai no /fire); a 2ª fica pendente adiada e é retomada depois com o código dela | MC-1, MC-2 (D3 bloqueado como no HML: nada aciona) | MC-1' (rota crua: a 2ª vira impedida, C-1) |
| 9 | V-6 integrado e alinhado com o D1 | porta `coordenacao/autoria-github.mjs` (API REST `compare/{base}...{commit}`, paginada, sem clone) com a MESMA regra de `autoria.mjs` (`classificarCommits`, agora também por login do GitHub); `registrarProximoPasso` ganhou a porta `autoria`; patch v16 liga a porta com 2 segredos de provisão do Renato | AG-1..AG-7 (fetch falso, sem rede) | AG-7 sem porta = `conferir-autoria` (o defeito do parecer); MUT-26..28 |
| 10 | testes só do delta | `testes/final.sh` + `testes/final.test.mjs`, `testes/autoria-github.test.mjs`, 3 testes novos em `disparador.test.mjs`, 7 mutações novas; `testes/apoio/banco.mjs` = apoio de `quarta.test.mjs` movido (sem mudar os testes) | — | — |

## V-6 · contrato para o D1 (item 9)
- Interface da porta: `autoria(entrega) → { verificado, d3, commits, conferidos, motivo?, fonte, base }`, `entrega = {repo, ramo, commit[, base]}`.
- Falha fechada (`verificado:false` → `autoria-nao-verificada` → decisão do Renato) quando: identidades do D3 não confirmadas pelo Renato
  (`confirmadas_por: "renato.couto"`), sem token, repositório fora da lista (solutions-estudio, ia-propria-solutions, solutions-tests),
  commit que não é sha de 40, HTTP ≠ 200, rede, mais de 1.000 commits, resposta truncada, último commit ≠ entregue, base não ancestral.
- Base padrão `main` (o compare lista tudo o que o ramo tem além do `main`); a ordem pode trazer `base` explícita.
- Segredos propostos (NÃO criados): `D4_AUTORIA_GITHUB_LEITURA` (token só leitura de conteúdo nos 3 repositórios) e
  `D4_AUTORIA_IDENTIDADES_D3` (JSON `{emails, nomes, logins, sessoes, marcadores, confirmadas_por}`). Sem os dois, a v16 fica em decisão
  do Renato a cada entrega — o mesmo comportamento seguro de hoje, agora com motivo claro.
- Sugestão (c) do D3 (D3 sem permissão de escrita no solutions-estudio) é configuração do GitHub: decisão do Renato, fora do D4.

## Chave de assinatura do disparador (requisitos do parecer D3, registrados em `DISPARADOR-JOANA.md` §2)
Credencial **nova e separada**, classe `hml_baixo_risco`, destinos só D1/D3, escopo da janela, revogável, **nunca** a chave da Joana humana.

## Resultado
`bash autonomia-d4/testes/rodar.sh` → **125 verificações, 125 passando** (97 testes Node + 28 verificações em shell) e
**27 de 27 mutações mortas** (+1 de controle viva). Saída: `evidencias/saida-rodar-correcoes-finais-v16.txt`.
