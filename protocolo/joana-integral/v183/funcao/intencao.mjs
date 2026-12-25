// v1.8.3 (D1, 25/12/2026, ORD-20261225-6D2A7B4S): separa CONSULTA de AÇÃO e impede a Joana de afirmar ação não confirmada. Sem rede, sem banco.
// É só o PRIMEIRO portão: "acao" apenas oferece a ferramenta ao modelo; quem confere identidade, projeto, janela e escopo é o banco.
const norm = (t) => String(t ?? "").normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase().replace(/["“«][^"”»]{0,600}["”»]/g, " ").replace(/^\s*>.*$/gm, " ").replace(/[ \t]+/g, " ").trim();
const INI = "^(?:(?:oi|ola|bom dia|boa tarde|boa noite|joana|por favor|por gentileza|entao|agora|tambem|ok|certo|e|mas)[,!:]? ?)*";
const PEDE = "(?:(?:eu )?(?:quero|preciso|gostaria|peco|solicito)(?: que)?(?: (?:voce|vc|o d1|o dev ?1|o desenvolvedor(?: 1)?|a equipe|o time))? |(?:voce |vc )?(?:pode|poderia|consegue|vamos) |(?:o )?d1[,:]? )?";
const VERBO = "(?:desenvolv(?:a|er)|implement(?:e|ar)|cri(?:e|ar)|constru(?:a|ir)|corrij(?:a)|corrigir|ajust(?:e|ar)|program(?:e|ar)|fa(?:ca|zer)|adicion(?:e|ar)|inclu(?:a|ir)|refator(?:e|ar)|melhor(?:e|ar)|integr(?:e|ar)|alter(?:e|ar)|troqu?(?:e|ar)|remov(?:a|er)|encaminh(?:e|ar)|mand(?:e|ar)|pec(?:a)|pedir|acion(?:e|ar)|distribu(?:a|ir))";
const COISA = "(?:tela|botao|relatorio|funcao|funcionalidade|ajuste|correcao|integracao|melhoria|modulo|campo|filtro|painel|rotina|teste|api|aviso)";
const RE_ACAO = new RegExp(INI + PEDE + VERBO + "\\b(?: \\S+){2,}"), RE_QUERO = new RegExp(INI + "(?:eu )?(?:quero|preciso de|gostaria de|solicito) (?:um|uma|o|a|que tenha) (?:nov[oa] )?" + COISA + "\\b(?: \\S+){1,}");
const RE_EXCLUSIVA = new RegExp(INI + PEDE + "(?:implant(?:e|ar)|publi(?:que|car)|mescl(?:e|ar)|fa(?:ca|zer) (?:o )?(?:deploy|merge)|contrat(?:e|ar)|compr(?:e|ar)|pag(?:ue|ar)|aprov(?:e|ar)|autoriz(?:e|ar)|liber(?:e|ar)|apag(?:ue|ar)|abr(?:a|ir) (?:a |uma )?janela|aument(?:e|ar) o (?:teto|saldo)|coloqu(?:e|ar) em producao|sub(?:a|ir) (?:para|em) producao)\\b");
const RE_NEGADA = new RegExp(INI + "(?:ainda )?nao (?:encaminh|emit|acion|mand|envi|cri|abr|execut|desenvolv|implement|fac)|\\bsem (?:encaminhar|emitir|acionar)\\b|^(?:e )?(?:so|somente|apenas) (?:uma )?(?:ideia|pergunta|duvida|analis|consult|opin)");
const RE_DESISTE = new RegExp(INI + "(?:pode )?(?:cancel(?:e|ar)|desist(?:o|a|ir)|deix[ae] (?:isso )?(?:pra|para) la|nao (?:precisa|quero) mais)\\b");
const RE_RETOMA = new RegExp(INI + "(?:pode )?(?:prossig|prossegu|continu(?:e|ar)|sig(?:a|amos)\\b|seguir\\b|retom(?:e|ar)|tent(?:e|ar) de novo|(?:ja )?abri (?:a |uma )?janela|(?:a )?janela (?:esta |foi )?aberta)");
// o verbo é de ação, mas o que se pede é texto da própria Joana, ou uma pergunta sobre a capacidade dela: não é desenvolvimento
const RE_TEXTO = new RegExp(VERBO + "(?: (?:me|para mim|pra mim))? (?:um|uma|o|a|os|as) (?:\\S+ )?(?:resumo|lista|explicacao|comparativo|comparacao|analise|texto|relato|balanco|sugestao|proposta|previsao)\\b");
const RE_CAPACIDADE = /\b(?:pode|consegue|poderia) (?:encaminhar|mandar|acionar|distribuir|pedir) (?:\S+ )?(?:pedidos|demandas|ordens|mensagens|tarefas|coisas)\b[^.!]*\?/;

/** acao | exclusiva | retomar | desistir | consulta (na dúvida, consulta: nada é encaminhado) */
export function classificar(texto) {
  const t = norm(texto); if (!t) return "consulta";
  const frases = t.split(/(?<=[.!?;])\s+|\n+/).map((f) => f.replace(/^[-*•\d.)\s]+/, "").trim()).filter(Boolean);
  if (frases.some((f) => RE_NEGADA.test(f))) return frases.some((f) => RE_DESISTE.test(f)) ? "desistir" : "consulta";
  if (frases.some((f) => RE_DESISTE.test(f))) return "desistir";
  if (frases.some((f) => (RE_ACAO.test(f) || RE_QUERO.test(f)) && !RE_TEXTO.test(f) && !RE_CAPACIDADE.test(f))) return "acao";
  if (frases.some((f) => RE_EXCLUSIVA.test(f))) return "exclusiva";
  return frases.some((f) => RE_RETOMA.test(f)) ? "retomar" : "consulta";
}

// ---- o que a Joana escreve sobre AÇÃO tem de ter prova
const RE_TAREFA = /\b(?:criei|abri|registrei|encaminhei|repassei)\b|\b(?:tarefa|pedido|demanda|solicitacao)\b[^.!?\n]{0,60}\b(?:foi|esta|ja foi) (?:criad[ao]|abert[ao]|encaminhad[ao]|registrad[ao])\b/;
const RE_ORDEM = /\b(?:emiti|acionei|despachei|disparei|ordenei|enviei|mandei)\b|\bordem\b[^.!?\n]{0,60}\b(?:foi|esta|ja foi) (?:emitida|enviada|acionada|criada|encaminhada)\b|\bo (?:d1|dev ?1|desenvolvedor(?: 1)?) (?:ja )?(?:foi acionado|recebeu|esta (?:trabalhando|executando|desenvolvendo)|comecou|iniciou)\b/;
const RE_FUTURO = /\b(?:vou|irei|estou|vamos) (?:encaminh|emit|acion|repass|despach|mand|envi|cri|abr|registr)\w*/;
const RE_NAO = /\b(?:nao|nenhuma?|nunca|sem|falta|ainda nao)\b/;
const semAcento = (t) => String(t).normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase();
/** frases que afirmam ou prometem ação sem prova. conhecidos = códigos TSK/ORD já citados na conversa ou lidos; comprovados = os lidos do banco (só estes sustentam uma afirmação); prova = {tarefa, ordem} confirmados NESTA mensagem */
export function promessas(texto, { conhecidos = new Set(), comprovados = conhecidos, prova = {} } = {}) {
  return String(texto).split(/(?<=[.!?])\s+|\n+/).filter((f) => {
    const s = semAcento(f), cod = f.match(/\b(?:ORD-\d{8}-[0-9A-Z]{8}|TSK-\d{8}-[0-9A-Z]{6})\b/g) || [];
    if (cod.some((c) => !conhecidos.has(c))) return true;                      // código que não veio do banco é inventado
    if (RE_NAO.test(s)) return false;
    const t = RE_TAREFA.test(s), o = RE_ORDEM.test(s), fut = RE_FUTURO.test(s);
    if (!t && !o && !fut) return false;
    if (o || fut) return !(prova.ordem || (!fut && cod.some((c) => c.startsWith("ORD-") && comprovados.has(c))));
    return !(prova.tarefa || cod.some((c) => comprovados.has(c)));
  });
}
export const REFAZER_PROMESSA = "A resposta anterior afirmou ou prometeu uma ação (tarefa, ordem ou encaminhamento) que não está confirmada no registro. Refaça dizendo só o que a seção ENCAMINHAMENTOS e o resultado da ferramenta confirmam. Não prometa ação futura.";
/** segunda falha: as frases sem prova saem do texto (o registro determinístico entra depois) */
export function cortarPromessas(texto, opc) {
  const ruins = new Set(promessas(texto, opc)); if (!ruins.size) return texto;
  let t = String(texto); for (const f of ruins) t = t.replace(f, ""); return t.replace(/[ \t]{2,}/g, " ").replace(/\n{3,}/g, "\n\n").trim();
}
/** pedido de confirmação para ação que o titular já pediu (e a delegação já cobre) */
export const RE_PEDE_CONFIRMACAO = /\b(posso|devo|quer que eu|deseja que eu|confirma que|voc[eê] confirma|me autoriza)\b[^.?!\n]{0,80}\b(encaminh|emit|acion|cri|abr|prossegu|registr|seguir)\w*[^.!\n]{0,120}\?|\bop[cç][aã]o a\b[\s\S]{0,300}\bop[cç][aã]o b\b/i;
export const REFAZER_CONFIRMACAO = "O titular já pediu este desenvolvimento e a delegação já cobre o encaminhamento: não peça confirmação nem ofereça opções. Se o pedido diz o que desenvolver, chame encaminhar_desenvolvimento agora. Se falta algo indispensável, diga só o que falta.";
