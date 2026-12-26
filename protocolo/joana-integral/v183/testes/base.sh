#!/bin/bash
# LABORATÓRIO (PG16 descartável, só socket local; nada alcança o real). Peças lidas do git por SHA, sem copiar para o ramo:
#   2ac9cda ritmo-central (bancada da Central real: 76db4fc/916b55f/c00ed23) · e8b99c1 joana_operacional · 3ff0307 eventos v0.2
#   916b55f schema público + pts_hml_joana_v2 (a mesma versão que o MCP v22 importa)
# Do próprio ramo: canal do Estúdio (D4), Joana integral v1 → v1.1 → v1.3 → v1.5, estado v1.8.2-r2 e o delta v1.8.3.
# Deixa: jn183 (com o delta instalado, DESLIGADO), jn182 (sem o delta), $PSQL, $X, $FONTE.
AQ=$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd); V=$(cd "$AQ/.." && pwd); J=$(cd "$V/.." && pwd); RP=$(git -C "$AQ" rev-parse --show-toplevel 2>/dev/null || echo "${REPO_GIT:?}")
RIT=2ac9cda2189bc82e323cb4c9498de3b02193d39b; OPE=e8b99c17ba985f1f282b7b314885c0855acea8b1; EVE=3ff030704c061522a7f42dabe5a6e99f4ad5964d; MCP=916b55facd3a19de0a9e8828d993780d8db20876
for s in $RIT $OPE $EVE $MCP; do git -C "$RP" cat-file -e $s 2>/dev/null || git -C "$RP" fetch -q origin $s; done
RC=$(mktemp -d); git -C "$RP" archive $RIT ritmo-central | tar -x -C "$RC"; sed -i "s|^REPO=\$(cd [^;]*;|REPO=$RP;|" "$RC/ritmo-central/testes/base.sh"
sed -i "s|RITMO=\${RITMO:-\$REPO/ritmo-central/sql}|RITMO=$RC/ritmo-central/sql|" "$RC/ritmo-central/testes/base.sh"
source "$RC/ritmo-central/testes/base.sh" > /dev/null
trap 'parar_pg; rm -rf "$T" "$X" "$RC"' EXIT
mkdir "$X/m"; git -C "$RP" archive $MCP supabase | tar -x -C "$X/m"; git -C "$RP" show $EVE:supabase/prova/prova_eventos_v02.sql > "$X/ev02.sql"; git -C "$RP" show $OPE:operacional-joana/sql/joana_operacional.sql > "$X/jo.sql"
cp "$RP/joana-estudio-d4/sql/d4_joana_estudio.sql" "$RP/joana-estudio-d4/testes/apoio/01_stubs_storage.sql" "$RP/joana-estudio-d4/testes/apoio/10_ficticios.sql" "$X/"; chmod -R a+rX "$X"
export X FONTE
ap2() { sed -E 's/^\s*create extension if not exists (pg_cron|pg_net)[^;]*;/-- &/I' "$2" > "$X/z.sql"; chmod a+r "$X/z.sql"; $PSQL -d "$1" -q -v ON_ERROR_STOP=1 -f "$X/z.sql" > /dev/null 2> "$X/erro" || { echo "FALHA ao aplicar $2: $(grep -v NOTICE "$X/erro" | head -3)"; exit 1; }; }
$PSQL -q -c "create database jn182 template molde"
S=$X/m/supabase
for f in "$X/01_stubs_storage.sql" $S/schema.sql $S/estudio_publico_v1.sql $S/mcp_joana.sql $S/pts_hml_joana_v2.sql "$X/10_ficticios.sql" "$X/d4_joana_estudio.sql" "$X/jo.sql" "$X/ev02.sql" "$J/sql/joana_integral_v1.sql"; do ap2 jn182 "$f"; done
# papel em mcp_acessos: coluna que o HML já tem (v2.3 do MCP)
$PSQL -d jn182 -q -c "alter table public.mcp_acessos add column if not exists papel text not null default 'renato'"
node "$RP/joana-estudio-d4/testes/apoio/acessos-ficticios.mjs" > "$X/ac.sql"; ap2 jn182 "$X/ac.sql"
# o que a v1.1 exige da implantação experimental (arquivos no repositório privado): só os nomes; nada disso é usado pelos testes
echo "create table joana_memoria.ensaio_api (id bigserial primary key, resultado jsonb); create function public.ji_ensaio(integer, text, text, jsonb) returns jsonb language sql as 'select null::jsonb';
  alter table estudio_joana.eventos disable trigger joana_integral_imediato;" > "$X/ens.sql"; ap2 jn182 "$X/ens.sql"
for f in v11/joana_integral_v1_1_tst.sql v12/joana_integral_v1_2_imagens.sql v13/joana_integral_v1_3_d4.sql v14/joana_integral_v1_4_imagens.sql v15/joana_integral_v1_5_d4v55.sql v182/joana_integral_v1_8_2_estado.sql; do ap2 jn182 "$J/$f"; done
# titular FICTÍCIO (Ana), login fictício da Joana, TST ligado como na ativação de 21/12
echo "select vault.create_secret('segredo-de-teste', 'joana_integral_segredo');
  update joana_memoria.config set valor = '\"00000000-0000-4000-a000-00000000a001\"' where chave = 'renato_uid';
  update joana_memoria.config set valor = '\"00000000-0000-4000-a000-00000000d0a1\"' where chave = 'login_mcp';
  update joana_memoria.config set valor = '\"http://local/joana-integral-tst\"' where chave = 'url_funcao'; update joana_memoria.config set valor = 'true' where chave = 'ligada';
  alter table estudio_joana.eventos enable trigger joana_integral_imediato;" > "$X/cfg.sql"; ap2 jn182 "$X/cfg.sql"
# r9.1: como o HML — login_mcp VAZIO antes e depois da instalação (a resposta segue pela trava, C-9); com o vínculo (VINCULO=1, padrão) a identidade da Joana vai para encaminhar_login
if [ "${VINCULO:-1}" != x ]; then echo "update joana_memoria.config set valor = 'null' where chave = 'login_mcp';" > "$X/vinc0.sql"; chmod a+r "$X/vinc0.sql"; ap2 jn182 "$X/vinc0.sql"; fi
$PSQL -q -c "create database jn183 template jn182"; ap2 jn183 "${SQL183:-$V/joana_integral_v1_8_3_encaminhar.sql}"
if [ "${VINCULO:-1}" = 1 ]; then echo "update joana_memoria.config set valor = '\"00000000-0000-4000-a000-00000000d0a1\"' where chave = 'encaminhar_login';" > "$X/vinc.sql"; chmod a+r "$X/vinc.sql"; ap2 jn183 "$X/vinc.sql"; fi
cp "$V"/*.sql "$X/"; chmod a+r "$X"/*.sql
