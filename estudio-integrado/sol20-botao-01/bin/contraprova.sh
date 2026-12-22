#!/bin/bash
# D8 · SOL20-BOTAO-01 · CONTRAPROVA: desliga uma regra por vez (numa cópia temporária) e confere que o teste dela FALHA.
set -uo pipefail
A=$(cd "$(dirname "$0")/.." && pwd); ok=0; total=0
mutar() {   # nome, arquivo, sed, padrão de teste
  local T; T=$(mktemp -d); mkdir -p "$T/estudio-integrado/canal-d4"; cp -r "$A" "$T/estudio-integrado/sol20-botao-01"
  ln -s "$(cd "$A/../canal-d4" && pwd)/integracao-maestro" "$T/estudio-integrado/canal-d4/integracao-maestro"; ln -s "$(cd "$A/../canal-d4" && pwd)/.alheios-maestro" "$T/estudio-integrado/canal-d4/.alheios-maestro"
  sed -i "$3" "$T/estudio-integrado/sol20-botao-01/$2"
  if cmp -s "$A/$2" "$T/estudio-integrado/sol20-botao-01/$2"; then echo "ERRO  $1: a mutação não mudou nada"; return; fi
  total=$((total+1))
  if node --test --test-concurrency=1 --test-name-pattern="$4" "$T/estudio-integrado/sol20-botao-01/teste/sol20.test.mjs" >/dev/null 2>&1; then echo "FALHOU $1: o teste $4 passou com a regra desligada"; else echo "PEGOU  $1 ($4)"; ok=$((ok+1)); fi
  rm -rf "$T"
}
mutar "pedido repetido vira pedido novo" fluxo.mjs 's/(chave \&\& p.chave === chave) ||/false \&\&/' "F-02"
mutar "decisão sem conferir a prévia apresentada" fluxo.mjs 's/if (previa_sha256 !== pv.manifesto_sha256) return recusa/if (false) return recusa/' "F-12"
mutar "decisão sem conferir quem decide" fluxo.mjs 's/if (por !== RENATO) return recusa/if (false) return recusa/' "F-12"
mutar "auditor sem comparar os outros elementos (A-4)" portas/auditor-simulado.mjs 's/ok("A-4", iguais,/ok("A-4", true,/' "F-08"
mutar "auditor sem conferir a cor computada (A-3)" portas/auditor-simulado.mjs 's/ok("A-3", mD.estilos\[bt\]\[m.propriedade\] === m.esperado_computado,/ok("A-3", true,/' "F-07"
mutar "APROVO escrito sem a explicação de onde decidir" fluxo.mjs 's/if (\/\^\\s\*aprov\[oa\]\\b\/i.test(texto)) {/if (\/\^\\s*aprov[oa]\\b\/i.test(texto) \&\& false) {/' "F-12"
mutar "falha transitória do dev sem limite de tentativas" fluxo.mjs 's/if (!e.transitoria || n >= maxTentativas) {   \/\/ falha definitiva/if (!e.transitoria) {   \/\/ falha definitiva/' "F-06"
echo "contraprova: $ok de $total regras pegas"
