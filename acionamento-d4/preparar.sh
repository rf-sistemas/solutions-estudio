#!/bin/bash
# D4 · SOL20-BOTAO-01 — extrai, SEM COPIAR PARA O RAMO, as peças dos outros desenvolvedores nos commits fixados abaixo. Só lê o git.
# Uso: source acionamento-d4/preparar.sh   → exporta D4_REG (Registro do D7), D4_D1 (distribuidor do D1) e D4_CORE (núcleo de ordens)
set -euo pipefail
R=$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)
export D7_COMMIT=6e2cadf D1_COMMIT=040253f D1_MCP_COMMIT=7c96183
pega() { git -C "$R" cat-file -e "$1^{commit}" 2>/dev/null || git -C "$R" fetch -q --depth=60 origin "+refs/heads/$2:refs/remotes/origin/$2"; git -C "$R" cat-file -e "$1^{commit}"; }
pega $D7_COMMIT claude/d7-entrega5; pega $D1_COMMIT claude/d1-maestro-piloto; pega $D1_MCP_COMMIT claude/d1-mcp-v18
X=${D4_EXTRAIDO:-$(mktemp -d)}; mkdir -p "$X/d7" "$X/d1" "$X/core"; chmod 755 "$X"
git -C "$R" archive $D7_COMMIT registro-agentes custodia | tar -x -C "$X/d7"
git -C "$R" archive $D1_COMMIT protocolo/maestro | tar -x -C "$X/d1"
git -C "$R" archive $D1_MCP_COMMIT custodia/ordens-core.mjs supabase/functions/mcp-estudio-v21 | tar -x -C "$X/core"
# o núcleo do D1 recusa D4–D8 (barreira B-1 do D5). Só na cópia temporária do laboratório entra a proposta ao D1; o ramo dele não muda.
(cd "$X/core" && git apply --unsafe-paths "$R/acionamento-d4/proposta-d1/barreiras-d4-d8.patch" 2>/dev/null || patch -s -p1 < "$R/acionamento-d4/proposta-d1/barreiras-d4-d8.patch")
export D4_REG="$X/d7/registro-agentes" D4_D1="$X/d1/protocolo/maestro" D4_CORE="$X/core"
