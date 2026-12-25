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
  a=$(q $b "$FOTO")
  ok "$b: instala" "$(um $b "$Y/janelas_delegadas.sql")" ""
  ok "$b: conferir.sql tudo certo" "$($PSQL -d $b -At -f "$Y/conferir.sql" | grep -vc '|t$')" 0
  um $b "$Y/ligar.sql"
  ok "$b: delega" "$($PSQL -d $b -At -f "$Y/d.sql")" 201
  ok "$b: abre D1 e D3 juntas" "$(q $b "select string_agg(public.joana_janelas('abrir', jsonb_build_object('agente', a))->>'status', ',') from unnest(array['dev1-claude','desenvolvedor-3']) a")" 201,201
  ok "$b: renova" "$(q $b "select public.joana_janelas('renovar', jsonb_build_object('agente', 'dev1-claude'))->>'codigo'")" renovada
  ok "$b: rodada sem erro" "$(q $b "select public.joana_janelas('rodada')->>'status'"),$(q $b "select count(*) from pts_hml.alertas where tipo = 'jd_erro'")" 200,0
  ok "$b: leitura antiga vê as duas" "$(q $b "select count(*) from jsonb_object_keys(public.pts_central_janela('situacao', '{}') #> '{aberta,agentes}')")" 2
  ok "$b: revoga e fecha" "$(q $b "select public.joana_janelas('revogar', jsonb_build_object('origem', 'painel', 'humano', 'renato.couto'))->>'codigo'"),$(q $b "select count(*) from pts_hml.janelas where encerrada_em is null")" revogada,0
  ok "$b: volta" "$(um $b "$Y/janelas_delegadas_volta.sql")" ""
  ok "$b: idêntico ao de antes" "$(q $b "$FOTO")" "$a"
done
echo "estado do HML: $falhas falhas"
[ $falhas = 0 ]
