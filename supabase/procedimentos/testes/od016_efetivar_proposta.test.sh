#!/bin/bash
# Teste ISOLADO do procedimento od016_efetivar_proposta.sql: sobe um Postgres temporário local (sem rede, sem Supabase),
# cria só public.mcp_propostas e public.regras exatamente como em supabase/mcp_joana.sql, roda o roteiro e confere.
# Uso: bash supabase/procedimentos/testes/od016_efetivar_proposta.test.sh   (precisa de initdb/pg_ctl/psql do PostgreSQL)
set -euo pipefail
AQUI=$(cd "$(dirname "$0")" && pwd); RAIZ=$(cd "$AQUI/../../.." && pwd)
BIN=$(ls -d /usr/lib/postgresql/*/bin 2>/dev/null | sort -V | tail -1); export PATH="$BIN:$PATH"
D=$(mktemp -d); PORTA=$((20000 + RANDOM % 20000)); USR=$(id -un)
COMO=(); [ "$USR" = root ] && { chown -R postgres "$D"; COMO=(runuser -u postgres --); }
trap '"${COMO[@]}" pg_ctl -D "$D/db" -m immediate stop >/dev/null 2>&1 || true; rm -rf "$D"' EXIT
"${COMO[@]}" initdb -A trust -U postgres -D "$D/db" >/dev/null
"${COMO[@]}" pg_ctl -D "$D/db" -o "-p $PORTA -k $D -c listen_addresses=''" -l "$D/log" -w start >/dev/null
q() { psql -h "$D" -p $PORTA -U postgres -d postgres -v ON_ERROR_STOP=1 -qAt "$@"; }
falhas=0; ok() { echo "ok   - $1"; }; nok() { echo "FALHA- $1"; falhas=$((falhas+1)); }
esquema() {
  q -c "set client_min_messages = warning; drop table if exists public.mcp_propostas, public.regras"
  # as duas tabelas, copiadas do arquivo real (blocos create table ... de mcp_joana.sql)
  awk '/create table if not exists public\.(mcp_propostas|regras) /{p=1} p{print} p&&/;[[:space:]]*$/{p=0}' "$RAIZ/supabase/mcp_joana.sql" | q
}
roteiro() { q -f "$RAIZ/supabase/procedimentos/od016_efetivar_proposta.sql" 2>&1; }
prop() { q -c "insert into public.mcp_propostas (tipo, projeto, resumo, dados, status) values ($1)"; }
filler() { prop "'regra', null, 'Regra: um', '{\"titulo\":\"Regra um\",\"texto\":\"texto da regra um\"}', 'pendente'"
           prop "'regra', null, 'Regra: dois', '{\"titulo\":\"Regra dois\",\"texto\":\"texto da regra dois\"}', 'pendente'"; }

# 1) caminho feliz: proposta 3 pendente de ecossistema
esquema; filler; prop "'regra', null, 'Regra: tres', '{\"titulo\":\"Regra tres\",\"texto\":\"texto da regra tres\",\"escopo\":\"ecossistema\"}', 'pendente'"
out=$(roteiro) || true
[ "$(q -c "select status||'|'||resultado from public.mcp_propostas where id=3")" = "aprovado|aprovada pelo Renato · regra #1 vigente" ] && ok "proposta 3 aprovada com resultado" || nok "proposta 3 aprovada ($out)"
[ "$(q -c "select escopo||'|'||coalesce(projeto,'-')||'|'||titulo||'|'||texto||'|'||status from public.regras")" = "ecossistema|-|Regra tres|texto da regra tres|vigente" ] && ok "regra incorporada como vigente" || nok "regra incorporada"
[ "$(q -c "select count(*) from public.mcp_propostas where status='pendente'")" = 2 ] && ok "outras propostas intocadas" || nok "outras propostas intocadas"
echo "$out" | grep -q "proposta 3 aprovada · regra #1 vigente" && ok "aviso de conclusão" || nok "aviso de conclusão"
echo "$out" | grep -q "^3|aprovado|.*|1|vigente|ecossistema||Regra tres" && ok "passo 3 confere" || nok "passo 3 confere ($out)"

# 2) rodar de novo não duplica (proposta já decidida)
out=$(roteiro) || true
[ "$(q -c "select count(*) from public.regras")" = 1 ] && echo "$out" | grep -q "já está aprovado" && ok "idempotente: recusa a 2ª vez sem duplicar" || nok "idempotente ($out)"

# 3) recusas sem gravar nada
for caso in "tipo|'demanda', null, 'x', '{\"titulo\":\"T tres\",\"texto\":\"texto tres\"}', 'pendente'|não regra" \
            "rejeitada|'regra', null, 'x', '{\"titulo\":\"T tres\",\"texto\":\"texto tres\"}', 'rejeitado'|já está rejeitado" \
            "sem texto|'regra', null, 'x', '{\"titulo\":\"T tres\"}', 'pendente'|sem título ou texto" \
            "projeto sem nome|'regra', null, 'x', '{\"titulo\":\"T tres\",\"texto\":\"texto tres\",\"escopo\":\"projeto\"}', 'pendente'|não diz qual"; do
  IFS='|' read -r nome vals msg <<<"$caso"
  esquema; filler; prop "$vals"; antes=$(q -c "select status from public.mcp_propostas where id=3")
  out=$(roteiro) || true
  [ "$(q -c "select count(*) from public.regras")" = 0 ] && [ "$(q -c "select status from public.mcp_propostas where id=3")" = "$antes" ] && echo "$out" | grep -q "$msg" \
    && ok "recusa ($nome) sem gravar" || nok "recusa ($nome): $out"
done

# 4) proposta inexistente
esquema; filler; out=$(roteiro) || true
[ "$(q -c "select count(*) from public.regras")" = 0 ] && echo "$out" | grep -q "proposta 3 não existe" && ok "recusa (inexistente) sem gravar" || nok "inexistente ($out)"

# 5) escopo de projeto usa o projeto da proposta
esquema; filler; prop "'regra', 'mr', 'x', '{\"titulo\":\"T tres\",\"texto\":\"texto tres\",\"escopo\":\"projeto\"}', 'pendente'"
roteiro >/dev/null || true
[ "$(q -c "select escopo||'|'||projeto from public.regras")" = "projeto|mr" ] && ok "escopo projeto com projeto da proposta" || nok "escopo projeto"

echo "falhas: $falhas"; [ $falhas -eq 0 ]
