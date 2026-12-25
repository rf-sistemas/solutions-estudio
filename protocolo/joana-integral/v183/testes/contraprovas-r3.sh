#!/bin/bash
# r3 (TSK-20261225-WR6XAD): cada proteção nova retirada tem de fazer FALHAR o seu teste em r3.test.mjs. Só Node, cópias temporárias.
set -uo pipefail; AQ=$(cd "$(dirname "$0")" && pwd); V=$(cd "$AQ/.." && pwd); W=$(mktemp -d); trap 'rm -rf "$W"' EXIT
caso() { local d=$W/$1; mkdir -p "$d"; cp -r "$V/funcao" "$V/testes" "$d/"
  A="$3" B="$4" node -e 'const fs=require("fs"),f=process.argv[1],t=fs.readFileSync(f,"utf8"),{A,B}=process.env;if(t.split(A).length!==2)process.exit(1);fs.writeFileSync(f,t.split(A).join(B))' "$d/$2" || { echo "✖ $1: a mutação não casa"; return; }
  local f; f=$(node --test --no-warnings --test-name-pattern="^$5" "$d/testes/r3.test.mjs" 2>&1 | grep -oE '^not ok [0-9]+ - [A-Z0-9-]+' | awk '{print $5}' | sort -u | paste -sd' ')
  [ -n "$f" ] && echo "✔ $1 → falha $f" || echo "✖ $1 → nenhum teste falhou"; }
caso n5-sem-negacao-r3 funcao/intencao.mjs ' || RE_NEGA_R3.test(f)' '' N5-01
caso n5-sem-negacao-d3 funcao/intencao.mjs ' || RE_NEGA_D1.test(f)' '' N5-01
caso n1-conversa-retoma funcao/intencao.mjs '!frases.some((f) => RE_CONVERSA.test(f) || /\?$/.test(f))' 'true' N1-01
caso n2-participio-livre-promessa funcao/intencao.mjs 'o = RE_ORDEM.test(s) || RE_FEITO_PART.test(s)' 'o = RE_ORDEM.test(s)' N2-01
caso n2-cancelado-so funcao/intencao.mjs '(RE_CANCELADO_SO.test(s) || RE_CANCELAMENTO_FEITO.test(s) ?' '(RE_CANCELAMENTO_FEITO.test(s) ?' N2-02
caso n2-cancelamento-feito funcao/intencao.mjs '(RE_CANCELADO_SO.test(s) || RE_CANCELAMENTO_FEITO.test(s) ?' '(RE_CANCELADO_SO.test(s) ?' N2-02
caso n2-ressalva-vira-negacao funcao/intencao.mjs 'if (RE_NAO.test(s.replace(RE_RESSALVA, ""))) return false;' 'if (RE_NAO.test(s)) return false;' N2-04
caso n3-ignora-estado-lido funcao/intencao.mjs 'if (lidosEst.length) return' 'if (false) return' N3-01
caso n3-comprovado-aceita-tudo funcao/intencao.mjs 'if (cod.length && L.comprovados && cod.every((c) => L.comprovados.has(c))) return false;' '' N3-03
