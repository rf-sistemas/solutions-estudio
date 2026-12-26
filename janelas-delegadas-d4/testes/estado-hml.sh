#!/bin/bash
# A mesma peça sobre o estado relatado do HML: S20 + P-1 + ritmo ligado + conjunto (hml), e com a coordenação do D4 por cima (junto).
# Bancada: claude/d4-conjunto-p1-ritmo @95f4e26, extraída numa pasta temporária, que fica em /tmp ao terminar (nada é apagado aqui).
JD=$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)
PK=$(cd "$JD/.." && pwd)
GIT_DIR=$(git -C "$JD" rev-parse --absolute-git-dir)
export GIT_DIR PORTA=${PORTA:-55861}
B=95f4e26c76769ec2335b13d8515835cc872cae03
git cat-file -e $B 2>/dev/null || git fetch -q origin $B
W=$(mktemp -d)
git archive $B | tar -x -C "$W"
cd "$W" || exit 1
source coordenacao-d4/testes/conjunto/base.sh
set +e
Y=$TMP/jd
mkdir "$Y"
cp "$PK"/sql/*.sql "$Y/"
git show 3a314c8:joana-estudio-d4/testes/apoio/assinar.mjs > "$Y/assinar.mjs"
git show 8712f73:custodia/sql/gerar-chave-banco.mjs > "$Y/gerar.mjs"
git show 8712f73:custodia/sql/d1_passkey_banco.sql > "$Y/pk.sql"
node "$JD/estado-hml-assinar.mjs" "$Y/assinar.mjs" "$PK/cliente/delegacao.mjs" chave > "$Y/c.json"
node "$JD/estado-hml-assinar.mjs" "$Y/assinar.mjs" "$PK/cliente/delegacao.mjs" delegar > "$Y/d.sql"
node "$JD/estado-hml-assinar.mjs" "$Y/assinar.mjs" "$PK/cliente/delegacao.mjs" capacidade > "$Y/cap.sql"
node "$JD/estado-hml-assinar.mjs" "$Y/assinar.mjs" "$PK/cliente/delegacao.mjs" delegar6 > "$Y/d6.sql"
# cadastro de D4 a D8 preparado pelo D7 (a9b6654), com resumo de token fictício: só no banco "junto", que tem a peça de acionamento
D7S=adaptadores-d4-d8/cadastro/saida
for f in cadastro ativar-d6; do git show a9b6654:$D7S/$f.sql > "$Y/$f.sql"; done
git show a9b6654:$D7S/credencial-d6.sql | sed "s/'TOKEN_SHA256'/'$(printf '%064d' 6)'/g" > "$Y/credencial-d6.sql"
MEDE="select public.joana_janelas('verificar', jsonb_build_object('itens', (select jsonb_agg(jsonb_build_object('agente', a, 'item', i, 'ok', true, 'motivo', 'certo')) from unnest(array['dev1-claude','desenvolvedor-3','desenvolvedor-6']) a, unnest(array['rotina','ponte','ordens_joana','conector']) i)))->>'status'"
FALTAS="select coalesce(string_agg(f->>'codigo', ',' order by o), 'pronto') from jsonb_array_elements(pts_hml.jd_prontidao('desenvolvedor-6')->'faltas') with ordinality x(f, o)"
node "$Y/gerar.mjs" "$Y/c.json" > "$Y/chave.sql"
chmod -R a+rX "$TMP"
$PSQL -q -c "create database hml template hoje"
for f in $D1_IDA "$RI/ligar.sql"; do ap hml "$f"; done
falhas=0
ok() { if [ "$2" = "$3" ]; then echo "✔ $1"; else echo "✖ $1: $2"; falhas=$((falhas+1)); fi; }
FOTO="select md5(string_agg(x, '|' order by x)) from (select p.oid::regprocedure||md5(pg_get_functiondef(p.oid))||coalesce(p.proacl::text,'') x from pg_proc p join pg_namespace n on n.oid=p.pronamespace where n.nspname in ('pts_hml','public') and p.prokind='f' union all select pg_get_triggerdef(oid) from pg_trigger where not tgisinternal union all select chave||valor::text from pts_hml.config) z"
for b in hml junto; do
  um $b "$Y/chave.sql"; um $b "$Y/pk.sql"
  q $b "update pts_hml.janelas set encerrada_em = now(), motivo_fim = 'bancada' where encerrada_em is null" > /dev/null
  if [ $b = junto ]; then for f in cadastro credencial-d6 ativar-d6; do ok "$b: D7 $f" "$(um $b "$Y/$f.sql")" ""; done; fi
  a=$(q $b "$FOTO")
  ok "$b: instala" "$(um $b "$Y/janelas_delegadas.sql")" ""
  ok "$b: conferir.sql tudo certo" "$($PSQL -d $b -At -f "$Y/conferir.sql" | grep -vc '|t$')" 0
  um $b "$Y/ligar.sql"
  ok "$b: delega" "$($PSQL -d $b -At -f "$Y/d.sql")" 201
  ok "$b: sem conferência da função, não abre" "$(q $b "select public.joana_janelas('abrir', '{\"agente\":\"dev1-claude\"}')->>'codigo'")" rotina
  ok "$b: a função registra a conferência" "$(q $b "$MEDE")" 200
  ok "$b: abre D1 e D3 juntas" "$(q $b "select string_agg(public.joana_janelas('abrir', jsonb_build_object('agente', a))->>'status', ',') from unnest(array['dev1-claude','desenvolvedor-3']) a")" 201,201
  ok "$b: renova" "$(q $b "select public.joana_janelas('renovar', jsonb_build_object('agente', 'dev1-claude'))->>'codigo'")" renovada
  ok "$b: rodada sem erro" "$(q $b "select public.joana_janelas('rodada')->>'status'"),$(q $b "select count(*) from pts_hml.alertas where tipo = 'jd_erro'")" 200,0
  ok "$b: leitura antiga vê as duas" "$(q $b "select count(*) from jsonb_object_keys(public.pts_central_janela('situacao', '{}') #> '{aberta,agentes}')")" 2
  ok "$b: capacidade 100 com janelas abertas" "$($PSQL -d $b -At -f "$Y/cap.sql")" 201
  ok "$b: política e canal no nível novo" "$(q $b "select string_agg((pts_hml._central_politica(agente)->>'teto_24h') || '/' || limite_dia, ',' order by agente) from pts_hml.canais where agente in ('dev1-claude', 'desenvolvedor-3')")" 50/20,100/50
  ok "$b: as duas janelas seguem abertas e a rodada sem erro" "$(q $b "select count(*) from pts_hml.janelas where encerrada_em is null"),$(q $b "select public.joana_janelas('rodada')->>'status'"),$(q $b "select count(*) from pts_hml.alertas where tipo = 'jd_erro'")" 2,200,0
  if [ $b = junto ]; then
    ok "$b: delega também o D6, com o cadastro do D7" "$($PSQL -d $b -At -f "$Y/d6.sql")" 201
    q $b "insert into pts_hml.config (chave, valor) values ('d4_acionamento', '{\"ligado\": false}')" > /dev/null
    ok "$b: D6 com o interruptor real desligado" "$(q $b "$FALTAS"),$(q $b "select public.joana_janelas('abrir', '{\"agente\":\"desenvolvedor-6\"}')->>'status'")" interruptor,403
    q $b "update pts_hml.config set valor = '{\"ligado\": true}' where chave = 'd4_acionamento'" > /dev/null
    ok "$b: D6 pronto e janela aberta" "$(q $b "$FALTAS"),$(q $b "select public.joana_janelas('abrir', '{\"agente\":\"desenvolvedor-6\"}')->>'status'")" pronto,201
    q $b "update pts_hml.d4_ac_perfis set pausado = true, pausa_motivo = 'bancada' where agente = 'desenvolvedor-6'" > /dev/null
    ok "$b: D6 pausado no pacote de acionamento: espera, sem gastar" "$(q $b "select pts_hml._jd_recusa('desenvolvedor-6', null)->>'motivo'"),$(q $b "select count(*) from pts_hml.acionamentos_central where agente = 'desenvolvedor-6'")" sem_janela,0
    q $b "delete from pts_hml.config where chave = 'd4_acionamento'; update pts_hml.d4_ac_perfis set pausado = false, pausa_motivo = null where agente = 'desenvolvedor-6'" > /dev/null
  fi
  ok "$b: revoga e fecha" "$(q $b "select public.joana_janelas('revogar', jsonb_build_object('origem', 'painel', 'humano', 'renato.couto'))->>'codigo'"),$(q $b "select count(*) from pts_hml.janelas where encerrada_em is null")" revogada,0
  ok "$b: volta" "$(um $b "$Y/janelas_delegadas_volta.sql")" ""
  ok "$b: idêntico ao de antes" "$(q $b "$FOTO")" "$a"
done
echo "estado do HML: $falhas falhas"
[ $falhas = 0 ]
