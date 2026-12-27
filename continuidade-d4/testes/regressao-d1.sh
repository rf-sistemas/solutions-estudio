#!/bin/bash
# A suíte dos registros reais do D1 (50e3cd6, inalterada, salvo a chamada do RG-08 abaixo) rodando com a função PUBLICADA (v21) e a continuidade LIGADA. SEM=1: a mesma suíte e a mesma função, sem a peça (comparação)
source "$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)/base.sh"; set +e; S=$WTB/protocolo/joana-integral/registros-reais/testes; O=$X/reg; mkdir -p "$O"
if [ -z "${SEM:-}" ]; then mv "$BX/f-cont/atender.mjs" "$BX/f-cont/atender0.mjs"; cat > "$BX/f-cont/atender.mjs" <<'J'
export * from "./atender0.mjs"; import { atender as a0 } from "./atender0.mjs"; import { comContinuidade } from "./continuidade.mjs"; export const atender = (m, d) => a0(m, comContinuidade(m, d));
J
MOLDE_RN=cj; else MOLDE_RN=cj0; fi
# contrato novo: o painel exige identidade. A única chamada direta da suíte sem ela (RG-08) passa a informar o pedido; o resto da suíte é o original
sed -i 's/rpc(b)("joana_integral_painel", { op: "painel", p: {} })/rpc(b)("joana_integral_painel", { op: "painel", p: { protocolo: x.p } })/' "$S/registros.test.mjs"
export MOLDE_RN FUNCAO_RN=$BX/f-cont/
g() { node --test --experimental-strip-types --no-warnings --test-reporter=spec --test-name-pattern="$2" "$S/$1.test.mjs" > "$O/$3" 2>&1; }
g registros '^RG-0[1-4]' a & g registros '^RG-(0[5-9]|1)' b & g unidade '^RU-' c & g achados '^IV-' d & wait; g achados '^RA-[1-5] ' e & g achados '^RA-([6-9]|10)' f & g achados '^RA-1[1-4]' h & wait
for s in "$O"/*; do sed -E 's/ \([0-9.]+ms\)//; /failing tests:/,$d' "$s"; done > "$X/tudo"; [ -n "${CRU:-}" ] && cat "$O"/*; grep -E '^✖' "$X/tudo"; echo "${SEM:+SEM a peça: }regressão D1 sobre a v21: $(grep -cE '^✔ (R[GUA]|IV)-' "$X/tudo") ok, $(grep -cE '^✖ ' "$X/tudo") falhas"
