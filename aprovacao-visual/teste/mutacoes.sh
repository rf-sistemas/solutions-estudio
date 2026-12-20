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
  rm -rf "$TMP/x"; mkdir -p "$TMP/x"; cp -r "$AQUI/prototipo" "$AQUI/teste" "$AQUI/integracao" "$AQUI/captura" "$AQUI/ditado" "$AQUI/comparacao" "$AQUI/anexos" "$AQUI/produtividade" "$AQUI/demandas" "$TMP/x/"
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
# captura e manipulação de telas (etapa 4)
ARQ="captura/captura-core.js"; TESTE="captura.test.cjs"
mut M26 "outro sistema recebe a origem do Estúdio" 'const doEstudio = mesmaOrigem && confiaveis.some' 'const doEstudio = mesmaOrigem || confiaveis.some'
mut M27 "javascript: abre no Estúdio"           'if (!["https:", "http:", "file:"].includes(u.protocolo))' 'if (false)'
mut M28 "print deixa de ser reserva"            'm.push({ id: "print", rotulo: "Importar print", pergunta: false });' ''
mut M29 "versões divergentes viram confiáveis"  'confiavel: vers.size <= 1, divergente: vers.size > 1' 'confiavel: true, divergente: false'
mut M30 "pedido autoriza publicação"            '      publicacao_autorizada: false };' '      publicacao_autorizada: true };'
mut M31 "pedido sem SHA-256 aceito"             'if (!/^sha256:[0-9a-f]{64}$/.test(a.hash || "")) throw' 'if (false) throw'
mut M32 "recorte sem ligação com a original"    'if (a.tipo === "regiao" && !(a.origem' 'if (false && !(a.origem'
mut M33 "voltar a navegar descarta traços sem perguntar" 'if (s.tracos && !opcao) {' 'if (false) {'
mut M34 "barra sai da área"                     'return { x: Math.round(Math.min(maxX, Math.max(margem, pos.x)))' 'return { x: Math.round(pos.x)'
mut M35 "projeto não confiável enviado sem confirmar" ': deteccao.confiavel ? { projeto: deteccao.projeto' ': true ? { projeto: deteccao.projeto'
mut M36 "palma risca logo depois da caneta"    'return !(ultimaCaneta && agora - ultimaCaneta < PALMA_MS);' 'return true;'
mut M37 "Android promete captura direta"        'const capturaDireta = temCapturaTela && !movel;' 'const capturaDireta = temCapturaTela;'
mut M38 "desfazer não conta no navegar"         'desfez(n = 1) { s.tracos = Math.max(0, s.tracos - n); return s.tracos; },' 'desfez() { return s.tracos; },'
ARQ="ditado/ditado-privado.js"; TESTE="ditado.test.cjs"
mut M39 "ditado ligado por padrão"              'function decidir({ ligado = false,' 'function decidir({ ligado = true,'
mut M40 "ditado sem pedir para ligar"           'if (!ligado) return { acao: "perguntar_ligar" };' ''
mut M41 "externo sem consentimento"             'if (consentimentoValido(consentimento)) return { acao: "ditar", local: false };' 'return { acao: "ditar", local: false };'
mut M42 "local não tem prioridade"              'if (local === "available") return { acao: "ditar", local: true };' ''
mut M43 "baixar pacote vira externo"            'if (local === "downloadable") return { acao: "perguntar_baixar" };' ''
mut M44 "\"só desta vez\" gravado no aparelho"  'const c = p.consentimento && p.consentimento.modo === "sempre" ? p.consentimento : null;' 'const c = p.consentimento || null;'
mut M45 "aviso novo não pede de novo"           'c.versao_aviso === VERSAO_AVISO &&' 'true &&'
mut M46 "preferência ilegível liga o ditado"    'return { ligado: false, consentimento: null };
  }' 'return { ligado: true, consentimento: null };
  }'
