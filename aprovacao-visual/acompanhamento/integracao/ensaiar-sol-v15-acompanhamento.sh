#!/usr/bin/env bash
# Ensaio da integração do "Acompanhamento D1–D8" (D6) na SOL v15 ou v16, num main de laboratório (git worktree descartável).
# Uso (na raiz do repositório, no ramo do D6):  bash aprovacao-visual/acompanhamento/integracao/ensaiar-sol-v15-acompanhamento.sh [BASE]
#   SOL=v16 (ou ensaiar-sol-v16-acompanhamento.sh) usa sol-v16-acompanhamento.patch e, por padrão, BASE = origin/main (v16, b56fc83).
#   BASE padrão na v15: bcf76d9 (o main da v15). Nada é enviado, nada é gravado fora da pasta temporária; o worktree é removido no fim.
set -uo pipefail
RAIZ=$(git rev-parse --show-toplevel); cd "$RAIZ"
SOL=${SOL:-v15}; case "$SOL" in v15) PADRAO=bcf76d9 ;; v16) PADRAO=origin/main ;; *) echo "SOL=$SOL desconhecida"; exit 2 ;; esac   # 21/12: a v16 (com a A-1 do D7, 91f208c) já é o main b56fc83
BASE=${1:-$PADRAO}; ESTE=$(git rev-parse HEAD)
PASTA=aprovacao-visual/acompanhamento; PATCH=$PASTA/integracao/sol-$SOL-acompanhamento.patch; PROP=$PASTA/integracao/proposta-d7-gestao-largura.patch
LAB=$(mktemp -d /tmp/lab-acomp.XXXXXX); OKS=0; FALHAS=0
ok() { echo "OK   $*"; OKS=$((OKS+1)); }
nok() { echo "FALHA $*"; FALHAS=$((FALHAS+1)); }
limpar() { git worktree remove --force "$LAB" >/dev/null 2>&1; rm -rf "$LAB" "$LAB.c"; }
trap limpar EXIT

echo "== SOL $SOL · base $(git rev-parse --short "$BASE") · entrega $(git rev-parse --short "$ESTE")"
git worktree add --detach "$LAB" "$BASE" >/dev/null 2>&1 || { echo "não consegui criar o worktree de $BASE"; exit 2; }

# 1. a entrega só acrescenta a pasta do D6
FORA=$(git diff --name-only "$(git merge-base "$BASE" "$ESTE")" "$ESTE" | grep -v "^$PASTA/" || true)
[ -z "$FORA" ] && ok "entrega só acrescenta $PASTA/ (nenhum arquivo do D7 ou de outro desenvolvedor)" || nok "arquivos fora da pasta: $FORA"
git archive "$ESTE" "$PASTA" | tar -x -C "$LAB"

# 2. patch de 1 linha no index.html
if git -C "$LAB" apply --check "$RAIZ/$PATCH" 2>/dev/null; then git -C "$LAB" apply "$RAIZ/$PATCH"; ok "sol-$SOL-acompanhamento.patch aplica no $BASE"; else nok "patch não aplica no $BASE"; fi
N=$(git -C "$LAB" diff --numstat -- index.html | awk '{print "+"$1"/-"$2}'); [ "$N" = "+1/-0" ] && ok "index.html: $N (só a linha da ponte)" || nok "index.html mudou $N"
grep -c "acompanhamento-no-estudio.js" "$LAB/index.html" | grep -qx 1 && ok "a linha aparece uma vez" || nok "linha ausente ou repetida"

# 3. convivência com as candidatas do D6 ainda não integradas (etapa 8 ca89a85 e ressalvas b0a0cf8), se o ramo existir aqui
convive() {   # $1 = ref, $2 = caminho do patch dentro dele
  git rev-parse -q --verify "$1" >/dev/null || { echo "--   $1 não está neste clone (pulado)"; return; }
  rm -rf "$LAB.c"; git worktree add --detach "$LAB.c" "$BASE" >/dev/null 2>&1
  git show "$1:$2" > "$LAB.c.p" 2>/dev/null && git -C "$LAB.c" apply --check "$LAB.c.p" 2>/dev/null && git -C "$LAB.c" apply "$LAB.c.p" 2>/dev/null \
    && { git -C "$LAB.c" apply --check "$RAIZ/$PATCH" 2>/dev/null && ok "aplica também depois de $(basename "$2")" || nok "conflito com $(basename "$2")"; } \
    || echo "--   $(basename "$2") não aplica sozinho em $BASE (fora deste ensaio)"
  git worktree remove --force "$LAB.c" >/dev/null 2>&1; rm -f "$LAB.c.p"
}
if [ "$SOL" = v15 ]; then
  convive origin/claude/d6-etapa8-v15 aprovacao-visual/integracao/sol-v15-demandas.patch
  convive origin/claude/d6-ressalvas-e7 aprovacao-visual/ressalvas-e7/sol-v15-ressalvas-e7.patch
