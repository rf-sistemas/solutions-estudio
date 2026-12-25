#!/bin/bash
# Cada proteção retirada tem de fazer o seu teste FALHAR. Cópias temporárias, um PG16 descartável por caso, 4 por vez.
set -uo pipefail; AQ=$(cd "$(dirname "$0")" && pwd); V=$(cd "$AQ/.." && pwd); W=$(mktemp -d); chmod 755 "$W"; trap 'rm -rf "$W"' EXIT; S=joana_integral_v1_8_3_encaminhar.sql; P=56100
caso() { local d=$W/$1; mkdir -p "$d"; cp -r "$V/funcao" "$V/$S" "$d/"; chmod -R a+rX "$d"
  A="$3" B="$4" node -e 'const fs=require("fs"),f=process.argv[1],t=fs.readFileSync(f,"utf8"),{A,B,A2,B2}=process.env;let u=t;for(const[a,b]of[[A,B],...(A2?[[A2,B2??""]]:[])]){if(u.split(a).length!==2)process.exit(1);u=u.split(a).join(b)}fs.writeFileSync(f,u)' "$d/$2" || { echo "✖ $1: a mutação não casa"; return; }   # r3: A2/B2 opcionais = segunda mutação no mesmo arquivo
  PORTA=$6 SQL183="$d/$S" FUNCAO="file://$d/funcao/" FILTRO="^$5" bash "$AQ/rodar.sh" > "$d/saida" 2>&1; local f; f=$(grep -oE '^✖ (EN|SQ|CR)-[0-9]+' "$d/saida" | cut -c5- | sort -u | paste -sd' ')
  grep -q '^total' "$d/saida" && [ -n "$f" ] && echo "✔ $1 → falha $f" || echo "✖ $1 → $(tail -1 "$d/saida")"; }
