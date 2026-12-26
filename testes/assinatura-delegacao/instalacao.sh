#!/bin/bash
# bash testes/assinatura-delegacao/instalacao.sh   Ensaia, numa cópia descartável, juntar o commit atual ao main, conferir a tela desligada e voltar. Não envia nada.
# bash testes/assinatura-delegacao/instalacao.sh publicada   Depois da publicação: compara os arquivos no ar com o pacote. Só leitura.
set -euo pipefail
R=$(cd "$(dirname "${BASH_SOURCE[0]}")/../.." && pwd); S="$R/assinatura-delegacao/TELA-SHA256SUMS"
if [ "${1:-}" = publicada ]; then
  B=${ENDERECO:-https://rf-sistemas.github.io/solutions-estudio}; E=0
  while read -r soma arq; do n=$(curl -fsS "$B/$arq" | sha256sum | cut -d' ' -f1) || n=ausente; if [ "$n" = "$soma" ]; then echo "✔ $arq"; else echo "✖ $arq"; E=1; fi; done < "$S"; exit $E
fi
git -C "$R" fetch -q origin main; C=$(git -C "$R" rev-parse HEAD); M=$(git -C "$R" rev-parse origin/main); W=$(mktemp -d)/copia
git -C "$R" worktree add -q --detach "$W" "$M"; trap 'git -C "$R" worktree remove --force "$W"' EXIT; cd "$W"
g() { git -c user.name=ensaio -c user.email=ensaio@solutions.local "$@"; }
g merge -q --no-ff -m ensaio "$C"; echo "✔ junta ao main ${M:0:8} sem conflito"
[ -z "$(git diff --name-status "$M" HEAD | grep -v '^A')" ] && echo "✔ só acrescenta arquivos: $(git diff --name-only "$M" HEAD | wc -l); nenhum existente muda"
sha256sum -c --quiet "$S" && echo "✔ arquivos da tela iguais ao pacote"
grep -q '<body data-ligado="0">' assinatura-delegacao/central.html && echo "✔ tela desligada"
! git grep -lE "assinatura-delegacao/|janelas-delegadas-d4/" "$M" -- '*.html' '*.mjs' '*.js' | grep -q . && echo "✔ nenhuma página do main aponta para ela"
node --test --no-warnings --test-name-pattern='^AD-T10' testes/assinatura-delegacao/tela.test.mjs > /dev/null && echo "✔ aberta no navegador: não lê, não envia e não carrega a passkey"
g revert -m 1 --no-edit HEAD > /dev/null; git diff --quiet "$M" HEAD && echo "✔ volta: idêntico ao main de antes"
