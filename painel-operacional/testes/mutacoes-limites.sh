#!/bin/bash
# bash painel-operacional/testes/mutacoes-limites.sh     Um defeito por vez no SQL dos limites; o caso que o cobre tem de falhar. 4 por vez, num banco só.
exec </dev/null; source "$(dirname "${BASH_SOURCE[0]}")/base.sh"; cd "$AQUI"; M=$W/mut; mkdir "$M"
cat > "$W/m.mjs" <<'J'
import fs from "node:fs"; const [orig, dest] = process.argv.slice(2), s = fs.readFileSync(orig, "utf8");
const L = [ // nome, de, para, caso
  ["prazo fixo", "prazo := _limite_int(coalesce(cfg('central_prazo_sessao_min')::text, ", "prazo := _limite_int(coalesce('20', ", "LC-02"],
  ["exceção do D3 ignorada", "if excecao and prazo is not null then", "if false then", "LC-01"],
  ["retomadas fixas", "retomadas := _limite_int(_limite_no_corpo(ciclo, 'reacionamentos\\s*<\\s*(\\d+)'), 0, 9)", "retomadas := 1", "LC-02"],
  ["só a trava da cancela", "greatest(validade, g)", "validade", "LC-01"],
  ["só a trava da guarda", "greatest(validade, g)", "g", "LC-02"],
  ["trava ilegível escondida pela outra", "case when validade is null or g is null then null else greatest(validade, g) end", "greatest(validade, g)", "LC-03"],
  ["guarda desligada ainda conta", "and t.tgenabled in ('O', 'A')", "", "LC-02"],
  ["cancela sem a trava ainda conta", "then validade := null; end if;", "then null; end if;", "LC-03"],
  ["ciclo fixo", "periodo := ag_c[2] * 60", "periodo := 120", "LC-02"],
  ["sem a folga", "apos := d * 60 + folga", "apos := d * 60", "LC-01"],
  ["agenda desligada ainda conta", "coalesce((to_jsonb(j)->>'active')::boolean, true) and command ~ '/pts", "true and command ~ '/pts", "LC-03"],
  ["duas agendas: escolhe uma", "case when count(*) = 1 then min(schedule) end from cron.job j where coalesce((to_jsonb(j)->>'active')::boolean, true) and command ~ 'pts_hml", "min(schedule) from cron.job j where coalesce((to_jsonb(j)->>'active')::boolean, true) and command ~ 'pts_hml", "LC-03"],
  ["erro do prazo derruba", "exception when others then p := null; end;", "end;", "LC-03"],
  ["aberta a qualquer login", "revoke all on function public.painel_operacional(jsonb) from public, anon, authenticated;", "grant execute on function public.painel_operacional(jsonb) to anon, authenticated;", "LC-07"],
  ["faixa sem limite", "and v::int between minimo and maximo", "", "LC-03"],
  ["documento perde campo", "select public.joana_operacional(p) ||", "select (public.joana_operacional(p) - 'protecoes') ||", "LC-08"],
];
L.forEach(([nome, de, para, caso], i) => { if (s.split(de).length !== 2) throw new Error("não casa: " + nome); const d = `${dest}/${String(i + 1).padStart(2, "0")}`; fs.mkdirSync(d);
  fs.writeFileSync(d + "/limites.sql", s.replace(de, () => para)); for (const f of ["limites_volta", "conferir"]) fs.copyFileSync(orig.replace("limites.sql", f + ".sql"), `${d}/${f}.sql`); fs.writeFileSync(d + "/nome", nome + "|" + caso); });
J
node "$W/m.mjs" "$SQL_RO/limites.sql" "$M" || exit 1
# cada defeito num molde próprio: o ritmo sem os limites + o SQL alterado
for d in "$M"/*; do i=$(basename "$d"); $PSQL -q -c "create database mut$i template sem_limites" && ap mut$i "$d/limites.sql" || { echo "NÃO APLICOU $i"; exit 1; }; done
um() { local d=$1 i=$(basename "$1") n=$(cut -d'|' -f1 "$1/nome") c=$(cut -d'|' -f2 "$1/nome"); SQL_RO=$d LC_MOLDE=mut$i $RODAR_NODE --test-name-pattern="^$c" limites.test.mjs > "$d/saida" 2>&1
  if grep -qE "^not ok [0-9]+ - $c" "$d/saida" && ! grep -q 'a Edge \(caiu\|não subiu\)' "$d/saida"; then echo "pego  $i $n ($c)"; else echo "ESCAPOU $i $n (esperado $c)"; fi; }
export -f um; export RODAR_NODE; ls -d "$M"/* | xargs -P 4 -I{} bash -c 'um {}' | sort -k2 > "$W/r"; cat "$W/r"; echo "pegos $(grep -c ^pego "$W/r") de $(ls "$M" | wc -l)"; ! grep -q ESCAPOU "$W/r"
