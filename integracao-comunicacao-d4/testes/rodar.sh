#!/bin/bash
# Uso: DENO=caminho bash integracao-comunicacao-d4/testes/rodar.sh      cerca de 4 min; SO_CASOS=1 pula a volta e os defeitos plantados (1 min)
# Precisa: Node 22, PostgreSQL 16, deno 2.9.10 (npm i deno@2.9.10), os ramos no git e o solutions-tests ao lado (TESTS=caminho). Só laboratório.
source "$(dirname "${BASH_SOURCE[0]}")/base.sh"; set +e; F=0; export DENO=${DENO:-deno}; Q="$REPO/integracao-comunicacao-d4/testes"
ok() { if [ "$2" = "$3" ]; then echo "✔ $1"; else echo "✖ $1: esperado '${3:0:200}', obtido '${2:0:600}'"; F=1; fi; }
no() { (cd "$T/coord" && node --test --experimental-strip-types --no-warnings --test-reporter=tap ${3:+--test-name-pattern="$3"} "$Q/$2" > "$T/r.$1" 2>&1); }   # no <saída> <arquivo> [filtro]
suite() { local k p=(); for k in 0 1 2 3; do MODELO=$1 PARTES=4 PARTE=$k no $1.$k integracao.test.mjs & p+=($!); done; wait "${p[@]}"; cat "$T"/r.$1.[0-3] | grep -E '^(not )?ok [0-9]+ - IC-' | sed -E 's/^(not )?ok [0-9]+ - /\1|/; s/^not \|/✖ /; s/^\|/✔ /' | sort -k2 > "$T/p.$1"; }
echo "== $($PSQL -d hml -Atc 'select version()' | cut -c1-16), node $(node --version), $($DENO --version | head -1)"
ok "laboratório = HML nas duas funções cujo MD5 o D1 registrou (v0.3)" "$($PSQL -d hml -Atc "select count(*) from pg_proc where (proname, md5(prosrc)) in (('prova_eventos_dev','3d7feca4cb33b1713f6b28dd3baf591c'),('prova_eventos_ciclo','263b61ffec5713ed65db37a61a4745f3'))")" 2
echo "== peças juntas, com os ajustes"; suite junto; cat "$T/p.junto"; grep -q '^✖' "$T/p.junto" && { F=1; grep -hE -A8 '^  error:' "$T"/r.junto.[0-3] | cut -c1-300; }; ok "casos" "$(grep -c '^✔' "$T/p.junto")" 22
export DERRUBAR="su postgres -c '$PGBIN/pg_ctl -D $TMP/data restart -m immediate -w -l $TMP/log'"; [ "$(id -u)" = 0 ] || DERRUBAR="$PGBIN/pg_ctl -D $TMP/data restart -m immediate -w -l $TMP/log"
no queda queda.test.mjs; grep -E '^(not )?ok' "$T/r.queda" | sed -E 's/^not ok 1 -/✖/; s/^ok 1 -/✔/'; grep -q '^ok 1' "$T/r.queda" || F=1
C="$T/s/canal_continuo.sql" CV="$T/s/canal_continuo_volta.sql" AV1="$AJ/ajuste_comunicacao_volta.sql" AV2="$AJ/ajuste_coordenacao_volta.sql"
VOLTA_COMUNICACAO="$AV2 $AV1 $CV" IDA_COMUNICACAO="$C $AJ1 $AJ2" no volta volta.test.mjs; grep -E '^(not )?ok' "$T/r.volta" | sed -E 's/^not ok 1 -/✖/; s/^ok 1 -/✔/'; grep -q '^ok 1' "$T/r.volta" || { F=1; grep -A8 '^  error:' "$T/r.volta"; }
ok "nenhum impasse (deadlock) no registro do banco até aqui" "$(grep -c 'deadlock detected' "$TMP/log")" 0
[ -z "${SO_CASOS:-}" ] || { [ $F = 0 ] && echo "RESULTADO: tudo certo" || echo "RESULTADO: HÁ FALHA"; exit $F; }

echo "== as mesmas peças SEM os ajustes (falham os casos dos três defeitos)"; suite sem_ajuste; grep '^✖' "$T/p.sem_ajuste"; ok "defeitos reproduzidos em IC-09, 10, 17 e 18" "$(grep '^✖' "$T/p.sem_ajuste" | grep -oE 'IC-(09|10|17|18)' | tr '\n' ' ')" "IC-09 IC-10 IC-17 IC-18 "
echo "== e SEM a comunicação contínua f7c38a9 (o que se perde, ou é avisado à toa depois de respondido, só com v0.2, v0.3.1, v28 e coordenação)"; suite sem_canal; grep '^✖' "$T/p.sem_canal"

