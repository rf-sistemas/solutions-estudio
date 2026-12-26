#!/bin/bash
# r3 (TSK-20261225-WR6XAD): cada proteção nova retirada tem de fazer FALHAR o seu teste em r3.test.mjs. Só Node, cópias temporárias.
set -uo pipefail; AQ=$(cd "$(dirname "$0")" && pwd); V=$(cd "$AQ/.." && pwd); W=$(mktemp -d); trap 'rm -rf "$W"' EXIT
caso() { local d=$W/$1; mkdir -p "$d"; cp -r "$V/funcao" "$V/testes" "$d/"
  A="$3" B="$4" node -e 'const fs=require("fs"),f=process.argv[1],t=fs.readFileSync(f,"utf8"),{A,B,A2,B2}=process.env;let u=t;for(const[a,b]of[[A,B],...(A2?[[A2,B2??""]]:[])]){if(u.split(a).length!==2)process.exit(1);u=u.split(a).join(b)}fs.writeFileSync(f,u)' "$d/$2" || { echo "✖ $1: a mutação não casa"; return; }
  local f; f=$(node --test --no-warnings --test-name-pattern="^$5" "$d/testes/${T:-r3}.test.mjs" 2>&1 | grep -oE '^not ok [0-9]+ - [A-Z0-9-]+' | awk '{print $5}' | sort -u | paste -sd' ')
  [ -n "$f" ] && echo "✔ $1 → falha $f" || echo "✖ $1 → nenhum teste falhou"; }
