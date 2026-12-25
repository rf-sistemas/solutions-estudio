// r3 (TSK-20261225-WR6XAD; parecer D3 X3G8XTTZ): correção mínima do D3 aplicada sem mudança + ampliação por FAMÍLIA de frases:
//   N-1 qualquer frase de conversa/explicação na mensagem impede retomar; N-2 particípio sem verbo auxiliar ("Pedido encaminhado.", "Sim,
//   cancelado.") também é afirmação; N-3 código lido com estado na leitura: vale o estado lido; N-5 negação de despacho em qualquer forma comum.
// r2 (ORD-20261225-V4HTV0Q6; parecer D3 HQGF2V5U): A-1 a trava distingue fato lido de ação afirmada; M-2 retomar exige falar da execução;
//   M-3 negação no meio da frase e pergunta com infinitivo; M-4 cancelamento só é afirmado com o estado da Central.
// v1.8.3 (D1, 25/12/2026, ORD-20261225-6D2A7B4S): separa CONSULTA de AÇÃO e impede a Joana de afirmar ação não confirmada. Sem rede, sem banco.
// É só o PRIMEIRO portão: "acao" apenas oferece a ferramenta ao modelo; quem confere identidade, projeto, janela e escopo é o banco.
const norm = (t) => String(t ?? "").normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase().replace(/["“«][^"”»]{0,600}["”»]/g, " ").replace(/^\s*>.*$/gm, " ").replace(/[ \t]+/g, " ").trim();
const INI = "^(?:(?:oi|ola|bom dia|boa tarde|boa noite|joana|por favor|por gentileza|entao|agora|tambem|ok|certo|e|mas)[,!:]? ?)*";
const PEDE = "(?:(?:eu )?(?:quero|preciso|gostaria|peco|solicito)(?: que)?(?: (?:voce|vc|o d1|o dev ?1|o desenvolvedor(?: 1)?|a equipe|o time))? |(?:voce |vc )?(?:pode|poderia|consegue|vamos) |(?:o )?d1[,:]? )?";
const VERBO = "(?:desenvolv(?:a|er)|implement(?:e|ar)|cri(?:e|ar)|constru(?:a|ir)|corrij(?:a)|corrigir|ajust(?:e(?! d[aeo]s?\\b)|ar)|program(?:e|ar)|fa(?:ca|zer)|adicion(?:e|ar)|inclu(?:a|ir)|refator(?:e|ar)|melhor(?:e|ar)|integr(?:e|ar)|alter(?:e|ar)|troqu?(?:e|ar)|remov(?:a|er)|encaminh(?:e|ar)|mand(?:e|ar)|pec(?:a)|pedir|acion(?:e|ar)|distribu(?:a|ir))";
const COISA = "(?:tela|botao|relatorio|funcao|funcionalidade|ajuste|correcao|integracao|melhoria|modulo|campo|filtro|painel|rotina|teste|api|aviso)";
const RE_ACAO = new RegExp(INI + PEDE + VERBO + "\\b(?: \\S+){2,}"), RE_QUERO = new RegExp(INI + "(?:eu )?(?:quero|preciso de|gostaria de|solicito) (?:um|uma|o|a|que tenha) (?:nov[oa] )?" + COISA + "\\b(?: \\S+){1,}");
const RE_EXCLUSIVA = new RegExp(INI + PEDE + "(?:implant(?:e|ar)|publi(?:que|car)|mescl(?:e|ar)|fa(?:ca|zer) (?:o )?(?:deploy|merge)|contrat(?:e|ar)|compr(?:e|ar)|pag(?:ue|ar)|aprov(?:e|ar)|autoriz(?:e|ar)|liber(?:e|ar)|apag(?:ue|ar)|abr(?:a|ir) (?:a |uma )?janela|aument(?:e|ar) o (?:teto|saldo)|coloqu(?:e|ar) em producao|sub(?:a|ir) (?:para|em) producao)\\b");
const RE_NEGADA = new RegExp(INI + "(?:ainda )?nao (?:encaminh|emit|acion|mand|envi|cri|abr|execut|desenvolv|implement|fac)|\\bsem (?:encaminhar|emitir|acionar)\\b|^(?:e )?(?:so|somente|apenas) (?:uma )?(?:ideia|pergunta|duvida|analis|consult|opin)");
const RE_DESISTE = new RegExp(INI + "(?:pode )?(?:cancel(?:e|ar)|desist(?:o|a|ir)|deix[ae] (?:isso )?(?:pra|para) la|nao (?:precisa|quero) mais)\\b");
// M-3: a negação vale em qualquer oração da frase. Verbo próprio do encaminhamento nega sozinho; verbo genérico só com ainda/agora/nada/ao D1 ou no fim
//   ("para que o sistema não envie duplicado" é especificação, não negação do pedido)
const ORACAO = "(?:^|[,;:(–—-] ?|\\b(?:mas|porem|so que|entretanto|e) )(?:(?:mas|porem|e|por favor|por enquanto|por ora|ainda|agora|joana|voce|so que),? )*";
const RE_NEGA_MEIO = new RegExp(ORACAO + "(?:nao (?:\\S+ ){0,3}?(?:(?:encaminh|emit|acion|distribu|despach|repass|prossig|prossegu)\\w*|(?:mand|envi|cri|abr|fa[cz]|registr|execut|desenvolv|implement|inici|comec)\\w*(?= ?(?:[.!,;)]|$| (?:ainda|agora|nada|isso|por enquanto|por ora|(?:ao?|para o|pro) d1|(?:a |uma |nenhuma )?(?:ordem|tarefa)))))|(?:ainda |por enquanto |por ora |agora )nao ?(?:[.!)]|$)|nao (?:ainda|agora|por enquanto) ?(?:[.!,)]|$)|nada de (?:encaminhar|emitir|acionar)|(?:so|somente|apenas) (?:encaminhe|emita|acione|mande|envie|comece) (?:\\S+ ){0,3}?(?:depois|quando|apos|se)\\b|(?:espere|aguarde) (?:\\S+ ){0,3}?(?:ok|aval|aprovacao|confirmacao|autorizacao|eu)\\b|(?:deix[ae] (?:isso )?(?:pra|para) la|esquec[ae])\\b)|\\bsem (?:mandar|enviar|criar|abrir) (?:nada|ordem|tarefa|(?:ao?|para o|pro) d1)\\b");
// M-3: infinitivo sem "quero/pode/vamos" é assunto, não pedido; pergunta só é pedido na forma cortês ("Você pode criar…?")
const RE_INFINITIVO = new RegExp(INI + "(?:(?:o )?d1[,:]? )?[a-z]{2,}(?:ar|er|ir)\\b"), RE_CORTES = new RegExp(INI + "(?:(?:eu )?(?:quero|preciso|gostaria|peco|solicito)|(?:voce |vc )?(?:pode|poderia)|vamos)\\b");
const RE_NEGA_D1 = /\bnao (?:\S+ ){0,3}?(?:encaminh|emit|acion|despach)\w*|\bnao (?:\S+ ){0,5}?(?:ao?|para o|pro|com o) d1\b|\b(?:segur|adi|suspend)(?:e|a) (?:\S+ )?(?:ordem|encaminhamento|envio)\b/;
// r3 N-5: negação de DESPACHO em linguagem natural, com ou sem vírgula, sinônimos e locuções. Verbo de despacho genérico (mande, envie, dispare)
//   só nega com alvo de despacho logo depois (ainda, agora, pro D1, a ordem…), para "não envie e-mail duplicado" continuar especificação.
const ALVO = "(?= ?(?:[.!,;)]|$| (?:ainda|agora|nada|isso|tudo|por enquanto|por ora|hoje|ja|(?:ao?|para o|pro|com o|pra) d1|(?:a |essa |esta |nenhuma )?(?:ordem|tarefa|pedido|demanda)|(?:o |esse |este )?(?:pedido|encaminhamento))))";
const RE_NEGA_R3 = new RegExp([
  "\\bnao (?:\\S+ ){0,4}?(?:pass|lev|repass|encaminh|transfer|delegu|deleg)\\w* (?:\\S+ ){0,3}?(?:(?:ao?|para o|pro|pra|com o) d1|(?:a |essa |esta )?(?:ordem|tarefa|demanda)|(?:o |esse |este )?(?:pedido|encaminhamento))\\b",
  "\\bnao (?:\\S+ ){0,3}?(?:mand|envi|dispar|solt|lanc|sub|abr|cri|registr|comec|inici)\\w*" + ALVO,
  "\\b(?:ainda|por enquanto|por ora|por agora|hoje) nao\\b", "\\bnao (?:ainda|agora|hoje|por enquanto|por ora)\\b",
  "\\bnao (?:e|eh|era) (?:\\S+ )?(?:pra|para) (?:\\S+ )?(?:encaminh|mand|envi|pass|acion|emit|dispar|lev|repass|abr|cri|registr)\\w*",
  "\\bnao (?:precisa|quero que|queria que|deve|vai|va|vamos|pode)(?: (?:\\S+ ){0,3}?)(?:encaminh|mand|envi|pass|acion|emit|dispar|lev|repass)\\w*",
  "\\b(?:sem|nada de|evite|evitar) (?:\\S+ )?(?:passar|mandar|enviar|encaminhar|acionar|emitir|disparar|repassar|levar)\\b",
  "\\b(?:segur|segura|segure|segurem|guard[ae]|aguard[ae]|esper[ae]|adi[ae]|suspend[ae]|par[ea]|trav[ae]|congel[ae]|deixe? (?:em )?(?:espera|standby|stand-by|suspenso|parado))\\w* (?:\\S+ ){0,3}?(?:ordem|encaminhamento|envio|despacho|pedido|tarefa|isso|tudo|por enquanto|por ora|ainda|eu (?:confirmar|aprovar|avisar|liberar)|meu (?:ok|aval|sinal)|minha (?:confirmacao|aprovacao|ordem))\\b",
  "\\b(?:so|somente|apenas) (?:registr|anot|guard|salv)[ae]\\b", "\\bdeix[ae] (?:\\S+ )?(?:em |de )?(?:espera|standby|stand-by|suspens[ao]|parad[ao]|pendente|molho)\\b", "\\bdeix[ae] (?:\\S+ )?(?:para|pra) (?:depois|amanha|outra hora|mais tarde)\\b",
].join("|"));
const RE_AVALIA = /\b(?:vale a pena|faz(?:er)? sentido|e possivel|demora|leva quanto|custa|quanto (?:tempo|custa)|ou nao|ou e melhor|o que (?:voce |vc )?acha)\b/, RE_CONSEGUE = new RegExp(INI + "(?:voce |vc )?consegue\\b");
const semRabicho = (f) => f.replace(/,? ?(?:ok|certo|pode ser|ta bom|ta|tudo bem|combinado|por favor|por gentileza|viu)\?$/, "");
const assunto = (f) => { const s = semRabicho(f); return RE_INFINITIVO.test(s) || RE_CONSEGUE.test(s) || (/\?$/.test(s) && (!RE_CORTES.test(s) || RE_AVALIA.test(s))); };
// M-2: a frase INTEIRA tem de ser retomada da execução. "Continue a explicação" não é; "prossiga com o filtro" só se houver esse pedido parado (pendentes)
const RETOMAR = "(?:(?:voce |vc )?(?:pode|podemos|vamos) )?(?:prossig(?:a|am)|prosseguir|continu(?:e|ar)|sig(?:a|amos)|seguir|retom(?:e|ar)|tent(?:e|ar) (?:de novo|novamente))\\b";
const EXECUCAO = "(?: (?:com|em|n?[oa]) ?(?:[oa] )?| )(?:(?:esse|essa|este|esta|meu|minha) )?(?:pedido|encaminhamento|ordem|tarefa|demanda|desenvolvimento|execucao|implementacao|correcao|emissao|acionamento|trabalho)(?: (?:anterior|parad[oa]|pendente|(?:d|n|a)o d1))?| com isso| em frente| adiante";
const JANELA = "(?:(?:eu )?(?:ja )?abri (?:a |uma )?(?:nova )?janela|(?:a )?janela (?:ja )?(?:esta |foi )?aberta)(?: (?:do|para o|com o|pro) d1)?(?: com (?:a|essa|esta) tarefa(?: tsk-[0-9a-z-]+)?)?(?: no escopo)?";
const UNIDADE = `(?:${RETOMAR}(?:${EXECUCAO})?|${JANELA})`, RE_RETOMA = new RegExp(INI + UNIDADE + `(?:(?:, e|,| e)? ${UNIDADE})*(?:,? (?:por favor|por gentileza|joana|agora|entao|ok))*[.!]*$`), RE_RETOMA_OUTRA = new RegExp(INI + RETOMAR + "(.*)$");
// r3 N-1: palavras de CONVERSA. Se alguma frase da mensagem pede explicação, mostra, opinião ou pergunta, a mensagem não retoma ordem nenhuma
const RE_CONVERSA = /\b(?:explic|expliq|mostr|diz(?:er|endo)?\b|dig[ao]\b|fal(?:e|ar|ando|a)\b|cont(?:e|ar|ando)\b|descrev|ensin|esclarec|detalh|resum|duvid|pergunt|entend|opc(?:ao|oes)|exempl|ilustr|apresent|lembr|recapitul|comente|coment|como (?:funciona|fica|e)|o que|por que|porque|qual|quais|quanto|onde|quando eu)/;
const RE_EXPLICA = /\b(?:explic|expliq|resum|analis|respo|convers|exempl|detalh|falando|contando|descrev|compar|sobre|texto|lista|leitura|raciocinio)/;
// o verbo é de ação, mas o que se pede é texto da própria Joana, ou uma pergunta sobre a capacidade dela: não é desenvolvimento
const RE_TEXTO = new RegExp(VERBO + "(?: (?:me|para mim|pra mim))? (?:um|uma|o|a|os|as) (?:\\S+ )?(?:resumo|lista|explicacao|comparativo|comparacao|analise|texto|relato|balanco|sugestao|proposta|previsao)\\b");
const RE_CAPACIDADE = /\b(?:pode|consegue|poderia) (?:encaminhar|mandar|acionar|distribuir|pedir) (?:\S+ )?(?:pedidos|demandas|ordens|mensagens|tarefas|coisas)\b[^.!]*\?/;

/** acao | exclusiva | retomar | desistir | consulta (na dúvida, consulta: nada é encaminhado). pendentes = títulos dos pedidos parados deste protocolo */
export function classificar(texto, { pendentes = [] } = {}) {
  const t = norm(texto); if (!t) return "consulta";
  const frases = t.split(/(?<=[.!?;])\s+|\n+/).map((f) => f.replace(/^[-*•\d.)\s]+/, "").trim()).filter(Boolean), pede = (f) => !assunto(f), desiste = (f) => RE_DESISTE.test(f) && pede(f);
  if (frases.some((f) => RE_NEGADA.test(f) || RE_NEGA_MEIO.test(f) || RE_NEGA_D1.test(f) || RE_NEGA_R3.test(f))) return frases.some(desiste) ? "desistir" : "consulta";
  if (frases.some(desiste)) return "desistir";
  if (frases.some((f) => (RE_ACAO.test(f) || RE_QUERO.test(f)) && pede(f) && !RE_TEXTO.test(f) && !RE_CAPACIDADE.test(f))) return "acao";
  if (frases.some((f) => RE_EXCLUSIVA.test(f) && pede(f))) return "exclusiva";
  const retoma = (f) => { if (RE_RETOMA.test(f)) return true; const x = RE_RETOMA_OUTRA.exec(f)?.[1]; if (x === undefined) return null; return !/\?$/.test(f) && !RE_EXPLICA.test(x) && !/\b(?:quando|se|depois|assim que)\b/.test(x) && pendentes.some((p) => soDoTitulo(x, p)); }, r = frases.map(retoma);
  return r.includes(true) && !r.includes(false) && frases.every((f, k) => r[k] || f.split(" ").length <= 2) && !frases.some((f) => RE_CONVERSA.test(f) || /\?$/.test(f)) ? "retomar" : "consulta";
}

// palavras de assunto (sem as do próprio encaminhamento), para saber se duas frases falam da mesma coisa
const VAZIA = /^(?:orde|taref|pedid|demand|solicit|encamin|emit|acion|registr|receb|trabalh|execut|desenv|comec|inici|joana|agora|ontem|hoje|ainda|sobre|mesm|ness|nest|dess|dest|diss|niss|minut|hora|bahia|central|maestro|estudio|titular|renato|quando|depois|antes|quero|preciso|favor|cri[ea]|mand|envi|foram|esta|segue|atual|outr|ultim|anterior|para|como|mais|pelo|pela|essa|esse|este|isso|isto|fase|com[eo]$|j[au]nela|prossi|continu|abri|voce|tudo|seu$|sua$|ord$|tsk$|prioridade)/;
const palavras = (t) => new Set((norm(t).match(/[a-z]{4,}/g) || []).filter((w) => !VAZIA.test(w)).map((w) => w.slice(0, 6)));
const soDoTitulo = (x, t) => { const T = new Set((norm(t).match(/[a-z]+/g) || []).map((w) => w.slice(0, 6))), X = (norm(x).match(/[a-z]{4,}/g) || []).filter((w) => !/^(?:pedid|taref|ordem|deman|desenv)/.test(w)); return X.length > 0 && !/\b(?:me|a [a-z]+[aei]r)\b/.test(x) && X.every((w) => T.has(w.slice(0, 6))); };
const partilha = (a, b) => { const B = palavras(b); return [...palavras(a)].some((w) => B.has(w)); };
// ---- o que a Joana escreve sobre AÇÃO tem de ter prova
const RE_TAREFA = /\b(?:criei|abri|registrei|encaminhei|repassei)\b|\b(?:tarefa|pedido|demanda|solicitacao)\b[^.!?\n]{0,60}\b(?:foi|esta|ja foi) (?:criad[ao]|abert[ao]|encaminhad[ao]|registrad[ao])\b/;
const RE_ORDEM = /\b(?:emiti|acionei|despachei|disparei|ordenei|enviei|mandei)\b|\bordem\b[^.!?\n]{0,60}\b(?:foi|esta|ja foi) (?:emitida|enviada|acionada|criada|encaminhada)\b|\bo (?:d1|dev ?1|desenvolvedor(?: 1)?) (?:ja )?(?:foi acionado|recebeu|esta (?:trabalhando|executando|desenvolvendo)|comecou|iniciou)\b/;
const RE_FUTURO = /\b(?:vou|irei|estou|vamos) (?:encaminh|emit|acion|repass|despach|mand|envi|cri|abr|registr)\w*/;
const RE_NAO = /\b(?:nao|nenhuma?|nunca|sem|falta|ainda nao)\b/;
const RE_EU = /\b(?:criei|abri|registrei|encaminhei|repassei|emiti|acionei|despachei|disparei|ordenei|enviei|mandei)\b/;
const RE_AGORA = /\besta (?:trabalhando|executando|desenvolvendo)\b/, RE_OUTRA = /\b(?:outr[oa]|anterior|ultim[oa]|atual|em curso)\b|\b\d{1,2}(?:h\d{0,2}|:\d{2}|\/\d{1,2})\b/;
const RE_DESTE = /\b(?:nisso|nisto|disso)\b|\b[nd]?(?:esse|este|essa|esta|seu|sua) (?:pedido|demanda|solicitacao|tarefa|ordem|correcao|ajuste|mudanca)\b|\b[oa] (?:pedido|solicitacao|demanda)\b/;
const RE_CANCELEI = /\b(?:cancelei|desfiz|interrompi|suspendi|encerrei|vou cancelar|estou cancelando)\b|^(?:pronto|certo|ok|feito)?[,!:]? ?cancelad[oa]\b/, RE_CANCELADA = /\b(ordem|pedido|tarefa|demanda|solicitacao|encaminhamento|execucao)\b[^.!?\n]{0,60}\b(?:foi|esta|ficou|fica|sera) (?:cancelad|encerrad|interrompid|suspens)[ao]\b|\b(?:o )?(d1|dev ?1|desenvolvedor(?: 1)?) (?:ja )?(?:parou|foi (?:parado|interrompido))\b/, RE_NAO_CANCELA = /\bnao\b[^.!?\n]{0,25}\b(?:cancel|encerr|interromp|suspend|suspens|desfi|parou|parad)/;
// r3 N-2: afirmação por particípio sem verbo auxiliar ("Pedido encaminhado ao D1.", "Ordem emitida.", "Sim, cancelado.", "Já está com o D1.")
const RE_FEITO_PART = /\b(?:pedido|ordem|tarefa|demanda|solicitacao|encaminhamento)s? (?:ja |tambem |entao )?(?:encaminhad|emitid|enviad|acionad|criad|registrad|repassad|despachad|disparad|aberta?|abert)[ao]s?\b|^(?:sim|pronto|certo|ok|feito|perfeito|isso|tudo certo)?[,!:.]? ?(?:ja )?(?:foi |esta )?(?:encaminhad|emitid|enviad|acionad|repassad|despachad|disparad)[ao]\b|\bja (?:foi|esta|seguiu|chegou) (?:para|pro|pra|com|no|ao) (?:o )?d1\b|\b(?:o )?d1 ja (?:recebeu|pegou|tem|esta com)\b|\b(?:ja )?esta (?:com|nas maos d)o d1\b/;
const RE_CANCELADA_PART = /\b(ordem|pedido|tarefa|demanda|solicitacao|encaminhamento|execucao)s? (?:ja |tambem |entao )?(?:cancelad|encerrad|interrompid|suspens)[ao]s?\b/, RE_CANCELADO_SO = /^(?:sim|pronto|certo|ok|feito|perfeito|isso|tudo certo)?[,!:.]? ?(?:ja )?(?:(?:esta|ficou|foi|fica) )?(?:cancelad|desfeit|interrompid|suspens)[oa]\b/;
// r3 N-2: "o cancelamento foi feito", "fiz o cancelamento" (sem o substantivo do pedido); "Não se preocupe: a ordem foi emitida" (a ressalva não é negação da ação)
const RE_CANCELAMENTO_FEITO = /\bcancelamento\b[^.!?\n]{0,40}\b(?:foi|esta|ficou|ja foi) (?:feito|realizado|efetuado|concluido|registrado|confirmado|processado)\b|\b(?:fiz|realizei|efetuei|registrei|processei|conclui) o cancelamento\b/, RE_RESSALVA = /\bnao (?:se preocupe|precisa (?:se )?preocupar|tem problema|ha problema|esquent[ae])\b/g;
const ABERTAS = ["pendente", "acionada", "recebida", "em_execucao", "impedida"], FIM = ["cancelada", "recusada"];
const semAcento = (t) => String(t).normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase();
/** M-4: a frase diz que algo foi cancelado e o registro não confirma. L = leitura (ver promessas) */
function cancelamentoFalso(s, cod, L) {
  const eu = RE_CANCELEI.test(s), m = RE_CANCELADA.exec(s) || RE_CANCELADA_PART.exec(s) || (RE_CANCELADO_SO.test(s) || RE_CANCELAMENTO_FEITO.test(s) ? [s, undefined, undefined] : null); if ((!eu && !m) || RE_NAO_CANCELA.test(s.replace(RE_RESSALVA, ""))) return false;
  const itens = L.itens || [], aberta = (i) => ABERTAS.includes(i?.ordem?.estado), sit = new Map([...(L.ordens || []), ...itens.map((i) => i.ordem).filter(Boolean)].map((o) => [o.codigo, o.estado]));
  const ords = cod.filter((c) => c.startsWith("ORD-") && sit.has(c)); if (ords.length) return !ords.every((c) => FIM.includes(sit.get(c)) || (!eu && sit.get(c) === "concluida" && /encerrad/.test(s)));
  const tsk = itens.filter((i) => cod.includes(i.tarefa)); if (tsk.length) return !tsk.every((i) => i.estado === "cancelada" && !aberta(i));
  const lidosEst = cod.filter((c) => L.estadosLidos?.has(c)); if (lidosEst.length) return !lidosEst.every((c) => FIM.includes(L.estadosLidos.get(c)) || (!eu && L.estadosLidos.get(c) === "concluida" && /encerrad/.test(s)));   // r3 N-3: vale o estado lido
  if (cod.length && L.comprovados && cod.every((c) => L.comprovados.has(c))) return false;
  const ativa = itens.some(aberta), ordemFim = itens.some((i) => FIM.includes(i.ordem?.estado)), cancelada = itens.some((i) => i.estado === "cancelada" && !aberta(i));
  if (eu) return ativa || !(cancelada || ordemFim);
  if (m[1] === "ordem" || m[2]) return !ordemFim && (ativa || L.classe === "desistir");
  return ativa || (L.classe === "desistir" && !cancelada && !ordemFim);
}
/** A-1: afirmação sem código, com a leitura em mãos. Fato lido na Central fica; ação afirmada para ESTA mensagem sem prova sai */
function sustentada(s, L) {
  const itens = L.itens || [], comOrdem = itens.filter((i) => i.ordem?.acionada_em), W = palavras(s);
  const RO = RE_ORDEM.test(s) || RE_FEITO_PART.test(s);   // r3 N-2: particípio sem auxiliar conta como afirmação de ordem
  if (RE_EU.test(s)) {   // "encaminhei": só na consulta, e só sobre o que este pedido já tem registrado
    const base = RO ? comOrdem : itens.filter((i) => i.tarefa && i.estado !== "cancelada");
    return L.classe !== "acao" && base.some((i) => !W.size || partilha(s, i.titulo)); }
  const D1 = [...(L.ordens || []).filter((o) => o.para === "dev1-claude"), ...itens.map((i) => i.ordem).filter(Boolean)];
  const lido = RE_AGORA.test(s) && L.estadoLido ? D1.some((o) => ["acionada", "recebida", "em_execucao"].includes(o.estado)) : L.temOrdem || (!RO && L.temTarefa);
  if (!lido) return false;
  if (L.classe !== "acao") return RO || !RE_DESTE.test(s) || itens.some((i) => i.tarefa) || !!L.ligadas;
  return !RE_DESTE.test(s) && !partilha(s, L.texto) && (RE_OUTRA.test(s) || W.size > 0);   // num pedido de ação, frase vaga ("o D1 já está trabalhando") soa como resposta ao pedido
}
/** frases que afirmam ou prometem ação sem prova. conhecidos = códigos TSK/ORD já citados na conversa ou lidos; comprovados = os lidos do banco (só estes sustentam uma afirmação); prova = {tarefa, ordem} confirmados NESTA mensagem;
 *  leitura = {classe, texto, itens, ordens, estadoLido, temOrdem, temTarefa, ligadas} lidos antes de responder; sem ela, toda afirmação sem código é tratada como sem prova */
export function promessas(texto, { conhecidos = new Set(), comprovados = conhecidos, prova = {}, leitura = null } = {}) {
  return String(texto).split(/(?<=[.!?])\s+|\n+/).filter((f) => {
    const s = semAcento(f), cod = f.match(/\b(?:ORD-\d{8}-[0-9A-Z]{8}|TSK-\d{8}-[0-9A-Z]{6})\b/g) || [];
    if (cod.some((c) => !conhecidos.has(c))) return true;                      // código que não veio do banco é inventado
    if (cancelamentoFalso(s, cod, { ...leitura, comprovados })) return true;
    if (RE_NAO.test(s.replace(RE_RESSALVA, ""))) return false;
    const t = RE_TAREFA.test(s), o = RE_ORDEM.test(s) || RE_FEITO_PART.test(s), fut = RE_FUTURO.test(s);
    if (!t && !o && !fut) return false;
    if (fut) return !prova.ordem;
    if (o ? prova.ordem : prova.tarefa) return false;
    if (cod.some((c) => comprovados.has(c) && (!o || c.startsWith("ORD-") || (leitura && !RE_EU.test(s))))) return false;
    return !(leitura && sustentada(s, leitura));
  });
}
export const REFAZER_PROMESSA = "A resposta anterior afirmou ou prometeu uma ação (tarefa, ordem, encaminhamento ou cancelamento) que não está confirmada no registro. Refaça dizendo só o que a seção ENCAMINHAMENTOS e o resultado da ferramenta confirmam. Não prometa ação futura.";
/** segunda falha: as frases sem prova saem do texto (o registro determinístico entra depois) */
export function cortarPromessas(texto, opc) {
  const ruins = new Set(promessas(texto, opc)); if (!ruins.size) return texto;
  let t = String(texto); for (const f of ruins) t = t.replace(f, ""); return t.replace(/[ \t]{2,}/g, " ").replace(/\n{3,}/g, "\n\n").trim();
}
/** pedido de confirmação para ação que o titular já pediu (e a delegação já cobre) */
export const RE_PEDE_CONFIRMACAO = /\b(posso|devo|quer que eu|deseja que eu|confirma que|voc[eê] confirma|me autoriza)\b[^.?!\n]{0,80}\b(encaminh|emit|acion|cri|abr|prossegu|registr|seguir)\w*[^.!\n]{0,120}\?|\bop[cç][aã]o a\b[\s\S]{0,300}\bop[cç][aã]o b\b/i;
export const REFAZER_CONFIRMACAO = "O titular já pediu este desenvolvimento e a delegação já cobre o encaminhamento: não peça confirmação nem ofereça opções. Se o pedido diz o que desenvolver, chame encaminhar_desenvolvimento agora. Se falta algo indispensável, diga só o que falta.";

/** r3 N-3: estado de cada código TSK/ORD tal como o BANCO o devolveu nesta resposta (estado operacional, painel, ferramentas, encaminhamentos) */
export function estadosLidos(...fontes) {
  const m = new Map(), RE = /^(?:ORD-\d{8}-[0-9A-Z]{8}|TSK-\d{8}-[0-9A-Z]{6})$/, ver = (x, d = 0) => {
    if (d > 8 || x === null || typeof x !== "object") { if (typeof x === "string" && x.startsWith("{")) { try { ver(JSON.parse(x), d + 1); } catch {} } return; }
    if (Array.isArray(x)) { for (const y of x) ver(y, d + 1); return; }
    if (typeof x.estado === "string") for (const k of ["codigo", "ordem_id", "id", "tarefa"]) if (typeof x[k] === "string" && RE.test(x[k]) && (k !== "tarefa" || !x.codigo && !x.ordem_id)) { m.set(x[k], x.estado); break; }
    for (const v of Object.values(x)) ver(v, d + 1); };
  for (const f of fontes) ver(f); return m;
}
