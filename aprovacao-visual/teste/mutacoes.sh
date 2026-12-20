#!/usr/bin/env bash
# Mutações do núcleo: desliga uma regra por vez numa cópia e exige que algum teste falhe ("pega").
# Uso: bash aprovacao-visual/teste/mutacoes.sh   (Node 20+ e python3, sem dependências)
set -uo pipefail
AQUI="$(cd "$(dirname "$0")/.." && pwd)"
TMP="$(mktemp -d)"; trap 'rm -rf "$TMP"' EXIT
pega=0; total=0
ARQ="prototipo/aprovacao-core.js"; TESTE="aprovacao.test.cjs"
mut() { # id | descrição | texto original | texto mutado
  total=$((total+1))
  rm -rf "$TMP/x"; mkdir -p "$TMP/x"; cp -r "$AQUI/prototipo" "$AQUI/teste" "$AQUI/integracao" "$TMP/x/"
  python3 -I - "$TMP/x/$ARQ" "$3" "$4" <<'PY' || { echo "ERRO $1: trecho não encontrado"; exit 2; }
import sys
p, a, b = sys.argv[1:4]; s = open(p).read()
assert a in s, a
open(p, "w").write(s.replace(a, b, 1))
PY
  if (cd "$AQUI" && node --test "$TMP/x/teste/$TESTE") >/dev/null 2>&1; then echo "ESCAPOU $1 — $2"; else echo "PEGA    $1 — $2"; pega=$((pega+1)); fi
}
mut M01 "publicação liberada"                  'function publicar() { throw new Recusa(423,' 'function publicar() { return true; throw new Recusa(423,'
mut M02 "aprovação autoriza publicação"        'por: u, em: agora(), publicacao_autorizada: false };' 'por: u, em: agora(), publicacao_autorizada: true };'
mut M03 "desenvolvedor decide"                 'decidir:       ["revisor"],' 'decidir:       ["revisor", "desenvolvedor"],'
mut M04 "leitura marca"                        'marcar:        ["revisor", "desenvolvedor"],' 'marcar:        ["revisor", "desenvolvedor", "leitura"],'
mut M05 "ajuste sem motivo aceito"             'if (decisao !== "aprovar" && !motivo) throw' 'if (false) throw'
mut M06 "decide duas vezes"                    'if (s.estado !== "em_revisao") throw new Recusa(409' 'if (false) throw new Recusa(409'
mut M07 "versão não congelada"                 'const v = congelar({ id: novoId("V")' 'const v = ({ id: novoId("V")'
mut M08 "importa sem hash"                     'if (!hash) throw new Recusa(400, "versão sem hash' 'if (false) throw new Recusa(400, "versão sem hash'
mut M09 "refazer não zera após marcar"         'pilha(vid).desfazer.push(cmd); pilha(vid).refazer = [];
      registrar(u, "marcou"' 'pilha(vid).desfazer.push(cmd);
      registrar(u, "marcou"'
mut M10 "cadeia sem conferir hash"             'if (ev.anterior !== ant || ev.hash !== h) return' 'if (false) return'
mut M11 "reabrir aceita cadeia quebrada"       'if (!c.ok) throw new Recusa(422' 'if (false) throw new Recusa(422'
mut M12 "recusa sem registro"                  'if (!papel) { registrar(u, "recusa", { acao, motivo: "não participa desta revisão" }); ' 'if (!papel) { '
mut M13 "espessura sem limite"                 'f.espessura < ESPESSURA_MIN || f.espessura > ESPESSURA_MAX' 'f.espessura < 0'
mut M14 "voltar versão apaga a mais nova"      'const de = s.proposta; s.proposta = s.propostas[i - 1];' 'const de = s.proposta; s.propostas.pop(); s.proposta = s.propostas[i - 1];'
mut M15 "borracha ignora a borda do retângulo" 'return L.some(([a, b, d, e]) => distSeg(x, y, a, b, d, e) <= tol);' 'return false;'
mut M16 "pacote embute imagens sempre"         'function pacoteIntegracao({ comImagens = false } = {})' 'function pacoteIntegracao({ comImagens = true } = {})'
mut M17 "envio sem hash do original"           'hash_original: versao(vid).hash,' 'hash_original: null,'
mut M18 "nova proposta não reabre revisão"     'if (s.estado !== "em_revisao") s.estado = "em_revisao"; }' '}'
mut M19 "mensagem vazia aceita"                'if (!t && !a && !e) throw new Recusa(400, "mensagem vazia' 'if (false) throw new Recusa(400, "mensagem vazia'
mut M20 "áudio sem hash aceito"                'if (!audio.hash) throw new Recusa(400, "áudio sem hash");' ''
mut M21 "decisão sem marcações da tela atual"  'marcacoes_atual: s.atual ? marcas(s.atual).map((f) => f.id) : [],' 'marcacoes_atual: [],'
# adaptador D6 → D8 (testes com o núcleo real do D8)
ARQ="integracao/adaptador-d8.js"; TESTE="integracao.test.cjs"
mut M22 "adaptador permite aprovar no D8"      'const ACOES_PERMITIDAS = ["pedirCorrecao", "registrarTeste"];' 'const ACOES_PERMITIDAS = ["pedirCorrecao", "registrarTeste", "aprovar", "publicar"];'
mut M23 "adaptador executa desligado"          'if (!ligado) return { executado: false, plano };' ''
mut M24 "aprovação visual vira aprovar no D8"  'intencao = { acao: "registrarTeste", args: [usuario, trabalho, { commit,' 'intencao = { acao: "aprovar", args: [usuario, trabalho, { commit, assinatura: "passkey-ok",'
mut M25 "integra pacote com registro quebrado" 'if (!pacote.cadeia || !pacote.cadeia.ok) throw' 'if (false) throw'
echo "${pega}/${total} mutações pegas"
[ "$pega" -eq "$total" ]
