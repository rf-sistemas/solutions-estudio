"""D7 · põe as 3 linhas da rota do painel (D1, 1e59dea) na pts-hml, por âncora. Uso: python3 encaixar.py <diff> <index.ts>. Âncora ausente ou repetida: para sem gravar."""
import sys
novas = [l[1:] for l in open(sys.argv[1], encoding="utf-8").read().split("\n") if l.startswith("+") and not l.startswith("+++")]
linhas = open(sys.argv[2], encoding="utf-8").read().split("\n")
assert len(novas) == 3 and novas[0].startswith("import { rotaOperacional }") and "/pts/v1/painel/operacional" in novas[2], "PARAR: a entrega do D1 mudou de forma"

def depois_de(ancora, acrescentar):
    onde = [i for i, l in enumerate(linhas) if l.startswith(ancora)]
    if len(onde) != 1: sys.exit(f"PARAR: a âncora {ancora[:60]!r} aparece {len(onde)} vezes. Nada foi gravado.")
    linhas[onde[0] + 1:onde[0] + 1] = acrescentar

depois_de("import { chaveFixada, conferirAssinatura", novas[:1])
depois_de('      if (req.method === "GET" && rota === "/pts/v1/painel/central") return', novas[1:])
open(sys.argv[2], "w", encoding="utf-8").write("\n".join(linhas))
