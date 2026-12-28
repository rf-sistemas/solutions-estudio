#!/bin/bash
# Defeitos plantados em sql/instalar.sql: cada um tem de ser pego. SOLUTIONS_TESTS=<clone> bash defeitos.sh
source "$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)/base.sh"; set +e; mkdir "$X/def"
python3 -I - "$D6P/sql/instalar.sql" "$X/def" <<'P'
import sys; s = open(sys.argv[1]).read()
M = [("429 conta como despertar", "x.ordem = o.id and x.status_http is distinct from 429;'", "x.ordem = o.id and true;'", "DQ-01"),
 ("a ordem mais nova segura a mais antiga", "(x.estado <> ''pendente'' or x.id < o.id)", "(x.estado <> ''pendente'' or true)", "DQ-05"),
 ("a mais antiga não segura a mais nova", "or x.id < o.id)", "or false)", "DQ-05"),
 ("ordem reaberta não volta à fila", "and not pts_hml._d3_espera_429(o.id))'", "and true)'", "DQ-04"),
 ("a vigia não espera", "and not (x.expira_em >= now()", "and not (false and x.expira_em >= now()", "DQ-02"),
 ("a vigia espera mesmo sem validade", "x.expira_em >= now() + make_interval(mins => vm) and", "true and", "DQ-03"),
 ("motivo antigo no impedimento", "if pts_hml._d3_espera_429(o.id) then det", "if false then det", "DQ-03"),
 ("vale para outro agente", "and o.para = 'desenvolvedor-3' and o.estado", "and o.estado", "DQ-11"),
 ("qualquer 429 antigo vale", "coalesce((select a.status_http = 429 from pts_hml.acionamentos_central a where a.ordem = p_ordem order by a.id desc limit 1), false)", "exists (select 1 from pts_hml.acionamentos_central a where a.ordem = p_ordem and a.status_http = 429)", "DQ-08"),
 ("ignora disparo aceito sem retomada", "is distinct from 429) <= (select", "is distinct from 429) < 9 + (select", "DQ-08"),
 ("função aberta ao público", "revoke all on function pts_hml._d3_espera_429(bigint) from public'", "grant all on function pts_hml._d3_espera_429(bigint) to public'", "DQ-13")]
for i, (n, a, b, t) in enumerate(M):
    assert s.count(a) == 1, (n, s.count(a)); open(f"{sys.argv[2]}/{i:02d}.sql", "w").write(s.replace(a, b)); open(f"{sys.argv[2]}/{i:02d}.txt", "w").write(f"{t}\t{n}")
P
[ $? = 0 ] || exit 1; chmod -R a+rX "$X/def"
um() { local i=$1 t n; IFS=$'\t' read -r t n < <(cat "$X/def/$i.txt"; echo); $PSQL -q -c "create database def$i template conj" && $PSQL -d "def$i" -q -v ON_ERROR_STOP=1 -f "$X/def/$i.sql" > /dev/null || { echo "$i NÃO INSTALOU: $n"; return; }
  MOLDE_429=def$i node --test --experimental-strip-types --no-warnings --test-reporter=spec --test-name-pattern="^$t" "$D6T/d3-429.test.mjs" > "$X/def/$i.out" 2>&1; if grep -q "^✖ $t.*" "$X/def/$i.out" && grep -q "ERR_ASSERTION" "$X/def/$i.out"; then echo "pego     $t  $n"; else echo "ESCAPOU  $t  $n"; fi; }
for i in $(cd "$X/def"; ls *.sql | sed 's/.sql//'); do while [ "$(jobs -rp | wc -l)" -ge 4 ]; do wait -n; done; um "$i" & done > "$X/def/r"; wait $(jobs -p); sort -k2 "$X/def/r"; echo "$(grep -c '^pego' "$X/def/r") de $(ls "$X"/def/*.sql | wc -l) pegos"; ! grep -qv '^pego' "$X/def/r"
