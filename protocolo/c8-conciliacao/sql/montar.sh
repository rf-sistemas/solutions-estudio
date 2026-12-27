#!/bin/bash
# Monta c8_conciliacao.sql: as partes 1 e 2 saem do git nos commits fixados, sem uma letra a mais; a parte 3 é conciliar.parte.sql.
# montar.sh conferir = monta conferir_antes.sql. As duas saídas levam a mesma consulta da base (base.parte.sql): o que a conferência mostra é o que a instalação exige.
set -euo pipefail
cd "$(dirname "$0")"; PIL02=0b8578a952fc985893a989cc2329cfbb066135c9; D1=b299beb9568e099219589e60bd6d9720b45c3433
if [ "${1:-}" = conferir ]; then
cat <<'T'
-- Conferência ANTES de instalar. SÓ LEITURA: um SELECT, sem função nova; roda em transação só leitura. Gerado por montar.sh: não editar à mão.
-- Toda linha "base:" e "instalação:" tem de vir com ok = true; se alguma vier false, não instalar: trazer a coluna "lido". A instalação repete
-- a parte "base:" e recusa sozinha. Antes de GRAVAR, rodar de novo: as linhas "base:" continuam tendo de vir true; as "instalação:" já não valem.
-- A linha "agente:" não impede instalar: diz quem o motor acionaria hoje (LEIA-ME, "Efeito").
select * from (
T
cat base.parte.sql
cat <<'T'
) b
union all select 'instalação: ainda não existe ' || n, to_regprocedure(n) is null, coalesce(to_regprocedure(n)::text, 'ausente')
  from unnest(array['pts_hml.c8_conciliar(text,boolean,boolean)', 'pts_hml.c8_ler(text,text)', 'pts_hml.d1_fato_estado(text,text)', 'pts_hml.diagnostico_central_pts(timestamptz,text)']) n
union all select 'instalação: chave ausente ' || k, not exists (select 1 from pts_hml.config where chave = k), coalesce((select valor::text from pts_hml.config where chave = k), 'ausente')
  from unnest(array['c8_estados_central', 'c8_repos_autorizados']) k
union all select 'agente: que o motor acionaria sozinho (se houver, a conciliação recusa sem p_acorda_revisor) ' || a.id, not (a.ativo and a.modo <> 'manual'), a.modo || case when a.ativo then ', ativo' else ', inativo' end
  from pts_hml.agentes a where a.id in ('revisor-auto', pts_hml.cfg('agente_auditoria') #>> '{}')
order by 1;
T
exit 0; fi
for c in $PIL02 $D1; do git cat-file -e "$c^{commit}" 2>/dev/null || git fetch -q origin "$c"; done
cat <<'T'
-- C-8 · conciliação Central × PTS por fatos, também fora da coordenação (ORD-20261224-GRR9V4D9 · TSK-20261223-PJCHZD)
-- PROPOSTA, NÃO APLICADA. Só depois da auditoria do D3 e de autorização específica do Renato. Gerado por montar.sh: não editar à mão.
-- INERTE ao instalar: cria quatro funções e mais nada. Nenhuma função, tabela, gatilho, cron, permissão ou configuração existente muda;
-- nada as chama; e, sem a chave c8_estados_central = true, o conciliador responde "desligado". Volta: c8_conciliacao_volta.sql
-- (com o C-8 completo instalado: antes, c8_conciliador_volta.sql). Se a base não for a conferida, recusa inteira.
begin;
do $c8$ declare q text; begin
  if to_regprocedure('pts_hml.diagnostico_central_pts(timestamptz,text)') is not null or to_regprocedure('pts_hml.d1_fato_estado(text,text)') is not null
     or to_regprocedure('pts_hml.c8_conciliar(text,boolean,boolean)') is not null or to_regprocedure('pts_hml.c8_ler(text,text)') is not null then
    raise exception 'C-8: uma das quatro funções já existe neste banco. Nada foi aplicado: confira a origem antes'; end if;
  if exists (select 1 from pts_hml.config where chave in ('c8_estados_central', 'c8_repos_autorizados')) then
    raise exception 'C-8: a chave c8_estados_central ou c8_repos_autorizados já existe. Nada foi aplicado: a instalação tem de nascer desligada'; end if;
  select string_agg(b.item || ' (lido: ' || left(b.lido, 160) || ')', '; ') into q from (
T
cat base.parte.sql
cat <<'T'
  ) b where not b.ok;
  if q is not null then raise exception 'C-8: a base não é a conferida: %. Nada foi aplicado', left(q, 1800); end if;
end $c8$;
T
echo; echo "-- ---------- parte 1 de 3 · PIL-02 @$PIL02, sem mudança ----------"
git show "$PIL02:protocolo/pil02-diagnostico-central-pts/diagnostico_central_pts.sql"
echo; echo "-- ---------- parte 2 de 3 · regra única do D1 @$D1 (só d1_fato_estado), sem mudança ----------"
git show "$D1:custodia/sql/d1_custodia_estados.sql" | sed -n '/^create or replace function pts_hml.d1_fato_estado/,/^revoke all on function pts_hml.d1_fato_estado/p'
echo; cat conciliar.parte.sql; echo "commit;"
