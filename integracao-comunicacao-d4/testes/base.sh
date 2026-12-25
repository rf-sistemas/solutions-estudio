#!/bin/bash
# Laboratório da INTEGRAÇÃO: Postgres 16 DESCARTÁVEL (só socket local), dados fictícios. Nunca aponta para banco real.
# COORD=3e2fb8c refaz a bancada da validação de 43364dd.
# Nada é copiado nem alterado: cada peça aprovada é lida do git pelo commit dela.
#   hml    = HML relatado pelo D1: a bancada da coordenação (95f4e26: Central, S20, D3 ligado) + Joana integral v1..v1.5 + eventos v0.2 + despertar v0.3
#   junto  = hml + P-1 + ritmo + conjunto + coordenação 95f4e26 (com o ritmo ligado) + v0.3.1 + comunicação contínua f7c38a9 (desligada)
#            + os dois ajustes desta pasta (../sql)
#   avesso = o mesmo, com a comunicação primeiro e a coordenação depois
#   sem_ajuste = junto sem os ajustes · sem_canal = também sem f7c38a9 (mostram o que cada parte resolve)
AQUI=$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd); export REPO=$(git -C "$AQUI" rev-parse --show-toplevel); TESTS=${TESTS:-$REPO/../solutions-tests}
CANAL=f7c38a9f12ca82b241fa0415c305160980769d86 V28=167d0592be0c0395a06580aea70915d2257a5302 COORD=${COORD:-95f4e26c76769ec2335b13d8515835cc872cae03} V031=22f6d1d V03=e085645aade95c904f573e3e745fecafbda7ba8b V02=3ff0307 IMPL=9861c06
for c in $CANAL $V28 $COORD $V031 $V03 $V02; do git -C "$REPO" cat-file -e "$c^{commit}" 2>/dev/null || { echo "falta o commit $c (git fetch)"; exit 1; }; done
git -C "$TESTS" cat-file -e "$IMPL^{commit}" 2>/dev/null || { echo "falta o solutions-tests com o commit $IMPL (TESTS=caminho)"; exit 1; }
export T=$(mktemp -d); chmod 755 "$T"
for p in "coord $COORD" "v28 $V28"; do set -- $p; git -C "$REPO" worktree add -q --detach "$T/$1" "$2"; done; set --   # cópias de trabalho temporárias, removidas no fim
export PORTA=${PORTA:-55790}; source "$T/coord/coordenacao-d4/testes/conjunto/base.sh"   # deixa hoje, d1_d4 e junto, e as funções aplicar/voltar/varios
fim_lab() { parar_pg; cd /; for d in coord v28; do git -C "$REPO" worktree remove --force "$T/$d"; done; rm -rf "$T" "$TMP" "$D4_PECAS"; }; trap fim_lab EXIT   # só o que este laboratório criou
mkdir -p "$T/s"; J="$REPO/protocolo/joana-integral"; le() { git -C "$REPO" show "$1:$2" > "$T/s/$3"; }
le $V02 supabase/prova/prova_eventos_v02.sql v02.sql; le $V03 protocolo/despertar-joana/sql/despertar_joana_v03.sql v03.sql; le $V03 protocolo/despertar-joana/funcao/nucleo.ts nucleo.ts
le $V031 protocolo/despertar-joana-v031/sql/despertar_joana_v031.sql v031.sql; le $V031 protocolo/despertar-joana-v031/sql/despertar_joana_v031_volta.sql v031_volta.sql
for f in canal_continuo canal_continuo_volta ligar; do le $CANAL comunicacao-continua-d4/sql/$f.sql $f.sql; done
[ -z "${SQL_CANAL:-}" ] || cp "$SQL_CANAL" "$T/s/canal_continuo.sql"
git -C "$TESTS" show "$IMPL:homologacao/joana-integral/v11/apoio-implantado.sql" | sed -E 's/^create table (prova_eventos\.)/create table if not exists \1/' > "$T/s/i0.sql"
for a in implantado-funcoes implantado-prova_eventos; do git -C "$TESTS" show "$IMPL:homologacao/joana-integral/v11/$a.sql" > "$T/s/x"; python3 -I -c "import sys; p=[x.strip() for x in open(sys.argv[1]).read().split('-- ====') if x.strip()]; sys.stdout.write(';\n'.join(p)+';\n')" "$T/s/x" > "$T/s/$a.sql"; done
cat > "$T/s/net.sql" <<'SQL'
create table if not exists net.fila (id bigserial primary key, url text, body jsonb, feito boolean default false);
create or replace function net.http_post(url text, body jsonb default '{}', params jsonb default '{}', headers jsonb default '{}', timeout_milliseconds int default 5000) returns bigint
  language sql as $$ insert into net.fila (url, body) values (url, body) returning id $$;
SQL
chmod -R a+rX "$T/s"; clone() { $PSQL -q -d postgres -c "create database $1 template $2"; }
clone hml hoje; $PSQL -d hml -q -c "drop schema if exists prova_eventos cascade; drop schema joana_memoria cascade" 2>/dev/null   # a bancada da coordenação traz só um recorte dos dois
ap hml "$T/s/v02.sql" "$J/sql/joana_integral_v1.sql" "$T/s/i0.sql" "$T/s/implantado-funcoes.sql" "$T/s/implantado-prova_eventos.sql" "$J/v11/joana_integral_v1_1_tst.sql" "$J/v12/joana_integral_v1_2_imagens.sql" "$J/v13/joana_integral_v1_3_d4.sql" \
  "$J/v14/joana_integral_v1_4_imagens.sql" "$J/v15/joana_integral_v1_5_d4v55.sql" "$T/s/v03.sql" "$T/s/net.sql"
$PSQL -q -d postgres -c "drop database junto" -c "drop database d1_d4"
coordena() { for f in $D1_IDA; do ap $1 "$f"; done; r=$(aplicar $1 "$NOVOS"); [ -z "$r" ] || { echo "coordenação em $1: $r"; exit 1; }; ap $1 "$RI/ligar.sql"; }
AJ="$REPO/integracao-comunicacao-d4/sql"; AJ1=${AJ1:-$AJ/ajuste_comunicacao.sql} AJ2=${AJ2:-$AJ/ajuste_coordenacao.sql}
clone sem_canal hml; coordena sem_canal; ap sem_canal "$T/s/v031.sql"; clone sem_ajuste sem_canal; ap sem_ajuste "$T/s/canal_continuo.sql"; clone junto sem_ajuste; ap junto "$AJ1" "$AJ2"
[ -n "${SO_JUNTO:-}" ] || { clone avesso hml; ap avesso "$T/s/v031.sql" "$T/s/canal_continuo.sql" "$AJ1"; coordena avesso; ap avesso "$AJ2"; }
