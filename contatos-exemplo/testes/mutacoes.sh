#!/bin/bash
# Defeitos plantados numa cópia temporária: cada um tem de ser pego pelo teste indicado. bash contatos-exemplo/testes/mutacoes.sh
D=$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd); export T=$(mktemp -d); trap 'rm -rf "$T"' EXIT
python3 -I - "$D" "$T" > "$T/lista" <<'P' || exit 1
import sys,os,shutil
D,T=sys.argv[1:]; F="contatos.mjs"
M=[("acento muda a ordem e a busca",F,r'.normalize("NFD").replace(/\p{M}/gu, "")',"","C-09"),
("DDD 55 é tratado como país",F,' && (d.length === 12 || d.length === 13)',"","C-03"),
("telefone de outro país é aceito",F,'else if (x.trim().startsWith("+")) return null;',"","C-03"),
("email guardado com maiúscula",F,"x.trim().toLowerCase()","x.trim()","C-02"),
("aceita contato sem telefone nem email",F,"if (vazio(dados.telefone) && vazio(dados.email))","if (false)","C-05"),
("campo desconhecido passa calado",F,"if (!CAMPOS.includes(k))","if (false)","C-05"),
("repetido é aceito",F,"if (p.length) throw new ErroContato(p); return c;","return c;","C-06"),
("o próprio contato conta como repetido",F,"o.id !== c.id && ","","C-07"),
("id removido é reaproveitado",F,"id: l.proximo,","id: Math.max(0, ...l.contatos.map((x) => x.id)) + 1,","C-08"),
("mudança altera a lista original",F,"return structuredClone(lista);","return lista;","C-08"),
("busca aceita qualquer palavra",F,"palavras.every(","palavras.some(","C-10"),
("lista adulterada é usada",F,"if (!r.ok) throw","if (false) throw","C-11"),
("conferir não vê repetido",F,"vistos.push({ ...certo, id });","","C-11"),
("comando devolve 0 na lista ruim","cli.mjs","x.ok ? 0 : 1","0","C-13")]
for i,(t,f,a,b,q) in enumerate(M):
    shutil.copytree(D,f"{T}/m{i}"); s=open(f"{D}/{f}").read(); assert s.count(a)==1,(t,s.count(a))
    open(f"{T}/m{i}/{f}","w").write(s.replace(a,b)); print(f"{i}|{t}|{q}")
P
um() { IFS='|' read -r i n t <<< "$1"; timeout 50 node --test --test-reporter=spec --test-name-pattern="^$t" "$T/m$i/testes/contatos.test.mjs" > "$T/o$i" 2>&1 && echo "✖ $n: NÃO PEGO por $t" || { grep -qE "^✖ $t" "$T/o$i" && echo "✔ $n: pego por $t" || echo "? $n: o teste não chegou a rodar"; }; }; export -f um
xargs -P "${JOBS:-3}" -d '\n' -I{} bash -c 'um "$1"' _ {} < "$T/lista" | sort -k2 > "$T/res"; cat "$T/res"
echo "defeitos: $(grep -c '^✔' "$T/res") pegos, $(grep -cv '^✔' "$T/res") não pegos"; [ "$(grep -c '^✔' "$T/res")" = "$(wc -l < "$T/lista")" ]
