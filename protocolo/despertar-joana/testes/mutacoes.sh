#!/bin/bash
# Contraprova: cada defeito plantado no SQL v0.3 tem de derrubar a suíte. Uso (raiz): bash protocolo/despertar-joana/testes/mutacoes.sh
set -uo pipefail; cd "$(dirname "$0")/../../.."; S=protocolo/despertar-joana/sql/despertar_joana_v03.sql; M=$(mktemp -d); chmod 755 "$M"; trap 'rm -rf "$M"' EXIT
mut() { local nome=$1 de=$2 para=$3; python3 - "$S" "$M/m.sql" "$de" "$para" <<'PY' || { echo "$nome: trecho não encontrado ✖"; return; }
import sys; s=open(sys.argv[1]).read(); a=sys.argv[3]; assert s.count(a)==1; open(sys.argv[2],'w').write(s.replace(a,sys.argv[4]))
PY
  chmod a+r "$M/m.sql"; if SQL_V03="$M/m.sql" bash protocolo/despertar-joana/testes/rodar.sh >"$M/o" 2>&1; then echo "$nome: NÃO pega ✖"; else echo "$nome: pega ✔ ($(grep -E '^DJ-[0-9]+ .*FAILED' "$M/o" | cut -c1-5 | sort -u | tr '\n' ' '))"; fi; }
mut "M1 sem gatilho imediato (só o ciclo)" "create trigger despertar_joana after insert" "create trigger despertar_joana_x after update"
mut "M2 sem as duas travas de duplicidade (eventId aleatório e sem a checagem por atividade)" "and q.tratada_em is null
                 and not exists (select 1 from prova_eventos.dev_envios d where d.atividade = q.atividade and d.assinatura = a.id) order by q.atividade loop
        eid := 'evt_est_' || substr(encode(sha256(convert_to('dev|' || a.id || '|' || f.atividade || '|0'" "and q.tratada_em is null
                 order by q.atividade loop
        eid := 'evt_est_' || substr(encode(sha256(convert_to('dev|' || a.id || '|' || f.atividade || '|' || clock_timestamp()::text"
mut "M3 erro do despertar derruba a Central" "  exception when others then
    insert into prova_eventos.registro (metodo, detalhe) values ('despertar_erro'" "  exception when division_by_zero then
    insert into prova_eventos.registro (metodo, detalhe) values ('despertar_erro'"
mut "M4 lembrete sem limite" "having bool_or(v.entregue_em is not null) and max(d.lembrete) < 2" "having bool_or(v.entregue_em is not null) and max(d.lembrete) < 9"
mut "M5 recuperação desligada" "perform public.prova_eventos_dev('recuperar', '{}'::jsonb);" "perform 1;"
mut "M6 confirmação não trata a atividade" "update prova_eventos.dev_fila set tratada_em = new.confirmado_em" "update prova_eventos.dev_fila set obs = obs"
mut "M7 texto livre no evento" "'tipo', f.tipo_ordem,
            'em'" "'tipo', f.tipo_ordem, 'detalhe', (select detalhe from pts_hml.ordem_atividade where id = f.atividade),
            'em'"
