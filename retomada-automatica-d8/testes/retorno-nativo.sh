#!/bin/bash
# D8 · a retomada junto com o retorno nativo do D1 (f47eb85, sobre a r9.1 919bde4) e a retomada nativa do D4 (4c13164), REAIS, num PostgreSQL 16 DESCARTÁVEL. Nada alcança o HML.
# Uso (raiz): bash retomada-automatica-d8/testes/retorno-nativo.sh      SQLR=<arquivo> testa outra versão do retomada.sql. Simulados: o modelo, o disparo, o GitHub, as sessões e o relógio
D8D=$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd); D8R=$(git -C "$D8D" rev-parse --show-toplevel); SQLR=$(realpath "${SQLR:-$D8D/../sql/retomada.sql}"); D8N=f47eb85; D8J=4c13164
for c in "$D8N entrega/ord-20261226-et6nc78k" "$D8J claude/d4-janelas-delegadas" "3a314c8 claude/d4-janela-assinada" "8712f73 claude/d4-janelas-delegadas"; do git -C "$D8R" cat-file -e ${c% *}^{commit} 2>/dev/null || git -C "$D8R" fetch -q origin ${c#* }; done
D8W=$(mktemp -d)/n; git -C "$D8R" worktree add -q --detach "$D8W" $D8N || exit 1; export PORTA=${PORTA:-56711}; source "$D8W/protocolo/joana-integral/retorno-nativo/testes/base.sh"; set +eu
d8fim=$(trap -p EXIT | sed "s/^trap -- '//; s/' EXIT$//"); trap "$d8fim"'; git -C "$D8R" worktree remove --force "$D8W"' EXIT
cp "$SQLR" "$X/retomada.sql"; for f in janelas_delegadas ligar retomada_nativa; do git -C "$D8R" show $D8J:janelas-delegadas-d4/sql/$f.sql > "$X/d4_$f.sql"; done
# a chave do titular no banco é a FICTÍCIA do D4 (3a314c8), registrada como o D1 faz (8712f73)
git -C "$D8R" show 3a314c8:joana-estudio-d4/testes/apoio/assinar.mjs > "$X/assinar.mjs"; git -C "$D8R" show 8712f73:custodia/sql/gerar-chave-banco.mjs > "$X/gerar.mjs"; git -C "$D8R" show 8712f73:custodia/sql/d1_passkey_banco.sql > "$X/pk.sql"
node -e 'import(process.argv[1]).then((m) => process.stdout.write(JSON.stringify(m.CHAVE_TESTE)))' "$X/assinar.mjs" > "$X/chave.json"; node "$X/gerar.mjs" "$X/chave.json" > "$X/chave.sql"; chmod a+r "$X"/*.sql
$PSQL -q -c "create database rr template rn"; ap2 rr "$X/retomada.sql"
$PSQL -q -c "create database rj template rn"; for f in chave pk d4_janelas_delegadas d4_ligar d4_retomada_nativa retomada; do ap2 rj "$X/$f.sql"; done
export RNT="$D8W/protocolo/joana-integral/retorno-nativo/testes/apoio.mjs"
# MUT=1: defeitos plantados na guarda; cada um tem de reprovar no caso indicado
if [ -n "${MUT:-}" ]; then f=0; while IFS='|' read -r caso nome de para; do CASO=$caso DE="$de" PARA="$para" node -e 'const fs=require("fs"),e=process.env,p=process.argv[1],s=fs.readFileSync(p,"utf8");if(s.split(e.DE).length!==2){console.log("ANCORA "+e.DE);process.exit(1)}fs.writeFileSync(process.argv[2],s.replace(e.DE,()=>e.PARA))' "$X/retomada.sql" "$X/mut.sql" || { f=1; continue; }
  chmod a+r "$X/mut.sql"; $PSQL -q -c "drop database rr" -c "create database rr template rn" -c "drop database rj" -c "create database rj template rn"; ap2 rr "$X/mut.sql"; for z in chave pk d4_janelas_delegadas d4_ligar d4_retomada_nativa mut; do ap2 rj "$X/$z.sql"; done
  node --test --test-force-exit --experimental-strip-types --no-warnings --test-reporter=spec --test-name-pattern="^$caso" "$D8D/retorno-nativo.test.mjs" > "$X/sm" 2>&1 < /dev/null; grep -q "^✖ $caso" "$X/sm" && grep -q AssertionError "$X/sm" && echo "✔ defeito pego por $caso: $nome" || { echo "✖ defeito NÃO pego por $caso: $nome"; f=1; }; done <<'M'
RT8-01|C-8: oferece a tarefa que o retorno nativo está conduzindo|select joana_memoria._ret_ligado() and exists|select false and exists
RT8-02|C-8: oferece a tarefa que o ciclo nativo parou no titular|a.fase in ('conclusao', 'impedimento') and a.id >|a.fase in ('conclusao') and a.id >
RT8-03|C-8: conclusão anterior à ativação fica sem saída|a.id > coalesce(joana_memoria._ret_cfg('retorno_desde')::bigint, 0)|true
RT8-04|C-8: oferece o pedido que a retomada nativa do D4 emite|i.estado in ('registrada', 'aguardando', 'emitindo') and|false and
M
exit $f; fi
node --test --test-force-exit --experimental-strip-types --no-warnings --test-reporter=spec "$D8D/retorno-nativo.test.mjs" > "$X/s" 2>&1
sed '/failing tests/,$d' "$X/s" | grep -E '^(✔|✖) RT8-' | sed 's/ ([0-9.]*ms)//' | tee "$X/r"; echo "retorno nativo: $(grep -c '^✔' "$X/r") aprovados, $(grep -c '^✖' "$X/r") reprovados"
[ -s "$X/r" ] && ! grep -q '^✖' "$X/r" || { sed -n '/failing tests/,$p' "$X/s" | grep -v node: | head -${LINHAS:-60}; [ -s "$X/r" ] || head -20 "$X/s"; exit 1; }
