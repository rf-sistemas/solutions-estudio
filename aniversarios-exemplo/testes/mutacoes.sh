#!/bin/bash
# Defeitos plantados numa cópia temporária: cada um tem de ser pego pelo teste indicado. bash aniversarios-exemplo/testes/mutacoes.sh
D=$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd); export T=$(mktemp -d); trap 'rm -rf "$T"' EXIT
python3 -I - "$D" "$T" > "$T/lista" <<'P' || exit 1
import sys,os,shutil
D,T=sys.argv[1:]; F="aniversarios.mjs"
M=[("acento muda a ordem",F,r'.normalize("NFD").replace(/\p{M}/gu, "")',"","A-08"),
("todo ano divisível por 4 é bissexto",F,"(a % 4 === 0 && a % 100 !== 0) || a % 400 === 0","a % 4 === 0","A-11"),
("29 de fevereiro some no ano comum",F,"Math.min(n.dia, diasNoMes(ano, n.mes))","n.dia","A-11"),
("dia que não existe é aceito",F,"dia <= diasNoMes(ano ?? 2000, mes)","dia <= 31","A-03"),
("hoje sem ano é aceito",F,"ano === null ? !semAno :","ano === null ? false :","A-10"),
("campo desconhecido passa calado",F,"if (!CAMPOS.includes(k))","if (false)","A-04"),
("repetido é aceito",F,"if (p.length) throw new ErroAniversario(p); return c; }","return c; }","A-05"),
("homônimo com outra data é recusado",F,"o.nascimento === c.nascimento && ","","A-05"),
("a própria pessoa conta como repetida",F,"o.id !== c.id && ","","A-06"),
("id removido é reaproveitado",F,"id: l.proximo,","id: Math.max(0, ...l.pessoas.map((x) => x.id)) + 1,","A-07"),
("mudança altera a lista original",F,"return structuredClone(lista);","return lista;","A-07"),
("aniversário de hoje não aparece",F,"faltam < 0 ||","faltam <= 0 ||","A-09"),
("não vira o ano",F,"[h.ano, h.ano + 1]","[h.ano]","A-09"),
("limite de dias não é inclusivo",F,"faltam <= dias","faltam < dias","A-10"),
("idade um ano a menos",F,"ano - n.ano","ano - n.ano - 1","A-09"),
("o dia do nascimento conta como aniversário",F,"ano <= n.ano","ano < n.ano","A-12"),
("lista adulterada é usada",F,"if (!r.ok) throw","if (false) throw","A-13"),
("conferir não vê repetido",F,"vistos.push({ ...certo, id });","","A-13"),
("comando devolve 0 na lista ruim","cli.mjs","x.ok ? 0 : 1","0","A-15")]
for i,(t,f,a,b,q) in enumerate(M):
    shutil.copytree(D,f"{T}/m{i}"); s=open(f"{D}/{f}").read(); assert s.count(a)==1,(t,s.count(a))
    open(f"{T}/m{i}/{f}","w").write(s.replace(a,b)); print(f"{i}|{t}|{q}")
P
um() { IFS='|' read -r i n t <<< "$1"; timeout 50 node --test --test-reporter=spec --test-name-pattern="^$t" "$T/m$i/testes/aniversarios.test.mjs" > "$T/o$i" 2>&1 && echo "✖ $n: NÃO PEGO por $t" || { grep -qE "^✖ $t" "$T/o$i" && echo "✔ $n: pego por $t" || echo "? $n: o teste não chegou a rodar"; }; }; export -f um
xargs -P "${JOBS:-3}" -d '\n' -I{} bash -c 'um "$1"' _ {} < "$T/lista" | sort -k2 > "$T/res"; cat "$T/res"
echo "defeitos: $(grep -c '^✔' "$T/res") pegos, $(grep -cv '^✔' "$T/res") não pegos"; [ "$(grep -c '^✔' "$T/res")" = "$(wc -l < "$T/lista")" ]
