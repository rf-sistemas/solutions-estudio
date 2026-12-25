#!/bin/bash
# Defeitos plantados numa cópia: cada um tem de ser pego por algum caso. bash leitura-ritmo-d4/testes/mutacoes.sh
D=$(cd "$(dirname "$0")/.." && pwd); ok=0
m() { local nome=$1 arq=$2 de=$3 para=$4 W; W=$(mktemp -d); cp "$D"/sql/*.sql "$W"; python3 -I - "$W/$arq" "$de" "$para" <<'P' || { echo "✖ $nome: trecho não encontrado"; ok=1; return; }
import sys; f, a, b = sys.argv[1:]; s = open(f).read(); assert a in s; open(f, 'w').write(s.replace(a, b, 1))
P
  s=$(LR=$W bash "$D/testes/rodar.sh" 2>&1); r=$(echo "$s" | sed '/failing tests/,$d' | grep -oE '^✖ LR-[0-9]+' | cut -c5- | sort -u | tr '\n' ' '); [ -n "$r" ] && echo "✔ $nome: pego por $r" || { echo "✖ $nome: NÃO PEGO $(echo "$s" | grep -m1 -E 'ERROR|FALHA')"; ok=1; }; rm -rf "$W"; }
I=leitura_ritmo.sql V=leitura_ritmo_volta.sql
m "M1 informa 0 sempre" $I "then 0 else p_min end" "then 0 else 0 end"
m "M2 informa sempre o canal (sem efeito)" $I "then 0 else p_min end" "then p_min else p_min end"
m "M3 ignora a prova: basta a ordem não estar aberta" $I "case when pts_hml.d1_sessao_encerrada(p_agente) then" "case when not exists (select 1 from pts_hml.ordens where para = p_agente and estado in ('acionada','recebida','em_execucao')) then"
m "M4 auxiliar aberta à service_role" $I "from public, anon, authenticated, service_role;" "from public, anon, authenticated; grant execute on function pts_hml.d4_intervalo_informado(text, int) to service_role;"
m "M5 sem a proteção para quando o ritmo sai" $I "if to_regprocedure('pts_hml.d1_sessao_encerrada(text)') is null then return p_min; end if;" ""
m "M6 aceita leitura diferente da conferida" $I "raise exception 'PARAR: pts_central_leitura não é a conferida (já corrigida ou alterada)'" "raise notice 'x'"
m "M7 mexe também no canal" $I "commit;" "update pts_hml.canais set intervalo_min = 0 where agente = 'desenvolvedor-3'; commit;"
m "M8 a volta deixa a auxiliar" $V "drop function pts_hml.d4_intervalo_informado(text, int);" ""
exit $ok
