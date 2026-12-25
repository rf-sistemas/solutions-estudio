#!/bin/bash
# Uso: DENO=caminho bash lembrete-confirmada-d4/testes/rodar.sh      cerca de 3 min. Testes focais do CN-2 sobre o pacote 8712f73. Só laboratório.
# GERAR=1 regrava sql/conferir.sql. Requisitos: os de integracao-comunicacao-d4/testes/rodar.sh.
PASTA_CN2=$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd); SO_JUNTO=1 source "$PASTA_CN2/../integracao-comunicacao-d4/testes/base.sh"; set +e; F=0; export DENO=${DENO:-deno}; P="$REPO/integracao-comunicacao-d4"
export CN2="$PASTA_CN2/sql/lembrete_confirmada.sql" CN2_VOLTA="$PASTA_CN2/sql/lembrete_confirmada_volta.sql"
ok() { if [ "$2" = "$3" ]; then echo "✔ $1"; else echo "✖ $1: esperado '${3:0:200}', obtido '${2:0:600}'"; F=1; fi; }
no() { (cd "$T/coord" && MODELO=$2 node --test --experimental-strip-types --no-warnings --test-reporter=tap ${4:+--test-name-pattern="$4"} "$3" > "$T/r.$1" 2>&1); }   # saída, banco, arquivo, filtro
suite() { local k p=(); for k in 0 1 2; do PARTES=3 PARTE=$k no $1.$k $2 "$3" & p+=($!); done; wait "${p[@]}"; cat "$T"/r.$1.[0-2] | grep -E '^(not )?ok [0-9]+ - (LC|IC)-' | sed -E 's/^not ok [0-9]+ -/✖/; s/^ok [0-9]+ -/✔/' | sort -k2 > "$T/p.$1"; }
arq() { [ "$1" = CHAVE ] && { echo "$CD/chave-teste.sql"; return; }; local d="$T/rot/${1%%:*}/${1#*:}"; [ -f "$d" ] || { mkdir -p "$(dirname "$d")"; git -C "$REPO" show "$1" > "$d"; chmod -R a+rX "$T/rot"; }; echo "$d"; }
passos() { grep -E '^[0-9]{2} \|' "$P/ROTEIRO-CONJUNTO.txt" | tr -d ' '; }
retrato() { q $1 "select p.oid::regprocedure||' '||md5(pg_get_functiondef(p.oid))||' '||coalesce(p.proacl::text,'-') from pg_proc p join pg_namespace n on n.oid=p.pronamespace where n.nspname in ('pts_hml','public','estudio_joana','prova_eventos','joana_memoria') and p.prokind='f' order by 1"
  q $1 "select c.oid::regclass||' '||c.relkind::text||' '||coalesce(c.relacl::text,'-') from pg_class c join pg_namespace n on n.oid=c.relnamespace where n.nspname in ('pts_hml','public','estudio_joana','prova_eventos','joana_memoria') order by 1"
  q $1 "select tgrelid::regclass||' '||tgname||' '||md5(pg_get_triggerdef(oid)) from pg_trigger where not tgisinternal order by 1"; q $1 "select to_jsonb(c)::text from prova_eventos.canal_config c" 2>/dev/null; }
igual() { diff <(retrato $1) <(retrato $2) | head -5; }

echo "== instalação e volta, sobre os 19 passos do pacote"
ok "R-01 o pacote 8712f73 não foi tocado neste ramo" "$(git -C "$REPO" diff --name-only 8712f73 -- . ':!lembrete-confirmada-d4')" ""
clone r1 hml; passos | while IFS='|' read -r n i v; do um r1 "$(arq $i)"; done > "$T/ida"; clone r2 r1; ok "R-02 passo 20: entra depois dos 19, desligado, e muda uma função só" "$(cat "$T/ida"; um r2 "$CN2"; diff <(retrato r1) <(retrato r2) | grep '^>' | sed -E 's/^> //; s/ [0-9a-f]{32}.*//'; q r2 "select ligado from prova_eventos.canal_config")" "$(printf 'prova_eventos_canal(text,jsonb)\nf')"
clone r3 r2; ok "R-03 duas vezes é recusado e nada muda" "$(um r3 "$CN2" | grep -c 'já instalado'; igual r3 r2)" 1
ok "R-04 volta do passo 20: o pacote, idêntico; repetida, é recusada" "$(um r3 "$CN2_VOLTA"; igual r3 r1; um r3 "$CN2_VOLTA" | grep -c 'não está instalado')" 1
clone r4 r2; ok "R-05 depois, a volta inteira do pacote: o HML relatado, idêntico" "$(um r4 "$CN2_VOLTA"; passos | tac | while IFS='|' read -r n i v; do [ "$v" = - ] || um r4 "$(arq $v)"; done; igual r4 hml)" ""
clone r5 hml; for n in 01 02; do um r5 "$(arq $(passos | awk -F'|' -v n=$n '$1 == n {print $2}'))"; done; ok "R-06 antes ou depois do ajuste do passo 03: a mesma função" "$(um r5 "$CN2"; passos | sed 1,2d | while IFS='|' read -r n i v; do um r5 "$(arq $i)"; done; igual r5 r2)" ""
ok "R-07 sem a comunicação contínua, ida e volta param com o motivo e nada muda" "$(clone r6 hml; um r6 "$CN2" | grep -c 'falta a comunicação'; um r6 "$CN2_VOLTA" | grep -c 'fora de ordem'; igual r6 hml)" "$(printf '1\n1')"
MD=$(q r2 "select md5(prosrc) from pg_proc where oid = 'public.prova_eventos_canal(text,jsonb)'::regprocedure")
cat > "$T/conferir.sql" <<SQL
-- SÓ LEITURA. Depois do passo 20 (CN-2): "t". Gerado por testes/rodar.sh. Com o passo 20, a linha prova_eventos_canal de integracao-comunicacao-d4/sql/conferir_conjunto.sql
-- passa a dar "f": é a única que pode, e quem vale para ela é esta conferência.
select 'prova_eventos_canal(text,jsonb) com o CN-2' as funcao, coalesce((select md5(prosrc) = '$MD' from pg_proc where oid = to_regprocedure('public.prova_eventos_canal(text,jsonb)')), false) as ok;
SQL
[ -z "${GERAR:-}" ] || cp "$T/conferir.sql" "$PASTA_CN2/sql/conferir.sql"
ok "R-08 conferência: f antes, t depois; na do pacote, só a linha desta função muda" "$(diff "$T/conferir.sql" "$PASTA_CN2/sql/conferir.sql"; for b in r1 r2; do $PSQL -d $b -At -f "$PASTA_CN2/sql/conferir.sql"; done; $PSQL -d r2 -At -f "$P/sql/conferir_conjunto.sql" | grep '|f$')" "$(printf 'prova_eventos_canal(text,jsonb) com o CN-2|f\nprova_eventos_canal(text,jsonb) com o CN-2|t\nprova_eventos_canal(text,jsonb)|f')"

