#!/bin/bash
# defeitos plantados no delta: cada um tem de ser pego pelo teste indicado. PARTE=0|1 DE=2 divide em duas execuções (PORTA diferente); SO=texto filtra
AQ=$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd); source "$AQ/base.sh"; set +e; export AQUI X
python3 - "$X/janela_retorno_corrigir.sql" "$X" > "$X/lista" <<'P'
import sys; s=open(sys.argv[1]).read(); d=sys.argv[2]
M=[("sem a linha na rodada","  execute replace(d, a, n || a);\n","","^JR-01"),("ignora ciclo desligado","if not joana_memoria._ret_ligado() then return false; end if;","","^JR-11"),
("qualquer estado","r.estado = 'aguardando' and ","","^JR-15"),("qualquer decisão","r.decisao = 'corrigir' and ","","^JR-15"),("qualquer código de espera"," and r.codigo in ('sem_janela', 'fora_do_escopo', 'janela_curta')","","^JR-15"),
("sem o código sem_janela","('sem_janela', ","(","^JR-01"),("sem os outros dois códigos",", 'fora_do_escopo', 'janela_curta'","","^JR-15"),
("sem prazo de 72 h","r.em > now() - make_interval(hours => least(72, joana_memoria._ret_cfg('retorno_max_horas')::int)) and ","","^JR-11"),("ignora a marca de ativação"," and r.atividade > joana_memoria._ret_cfg('retorno_desde')::bigint","","^JR-15"),
("ignora o corte","and greatest(r.entrou_em, r.atualizado_em) > p_corte","","^JR-15"),("ignora cancelada","i.estado <> 'cancelada' and ","","^JR-15"),("ignora suspensa","i.suspensa_em is null and ","","^JR-15"),
("ignora mensagem não lida","joana_memoria._enc_nao_lida(i.protocolo, i.autorizada_seq) is null and ","","^JR-05"),("ignora veto"," and joana_memoria._ret_veto(i) is null","","^JR-05"),
("ignora projeto","\n      and (jsonb_typeof(d.corpo->'projetos') is distinct from 'array' or d.corpo->'projetos' ? t.projeto)","","^JR-08"),("vale para o D3 também","p_agente = ''dev1-claude'' and pts_hml._jd_retorno","pts_hml._jd_retorno","^JR-15"),
("aberta a service_role","revoke all on function pts_hml._jd_retorno_corrigir(timestamptz) from public, anon, authenticated, service_role;","","^JR-13")]
for i,(n,a,b,t) in enumerate(M):
    assert s.count(a)==1,(n,s.count(a)); open(f"{d}/mut{i}.sql","w").write(s.replace(a,b)); print(f"{i}|{n}|{t}")
P
[ -s "$X/lista" ] || exit 1; chmod a+r "$X"/*.sql
um() { IFS='|' read -r i n t <<< "$1"; m=jr_m$i; for t in $t; do
  $PSQL -q -c "create database $m template jr_antes" || return; sed -E 's/^\s*create extension.*//' "$X/mut$i.sql" > "$X/mm$i.sql"; chmod a+r "$X/mm$i.sql"; $PSQL -d $m -q -v ON_ERROR_STOP=1 -f "$X/mm$i.sql" > /dev/null 2>&1 || { echo "✔ $n: nem instala"; return; }
  MOLDE_JR=$m node --test --experimental-strip-types --no-warnings --test-name-pattern="$t" "$AQUI/retorno-corrigir.test.mjs" > "$X/mut$i.out" 2>&1 && echo "✖ $n: NÃO PEGO por $t" || echo "✔ $n: pego por ${t#^} ($(grep -m1 -oE 'AssertionError[^:]*|Error: .{0,80}' "$X/mut$i.out"))"; done; }; export -f um
awk "NR % ${DE:-1} == ${PARTE:-0}" "$X/lista" | grep -E "${SO:-.}" | xargs -P "${JOBS:-4}" -d '\n' -I{} bash -c 'um "$1"' _ {} | sort -k2 | tee "$X/r"; echo "defeitos: $(grep -c '^✔' "$X/r") pegos, $(grep -c '^✖' "$X/r") não pegos"; ! grep -q '^✖' "$X/r"
