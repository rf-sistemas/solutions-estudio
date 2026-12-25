#!/bin/bash
# Roda as sondas do D3 (solutions-tests f2cebb5, sem alterar) sobre um commit desta entrega, com o SQL real da Central em PostgreSQL descartável.
# Vale o bloco "com o ajuste" (SUGESTAO=1 FIX=1): P-1 a P-4 e N-1 só passam se os achados estiverem CORRIGIDOS. A correção vem da entrega; sugestao.mjs não é aplicado.
# Uso: TESTS=<clone solutions-tests> DENO=<deno 2.9.10> bash ponte-inicio-d4/sondas-d3.sh [commit]
exec </dev/null; EST=$(cd "$(dirname "$0")/.." && pwd); ALVO=$(git -C "$EST" rev-parse "${1:-HEAD}"); D3=f2cebb52def06f7d64304a0320a761c464ab5516; P=homologacao/od016/ponte-inicio-rapido-278e121-20261225/testes
X=$(mktemp -d); trap 'rm -rf "$X"' EXIT; for f in rodar.sh sondas.test.mjs fase_na_validade.sql; do git -C "$TESTS" show "$D3:$P/$f" > "$X/$f" || exit 1; done; echo 'process.exit(0)' > "$X/sugestao.mjs"
ALVO=$ALVO bash "$X/rodar.sh" "$EST" > "$X/saida" 2>&1; echo "ponte/v2 (árvore git): $(git -C "$EST" rev-parse "$ALVO:ponte/v2")"; sed -n '/^== md5/,/^== entrega/p' "$X/saida" | grep -v '^== entrega'; sed -n '/^== com o ajuste/,/^== testes do D4/p' "$X/saida" | sed '1s/.*/== sondas do D3, modo CORRIGIDO, sobre a entrega/' | grep -v '^== testes do D4'
grep -q '^ℹ fail 0' <(sed -n '/^== com o ajuste/,$p' "$X/saida") || { tail -60 "$X/saida"; exit 1; }
