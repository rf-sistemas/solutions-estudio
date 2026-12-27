// r4 (ORD-20261225-67FH8FQG; parecer D3 8R05NY35, R-1 e R-2): "não" que PROÍBE DESPACHAR x "não" que DESCREVE o produto. Sem rede, sem banco.
// A decisão não sai de palavra solta. Para cada oração da mensagem: (1) o que está negado, suspenso ou condicionado; (2) o objeto: o próprio pedido/ordem/D1
// ou uma coisa do produto (e-mail, cadastro, botão…); (3) quem governa a oração: o titular falando com a Joana, ou um "que/para/quando/se" que
// descreve a funcionalidade, ou um sujeito próprio ("a tela não envia…"). Veto → não encaminha. Dúvida → também não, e a resposta diz por quê.
const NEG = "(?:nao|nunca|jamais|nem|tampouco|(?:em|sob) (?:nenhuma hipotese|hipotese (?:alguma|nenhuma))|de (?:jeito|modo|forma) (?:nenhum|nenhuma|algum|alguma))";
// despacho: verbo que por si só fala de encaminhar; e verbo comum, que só fala disso conforme o objeto
const FORTE = "(?:encaminh|repass|despach|distribu|deleg)[a-z]*|emit(?:a|am|e|ir|i|iu|imos|amos)|acion(?:e|em|a|ar|ou|emos|ando)";
const COMUM = "mand(?:e|em|a|ar|emos)|envi(?:e|em|a|ar|emos)|pass(?:e|em|a|ar|emos)|lev(?:e|em|a|ar)|dispar(?:e|em|a|ar|emos)|solt(?:e|a|ar)|lanc(?:e|a|ar)|sub(?:a|ir)|cham(?:e|a|ar)|abr(?:a|e|ir|amos)|cri(?:e|a|ar|emos)|registr(?:e|a|ar|emos)|comec(?:e|a|ar|emos)|inici(?:e|a|ar|emos)|execut(?:e|a|ar|em)|desenvolv(?:a|e|er)|implement(?:e|a|ar)|fa(?:ca|z|zer|camos)|toqu(?:e|em)|toc(?:a|ar)|mex(?:a|e|er)|avanc(?:e|a|ar)|prossig(?:a|am)|prosseguir|sig(?:a|am)|segu(?:e|ir)|entreg(?:ue|a|ar)|transf(?:ira|ere|erir)";
const VERBO = `(?:${FORTE}|${COMUM})`, INF = `(?:(?:encaminh|repass|despach|deleg|acion|mand|envi|pass|lev|dispar|solt|lanc|cham|cri|registr|comec|inici|execut|implement|avanc|entreg)ar|distribuir|emitir|subir|abrir|desenvolver|fazer|prosseguir|seguir|transferir)`;
const DEV = "(?:d1|dev ?1|desenvolvedor(?: 1)?|dev|time|equipe|maestro|central)", AO_D1 = `(?:ao?|para (?:o |a )?|pro|pra|com o|no|o|a) ?${DEV}\\b`;
const QUANDO = "(?:ainda|agora|hoje|ja|por enquanto|por ora|por agora|neste momento|nesse momento|antes)";
const COISA = "(?:ordem|ordens|tarefa|tarefas|pedido|pedidos|demanda|encaminhamento|envio|despacho|emissao|acionamento|solicitacao|desenvolvimento|execucao)";
const FIM = `(?: ?$| (?:${QUANDO}|por favor|joana|ta|ok|viu|mesmo|sozinha|direto|automaticamente|(?:sem|antes d[eoa]|ate|enquanto) [a-z ]{0,20}?(?:mim|meu|minha|eu|me|comigo)\\b.*)$)`;
// depois do verbo: fim da oração, tempo, "nada/isso/ninguém", o D1, ou o pedido/ordem sem outro qualificativo
const OBJ_DESPACHO = `(?:${FIM}| (?:mais )?${QUANDO}\\b| (?:nada|isso|isto|tudo|ninguem|nenhum|nenhuma)\\b| (?:\\S+ ){0,5}?${AO_D1}| (?:(?:o|a|os|as|esse|essa|este|esta|nenhum|nenhuma|meu|minha|qualquer|outra?) )?${COISA}(?:${FIM}| (?:ainda|agora|hoje|por enquanto|por ora|ate|antes|sem (?:meu|minha|eu))\\b))`;
const NOMINAL = "(?:o |a |esse |essa |este |esta |nenhum |nenhuma |qualquer )?(?:encaminhamento|envio|despacho|emissao|acionamento|disparo)(?: (?:da ordem|do pedido|da tarefa|(?:ao|para o|pro|do) d1|agora|ainda|hoje|automatico))*";
const VAZIAS = "(?:mas|porem|e|so que|entretanto|contudo|todavia|entao|agora|hoje|ainda|tambem|depois|por favor|por gentileza|por enquanto|por ora|por agora|joana|voce|vc|oi|ola|ok|certo|bom|olha|atencao|importante|obs|observacao|so|ja|eu|a gente|nos|de jeito nenhum|em hipotese alguma|no entanto|porque|pois|lembre|lembrando que|lembrando|isso|assim|esta|fica|pode|podem|podemos|vamos|vou|favor|e melhor|melhor|acho melhor|prefiro)";
const SO_VAZIAS = new RegExp(`^(?:${VAZIAS}[ ,:]*)*$`);
// quem governa: um conector que abre descrição da funcionalidade. "quero/peço/prefiro que" é o titular falando, não descrição
const SUBORD = /\b(?:que|quando|quem|onde|cujo|cuja|se|caso|porque|por que|(?<!por )enquanto|como|sempre que|toda vez|qual|quais|quantas?|quantos)\b|\b(?:para|pra|de|ao|a|sem|ate|e|evitar|permita|permitir|deixar?) (?:nao |nunca |jamais )?(?!celular|escolar|particular|popular|lugar|familiar|modular|titular)[a-z]{2,}(?:ar|er|ir|or)\b|\b(?:para|pra)$|\b(?:para|pra) (?:eu|ele|ela|nos|(?:o|a|os|as) \S+) [a-z]+(?:ar|er|ir|or|arem|erem|irem)\b|\bpara (?:o|a|os|as) \S+$/;
const VOLITIVA = /\b(?:quero|queria|prefiro|preciso|peco|pedi|gostaria|melhor|importante|combinado|lembre|lembrando|favor|exijo|reforco)(?: \S+)? (?:que|e|e que)\b/g;
const SUJEITO = /^(?:(?:mas|porem|e|porque|pois|hoje|agora|so que) )*(?:o|a|os|as|ele|ela|eles|elas|esse|essa|esses|essas|este|esta|um|uma|cada|seu|sua|algum|alguma|nosso|nossa)\b/;
const GENTE_S = `(?:(?:o|a|esse|essa) )?(?:pedido|ordem|tarefa|demanda|isso|${DEV})`;
const PEDE_ACAO = /\b(?:desenvolv[ae]|implement[ea]|cri[ea]|constru[ai]|corrij[ae]|corrig[ei]|ajust[ea]|faca|faz|adicion[ea]|inclu[ai]|refator[ea]|melhor[ea]|integr[ea]|alter[ea]|troque|troca|remov[ae]|quero|preciso|pode)\b/;
const RESSALVA_TEMPO = new RegExp(`(?:\\b${QUANDO}\\b|${AO_D1})`);

