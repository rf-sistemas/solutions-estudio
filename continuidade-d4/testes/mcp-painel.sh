#!/bin/bash
# DENO=<deno 2.1.4> bash mcp-painel.sh   B-2: a entrada do mcp-estudio, com o código lido do GitHub por commit, contra as portas reais no PG16 descartável. Precisa de rede para baixar os módulos; nenhum banco real é chamado
source "$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)/base.sh"; set +e; export DENO=${DENO:-deno}
node --test --experimental-strip-types --no-warnings --test-reporter=spec "$CQ/mcp-painel.test.mjs" 2>&1 | sed -E 's/ \([0-9.]+ms\)//'; exit "${PIPESTATUS[0]}"
