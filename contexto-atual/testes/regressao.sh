#!/bin/bash
# bash contexto-atual/testes/regressao.sh <convivencia|orcamento|missao|retorno> [SEM=1]   As suítes do consolidado d1496651, sem mudar uma linha, com a função encaixada (SEM=1: sem o encaixe). Um alvo por vez; podem rodar juntos, cada um com a sua PORTA
CT=$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd); CG=$(git -C "$CT" rev-parse --show-toplevel); CONS=d1496651e13d9ce50ee94f8ac57ffbf8a7b3c788; W=$(mktemp -d); chmod 755 "$W"; trap 'git -C "$CG" worktree remove --force "$W/cons"; rm -rf "$W"' EXIT
git -C "$CG" worktree add -q --detach "$W/cons" $CONS || exit 1; mkdir "$W/im" "$W/ctx"; cp "$W"/cons/integridade-missao-d2/funcao/*.mjs "$W/im/"; cp "$CT"/../funcao/*.mjs "$W/ctx/"
if [ -z "${SEM:-}" ]; then mkdir "$W/dois"; cat > "$W/dois/encaixar.mjs" <<J
import { execFileSync as x } from "node:child_process"; const [de, para] = process.argv.slice(2); x("node", ["$W/im/encaixar.mjs", de, para + "-im"], { stdio: "inherit" }); x("node", ["$W/ctx/encaixar.mjs", para + "-im", para], { stdio: "inherit" });
J
export FNIM="$W/dois"; fi
case $1 in retorno) bash "$W/cons/integridade-missao-d2/testes/regressao.sh";; convivencia|orcamento|missao) bash "$W/cons/consolidacao-v28/testes/rodar.sh" "$1";; *) echo "alvo desconhecido"; exit 2;; esac
