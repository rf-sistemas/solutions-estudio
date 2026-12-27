#!/bin/bash
# Ajustes finais do D4 (isolamento c1ea2a3 + continuidade) com o D2, na bancada do próprio D4 e com a função em uso no HML (Edge v23 = v24 do D1 + entrega única). LABORATÓRIO. bash integracao-d2/testes/isolamento-d4.sh
# 1) D2 depois do isolamento e D2 antes do isolamento dão o MESMO banco, com isolamento_conferir() ok; 2) as suítes originais do D4 dão o mesmo resultado sem e com o D2 ligado
D2AQ=$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd); D2DP=$(cd "$D2AQ/.." && pwd); D2RG=$(git -C "$D2AQ" rev-parse --show-toplevel); D2ST=${SOLUTIONS_TESTS:-$D2RG/../solutions-tests}; [ -d "$D2ST" ] || D2ST=/home/claude/solutions-tests
for s in c1ea2a3 50e3cd6; do git -C "$D2RG" cat-file -e $s^{commit} 2>/dev/null || { echo "FALTA o commit $s: git fetch origin"; exit 1; }; done
D2MA=homologacao/od016/missao-autonoma-20261227; D2W=$(mktemp -d); chmod 755 "$D2W"; git -C "$D2RG" worktree add -q --detach "$D2W/d4" c1ea2a3 || exit 1; git -C "$D2ST" archive e0891ef $D2MA/v24 $D2MA/limite-ciclo | tar -x -C "$D2W"; D2V=$D2W/$D2MA/v24
export SQLN=$D2V/sql/versao-laboratorio.sql PORTA=${PORTA:-56411}; source "$D2W/d4/continuidade-d4/testes/base.sh"; set +e
trap 'parar_pg; git -C "$CR" worktree remove --force "$WTB"; git -C "$D2RG" worktree remove --force "$D2W/d4"; rm -rf "$T" "$X" "$RC" "$BX" "$RX" "$D2W"' EXIT
cp "$D2DP"/sql/{d2_integracao,ligar}.sql "$D2AQ"/{como-no-hml,hml-tarde}.sql "$D2W/$D2MA/limite-ciclo/limite-individual.sql" "$X/"; cp "$D2V/sql/isolamento-d4-c1ea2a3.sql" "$X/iso.sql"; chmod -R a+rX "$X"; D2FU=homologacao/od016/funcao-em-uso-v23; git -C "$D2ST" archive 2bc9f2e $D2FU | tar -x -C "$D2W"; rm -f "$D2W/$D2FU"/{SHA256SUMS,LEIA-ME.md,versao.json}   # 7N61AYDE: base = função em uso (Edge v23)
node "$D2DP/funcao/encaixar.mjs" "$D2W/$D2FU" "$BX/f-d2" > /dev/null || exit 1; cp -r "$D2W/$D2FU" "$BX/f-v24"; chmod -R a+rX "$BX"
f() { $PSQL -d $1 -q -v ON_ERROR_STOP=1 "${@:3}" -f "$X/$2" > "$X/saida.txt" 2>&1 || { echo "FALHA $1 $2: $(grep -m2 -E 'ERROR|PARAR' "$X/saida.txt")"; exit 1; }; }
$PSQL -q -c "create database s0 template cj_sem"; f s0 como-no-hml.sql; f s0 limite-individual.sql; f s0 hml-tarde.sql                       # como o HML hoje: continuidade ligada, missão instalada e desligada, sem isolamento
$PSQL -q -c "create database a0 template s0"; f a0 iso.sql -1                                # com o isolamento, sem o D2
$PSQL -q -c "create database a1 template a0"; f a1 d2_integracao.sql; $PSQL -q -c "create database a2 template s0"; f a2 d2_integracao.sql; f a2 iso.sql -1
R="select md5(string_agg(p.oid::regprocedure || pg_get_functiondef(p.oid) || coalesce(p.proacl::text, ''), '' order by p.oid::regprocedure::text)) from pg_proc p where p.prokind = 'f' and p.pronamespace in (select oid from pg_namespace where nspname in ('joana_memoria', 'pts_hml', 'public', 'estudio_joana'))"
x=$($PSQL -d a1 -qtAc "$R"); y=$($PSQL -d a2 -qtAc "$R"); [ "$x" = "$y" ] && echo "ordem de instalação: tanto faz, bancos iguais" || { echo "FALHA: a ordem muda o banco"; exit 1; }
for b in a0 a1 a2; do echo "isolamento_conferir em $b: $($PSQL -d $b -qtAc 'select joana_memoria.isolamento_conferir()')"; done
f a1 ligar.sql -c "set d2.token_sha256 = '$(printf ab%.0s {1..32})'"
export CQ X; export ISO="$X/iso.sql"; cp "$X/iso.sql" "$X/cont/isolamento.sql"
r() { IFS='|' read -r l a p <<< "$1"; [ $l = antes ] && { export MOLDE_CJ=a0 FUNCAO="file://$BX/f-v24/"; } || { export MOLDE_CJ=a1 FUNCAO="file://$BX/f-d2/"; }
  node --test --experimental-strip-types --no-warnings --test-reporter=spec --test-name-pattern="$p" "$CQ/$a.test.mjs" > "$X/r-$l-$(echo "$a$p" | tr -c 'A-Za-z0-9\n' _)" 2>&1; }; export -f r; export BX
for l in antes depois; do for g in 'continuidade|^CJ-0[1-5]' 'continuidade|^CJ-(0[6-9]|10)' 'continuidade|^CJ-1' 'isolamento|^PV-0[1-7]' 'isolamento|^PV-(0[89]|1[0-3])' 'isolamento|^PV-1[4-9]'; do echo "$l|$g"; done; done | xargs -P "${JOBS:-4}" -d '\n' -I{} bash -c 'r "$1"' _ {}
for l in antes depois; do for s in "$X"/r-$l-*; do sed -E 's/ \([0-9.]+ms\)//; /failing tests:/,$d' "$s"; done | grep -E '^(✔|✖) (CJ|PV)' | sort -u -k2 > "$X/t-$l"; echo "$l (D4, $([ $l = antes ] && echo sem || echo com) D2): $(grep -c '^✔' "$X/t-$l") ok, $(grep -c '^✖' "$X/t-$l") falhas"; done
[ -n "${CRU:-}" ] && grep -hE "rror" "$X"/r-*| sort | uniq -c | cut -c1-300 | head -20
diff "$X/t-antes" "$X/t-depois" > /dev/null && echo "IGUAL, teste a teste" || diff "$X/t-antes" "$X/t-depois" | cut -c1-200; grep '^✖' "$X/t-antes" | cut -c1-160; [ -s "$X/t-antes" ]
