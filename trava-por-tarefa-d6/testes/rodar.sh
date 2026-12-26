#!/bin/bash
# D6 · trava por tarefa. SÓ LABORATÓRIO: PG16 descartável em socket local, dados fictícios, sem rede.
# Uso: DENO=<deno 2.1.4> D7_TESTS=<clone do solutions-tests> bash trava-por-tarefa-d6/testes/rodar.sh      (mesmos requisitos de capacidade-200-d6/rodar.sh; busque todos os ramos antes)
set -eu; RZ=$(git -C "$(dirname "$0")" rev-parse --show-toplevel); cd "$RZ"; T=$RZ/trava-por-tarefa-d6; C=$RZ/capacidade-200-d6; SD8=10912a4a
export LAB_TRAB=${LAB_TRAB:-$(mktemp -d /tmp/d6-trava-XXXXXX)}; chmod 755 "$LAB_TRAB"; export LAB_RAIZ=$LAB_TRAB/r SAIDA=${SAIDA:-$LAB_TRAB/saida} BASE=$C/base.mjs SQL=$T/sql D8=$LAB_TRAB/d8 FILA=$C/fila-rapida.proposta.sql; mkdir -p "$SAIDA" "$D8"
if [ ! -d "$LAB_TRAB/molde" ]; then
  git worktree add -q --detach "$LAB_RAIZ" 8712f73; rm -rf "$LAB_RAIZ/adaptadores-d4-d8"; cp -r adaptadores-d4-d8 "$LAB_RAIZ/"; (cd "$LAB_TRAB" && npm init -y >/dev/null && npm i --silent pg >/dev/null)
  git archive $SD8 retomada-automatica-d8/sql | tar -x -C "$D8"
  ( cd "$LAB_RAIZ"; export PORTA=${PORTA:-56320}; source adaptadores-d4-d8/testes/base.sh; pg_dump -h "$TMP" -p $PORTA -U postgres -Fc d7antes -f "$LAB_TRAB/base.dump" )   # Central D1+D4 mais o despertar da Joana
  B=${PGBIN:-/usr/lib/postgresql/16/bin}; M=$LAB_TRAB/molde; S=$LAB_TRAB/s0; mkdir -p "$M" "$S"; chown postgres "$M" "$S"; su postgres -c "$B/initdb -D $M -A trust -U postgres >/dev/null"
  printf "fsync=off\nsynchronous_commit=off\nlisten_addresses=''\ntimezone='Etc/UTC'\nmax_connections=120\n" >> "$M/postgresql.conf"; su postgres -c "$B/pg_ctl -D $M -o '-p 5400 -k $S' -l $S/log -w start >/dev/null"; P="psql -X -h $S -p 5400 -U postgres -q"
  for r in anon authenticated service_role estudio_monitor_leitura; do $P -c "create role $r"; done; $P -c "create database sim"; pg_restore -h "$S" -p 5400 -U postgres -d sim "$LAB_TRAB/base.dump"; su postgres -c "$B/pg_ctl -D $M -w stop >/dev/null"; fi
F=0; node "$T/testes/trava.test.mjs" > "$SAIDA/testes.txt" 2>&1 & p=$!
for m in sem-fila-de-espera sem-gatilho-de-volta vencida-libera sem-r1 sem-r2; do node "$T/testes/trava.test.mjs" $m > "$SAIDA/defeito-$m.txt" 2>&1 & done
wait $p || F=1; wait; cat "$SAIDA/testes.txt"
for m in sem-fila-de-espera sem-gatilho-de-volta vencida-libera sem-r1 sem-r2; do n=$(grep -c '^FALHOU' "$SAIDA/defeito-$m.txt" || true); echo "defeito plantado $m: $([ "$n" -gt 0 ] && echo "acusado ($n)" || echo NAO ACUSADO)"; [ "$n" -gt 0 ] || F=1; done | tee "$SAIDA/defeitos.txt"; ! grep -q 'NAO ACUSADO' "$SAIDA/defeitos.txt" || F=1
[ ! -d "$LAB_RAIZ" ] || [ -n "${MANTER:-}" ] || git worktree remove --force "$LAB_RAIZ"; exit $F
