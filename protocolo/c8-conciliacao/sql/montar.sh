#!/bin/bash
# Monta c8_conciliacao.sql: as partes 1 e 2 saem do git nos commits fixados, sem uma letra a mais; a parte 3 é conciliar.parte.sql.
set -euo pipefail
cd "$(dirname "$0")"; PIL02=0b8578a952fc985893a989cc2329cfbb066135c9; D1=b299beb9568e099219589e60bd6d9720b45c3433
for c in $PIL02 $D1; do git cat-file -e "$c^{commit}" 2>/dev/null || git fetch -q origin "$c"; done
cat <<'T'
-- C-8 · conciliação Central × PTS por fatos, também fora da coordenação (ORD-20261224-GRR9V4D9 · TSK-20261223-PJCHZD)
-- PROPOSTA, NÃO APLICADA. Só depois da auditoria do D3 e de autorização específica do Renato. Gerado por montar.sh: não editar à mão.
-- INERTE ao instalar: cria três funções e mais nada. Nenhuma função, tabela, gatilho, cron, permissão ou configuração existente muda;
-- nada as chama; e, sem a chave c8_estados_central = true, o conciliador responde "desligado". Volta: c8_conciliacao_volta.sql.
begin;
do $c8$ begin
  if to_regprocedure('pts_hml.diagnostico_central_pts(timestamptz,text)') is not null or to_regprocedure('pts_hml.d1_fato_estado(text,text)') is not null
     or to_regprocedure('pts_hml.c8_conciliar(text,boolean,boolean)') is not null then
    raise exception 'C-8: uma das três funções já existe neste banco. Nada foi aplicado: confira a origem antes'; end if;
  if exists (select 1 from pts_hml.config where chave = 'c8_estados_central') then
    raise exception 'C-8: a chave c8_estados_central já existe. Nada foi aplicado: a instalação tem de nascer desligada'; end if;
end $c8$;
T
echo; echo "-- ---------- parte 1 de 3 · PIL-02 @$PIL02, sem mudança ----------"
git show "$PIL02:protocolo/pil02-diagnostico-central-pts/diagnostico_central_pts.sql"
echo; echo "-- ---------- parte 2 de 3 · regra única do D1 @$D1 (só d1_fato_estado), sem mudança ----------"
git show "$D1:custodia/sql/d1_custodia_estados.sql" | sed -n '/^create or replace function pts_hml.d1_fato_estado/,/^revoke all on function pts_hml.d1_fato_estado/p'
echo; cat conciliar.parte.sql; echo "commit;"