n=0; m() { P=$((P + 1)); caso "$@" $P & n=$((n + 1)); [ $((n % 4)) = 0 ] && wait; }
{
m sem-titular $S "if titular is null or pd.solicitante::text <> titular or" "if" EN-08
m sem-escopo $S "if j.escopo is not null and not (j.escopo ? p_tarefa) then" "if false then" "EN-10 escopo"
m sem-saldo-e-orcamento $S "if not (s->>'pode')::boolean then" "if false then" "EN-10 custo"
m sem-chave-unica $S "if i.tarefa is not null or i.estado = 'cancelada' then" "if false then" EN-04
m sem-reserva $S "if i.reserva_ate > clock_timestamp() then" "if false then" EN-21
m acionada-sem-aceite $S "where a.ordem = o.id and a.resultado = 'aceito')," "where a.ordem = o.id)," EN-07
m ordem-id-novo-a-cada-tentativa $S "novo := case when o.id is null then 'aguardando'" "novo := case when o.id is null then 'cancelada'" EN-06
m sem-interruptor funcao/encaminhar.mjs 'if (!s.ligado) e.resultado' 'if (false) e.resultado' EN-14
m consulta-oferece funcao/encaminhar.mjs 'if (classe !== "acao") return e;' '' EN-03
m sem-trava-de-promessa funcao/nucleo.mjs 'texto = cortarPromessas(texto, fatos());' '' EN-15
m sem-refazer-confirmacao funcao/nucleo.mjs 'if (enc?.oferecer && !resultado && !refezConf && RE_PEDE_CONFIRMACAO.test(texto))' 'if (false)' EN-16
m exclusiva-vira-acao funcao/encaminhar.mjs 'if (classe === "exclusiva")' 'if (false)' EN-13
# r2: uma ou mais por achado do parecer D3 HQGF2V5U
m a1-sem-comparar-com-a-leitura funcao/intencao.mjs 'return !(leitura && sustentada(s, leitura));' 'return true;' CR-01
m a1-desligado-nao-volta-a-r2 funcao/nucleo.mjs 'lidoEnc?.ligado === false && !lidoEnc.resultado ? null : lidoEnc' 'lidoEnc' CR-02
m a1-trava-aceita-tudo funcao/intencao.mjs 'return !(leitura && sustentada(s, leitura));' 'return false;' CR-03
m m1-desistencia-ignora-emitindo $S "if i.estado <> 'cancelada' and (o.id is null or" "if i.estado in ('registrada', 'aguardando') and (o.id is null or" CR-04
m m1-porta-nao-confere-a-reserva $S "p->>'reserva' is null or i.reserva is distinct from p->>'reserva' or i.estado not in ('emitindo', 'emitida') or not ligado or i.suspensa_em is not null then" "false then" CR-04
A2=' && frases.every((f, k) => r[k] || f.split(" ").length <= 2) && !frases.some((f) => RE_CONVERSA.test(f) || /\?$/.test(f))' B2='' m m2-qualquer-continue-retoma funcao/intencao.mjs 'if (RE_RETOMA.test(f)) return true;' 'if (RE_RETOMA_OUTRA.test(f)) return true;' CR-07   # r3: as travas do D3 e da N-1 saem junto
A2='return simples(s) || (AUTORIZA_FIM.test(s) && simples(s.replace(AUTORIZA_FIM, "")));' B2='return true;' m m3-sem-negacao-no-meio funcao/intencao.mjs 'if (!veto) return { classe, veto: null };' 'return { classe, veto: null };' CR-08   # r4: a negação é uma só, em veto.mjs
A2='return simples(s) || (AUTORIZA_FIM.test(s) && simples(s.replace(AUTORIZA_FIM, "")));' B2='return true;' m m3-pergunta-vira-acao funcao/intencao.mjs 'pede = (f) => !assunto(f)' 'pede = () => true' CR-08
m m4-sem-trava-de-cancelamento funcao/intencao.mjs 'if (cancelamentoFalso(s, cod, L, comprovados)) return true;' '' CR-09
m m4-esconde-ordem-ativa $S "elsif o.id is not null then ativ" "elsif false then ativ" CR-09
m m4-desistida-segue-acionavel $S "(o.estado = 'pendente' and not o.reacionar" "(false and not o.reacionar" CR-11
m m5-sem-retomada $S "if (el->>'pode')::boolean and ligado and titular" "if false and ligado and titular" CR-12
m m5-sem-conferir-elegibilidade $S "el := joana_memoria._enc_elegivel(o.tarefa); if not (el->>'pode')::boolean then return el; end if;" "" CR-14
m m5-ignora-a-retomada-da-central $S "if o.estado = 'acionada' or o.reacionar then" "if false then" CR-15
# r4: parecer D3 8R05NY35
m r1-descricao-vira-veto funcao/veto.mjs 'if (SUBORD.test(a)) {' 'if (false) {' CR-16
m r2-veto-sem-motivo funcao/encaminhar.mjs 'if (veto && pedia && s.ligado)' 'if (false)' CR-17
m r2-sem-regra-de-revisao funcao/veto.mjs 'if (achou) return { tipo: achou, trecho: t };' 'if (achou === "veto") return { tipo: achou, trecho: t };' CR-17
m r3-so-frase-generica funcao/nucleo.mjs 'const real = recusou || consulta ? situacaoReal(enc) : null' 'const real = null' CR-18   # r5: a linha ganhou a consulta
m r4-negacao-ignorada funcao/intencao.mjs 'return NEGA.test(x.slice(0, fim)); };' 'return false; };' CR-18
# r5 (parecer D3 KA0B2JD8): uma ou mais por achado (R-2, R-3, V-1)
m r5-r2-tudo-direto funcao/encaminhar.mjs 'else if (direto(texto)) e.oferecer = true;' 'else if (true) e.oferecer = true;' CR-19
m r5-confirma-sem-marca funcao/encaminhar.mjs 'if (!String(joana.texto || "").trim().split("\n").pop().includes(MARCA_CONFIRMAR(P.seq))) return null;' '' CR-21
m r5-confirma-sem-reler funcao/encaminhar.mjs 'if (!(a.classe === "acao" || (a.veto?.tipo === "duvida" && a.pediaAcao))) return null;' '' CR-21
m r5-confirma-com-qualquer-coisa funcao/intencao.mjs 't.length <= 60 && RE_CONFIRMA.test(t)' 't.length <= 60' CR-21
m r5-sim-registra-o-sim funcao/nucleo.mjs 'enc.confirmado ? { ...base, seq: enc.confirmado.seq } : base' 'base' CR-20
m r5-v1-sem-suspender funcao/encaminhar.mjs 'if (veto && !pediaAcao && e.itens.some(parada)) {' 'if (false) {' CR-22
m r5-v1-retomaveis-ignora $S "y.suspensa_em is null and y.tarefa is not null" "y.tarefa is not null" CR-22
m r5-v1-reservar-ignora $S "if i.suspensa_em is not null then return jsonb_build_object('status', 200, 'pode', false, 'codigo', 'suspensa'" "if false then return jsonb_build_object('status', 200, 'pode', false, 'codigo', 'suspensa'" CR-22
m r5-r3-so-quando-reconhece funcao/nucleo.mjs 'const real = recusou || consulta ?' 'const real = recusou ?' CR-24
wait; }
