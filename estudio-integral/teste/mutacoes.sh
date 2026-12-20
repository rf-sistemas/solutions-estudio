#!/usr/bin/env bash
# Mutações do núcleo: desliga uma regra por vez numa cópia e exige que algum teste falhe ("pega").
# Uso: bash estudio-integral/teste/mutacoes.sh   (Node 20+, sem dependências)
set -uo pipefail
AQUI="$(cd "$(dirname "$0")/.." && pwd)"
TMP="$(mktemp -d)"; trap 'rm -rf "$TMP"' EXIT
pega=0; total=0
mut() { # id | descrição | texto original | texto mutado
  total=$((total+1))
  rm -rf "$TMP/x"; mkdir -p "$TMP/x"; cp -r "$AQUI/prototipo" "$AQUI/teste" "$TMP/x/"
  python3 -I - "$TMP/x/prototipo/fluxo-core.js" "$3" "$4" <<'PY' || { echo "ERRO $1: trecho não encontrado"; exit 2; }
import sys
p, a, b = sys.argv[1:4]; s = open(p).read()
assert a in s, a
open(p, "w").write(s.replace(a, b, 1))
PY
  if node --test "$TMP/x/teste/fluxo.test.cjs" >/dev/null 2>&1; then echo "ESCAPOU $1 — $2"; else echo "PEGA    $1 — $2"; pega=$((pega+1)); fi
}
mut M01 "emitir ordem sem passkey"            'if (assinatura !== "passkey-ok") throw new Recusa(403, "ordem exige' 'if (false) throw new Recusa(403, "ordem exige'
mut M02 "qualquer papel emite ordem"          'emitir_ordem:     ["dono"],' 'emitir_ordem:     ["dono", "coordenacao"],'
mut M03 "aprovar sem parecer do mesmo commit" 'if (!par || par.resultado !== "aprovado" || par.commit !== ult?.commit) faltas' 'if (!par) faltas'
mut M04 "aprovar sem teste humano"            'if (!tes || !tes.passou || tes.commit !== ult?.commit) faltas' 'if (false) faltas'
mut M05 "publicação liberada"                 'throw new Recusa(423, "publicação bloqueada' 'return true; throw new Recusa(423, "publicação bloqueada'
mut M06 "sem isolamento por projeto"          'if (!pp) { registrar(u, "recusa"' 'if (false) { registrar(u, "recusa"'
mut M07 "pedido_id repetido cria outra"       'if (ja) { // idempotência' 'if (false) { // idempotência'
mut M08 "fila sem exclusão mútua"             'if (fila.some((oid) => ordem(oid).estado === "em_execucao")) return null;' ''
mut M09 "teto do projeto ignorado"            'if (gasto + acionamentos > pj.teto_acionamentos)' 'if (false)'
mut M10 "parecer de qualquer ator"            'if (por !== "desenvolvedor-3") throw' 'if (false) throw'
mut M11 "entrega sem testes aceita"           'if (!testes || !(testes.total >= 1)) throw' 'if (false) throw'
mut M12 "sem limite de 10 conectados"         'Object.keys(s.sessoes).length >= MAX_USUARIOS_ATIVOS' 'false'
mut M13 "recusa sem registro"                 'registrar(u, "recusa", { projeto: p, acao, motivo: "sem acesso ao projeto" }); ' ''
mut M14 "cadeia sem conferir o hash"          'if (ev.anterior !== ant || ev.hash !== h) return' 'if (false) return'
mut M15 "agente sem escopo no projeto"        'if (!ag.projetos.includes(t.projeto)) throw' 'if (false) throw'
mut M16 "leitura pode conversar"              'conversar:        ["dono", "coordenacao", "desenvolvimento", "teste"],' 'conversar:        ["dono", "coordenacao", "desenvolvimento", "teste", "leitura"],'
echo "${pega}/${total} mutações pegas"
[ "$pega" -eq "$total" ]