else   # a v16 já traz a etapa 8 e as ressalvas: as duas pontes precisam continuar lá, uma vez cada
  for L in demandas-no-estudio.js comparacao-no-estudio.js; do grep -c "$L" "$LAB/index.html" | grep -qx 1 && ok "v16: $L continua uma vez" || nok "v16: $L"; done
fi

# 4. testes do acompanhamento no laboratório (núcleo + navegador; o e2e usa o index.html já com o patch)
( cd "$LAB" && node --test $PASTA/teste/acompanhamento.test.cjs ) > "$LAB/u.txt" 2>&1; grep -E "^# (pass|fail)" "$LAB/u.txt" | tr '\n' ' ' | grep -q "fail 0" && ok "núcleo: $(grep '^# pass' "$LAB/u.txt")" || { nok "núcleo"; tail -30 "$LAB/u.txt"; }
( cd "$LAB" && ACOMP_PATCH=sol-$SOL node --test $PASTA/teste/acompanhamento-e2e.mjs ) > "$LAB/e.txt" 2>&1; grep -q "^# fail 0" "$LAB/e.txt" && ok "navegador (Galaxy Tab, Dell, SOL $SOL): $(grep '^# pass' "$LAB/e.txt")" || { nok "navegador"; grep -E "^not ok|error" "$LAB/e.txt" | head; }

# 5. suítes do D7 com o patch (não podem mudar) e com a correção proposta ao D7
for S in testes/paineis/paineis.test.mjs testes/modos/modos.test.mjs; do
  [ -f "$LAB/$S" ] || continue
  ( cd "$LAB" && node --test "$S" ) > "$LAB/s.txt" 2>&1; grep -q "^# fail 0" "$LAB/s.txt" && ok "D7 $S com o patch: $(grep '^# pass' "$LAB/s.txt")" || { nok "D7 $S"; grep "^not ok" "$LAB/s.txt" | head; }
done
if git -C "$LAB" apply --check "$RAIZ/$PROP" 2>/dev/null; then
  git -C "$LAB" apply "$RAIZ/$PROP"
  ( cd "$LAB" && node --test testes/paineis/paineis.test.mjs ) > "$LAB/s.txt" 2>&1; grep -q "^# fail 0" "$LAB/s.txt" && ok "D7 paineis com a correção proposta: $(grep '^# pass' "$LAB/s.txt")" || { nok "correção proposta quebra paineis"; grep "^not ok" "$LAB/s.txt" | head; }
  ( cd "$LAB" && node --test testes/modos/modos.test.mjs ) > "$LAB/s.txt" 2>&1; grep -q "^# fail 0" "$LAB/s.txt" && ok "D7 modos com a correção proposta: $(grep '^# pass' "$LAB/s.txt")" || { nok "correção proposta quebra modos"; grep "^not ok" "$LAB/s.txt" | head; }
elif git -C "$LAB" apply -R --check "$RAIZ/$PROP" 2>/dev/null; then ok "correção A-1 já está na base (integrada pelo D7): nada a aplicar"
else nok "proposta-d7-gestao-largura.patch não aplica"; fi

# 6. reversão: tirar a linha devolve o index.html do main byte a byte
git -C "$LAB" checkout -- paineis/estudio-paineis.js 2>/dev/null; git -C "$LAB" apply -R "$RAIZ/$PATCH" && git -C "$LAB" diff --quiet -- index.html && ok "reversão (git apply -R) devolve o index.html do $BASE" || nok "reversão"

echo "== $OKS OK, $FALHAS falha(s)"; [ "$FALHAS" = 0 ] && echo "ENSAIO OK" || { echo "ENSAIO FALHOU"; exit 1; }