/** orações da frase, com o conector que as abre: [{t, liga}] ; vírgula, dois-pontos, travessão, parênteses e conjunções coordenativas separam */
function oracoes(f) {
  const l = []; let liga = "", i = 0; const re = /\s*[,;:()–—]+\s*(?:(mas|porem|so que|entretanto|contudo|todavia|no entanto|e)\b ?)?|\s-\s|\s+(mas|porem|so que|entretanto|contudo|todavia|no entanto|e)\s+/g;
  for (const m of f.matchAll(re)) { const t = f.slice(i, m.index).trim(); if (t) l.push({ t, liga }); liga = m[1] || m[2] || ","; i = m.index + m[0].length; }
  const t = f.slice(i).trim(); if (t) l.push({ t, liga }); return l;
}
const MAS = /^(?:mas|porem|so que|entretanto|contudo|todavia|no entanto)$/;
/** quem fala nesta oração: "titular" | "produto" | "duvida". antes = o que vem antes do trecho; herdada = a oração anterior era descrição e esta só a continua */
function governo(antes, herdada, trecho, imperativo) {
  const a = antes.replace(VOLITIVA, " ").trim();
  if (SUBORD.test(a)) {   // "que o sistema não envie": produto. "que mostre o prazo não encaminhe ainda" (sem pontuação): dúvida
    const resto = a.slice(a.search(SUBORD)).split(" ").slice(1), sujeito = resto.length === 0 || /^(?:o|a|os|as|ele|ela|um|uma|nao|ainda|ja|nunca|nenhum|nenhuma|cada)$/.test(resto[0]);
    return imperativo && resto.length >= (sujeito ? 5 : 2) && RESSALVA_TEMPO.test(trecho) || /^sem /.test(trecho) && new RegExp(AO_D1).test(trecho) ? "duvida" : "produto"; }
  if (SO_VAZIAS.test(a)) return !herdada ? "titular" : RESSALVA_TEMPO.test(trecho) ? "titular" : "duvida";
  if (SUJEITO.test(a)) return "produto";
  return PEDE_ACAO.test(a) || imperativo ? "titular" : "duvida";
}
// cada regra: [nome, expressão, só no começo da oração?, imperativo inequívoco?]
const EU_VEJO = "(?:ver|rever|revisar|conferir|validar|aprovar|ler|olhar|checar|avaliar|analisar|confirmar|autorizar|liberar|testar|decidir|pensar|dar uma olhada)", EU_VI = "(?:vir|veja|reveja|revise|revisar|conferir|confira|validar|valide|aprovar|aprove|ler|leia|olhar|olhe|checar|avaliar|avalie|analisar|confirmar|confirme|autorizar|autorize|liberar|libere|avisar|avise|mandar|mande|disser|diga|pedir|der (?:o )?(?:ok|aval|sinal))";
const MEU = "(?:meu|minha) (?:ok|aval|sinal|revisao|aprovacao|confirmacao|autorizacao|liberacao|validacao|conferencia|analise|visto|resposta|decisao|permissao|parecer|de acordo)";
const DECLIT = "(?:(?:me|lhe|o|a|os|as|se|ja|mais|ainda|agora|hoje|nada|nem|sequer|ninguem) )*";
const REGRAS = [
  ["veto", new RegExp(`\\b${NEG} ${DECLIT}(?:(?:e|eh|era) (?:mesmo )?(?:pra|para) (?:ja )?|(?:precisa|deve|devem|vai|vao|va|vamos|pode|podem|podemos|quero|queria|gostaria de|(?:ouse|tente|pense|pensar|pensem)(?: em)?|comece a|autorizo(?: a)?|permito) (?:ja )?)?(${VERBO})(?:-(?:o|a|os|as|lo|la))?(?=${OBJ_DESPACHO})`), false],
  ["veto", new RegExp(`\\b${NEG} (?:quero|queria|gostaria|e|eh|autorizo|permito|deixe|precisa)(?: que| para que| pra que)? (?:\\S+ ){0,3}?(?:v[ao]|chegue|fique|caia|siga|seja|encaminh[ea]\\w*|envi\\w+|mand\\w+|acion\\w+) ?(?:\\S+ ){0,2}?(?:${AO_D1}|(?:encaminhad|enviad|acionad|emitid)[oa]\\b)`), false],
  ["veto", new RegExp(`\\b${NEG} (?:autorizo|quero|libero|permito|aprovo|aprovei|autorizei|liberei)(?: ${NOMINAL}|${FIM}| ${QUANDO}\\b| nada\\b| isso\\b)`), false],
  ["veto", new RegExp(`\\b${NEG} (?:\\S+ )?(?:${AO_D1})`), true],
  ["veto", new RegExp(`^(?:${VAZIAS} )*(?:${QUANDO} ${NEG}|${NEG} (?:ja|${QUANDO})(?: ${QUANDO})?|${NEG})(?: (?:por favor|joana|mesmo|ta|viu))?$`), true],
  ["veto", new RegExp(`\\b(?:sem|nada de|evite|evitar|evita|proibido|proibo|vedado|dispenso) (?:que |o |a |de )?(?:${INF}(?=${OBJ_DESPACHO})|${NOMINAL}(?= ?$| (?:ainda|agora|hoje|por|ao|ate|sem)\\b))`), false],
  ["veto", new RegExp(`\\b(?:${NEG}|sem) (?:envolv|avis|comunic|notific|inclu|consult|cham)\\w* (?:o |a )?${DEV}\\b`), false],
  ["revisao", /\beu (?:te |lhe |ja |mesmo |mesma |e que )?(?:aviso|confirmo|libero|autorizo|decido|mando|encaminho|envio|aciono)\b/, true],
  ["revisao", new RegExp(`\\b(?:${NOMINAL}) (?:so |somente |apenas )(?:com|depois|apos|quando|se|mediante)\\b`), true],
  ["veto", /\b(?:so|somente|apenas) (?:n[ao] |uma? |a |o )?(?:ideia|pergunta|duvida|analis|consult|opini|rascunho|estudo)/, true],
  ["veto", new RegExp(`\\bnada de (?:o )?${DEV}\\b`), true],
  // "isso não deve ir para o D1", "o D1 não deve receber ainda": sujeito é o próprio pedido ou quem executa, com verbo de dever
  ["veto", new RegExp(`(?:${GENTE_S}) ${NEG} (?:deve|pode|vai|va|precisa|e para|era para) (?:\\S+ )?(?:ir|receber|seguir|chegar|sair|comecar|iniciar|fazer|mexer|ser (?:encaminhad|enviad|acionad|emitid|repassad)[oa])(?: (?:isso|nada|${AO_D1}|${QUANDO}|(?:a|o|essa|esse) ${COISA}))*${FIM}`), true],
  ["veto", new RegExp(`\\b(?:nada|ninguem|nenhuma ordem|nenhum (?:encaminhamento|envio)) (?:deve |pode |vai )?(?:ser )?(?:${AO_D1}|(?:encaminhad|enviad|acionad|emitid)[oa]\\b|por enquanto|por ora|agora|ainda)`), true],
  ["veto", new RegExp(`\\b(?:segur(?:a|e|ar)|guard[ae]|adi(?:a|e|ar)|suspend(?:a|e|er)|trav[ae]|congel(?:a|e|ar)|paus(?:a|e|ar)|pare|barre|bloquei[ae]|interrompa|retenha)(?:-[oa])?(?:${FIM}| (?:isso|tudo|ai)\\b| ${QUANDO}\\b| (?:(?:o|a|esse|essa|este|esta|meu|minha) )?${COISA}(?:${FIM}| (?:ate|por|ainda|do d1|para|pra)\\b))`), true],
  ["revisao", new RegExp(`\\b(?:aguard[ae]|aguardar|esper[ae]|esperar)(?:${FIM}| ${QUANDO}\\b| (?:\\S+ ){0,3}?${MEU}| (?:ate |que )?(?:eu|a gente|nos)\\b| um pouco\\b| (?:a|o) (?:minha|meu)\\b)`), true],
  ["veto", new RegExp(`\\bdeix(?:e|a|ar|em)(?: (?:isso|tudo|ele|ela|(?:o|a|esse|essa|este|esta) ${COISA}))? (?:(?:em |de |so |apenas |como )?(?:registrad[oa]|anotad[oa]|salv[oa]|espera|standby|stand-by|suspenso|suspensa|parado|parada|pendente|molho|quieto|quieta|rascunho|aqui)|(?:pra|para) (?:la|depois|amanha|outra hora|outro dia|mais tarde|semana que vem|segunda))${FIM}`), true],
  ["veto", new RegExp(`\\b(?:so|somente|apenas) (?:registr|anot|guard|salv)[ae](?:${FIM}| (?:isso|ai|aqui|(?:o|esse|este) pedido|a ideia|por enquanto|por ora)\\b)|\\besquec[ae](?:${FIM}| isso\\b)`), true],
  ["revisao", new RegExp(`\\b(?:so|somente|apenas) (?:${VERBO})\\b.*\\b(?:depois|quando|apos|se|com|assim que|mediante)\\b|\\b(?:${VERBO}) (?:\\S+ ){0,4}?(?:so|somente|apenas) (?:depois|quando|apos|se|com|assim que|mediante)\\b`), true],
  ["revisao", new RegExp(`\\b(?:so |somente |apenas )?(?:depois (?:que|de)|apos|assim que|quando|se|ate|mediante|antes (?:que|de)|sem(?: que)?|so com|somente com|apenas com|passar? por) (?:a |o )?(?:(?:eu|a gente|nos) (?:\\S+ )?${EU_VI}|${MEU}|mim)${FIM}`), false],
  ["revisao", new RegExp(`\\b(?:quero|queria|preciso|gostaria de|vou|vamos|prefiro|desejo|faco questao de|tenho que|deixa eu|deixe eu|deixe-me|me deix[ae]) (?:\\S+ ){0,2}?${EU_VEJO}\\b.*\\b(?:antes|primeiro|previamente)\\b|\\b(?:antes|primeiro)(?: de (?:tudo|mais nada|qualquer coisa))? (?:eu )?(?:quero|preciso|vou|gostaria de|prefiro) (?:\\S+ )?${EU_VEJO}\\b`), false],
  ["revisao", new RegExp(`\\b(?:me (?:mostr|mand|envi|pass|traga|apresent|consult|pergunt|avis|cham)\\w*|(?:mostr|pergunt|apresent|confirm|consult|combin|fal|valid|revis|alinh)[ae] (?:\\S+ ){0,3}?(?:comigo|pra mim|para mim|eu)|pass[ae]r? por mim|fale comigo)\\b.*\\b(?:antes|primeiro)\\b|\\b(?:antes|primeiro),? (?:me (?:mostr|mand|envi|pass|traga|apresent|consult|pergunt|avis)\\w*|fale comigo|pass[ae] por mim)`), false],
  ["revisao", new RegExp(`\\bantes d[eao] (?:o |a )?(?:${INF}(?=${OBJ_DESPACHO})|(?:encaminhamento|envio|despacho|emissao|acionamento)\\b(?=${FIM}| (?:da ordem|do pedido|ao|para o|pro)\\b))`), false],
  ["revisao", new RegExp(`\\b(?:com|falta|sujeit[oa] a|depende d[eao]|pendente de|aguardando) (?:a |o )?(?:${MEU}|revisao previa|aprovacao previa)(?: (?:antes|previa|primeiro))?${FIM}`), false],
  // rede de segurança: oração dirigida à Joana, com adiamento, "ninguém/nada" ou a primeira pessoa como condição, sem objeto do produto reconhecido
  ["revisao", /^(?:(?:e|mas|porem|so que) )*(?:(?:so|somente|apenas) )?(?:depois|quando|apos|assim que|mediante|enquanto|ate|antes)\b.*\b(?:eu|me|mim|comigo|meu|minha|a gente)\b/, true],
  ["revisao", /^(?:(?:e|mas|porem|so que) )*(?:so|somente|apenas) (?:\S+ ){0,3}?(?:depois|quando|apos|se|com|mediante)\b.*\b(?:eu|mim|comigo|meu|minha|a gente)\b/, true],
  ["revisao", /\b(?:contanto|desde|conforme|exceto se|salvo se|a menos|a nao ser)(?: que)? (?:\S+ )?(?:eu|a gente|minha|meu)\b/, false],
  ["revisao", new RegExp(`^(?:(?:o|a|isso|ele|ela)(?: (?:${COISA}|d1))? )?(?:so|somente|apenas) \\S+ (?:\\S+ ){0,2}?(?:com|depois|apos|quando|se)\\b.*\\b(?:eu|mim|comigo|meu|minha)\\b`), true],
  ["duvida", /\b(?:(?:ainda )?estou (?:\S+ )?(?:pensando|avaliando|decidindo|analisando|em duvida|na duvida|vendo se)|(?:quem )?(?:decide|decido|manda|autoriza|libera)\b.*\b(?:sou eu|eu)$)/, true],
  ["veto", new RegExp(`^(?:e )?que (?:nada|ninguem|nao|nenhum[a]?)\\b.*(?:\\b(?:acionad|encaminhad|enviad|emitid|chamad|avisad)[oa]\\b|\\b${DEV}\\b)`), true],
  ["duvida", new RegExp(`\\b${NEG} (?!(?:funcion|aparec|mostr|carreg|abre\\b|salv|grav|exib|atualiz|respond|exist|tem\\b|esta\\b|ha\\b|consig|consegu|calcul|bate\\b|soma\\b|usa\\b))[a-z]+(?:(?: \\S+){0,3})? (?:ainda|agora|hoje|ja|por enquanto|por ora|por agora|ninguem)\\b`), true],
  ["duvida", new RegExp(`\\b(?:ninguem|nada)\\b.*(?:\\b(?:${DEV}|ainda|agora|por enquanto|por ora)\\b|\\b(?:acionad|encaminhad|enviad|emitid)[oa]\\b)`), true],
  ["duvida", /\b(?:segur|aguard|esper|adi|paus|suspend|congel)(?:a|e|ar|er|o)\b(?! (?:o|a|os|as|um|uma) (?!pedido|ordem|tarefa|envio))/, true],
];
// "Crie uma confirmação antes de enviar": o que se pede é a própria etapa. Com D1/ordem no meio não dá para saber: dúvida; sem isso, é produto
const ETAPA = /\b(?:cri[ea]|criar|adicion[ea]|adicionar|inclu[ai]|incluir|coloqu[ea]|colocar|implement[ea]|implementar|faca|mostr[ea]|exib[ai]|quero|preciso de) (?:\S+ )?(?:um|uma|a|o) (?:\S+ )?(?:confirmacao|etapa|passo|revisao|aviso|alerta|mensagem|validacao|tela|botao|campo|checagem|conferencia|pergunta|resumo|previa)\b/;
const IMPERATIVO = /\b(?:nao|nunca|jamais|nem) (?:\S+ )??(?:encaminhe|emita|acione|despache|repasse|distribua|delegue|mande|envie|passe|leve|dispare|crie|abra|registre|comece|inicie|execute|desenvolva|implemente|faca|chame|toque|mexa|avance|prossiga|siga)m?\b|\b(?:sem|nada de) /;

