#!/usr/bin/env bash
# Mutações da versão integrada: quebra uma garantia por vez numa cópia e exige que algum teste de integrado.test.cjs falhe.
# Uso: bash estudio-integrado/teste/mutacoes.sh   (Node 20+, sem dependências)
set -uo pipefail
RAIZ="$(cd "$(dirname "$0")/../.." && pwd)"
TMP="$(mktemp -d)"; trap 'rm -rf "$TMP"' EXIT
pega=0; total=0
mut() { # id | descrição | arquivo (relativo à raiz) | original | mutado
  if [ -n "${SO:-}" ] && [ "$SO" != "$1" ]; then return; fi   # SO=N09 roda só uma
  total=$((total+1))
  rm -rf "$TMP/x"; mkdir -p "$TMP/x/estudio-integral"; cp -r "$RAIZ/estudio-integrado" "$TMP/x/"; cp -r "$RAIZ/estudio-integral/prototipo" "$TMP/x/estudio-integral/"
  python3 -I - "$TMP/x/$3" "$4" "$5" <<'PY' || { echo "ERRO $1: trecho não encontrado"; exit 2; }
import sys
p, a, b = sys.argv[1:4]; s = open(p).read()
assert a in s, a
open(p, "w").write(s.replace(a, b, 1))
PY
  # trava (laço sem fim) também conta como pega: a suíte não passa dentro de 120 s
  if timeout 120 node --test "$TMP/x/estudio-integrado/teste/integrado.test.cjs" >/dev/null 2>&1; then echo "ESCAPOU $1 — $2"; else echo "PEGA    $1 — $2"; pega=$((pega+1)); fi
}
C=estudio-integrado/cliente-estudio.js; S=estudio-integrado/servidor-simulado.js; N=estudio-integral/prototipo/fluxo-core.js; X=estudio-integrado/encaixe-d6.js
mut N01 "fila não grava antes de enviar"          $C 'porJ(k(u, "saida"), [...fila(u), item]);' 'setTimeout(() => porJ(k(u, "saida"), [...fila(u), item]), 0);'
mut N02 "fila envia mesmo sem internet"            $C 'if (!online()) return { parado: "sem_rede"' 'if (false) return { parado: "sem_rede"'
mut N03 "fila limpa antes da resposta"             $C 'try { r = await servidor.aplicar(u, item.chave, item.acao, item.args); }' 'porJ(k(u, "saida"), fila(u).slice(1)); try { r = await servidor.aplicar(u, item.chave, item.acao, item.args); }'
mut N04 "recarga gera chave nova"                  $C 'const item = l[0];' 'const item = { ...l[0], chave: chaveNova() };'
mut N05 "servidor esquece chaves processadas"      $N 'const ja = s.processadas[chave];' 'const ja = null;'
mut N06 "chave aceita por outra pessoa"            $N 'if (ja.u !== u || ja.acao !== acao)' 'if (false)'
mut N07 "401 consome a chave"                      $N 'if (e.codigo === 401) throw e;' ''
mut N08 "visão mostra projetos alheios"            $S 'const conversas = s.conversas.filter((c) => c.usuario === u && ids.has(c.projeto));' 'const conversas = s.conversas;'
mut N09 "servidor sem exclusão mútua (sem trava)"  $S 'return travar(async () => {' 'return (async (f) => f())(async () => {'
mut N10 "D6 'aprovar' vira aprovação"              $X 'return { acao: "registrarTeste", args: { id, commit' 'return { acao: "aprovar", args: { id, commit'
mut N11 "D6 aceita publicação autorizada"          $X 'if (!plano || plano.publicacao_autorizada !== false)' 'if (!plano)'
mut N12 "anexo sem SHA-256 aceito"                 $N '/^[0-9a-f]{64}$/' '/./'
mut N13 "protocolo sem a sigla do projeto"         $N '${(projeto(p).codigo || p).toUpperCase()}-' '${p}-'
mut N14 "limite de sessões volta a 10"             $N 'MAX_USUARIOS_ATIVOS = 11' 'MAX_USUARIOS_ATIVOS = 10'
echo "$pega/$total mutações pegas"
[ "$pega" = "$total" ]