# r4: os alvos seguem o código novo; as duas negações da r3 viraram uma (veto.mjs)
caso n5-sem-negacao funcao/intencao.mjs 'if (!veto) return { classe, veto: null };' 'return { classe, veto: null };' N5-01
caso n1-conversa-retoma funcao/intencao.mjs '!frases.some((f) => RE_CONVERSA.test(f) || /\?$/.test(f))' 'true' N1-01
caso n2-participio-livre-promessa funcao/intencao.mjs 'o = RE_ORDEM.test(s) || RE_FEITO_PART.test(s)' 'o = RE_ORDEM.test(s)' N2-01
caso n2-cancelado-participio funcao/intencao.mjs 'feito = RE_DESFEITO.test(s) || RE_CANCELAMENTO_FEITO.test(s)' 'feito = RE_CANCELAMENTO_FEITO.test(s)' N2-02
caso n2-cancelamento-feito funcao/intencao.mjs 'feito = RE_DESFEITO.test(s) || RE_CANCELAMENTO_FEITO.test(s)' 'feito = RE_DESFEITO.test(s)' N2-02
caso n3-ignora-estado-lido funcao/intencao.mjs 'return L.estadosLidos?.get(c);' 'return undefined;' N3-01
caso n3-comprovado-sem-estado-cai funcao/intencao.mjs 'e === undefined ? !!comprovados?.has(c) && !eu : bate(e)' 'e !== undefined && bate(e)' N3-03
# r4 (parecer D3 8R05NY35): cada proteção nova, contra r4.test.mjs
T=r4
caso r1-quem-governa funcao/veto.mjs 'if (SUBORD.test(a)) {' 'if (false) {' R1
caso r1-sujeito-proprio funcao/veto.mjs 'if (SUJEITO.test(a)) return "produto";' '' R1
caso r1-etapa-do-produto funcao/veto.mjs 'if (g === "titular" && tipo === "revisao" && !inicio && ETAPA' 'if (false && ETAPA' R1
caso r2-sem-veto funcao/intencao.mjs 'if (!veto) return { classe, veto: null };' 'return { classe, veto: null };' R2
caso r2-indicativo-vira-veto funcao/veto.mjs ' && !INDICATIVO.test(trecho)' '' R2-04
caso r2-duvida-aciona funcao/veto.mjs '  return duvida;' '  return null;' R2
caso r2-prompt funcao/encaminhar.mjs 'o veto prevalece sobre esta instrução: não chame' 'chame' R2-05
caso r3-aviso-sem-prova funcao/intencao.mjs 'if (avisoFalso(s, cod, L, prova)) return true;' '' R3
caso r3-ato-exclusivo funcao/intencao.mjs 'if (RE_EXCLUSIVO_EU.test(s) && !negada(s, RE_EXCLUSIVO_EU)) return true;' '' R3-01
caso r3-plural-e-desfeito funcao/intencao.mjs 'const eu = RE_DESFIZ.test(s) || RE_CANCELEI.test(s)' 'const eu = RE_CANCELEI.test(s)' R3
caso r4-negacao-ignorada funcao/intencao.mjs 'return NEGA.test(x.slice(0, fim)); };' 'return false; };' R4-01
caso r4-negacao-em-qualquer-lugar funcao/intencao.mjs 'return NEGA.test(x.slice(0, fim)); };' 'return /\b(?:nao|nenhuma?|nunca|sem|falta)\b/.test(s); };' R3
caso r4-estado-dito-nao-conferido funcao/intencao.mjs 'for (const [re, bons] of DITOS) if (cod.length' 'for (const [re, bons] of DITOS) if (false' R4-04
caso r4-assunto-ignorado funcao/intencao.mjs 'alvo = doTema.length ? doTema : itens' 'alvo = itens' R4-05
caso r4-frase-inteira-sai funcao/intencao.mjs 'if (!fica.length) return "";' 'return "";' R4-03
caso n2-ressalva-vira-negacao funcao/intencao.mjs 'const x = s.replace(RE_RESSALVAS, " "), m' 'const x = s, m' R3-02   # r4: a oração já isola "Não se preocupe"; sobra "não há dúvida de que…"
# r5 (parecer D3 KA0B2JD8): unidade, em r5.test.mjs
T=r5 caso r5-direto-aceita-tudo funcao/intencao.mjs 'if (analisar(texto).veto) return false;' 'return true;' R5-0   # r6: o alvo é o comando
T=r5 caso r5-confirmacao-solta funcao/intencao.mjs 't.length <= 60 && RE_CONFIRMA.test(t)' 't.length <= 60' R5-04
A2='fim.includes(MARCA_CONFIRMAR(P.seq)) : ' B2='String(joana.texto).includes(MARCA_CONFIRMAR(P.seq)) : ' T=r5 caso r5-marca-em-qualquer-linha funcao/encaminhar.mjs 'if (!fim.includes(MARCA_CONFIRMAR(P.seq))) {' 'if (!String(joana.texto).includes(MARCA_CONFIRMAR(P.seq))) {' R5-05   # r9: a marca é conferida em dois pontos
T=r5 caso r5-titular-no-meio-ignorado funcao/encaminhar.mjs 'while (k >= 0 && antes[k].autor !== "solicitante")' 'while (k >= 0 && antes[k].autor !== "solicitante" && false)' R5-05
# r6 (parecer D3 3N7YXV2B): unidade, em r6.test.mjs
T=r6 caso r6-confirma-cortesia funcao/intencao.mjs 'RE_CONFIRMA.test(t); };' 'RE_CONFIRMA.test(t) || RE_CORTESIA.test(t); };' R6-01
A2=' && !DATA_SOLTA.test(semPrazo(normEnc(texto)))' B2='' T=r6 caso r6-comando-com-condicao funcao/intencao.mjs '(?:,? por favor)? ?(?::|\n)\s*(?=\S)/' '[^:\n]*(?::|\n)\s*(?=\S)/' R6-02
T=r6 caso r6-contradicao-sai funcao/intencao.mjs ' && !CONTRADIZ.test(semNeutro(prazoClaro(corpo)))' '' R6-02
T=r6 caso r6-duvida-libera funcao/intencao.mjs '? "nenhum" : "duvida";' '? "nenhum" : "nenhum";' R6-04
T=r6 caso r6-ignora-titulo funcao/intencao.mjs 'return x ? parados.filter((i) => soDoTitulo(x, i.titulo)) : parados;' 'return parados;' R6-05
T=r6 caso r6-ignora-mensagem funcao/intencao.mjs 'if (n || k) return parados.filter' 'if (false) return parados.filter' R6-05
A2='if (!(t.match(/[a-z0-9]+/g) || []).every((w) => FECHADO.test(w) || raiz.has(w.slice(0, 6)))) return [];' B2='' T=r6 caso r6-nada-poupa funcao/intencao.mjs 'nada|nenhum[a]?|' '' R6-06   # r7: a trava J-2 também barra "nada"; saem juntas
# r7 (parecer D3 TSTSZDD3): unidade, em r7.test.mjs
A2=' && soEstado(t)' B2='' T=r7 caso r7-j1-pergunta-qualquer-neutra funcao/intencao.mjs '"(?!.*\\b(?:nao|sem|parar|pare|segur\\w*|esper\\w*|adi\\w*|cancel\\w*|suspen\\w*|autoriz\\w*|depois)\\b)' '"' R7-01
T=r7 caso r7-j2-motivo-poupa funcao/intencao.mjs 'if (!(t.match(/[a-z0-9]+/g) || []).every((w) => FECHADO.test(w) || raiz.has(w.slice(0, 6)))) return [];' '' R7-02
T=r7 caso r7-j2-numero-sem-trava funcao/intencao.mjs 'const alvo = n || k ? [...(n ? [n] : []), ...(k ? k.split("-") : [])] :' 'const alvo = n || k ? ["pedido", "da", "mensagem", "tsk", "causa", "acione", "d1", ...(n ? [n] : []), ...(k ? k.split("-") : [])] :' R7-02
T=r7 caso r7-j3-ressalva-ignorada funcao/intencao.mjs ' && !RESSALVA_COMANDO.test(corpo); }' '; }' R7-03
# r8 (parecer D3 BR4PA912): unidade, em r8.test.mjs. Na r7-j1 a trava nova sai junto, porque cobre as mesmas frases
T=r8 caso r8-j1-comeca-como-estado funcao/intencao.mjs ' && soEstado(t)' '' R8-01
T=r8 caso r8-j1-basta-uma-palavra funcao/intencao.mjs '|| []).every((w) => ESTADO.test(w));' '|| []).some((w) => ESTADO.test(w));' R8-01
T=r8 caso r8-j1-sem-saudacao funcao/intencao.mjs 't.replace(SAUDACAO, "").match' 't.match' R8-02
T=r8 caso r8-j3-condicao-ignorada funcao/intencao.mjs 'if (CONDICAO.test(n)) return false;' '' R8-04
T=r8 caso r8-j3-so-no-comeco funcao/intencao.mjs 'if (CONDICAO.test(n)) return false;' 'if (m && CONDICAO.test(n)) return false;' R8-04
# r9 (parecer D3 VUCSEF2B): unidade, em r9.test.mjs
T=r9 caso r9-i1-so-as-palavras-da-r8 funcao/intencao.mjs '|esperando|anuenci\w*|permiss\w*|concord\w*' '|esperando' R9-01
T=r9 caso r9-i1-falta-solta funcao/intencao.mjs '(?:falta(?:m|ndo)?|quando' '(?:quando' R9-01
T=r9 caso r9-i2-qualquer-nome funcao/intencao.mjs 'VOCABULARIO.test(w) || nomes.includes(w)' 'true' R9-03
T=r9 caso r9-i2-negacao-libera funcao/intencao.mjs 'const LIBERA = /^(?!(?:.|\n)*\b' 'const LIBERA = /^(?!(?:.|\n)*\bzzz' R9-03
T=r9 caso r9-i2-pergunta-comum-serve funcao/encaminhar.mjs 'if ((pend = pendencia(P.texto)) === null ?' 'if ((pend = null) === null ?' R9-04
T=r9 caso r9-i2-conversa-no-meio funcao/encaminhar.mjs '!meio.every((t) => insisteEm(t, P.texto))' 'false' R9-04
# r9.2 (ordem da Joana de 26/12; notas 37, 39 e 45): unidade, em r92.test.mjs
T=r92 caso r9-2-varias-ignoradas funcao/intencao.mjs 'if (varias || !W.every(' 'if (!W.every(' R92-01
T=r92 caso r9-2-texto-depois-ignorado funcao/intencao.mjs 'S.slice(K[0] + 1).some((x) => ALERTA.test(x) || !CONSTROI.test(x))' 'false' R92-01
T=r92 caso r9-2-soma-ignorada funcao/intencao.mjs '|| SOMA.test(t) ||' '||' R92-01
T=r92 caso r9-2-se-com-ignorado funcao/intencao.mjs ' || SE_COM.test(pre);' ';' R92-01
T=r92 caso r9-2-falta-alguem funcao/intencao.mjs 'nomes.every((w) => W.includes(w));' 'true;' R92-02
T=r92 caso r9-2-nome-de-fora funcao/intencao.mjs 'VOCABULARIO.test(w) || nomes.includes(w)' 'true' R92-02
T=r92 caso r9-2-data-solta-sai funcao/intencao.mjs 'comandoSemData(texto) && !DATA_SOLTA.test(semPrazo(normEnc(texto)))' 'comandoSemData(texto)' R92-04
T=r92 caso r9-2-prazo-pergunta funcao/intencao.mjs 'const semPrazo = (n) => n.replace(PRAZO, " | ");' 'const semPrazo = (n) => n;' R92-04
T=r92 caso r9-2-sem-comando-basta-prazo funcao/intencao.mjs '(temComando(pedido) && DIZ_DATA.test(t))' 'DIZ_DATA.test(t)' R92-05
T=r92 caso r9-2-promessa-fica funcao/intencao.mjs 'P.filter((f) => !prometeEncaminhar(f))' 'P' R92-07
T=r92 caso r9-2-corta-negacao funcao/intencao.mjs '!/\b(?:nao|nunca|jamais|nem|sem)\b/.test(s.slice(0, m.index + m[0].length))' 'true' R92-07
# r9.3 (ordem da Joana de 26/12, nota 52): falsa dúvida do piloto e IMG-01, em r93.test.mjs
T=r93 caso r9-3-ordem-do-produto funcao/intencao.mjs '!CONTRADIZ.test(semNeutro(prazoClaro(corpo)))' '!CONTRADIZ.test(prazoClaro(corpo))' R93-01
T=r93 caso r9-3-qualquer-ordem-passa funcao/intencao.mjs '|ate|desde|d1|ordem|encaminh\w*|por enquanto|por ora)\b/;
' '|ate|desde|d1|encaminh\w*|por enquanto|por ora)\b/;
' R93-01
T=r93 caso r9-3-restricao-engole-o-resto funcao/intencao.mjs '${RESTRITO})*(?= ?(?:$|[.,;!\\n]))`' '${RESTRITO})*.*`' R93-01
T=r93 caso r9-3-marca-no-texto funcao/imagens.mjs '{ ...h, marca: MARCA(seq) }' '{ ...h, texto: h.texto + "\n" + MARCA(seq) }' R93-02
T=r93 caso r9-3-imagem-nao-chega-ao-modelo funcao/nucleo.mjs 'h.texto + (h.marca ? "\n" + h.marca : "")' 'h.texto' R93-02
T=r93 caso r9-3-nova-tela-anuncia funcao/imagens.mjs '.replace(/\b(?:nov[oa]s?|outr[oa]s?|mais uma?|segund[oa]|terceir[oa])\s+(?:telas?|arquivos?)\b/g, " ")' '' R93-03
T=r93 caso r9-3-tudo-visto funcao/imagens.mjs 'vista: vistas.has(a)' 'vista: true' R93-04
