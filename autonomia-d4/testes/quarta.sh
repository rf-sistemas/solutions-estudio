# D4 · 4ª missão (parecer D3 0316ba8) — partes em shell: concorrência real com duas sessões (X-5, H3-X), reversão pelos cabeçalhos (H-4),
# bancos da suíte quarta.test.mjs e o banco com o canal direto Ed25519 REAL do D1 (solutions-tests a8c8798, só estrutura, sem rede).
# Chamado por ciclo.sh (usa $PSQL, $R, $T). Nada aqui usa fixture_local, exceto para abrir a JANELA/2 (que no real exige a passkey).
SQL4="$R/autonomia-d4/sql"
ordq() { echo "jsonb_build_object('conferida',true,'origem','${3:-joana_mcp}','humano','joana','assinatura','{}'::jsonb,'ord',jsonb_build_object('versao','ORD/1','ordem_id','$1','emissor','${4:-joana}','chave_id','j1','classe','hml_baixo_risco','para','dev1-claude','tipo','executar','tarefa','TSK-20261213-DEV102','texto','[finalidade: $2] x','emitida_em',now(),'expira_em',now()+interval '6 hours'))"; }
janela() { $PSQL -d $1 -At -q -c "set pts_hml.fixture_local = on; select public.pts_central_janela('abrir', jsonb_build_object('versao','JANELA/2','ord',jsonb_build_object('ordem_id','ORD-20261220-X5JANEL1'),'assinatura','{}'::jsonb,'humano','renato.couto','agentes','{\"dev1-claude\":4}'::jsonb,'teto24','{\"dev1-claude\":12}'::jsonb,'fim',now()+interval '4 hours'))->>'status'" >/dev/null; }
id_de() { $PSQL -d $1 -At -c "select id from pts_hml.ordens where ordem_id='$2'"; }
nac() { $PSQL -d $1 -At -c "select count(*) from pts_hml.acionamentos_central where agente='dev1-claude'"; }
# contraprova: a MESMA proposta sem a trava por agente (e sem a reserva) — o que o D3 auditou no 8abf33b
python3 - "$SQL4/d4_central_seguro.sql" /tmp/d4_sem_trava_agente.sql <<'PY'
import sys; s=open(sys.argv[1]).read()
s=s.replace("perform pg_advisory_xact_lock(hashtext('central-acionamento:' || (q->>'para')));","")
s=s.replace("if ag is not null then perform pg_advisory_xact_lock(hashtext('central-acionamento:' || ag)); end if;","")
i=s.index("-- H-1: reserva"); k=s.index(") then", i); s=s[:i]+"or false"+s[k+1:]
assert "central-acionamento:" not in s.split("$$")[1]; open(sys.argv[2],"w").write(s)
PY
x5() {   # modo (retomada|emitir|seguro) variante (d4|sem)
  local modo=$1 var=$2 db=x5_$1_$2
  $PSQL -q -c "create database $db template hml"
  [ $var = sem ] && $PSQL -d $db -q -v ON_ERROR_STOP=1 -f /tmp/d4_sem_trava_agente.sql >/dev/null
  if [ $modo != emitir ]; then
    $PSQL -d $db -At -q -c "select public.pts_central('emitir', $(ordq ORD-20261220-X5AAAAA1 fa))" >/dev/null
    $PSQL -d $db -At -q -c "select public.pts_central('emitir', $(ordq ORD-20261220-X5BBBBB1 fb))" >/dev/null
  fi
  janela $db
  if [ $modo = emitir ]; then
    ( $PSQL -d $db -At -q -c "begin; select (r->>'acionar')||'/'||coalesce(r->>'adiada','-') from (select public.pts_central_d4('emitir_unico', $(ordq ORD-20261220-X5CCCCC1 fc)) r) x; select pg_sleep(2); commit;" > /tmp/x5.a 2>&1 ) &
    sleep 0.5
    $PSQL -d $db -At -q -c "select (r->>'acionar')||'/'||coalesce(r->>'adiada','-') from (select public.pts_central_d4('emitir_unico', $(ordq ORD-20261220-X5DDDDD1 fd)) r) x" > /tmp/x5.b 2>&1; wait
  else
    local op=acionar_retomada; [ $modo = seguro ] && op=acionar_seguro
    local ia=$(id_de $db ORD-20261220-X5AAAAA1) ib=$(id_de $db ORD-20261220-X5BBBBB1)
    ( $PSQL -d $db -At -q -c "begin; select coalesce(public.pts_central_d4('$op', '{\"id\":$ia,\"quem\":\"joana\"}')->>'acionar','false'); select pg_sleep(2); commit;" > /tmp/x5.a 2>&1 ) &
    sleep 0.5
    $PSQL -d $db -At -q -c "select coalesce(public.pts_central_d4('$op', '{\"id\":$ib,\"quem\":\"joana\"}')->>'acionar','false')" > /tmp/x5.b 2>&1; wait
  fi
  echo "$(tr -d '\n' < /tmp/x5.a) $(tr -d '\n' < /tmp/x5.b) $(nac $db)"
}
ok() { [ "$2" = "$3" ] && echo "$1 (obtido: $2)" || { echo "$1 FALHA: esperado '$3', obtido '$2'"; exit 1; }; }
ok "X-5a H-1 retomada concorrente de DUAS ordens diferentes do mesmo agente, sem fixture: só uma aciona" "$(x5 retomada d4)" "true false 1"
ok "X-5a' contraprova (sem a trava por agente = 8abf33b): as duas acionam dentro do intervalo" "$(x5 retomada sem)" "true true 2"
ok "X-5b H-1 emitir_unico concorrente de finalidades diferentes do mesmo agente: a 2ª fica ADIADA (sem impedimento)" "$(x5 emitir d4)" "true/- false/true 0"
ok "X-5b' contraprova (sem a trava por agente): as duas saem para acionar" "$(x5 emitir sem)" "true/- true/- 0"
ok "X-5c H-1 acionar_seguro concorrente (logo após emitir) de duas ordens do mesmo agente: só uma aciona" "$(x5 seguro d4)" "true false 1"
ok "X-5c' contraprova (sem a trava por agente)" "$(x5 seguro sem)" "true true 2"
[ "$($PSQL -d x5_emitir_d4 -At -c "select count(*) from pts_hml.ordens where estado='impedida'")" = 0 ] && echo "X-5d nenhuma das corridas gerou impedimento" || { echo "X-5d FALHA"; exit 1; }

