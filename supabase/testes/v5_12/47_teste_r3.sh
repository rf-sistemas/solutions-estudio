#!/bin/bash
# R-3 (ORD-20261216-QFJVPEWQ, parecer D3 nota 158): a declaração 'nao_enviado' NÃO pode relaxar o teto.
#  (a) nao_enviado com status_http <> 0 (houve resposta HTTP) → 422 e NADA muda (fila, ordem, acionamento, alertas, atividade, consumo);
#  (b) 1º nao_enviado legítimo do agente → estorno (consumo volta ao de antes, comportamento O-1 preservado);
#  (c) 2º nao_enviado do mesmo agente em 24 h → declaração ignorada: caminho da v5.12 (sem_retorno, teto CONSUMIDO, sem estorno).
# Banco DESCARTÁVEL (rodar.sh). Uso: PSQL="psql ... -d banco" bash 47_teste_r3.sh → "ok - R-3 ..." ou "FALHOU - R-3 ...".
set -uo pipefail
q() { $PSQL -X -q -At -v ON_ERROR_STOP=1 -c "$1" | tail -1; }
rpc() { echo "select public.pts_central(:'op', :'p'::jsonb);" | $PSQL -X -q -At -v ON_ERROR_STOP=1 -v op="$1" -v p="$2" | tail -1; }
falha() { echo "FALHOU - R-3: $1"; exit 1; }
q "select public.pts_central_janela('encerrar', '{\"motivo\":\"teste R-3\"}')" >/dev/null
q "update pts_hml.acionamentos_central set em = em - interval '60 minutes'" >/dev/null
$PSQL -X -q -c "alter table pts_hml.janelas disable trigger janelas_imutavel; update pts_hml.janelas set inicio = inicio - interval '60 minutes'; alter table pts_hml.janelas enable trigger janelas_imutavel;" >/dev/null
q "select public.pts_central_janela('abrir', jsonb_build_object('ord', jsonb_build_object('ordem_id','ORD-20261216-A5R3JANL'), 'assinatura', '{}'::jsonb, 'humano','renato.couto','agentes', jsonb_build_object('dev1-claude', 8), 'fim', now() + interval '6 hours'))" >/dev/null
EXP=$(date -u -d '+10 hours' +%Y-%m-%dT%H:%M:%SZ)
consumo() { q "select n from pts_hml._fila_consumo('dev1-claude', (select inicio from pts_hml.janelas where encerrada_em is null))"; }
disparando() {   # $1 = código: emite, enfileira, vence o intervalo e varre → imprime o acionamento 'disparando'
  rpc emitir "{\"conferida\":\"true\",\"origem\":\"joana_mcp\",\"humano\":\"joana\",\"prioridade\":\"normal\",\"assinatura\":{\"alg\":\"Ed25519\",\"sig\":\"s\"},\"ord\":{\"versao\":\"ORD/1\",\"ordem_id\":\"$1\",\"para\":\"dev1-claude\",\"tarefa\":\"TSK-20261213-DEV102\",\"tipo\":\"executar\",\"texto\":\"R-3\",\"emissor\":\"joana\",\"chave_id\":\"j1\",\"classe\":\"hml_baixo_risco\",\"expira_em\":\"$EXP\"}}" >/dev/null
  q "insert into pts_hml.acionamentos_central (ordem, agente, resultado, status_http, em, tentativa) values ((select min(id) from pts_hml.ordens), 'dev1-claude', 'aceito', 200, now(), 9)" >/dev/null
  local id; id=$(q "select id from pts_hml.ordens where ordem_id = '$1'")
  rpc acionar_checar "{\"id\":$id}" >/dev/null
  $PSQL -X -q -c "update pts_hml.fila_intervalo set liberada_em = now() - interval '1 second' where estado = 'pendente'; update pts_hml.acionamentos_central set em = em - interval '11 minutes'; update pts_hml.ordens set proxima_em = now() - interval '1 second', aviso_espera = 'intervalo:' || (now() - interval '1 second') where aviso_espera like 'intervalo:%';" >/dev/null
  rpc fila_varrer '{"limite":10}' >/dev/null
  q "select acionamento from pts_hml.fila_intervalo where ordem = '$1' and estado = 'disparando'"
}
resultado() {  # $1 código, $2 acionamento, $3 status_http → json inteiro
  echo "select public.pts_central('fila_resultado', jsonb_build_object('codigo', :'c', 'acionamento', (:'ac')::bigint, 'nao_enviado', 'true', 'status_http', (:'st')::int, 'motivo', 'canal sem URL'));" \
    | $PSQL -X -q -At -v ON_ERROR_STOP=1 -v c="$1" -v ac="$2" -v st="$3" | tail -1; }
foto() { q "select (select estado from pts_hml.fila_intervalo where ordem = '$1') || '|' || (select estado from pts_hml.ordens where ordem_id = '$1') || '|' ||
  (select resultado || '/' || coalesce(estorno, '-') || '/' || coalesce(status_http::text, '-') from pts_hml.acionamentos_central where id = $2) || '|' ||
  (select count(*) from pts_hml.alertas) || '|' || (select count(*) from pts_hml.ordem_atividade)"; }

# (a) contraditório: status_http 200 com nao_enviado → 422, nada gravado
C1=ORD-20261216-A5R3PRI1; AC1=$(disparando $C1); [ -n "$AC1" ] || falha "1º disparo não ficou 'disparando'"
c0=$(consumo); antes=$(foto $C1 $AC1)
ra=$(resultado $C1 $AC1 200); depois=$(foto $C1 $AC1); ca=$(consumo)
echo "R-3 (a): resposta=$ra · antes=$antes · depois=$depois · consumo $c0→$ca"
[[ "$ra" == *'"status": 422'* ]] && [ "$antes" = "$depois" ] && [ "$c0" = "$ca" ] || falha "(a) nao_enviado com status_http 200 não deu 422 sem escrita"
# (b) 1º nao_enviado legítimo (status 0): estorno, consumo volta ao de antes da reserva (O-1 preservado)
rb=$(resultado $C1 $AC1 0); cb=$(consumo)
echo "R-3 (b): resposta=$rb · consumo $ca→$cb"
[[ "$rb" == *'"estorno": true'* ]] && [ "$cb" = $((ca - 1)) ] || falha "(b) 1º nao_enviado não estornou"
# (c) 2º nao_enviado do mesmo agente em 24 h: ignorado → sem_retorno, teto consumido, sem estorno
C2=ORD-20261216-A5R3SEG2; AC2=$(disparando $C2); [ -n "$AC2" ] || falha "2º disparo não ficou 'disparando'"
c1=$(consumo); rc=$(resultado $C2 $AC2 0); c2=$(consumo)
est=$(q "select coalesce(estorno, '-') || '|' || resultado from pts_hml.acionamentos_central where id = $AC2"); fila=$(q "select estado from pts_hml.fila_intervalo where ordem = '$C2'")
echo "R-3 (c): resposta=$rc · consumo $c1→$c2 · acionamento=$est · fila=$fila"
[[ "$rc" == *'"estorno": false'* ]] && [ "$c2" = "$c1" ] && [ "$est" = "-|falhou" ] && [ "$fila" = sem_retorno ] || falha "(c) 2º nao_enviado relaxou o teto"
echo "ok - R-3: nao_enviado contraditório → 422 sem escrita; 1º legítimo estorna; 2º em 24 h não estorna (teto consumido, sem_retorno)"
