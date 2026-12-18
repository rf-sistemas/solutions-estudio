# G1EB1T × v5.11–v5.15 — como integrar (G-3 do parecer D3, 17/12/2026)

Nada aqui foi integrado nem implantado. É o pacote para quem fizer a integração, depois da revisão do D3 e da decisão do Renato.

## 1. Banco (SQL)
Ordem de aplicação: `pts_hml_janela2_g1eb1t.sql` **antes** da v5.11, e a v5.11..v5.15 por cima, como já previsto pelo Maestro.
- A janela2 não toca `pts_central` nem `central_ciclo`; a v5.11 recria o `central_ciclo` sem conflito.
- A regra de consumo do gatilho (`_janela_consome`) segue a Central instalada: v5.10 tudo consome; v5.11 falha não consome; v5.12+ `_recusa_comprovada` + estorno. Não é preciso reaplicar nada depois das v5.11+.
- Prova: `./supabase/testes/janela2/40_regressao_v511_v515.sh` roda as suítes oficiais das duas entregas, sem e com a janela2 injetada logo depois da v5.10. Resultado: v5.11 7/7 = 7/7; v5.12..v5.15 29/29 = 29/29; saída idêntica linha a linha (`evidencias/g1eb1t/saida-regressao-v511-v515.txt`).
- Para rodar as suítes delas, o script liga a chave de teste local `pts_hml.fixture_local=on`: as suítes gravam fixtures direto na tabela (inserem além da quantidade da janela, movem `em`, comprimem horas em minutos). A chave só vale com conexão de superusuário, e no Supabase ninguém conecta assim (J2-18g/J2-18h; mutações MX18, MX19 e MX20). Sem a chave (`FIXTURE=off`), o gatilho recusa essas fixtures: é a trava funcionando.

## 2. Função (TS)
- `central_v511.ts` (6ed7b24): aplicar `central_v511.patch` (aplica limpo; o resultado é o arquivo desta pasta; `deno check` ok). O patch traz a mesma porta da `central.ts` v2.13:
  - `avaliar` antes de `acionar_checar` (opcional em `deps.avaliar`);
  - a recusa `central: …` do gatilho vira "não acionou";
  - no `cicloV511`, um erro numa ordem não derruba as outras.
- Teste: `deno test --allow-env --allow-read central_v511_g1eb1t.test.ts` dá 5/5.
- Contraprova: `git show 6ed7b24:supabase/functions/pts-hml/central_v511.ts > /tmp/central_v511_original.ts`, depois `CENTRAL=original ORIGINAL_TS=/tmp/central_v511_original.ts deno test …`. Dá 3 falhas (G3-1, G3-2, G3-5): são exatamente os achados do D3.
- Ao ligar no `index.ts` da integração, passar `deps.avaliar = (op, p) => pts_central_janela(op, p)`, como `ligarJanela` faz hoje.
- `central_v512.ts` (37eb1c4) não chama `acionar_checar`: o acionamento nasce no `fila_varrer` (SQL), que já isola o erro por linha. O gatilho vale ali sem mudança no TS, e as suítes A1/A-01/A5 passam iguais.

## 3. Tela e custódia (conflito textual apontado no G-3)
`custodia/ordens-core.mjs` e `atividade.html` em 6ed7b24 e 37eb1c4 são **idênticos ao main** (1567e41). As v5.11+ não mexem neles. Na integração, vale a versão do G1EB1T (`lerJanela` com JANELA/2 e a cen 6). Não há linha das v5.11+ a preservar.
