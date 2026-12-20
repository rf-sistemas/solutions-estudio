#!/bin/bash
# D8 · Demanda nº 20 · REVERSÃO da função `estudio-joana`. Ordem: 1) tela com data-ligado="0" (D7), 2) este script, 3) volta do D4 se for o caso.
# Apagar a função não apaga nada do banco nem do bucket: pedidos e conversas ficam; a tela volta ao canal simulado e as pendências ficam no aparelho.
# Não toca no estudio-motor, no MCP nem em segredo. Sem `--confirmo` só mostra o que faria.
# Uso: bash reverter.sh <project-ref do HML> [--confirmo]
set -euo pipefail
REF="${1:-}"; CONFIRMO="${2:-}"
[[ "$REF" =~ ^[a-z0-9]{20}$ ]] || { echo "uso: bash reverter.sh <project-ref de 20 caracteres> [--confirmo]"; exit 2; }
echo "vai apagar SÓ a função estudio-joana do projeto $REF."
if [ "$CONFIRMO" != "--confirmo" ]; then echo "SIMULAÇÃO: nada foi apagado. Para reverter: bash reverter.sh $REF --confirmo"; exit 0; fi
supabase functions delete estudio-joana --project-ref "$REF"
echo "função apagada. Conferir: GET …/functions/v1/estudio-joana/estudio/v1/pedidos → 404 (função inexistente)."