echo "== instalação e volta"
retrato() { local E="n.nspname in ('pts_hml', 'public', 'estudio_joana', 'prova_eventos', 'joana_memoria')"
  q $1 "select p.oid::regprocedure||' '||md5(pg_get_functiondef(p.oid))||' '||coalesce(p.proacl::text,'-') from pg_proc p join pg_namespace n on n.oid=p.pronamespace where $E and p.prokind='f' order by 1"
  q $1 "select tgrelid::regclass||' '||tgname||' '||tgenabled::text||' '||md5(pg_get_triggerdef(oid)) from pg_trigger where not tgisinternal order by 1"; q $1 "select conrelid::regclass||' '||conname||' '||pg_get_constraintdef(oid) from pg_constraint order by 1"
  q $1 "select c.oid::regclass||' '||c.relrowsecurity||' '||coalesce(c.relacl::text,'-') from pg_class c join pg_namespace n on n.oid=c.relnamespace where $E order by 1"; q $1 "select chave||' '||valor from pts_hml.config order by 1"; q $1 "select jobname||' '||schedule||' '||command from cron.job order by 1"; }
igual() { diff <(retrato $1) <(retrato $2) | head -5; }
ok "V-01 comunicação antes ou depois da coordenação: o mesmo banco" "$(igual avesso junto)" ""
clone a1 junto; ok "V-02 volta só dos ajustes: ficam as peças aprovadas, idênticas" "$(varios a1 $AV2 $AV1; igual a1 sem_ajuste)" ""
ok "V-03 depois, volta de f7c38a9: idêntico ao conjunto sem ela" "$(varios a1 $CV; igual a1 sem_canal)" ""
clone a2 hml; varios a2 $D1_IDA; aplicar a2 "$NOVOS" >/dev/null; ap a2 "$RI/ligar.sql"; ok "V-04 depois, volta do v0.3.1 do D1: fica a coordenação sobre o HML" "$(varios a1 "$T/s/v031_volta.sql"; igual a1 a2)" ""
ok "V-05 depois, volta da coordenação e das peças do D1, parando antes do S20: o HML de hoje, idêntico" "$(voltar a1 "$NOVOS"; varios a1 $RI/desligar.sql $D1_VOLTA; igual a1 hml)" ""
clone a3 junto; ok "V-06 volta só da coordenação (o ajuste dela primeiro): a comunicação fica inteira" "$(varios a3 $AV2; voltar a3 "$NOVOS"; varios a3 $RI/desligar.sql $D1_VOLTA; clone a4 hml; varios a4 "$T/s/v031.sql" "$C" "$AJ1"; igual a3 a4)" ""
clone a5 junto; ok "V-07 instalar os ajustes duas vezes é recusado" "$(varios a5 "$AJ1"; varios a5 "$AJ2")" "$(echo "RECUSADO ajuste_comunicacao.sql: $(um a5 "$AJ1" | sed 's/^[^:]*: //')"; echo "RECUSADO ajuste_coordenacao.sql: $(um a5 "$AJ2" | sed 's/^[^:]*: //')")"
ok "V-08 sem a peça de base, cada ajuste e cada volta param com o motivo" "$(for f in "$AJ1" "$AJ2" "$AV1" "$AV2"; do um hml "$f"; done | grep -cE 'falta a (comunicação|coordenação)|volta fora de ordem|não está instalada')" 4; ok "V-09 e nenhuma recusa muda nada" "$(igual a5 junto)" ""
clone a6 a4; ok "V-10 canal v5.5 reaplicado por cima desfaz o ajuste dele; aplicar o ajuste de novo recompõe" "$(varios a6 "$REPO/joana-estudio-d4/sql/d4_joana_estudio.sql"; igual a6 a4 | grep -c '^[<>]'; varios a6 "$AJ1"; igual a6 a4)" 2

