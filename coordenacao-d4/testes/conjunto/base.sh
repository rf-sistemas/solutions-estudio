#!/bin/bash
# D4 · a coordenação junto com a P-1 (96d00c1), o ritmo (ad4908c) e as correções do conjunto (2b9e43f), do D1. PG16 DESCARTÁVEL, só socket local.
# As peças do D1 são lidas do git por SHA e não são alteradas. Deixa:
#   hoje   = HML relatado pelo D1 em 24 e 25/12: cadeia v5.10, JANELA/2, S20 aplicado, canal do Estúdio, canal direto e sessão única do D3, piloto do D3 ligado
#   d1_d4  = hoje + peças do D1 + coordenação (roteiro ORDEM-HML.txt)        d4_d1 = hoje + coordenação + peças do D1
#   junto  = d1_d4 com o ritmo ligado: é onde os casos rodam
source "$(dirname "${BASH_SOURCE[0]}")/../base.sh"
SP=96d00c1ff6df266cd3ec609f3b97697b83bce1e4 SR=ad4908c003d409a78edf23fbdbbb85512c9292c9 SC=2b9e43f0e6f1cfb4379ba0b6dbebc5551b2c1dd8 SD=76db4fcc0161d18a8176080c212acba7ac329281
Q="$TMP/d1"; mkdir -p "$Q"; for s in $SP:protocolo/conclusao-p1/sql $SR:ritmo-central/sql $SC:conjunto-p1-ritmo/sql $SD:despertar-d3/sql; do
  git cat-file -e ${s%%:*}^{commit} 2>/dev/null || git fetch -q origin ${s%%:*}; git archive ${s%%:*} ${s#*:} | tar -x -C "$Q"; done; chmod -R a+rX "$Q"
P1=$Q/protocolo/conclusao-p1/sql RI=$Q/ritmo-central/sql CJ=$Q/conjunto-p1-ritmo/sql DE=$Q/despertar-d3/sql; export P1 RI CJ DE Q
O=${O:-coordenacao-d4/ORDEM-HML.txt}
passo() { [ "$1" = CHAVE ] && echo "$CD/chave-teste.sql" || echo "$1"; }
um() { $PSQL -d $1 -q -v ON_ERROR_STOP=1 -f "$2" >/dev/null 2>"$TMP/e" || { echo "RECUSADO $(basename $2): $(grep -m1 ERROR "$TMP/e" | cut -c1-250)"; return 1; }; }
varios() { local b=$1 f; shift; for f in "$@"; do um $b "$f" || return 0; done; }
aplicar() { varios $1 $(grep -v '^#' $O | cut -d'|' -f1 | tr -d ' ' | grep -E "${2:-.}" | while read -r f; do passo $f; done); }
voltar() { varios $1 $(grep -v '^#' $O | cut -d'|' -f2 | tr -d ' ' | tac | grep -v '^-$' | grep -E "${2:-.}"); }
D1_IDA="$P1/p1_conclusao_guarda.sql $RI/ritmo.sql $CJ/conjunto.sql"; D1_VOLTA="$CJ/conjunto_volta.sql $RI/ritmo_volta.sql $P1/p1_conclusao_guarda_volta.sql"
S20='^autonomia'; NOVOS='^(acionamento|decisao|coordenacao|custodia)|^CHAVE'
q() { $PSQL -d "$1" -At -c "$2"; }

$PSQL -q -c "create database hoje"; ap hoje $AP/00_stubs_supabase.sql "$C/testes/apoio/01_stubs_storage.sql"
for f in $(grep -vE '^\s*(#|$)' supabase/ORDEM.txt); do sed -E 's/^\s*create extension if not exists (pg_cron|pg_net)[^;]*;/-- &/I' "supabase/$f" > "$TMP/x.sql"; chmod a+r "$TMP/x.sql"; ap hoje "$TMP/x.sql"; done; ap hoje supabase/pts_hml_joana_v2.sql
$PSQL -d hoje -q -f $AP/prova_eventos_p0.sql >/dev/null 2>&1 || true; $PSQL -d hoje -q -f $AP/05_fixtures.sql >/dev/null 2>&1 || true
ap hoje supabase/pts_hml_janela2_g1eb1t.sql "$C/testes/apoio/10_ficticios.sql" autonomia-d4/testes/apoio/20_estado_hml_20261220.sql
[ -z "$(aplicar hoje "$S20")" ] || { echo "S20 não entrou"; exit 1; }
$PSQL -d hoje -q -c "delete from pts_hml.config where chave = 'd3_direto'"; for f in d3-direto-tabelas d3-direto-edge; do sed 's/__PROJETO__/hmlprojetodescartav1/' coordenacao-d4/testes/apoio/d3-direto/$f.sql > "$TMP/x.sql"; ap hoje "$TMP/x.sql"; done
$PSQL -d hoje -q -c "create table if not exists public.operadores (email text primary key, nome text, ativo boolean not null default true)" 2>/dev/null
ap hoje "$C/sql/d4_joana_estudio.sql" "$TMP/ch.sql"; node "$C/testes/apoio/acessos-ficticios.mjs" | $PSQL -d hoje -q -v ON_ERROR_STOP=1 -f - >/dev/null
# o D3 como o piloto o deixa: canal da API, emissor válido, chave registrada, sessão única e guarda do despertar, ligado
$PSQL -d hoje -q -v ON_ERROR_STOP=1 >/dev/null <<'S'
update pts_hml.config set valor = valor || '{"ativo": true}' where chave = 'd3_direto';
update pts_hml.emissores set ativo = true, expira_em = now() + interval '7 days' where id = 'd3-hml';
update pts_hml.canais set tipo = 'claude_code_api', ativo = false, limite_dia = 6, intervalo_min = 30 where agente = 'desenvolvedor-3';
insert into pts_hml.d3_documentos (emissor, seq, acao, chave_id, impressao_sha256, publica_spki_b64url, anterior, hash, registros_n, registros_hash, documento, documento_sha256)
  values ('d3-hml', 1, 'registrar', 'd3k1', repeat('a',64), 'MCowBQYDK2VwAyEA-teste', null, repeat('b',64), 0, repeat('0',64), 'D3-CHAVE/1 (teste)', repeat('c',64));
S
ap hoje "$DE/d3_sessao_unica.sql" "$DE/d3_despertar.sql" "$DE/d3_despertar_ligar.sql"
$PSQL -d hoje -q -c "update pts_hml.config set valor = jsonb_set(jsonb_set(valor, '{desenvolvedor-3,teto_24h}', '24'), '{dev1-claude,teto_24h}', '24') where chave = 'central_politica'"
$PSQL -q -c "create database d1_d4 template hoje"; for f in $D1_IDA; do ap d1_d4 "$f"; done; r=$(aplicar d1_d4 "$NOVOS"); [ -z "$r" ] || { echo "$r"; exit 1; }
$PSQL -q -c "create database junto template d1_d4"; ap junto "$RI/ligar.sql"