# ---- H-3: a duplicidade fecha em TODAS as rotas (gatilho opcional d4_ordem_unica.sql), inclusive na rota crua concorrente ----
$PSQL -q -c "create database rotas_base template hml"; $PSQL -d rotas_base -q -v ON_ERROR_STOP=1 -f "$SQL4/d4_ordem_unica.sql" >/dev/null 2>&1
$PSQL -q -c "create database h3_conc template rotas_base"
( $PSQL -d h3_conc -At -q -c "begin; select public.pts_central('emitir', $(ordq ORD-20261220-H3AAAAA1 conc agente dev1-claude))->>'status'; select pg_sleep(2); commit;" > /tmp/h3.a 2>&1 ) &
sleep 0.5
$PSQL -d h3_conc -At -q -c "select public.pts_central('emitir', $(ordq ORD-20261220-H3BBBBB1 conc agente dev1-claude))->>'status'" > /tmp/h3.b 2>&1 || true; wait
r="$(tr -d '\n' < /tmp/h3.a) $(grep -q 'NÃO EMITIR' /tmp/h3.b && echo recusada || tr -d '\n' < /tmp/h3.b) $($PSQL -d h3_conc -At -c "select count(*) from pts_hml.ordens where texto like '[finalidade: conc]%'")"
ok "H3-X rota crua pts_central('emitir') (painel/agente/RPC), duas sessões ao mesmo tempo, com o gatilho: 201 e recusa, 1 ordem" "$r" "201 recusada 1"
for d in h3_rotas h3_sem; do $PSQL -q -c "create database $d template $( [ $d = h3_rotas ] && echo rotas_base || echo hml )"; done

# ---- H-4: reversão = exatamente as 4 funções, seguindo os cabeçalhos ao pé da letra ----
cab() { grep -E '^--' "$1" | grep -oE 'drop (function|trigger) [^;]+;' ; }
hdr=$( (cab "$SQL4/d4_fila_classificada.sql"; cab "$SQL4/d4_central_seguro.sql") | sed 's/if exists //' | sort -u)
vol=$(grep -oE 'drop function [^;]+;' "$SQL4/d4_volta.sql" | sed 's/if exists //' | grep -vE 'd4_ordem_unica\(\)|d4_ordem_reativa|d4_projeto_guarda|d4_repo_incompativel' | sort -u)   # G-3: d4_volta também derruba o gatilho opcional (testado em final.sh)
[ "$hdr" = "$vol" ] && [ "$(echo "$vol" | wc -l)" = 5 ] && echo "H4-1 os cabeçalhos das duas propostas e sql/d4_volta.sql listam as MESMAS 5 funções (4 + d4_repos_do_projeto do S20-1)" || { echo "H4-1 FALHA"; echo "$hdr"; echo "--"; echo "$vol"; exit 1; }
lst4() { $PSQL -d "$1" -At -c "select n.nspname||'.'||p.proname||'('||pg_get_function_identity_arguments(p.oid)||') '||md5(pg_get_functiondef(p.oid)) from pg_proc p join pg_namespace n on n.oid=p.pronamespace where n.nspname in ('pts_hml','public') and p.proname not like 'pts_hml_joana%' order by 1"
  $PSQL -d "$1" -At -c "select tgrelid::regclass||' '||tgname||' '||md5(pg_get_triggerdef(oid)) from pg_trigger where not tgisinternal order by 1"; }
