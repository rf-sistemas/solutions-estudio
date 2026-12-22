# D4 · Decisão segura na consolidação do D1: diferenças entre a PTS v2.2 e a v2.14

Situação em 22/12/2026. Só leitura e laboratório. **Nenhum arquivo do D1 foi alterado e nada foi implantado.**

## Conclusão

A decisão segura **não entra** na consolidação como ela está, porque a consolidação carrega a pts-hml **v2.2**. Entra sem adaptação quando a árvore recebe a base **v2.14**: a suíte inteira passa e a Joana do D4 continua passando no mesmo banco.

**Risco a evitar antes de qualquer implantação:** o ambiente usa a **v2.13** (o `main` tem o arquivo de implantação `supabase/implantacao/pts-hml-v2.13/index.ts`, que importa o commit `0011b75`), mas a pasta `supabase/functions/pts-hml` da consolidação ainda é a v2.2. Publicar a pts-hml por essa pasta **faria o ambiente voltar da v2.13 para a v2.2**. Não verifiquei o ambiente real: isto vem do que está no repositório.

## Onde está cada versão

| Lugar | pts-hml | SQL no `ORDEM.txt` |
|---|---|---|
| `main` 4e078b9, consolidação `ad7a2e3`, RC2 `a05bed8` | v2.2 (só `index.ts`) | até `pts_hml_v3.sql` |
| ramo do D4 `710d7ef` e `claude/d1-maestro-piloto` | v2.13 | até `v5_10` |
| `entrega/k4k2a3-f2` `ec0bc55` | v2.14 | até `v5_10` |

## O que muda da v2.2 para a v2.14

| Assunto | v2.2 | v2.14 |
|---|---|---|
| Decisão do Renato | não há rota com login | `POST /pts/v1/decisoes/{id}` com login (v2.3) |
| Prova da decisão | não há | âncora com chave própria e prova de uso único (v2.4) |
| Aprovar × publicar | uma etapa | decisão de publicação separada (v2.4) |
| Passkey | não há | assinatura conferida e guardada em custódia (`custodia.ts`) |
| Ordens aos agentes | não há | Central autenticada (`central.ts`), janela JANELA/2 (v2.12 e v2.13) |
| Painel | não há | rotas `/pts/v1/painel/...` |
| Piloto SOL | não há | `pedido_sol.ts`, `piloto-sol.mjs`, rotas `painel/pedido-sol` e `painel/sol/{tarefa}` (v2.14) |

São 22 rotas ou grupos de rotas que existem na v2.14 e não na v2.2. A lista completa sai de `provar.sh` e está em `evidencias/provar.txt`.

A decisão segura usa quatro peças que a v2.2 não tem: o login do decisor, a âncora, a custódia da passkey e a decisão de publicação separada. Por isso não faz sentido "adaptar para a v2.2".

Entre v2.13 e v2.14 a diferença para nós é nenhuma: o mesmo patch entra nas duas, só com deslocamento de linhas.

## O que a consolidação precisa receber (quem decide é o D1)

1. **De `entrega/k4k2a3-f2`:** a pasta `supabase/functions/pts-hml` inteira, o `supabase/ORDEM.txt` e os SQL que ele cita e faltam: `estudio_publico_v1`, `pts_hml_v4`, `v4_1`, `v5`, `v5_1`, `v5_2_vigia`, `v5_3_custodia`, `v5_4_custodia_cadeia`, `v5_5_central`, `v5_6_ordens_assinadas`, `v5_7_central_autonoma`, `v5_8_janela`, `v5_9_janela_correcoes`, `v5_10_central_impedimentos`.
2. **Do ramo do D4** (não estão no `main` nem na v2.14): `supabase/pts_hml_joana_v2.sql` (ponte da Joana, `882ae3c`), do qual a Joana e a Central segura dependem, e `supabase/functions/mcp-estudio-v21`, lido por um teste da Joana.
3. **Depois:** `d4_central_seguro.sql`, `d4_projeto_repositorio.sql`, `d4_ordem_unica.sql`, `d4_decisao_segura.sql`, e o patch da função.

Conflito com o D1: só **dois** arquivos que ele já tem mudam, `supabase/functions/pts-hml/index.ts` e `supabase/ORDEM.txt`. Os dois são trocas pela versão mais nova. O restante é arquivo novo.

`pts_hml_janela2_g1eb1t.sql` está no repositório e é usado pela v2.13, mas não aparece em nenhum `ORDEM.txt`. O D1 deve decidir a posição dele (no laboratório entra depois da v5.10).

## Prova

`bash compat-d1/provar.sh` monta uma árvore temporária da consolidação e a apaga no fim.

| Conferência | Resultado |
|---|---|
| CO-1 a CO-3, consolidação como está | é v2.2; o patch é recusado por inteiro; o SQL da decisão recusa e não deixa resto |
| CO-4 a CO-6, com a base trazida | só dois arquivos do D1 mudam; a fonte vira v2.14; o patch entra |
| CO-7 | suíte da decisão: 102 de 102, com a volta |
| CO-8 | suíte da Joana do D4: 175, 86 e 86, sem falha; na 2ª rodada, com a decisão segura no mesmo banco |

Limites: Postgres 16 descartável, passkey e GitHub fictícios, função rodando em Node. As suítes próprias do D1 não foram repetidas aqui.
