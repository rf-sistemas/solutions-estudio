#!/bin/bash
# ORD-20261216-QB798VR7 · A5 O-1 (v5.15 proposta): corrida real em 2 sessões de dois resultados do MESMO disparo — nao_enviado × 504.
# Só um vale (o outro 409) e o estorno é coerente com o que venceu. Banco DESCARTÁVEL (rodar.sh, modo a5). Uso: PSQL="psql ... -d banco".
set -uo pipefail
W=$(mktemp -d); trap 'rm -rf "$W"' EXIT
q() { $PSQL -X -q -At -v ON_ERROR_STOP=1 -c "$1" | tail -1; }
rpc() { echo "select public.pts_central(:'op', :'p'::jsonb);" | $PSQL -X -q -At -v ON_ERROR_STOP=1 -v op="$1" -v p="$2" | tail -1; }
C=ORD-20261216-A5CORRID
q "select public.pts_central_janela('encerrar', '{\"motivo\":\"corrida A5\"}')" >/dev/null
q "update pts_hml.acionamentos_central set em = em - interval '60 minutes'" >/dev/null
$PSQL -X -q -c "alter table pts_hml.janelas disable trigger janelas_imutavel; update pts_hml.janelas set inicio = inicio - interval '60 minutes'; alter table pts_hml.janelas enable trigger janelas_imutavel;" >/dev/null
q "select public.pts_central_janela('abrir', jsonb_build_object('ord', jsonb_build_object('ordem_id','ORD-20261216-A5JANEL2'), 'assinatura', '{}'::jsonb, 'humano','renato.couto','agentes', jsonb_build_object('dev1-claude', 8), 'fim', now() + interval '6 hours'))" >/dev/null
EXP=$(date -u -d '+10 hours' +%Y-%m-%dT%H:%M:%SZ)
rpc emitir "{\"conferida\":\"true\",\"origem\":\"joana_mcp\",\"humano\":\"joana\",\"prioridade\":\"normal\",\"assinatura\":{\"alg\":\"Ed25519\",\"sig\":\"s\"},\"ord\":{\"versao\":\"ORD/1\",\"ordem_id\":\"$C\",\"para\":\"dev1-claude\",\"tarefa\":\"TSK-20261213-DEV102\",\"tipo\":\"executar\",\"texto\":\"corrida\",\"emissor\":\"joana\",\"chave_id\":\"j1\",\"classe\":\"hml_baixo_risco\",\"expira_em\":\"$EXP\"}}" >/dev/null
q "insert into pts_hml.acionamentos_central (ordem, agente, resultado, status_http, em, tentativa) values ((select min(id) from pts_hml.ordens), 'dev1-claude', 'aceito', 200, now(), 9)" >/dev/null
ID=$(q "select id from pts_hml.ordens where ordem_id = '$C'")
rpc acionar_checar "{\"id\":$ID}" >/dev/null
$PSQL -X -q -c "update pts_hml.fila_intervalo set liberada_em = now() - interval '1 second' where estado = 'pendente'; update pts_hml.acionamentos_central set em = em - interval '11 minutes'; update pts_hml.ordens set proxima_em = now() - interval '1 second', aviso_espera = 'intervalo:' || (now() - interval '1 second') where aviso_espera like 'intervalo:%';" >/dev/null
rpc fila_varrer '{"limite":10}' >/dev/null
AC=$(q "select acionamento from pts_hml.fila_intervalo where ordem = '$C' and estado = 'disparando'")
[ -n "$AC" ] || { echo "FALHOU - A5 corrida: disparo não ficou 'disparando'"; exit 1; }
s() { $PSQL -X -q -At -v ON_ERROR_STOP=1 -v ac="$AC" -v c="$C" -v extra="$1" <<'SQL'
begin;
select coalesce(r->>'fila', r->>'status') from (select public.pts_central('fila_resultado', jsonb_build_object('codigo', :'c', 'acionamento', (:'ac')::bigint,
  'resposta', 'corrida') || (:'extra')::jsonb) r) x;
select pg_sleep(2);
commit;
SQL
}
s '{"nao_enviado":"true","status_http":0,"motivo":"canal sem URL/token"}' > "$W/a" & s '{"status_http":504}' > "$W/b" & wait
a=$(head -1 "$W/a"); b=$(head -1 "$W/b")
fe=$(q "select estado from pts_hml.fila_intervalo where ordem = '$C'")
es=$(q "select coalesce(estorno, '-') || '|' || coalesce(status_http::text, '-') from pts_hml.acionamentos_central where id = $AC")
echo "A5 corrida: nao_enviado → $a · 504 → $b · fila=$fe · acionamento (estorno|status)=$es"
if { [ "$a" = impedida ] && [ "$b" = 409 ] && [ "$fe" = impedida ] && [[ "$es" == "nada enviado"*"|-" ]]; } || \
   { [ "$b" = sem_retorno ] && [ "$a" = 409 ] && [ "$fe" = sem_retorno ] && [ "$es" = "-|504" ]; }; then
  echo "ok - A5 concorrência: nao_enviado × 504 do mesmo disparo → só um vale (o outro 409), estorno coerente"; exit 0; fi
echo "FALHOU - A5 concorrência"; exit 1