$PSQL -q -c "create database h4_sem template jbase"; $PSQL -q -c "create database h4_volta template jbase"
for f in d4_fila_classificada d4_central_seguro d4_ordem_unica d4_fila_classificada d4_central_seguro d4_ordem_unica; do $PSQL -d h4_volta -q -v ON_ERROR_STOP=1 -f "$SQL4/$f.sql" >/dev/null 2>&1; done
$PSQL -d h4_volta -q -v ON_ERROR_STOP=1 -f "$SQL4/d4_ordem_unica_volta.sql" >/dev/null; $PSQL -d h4_volta -q -v ON_ERROR_STOP=1 -f "$SQL4/d4_volta.sql" >/dev/null 2>&1
[ -z "$(diff <(lst4 h4_sem) <(lst4 h4_volta))" ] && echo "H4-2 aplicar tudo 2 vezes e voltar (2 + 4 drops) deixa funções E gatilhos idênticos à Central sem as propostas" || { echo "H4-2 FALHA"; diff <(lst4 h4_sem) <(lst4 h4_volta) | head; exit 1; }
$PSQL -q -c "create database h4_lit template jbase"
for f in d4_fila_classificada d4_central_seguro; do $PSQL -d h4_lit -q -v ON_ERROR_STOP=1 -f "$SQL4/$f.sql" >/dev/null; done
echo "$hdr" | $PSQL -d h4_lit -q -v ON_ERROR_STOP=1 -f - >/dev/null
[ -z "$(diff <(lst4 h4_sem) <(lst4 h4_lit))" ] && echo "H4-3 contraprova do A-6: seguir os cabeçalhos ao pé da letra já não deixa sobra (d4_finalidade incluída)" || { echo "H4-3 FALHA"; exit 1; }

# ---- bancos da suíte Node (H-2, H-3, item 8) ----
for d in q_h2_7 q_h2_15 q_h2_30 q_h2_trunc q_enc q_enc_venc q_enc_pol q_disp; do $PSQL -q -c "create database $d template hml"; done
# ---- canal direto Ed25519 REAL do D1 (solutions-tests @a8c8798, d1/sql/d3-direto-*.sql), aplicado só no descartável ----
ST="$R/../solutions-tests"; CD=a8c87988b73f38c65c19935e12f5a839ee9a4c45; CDP=homologacao/od016/canal-direto-ed25519-20261219/d1/sql
if git -C "$ST" cat-file -e $CD^{commit} 2>/dev/null; then
  $PSQL -q -c "create database cdbase template jbase"
  for f in d3-direto-tabelas d3-direto-edge; do git -C "$ST" show $CD:$CDP/$f.sql | sed 's/__PROJETO__/hmlprojetodescartav1/' | $PSQL -d cdbase -q -v ON_ERROR_STOP=1 -f - >/dev/null; done
  for f in "$T/apoio/20_estado_hml_20261220.sql" "$R/supabase/pts_hml_joana_v2.sql" "$SQL4/d4_fila_classificada.sql" "$SQL4/d4_central_seguro.sql"; do $PSQL -d cdbase -q -v ON_ERROR_STOP=1 -f "$f" >/dev/null; done
  # o apoio do HML grava {ativo, so_ed25519}; devolve projeto/emissor do D1 (o HML real tem os dois)
  $PSQL -d cdbase -q -c "update pts_hml.config set valor = valor || '{\"projeto\":\"hmlprojetodescartav1\",\"emissor\":\"d3-hml\"}' where chave = 'd3_direto'"
  for d in q_cd1 q_cd2 q_cd3; do $PSQL -q -c "create database $d template cdbase"; done
  export D4_CANAL_DIRETO=$CD
else echo "(canal direto do D1 indisponível: solutions-tests ausente; V5-2 e CD-* pulados)"; fi
D4_PSQL="$PSQL" node --test --test-reporter=spec --test-concurrency=1 "$T/quarta.test.mjs" 2>&1 | grep -vE '^\s*$' | sed -E 's/ \([0-9.]+ms\)$//'
