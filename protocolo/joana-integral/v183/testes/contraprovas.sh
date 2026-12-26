#!/bin/bash
# Cada proteção retirada tem de fazer o seu teste FALHAR. Cópias temporárias, um PG16 descartável por caso, 4 por vez.
set -uo pipefail; AQ=$(cd "$(dirname "$0")" && pwd); V=$(cd "$AQ/.." && pwd); W=$(mktemp -d); chmod 755 "$W"; trap 'rm -rf "$W"' EXIT; S=joana_integral_v1_8_3_encaminhar.sql; P=56100
[ -n "${SO:-}" ] && echo "só: $SO"
caso() { local d=$W/$1; mkdir -p "$d"; cp -r "$V/funcao" "$V/$S" "$d/"; chmod -R a+rX "$d"
  A="$3" B="$4" node -e 'const fs=require("fs"),f=process.argv[1],t=fs.readFileSync(f,"utf8"),{A,B,A2,B2}=process.env;let u=t;for(const[a,b]of[[A,B],...(A2?[[A2,B2??""]]:[])]){if(u.split(a).length!==2)process.exit(1);u=u.split(a).join(b)}fs.writeFileSync(f,u)' "$d/$2" || { echo "✖ $1: a mutação não casa"; return; }   # r3: A2/B2 opcionais = segunda mutação no mesmo arquivo
  PORTA=$6 SQL183="$d/$S" FUNCAO="file://$d/funcao/" FILTRO="^$5" bash "$AQ/rodar.sh" > "$d/saida" 2>&1; local f; f=$(grep -oE '^✖ (EN|SQ|CR|CT|VL|IM)-[0-9]+' "$d/saida" | cut -c5- | sort -u | paste -sd' ')
  grep -q '^total' "$d/saida" && [ -n "$f" ] && echo "✔ $1 → falha $f" || echo "✖ $1 → $(tail -1 "$d/saida")"; }
