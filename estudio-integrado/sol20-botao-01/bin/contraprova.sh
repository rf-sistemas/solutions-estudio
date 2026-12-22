#!/bin/bash
# D8 · SOL20-BOTAO-01 · CONTRAPROVA: desliga uma regra por vez (numa cópia temporária) e confere que o teste dela FALHA.
set -uo pipefail
A=$(cd "$(dirname "$0")/.." && pwd); ok=0; total=0
mutar() {   # nome, arquivo, sed, padrão de teste [, arquivo de teste]
  local T; T=$(mktemp -d); mkdir -p "$T/estudio-integrado/canal-d4"; cp -r "$A" "$T/estudio-integrado/sol20-botao-01"
  rm -rf "$T/estudio-integrado/sol20-botao-01/.alheios-d7"; ln -s "$A/.alheios-d7" "$T/estudio-integrado/sol20-botao-01/.alheios-d7"
  ln -s "$(cd "$A/../canal-d4" && pwd)/integracao-maestro" "$T/estudio-integrado/canal-d4/integracao-maestro"; ln -s "$(cd "$A/../canal-d4" && pwd)/.alheios-maestro" "$T/estudio-integrado/canal-d4/.alheios-maestro"
  sed -i "$3" "$T/estudio-integrado/sol20-botao-01/$2"
  if cmp -s "$A/$2" "$T/estudio-integrado/sol20-botao-01/$2"; then echo "ERRO  $1: a mutação não mudou nada"; return; fi
  total=$((total+1))
  if node --test --test-concurrency=1 --test-name-pattern="$4" "$T/estudio-integrado/sol20-botao-01/teste/${5:-sol20.test.mjs}" >/dev/null 2>&1; then echo "FALHOU $1: o teste $4 passou com a regra desligada"; else echo "PEGOU  $1 ($4)"; ok=$((ok+1)); fi
  rm -rf "$T"
}
mutar "pedido repetido vira pedido novo" fluxo.mjs 's/const ja = mesmaChave ||/const ja = false \&\&/' "F-02"
mutar "decisão sem conferir a prévia apresentada" fluxo.mjs 's/if (!D4 \&\& id !== pv.manifesto_sha256) return recusa/if (false) return recusa/' "F-12"
mutar "decisão sem conferir quem decide" fluxo.mjs 's/if (por !== RENATO) return recusa/if (false) return recusa/' "F-12"
mutar "auditor sem comparar os outros elementos (A-4)" portas/auditor-simulado.mjs 's/ok("A-4", iguais,/ok("A-4", true,/' "F-08"
mutar "auditor sem conferir a cor computada (A-3)" portas/auditor-simulado.mjs 's/ok("A-3", mD.estilos\[bt\]\[m.propriedade\] === m.esperado_computado,/ok("A-3", true,/' "F-07"
mutar "APROVO escrito sem a explicação de onde decidir" fluxo.mjs 's/if (\/\^\\s\*aprov\[oa\]\\b\/i.test(texto)) {/if (\/\^\\s*aprov[oa]\\b\/i.test(texto) \&\& false) {/' "F-12"
mutar "falha transitória do dev sem limite de tentativas" fluxo.mjs 's/if (!e.transitoria || n >= maxTentativas) {   \/\/ falha definitiva/if (!e.transitoria) {   \/\/ falha definitiva/' "F-06"
# adaptador da prévia do Maestro (ALTERACAO-MAESTRO/1 + vínculo D8) e o pedido "de #X para #Y"
mutar "Joana lê a cor ANTIGA do pedido de/para" portas/joana-simulada.mjs 's/dp ? \[null, dp\[2\]\]/dp ? [null, dp[1]]/' "F-20"
mutar "adaptador sem comparar a tela guardada com o commit" adaptador-previa/adaptador-maestro.mjs 's/if (guardado !== html) throw/if (false) throw/' "P-03" adaptador-previa.test.mjs
mutar "vínculo sem conferir o conteúdo das telas" adaptador-previa/vinculo-previa.js 's/if (await sha256(x.html) !== x.sha256) falha/if (false) falha/' "P-04" adaptador-previa.test.mjs
mutar "vínculo sem conferir o selo" adaptador-previa/vinculo-previa.js 's/if (await selar(l) !== i.selo) falha/if (false) falha/' "P-04" adaptador-previa.test.mjs
mutar "servidor sem reler pelo código (CA-4)" adaptador-previa/adaptador-maestro.mjs 's/if (a !== b) { const campo/if (false) { const campo/' "P-04" adaptador-previa.test.mjs
mutar "navegador sem conferir a demanda da prévia" adaptador-previa/vinculo-previa.js 's/if (demanda \&\& l.demanda?.codigo !== demanda)/if (false)/' "P-05" adaptador-previa.test.mjs
mutar "adaptador aceita entrega de ordem de outra demanda" adaptador-previa/adaptador-maestro.mjs 's/if (!o || e.ramo !== "entrega\/" + o.codigo.toLowerCase()) throw/if (false) throw/' "P-05" adaptador-previa.test.mjs
# decisão segura (DECISAO-MAESTRO/1 do D4 @825bd24): só com a Central do D4 no ar (bin/central-d4.sh define D4_RAIZ)
if [ -n "${D4_RAIZ:-}" ]; then
  D=decisao-d4.test.mjs
  mutar "CA-10 aprovar e rejeitar a mesma versão" fluxo.mjs 's/if (ja \&\& ja.tipo !== t) return recusa/if (false) return recusa/' "D-01" $D
  mutar "item 6 autorização tratada como publicada" fluxo.mjs 's/res === "publicada" ? "autorizada" : res/res/' "D-02" $D
  mutar "item 4 sem conferir a aprovação vigente a cada passo" fluxo.mjs 's/if (c.st === 200 \&\& c.vigente === false) {/if (false) {/' "D-03" $D
  mutar "item 5 sem recuperar decisão gravada na Central" fluxo.mjs 's/if (!d) {   \/\/ gravada na Central/if (false) {   \/\/ gravada na Central/' "D-04" $D
  mutar "CA-9 mesma identificação com outro texto descartada" fluxo.mjs 's/if (mesmaChave \&\& normal(mesmaChave.texto) !== normal(texto)) {/if (false) {/' "D-05" $D
  mutar "CA-6 trava tomada de processo vivo" fluxo.mjs 's/return d.host === hostname() ? !vivo(d.pid) : idade > 120e3;/return idade > 120e3;/' "D-06" $D
  mutar "CA-4 servidor confia na leitura recebida" adaptador-previa/adaptador-maestro.mjs 's/if (a !== b) { const campo/if (false) { const campo/' "D-07" $D
  # assinatura do Maestro (D7 @f1644d3 + D4 @f977c0e, ordem 22/12 15:03Z)
  A7=assinatura-d7.test.mjs
  mutar "item 3 o D8 declara o main sem a comprovação da Central" fluxo.mjs 's/if ((c.st === 201 || c.st === 200) \&\& c.publicacao?.estado === "publicada") {/if (true) {/' "S-03" $A7
  mutar "item 4 início da publicação tratado como main" fluxo.mjs 's/passos.inicio ? "publicacao_iniciada"/passos.inicio ? "incorporada_ao_main"/' "S-02" $A7
  mutar "item 6 junção sem conferir se já está no main" portas/publicacao-lab.mjs 's/if (noMain(lab, repo, commit)) return/if (false) return/' "S-05b" $A7
  mutar "cenário da prévia do D7 pelo endereço" assinatura-d7/ligacao-d4.mjs 's/if (location.hash) history.replaceState/if (false) history.replaceState/' "S-08" $A7
fi
echo "contraprova: $ok de $total regras pegas"
