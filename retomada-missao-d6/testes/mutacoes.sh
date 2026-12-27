#!/bin/bash
# defeitos plantados no instalar.sql: cada um tem de ser pego pelo teste indicado. SO='^3' roda um; PAR=2 defeitos ao mesmo tempo
source "$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)/base.sh"; set +e; mkdir "$X/mut"
cat > "$X/mut.mjs" <<'J'
import fs from "node:fs"; const s = fs.readFileSync(process.argv[2], "utf8"), d = process.argv[3];
const M = [
 ["01 não abre a janela", "RM-01", /jan := pts_hml\._jd_abrir\([^\n]*/, "jan := '{\"status\":200}';"],
 ["02 não confere o ciclo depois da janela", "RM-08", /if v->>'acao' <> 'emitir' and [^\n]*/, ""],
 ["03 janela recusada passa", "RM-08", /if coalesce\(\(jan->>'status'\)::int, 500\)[^\n]*/, ""],
 ["04 aceita qualquer código", "RM-05", /or r\.codigo is distinct from 'limite_rodadas'/, ""],
 ["05 não olha outra missão", "RM-07", /when exists \(select 1 from joana_memoria\.missoes y[^\n]*/, ""],
 ["06 não olha o veto", "RM-06", /when joana_memoria\._missao_vetada\(m\) is not null[^\n]*/, ""],
 ["07 não olha retorno mais novo", "RM-07", /when exists \(select 1 from joana_memoria\.retornos y[^\n]*/, ""],
 ["08 exceção vale para sempre", "RM-09", / and c\.em = now\(\)/, ""],
 ["09 sem a exceção na guarda", "RM-01", /and not \(old\.estado = 'encerrado' and old\.codigo[^\n]*em = now\(\)\)\)\)/, ")"],
 ["10 ignora a decisão do ciclo, antes e depois da janela", "RM-05", /if v->>'(?:decisao' is distinct from 'corrigir'|acao' <> 'emitir' and )[^\n]*/g, ""],
 ["11 não reativa a missão", "RM-01", /set estado = 'ativa', motivo = null/, "set motivo = null"],
 ["12 não reativa a etapa", "RM-02", /set estado = 'em_curso', motivo = null/, "set motivo = null"],
 ["13 sem fotografia da missão", "RM-01", /'missao', to_jsonb\(m\), /, ""],
 ["14 trilha alterável", "RM-09", /create trigger retorno_recuperacoes_imutaveis[^\n]*/, ""],
 ["15 função aberta ao serviço", "RM-09", /revoke all on function joana_memoria\.retorno_recuperar\(text, bigint, text\) from[^\n]*/, "grant execute on function joana_memoria.retorno_recuperar(text, bigint, text) to service_role;"],
 ["16 sem conferir a autorização", "RM-05", /if length\(btrim\(coalesce\(p_autorizacao[^\n]*/, ""],
 ["17 sem ja_retomado", "RM-04", /if exists \(select 1 from joana_memoria\.retorno_recuperacoes c where c\.atividade = p_atividade\)[^\n]*/, ""],
 ["18 não confere a etapa", "RM-05", /or r\.intencao is distinct from e\.intencao/, ""],
];
for (const [n, t, a, p] of M) { const x = s.replace(a, () => p); if (x === s) { console.error("NÃO CASOU " + n); process.exit(1); } fs.writeFileSync(`${d}/${n.slice(0, 2)}.sql`, x); console.log(`${n}|${t}`); }
J
node "$X/mut.mjs" "$P6/sql/instalar.sql" "$X/mut" > "$X/lista" || exit 1; chmod -R a+rX "$X"
um() { IFS='|' read -r n t <<< "$1"; k=${n:0:2}; $PSQL -q -c "create database mut$k template antes"
  if ! $PSQL -d mut$k -q -v ON_ERROR_STOP=1 -f "$X/mut/$k.sql" > "$X/mut/$k.log" 2>&1; then echo "NÃO INSTALOU $n: $(head -1 "$X/mut/$k.log")"; return; fi
  MOLDE_RM=mut$k node --test --experimental-strip-types --no-warnings --test-reporter=spec --test-name-pattern="^$t" "$A6/retomada.test.mjs" > "$X/mut/$k.out" 2>&1 && echo "ESCAPOU $n ($t)" || echo "pego $n ($t): $(grep -m1 -oE '(AssertionError|Error)[^\n]{0,130}' "$X/mut/$k.out")"; }; export -f um
grep -E "${SO:-.}" "$X/lista" | xargs -P "${PAR:-4}" -d '\n' -I{} bash -c 'um "$1"' _ {} | sort -t' ' -k2 | tee "$X/mres"; echo "pegos: $(grep -c '^pego' "$X/mres") de $(grep -cE "${SO:-.}" "$X/lista")"
