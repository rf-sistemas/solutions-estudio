# D4 · Entregas 2 e 3 — bancos do ciclo e a suíte Node. Chamado por rodar.sh (usa $PSQL, $R, $T).
# hml = jbase + estado do HML de 20/12 11h57 + ponte da Joana v2 (novidades; fora do ORDEM.txt, O-1) + propostas do D4 (só no descartável)
$PSQL -q -c "create database hml template jbase"
for f in "$T/apoio/20_estado_hml_20261220.sql" "$R/supabase/pts_hml_joana_v2.sql" "$R/autonomia-d4/sql/d4_fila_classificada.sql" "$R/autonomia-d4/sql/d4_central_seguro.sql"; do
  $PSQL -d hml -q -v ON_ERROR_STOP=1 -f "$f" >/dev/null
done
for d in c_atual c_completo c_ret c_ven c_dup c_pre c_sim; do $PSQL -q -c "create database $d template hml"; done
D4_PSQL="$PSQL" node --test --test-reporter=spec --test-concurrency=1 "$T/ciclo.test.mjs" 2>&1 | grep -vE '^\s*$' | sed -E 's/ \([0-9.]+ms\)$//'
# concorrência real: duas sessões ao mesmo tempo
source "$T/concorrencia.sh"
# 3ª missão: autonomia noturna e recuperação
for d in n_aut n_blq r_queda1 r_queda2 r_queda3 r_cont r_rein; do $PSQL -q -c "create database $d template hml"; done
D4_PSQL="$PSQL" node --test --test-reporter=spec --test-concurrency=1 "$T/noturno.test.mjs" 2>&1 | grep -vE '^\s*$' | sed -E 's/ \([0-9.]+ms\)$//'
source "$T/v16.sh"
# 4ª missão: parecer D3 0316ba8 (H-1..H-4, V-5, item 6, item 8)
source "$T/quarta.sh"
# correções finais v16: pareceres D3 db9a5df e D5 1e2cc2d (G-1..G-5, itens 6, 8 e 9; só o delta pós-1014d11)
source "$T/final.sh"
