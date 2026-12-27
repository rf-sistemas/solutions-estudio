#!/bin/bash
# A suíte ORIGINAL da ponte (D1/D4) com a identidade do D2 no lugar: agente desenvolvedor-2, emissor d2-hml, segredos PTS_D2. Contraprova: sem o selo por emissor, tem de falhar.
R=$(git -C "$(dirname "$0")" rev-parse --show-toplevel); D=$(mktemp -d); trap 'rm -rf "$D"' EXIT; cp -r "$R/ponte" "$R/custodia" "$R/docs" "$D/"; cd "$D"
sed -i -e 's/integridade.emissor, "dev1-claude"/integridade.emissor, "d2-hml"/' -e 's/agente: "dev1-claude", identidade: "dev1-rotina"/agente: "desenvolvedor-2", emissor: "d2-hml", identidade: "d2-rotina"/' -e 's/dev1-rotina/d2-rotina/g; s/dev1-claude/desenvolvedor-2/g; s/PTS_DEV1/PTS_D2/g; s/PONTE_DEV1/PONTE_D2/g' ponte/v2/inicio.test.mjs
t() { local s; s=$(timeout 90 node --test --test-timeout=20000 --test-force-exit ponte/v2/inicio.test.mjs ponte/v2/sessao.test.mjs 2>&1 | grep -E "^# (pass|fail)" | paste -sd" "); echo "${s:-não termina (recusada)}"; }
echo "ponte com a identidade do D2: $(t)"; sed -i 's/c.emissor || c.agente/c.agente/' ponte/v2/executar.mjs; echo "contraprova, selo pelo nome do agente (como era): $(t), de 30: recusada"