n=0; m() { P=$((P + 1)); [[ "$1" =~ ${SO:-.} ]] || return 0; caso "$@" $P & n=$((n + 1)); while [ "$(jobs -rp | wc -l)" -ge "${PAR:-4}" ]; do wait -n; done; }
{
m sem-titular $S "if titular is null or pd.solicitante::text <> titular or" "if" EN-08
m sem-escopo $S "if j.escopo is not null and not (j.escopo ? p_tarefa) then" "if false then" "EN-10 escopo"
m sem-saldo-e-orcamento $S "if not (s->>'pode')::boolean then" "if false then" "EN-10 custo"
m sem-chave-unica $S "if i.tarefa is not null or i.estado = 'cancelada' then" "if false then" EN-04
m sem-reserva $S "if i.reserva_ate > clock_timestamp() then" "if false then" EN-21
m acionada-sem-aceite $S "where a.ordem = o.id and a.resultado = 'aceito')," "where a.ordem = o.id)," EN-07
m ordem-id-novo-a-cada-tentativa $S "novo := case when o.id is null then 'aguardando'" "novo := case when o.id is null then 'cancelada'" EN-06
A2='if (s.ligado !== true && (temComando(texto) || referencia(texto) || pareceLiberar(texto))) {' B2='if (false) {' m sem-interruptor funcao/encaminhar.mjs 'if (!s.ligado) e.resultado' 'if (false) e.resultado' EN-14
m consulta-oferece funcao/encaminhar.mjs 'if (classe !== "acao" && !cmd) return e;' '' EN-03
m sem-trava-de-promessa funcao/nucleo.mjs 'texto = cortarPromessas(texto, fatos());' '' EN-15
m sem-refazer-confirmacao funcao/nucleo.mjs 'if (enc?.oferecer && !resultado && !refezConf && RE_PEDE_CONFIRMACAO.test(texto))' 'if (false)' EN-16
m exclusiva-vira-acao funcao/encaminhar.mjs 'if (classe === "exclusiva")' 'if (false)' EN-13
# r2: uma ou mais por achado do parecer D3 HQGF2V5U
m a1-sem-comparar-com-a-leitura funcao/intencao.mjs 'return !(leitura && sustentada(s, leitura));' 'return true;' CR-01
m a1-desligado-nao-volta-a-r2 funcao/nucleo.mjs 'lidoEnc?.ligado === false && !lidoEnc.resultado ? null : lidoEnc' 'lidoEnc' CR-02
m a1-trava-aceita-tudo funcao/intencao.mjs 'return !(leitura && sustentada(s, leitura));' 'return false;' CR-03
m m1-desistencia-ignora-emitindo $S "if i.estado <> 'cancelada' and (o.id is null or" "if i.estado in ('registrada', 'aguardando') and (o.id is null or" CR-04
m m1-porta-nao-confere-a-reserva $S "p->>'reserva' is null or i.reserva is distinct from p->>'reserva' or i.estado not in ('emitindo', 'emitida') or not ligado or i.suspensa_em is not null then" "false then" CR-04
A2=' && frases.every((f, k) => r[k] || f.split(" ").length <= 2) && !frases.some((f) => RE_CONVERSA.test(f) || /\?$/.test(f))' B2='' m m2-qualquer-continue-retoma funcao/intencao.mjs 'if (RE_RETOMA.test(f) || RE_RETOMA_CODIGO.test(f)) return true;' 'if (RE_RETOMA_OUTRA.test(f)) return true;' CR-07   # r3: as travas do D3 e da N-1 saem junto
A2='if (analisar(texto).veto) return false;' B2='if (analisar(texto).classe === "acao") return true;' m m3-sem-negacao-no-meio funcao/intencao.mjs 'if (!veto) return { classe, veto: null };' 'return { classe, veto: null };' CR-08   # r4: a negação é uma só, em veto.mjs
A2='if (analisar(texto).veto) return false;' B2='if (analisar(texto).classe === "acao") return true;' m m3-pergunta-vira-acao funcao/intencao.mjs 'pede = (f) => !assunto(f)' 'pede = () => true' CR-08
m m4-sem-trava-de-cancelamento funcao/intencao.mjs 'if (cancelamentoFalso(s, cod, L, comprovados)) return true;' '' CR-09
m m4-esconde-ordem-ativa $S "elsif o.id is not null then ativ" "elsif false then ativ" CR-09
m m4-desistida-segue-acionavel $S "(o.estado = 'pendente' and not o.reacionar" "(false and not o.reacionar" CR-11
m m5-sem-retomada $S "if (el->>'pode')::boolean and nl is null and ligado and titular" "if false and ligado and titular" CR-12
m m5-sem-conferir-elegibilidade $S "el := joana_memoria._enc_elegivel(o.tarefa); if not (el->>'pode')::boolean then return el; end if;" "" CR-14
m m5-ignora-a-retomada-da-central $S "if o.estado = 'acionada' or o.reacionar then" "if false then" CR-15
# r4: parecer D3 8R05NY35
m r1-descricao-vira-veto funcao/veto.mjs 'if (SUBORD.test(a)) {' 'if (false) {' CR-16
m r2-veto-sem-motivo funcao/encaminhar.mjs 'if (veto && pedia && s.ligado)' 'if (false)' CR-17
m r2-sem-regra-de-revisao funcao/veto.mjs 'if (achou) return { tipo: achou, trecho: t };' 'if (achou === "veto") return { tipo: achou, trecho: t };' CR-17
m r3-so-frase-generica funcao/nucleo.mjs 'const real = recusou || consulta ? situacaoReal(enc) : null' 'const real = null' CR-18   # r5: a linha ganhou a consulta
m r4-negacao-ignorada funcao/intencao.mjs 'return NEGA.test(x.slice(0, fim)); };' 'return false; };' CR-18
# r5 (parecer D3 KA0B2JD8): uma ou mais por achado (R-2, R-3, V-1)
m r5-r2-tudo-direto funcao/encaminhar.mjs 'else if (cmd) oferecer' 'else if (true) oferecer' CR-19
A2='!fim.includes(MARCA_CONFIRMAR(P.seq)) : ' B2='false : ' m r5-confirma-sem-marca funcao/encaminhar.mjs 'if (!fim.includes(MARCA_CONFIRMAR(P.seq))) {' 'if (false) {' CR-21
m r5-confirma-sem-reler funcao/encaminhar.mjs 'if (!(a.classe === "acao" || (a.veto?.tipo === "duvida" && a.pediaAcao))) return null;' '' CR-21
m r5-confirma-com-qualquer-coisa funcao/intencao.mjs 't.length <= 60 && RE_CONFIRMA.test(t)' 't.length <= 60' CR-21
m r5-sim-registra-o-sim funcao/nucleo.mjs 'seq: enc.confirmado?.seq ?? base.seq' 'seq: base.seq' CR-20
m r5-v1-sem-suspender funcao/encaminhar.mjs 'seq: msg.seq, efeito, poupar' 'seq: msg.seq, efeito: "nenhum", poupar' CR-22
m r5-v1-retomaveis-ignora $S "y.suspensa_em is null and joana_memoria._enc_nao_lida" "joana_memoria._enc_nao_lida" CR-22
m r5-v1-reservar-ignora $S "if i.suspensa_em is not null then return jsonb_build_object('status', 200, 'pode', false, 'codigo', 'suspensa'" "if false then return jsonb_build_object('status', 200, 'pode', false, 'codigo', 'suspensa'" CR-22
m r5-r3-so-quando-reconhece funcao/nucleo.mjs 'const real = recusou || consulta ?' 'const real = recusou ?' CR-24
# r6 (parecer D3 3N7YXV2B): uma ou mais por achado (I-1 a I-4)
m r6-i1-banco-aceita-qualquer-resposta $S "av.seq > ev.seq and joana_memoria._enc_confirma(av.texto)" "true" CT-02
m r6-i1-banco-nao-confere-comando $S "then av.seq = ev.seq and joana_memoria._enc_comando(ev.texto)" "then true" CT-02
m r6-i1-banco-nao-confere-hash $S "x->>'pedido_sha256' is distinct from encode(sha256(convert_to(ev.texto, 'UTF8')), 'hex') or " "" CT-02
m r6-i1-sem-pergunta-do-servidor $S "and exists (select 1 from estudio_joana.eventos z" "and true or exists (select 1 from estudio_joana.eventos z" CT-02
m r6-i2-sem-comando-oferece funcao/encaminhar.mjs 'else if (cmd) oferecer' 'else if (true) oferecer' CT-03
m r6-i3-retoma-o-primeiro funcao/encaminhar.mjs 'let p = alvos[0] ||' 'let p = agora[0] ||' CT-04
m r6-i3-generico-escolhe funcao/encaminhar.mjs 'if (agora.length && alvos.length !== 1)' 'if (false)' CT-06
m r6-i3-continue-tira-suspensao $S "if i.suspensa_em is not null and joana_memoria._enc_norm(ev.texto) !~" "if false and joana_memoria._enc_norm(ev.texto) !~" CT-06
m r6-i3-veto-alcanca-todos funcao/encaminhar.mjs 'efeito === "nenhum" ? [] : poupados(texto, parados)' '[]' CT-07
m r6-i4-registrar-ignora-veto $S "if nl is not null then return jsonb_build_object('status', 409, 'codigo', 'veto_posterior'" "if false then return jsonb_build_object('status', 409, 'codigo', 'veto_posterior'" CT-08
A2="if nl is not null then return jsonb_build_object('status', 409, 'acionar', false" B2="if false then return jsonb_build_object('status', 409, 'acionar', false" m r6-i4-nao-lida-ignorada $S "when nl is not null then jsonb_build_object('pode', false" "when false then jsonb_build_object('pode', false" CT-09
m r6-i4-lida-nao-continua funcao/encaminhar.mjs 'x.motivo_codigo === "mensagem_nova"' 'false' CT-09
m r6-i4-emitir-sem-reler $S "if nl is not null then return jsonb_build_object('status', 409, 'acionar', false" "if false then return jsonb_build_object('status', 409, 'acionar', false" CT-10
m r6-i4-prossiga-velho-vence $S "and l.efeito <> 'nenhum' and l.seq >= ev.seq" "and false" CT-12
m r6-i4-veto-velho-vence $S "y.autorizada_seq < ev.seq and y.estado in" "y.seq < ev.seq and y.estado in" CT-12
m r6-i4-duvida-libera funcao/intencao.mjs '? "nenhum" : "duvida";' '? "nenhum" : "nenhum";' CT-13
# r7 (parecer D3 TSTSZDD3): uma por achado
A2=' && soEstado(t)' B2='' m r7-j1-pergunta-qualquer-neutra funcao/intencao.mjs '"(?!.*\\b(?:nao|sem|parar|pare|segur\\w*|esper\\w*|adi\\w*|cancel\\w*|suspen\\w*|autoriz\\w*|depois)\\b)' '"' CT-16
m r7-j2-motivo-poupa funcao/intencao.mjs 'if (!(t.match(/[a-z0-9]+/g) || []).every((w) => FECHADO.test(w) || raiz.has(w.slice(0, 6)))) return [];' '' CT-17
m r7-j3-ressalva-ignorada funcao/intencao.mjs ' && !RESSALVA_COMANDO.test(corpo); }' '; }' CT-18
# r8 (parecer D3 BR4PA912): uma por achado
m r8-j1-comeca-como-estado funcao/intencao.mjs ' && soEstado(t)' '' CT-20
m r8-j1-tudo-segura funcao/intencao.mjs '(RE_INFORMACAO.test(t) && soEstado(t))' 'false' CT-21
m r8-j3-condicao-ignorada funcao/intencao.mjs 'if (CONDICAO.test(n)) return false;' '' CT-22
# r9 (parecer D3 VUCSEF2B): I-1 e I-2, na função e no banco
m r9-i1-so-as-palavras-da-r8 funcao/intencao.mjs '|esperando|anuenci\w*|permiss\w*|concord\w*' '|esperando' CT-23
m r9-i2-sim-basta funcao/encaminhar.mjs ': per.condicao ? libera(texto, per.integral) : confirmacao(texto))' ': confirmacao(texto) || libera(texto, per.integral))' CT-24
m r9-i2-nunca-libera funcao/encaminhar.mjs ': per.condicao ? libera(texto, per.integral) : confirmacao(texto))' ': !per.condicao && confirmacao(texto))' CT-25
m r9-i2-conversa-seguiu funcao/encaminhar.mjs 'if (P) { e.classe = "acao"; dizer({ recusa: { codigo: "condicao_pendente"' 'if (false) { e.classe = "acao"; dizer({ recusa: { codigo: "condicao_pendente"' CT-27
m r9-banco-comando-condicionado $S '_enc_comando(ev.texto) and not joana_memoria._enc_condicao(ev.texto)' '_enc_comando(ev.texto)' CT-26
m r9-banco-sim-condicionado $S '_enc_confirma(av.texto) and not joana_memoria._enc_condicao(ev.texto)' '_enc_confirma(av.texto)' CT-26
m r9-banco-qualquer-resposta $S 'else joana_memoria._enc_libera(av.texto, ev.texto) end' 'else true end' CT-26
m r9-banco-sem-pergunta $S 'and exists (select 1 from (select z.texto' 'and true or exists (select 1 from (select z.texto' CT-26
m r9-banco-conversa-no-meio $S 'else joana_memoria._enc_insiste(z.texto) end)' 'else true end)' CT-26
m r9-1-porta-le-login-mcp $S "c.chave = 'encaminhar_login');   -- r9.1" "c.chave = 'login_mcp');   -- r9.1" VL-01
m r9-1-sem-chave-propria $S "  ('encaminhar_login', 'null', 'd1-v1.8.3-r9.1') on conflict" "  ('encaminhar_login_x', 'null', 'd1-v1.8.3-r9.1') on conflict" VL-01
# r9.2 (ordem da Joana de 26/12): várias condições, data solta e desligado, na função e no banco
A2='if (varias || !W.every(' B2='if (!W.every(' m r9-2-varias-na-funcao funcao/intencao.mjs 'return condicoesDe(texto).varias ? { tipo: "condicoes", trecho: citar(condicoes(texto)) } : { tipo: "condicao", trecho: c };' 'return { tipo: "condicao", trecho: c };' CT-28
m r9-2-todas-nunca-libera funcao/intencao.mjs 'if (LIBERA_TODAS.test(t)) return true; if' 'if' CT-29
m r9-2-data-sai funcao/intencao.mjs 'comandoSemData(texto) && !DATA_SOLTA.test(semPrazo(normEnc(texto)))' 'comandoSemData(texto)' CT-30
m r9-2-nao-diz-que-nao-agenda funcao/encaminhar.mjs 'if (depois) {' 'if (false) {' CT-30
m r9-2-data-nunca-esclarece funcao/encaminhar.mjs 'per.tipo === "data" ? liberaData(texto, per.integral) :' 'per.tipo === "data" ? false :' CT-31
m r9-2-desligado-chama-o-modelo funcao/nucleo.mjs 'const fixo = resultado?.recusa?.codigo === "desligado" ? TEXTO_DESLIGADO : null;' 'const fixo = null;' CT-33
m r9-2-consulta-promete funcao/nucleo.mjs 'const s = semPromessaDesligada(texto);' 'const s = texto;' CT-33
m r9-2-banco-comando-com-data $S '_enc_comando(ev.texto) and not joana_memoria._enc_condicao(ev.texto) and not joana_memoria._enc_data(ev.texto)' '_enc_comando(ev.texto) and not joana_memoria._enc_condicao(ev.texto)' CT-32
m r9-2-banco-sim-com-data $S '_enc_confirma(av.texto) and not joana_memoria._enc_condicao(ev.texto) and not joana_memoria._enc_data(ev.texto)' '_enc_confirma(av.texto) and not joana_memoria._enc_condicao(ev.texto)' CT-32
m r9-2-banco-condicao-e-data $S 'joana_memoria._enc_condicao(ev.texto) <> joana_memoria._enc_data(ev.texto)' 'true' CT-32
m r9-2-banco-parcial-serve $S "and not (c->>'varias')::boolean" "" CT-32
m r9-2-banco-data-sem-resposta $S 'then joana_memoria._enc_libera_data(av.texto, ev.texto) else' 'then true else' CT-32
m r9-2-banco-data-conversa-no-meio $S 'then joana_memoria._enc_insiste_data(z.texto) else' 'then true else' CT-32
# r9.3: IMG-01 e a frase do piloto, de ponta a ponta
m r9-3-marca-no-texto funcao/imagens.mjs '{ ...h, marca: MARCA(seq) }' '{ ...h, texto: h.texto + "\n" + MARCA(seq) }' IM-01
m r9-3-tarefa-sem-imagem funcao/encaminhar.mjs 'msg.imagens?.length ?' 'false ?' IM-01
m r9-3-consulta-falha-emite funcao/encaminhar.mjs 'if (im.falhou) return' 'if (false) return' IM-03
m r9-3-anexo-nao-visto-emite funcao/encaminhar.mjs 'if (cegos.length) return' 'if (false) return' IM-03
m r9-3-confirma-as-cegas funcao/encaminhar.mjs '[seq, Number(msg.seq)].includes(Number(a.seq)) && !a.vista' 'Number(a.seq) === Number(msg.seq) && !a.vista' IM-04
m r9-3-imagem-antiga-emite funcao/encaminhar.mjs 'if (im.antigas > 0 &&' 'if (false &&' IM-04
m r9-3-anunciada-emite funcao/encaminhar.mjs 'return anunciou ? { confirmar' 'return false ? { confirmar' IM-05
m r9-3-anunciada-na-condicao funcao/encaminhar.mjs 'return anunciou && conf.condicao ?' 'return false ?' IM-05
A2="or x->>'pedido_sha256' is distinct from encode(sha256(convert_to(ev.texto, 'UTF8')), 'hex')" B2="" m r9-3-hash-do-texto-nao-confere $S "or x->>'sha256' is distinct from encode(sha256(convert_to(av.texto, 'UTF8')), 'hex')" "" IM-06
m r9-3-ordem-do-produto funcao/intencao.mjs '!CONTRADIZ.test(semNeutro(prazoClaro(corpo)))' '!CONTRADIZ.test(prazoClaro(corpo))' IM-07
wait; }
