#!/bin/bash
# D7 · só o que mudou na vigia: limites do conector v31 e ordem vencida sem recebimento. Uso (raiz): DENO=... bash adaptadores-d4-d8/testes/limites.sh [filtro]
source "$(dirname "$0")/base.sh"; set +e; F=0; export D7_LIMITE=$TMP/limite.ts; V31=2e536f5; git cat-file -e $V31^{commit} 2>/dev/null || git fetch -q origin entrega/ord-20261225-xa77sl1b; git show $V31:protocolo/joana-integral/v18/mcp-estudio-v31/limite.ts > "$D7_LIMITE"
export D7_PARTES=${PARTES:-3} D7_CONTINUO=1
O=$D7/operacao; ok() { if [ "$2" = "$3" ]; then echo "✔ $1"; else echo "✖ $1: esperado '$3', obtido '${2:0:300}'"; F=1; fi; }
q() { $PSQL -d "$1" -At -c "$2" 2>&1; }; ap() { $PSQL -d "$1" -q -v ON_ERROR_STOP=1 ${3:+-v "$3"} -f "$2" 2>&1 >/dev/null | sed -n 's/.*ERROR:  //p' | head -1; }
fotos() { run_pg "$PGBIN/pg_dump -h $TMP -p $PORTA --schema-only -d $1" | grep -vE '^\\(un)?restrict' | sha256sum; q $1 "select md5(string_agg(chave||valor, ',' order by chave)) from pts_hml.config; select md5(coalesce(string_agg(jobname||schedule||command, ',' order by jobname),'')) from cron.job"; }
if [ -z "${1:-}" ]; then
  for f in vigia vigia_volta; do git show a9b6654:$O/$f.sql > "$TMP/$f.sql"; done; chmod a+r "$TMP"/vigia*.sql; REF='{"geral":60,"consolidada":120,"conexao_por_minuto":300,"escritas":90,"reserva_ordens":30,"reenvio_min":10}'
  $PSQL -q -c "create database vl template d7base"; antes=$(fotos vl); ok "VL-01 números sem a vigia instalada: recusado" "$(ap vl $O/vigia_orcamento.sql "orcamento=$REF")" "PARAR: falta vigia.sql"
  ap vl $O/vigia.sql; ok "VL-02 orçamento incompleto, fora da faixa ou ilegível: recusado, sem gravar" "$(for x in '{"geral":60}' "${REF/90/20}" 'xx'; do ap vl $O/vigia_orcamento.sql "orcamento=$x"; done | grep -c "^PARAR: orçamento incompleto")/$(q vl "select count(*) from pts_hml.config where chave='d7_orcamento_conector'")" "3/0"
  r=$(ap vl $O/vigia_orcamento.sql "orcamento=$REF"; ap vl $O/vigia_ligar.sql; ap vl $O/vigia_desligar.sql); ok "VL-03 números aceitos; desligar e religar a vigia não os apaga; vazio retira" "$r$(q vl "select pts_hml.cfg('d7_orcamento_conector')->>'escritas'")$(ap vl $O/vigia_orcamento.sql orcamento=)/$(q vl "select count(*) from pts_hml.config where chave='d7_orcamento_conector'")" "90/0"
  ok "VL-04 ninguém de fora executa as funções novas" "$(q vl "select bool_or(has_function_privilege(r, f, 'execute')) from unnest(array['anon','authenticated','service_role']) r, unnest(array['pts_hml.d7_conector()','pts_hml.d7_orcamento(jsonb)','pts_hml.d7_nao_iniciadas()','pts_hml.d7_uso_conector()','pts_hml.d7_vigia()','pts_hml.d7_situacao()']) f")" f
  r=$(ap vl $O/vigia_orcamento.sql "orcamento=$REF"; ap vl $O/vigia_volta.sql); ok "VL-05 remover a vigia nova, com números cadastrados: banco idêntico ao de antes" "$r$([ "$(fotos vl)" = "$antes" ] && echo igual)" igual
  $PSQL -q -c "create database vb template d7base"; ap vb "$TMP/vigia.sql"; velha=$(fotos vb); r=$(ap vb "$TMP/vigia_volta.sql"; ap vb $O/vigia.sql; ap vb $O/vigia_ligar.sql; ap vb $O/vigia_desligar.sql; ap vb $O/vigia_volta.sql; ap vb "$TMP/vigia.sql")
  ok "VL-06 trocar a vigia a9b6654 pela nova e voltar para ela: nenhuma recusa e banco idêntico" "$r$([ "$(fotos vb)" = "$velha" ] && echo igual)" igual
  for f in vigia vigia_volta; do git show ef74a75:$O/$f.sql > "$TMP/$f-ef.sql"; done; chmod a+r "$TMP"/vigia*.sql; $PSQL -q -c "create database ve template d7base"; ap ve "$TMP/vigia-ef.sql"; ap ve $O/vigia_orcamento.sql "orcamento=$REF"; velha=$(fotos ve)
  r=$(ap ve "$TMP/vigia_volta-ef.sql"; ap ve $O/vigia.sql; ap ve $O/vigia_orcamento.sql "orcamento=$REF"; ap ve $O/vigia_ligar.sql; $PSQL -d ve -Atq -c "select pts_hml.d7_vigia()" >/dev/null || echo erro; ap ve $O/vigia_desligar.sql; ap ve $O/vigia_volta.sql; ap ve "$TMP/vigia-ef.sql"; ap ve $O/vigia_orcamento.sql "orcamento=$REF")
  ok "VL-07 trocar a vigia ef74a75 por esta, ligar, rodar, desligar e voltar: nenhuma recusa e banco idêntico" "$r$([ "$(fotos ve)" = "$velha" ] && echo igual)" igual
fi
pids=(); for k in $(seq 0 $((D7_PARTES - 1))); do D7_PARTE=$k node --test --test-force-exit --experimental-strip-types --no-warnings --test-reporter=spec ${1:+--test-name-pattern="$1"} $D7/testes/limites.test.mjs > "$TMP/sai$k" 2>&1 & pids+=($!); done
for p in "${pids[@]}"; do wait $p || F=1; done
for k in $(seq 0 $((D7_PARTES - 1))); do sed '/failing tests/,$d' "$TMP/sai$k"; done | grep -E '^(✔|✖) (LM|NI|VG)-' | sed 's/ ([0-9.]*ms)//' | sort -k2 | tee "$TMP/r"
for k in $(seq 0 $((D7_PARTES - 1))); do sed -n '/failing tests/,$p' "$TMP/sai$k" | head -${LINHAS:-60}; done
echo "limites: $(grep -c '^✔' "$TMP/r") aprovados, $(grep -c '^✖' "$TMP/r") reprovados"; exit $F
