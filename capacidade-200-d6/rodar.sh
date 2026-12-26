#!/bin/bash
# D6 · capacidade: 200 acionamentos por agente em 24 h. SÓ LABORATÓRIO: bancos descartáveis em socket local, sem rede, agentes simulados, dados fictícios.
# Uso (raiz do repositório, como root ou com "su postgres"): DENO=… D7_TESTS=<clone do solutions-tests> bash capacidade-200-d6/rodar.sh [filtro, ex.: ^B3]
# Precisa de PostgreSQL 16, Node 22, o pacote de sistema "faketime" e Deno 2.1.4 (o laboratório do D7 confere a função da Central com ele). Tudo: ~9 min em 4 núcleos.
set -eu; RZ=$(git -C "$(dirname "$0")" rev-parse --show-toplevel); AQ=$RZ/capacidade-200-d6; cd "$RZ"; D4_SQL=8712f73; FILTRO=${1:-.}
git cat-file -e $D4_SQL^{commit} 2>/dev/null || git fetch -q origin claude/d4-comunicacao-consolidada
export LAB_TRAB=${LAB_TRAB:-$(mktemp -d /tmp/d6-cap-XXXXXX)}; chmod 755 "$LAB_TRAB"; export LAB_RAIZ=$LAB_TRAB/r SAIDA=${SAIDA:-$LAB_TRAB/saida}
git worktree add -q --detach "$LAB_RAIZ" $D4_SQL; rm -rf "$LAB_RAIZ/adaptadores-d4-d8"; cp -r adaptadores-d4-d8 "$LAB_RAIZ/"
(cd "$LAB_TRAB" && npm init -y >/dev/null && npm i --silent pg >/dev/null)
( cd "$LAB_RAIZ"; export PORTA=${PORTA:-56300}; source adaptadores-d4-d8/testes/base.sh; pg_dump -h "$TMP" -p $PORTA -U postgres -Fc junto -f "$LAB_TRAB/junto.dump" )   # o conjunto D1+D4, o mesmo que está no HML
B=${PGBIN:-/usr/lib/postgresql/16/bin}; M=$LAB_TRAB/molde; S=$LAB_TRAB/s0; mkdir -p "$M" "$S"; chown postgres "$M" "$S"; su postgres -c "$B/initdb -D $M -A trust -U postgres >/dev/null"
printf "fsync=off\nsynchronous_commit=off\nfull_page_writes=off\nlisten_addresses=''\ntimezone='Etc/UTC'\nmax_connections=120\n" >> "$M/postgresql.conf"
su postgres -c "$B/pg_ctl -D $M -o '-p 5400 -k $S' -l $S/log -w start >/dev/null"; P="psql -X -h $S -p 5400 -U postgres -q"
for r in anon authenticated service_role estudio_monitor_leitura; do $P -c "create role $r"; done; $P -c "create database sim"; pg_restore -h "$S" -p 5400 -U postgres -d sim "$LAB_TRAB/junto.dump"; su postgres -c "$B/pg_ctl -D $M -w stop >/dev/null"
F=0; mkdir -p "$SAIDA"; bash "$AQ/cenarios.sh" | grep -E "\"nome\":\"${FILTRO#^}" | tr '\n' '\0' | xargs -0 -r -P "${PAR:-4}" -I{} node "$AQ/sim.mjs" {} "$SAIDA" || F=1
if [ "$FILTRO" = . ]; then node "$AQ/custo-fila.mjs" "$SAIDA"; node "$AQ/disputa.mjs" "$SAIDA"; for d in sem-trava-do-agente sem-ordem-unica sem-dono; do node "$AQ/disputa.mjs" "$SAIDA" $d & done; wait; fi
python3 "$AQ/agrega.py" "$SAIDA" | tee "$SAIDA/resumo.txt" | tail -4; ! grep -q '^FALHOU' "$SAIDA/disputa.txt" 2>/dev/null || F=1
git worktree remove --force "$LAB_RAIZ"; echo "saídas em $SAIDA"; exit $F
