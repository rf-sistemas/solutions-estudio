#!/bin/bash
# R-2 (nota 158 do D3): na v5.15, o estorno do 'nao_enviado' só vale se o UPDATE encerrou EXATAMENTE 1 acionamento pendente.
# Cenário: disparo 'disparando' cujo acionamento já não está pendente. Esperado: 409 e NADA muda (fila, ordem, acionamento, alertas).
# Banco DESCARTÁVEL (rodar.sh). Uso: PSQL="psql ... -d banco" bash 46_teste_r2.sh   → imprime "ok - R-2 ..." ou "FALHOU - R-2 ...".
set -uo pipefail
q() { $PSQL -X -q -At -v ON_ERROR_STOP=1 -c "$1" | tail -1; }
rpc() { echo "select public.pts_central(:'op', :'p'::jsonb);" | $PSQL -X -q -At -v ON_ERROR_STOP=1 -v op="$1" -v p="$2" | tail -1; }
C=ORD-20261216-A5R2TEST
q "select public.pts_central_janela('encerrar', '{\"motivo\":\"teste R-2\"}')" >/dev/null
q "update pts_hml.acionamentos_central set em = em - interval '60 minutes'" >/dev/null
$PSQL -X -q -c "alter table pts_hml.janelas disable trigger janelas_imutavel; update pts_hml.janelas set inicio = inicio - interval '60 minutes'; alter table pts_hml.janelas enable trigger janelas_imutavel;" >/dev/null
q "select public.pts_central_janela('abrir', jsonb_build_object('ord', jsonb_build_object('ordem_id','ORD-20261216-A5R2JANL'), 'assinatura', '{}'::jsonb, 'humano','renato.couto','agentes', jsonb_build_object('dev1-claude', 8), 'fim', now() + interval '6 hours'))" >/dev/null
EXP=$(date -u -d '+10 hours' +%Y-%m-%dT%H:%M:%SZ)
rpc emitir "{\"conferida\":\"true\",\"origem\":\"joana_mcp\",\"humano\":\"joana\",\"prioridade\":\"normal\",\"assinatura\":{\"alg\":\"Ed25519\",\"sig\":\"s\"},\"ord\":{\"versao\":\"ORD/1\",\"ordem_id\":\"$C\",\"para\":\"dev1-claude\",\"tarefa\":\"TSK-20261213-DEV102\",\"tipo\":\"executar\",\"texto\":\"R-2\",\"emissor\":\"joana\",\"chave_id\":\"j1\",\"classe\":\"hml_baixo_risco\",\"expira_em\":\"$EXP\"}}" >/dev/null
q "insert into pts_hml.acionamentos_central (ordem, agente, resultado, status_http, em, tentativa) values ((select min(id) from pts_hml.ordens), 'dev1-claude', 'aceito', 200, now(), 9)" >/dev/null
ID=$(q "select id from pts_hml.ordens where ordem_id = '$C'")
rpc acionar_checar "{\"id\":$ID}" >/dev/null
$PSQL -X -q -c "update pts_hml.fila_intervalo set liberada_em = now() - interval '1 second' where estado = 'pendente'; update pts_hml.acionamentos_central set em = em - interval '11 minutes'; update pts_hml.ordens set proxima_em = now() - interval '1 second', aviso_espera = 'intervalo:' || (now() - interval '1 second') where aviso_espera like 'intervalo:%';" >/dev/null
rpc fila_varrer '{"limite":10}' >/dev/null
AC=$(q "select acionamento from pts_hml.fila_intervalo where ordem = '$C' and estado = 'disparando'")
[ -n "$AC" ] || { echo "FALHOU - R-2: disparo não ficou 'disparando'"; exit 1; }
# o acionamento deixa de estar pendente por fora (simula resultado já gravado por outro caminho)
q "update pts_hml.acionamentos_central set resultado = 'aceito', status_http = 200, concluido_em = now() where id = $AC" >/dev/null
foto() { q "select (select estado from pts_hml.fila_intervalo where ordem = '$C') || '|' || (select estado from pts_hml.ordens where id = $ID) || '|' ||
  (select resultado || '/' || coalesce(estorno, '-') || '/' || coalesce(status_http::text, '-') from pts_hml.acionamentos_central where id = $AC) || '|' ||
  (select count(*) from pts_hml.alertas) || '|' || (select count(*) from pts_hml.ordem_atividade where ordem = $ID)"; }
antes=$(foto)
r=$(echo "select public.pts_central('fila_resultado', jsonb_build_object('codigo', :'c', 'acionamento', (:'ac')::bigint, 'nao_enviado', 'true', 'status_http', 0, 'motivo', 'canal sem URL'))->>'status';" \
  | $PSQL -X -q -At -v ON_ERROR_STOP=1 -v c="$C" -v ac="$AC" | tail -1)
depois=$(foto)
echo "R-2: resposta=$r · antes=$antes · depois=$depois"
if [ "$r" = 409 ] && [ "$antes" = "$depois" ]; then echo "ok - R-2: acionamento já não pendente → 409 e nada gravado (fila, ordem, acionamento, alertas, atividade iguais)"; exit 0; fi
echo "FALHOU - R-2: esperado 409 sem escrita"; exit 1