LC="$PASTA_CN2/testes/lembrete.test.mjs"; clone cn2 junto; ap cn2 "$CN2"
echo "== casos do CN-2"; suite lc cn2 "$LC"; cat "$T/p.lc"; ok "casos" "$(grep -c '^✔' "$T/p.lc")" 12; grep -q '^✖' "$T/p.lc" && grep -hE -A10 '^  error:' "$T"/r.lc.[0-2] | cut -c1-300
echo "== a integração já aprovada, com o CN-2 instalado"; suite ic cn2 "$P/testes/integracao.test.mjs"; ok "os 22 casos de integracao.test.mjs passam" "$(grep -c '^✔' "$T/p.ic") $(grep '^✖' "$T/p.ic")" "22 "
echo "== sem o CN-2 (pacote como está): o defeito aparece"; suite sem junto "$LC"; grep '^✖' "$T/p.sem"; ok "falham LC-01 a 04 e 06 a 11 (o LC-12 parte da volta e não se aplica aqui)" "$(grep "^✖" "$T/p.sem" | grep -v LC-12 | grep -oE 'LC-[0-9]+' | tr '\n' ' ')" "LC-01 LC-02 LC-03 LC-04 LC-06 LC-07 LC-08 LC-09 LC-10 LC-11 "
echo "== defeitos plantados"
planta() { clone pl$1 cn2; $PSQL -d cn2 -At -c "select pg_get_functiondef('public.prova_eventos_canal(text,jsonb)'::regprocedure)" > "$T/d$1.sql"
  X="$3" Y="$4" node -e 'const f=require("fs"),t=f.readFileSync(process.argv[1],"utf8");if(t.split(process.env.X).length!==2)process.exit(3);f.writeFileSync(process.argv[2],t.replace(process.env.X,()=>process.env.Y))' "$T/d$1.sql" "$T/m$1.sql" || { echo "✖ $2: trecho não encontrado uma vez"; return; }
  chmod a+r "$T/m$1.sql"; ap pl$1 "$T/m$1.sql"; no m$1 pl$1 "$LC" "$5"; local p=$(grep -E '^not ok' "$T/r.m$1" | grep -oE 'LC-[0-9]+' | tr '\n' ' '); [ -n "$p" ] && echo "✔ defeito pego por $p· $2" || echo "✖ ESCAPOU · $2"; }
{ planta 1 "a espera conta da entrega" "max(greatest(v.entregue_em, v.confirmado_em))" "max(coalesce(v.entregue_em, v.confirmado_em))" LC-03 &
planta 2 "confirmado sem 2xx não conta como entregue" "and (v.entregue_em is not null or v.confirmado_em is not null);" "and v.entregue_em is not null;" LC-04 &
planta 3 "o aviso confirmado continua sendo tentado" "v.confirmado_em is not null and v.entregue_em is null and v.tentativas < 5" "false" LC-04 & wait
planta 4 "sem limite de lembretes" "num > cardinality(c.esperas) or clock_timestamp() < ult + c.esperas[num]" "clock_timestamp() < ult + c.esperas[least(num, 4)]" LC-02 &
planta 5 "a situação esconde que os lembretes acabaram" "when x.ultimo >= cardinality(c.esperas) then 'lembretes_esgotados'" "" LC-02 &
planta 6 "lembra em cima de quem está atendendo" "or m.reservado_ate > clock_timestamp()" "" LC-09 & wait; } | tee "$T/pl"
grep -q '^✖' "$T/pl" && F=1; ok "defeitos pegos" "$(grep -c '^✔' "$T/pl")" 6; ok "nenhum impasse (deadlock) no registro do banco" "$(grep -c 'deadlock detected' "$TMP/log")" 0
[ $F = 0 ] && echo "RESULTADO: tudo certo" || echo "RESULTADO: HÁ FALHA"; exit $F