ARQ="comparacao/comparacao-core.js"; TESTE="comparacao.test.cjs"
mut M47 "adicionado vira alterado"              'if (!temA && temB) item = { tipo: "adicionado"' 'if (false) item = { tipo: "adicionado"'
mut M48 "deslocamento longe não é pareado"      'if (par) { par.usado = true; rem.tipo = "deslocado";' 'if (false) { par.usado = true; rem.tipo = "deslocado";'
mut M49 "pareia conteúdo diferente"              '.filter((x) => x.tipo === "adicionado" && !x.usado && parecido(a, rem.antes, b, x.depois, o.parecidoMax))' '.filter((x) => x.tipo === "adicionado" && !x.usado)'
mut M50 "ruído vira alteração"                  'if (cont < minimoPixels) continue;' ''
mut M51 "qualquer um decide"                    'decidir: ["revisor"], comentar:' 'decidir: ["revisor", "desenvolvedor", "leitura"], comentar:'
mut M52 "ajuste sem dizer o quê"                'if (decisao === "ajustar" && !nota) throw' 'if (false) throw'
mut M53 "decide em rodada substituída"          'if (nr && nr !== r.n) throw' 'if (false) throw'
mut M54 "aprovação herdada mesmo se mudou"      'if (velha.estado === "aprovada" && !mudouEntre(nova.caixa))' 'if (velha.estado === "aprovada")'
mut M55 "ajuste some do histórico"              'correcoes.push({ id_anterior: velha.id' 'void ({ id_anterior: velha.id'
mut M56 "comentário fora da tela aceito"        'if (c.x < 0 || c.y < 0 || c.x + c.w > W || c.y + c.h > H) throw' 'if (false) throw'
mut M57 "cadeia não conferida ao reabrir"       'if (!k.ok) throw new Recusa(422' 'if (false) throw new Recusa(422'
mut M58 "relatório autoriza publicação"         'ultimo_evento: s.registro.length ? s.registro[s.registro.length - 1].hash : null, publicacao_autorizada: false };' 'ultimo_evento: s.registro.length ? s.registro[s.registro.length - 1].hash : null, publicacao_autorizada: true };'
mut M59 "relatório sem escapar texto"           'const esc = (t) => String(t ?? "").replace(' 'const esc = (t) => String(t ?? ""); void String("").replace('
mut M60 "mesma proposta duas vezes"             'if (ant && ant.proposta.hash === proposta.hash) throw' 'if (false) throw'
mut M61 "aprova sem conferir a versão analisada"  'if (versao.atual !== s.atual.hash || versao.proposta !== r.proposta.hash) throw' 'if (false) throw'
mut M62 "aprova sem dizer a versão"             'if (!versao || !versao.atual || !versao.proposta) throw' 'if (!versao) versao = { atual: s.atual.hash, proposta: r.proposta.hash }; if (false) throw'
# etapa 6: integridade dos anexos (G-3/G-10). Os adaptadores do D4/D8 são lidos do git do repositório (D6_GIT).
export D6_GIT="$(cd "$AQUI/.." && pwd)"
ARQ="anexos/integridade-anexos.js"; TESTE="anexos.test.mjs"
mut M63 "SHA-256 sobre o texto do data URL"     'let b; try { b = lerDataUrl(conteudo).bytes; }' 'let b; try { b = utf8(conteudo); }'
mut M64 "registro anterior deixa de valer"      'if (h === (await sha256(utf8(conteudo)))) return { ok: true, metodo: "legado_texto" };' ''
mut M65 "anexo ruim some em silêncio"           'preservados.push({ papel: it.papel || null,' 'void ({ papel: it.papel || null,'
mut M66 "preservado sem aviso"                  'avisar("preservado", `' 'void ("preservado", `'
mut M67 "arquivo cortado passa"                 'if (cortado(real, b)) {' 'if (false) {'
mut M68 "duplicado vai duas vezes"              'if (dup) {' 'if (false) {'
mut M69 "acima de 25 MB passa"                  'if (b.length > LIMITES.arquivo) {' 'if (false) {'
mut M70 "texto longo cortado"                   'if (t.length > LIMITES.texto) {' 'if (false) {'
mut M71 "mais de 10 anexos numa mensagem"       'if (p.anexos.length > LIMITES.anexos) throw new Recusa(413' 'if (false) throw new Recusa(413'
mut M72 "recorte sem referência à original"     'if (ho) a.hash_original = ho;' ''
mut M73 "recebimento não conferido"             'return { ok: !faltando.length && !estranhos.length && recebidos.length === quero.length,' 'return { ok: true,'
mut M74 "tipo pelo rótulo, não pelo conteúdo"   'const declarado = tipoBase(lido.tipo), real = farejar(b);' 'const declarado = tipoBase(lido.tipo), real = tipoBase(lido.tipo);'
mut M75 "pacote adulterado passa"               'if (h !== a.sha256) falhas.push' 'if (false) falhas.push'
mut M76 "o que o D4 não leva some"              'const fora = p.anexos.filter((a) => a !== marc && a !== aud)' 'const fora = [].filter((a) => a !== marc && a !== aud)'
mut M77 "pacote autoriza publicação"            'completo: preservados.length === 0, publicacao_autorizada: false };' 'completo: preservados.length === 0, publicacao_autorizada: true };'
mut M78 "SHA-256 local errado"                  'h[0] += a; h[1] += b;' 'h[0] += a; h[1] ^= b;'
# etapa 7: produtividade (prévia isolada; só o núcleo e a anotação por marcação)
ARQ="produtividade/produtividade-core.js"; TESTE="produtividade.test.cjs"
mut M79 "atalho repetido aceito"                'else if (usadas[k]) erros.push' 'else if (false) erros.push'
mut M80 "tecla reservada aceita"                'else if (RESERVADAS.includes(k)) erros.push' 'else if (false) erros.push'
mut M81 "dedo conta com a caneta encostada"     'if (e.canetaEncostada || e.canetaPerto) return "palma";' ''
mut M82 "sem janela depois da caneta"           'if (e.ultimaCaneta && t.em - e.ultimaCaneta < L.JANELA_MS) return "palma";' ''
mut M83 "contato largo não é palma"             'if (e.penVista && (w >= L.LARGURA_PX' 'if (false && (w >= L.LARGURA_PX'
mut M84 "pinça vira desfazer"                   'if (mexeu || invalido || em - ini > GESTO.MAX_MS) return null;' 'if (invalido || em - ini > GESTO.MAX_MS) return null;'
mut M85 "toque demorado vira desfazer"          'if (mexeu || invalido || em - ini > GESTO.MAX_MS) return null;' 'if (mexeu || invalido) return null;'
mut M86 "2 e 3 dedos trocados"                  'return pico === 2 ? "desfazer" : pico === 3 ? "refazer" : null;' 'return pico === 3 ? "desfazer" : pico === 2 ? "refazer" : null;'
mut M87 "navegação não dá a volta"              'return ((atual - 1 + delta) % total + total) % total + 1;' 'return Math.min(total, Math.max(1, atual + delta));'
mut M88 "enquadrar passa de 4×"                 'const z = Math.max(zMin, Math.min(zMax,' 'const z = Math.max(zMin, Math.min(1e9,'
mut M89 "lupa sob a mão"                        'let x = px - tam - folga, y = py - tam - folga;' 'let x = px + folga, y = py + folga;'
mut M90 "relatório sem escapar texto"           '${o.texto ? ` · “${esc(o.texto)}”` : ""}' '${o.texto ? ` · “${o.texto}”` : ""}'
mut M91 "relatório aceita imagem não validada"  'const imgOk = (d) => /^data:image' 'const imgOk = (d) => true || /^data:image'
mut M92 "relatório autoriza publicação"         '(publicacao_autorizada: false)' '(publicacao_autorizada: true)'
ARQ="prototipo/aprovacao-core.js"
mut M93 "leitura anota marcação"                'exigir(u, "comentar"); exigirVersao(vid);
      if (!marcas(vid).some' 'exigirVersao(vid);
      if (!marcas(vid).some'
mut M94 "anota marcação inexistente"            'if (!marcas(vid).some((f) => f.id === marcacao)) throw' 'if (false) throw'
mut M95 "anotação vazia aceita"                 'if (!t && !a) throw new Recusa(400, "anotação vazia' 'if (false) throw new Recusa(400, "anotação vazia'
mut M96 "áudio da anotação sem hash"            'if (!/^[0-9a-f]{64}$/.test(h)) throw new Recusa(400, "áudio da anotação sem hash SHA-256");' ''
mut M97 "anotação fora da cadeia"               'registrar(u, "anotou_marcacao",' 'void ("anotou_marcacao",'
mut M98 "numeração fora da ordem"               'return marcas(vid).map((f, i) => ({ n: i + 1,' 'return marcas(vid).map((f, i) => ({ n: i + 2,'
mut M99 "anotação pula para outra versão"       'anotacoes: s.anotacoes.filter((a) => a.versao === vid && a.marcacao === f.id) }));' 'anotacoes: s.anotacoes.filter((a) => a.marcacao === f.id) }));'
mut M100 "pacote sem as anotações"              'anotacoes: s.anotacoes.filter(anotacaoViva).map((n) =>' 'anotacoes_: s.anotacoes.filter(anotacaoViva).map((n) =>'
# correções do parecer D5 4761702 (contraprovas em correcoes-4761702.test.cjs)
TESTE="correcoes-4761702.test.cjs"
ARQ="prototipo/aprovacao-core.js"
mut M101 "E7-1 data URL de áudio com aspas/HTML" 'if (!AUDIO_DATAURL.test(audio.dados)) throw' 'if (false) throw'
mut M102 "E7-3 hash do áudio não conferido"      'if (I.sha256Js(b) !== h) throw' 'if (false) throw'
mut M103 "E7-3 áudio cortado aceito"             'if (I.cortado(real, b)) throw' 'if (false) throw'
mut M104 "E7-3 não-áudio aceito como áudio"      'if (!real || !real.startsWith("audio/")) throw' 'if (false) throw'
mut M105 "E7-8 texto longo cortado em silêncio"  'if (t.length > ANOTACAO_MAX_TEXTO) throw' 'if (false) throw'
mut M106 "E7-9 órfã nunca descartada"            'if (!fora.length) return;' 'return;'
mut M107 "E7-9 órfã vai no pacote"               's.anotacoes.filter(anotacaoViva).map' 's.anotacoes.map'
ARQ="produtividade/produtividade-core.js"
mut M108 "E7-4 pinça curta desfaz"               'Math.abs(d - dist0) > GESTO.MAX_ABRIR_PX; };' 'false; };'
mut M109 "E7-5 palma no gesto ignorada"          'w * h >= L.AREA_PX2) invalido = true;' 'w * h >= L.AREA_PX2) invalido = false;'
mut M110 "E7-5 dedos afastados contam"           '> GESTO.MAX_AFASTADOS_PX) invalido = true;' '> GESTO.MAX_AFASTADOS_PX) invalido = false;'
mut M111 "E7-6 dedo de 30 px vira palma"         'JANELA_MS: 600, LARGURA_PX: 44, AREA_PX2: 1600' 'JANELA_MS: 600, LARGURA_PX: 30, AREA_PX2: 900'
ARQ="anexos/integridade-anexos.js"
mut M112 "I-1 webm cortado passa"                'if (tipo === "audio/webm") return webmCortado(b);' 'if (tipo === "audio/webm") return false;'
mut M113 "I-2 gif: só olha o último byte"        'if (tipo === "image/gif") return gifCortado(b);' 'if (tipo === "image/gif") return b[b.length - 1] !== 0x3b;'
mut M114 "I-5 continuação sem aviso"             'const avisos = i ? [{ codigo: "continuacao",' 'const avisos = i ? [{ codigo: "nada",'
mut M115 "I-6 emoji partido ao meio"             'if (c >= 0xd800 && c <= 0xdbff) r = r.slice(0, -1);' ''
ARQ="comparacao/comparacao-core.js"
mut M116 "C-3 sal não conferido"                 'if (s.cadeia === "sha256" && (!s.sal || c0.dados.sal !== s.sal)) return' 'if (false) return'
mut M117 "C-3 estado não confere com o registro" 'const r = conferirEstado();' 'const r = { ok: true };'
mut M118 "C-3 cadeia nova volta a FNV"           'return s.cadeia === "fnv" ? fnv(t) : sha(t);' 'return fnv(t);'
mut M119 "C-1 qualquer um decide"                'const PODE = { decidir: ["revisor"],' 'const PODE = { decidir: ["revisor", "desenvolvedor"],'
ARQ="comparacao/comparacao-no-estudio.js"
mut M120 "C-1 logado vira revisor (comparação)"  'REVISORES.includes(String(u)) ? "revisor" : PAPEL_OUTROS' 'true ? "revisor" : PAPEL_OUTROS'
ARQ="integracao/d6-no-estudio.js"
mut M121 "C-1 logado vira revisor (marcação)"    'REVISORES.includes(String(u)) ? "revisor" : "desenvolvedor"' 'true ? "revisor" : "desenvolvedor"'
ARQ="comparacao/index.html"
mut M122 "C-4 hash sobre o texto do data URL"    'hash: await window.IntegridadeAnexosD6.hashD6(src)' 'hash: await sha256(src)'
ARQ="demandas/demandas-core.js"; TESTE="demandas.test.mjs"
mut M201 "E8 transcreve sem consentimento"        'if (!c) { registrar(ator, "recusa", { acao: "transcrever", demanda: id, motivo: "sem consentimento" }); throw' 'if (false) { throw'
mut M202 "E8 consentimento do aparelho vale no servidor" 'if (!r || !r.local && c.escopo !== "servidor")' 'if (!r)'
mut M203 "E8 \"só desta vez\" não é consumido"     'if (c.modo === "sessao") delete s.consentimentos[falou];' ''
mut M204 "E8 transcrição de outro áudio aceita"   'if (r.de_audio !== a.hash) throw' 'if (false) throw'
mut M205 "E8 aprova conteúdo que mudou"           'if (hash_conteudo !== h) throw new Recusa(409, "a demanda mudou' 'if (false) throw new Recusa(409, "a demanda mudou'
mut M206 "E8 Maestro encaminha sem aprovação"     'if (!d.aprovacao || d.aprovacao.hash_conteudo !== hashConteudo(d)) throw' 'if (false) throw'
mut M207 "E8 desenvolvedor aprova"                'editar: ["revisor"], aprovar: ["revisor"],' 'editar: ["revisor"], aprovar: ["revisor", "desenvolvedor"],'
mut M208 "E8 observação em duas demandas"         'if (rep) throw new Recusa(409' 'if (false) throw new Recusa(409'
mut M209 "E8 entrega sem commit"                  'if (!RE_COMMIT.test(String(commit || ""))) throw' 'if (false) throw'
mut M210 "E8 comparação não olha a região"        'return { n: o.n, marcacao: o.marcacao, mudou: al.length > 0,' 'return { n: o.n, marcacao: o.marcacao, mudou: true,'
mut M211 "E8 pedido de correção sem nota"         'if (decisao === "pedir_correcao" && !n) throw' 'if (false) throw'
mut M212 "E8 publicação liberada"                 'function publicar() { throw new Recusa(423,' 'function publicar() { return true; throw new Recusa(423,'
mut M213 "E8 registro adulterado reabre"          'if (!k.ok) throw new Recusa(422, "registro do fluxo adulterado' 'if (false) throw new Recusa(422, "registro do fluxo adulterado'
ARQ="demandas/c2/servidor-aprovacoes-simulado.js"
mut M214 "C-2 aceita \"por\" vindo do corpo"       'const fora = Object.keys(corpo).filter((k) => !CAMPOS.includes(k));' 'const fora = Object.keys(corpo).filter((k) => !CAMPOS.includes(k) && k !== "por");'
mut M215 "C-2 quem não é revisor decide"          '|| !revisores.includes(sessao.pessoa)) return resp(403' ') return resp(403'
mut M216 "C-2 idem repetido com outro corpo"      ': resp(409, { erro: "idem já usado com outro conteúdo" });' ': resp(200, { ja_existia: true, recibo: ja.recibo });'
mut M217 "C-2 assinatura não conferida"           'return ok ? { ok: true } : { ok: false,' 'return true ? { ok: true } : { ok: false,'
mut M218 "C-2 guarda ignora revogação"            'if (ult.tipo === "revogacao") return' 'if (false) return'
mut M219 "C-2 guarda aceita outro conteúdo"       'if (ult.hash_conteudo !== hash_conteudo) return' 'if (false) return'
mut M220 "C-2 correção sem nota no servidor"      'if (tipo === "pedido_correcao" && !String(nota).trim()) return' 'if (false) return'
echo "${pega}/${total} mutações pegas"
[ "$pega" -eq "$total" ]
