#!/bin/bash
# Uso (raiz do repositório): bash coordenacao-d4/testes/credencial/rodar.sh [filtro]   Só laboratório. SO_NODE=1 pula a reversão e os defeitos plantados.
source "$(dirname "$0")/../conjunto/base.sh"; set +e; F=0; A=acionamento-d4/sql/d4_acionamento.sql K=coordenacao-d4/sql/d4_coordenacao.sql V=acionamento-d4/sql/r1a_credencial_volta.sql T=coordenacao-d4/testes/credencial/credencial.test.mjs
no() { node --test --experimental-strip-types --no-warnings --test-reporter=${3:-spec} ${2:+--test-name-pattern="$2"} $T > "$1" 2>&1; }
export D4_PARTES=${PARTES:-4}; pids=(); for k in $(seq 0 $((D4_PARTES - 1))); do D4_PARTE=$k no "$TMP/p$k" "${1:-}" & pids+=($!); done; for p in "${pids[@]}"; do wait $p || F=1; done
for k in $(seq 0 $((D4_PARTES - 1))); do sed '/failing tests/,$d' "$TMP/p$k"; done | grep -E '^(✔|✖) CR-' | sed 's/ ([0-9.]*ms)//' | sort -k2 | tee "$TMP/r"; for k in $(seq 0 $((D4_PARTES - 1))); do sed -n '/failing tests/,$p' "$TMP/p$k"; done
echo "casos aprovados: $(grep -c '^✔' "$TMP/r"); reprovados: $(grep -c '^✖' "$TMP/r")"; [ -z "${SO_NODE:-}" ] || exit $F
ok() { if [ "$2" = "$3" ]; then echo "✔ $1"; else echo "✖ $1: esperado '${3:0:200}', obtido '${2:0:500}'"; F=1; fi; }
funcoes() { q $1 "select p.oid::regprocedure||' '||md5(pg_get_functiondef(p.oid))||' '||coalesce(p.proacl::text,'-') from pg_proc p join pg_namespace n on n.oid=p.pronamespace where n.nspname in ('pts_hml','public','estudio_joana') and p.prokind='f' order by 1"; }
novo() { $PSQL -q -c "create database $1 template $2"; }; vencer="update pts_hml.emissores set expira_em = now() - interval '1 day' where id = 'd3-hml'"; ler="select coalesce(pts_hml.d4_ac_credencial('desenvolvedor-3'), 'vale')"
novo v1 junto; q v1 "$vencer" >/dev/null; ok "RV-01 com a regra, D3 vencido espera" "$(q v1 "$ler" | cut -c1-34)" "credencial: emissor do D3 vencido."
dados() { q $1 "select md5(string_agg(x::text, '|' order by x::text)) from (select to_jsonb(o) x from pts_hml.ordens o union all select to_jsonb(e) from pts_hml.emissores e union all select to_jsonb(c) from pts_hml.canais c union all select to_jsonb(g) from pts_hml.config g) z"; }
antes=$(dados v1); ok "RV-02 a volta só da R1-A entra, repete e não muda dado nenhum" "$(um v1 $V; um v1 $V; dados v1)" "$antes"; ok "RV-03 e a regra deixa de segurar" "$(q v1 "$ler")" vale
ok "RV-04 só a função da regra muda, com as mesmas permissões" "$(diff <(funcoes v1) <(funcoes junto) | grep -c '^<')$(diff <(funcoes v1 | sed 's/ [0-9a-f]\{32\} / /') <(funcoes junto | sed 's/ [0-9a-f]\{32\} / /') | wc -l)" 10
ok "RV-05 reaplicar d4_acionamento.sql devolve a regra, idêntica" "$(um v1 $A; diff <(funcoes v1) <(funcoes junto); q v1 "$ler" | cut -c1-34)" "credencial: emissor do D3 vencido."
novo v2 d1_d4; ok "RV-06 a volta inteira do roteiro tira a regra e deixa o banco só com as peças do D1" "$(voltar v2 "$NOVOS"; novo v3 hoje; varios v3 $D1_IDA; diff <(funcoes v2) <(funcoes v3))" ""; ok "RV-07 sem a regra instalada, a volta dela é recusada" "$(um v2 $V | grep -c 'nada a desfazer')" 1
export D4_PARTES=1; n=0; pegos=0
planta() { n=$((n + 1)); X="$3" Y="$4" node -e 'const f=require("fs"),t=f.readFileSync(process.argv[1],"utf8");if(t.split(process.env.X).length!==2)process.exit(3);f.writeFileSync(process.argv[2],t.replace(process.env.X,()=>process.env.Y))' "$2" "$TMP/m$n.sql" || { echo "✖ $1: trecho não encontrado uma vez"; return; }
  chmod a+r "$TMP/m$n.sql"; novo cm$n junto; ap cm$n "$TMP/m$n.sql"; CR_BASE=cm$n no "$TMP/t$n" "$5" tap; if grep -qE '^not ok' "$TMP/t$n"; then echo "✔ defeito pego: $1"; pegos=$((pegos + 1)); else echo "✖ SOBREVIVE: $1"; fi; }
planta "emite sem olhar a credencial" $K "  m := pts_hml.d4_ac_credencial(p_para);" "  m := null;" "^CR-02 segregado · vencido"
planta "aciona D1 a D3 sem olhar a credencial, nem o motivo" $K "m text := pts_hml.d4_ac_credencial(p_agente);" "m text;" "^CR-12"
planta "aciona D4 a D8 sem olhar a credencial" $A "if p_novo and pts_hml.d4_ac_credencial(p_agente) is not null" "if false" "^CR-05 D6"
planta "ordem dirigida emitida sem olhar a credencial" $A "m := pts_hml.d4_ac_credencial(f.agente);" "m := null;" "^CR-09"
planta "esquece o emissor de d3_direto" $A "where p_agente = 'desenvolvedor-3' and cfg" "where false and cfg" "^CR-03"
planta "esquece o emissor vencido" $A "when e.expira_em <= now() then 'vencido'" "when false then 'vencido'" "^CR-01 Central · auditoria com o emissor do D3 vencido"
planta "a conversa não diz o motivo" $K "mo.motivo like 'credencial: %'" "false" "^CR-04 execução do D1"
planta "a recusa derruba o ciclo da Edge" $K "'central: coordenação: acionamento recusado" "'coordenação: acionamento recusado" "^CR-05 D1"
echo "defeitos pegos: $pegos de $n"; [ $pegos = $n ] || F=1; exit $F