echo "== defeitos plantados (cada um tem de derrubar um caso)"; n=0; pegos=0
planta() { # nome | função no banco (vazio = v28) | trecho | troca | casos | banco de partida (junto)
  n=$((n + 1)); local b=junto idx=; if [ -n "$2" ]; then b=pl$n; clone $b ${6:-junto}; $PSQL -d $b -At -c "select pg_get_functiondef(p.oid) from pg_proc p join pg_namespace s on s.oid = p.pronamespace where s.nspname || '.' || p.proname = '$2'" > "$T/d$n.sql"; else sed -E "s#\"(\.\./){4}#\"file://$T/v28/#" "$T/v28/protocolo/joana-integral/v18/mcp-estudio-v28/index.ts" > "$T/d$n.sql"; fi
  X="$3" Y="$4" node -e 'const f=require("fs"),t=f.readFileSync(process.argv[1],"utf8");if(t.split(process.env.X).length!==2)process.exit(3);f.writeFileSync(process.argv[2],t.replace(process.env.X,()=>process.env.Y))' "$T/d$n.sql" "$T/m$n.ts" || { echo "✖ $1: trecho não encontrado uma vez"; F=1; return; }
  if [ -n "$2" ]; then chmod a+r "$T/m$n.ts"; ap $b "$T/m$n.ts"; else idx="$T/m$n.ts"; fi
  if [ -n "$idx" ]; then INDICE="$idx" MODELO=$b no m$n integracao.test.mjs "$5"; else MODELO=$b no m$n integracao.test.mjs "$5"; fi
  local p=$(grep -E '^not ok' "$T/r.m$n" | grep -oE 'IC-[0-9]+' | tr '\n' ' '); if [ -n "$p" ]; then echo "✔ defeito pego por $p· $1" ; else echo "✖ ESCAPOU · $1"; fi; }
{ planta "canal anuncia a correção do D3 como mensagem do solicitante" public.prova_eventos_canal "and exists (select 1 from estudio_joana.eventos q where q.seq = rc.evento and q.autor <> 'revisor') and rc.disponivel_em >= c.desde" "and rc.disponivel_em >= c.desde" "IC-09" &
n=1; planta "avulsa encerra a mensagem que espera" public.estudio_joana "coalesce(p->>'avulsa', '') = 'true' then" "false then" "IC-10" &
n=2; planta "avulsa sem a trava de gravação" public.estudio_joana "      perform pg_advisory_xact_lock(hashtext('estudio_joana.cadeia'));   -- toda" "      -- toda" "IC-18" &
n=3; planta "coordenação volta à trava antiga" public.pts_d4_coordenacao "hashtext('estudio_joana.cadeia'))" "hashtext('estudio_joana.msg:' || f.protocolo))" "IC-17" & wait
n=4; planta "resposta vinculada encerra também as anteriores (sem o C-3c)" estudio_joana._recebimento_evento "evento = (new" "evento <= (new" "IC-01" &
n=5; planta "resposta não encerra os avisos ainda em tentativa" public.prova_eventos_canal "v.tentativas < 5 and rc.situacao <> 'pendente'" "false" "IC-06" &
n=6; planta "coordenação avisa sem esperar as mensagens abertas (sem os ajustes: com eles, a trava da avulsa segura sozinha)" public.pts_d4_coordenacao "rc.exige_resposta and rc.situacao = 'pendente'" "false" "IC-08" sem_ajuste &
n=7; planta "v28 sem o login da sessão" "" "    loginMcp: uid," "    " "IC-01" & wait
n=8; planta "v28 com o módulo antigo do canal" "" "9c1c9fed12ad5cd3da9e955df64e080589a458a0/joana-estudio-d4" "916b55facd3a19de0a9e8828d993780d8db20876/joana-estudio-d4" "IC-0[12]" &
n=9; planta "endereço novo não herda a entrega perdida (v0.3 no lugar do v0.3.1)" prova_eventos._dev_herda "where a.id = p_nova and" "where false and a.id = p_nova and" "IC-12" &
n=10; planta "canal não olha a caixa: avisa até a respondida" public.prova_eventos_canal "where rc.situacao = 'pendente' and rc.exige_resposta and exists (select 1 from estudio_joana.eventos q where q.seq = rc.evento and q.autor <> 'revisor') and rc" "where rc" "IC-0[17]" &
n=11; planta "CN-1: canal volta a avisar só o que tem autor solicitante" public.prova_eventos_canal "q.autor <> 'revisor') and rc.disponivel_em" "q.autor = 'solicitante') and rc.disponivel_em" "IC-22" &
n=12; planta "CN-1: avulsa volta a olhar só o que tem autor solicitante" public.estudio_joana "join estudio_joana.eventos q on q.seq = r0.evento and q.autor <> 'revisor'" "join estudio_joana.eventos q on q.seq = r0.evento and q.autor = 'solicitante'" "IC-23" & wait; } | tee "$T/pl"
grep -q '^✖' "$T/pl" && F=1; ok "defeitos pegos" "$(grep -c '^✔' "$T/pl")" 13
[ $F = 0 ] && echo "RESULTADO: tudo certo" || echo "RESULTADO: HÁ FALHA"; exit $F
