#!/bin/bash
# Defeitos plantados numa cópia temporária: cada um tem de ser pego pelo teste indicado. bash escala-exemplo/testes/mutacoes.sh
D=$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd); export T=$(mktemp -d); trap 'rm -rf "$T"' EXIT
python3 -I - "$D" "$T" > "$T/lista" <<'P' || exit 1
import sys,os,shutil
D,T=sys.argv[1:]; F="escala.mjs"
M=[("gerar ignora o descanso",F,"p.ini - f.fim >= regras.descansoHoras * HORA)","true)","E-04"),
("conferir aceita descanso curto",F,"l[i].ini - l[i - 1].fim < regras.descansoHoras * HORA","false","E-04"),
("gerar conta 6 dias em vez de 7",F,"ms(data) - ms(f.data) < 7 * DIA","ms(data) - ms(f.data) < 6 * DIA","E-05"),
("conferir aceita excesso em 7 dias",F,"if (soma > regras.maxHoras7Dias)","if (false)","E-05"),
("limite exato de horas é recusado",F,"t.horas) <= regras.maxHoras7Dias","t.horas) < regras.maxHoras7Dias","E-05"),
("ausência só no dia em que o turno começa",F,"ms(a) < p.fim && ms(a) + DIA > p.ini","a === p.data","E-06"),
("vaga aberta não é avisada",F,"if (escolhidos.length < t.vagas) faltas.push","if (false) faltas.push","E-07"),
("não divide as horas",F,"a.horas - b.horas || ","","E-03"),
("29/02 inexistente é aceito",F,' && new Date(x + "T00:00:00Z").toISOString().slice(0, 10) === x',"","E-09"),
("conferir não refaz as horas",F,"if (escala.horas[id] !== l.reduce((s, x) => s + x.horas, 0))","if (false)","E-10"),
("troca altera a escala original",F,"structuredClone(escala)","escala","E-11"),
("troca não é conferida",F,"if (!depois.ok)","if (false)","E-11"),
("comando esconde a vaga aberta","cli.mjs","e.completa ? 0 : 3;\n  } else if","0;\n  } else if","E-13")]
for i,(t,f,a,b,q) in enumerate(M):
    shutil.copytree(D,f"{T}/m{i}"); s=open(f"{D}/{f}").read(); assert s.count(a)==1,(t,s.count(a))
    open(f"{T}/m{i}/{f}","w").write(s.replace(a,b)); print(f"{i}|{t}|{q}")
P
um() { IFS='|' read -r i n t <<< "$1"; timeout 50 node --test --test-reporter=spec --test-name-pattern="^$t" "$T/m$i/testes/escala.test.mjs" > "$T/o$i" 2>&1 && echo "✖ $n: NÃO PEGO por $t" || { grep -qE "^✖ $t" "$T/o$i" && echo "✔ $n: pego por $t" || echo "? $n: o teste não chegou a rodar"; }; }; export -f um
xargs -P "${JOBS:-3}" -d '\n' -I{} bash -c 'um "$1"' _ {} < "$T/lista" | sort -k2 > "$T/res"; cat "$T/res"
echo "defeitos: $(grep -c '^✔' "$T/res") pegos, $(grep -cv '^✔' "$T/res") não pegos"; [ "$(grep -c '^✔' "$T/res")" = "$(wc -l < "$T/lista")" ]
