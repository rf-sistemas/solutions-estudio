"""D4 · I-2: aplica um patch de contexto por TRECHO, não pelo número da linha. Uso: python3 -I encaixar.py <index.ts> <patch>...
Cada trecho (contexto + linhas retiradas) tem de aparecer exatamente uma vez. Ausente ou repetido: para, e nada é gravado."""
import sys
alvo = sys.argv[1]; s = open(alvo, encoding="utf-8").read()
for p in sys.argv[2:]:
    trechos = []
    for l in open(p, encoding="utf-8").read().splitlines():
        if l.startswith(("--- ", "+++ ")): continue
        if l.startswith("@@"): trechos.append([]); continue
        trechos[-1].append((l[:1], l[1:]))
    for t in trechos:
        antes = "\n".join(x for m, x in t if m != "+") + "\n"; depois = "\n".join(x for m, x in t if m != "-") + "\n"
        u = "\n" + s; n = sum(u.startswith("\n" + antes, i) for i in range(len(u)) if u[i] == "\n")   # str.count não veria dois trechos colados
        if n != 1: sys.exit(f"PARAR: {p}: o trecho {antes[:90]!r} aparece {n} vezes. Nada foi gravado.")
        s = ("\n" + s).replace("\n" + antes, "\n" + depois, 1)[1:]
open(alvo, "w", encoding="utf-8").write(s)
