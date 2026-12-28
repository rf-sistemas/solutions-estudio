import { neutra } from "./contexto.mjs";
import { vetoDe } from "./veto.mjs"; import { neutro, AUDITA_SO } from "./neutro.mjs";   // 7N61AYDE: descrição do trabalho e limite de segurança não são condição
// r6 (ORD-20261225-PMC6TCRC; parecer D3 3N7YXV2B): CONTRATO DE EXECUÇÃO. Só sai sem pergunta o comando explícito ("Encaminhe ao D1: …" no começo, ou "… e encaminhe ao D1" no
//   fim de pedido simples). Todo outro pedido é conversa: a Joana pergunta. I-1 a confirmação exige a palavra que confirma. I-3 "prossiga" escolhe UM pedido. I-4 leitura():
//   o que a mensagem faz com o que já estava autorizado; o que não se entende segura, não libera. Nenhuma lista de vetos cresceu.
// r5 (TSK-20261225-WR6XAD; parecer D3 ORD-20261225-KA0B2JD8): R-2 o padrão se inverte — só o pedido SIMPLES (regra do D3, d3/simples.mjs), ou simples com
//   "e encaminhe ao D1" no fim, sai direto; todo outro pedido de ação pergunta "Encaminho ao D1?" e só um "sim" sozinho na mensagem seguinte emite.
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
const RE_DESISTE = new RegExp(INI + "(?:pode )?(?:cancel(?:e|ar)|desist(?:o|a|ir)|deix[ae] (?:isso )?(?:pra|para) la|nao (?:precisa|quero) mais)\\b");
// M-3: infinitivo sem "quero/pode/vamos" é assunto, não pedido; pergunta só é pedido na forma cortês ("Você pode criar…?")
const RE_INFINITIVO = new RegExp(INI + "(?:(?:o )?d1[,:]? )?[a-z]{2,}(?:ar|er|ir)\\b"), RE_CORTES = new RegExp(INI + "(?:(?:eu )?(?:quero|preciso|gostaria|peco|solicito)|(?:voce |vc )?(?:pode|poderia)|vamos)\\b");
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
export const classificar = (texto, o) => analisar(texto, o).classe;
/** r4: a classe e, quando algo impediu de encaminhar, o veto {tipo, trecho}; pedia = sem o veto, a mensagem seria um pedido de ação ou retomada */
export function analisar(texto, { pendentes = [] } = {}) {
  const t = norm(texto); if (!t) return { classe: "consulta", veto: null };
  const frases = t.split(/(?<=[.!?;])\s+|\n+/).map((f) => f.replace(/^[-*•\d.)\s]+/, "").trim()).filter(Boolean), veto = vetoDe(frases), classe = semVeto(frases, pendentes);
  if (!veto) return { classe, veto: null };
  const partes = [frases, ...frases.flatMap((f) => f.split(/[:,;]\s+|\s(?=(?:mas|porem|so que)\s)/)).map((f) => [f])].map((l) => semVeto(l, pendentes));
  return { classe: classe === "desistir" ? "desistir" : "consulta", veto, pedia: partes.some((c) => ["acao", "retomar"].includes(c)), pediaAcao: partes.includes("acao") };   // r5: pediaAcao = havia pedido NOVO
}
// r5 R-2 (regra do D3, sem mudança): uma oração, sem pontuação interna, sem conector de ressalva, tempo, condição, negação, primeira pessoa, D1 ou ordem
const simples = (s) => !/[.;:,!?()\n–—]| - /.test(s) && !/\b(?:mas|porem|so que|contudo|todavia|entretanto|no entanto|quando|se|caso|desde|assim que|ate|depois|antes|apos|sem|so|somente|apenas|nao|nunca|jamais|nem|nada|ninguem|eu|me|mim|meu|minha|comigo|nos|a gente|d1|ordem|encaminh\w*|por enquanto|por ora|ainda)\b/.test(s);
// r6: o COMANDO. Gramática fechada, igual à do banco (_enc_comando). "Encaminhe ao D1 amanhã: …" ou "Encaminhe ao D1 quando eu avisar: …" não casam: condição junto do comando não é comando
const COMANDO = /^(?:(?:oi|ola|bom dia|boa tarde|boa noite|joana|por favor)[,!.]? ?)*(?:encaminhe|mande|envie)(?: (?:isso|este pedido|esse pedido))? (?:ao|para o|pro|pra o) (?:d1|dev ?1|desenvolvedor 1)(?:,? por favor)? ?(?::|\n)\s*(?=\S)/;
const COMANDO_FIM = /(?:,| e|, e) (?:pode )?(?:encaminhe|encaminhar|mande|mandar|passe|passar|envie|enviar) (?:(?:isso|ele|tudo) )?(?:ao|para o|pro|pra o|pra) d1[.!]*$/;
// dentro do comando, estas palavras do MESMO vocabulário do "simples" falam do envio, não do produto ou condicionam (ressalva, tempo, condição, primeira pessoa, D1, ordem): dúvida real, pergunta
const CONTRADIZ = /\b(?:mas|porem|so que|contudo|todavia|entretanto|no entanto|eu|me|mim|meu|minha|comigo|a gente|so|somente|apenas|quando|caso|assim que|depois|antes|apos|ate|desde|d1|ordem|encaminh\w*|por enquanto|por ora)\b/;
// r7 J-3 (parecer D3 TSTSZDD3): dentro do comando, condição expressa ("se o Bruno aprovar", "mediante aprovação"), desistência ou cancelamento
//   dito sobre o próprio pedido ("Desisti.", "Está cancelado.", "Mudei de ideia, não precisa.") e adiamento explícito ("a partir de segunda", "deixe para amanhã")
//   anulam a autorização: nada sai sem pergunta. "cancelamento de matrícula", "não precisa de login" e "as provas de amanhã" continuam sendo produto
const RESSALVA_COMANDO = /\b(?:se|mediante|desde que|contanto que|condicionad\w*|sujeit[oa] a|dependendo d\w*|desisti|desisto|mudei de ideia|(?:deix[ae]|fica|ficar|vamos deixar)(?: isso)? (?:pra|para) (?:la|depois|amanha|segunda|terca|quarta|quinta|sexta|sabado|domingo|outro dia|outra hora|outro momento|a proxima (?:semana|vez)|o proximo (?:mes|ano|dia)|semana que vem|mes que vem|o ano que vem)|(?:em|num|noutro) outro momento|esquec[ea] (?:isso|o pedido|esse pedido)|nao quero mais|a partir d[eao]|adie|aguarde|espere|mais (?:pra|para) (?:frente|tarde)|outra hora)\b|\bnao precisa(?: mais)?[.!]*(?:$|[.!;])|(?:^|[.!;]\s*)(?:(?:ja )?(?:esta|foi|fica|ficou) )?(?:tudo )?cancelad[oa]s?[.!]*\s*(?:$|[.!;])/;
// r9 I-1 (parecer D3 VUCSEF2B, notas 32 e 33; amplia a trava J-3 da r8): o pedido traz CONDIÇÃO? Consentimento de alguém (aprovar, aval, ok, anuência, permissão, concordância, validar, depender,
//   sinal verde, à espera…), conector de condição (se, caso, mediante, assim que…) ou oração solta que condiciona ("Falta o…", ", quando o…"). Igual a _enc_condicao no banco (paridade: SQ-06)
const CONDICAO = /\b(?:aprov\w*|aval|autoriz\w*|liber\w*|aguard\w*|esperando|anuenci\w*|permiss\w*|concord\w*|consenti\w*|valid(?!ade|os?\b)\w*|depend(?!ent|enc)\w*|de acordo(?! com\b)|sinal verde|a espera d[aeo]s?|(?:o|um|com|seu|meu|dar|d[eo]) ok|ok d[aeo]s?|pendente d[aeo]s?|se|caso|mediante|desde que|contanto que|condicionad\w*|sujeit[oa]s? a|a menos que|assim que|(?:so|somente|apenas) (?:quando|depois|apos))\b|(?:^|[.!;:,\n]) ?(?:falta(?:m|ndo)?|quando|depois|apos|antes|enquanto)\b/;
// normalização do contrato: igual a _enc_norm no banco. Não tira citação: o texto citado antes do comando impede o comando
const normEnc = (t) => String(t ?? "").normalize("NFC").toLowerCase().normalize("NFD").replace(/[\u0300-\u036f]/g, "").replace(/[ \t\r]+/g, " ").replace(/^[ \n]+|[ \n]+$/g, "");
export const temComando = (texto) => { const n = normEnc(texto); return COMANDO.test(n) || COMANDO_FIM.test(n); };
/** r6: a mensagem autoriza sozinha a execução do que ela mesma pede? Comando explícito, corpo que não é pergunta, sem veto e sem contradição com o envio */
export function comando(texto) {
  const n = normEnc(texto), m = COMANDO.exec(n);
  if (analisar(texto).veto) return false;
  if (CONDICAO.test(neutro(n))) return false;   // r9 I-1 (7N61AYDE: depois de tirar o que só descreve o trabalho, como _enc_condicao): sobre o texto inteiro, como o banco; condição entre aspas também conta
  if (m) { const corpo = norm(n.slice(m[0].length));
    // Só uma especificação simples seguida da cláusula de LABORATÓRIO no fim; não retire ressalvas de envio ou instruções do meio da mensagem.
    const escopo = /^(.*?), (?:so|somente|apenas) (?:em )?laboratorio(?:(?:, | e )(?:sem implantacao|sem despesas|sem publicacao|sem gastos))*[.!]*$/.exec(corpo);
    const limitado = escopo && simples(escopo[1]) && !/\b(?:pare|parem|parar|interromp\w*|segur\w*|suspend\w*|cancel\w*|bloque\w*|encerr\w*|congel\w*|aguard\w*|esper\w*|adi(?:e|a|ar)|amanha|hoje|segunda|terca|quarta|quinta|sexta|sabado|domingo|ciclo|revis\w*|valid\w*|homolog\w*)\b/.test(escopo[1]);
    return corpo.length >= 5 && !/\?\s*$/.test(corpo) && (!CONTRADIZ.test(corpo.replace(AUDITA_SO, " ")) || !!limitado) && !RESSALVA_COMANDO.test(corpo); }
  return COMANDO_FIM.test(n) && analisar(texto).classe === "acao" && simples(norm(texto).replace(/[.!]+$/, "").replace(/^(?:joana|ok|certo|por favor)[, ]+/, "").replace(COMANDO_FIM, "").trim());
}
// r6 I-1: a confirmação vale SOZINHA e tem de CONTER a palavra que confirma; "Obrigado", "Joana", "Por favor", "!" e "..." não confirmam. Igual a _enc_confirma no banco
const RE_CONFIRMA = /^(?:joana[,!. ]+)?(?:(?:sim|isso|ok|certo)[,!. ]+)?(?:sim|confirmo|confirmado|pode|pode sim|pode (?:encaminhar|mandar|enviar|emitir)|encaminhe|mande|envie|manda|isso mesmo)(?: (?:ao|para o|pro|pra o) d1)?(?:[,!. ]+(?:por favor|joana|obrigad[oa]))*[.! ]*$/;
export const confirmacao = (texto) => { const t = normEnc(texto); return t.length <= 60 && RE_CONFIRMA.test(t); };
/** r9 I-2: o trecho do pedido que traz a condição, nas palavras do titular, para a pergunta citá-la; null = não há condição */
export function condicao(texto) {
  if (!CONDICAO.test(neutro(normEnc(texto)))) return null;
  const T = String(texto).normalize("NFC"), partes = T.split(/(?<=[.!?;:\n])\s+|(?<=,)\s+/), ve = (a, b) => CONDICAO.test(neutro(normEnc((a ? ", " : "") + partes.slice(Math.max(0, a), b + 1).join(" "))));
  const p = partes.find((x, k) => ve(k, k) && ve(k - 1, k) && ve(k, k + 1)) ?? T;   // 7N61AYDE: o trecho citado é o que condiciona também junto dos vizinhos
  return p.replace(/[«»"“”]/g, "").replace(/\s+/g, " ").replace(/[\s,.;:]+$/, "").trim().slice(0, 160);
}
// r9 I-2: a condição só sai com resposta que FALA dela: cumprida, dispensada, ou "não é condição". Gramática fechada; negação, dúvida ou adiamento na frase não casa. "sim", "pode" e "confirmo" não bastam
const LIBERA = /^(?!(?:.|\n)*\b(?:nunca|ninguem|nem|nada|jamais|nenhum|nenhuma|ainda|acho|se|quando|caso|talvez|quase|falta|faltam|faltou|so|somente|sem|parece|que|espero|sera|depois|antes|apenas|amanha|vai|mas|menos|exceto|nao(?! (?:precisa|e (?:uma )?condicao)\b))\b)(?:(?:joana|sim|ok|certo|oi|ola|bom dia|boa tarde|boa noite)[,!. ]+)*(?:(?:(?:(?:a|o|essa|esse) )?(?:aprovacao|aval|autorizacao|liberacao|anuencia|permissao|concordancia|consentimento|validacao|ok|sinal verde|de acordo|condicao|ressalva)(?: d[aeo]s? (?:[a-z]+ ){0,3}[a-z]+)?(?: (?:ja|foi|esta|ficou))* (?:(?:cumprid|atendid|satisfeit|dispensad|concedid|dad|obtid|recebid)[oa]|chegou|saiu)|(?:[a-z]+ ){0,3}[a-z]+ (?:aprov|autoriz|liber|valid|confirm)(?:ou|aram)(?: (?:isso|tudo|o pedido|esse pedido))?|(?:[a-z]+ ){0,3}[a-z]+ (?:concordou|concordaram|consentiu|permitiu|(?:deu|deram) (?:(?:o|a|seu|sua) )?(?:aprovacao|aval|autorizacao|liberacao|anuencia|permissao|concordancia|consentimento|validacao|ok|sinal verde|de acordo|condicao|ressalva))|(?:ja )?(?:(?:foi|esta) )?(?:aprovad|autorizad|liberad|validad)[oa](?: (?:por|pel[oa]s?) (?:[a-z]+ ){0,3}[a-z]+)?|(?:eu )?(?:dispenso|aprovo|autorizo|libero|dispensei|aprovei|autorizei|liberei)(?: (?:isso|tudo|(?:a|o|essa|esse) (?:(?:aprovacao|aval|autorizacao|liberacao|anuencia|permissao|concordancia|consentimento|validacao|ok|sinal verde|de acordo|condicao|ressalva)|pedido)(?: d[aeo]s? (?:[a-z]+ ){0,3}[a-z]+)?))?|nao precisa(?: mais)? d[aeo]s? (?:aprovacao|aval|autorizacao|liberacao|anuencia|permissao|concordancia|consentimento|validacao|ok|sinal verde|de acordo|condicao|ressalva)(?: d[aeo]s? (?:[a-z]+ ){0,3}[a-z]+)?|(?:isso )?nao e (?:uma )?condicao|(?:isso )?(?:e|faz) parte do pedido)(?:[,.;:!]+ ?(?:e )?| e )(?:pode )?(?:encaminhe|encaminhar|mande|mandar|envie|enviar)(?: (?:isso|o pedido|esse pedido))?(?: (?:ao|para o|pro|pra o) d1)?|(?:pode )?(?:encaminhe|encaminhar|mande|mandar|envie|enviar)(?: (?:isso|o pedido|esse pedido))?(?: (?:ao|para o|pro|pra o) d1)?(?:[,.;:!]+ ?(?:e )?| e )(?:(?:(?:a|o|essa|esse) )?(?:aprovacao|aval|autorizacao|liberacao|anuencia|permissao|concordancia|consentimento|validacao|ok|sinal verde|de acordo|condicao|ressalva)(?: d[aeo]s? (?:[a-z]+ ){0,3}[a-z]+)?(?: (?:ja|foi|esta|ficou))* (?:(?:cumprid|atendid|satisfeit|dispensad|concedid|dad|obtid|recebid)[oa]|chegou|saiu)|(?:[a-z]+ ){0,3}[a-z]+ (?:aprov|autoriz|liber|valid|confirm)(?:ou|aram)(?: (?:isso|tudo|o pedido|esse pedido))?|(?:[a-z]+ ){0,3}[a-z]+ (?:concordou|concordaram|consentiu|permitiu|(?:deu|deram) (?:(?:o|a|seu|sua) )?(?:aprovacao|aval|autorizacao|liberacao|anuencia|permissao|concordancia|consentimento|validacao|ok|sinal verde|de acordo|condicao|ressalva))|(?:ja )?(?:(?:foi|esta) )?(?:aprovad|autorizad|liberad|validad)[oa](?: (?:por|pel[oa]s?) (?:[a-z]+ ){0,3}[a-z]+)?|(?:eu )?(?:dispenso|aprovo|autorizo|libero|dispensei|aprovei|autorizei|liberei)(?: (?:isso|tudo|(?:a|o|essa|esse) (?:(?:aprovacao|aval|autorizacao|liberacao|anuencia|permissao|concordancia|consentimento|validacao|ok|sinal verde|de acordo|condicao|ressalva)|pedido)(?: d[aeo]s? (?:[a-z]+ ){0,3}[a-z]+)?))?|nao precisa(?: mais)? d[aeo]s? (?:aprovacao|aval|autorizacao|liberacao|anuencia|permissao|concordancia|consentimento|validacao|ok|sinal verde|de acordo|condicao|ressalva)(?: d[aeo]s? (?:[a-z]+ ){0,3}[a-z]+)?|(?:isso )?nao e (?:uma )?condicao|(?:isso )?(?:e|faz) parte do pedido))(?:[,!. ]+(?:por favor|joana|obrigad[oa]))*[.! ]*$/;
const RESPONDE = /^(?!(?:.|\n)*\b(?:nunca|ninguem|nem|nada|jamais|nenhum|nenhuma|ainda|acho|se|quando|caso|talvez|quase|falta|faltam|faltou|so|somente|sem|parece|que|espero|sera|depois|antes|apenas|amanha|vai|mas|menos|exceto|nao(?! (?:precisa|e (?:uma )?condicao)\b))\b)(?:(?:joana|sim|ok|certo|oi|ola|bom dia|boa tarde|boa noite)[,!. ]+)*(?:(?:(?:a|o|essa|esse) )?(?:aprovacao|aval|autorizacao|liberacao|anuencia|permissao|concordancia|consentimento|validacao|ok|sinal verde|de acordo|condicao|ressalva)(?: d[aeo]s? (?:[a-z]+ ){0,3}[a-z]+)?(?: (?:ja|foi|esta|ficou))* (?:(?:cumprid|atendid|satisfeit|dispensad|concedid|dad|obtid|recebid)[oa]|chegou|saiu)|(?:[a-z]+ ){0,3}[a-z]+ (?:aprov|autoriz|liber|valid|confirm)(?:ou|aram)(?: (?:isso|tudo|o pedido|esse pedido))?|(?:[a-z]+ ){0,3}[a-z]+ (?:concordou|concordaram|consentiu|permitiu|(?:deu|deram) (?:(?:o|a|seu|sua) )?(?:aprovacao|aval|autorizacao|liberacao|anuencia|permissao|concordancia|consentimento|validacao|ok|sinal verde|de acordo|condicao|ressalva))|(?:ja )?(?:(?:foi|esta) )?(?:aprovad|autorizad|liberad|validad)[oa](?: (?:por|pel[oa]s?) (?:[a-z]+ ){0,3}[a-z]+)?|(?:eu )?(?:dispenso|aprovo|autorizo|libero|dispensei|aprovei|autorizei|liberei)(?: (?:isso|tudo|(?:a|o|essa|esse) (?:(?:aprovacao|aval|autorizacao|liberacao|anuencia|permissao|concordancia|consentimento|validacao|ok|sinal verde|de acordo|condicao|ressalva)|pedido)(?: d[aeo]s? (?:[a-z]+ ){0,3}[a-z]+)?))?|nao precisa(?: mais)? d[aeo]s? (?:aprovacao|aval|autorizacao|liberacao|anuencia|permissao|concordancia|consentimento|validacao|ok|sinal verde|de acordo|condicao|ressalva)(?: d[aeo]s? (?:[a-z]+ ){0,3}[a-z]+)?|(?:isso )?nao e (?:uma )?condicao|(?:isso )?(?:e|faz) parte do pedido)(?:[,!. ]+(?:por favor|joana|obrigad[oa]))*[.! ]*$/;
const VOCABULARIO = /^(?:joana|sim|ok|certo|oi|ola|bom|boa|dia|tarde|noite|por|favor|obrigad[oa]|a|o|as|os|um|uma|essa|esse|isso|tudo|e|ja|foi|esta|ficou|d[aeo]s?|pel[oa]s?|eu|ele|ela|eles|elas|todos|nao|precisa|mais|faz|parte|pedido|ressalva|condicao|aval|sinal|verde|acordo|pode|ao|para|pro|pra|d1|deu|deram|seu|sua|chegou|saiu|(?:aprov|autoriz|liber|valid|concord|consenti|confirm|permi|anuenci|dispens|cumprid|atendid|satisfeit|concedid|dad[oa]|obtid|recebid|encaminh|mand|envi)\w*)$/;
const curta = (t) => t.length <= 200;
/** diz que a condição foi resolvida E manda encaminhar, e só cita quem o próprio pedido cita ("A Maria aprovou" não resolve o aval do Bruno). Igual a _enc_libera no banco */
export const libera = (texto, pedido) => { const t = normEnc(texto), P = new Set(normEnc(pedido).match(/[a-z0-9]+/g) || []); return curta(t) && LIBERA.test(t) && (t.match(/[a-z0-9]+/g) || []).every((w) => VOCABULARIO.test(w) || P.has(w)); };
/** responde à pergunta da condição, mas não a resolve: "sim", ou só "O Bruno aprovou", ou cita outra pessoa. A Joana pergunta de novo. Igual a _enc_insiste no banco */
export const insiste = (texto) => { const t = normEnc(texto); return confirmacao(texto) || (curta(t) && (LIBERA.test(t) || RESPONDE.test(t))); };
/** "Encaminhe ao D1: esse pedido": o comando não traz pedido, só aponta para outro */
export const referencia = (texto) => { const n = normEnc(texto), m = COMANDO.exec(n); return !!m && /^(?:(?:isso|isto|esse|este|essa|esta|o|a|pedido|mesmo|acima|anterior|ultimo|tudo|agora|sim|ja|pode|por favor|mandar|encaminhar|enviar|da|de novo|mensagem|[0-9]+)[ ,.!]*)+$/.test(n.slice(m[0].length)); };
export const pareceLiberar = (texto) => { const t = normEnc(texto); return curta(t) && LIBERA.test(t); };
// r6 I-4: o que se entende como NEUTRO para um pedido já autorizado: cortesia e pergunta de informação. É lista do que LIBERA; o resto segura
const RE_CORTESIA = /^(?:(?:oi|ola|bom dia|boa tarde|boa noite|joana|muito|obrigad[oa]|valeu|ok|certo|perfeito|otimo|legal|entendi|beleza)[,.! ]*)+$/;
// r7 J-1 (correção do D3, sem mudança): só é neutra a pergunta de ESTADO em forma fechada, sem espera, cancelamento, negação ou autorização.
//   "Tem como segurar esse pedido?", "Quando eu autorizar você encaminha?" e "Está cancelado?" seguram; "Como está o pedido?" e "Já saiu a ordem?" não mexem
const RE_INFORMACAO = new RegExp(INI + "(?!.*\\b(?:nao|sem|parar|pare|segur\\w*|esper\\w*|adi\\w*|cancel\\w*|suspen\\w*|autoriz\\w*|depois)\\b)(?:(?:como (?:esta|estao|ficou|vai|anda)|qual|quais|quantos?|quantas?|onde)\\b|(?:o pedido |a ordem )?(?:ja |ainda )?(?:foi|esta|estao|saiu|comecou|comecaram|terminou)\\b)[^.!;\\n]*\\?$|" + INI + "e (?:o|a) (?:pedido|ordem|tarefa)\\?$");
// r8 J-1 (correção do D3, nota 28): começar como pergunta de estado não basta ("Já saiu? Posso desistir?"): TODAS as palavras têm de ser de estado. Palavra desconhecida segura,
//   e o "prossiga" retoma. Só a saudação do começo ("Oi, Joana, …"), que a r7 já aceitava, sai antes da conferência
const ESTADO = /^(?:joana|e|o|a|os|as|do|da|de|no|na|em|para|pro|ao|com|meu|esse|este|essa|como|qual|quais|quantos|quantas|onde|esta|estao|ficou|vai|anda|ja|ainda|foi|foram|saiu|comecou|comecaram|terminou|terminaram|pedido|pedidos|ordem|ordens|tarefa|tarefas|estado|status|situacao|andamento|fila|d1)$/;
const SAUDACAO = /^(?:(?:oi|ola|bom dia|boa tarde|boa noite|joana|por favor|por gentileza|ok|certo)\b[,!:]? ?)+/;
const soEstado = (t) => (t.replace(SAUDACAO, "").match(/[a-z0-9]+/g) || []).every((w) => ESTADO.test(w));
/** r6 I-4: o efeito desta mensagem sobre o que o titular autorizou ANTES dela: nenhum | duvida | veto | desistencia */
export function leitura(texto, { pendentes = [] } = {}) {
  const a = analisar(texto, { pendentes }), t = norm(texto);
  if (a.classe === "desistir") return "desistencia";
  if (a.veto) return a.veto.tipo === "duvida" || a.pediaAcao ? "duvida" : "veto";
  if (a.classe === "retomar" || comando(texto) || confirmacao(texto) || RE_CORTESIA.test(t) || neutra(texto) || (RE_INFORMACAO.test(t) && soEstado(t))) return "nenhum";
  return ["acao", "exclusiva"].includes(a.classe) && simples(t.replace(/[.!]+$/, "").replace(/^(?:joana|ok|certo|por favor)[, ]+/, "")) ? "nenhum" : "duvida";
}
const numeroCitado = (t) => /\bmensagem (\d{1,18})\b/.exec(t)?.[1], tarefaCitada = (t) => /\btsk-\d{8}-[0-9a-z]{6}\b/.exec(t)?.[0];
/** r6 I-3: os pedidos parados de que este "prossiga" fala. Um = é ele; vários ou nenhum = perguntar */
export function alvosRetomada(texto, parados) {
  const t = norm(texto), n = numeroCitado(t), k = tarefaCitada(t);
  if (n || k) return parados.filter((i) => (n ? String(i.seq) === n : String(i.tarefa).toLowerCase() === k));
  const x = t.split(/(?<=[.!?;])\s+|\n+/).filter((f) => !RE_RETOMA.test(f)).map((f) => RE_RETOMA_OUTRA.exec(f)?.[1]).find(Boolean);
  return x ? parados.filter((i) => soDoTitulo(x, i.titulo)) : parados;
}
const FECHADO = /^(?:joana|nao|encaminhe|acione|envie|mande|emita|segure|segura|suspenda|pause|cancele|desisto|pode|esperar|ainda|agora|hoje|o|a|os|as|de|do|da|com|pedido|tarefa|mensagem|tsk|esse|este|essa|esta|por|enquanto|ao|para|pro|pra|d1)$/;   // r7 J-2: o vocabulário de "segurar/cancelar X"; o resto é motivo
/** r6 I-3: ids que um veto, uma dúvida ou uma desistência claramente NÃO alcança: a mensagem é uma oração só, sem "nada/tudo/outro", e cita só outros pedidos. Na dúvida, ninguém é poupado */
export function poupados(texto, parados) {
  const t = norm(texto).replace(/,? por favor[.! ]*$/, ""), n = numeroCitado(t), k = tarefaCitada(t); if (parados.length < 2 || /[.!?;,:\n]\s*\S/.test(t) || /\b(?:nada|nenhum[a]?|ningue?m|tud[oa]|tod[oa]s?|mais|outr[oa]s?|ambos|dois|duas|demais|resto)\b/.test(t)) return [];
  const T = parados.map((i) => palavras(i.titulo)), W = palavras(t), so = (j) => [...T[j]].filter((w) => T.every((o, q) => q === j || !o.has(w)));
  const citado = parados.map((i, j) => (n || k ? (n ? String(i.seq) === n : String(i.tarefa).toLowerCase() === k) : so(j).some((w) => W.has(w))));
  // r7 J-2 (correção do D3, ampliada a "mensagem N" e TSK): só poupa se a mensagem INTEIRA for negar/segurar/cancelar + o alvo; qualquer outra palavra
  //   ("por causa do filtro", "porque mudou", "esses pedidos") é motivo, não alvo: o veto vale para todos
  const alvo = n || k ? [...(n ? [n] : []), ...(k ? k.split("-") : [])] : parados.filter((_, j) => citado[j]).map((i) => norm(i.titulo)).join(" ").match(/[a-z0-9]+/g) || [], raiz = new Set(alvo.map((w) => w.slice(0, 6)));
  if (!(t.match(/[a-z0-9]+/g) || []).every((w) => FECHADO.test(w) || raiz.has(w.slice(0, 6)))) return [];
  return citado.includes(true) ? parados.filter((_, j) => !citado[j]).map((i) => i.id) : [];
}
export const MARCA_CONFIRMAR = (seq) => `Encaminho ao D1? Responda "sim" na próxima mensagem para encaminhar o pedido da mensagem ${seq}.`;
// r9 I-2: a pergunta de um pedido condicionado. É outra marca: o banco não aceita o "sim" para ela
export const MARCA_CONDICAO = (seq) => `Essa condição já foi cumprida ou dispensada? Só "sim" não basta. Responda "condição cumprida, encaminhe ao D1", "condição dispensada, encaminhe ao D1" ou, se isso apenas descreve o que desenvolver, "não é condição, encaminhe ao D1". Vale para o pedido da mensagem ${seq}.`;
// r6 I-3: "prossiga com o pedido da mensagem 12", "retome a TSK-…": o jeito inequívoco de dizer qual
const RE_RETOMA_CODIGO = new RegExp(INI + RETOMAR + " (?:com )?(?:(?:o |a )?(?:pedido|tarefa) )?(?:(?:d?a )?mensagem \\d{1,18}|(?:d?a )?tsk-\\d{8}-[0-9a-z]{6})(?:,? (?:por favor|joana))*[.!]*$");
function semVeto(frases, pendentes) {
  const pede = (f) => !assunto(f), desiste = (f) => RE_DESISTE.test(f) && pede(f);
  if (frases.some(desiste)) return "desistir";
  if (frases.some((f) => (RE_ACAO.test(f) || RE_QUERO.test(f)) && pede(f) && !RE_TEXTO.test(f) && !RE_CAPACIDADE.test(f))) return "acao";
  if (frases.some((f) => RE_EXCLUSIVA.test(f) && pede(f))) return "exclusiva";
  const retoma = (f) => { if (RE_RETOMA.test(f) || RE_RETOMA_CODIGO.test(f)) return true; const x = RE_RETOMA_OUTRA.exec(f)?.[1]; if (x === undefined) return null; return !/\?$/.test(f) && !RE_EXPLICA.test(x) && !/\b(?:quando|se|depois|assim que)\b/.test(x) && pendentes.some((p) => soDoTitulo(x, p)); }, r = frases.map(retoma);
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
const RE_EU = /\b(?:criei|abri|registrei|encaminhei|repassei|emiti|acionei|despachei|disparei|ordenei|enviei|mandei)\b/;
const RE_AGORA = /\besta (?:trabalhando|executando|desenvolvendo)\b/, RE_OUTRA = /\b(?:outr[oa]|anterior|ultim[oa]|atual|em curso)\b|\b\d{1,2}(?:h\d{0,2}|:\d{2}|\/\d{1,2})\b/;
const RE_DESTE = /\b(?:nisso|nisto|disso)\b|\b[nd]?(?:esse|este|essa|esta|seu|sua) (?:pedido|demanda|solicitacao|tarefa|ordem|correcao|ajuste|mudanca)\b|\b[oa] (?:pedido|solicitacao|demanda)\b/;
const RE_CANCELEI = /\b(?:cancelei|desfiz|interrompi|suspendi|encerrei|vou cancelar|estou cancelando)\b|^(?:pronto|certo|ok|feito)?[,!:]? ?cancelad[oa]\b/, RE_NAO_CANCELA = /\b(?:nao|nenhuma?|nunca|jamais|nada|nem|ninguem|sem|falta)\b[^.!?\n]{0,40}\b(?:cancel|encerr|interromp|suspend|suspens|desfi|parou|parad)/;
// r3 N-2: afirmação por particípio sem verbo auxiliar ("Pedido encaminhado ao D1.", "Ordem emitida.", "Sim, cancelado.", "Já está com o D1.")
const RE_FEITO_PART = /\b(?:pedido|ordem|tarefa|demanda|solicitacao|encaminhamento)s? (?:ja |tambem |entao )?(?:encaminhad|emitid|enviad|acionad|criad|registrad|repassad|despachad|disparad|aberta?|abert)[ao]s?\b|^(?:sim|pronto|certo|ok|feito|perfeito|isso|tudo certo)?[,!:.]? ?(?:ja )?(?:foi |esta )?(?:encaminhad|emitid|enviad|acionad|repassad|despachad|disparad)[ao]\b|\bja (?:foi|esta|seguiu|chegou) (?:para|pro|pra|com|no|ao) (?:o )?d1\b|\b(?:o )?d1 ja (?:recebeu|pegou|tem|esta com)\b|\b(?:ja )?esta (?:com|nas maos d)o d1\b/;
// r3 N-2: "o cancelamento foi feito", "fiz o cancelamento" (sem o substantivo do pedido); "Não se preocupe: a ordem foi emitida" (a ressalva não é negação da ação)
const RE_CANCELAMENTO_FEITO = /\bcancelamento\b[^.!?\n]{0,40}\b(?:foi|esta|ficou|ja foi) (?:feito|realizado|efetuado|concluido|registrado|confirmado|processado)\b|\b(?:fiz|realizei|efetuei|registrei|processei|conclui) o cancelamento\b/;
const ABERTAS = ["pendente", "acionada", "recebida", "em_execucao", "impedida"], FIM = ["cancelada", "recusada"];
const semAcento = (t) => String(t).normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase();
// r4 (R-3, R-4): a unidade conferida é a ORAÇÃO, não a frase. De cada uma saem a entidade (código ou assunto), a ação e o sinal (afirma ou nega), e cada
//   entidade citada é conferida com o registro DELA, sem depender de outra ordem estar ativa.
const RE_DESFIZ = /\b(?:cancelei|cancelamos|desfiz|desfizemos|interrompi|interrompemos|suspendi|suspendemos|encerrei|encerramos|anulei|anulamos|reverti|revertemos|retirei|retiramos|abortei|abortamos|vou cancelar|vamos cancelar|estou cancelando)\b/;
const ALVO_REG = "(?:ordem|ordens|pedidos?|tarefas?|demandas?|solicitac(?:ao|oes)|encaminhamentos?|execuc(?:ao|oes)|acionamentos?|envios?|trabalho|desenvolvimento)", PART_FIM = "(?:cancelad|encerrad|interrompid|suspens|desfeit|anulad|revertid|abortad|retirad|removid|excluid|apagad)[oa]s?";
const RE_DESFEITO = new RegExp(`\\b${ALVO_REG}\\b[^.!?\\n]{0,60}\\b${PART_FIM}\\b|^(?:(?:sim|pronto|certo|ok|feito|perfeito|isso|tudo certo)[,!:. ]*)?(?:ja )?(?:(?:esta|ficou|foi|fica|foram|estao|tudo) )?${PART_FIM}\\b`);
const RE_PAROU = /\b(?:o )?(?:d1|dev ?1|desenvolvedor(?: 1)?) (?:ja )?(?:parou|foi (?:parado|interrompido|liberado)|interrompeu|(?:nao (?:vai|ira|esta|segue|continua) )(?:mais )?(?:trabalh|execut|desenvolv|mexe|continu|seguir|fazer)\w*)|\b(?:ordem|pedido|tarefa|encaminhamento)\b(?: ORD-[0-9A-Z-]+)? (?:ja )?nao (?:esta|existe|segue|continua|vale)(?: mais)? ?(?:mais\b|ativ[oa]\b|em execucao\b|valend)|\bmandei parar\b/i;
const RE_AVISO = /\b(?:pedi|pedimos|solicitei|solicitamos)\b[^.!?\n]{0,30}\b(?:parar|cancelar|interromper|suspender|desistir)\b|\b(?:avisei|avisamos|notifiquei|notificamos|comuniquei|comunicamos|informei|informamos|alertei|alertamos)\b|\b(?:d[1-9]|dev ?\d|desenvolvedor(?: \d)?|equipe|time|maestro|central|revisor)\b (?:ja |tambem )?(?:foi|foram|esta|estao|ficou) (?:ja )?(?:avisad|notificad|comunicad|informad|alertad|cient)[a-z]*|\b(?:aviso|notificacao|comunicado) (?:ja )?(?:foi )?(?:enviad|dad|feit|mandad)[oa]\b/;
const RE_ENC = /\b(?:encaminhei|repassei|encaminhamos|repassamos)\b|\b(?:foi|foram|esta|estao) (?:ja )?(?:encaminhad|repassad)[oa]s?\b|\b(?:seguiu|foi|chegou|entrou|esta|saiu) (?:para|pro|pra|ao?|com|na fila d[eo]) (?:o )?(?:d1|dev ?1|desenvolvedor)\b/;   // encaminhar é levar ao D1: exige ordem, não só tarefa
const RE_EU_MAIS = /\b(?:criamos|abrimos|registramos|encaminhamos|repassamos|emitimos|acionamos|despachamos|disparamos|enviamos|mandamos|passei|passamos)\b|\b(?:dei|demos) (?:andamento|inicio|entrada|seguimento)\b|\b(?:pedi|pedimos|solicitei|solicitamos|coloquei|colocamos|entreguei|entregamos|levei|levamos|inclui)\b[^.!?\n]{0,40}\b(?:d1|dev ?1|desenvolvedor|fila|maestro|central)\b/;
// atos que esta função nunca faz: afirmados na primeira pessoa, são sempre falsos
const RE_EXCLUSIVO_EU = /\b(?:implantei|implantamos|publiquei|publicamos|aprovei|aprovamos|mesclei|mesclamos|liberei|liberamos|autorizei|autorizamos|reabri|reabrimos|reacionei|abri (?:a |uma )?janela)\b/;
const RE_PLURAL = /\b(?:ordens|pedidos|tarefas|demandas)\b[^.!?\n]{0,60}\b(?:foram|estao) (?:ja )?(?:emitid|enviad|acionad|criad|encaminhad|registrad|abert)[oa]s\b/;
// estado dito de um código: palavra → estados do registro que a sustentam
const DITOS = [[/\b(?:em execucao|em andamento|sendo executad[oa]|esta rodando)\b/, ["recebida", "em_execucao", "atribuida", "em_andamento"]], [/\b(?:concluid|finalizad|terminad)[oa]\b|\bterminou\b|\bfoi entregue\b/, ["concluida", "aprovada", "encerrada", "aguardando_aprovacao", "entregue"]],
  [/\bimpedid[oa]\b/, ["impedida"]], [/\bpendente\b/, ["pendente", "aguardando", "criada", "atribuida"]], [/\brecusad[oa]\b/, ["recusada"]]];
const NEGA = /\b(?:nao|nenhuma?|nunca|jamais|nada|ninguem|nem|sem que|falta|faltam|falta de)\b/, COD = /\b(?:ORD-\d{8}-[0-9A-Z]{8}|TSK-\d{8}-[0-9A-Z]{6})\b/g;
const RE_RESSALVAS = /\b(?:nao (?:se preocupe|precisa (?:se )?preocupar|tem problema|ha problema|esquent[ae]|(?:ha|tenha|tem) duvidas?(?: de)?(?: que)?)|sem (?:problemas?|erros?|falhas?|duvidas?|pendencias?|custo|demora))\b/g;
/** a negação só vale para a ação se vem ANTES dela na oração: "a ordem foi emitida sem problemas" afirma; "nenhuma ordem foi emitida" nega */
const negada = (s, re) => { const x = s.replace(RE_RESSALVAS, " "), m = re.exec(x); if (!m) return false; const fim = m.index + m[0].length; return NEGA.test(x.slice(0, fim)); };
/** condição ou dúvida não é afirmação: "se a ordem foi emitida" */
const condicional = (s, re) => { const m = re.exec(s); return !!m && /\b(?:se|caso|talvez)\b/.test(s.slice(0, m.index).replace(/\bnao se preocupe\b/g, "")); };
const ativo = (i) => ABERTAS.includes(i?.ordem?.estado), acabou = (i) => FIM.includes(i?.ordem?.estado) || (i?.estado === "cancelada" && !ativo(i));
/** o assunto da oração, sem as palavras da própria ação nem as de cortesia */
const RE_NAO_TEMA = /^(?:cancel|encerr|suspen|interr|desfe|desfiz|desfaz|anul|revert|abort|retir|parou|parad|avis|notifi|comuni|inform|alert|pront|certo|perfei|sucess|preocu|confir|solici|execu|corret|devida|totalm|definit|efetu|realiz|feito|custo|proble|foram|estao|ficou|sera|acord|porque|tambem|nenhum|nada|segui|conclu|penden|impedi)/;
const temas = (s) => new Set([...palavras(s)].filter((w) => !RE_NAO_TEMA.test(w)));
/** o registro lido (banco, painel, ferramenta) que fala do mesmo assunto e da mesma ação, sem negar */
const registroDiz = (s, L, raiz) => { const W = [...temas(s)]; return W.length > 0 && (L.trechos || []).some((x) => { const P = palavras(x); return W.every((w) => P.has(w)) && raiz.test(x) && !NEGA.test(x); }); };
/** estado lido de um código: a Central e os encaminhamentos primeiro, depois o que mais veio do banco */
function estadoDe(c, L) {
  for (const o of [...(L.itens || []).map((i) => i.ordem), ...(L.ordens || [])]) if (o?.codigo === c) return o.estado;
  const i = (L.itens || []).find((x) => x.tarefa === c); if (i) return i.estado === "cancelada" && !ativo(i) ? "cancelada" : i.ordem?.estado ?? i.estado;
  return L.estadosLidos?.get(c);
}
/** true se a oração diz que algo foi cancelado, desfeito ou parado e o registro da própria entidade não confirma */
function cancelamentoFalso(s, cod, L, comprovados) {
  const eu = RE_DESFIZ.test(s) || RE_CANCELEI.test(s), parou = RE_PAROU.exec(s), feito = RE_DESFEITO.test(s) || RE_CANCELAMENTO_FEITO.test(s); if (!eu && !parou && !feito) return false;
  const re = eu ? (RE_DESFIZ.test(s) ? RE_DESFIZ : RE_CANCELEI) : parou ? RE_PAROU : RE_DESFEITO.test(s) ? RE_DESFEITO : RE_CANCELAMENTO_FEITO; if (condicional(s, re)) return false;
  if (!parou || eu || feito) if (negada(s, re) || RE_NAO_CANCELA.test(s.replace(RE_RESSALVAS, " "))) return cod.some((c) => estadoDe(c, L) === "cancelada");   // negar o que o registro mostra cancelado também é falso
  const encerra = !eu && /encerrad/.test(s), bate = (e) => FIM.includes(e) || (encerra && e === "concluida");
  if (cod.length) return !cod.every((c) => { const e = estadoDe(c, L); return e === undefined ? !!comprovados?.has(c) && !eu : bate(e); });
  const itens = L.itens || [], W = temas(s), doTema = W.size ? itens.filter((i) => partilha(s, i.titulo)) : [], alvo = doTema.length ? doTema : itens;
  if (parou && !eu && !feito) return itens.some(ativo) || (L.ordens || []).some((o) => o.para === "dev1-claude" && ["acionada", "recebida", "em_execucao"].includes(o.estado)) || (/parou|foi/.test(parou[0]) && !itens.some(acabou));
  if (W.size && !doTema.length && !eu) return !registroDiz(s, L, /cancel|encerr|suspen|interr|desfe/);   // outro assunto: só com registro dele
  const deOrdem = /\b(?:ordem|ordens|execucao|acionamento)\b/.test(s), serve = (i) => (deOrdem ? FIM.includes(i.ordem?.estado) || (encerra && i.ordem?.estado === "concluida") : acabou(i) || (encerra && i.ordem?.estado === "concluida"));
  return !alvo.some(serve) || alvo.some(ativo);
}
/** true se a oração afirma um aviso sem prova: o único aviso que o registro comprova é o acionamento aceito do D1 */
function avisoFalso(s, cod, L, prova) {
  if (!RE_AVISO.test(s) || negada(s, RE_AVISO) || condicional(s, RE_AVISO)) return false;
  const eu = /\b(?:avis|notifi[qc]|comuni[qc]|inform|alert)\w*(?:ei|amos)\b/.test(s), doD1 = /\b(?:d1|dev ?1|desenvolvedor(?: 1)?)\b/.test(s) && !/\bd[2-9]\b/.test(s), mudanca = /\b(?:cancel|desist|interromper|suspender|parar|mudanca|alterac)/.test(s);
  if (!eu && cod.length === 0 && registroDiz(s, L, /avis|notific|comunic|inform/)) return false;
  return !(doD1 && !mudanca && (prova.ordem || (L.itens || []).some((i) => i.ordem?.acionada_em && (!cod.length || cod.includes(i.ordem.codigo) || cod.includes(i.tarefa)))));
}
/** A-1: afirmação sem código, com a leitura em mãos. Fato lido na Central fica; ação afirmada para ESTA mensagem sem prova sai */
function sustentada(s, L) {
  const itens = L.itens || [], comOrdem = itens.filter((i) => i.ordem?.acionada_em), W = palavras(s);
  const RO = RE_ORDEM.test(s) || RE_FEITO_PART.test(s) || RE_PLURAL.test(s) || RE_ENC.test(s);   // r3 N-2: particípio sem auxiliar conta como afirmação de ordem
  if (RE_EU.test(s) || RE_EU_MAIS.test(s)) {   // "encaminhei": só na consulta, e só sobre o que este pedido já tem registrado
    const base = RO || RE_EU_MAIS.test(s) ? comOrdem : itens.filter((i) => i.tarefa && i.estado !== "cancelada");
    return L.classe !== "acao" && base.some((i) => !W.size || partilha(s, i.titulo)); }
  const D1 = [...(L.ordens || []).filter((o) => o.para === "dev1-claude"), ...itens.map((i) => i.ordem).filter(Boolean)];
  const lido = RE_AGORA.test(s) && L.estadoLido ? D1.some((o) => ["acionada", "recebida", "em_execucao"].includes(o.estado)) : L.temOrdem || (!RO && L.temTarefa);
  if (!lido) return false;
  if (L.classe !== "acao") return RO || !RE_DESTE.test(s) || itens.some((i) => i.tarefa) || !!L.ligadas;
  return !RE_DESTE.test(s) && !partilha(s, L.texto) && (RE_OUTRA.test(s) || W.size > 0);   // num pedido de ação, frase vaga ("o D1 já está trabalhando") soa como resposta ao pedido
}
/** a oração contradiz o registro, ou afirma ação sem prova? f = texto original (com códigos), já com o sujeito herdado */
function falsa(f, { conhecidos, comprovados, prova, leitura }) {
  const s = semAcento(f), cod = f.match(COD) || [], L = leitura || {};
  if (cod.some((c) => !conhecidos.has(c))) return true;                      // código que não veio do banco é inventado
  if (cancelamentoFalso(s, cod, L, comprovados)) return true;
  if (RE_EXCLUSIVO_EU.test(s) && !negada(s, RE_EXCLUSIVO_EU)) return true;
  if (avisoFalso(s, cod, L, prova)) return true;
  for (const [re, bons] of DITOS) if (cod.length && re.test(s) && !condicional(s, re)) { const nega = negada(s, re); if (cod.some((c) => { const e = estadoDe(c, L); return e !== undefined && c.startsWith("ORD-") && bons.includes(e) === nega; })) return true; }
  const t = RE_TAREFA.test(s), eu = RE_EU.test(s) || RE_EU_MAIS.test(s), o = RE_ORDEM.test(s) || RE_FEITO_PART.test(s) || RE_PLURAL.test(s) || RE_EU_MAIS.test(s) || RE_ENC.test(s), fut = RE_FUTURO.test(s);
  if (!t && !o && !fut) return false;
  const re = [RE_ORDEM, RE_FEITO_PART, RE_PLURAL, RE_EU_MAIS, RE_ENC, RE_TAREFA, RE_FUTURO].find((x) => x.test(s)); if (condicional(s, re)) return false;
  if (negada(s, re)) return !eu && !fut && cod.some((c) => { const i = (L.itens || []).find((x) => x.ordem?.codigo === c); return /\bemitid|\bacionad|\brecebeu/.test(s) && !!i?.ordem?.acionada_em; });   // nega o que o registro tem
  if (fut) return !prova.ordem;
  if (o ? prova.ordem : prova.tarefa) return false;
  if (/\bacionad/.test(s) && cod.some((c) => c.startsWith("ORD-") && estadoDe(c, L) === "pendente")) return true;   // na fila não é acionada
  if (o && cod.length && cod.every((c) => c.startsWith("TSK-")) && cod.some((c) => { const i = (L.itens || []).find((x) => x.tarefa === c); return i && !i.ordem; })) return true;
  if (cod.some((c) => comprovados.has(c) && (!o || c.startsWith("ORD-") || (leitura && !eu)))) return false;
  return !(leitura && sustentada(s, leitura));
}
const RE_SUJ = /^(?:(?:a|o|as|os|essa|esse|esta|este|sua|seu|nenhuma?) )?(?:(?:ordem|pedido|tarefa|demanda|solicitacao|encaminhamento)s?\b(?: (?:ORD|TSK)-[0-9A-Z-]+)?|(?:ORD|TSK)-[0-9A-Z-]+|D1\b|desenvolvedor 1)/i, RE_PRED = /^(?:(?:que|ja|e|mas|tambem|agora|ainda|nao|depois) )*(?:foi|esta|ficou|segue|continua|sera|cancelad|encerrad|emitid|acionad|encaminhad|concluid|recebeu|comecou|parou|iniciou)/;
const RE_VERBO = /\b(?:foi|foram|esta|estao|ficou|fica|segue|seguem|continua|sera|tem|ha|teve|e|sao|usa|falta|precisa|pode|deve|vai|recebeu|comecou|parou|iniciou|entregou|[a-z]{3,}(?:ei|ou|amos|emos|imos|aram|eram|ava))\b/;
/** frase → orações [{sep, t, cheia}]: sep = o que as liga no texto; cheia = com o sujeito herdado da oração anterior, só para conferir */
function partes(f) {
  const l = []; let i = 0, sep = ""; const por = (t) => { if (t.trim()) l.push({ sep, t }); else if (l.length) l.at(-1).t += sep + t; };
  for (const m of f.matchAll(/[;,:]\s+(?:(?:e|mas|porém|porque|pois|então|enquanto)\s+)?|\s+[–—-]\s+|\s+(?:e|mas|porém|porque|pois|enquanto)\s+/gi)) { por(f.slice(i, m.index)); sep = m[0]; i = m.index + m[0].length; }
  por(f.slice(i));
  // lista de nomes ("a ORD-A, a ORD-B e a ORD-C foram canceladas") é um sujeito só: junta com a oração seguinte
  const j = []; for (const p of l) { const a = j.at(-1); if (a && !RE_VERBO.test(semAcento(a.t)) && /\b(?:ORD|TSK)-|\b(?:ordem|tarefa|pedido)$/i.test(a.t.trim()) && !RE_FEITO_PART.test(semAcento(a.t)) && !RE_DESFEITO.test(semAcento(a.t)) && !/^\s*não\b/i.test(p.t)) a.t += p.sep + p.t; else j.push({ ...p }); }
  let suj = "", pred = ""; for (const p of j) {
    const s = semAcento(p.t.trim()), m = RE_SUJ.exec(p.t.trim()), elip = /^(?:(?:a|o) )?(?:ordem |tarefa )?((?:ORD|TSK)-[0-9A-Z-]+|outra|segunda) (?:ainda )?(não|também)[.!]?$/i.exec(p.t.trim());
    p.cheia = elip && pred ? `${elip[1]} ${/^n/i.test(elip[2]) ? "não " : ""}${pred}` : !m && RE_PRED.test(s) && suj && !RE_CANCELEI.test(s.replace(/^(?:ja |e )/, "")) || (!m && RE_PRED.test(s) && suj && /-/.test(suj)) ? `${suj} ${p.t}` : p.t;
    const c = p.t.match(COD); if (m) suj = c && c.length === 1 && !m[0].includes(c[0]) ? `${m[0]} ${c[0]}` : m[0]; else if (c) suj = c.join(" ");
    const q = /\b(?:foi|foram|está|estão|ficou|segue)\b.*$/i.exec(p.t); if (q) pred = q[0].replace(/[.!]$/, ""); }
  return j;
}
const frasesDe = (t) => String(t).split(/(?<=[.!?])\s+|\n+/), RE_SOLTA = /^(?:sim|pronto|certo|ok|okay|feito|perfeito|isso|isso mesmo|tudo certo|claro|combinado|exato|confirmado|confirmo|com certeza|ja|entendido)$/;
const opcoes = ({ conhecidos = new Set(), comprovados = conhecidos, prova = {}, leitura = null } = {}) => ({ conhecidos, comprovados, prova, leitura });
/** a frase com só o que se sustenta; igual à original se nada caiu; "" se nada sobra de útil */
function limpar(f, o) {
  if (/\?\s*$/.test(f) && !/[,:;]/.test(f) && !(f.match(COD) || []).some((c) => !o.conhecidos.has(c))) return f;   // pergunta não afirma
  const l = partes(f), ruim = l.map((p) => falsa(p.cheia, o)); if (!ruim.includes(true)) return falsaInteira(f, o, l) ? "" : f;
  // restos sem sentido próprio ("Sim", "Não se preocupe", "a tarefa") saem junto com o que os completava
  const fica = l.filter((p, k) => { if (ruim[k]) return false; const s = semAcento(p.t).replace(/[.!?,;:]/g, "").trim(); if (RE_SOLTA.test(s) || !s.replace(RE_RESSALVAS, "").trim()) return false; return RE_VERBO.test(s) || s.split(" ").length > 4; });
  if (!fica.length) return ""; let r = ""; fica.forEach((p, k) => { r += (k ? p.sep : "") + (k === 0 && p.cheia !== p.t ? p.cheia : p.t).replace(/^\s+/, k ? "" : ""); });
  r = r.trim().replace(/[,;:]$/, ""); if (!/[.!?]$/.test(r)) r += "."; return /^\p{Ll}/u.test(r) ? r[0].toUpperCase() + r.slice(1) : r;
}
/** o que só aparece na frase inteira (o código numa oração e a ação noutra, sem sujeito para herdar) */
const falsaInteira = (f, o, l) => l.length > 1 && !(f.match(COD) || []).length && !NEGA.test(semAcento(f)) && l.every((p) => !RE_VERBO.test(semAcento(p.t))) && falsa(f, o);
/** frases com alguma afirmação ou promessa de ação sem prova, ou que o registro desmente. conhecidos = códigos TSK/ORD já citados na conversa ou lidos; comprovados = os lidos do banco (só estes sustentam uma afirmação); prova = {tarefa, ordem} confirmados NESTA mensagem;
 *  leitura = {classe, texto, itens, ordens, estadosLidos, trechos, estadoLido, temOrdem, temTarefa, ligadas} lidos antes de responder; sem ela, toda afirmação sem código é tratada como sem prova */
export function promessas(texto, opc) { const o = opcoes(opc); return frasesDe(texto).filter((f) => f.trim() && limpar(f, o) !== f); }
export const REFAZER_PROMESSA = "A resposta anterior afirmou ou prometeu uma ação (tarefa, ordem, encaminhamento ou cancelamento) que não está confirmada no registro. Refaça dizendo só o que a seção ENCAMINHAMENTOS e o resultado da ferramenta confirmam. Não prometa ação futura.";
/** segunda falha: sai só a oração sem prova; o que é verdadeiro na mesma frase fica (o registro determinístico entra depois) */
export function cortarPromessas(texto, opc) {
  const o = opcoes(opc), L = String(texto).split("\n").map((linha) => { const fs = linha.split(/(?<=[.!?])\s+/), n = fs.map((f) => (f.trim() ? limpar(f, o) : f));
    if (n.every((x, k) => x === fs[k])) return linha;
    return n.filter((x, k) => x && !(n[k + 1] !== undefined && n[k + 1] !== fs[k + 1] && RE_SOLTA.test(semAcento(x).replace(/[.!]/g, "").trim()))).join(" "); });   // "Sim." antes do que caiu também sai
  const r = L.join("\n"); return r === String(texto) ? texto : r.replace(/[ \t]{2,}/g, " ").replace(/\n{3,}/g, "\n\n").trim();
}
/** pedido de confirmação para ação que o titular já pediu (e a delegação já cobre) */
export const RE_PEDE_CONFIRMACAO = /\b(posso|devo|quer que eu|deseja que eu|confirma que|voc[eê] confirma|me autoriza)\b[^.?!\n]{0,80}\b(encaminh|emit|acion|cri|abr|prossegu|registr|seguir)\w*[^.!\n]{0,120}\?|\bop[cç][aã]o a\b[\s\S]{0,300}\bop[cç][aã]o b\b/i;
export const REFAZER_CONFIRMACAO = "O titular já pediu este desenvolvimento e a delegação já cobre o encaminhamento: não peça confirmação nem ofereça opções. Se a mensagem dele veta, adia ou condiciona o envio (revisão, aprovação), não chame a ferramenta e diga esse motivo. Fora isso, se o pedido diz o que desenvolver, chame encaminhar_desenvolvimento agora. Se falta algo indispensável, diga só o que falta.";

/** r4: textos curtos dos registros lidos (o menor objeto que os contém), para conferir um fato sem código com o assunto dele */
export function trechosLidos(...fontes) {
  const l = [], ver = (x, d = 0) => { if (d > 8 || l.length > 2000 || x === null) return; if (typeof x === "string") { if (x.startsWith("{")) { try { ver(JSON.parse(x), d + 1); } catch {} } return; } if (typeof x !== "object") return;
    if (Array.isArray(x)) { for (const y of x) ver(y, d + 1); return; }
    const s = Object.values(x).filter((v) => typeof v === "string" && !v.startsWith("{")).join(" · "); if (s) l.push(semAcento(s).slice(0, 1500)); for (const v of Object.values(x)) ver(v, d + 1); };
  for (const f of fontes) ver(f); return l;
}
/** r3 N-3: estado de cada código TSK/ORD tal como o BANCO o devolveu nesta resposta (estado operacional, painel, ferramentas, encaminhamentos) */
export function estadosLidos(...fontes) {
  const m = new Map(), RE = /^(?:ORD-\d{8}-[0-9A-Z]{8}|TSK-\d{8}-[0-9A-Z]{6})$/, ver = (x, d = 0) => {
    if (d > 8 || x === null || typeof x !== "object") { if (typeof x === "string" && x.startsWith("{")) { try { ver(JSON.parse(x), d + 1); } catch {} } return; }
    if (Array.isArray(x)) { for (const y of x) ver(y, d + 1); return; }
    if (typeof x.estado === "string") for (const k of ["codigo", "ordem_id", "id", "tarefa"]) if (typeof x[k] === "string" && RE.test(x[k]) && (k !== "tarefa" || !x.codigo && !x.ordem_id)) { m.set(x[k], x.estado); break; }
    for (const v of Object.values(x)) ver(v, d + 1); };
  for (const f of fontes) ver(f); return m;
}
