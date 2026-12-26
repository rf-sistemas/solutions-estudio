#!/bin/bash
# D4 · Demanda nº 20 (v4: + quarta.test.mjs, segurança final; v5: + etapa8.test.mjs e integrado-d6-d7.test.mjs, etapa 8; v5.1: + conferencia-4040970.test.mjs; v5.2: + recebimento.test.mjs, recebimento automático; v5.3: + integracao-eventos-v02.test.mjs e trava-entrega.test.mjs; v5.4: + v54.test.mjs, sessões manuais, tela e recuperação; v5.5: + v55.test.mjs, ajuste da Joana; V-2: + v2-dispositivo.test.mjs, troca de aparelho) — roda tudo num Postgres 16 descartável. Uso (da raiz do repositório): bash joana-estudio-d4/testes/rodar.sh
#   PORTA=…        porta do Postgres descartável (padrão 55620; as mutações usam 55630 — A-15: suítes em paralelo não se cruzam)
#   D4_EVIDENCIAS=1 grava as saídas em joana-estudio-d4/evidencias/ (sem isso, nada versionado é reescrito — A-15)
# 1ª rodada: todas as suítes no banco d4 (cadeia oficial de 51e61a1). 2ª rodada: as suítes de BANCO de novo no d4v16 (candidata v16 do
# D1 5e13325, com a trava d4_ordem_unica) e 3ª no d4v16sem (a mesma v16 SEM o gatilho opcional). O ciclo completo roda nos três
# (ciclo.test.mjs Z01/Z02/Z03). compat.test.mjs usa o código real do D8 d65ff96 e do D6 1922bd5 (lido por git show, sem copiar).
set -euo pipefail
R=$(cd "$(dirname "$0")/../.." && pwd); cd "$R"
source joana-estudio-d4/testes/base.sh
export D4_PSQL="$PSQL"
T=joana-estudio-d4/testes
echo "== rodada 1: banco d4 (base 51e61a1) =="
D4_DB=d4 node --test --test-concurrency=1 --test-reporter=spec $T/banco.test.mjs $T/novos.test.mjs $T/contraprovas.test.mjs $T/terceira.test.mjs $T/quarta.test.mjs $T/etapa8.test.mjs $T/recebimento.test.mjs $T/integracao-eventos-v02.test.mjs $T/trava-entrega.test.mjs $T/v54.test.mjs $T/v55.test.mjs $T/v2-dispositivo.test.mjs $T/conferencia-4040970.test.mjs $T/componentes.test.mjs $T/compat.test.mjs $T/integrado-d6-d7.test.mjs $T/ciclo.test.mjs ${D4_SO:-}
if [ "${D4_V16:-}" = 1 ]; then
  echo "== rodada 2: banco d4v16 (candidata v16 $D4_V16_COMMIT, COM o gatilho opcional d4_ordem_unica) =="
  D4_DB=d4v16 node --test --test-concurrency=1 --test-reporter=spec $T/banco.test.mjs $T/novos.test.mjs $T/contraprovas.test.mjs $T/terceira.test.mjs $T/quarta.test.mjs $T/etapa8.test.mjs $T/recebimento.test.mjs ${D4_SO:-}
  echo "== rodada 3: banco d4v16sem (candidata v16 $D4_V16_COMMIT, SEM o gatilho opcional d4_ordem_unica) =="
  D4_DB=d4v16sem node --test --test-concurrency=1 --test-reporter=spec $T/banco.test.mjs $T/novos.test.mjs $T/contraprovas.test.mjs $T/terceira.test.mjs $T/quarta.test.mjs $T/etapa8.test.mjs $T/recebimento.test.mjs ${D4_SO:-}
fi
