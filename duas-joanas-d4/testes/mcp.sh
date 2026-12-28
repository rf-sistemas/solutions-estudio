#!/bin/bash
# DENO=<deno 2.1.4> bash mcp.sh   A v32 inteira no Deno (módulos do GitHub e do npm de verdade) contra as portas do PG16 descartável. Simulados: login, tabelas do MCP e o endereço do Supabase
source "$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)/base.sh"; set +e; export DENO=${DENO:-deno}
node --test --experimental-strip-types --no-warnings --test-reporter=spec "$DJ/testes/mcp.test.mjs" 2>&1 | sed -E 's/ \([0-9.]+ms\)//'; exit "${PIPESTATUS[0]}"