/** @param frases já normalizadas (sem acento, sem citação). @returns {tipo: "veto"|"revisao"|"duvida", trecho} ou null */
export function vetoDe(frases) {
  let duvida = null;
  for (const bruta of frases) {
    const f = bruta.replace(/[.!?;]+$/, "").trim(); let descricao = false;
    if (/\?$/.test(bruta) && !/,/.test(f) && !PEDE_ACAO.test(f)) continue;   // "por que a ordem não foi encaminhada?" é pergunta
    for (const { t, liga } of oracoes(f)) {
      const herdada = descricao && !MAS.test(liga); let achou = null;
      for (const [tipo, re, inicio] of REGRAS) {
        const m = re.exec(t); if (!m) continue; const antes = t.slice(0, m.index).trim(), trecho = t.slice(m.index);
        if (inicio && !SO_VAZIAS.test(antes.replace(VOLITIVA, " ").trim())) continue;
        let g = governo(antes, herdada, trecho, IMPERATIVO.test(trecho));
        if (g === "titular" && tipo === "revisao" && !inicio && ETAPA.test(antes + " " + trecho)) g = RESSALVA_TEMPO.test(trecho.replace(/^antes/, "")) || new RegExp(`\\b${COISA}\\b`).test(trecho) || /\b(?:eu|mim|meu|minha)\b/.test(trecho) ? "duvida" : "produto";
        if (g === "titular" && tipo !== "duvida" && !INDICATIVO.test(trecho)) { achou = tipo; break; } if (g !== "produto") duvida ??= { tipo: "duvida", trecho: t };
      }
      if (achou) return { tipo: achou, trecho: t };
      const semEu = t.replace(VOLITIVA, " "); descricao = SUBORD.test(semEu) || (herdada && !PEDE_ACAO.test(t.split(" ")[0]));
    }
  }
  return duvida;
}
/** "não envia o pedido" (indicativo, sem tempo nem D1) tanto pode ser defeito da tela quanto recado informal: não é veto certo */
const INDICATIVO = new RegExp(`\\b${NEG} (?:encaminha|emite|aciona|manda|envia|passa|leva|dispara|abre|cria|registra|executa|entrega|chama) (?:(?:o|a|os|as) )?${COISA}\\b(?! (?:ainda|agora|hoje|por))`);
/** o motivo dito ao titular, com o trecho que pesou */
export const motivoDoVeto = (v) => { const c = `"${v.trecho.replace(/"/g, "").slice(0, 90)}"`; return v.tipo === "veto" ? `a sua mensagem pede para não encaminhar agora (${c}). Quando quiser, peça de novo sem essa ressalva`
  : v.tipo === "revisao" ? `a sua mensagem pede revisão ou confirmação sua antes do envio (${c}). Depois de revisar, peça o encaminhamento`
  : `não ficou claro se o trecho ${c} descreve o que desenvolver ou pede para não encaminhar; na dúvida, nada foi enviado. Diga "encaminhe ao D1" junto com o pedido, sem o trecho, ou explique melhor`; };
