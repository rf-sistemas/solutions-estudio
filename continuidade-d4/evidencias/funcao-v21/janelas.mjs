// D4 · janelas delegadas na Joana nativa. LABORATÓRIO. Sem modelo: o servidor lê o pedido do titular, chama public.joana_janelas e escreve o registro.
// Quem decide é o banco (delegação assinada, limites, pausa). Na dúvida sobre a frase, nada muda e a resposta diz por quê.
const plano = (t) => String(t ?? "").normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase(), norm = (t) => plano(t).replace(/["“«][^"”»]{0,600}["”»]/g, " ").replace(/^\s*>.*$/gm, " ").replace(/[ \t]+/g, " ").trim();
const VERBOS = [["renovar", "renov(?:e|a|ar)|estend(?:a|er)|prorrog(?:ue|ar)|prolong(?:ue|ar)"], ["retomar", "retom(?:e|a|ar)|reativ(?:e|a|ar)|despaus(?:e|ar)"], ["encerrar", "encerr(?:e|a|ar)|fech(?:e|a|ar)|paus(?:e|a|ar)|suspend(?:a|er)"], ["abrir", "abr(?:a|e|ir)|reabr(?:a|e|ir)"]];
const COMECO = "^(?:(?:oi|ola|bom dia|boa tarde|boa noite|joana|por favor|por gentileza|entao|agora|tambem|ok|certo|e)[,!:]? ?)*(?:(?:voce |vc )?(?:pode|poderia) |(?:eu )?(?:quero|preciso|gostaria) (?:que (?:voce |vc )?|de )?)?";
const TRAVA = /\b(?:nao|nunca|jamais|nem|sem|ninguem|se|caso|quando|depois|apos|antes|assim que|talvez|so|somente|apenas|ainda|amanha|mais tarde|as \d{1,2}(?:h|:)|exceto|menos|mediante|desde que|contanto que|condicionad[oa]s?|sujeit[oa]s? a|dependendo)\b/;
// F-4 (parecer do D3): abrir, renovar e retomar soltam trabalho, então condição, prazo futuro ou consentimento de alguém, em QUALQUER frase da mensagem, até entre aspas, vira dúvida e nada muda.
// "O Bruno aprovou", já dito como fato, não é condição. Encerrar e pausar são o freio: valem só com a TRAVA acima, na própria frase
const ADIA = /\b(?:condic\w*|depend[ea]\w*|sujeit[oa]s?|contanto|desde|a partir|enquanto|aguard\w*|esper[ae]\w*|salvo|havendo|logo que|conforme|(?<!(?:por|com|de) )ate|segunda|terca|quarta|quinta|sexta|sabado|domingo|(?:semana|mes|ano) que vem|proxim[ao]|daqui a|dia \d{1,2}|(?:a|de) (?:noite|tarde)|de (?:manha|madrugada)|meio[- ]dia|meia[- ]noite)\b|\b(?:as|em) \d{1,2} ?(?:h|:|min|dia)/;
const CONSENTE = /\b(?:aprovac(?:ao|oes)|aprov(?:e|em|arem)|aval|autorizac(?:ao|oes)|autoriz(?:e|em|arem)|liberac(?:ao|oes)|liber(?:e|em|arem)|anuencia|permissao|permit(?:a|am|ir|irem)|concordancia|concord(?:e|em|ar|arem)|consentimento|consent(?:ir|irem)|validac(?:ao|oes)|valid(?:e|em|arem)|confirmac(?:ao|oes)|confirm(?:e|em|arem)|de acordo|sinal verde|(?:o|um|com|seu|dar) ok|ok d[aeo]s?)\b|(?<!\b(?:para|pra) )\b(?:aprov|autoriz|liber|valid|confirm)ar\b/;
const inteiras = (texto) => plano(texto).split(/(?<=[.!?;])\s+|\n+/).map((f) => f.replace(/[ \t]+/g, " ").trim()).filter(Boolean);   // com o que está entre aspas
const condicao = (texto) => inteiras(texto).find((f) => TRAVA.test(f) || ADIA.test(f) || CONSENTE.test(f)) ?? null;
// B-1 (parecer do D3, 33a8867): retomar solta o freio, então não basta procurar condições, que sempre têm outra forma. O que sobra de cada frase tem de estar numa lista fechada, de resto é dúvida.
// A lista é a sugerida pelo D3, mais "para"; vale também para as outras frases da mensagem e para o que está entre aspas, que podem trazer a condição ("Retome as janelas do D1. Com o visto do Bruno.")
const CONHECIDA = /^(?:retom(?:e|a|ar)|reativ(?:e|a|ar)|despaus(?:e|ar)|volt(?:e|ar)|abrir|janelas?|a|as|o|os|e|de|d[aeo]s?|por|para|com|mais|tod[ao]s|desenvolvedores|acionamento|agora|hoje|ja|imediatamente|favor|joana|obrigad[oa]|normalmente)$/;
const SAUDACAO = /\b(?:bom dia|boa tarde|boa noite|tudo (?:bem|bom|certo)|muito obrigad[oa]|obrigad[oa]|oi|ola|valeu|certo|ok)\b/g;
const conhecida = (f) => (f.replace(/^[-*•\d.)\s]+/, "").replace(new RegExp(COMECO), "").replace(/\b(?:o|a) \w+ ja (?:aprovou|autorizou|liberou)\b|\bja (?:aprovad|autorizad|liberad)[oa]s?(?: pel[oa] \w+)?\b/g, " ").replace(/\b(?:d|dev ?|desenvolvedor(?:-| )?)[1-8]\b|\b\d+ ?(?:h|hs|horas?|acionamentos?|ordens)\b/g, " ").replace(SAUDACAO, " ").match(/[a-z0-9]+/g) || []).every((w) => CONHECIDA.test(w));
const RE_REVOGA = new RegExp(`${COMECO}(?:revog(?:ue|a|ar)|cancel(?:e|ar)) (?:a |minha |toda a )?delegacao(?: (?:de|das) janelas?)?(?: (?:da joana|agora|por favor))*[.!]*$`);
const DEV = "(?:d|dev ?|desenvolvedor(?:-| )?)[1-8]", FATO = new RegExp(`\\b(?:o|a) ${DEV} ja \\w+|\\bja \\w+ pel[oa] ${DEV}\\b|\\btudo (?:bem|bom|certo) com (?:o |a )?${DEV}\\b`, "g");
const agentesDe = (f) => [...new Set([...f.replace(FATO, " ").matchAll(/\b(?:d|dev ?|desenvolvedor(?:-| )?)([1-8])\b(?!\s*(?:hs?|horas|acionamentos)\b)/g)].map((m) => (m[1] === "1" ? "dev1-claude" : "desenvolvedor-" + m[1])))].sort();
export const falaDeJanela = (texto) => /\bjanelas?\b|\bdelegacao\b/.test(norm(texto));
/** null = não é comando de janela · {op, agentes, horas, quantidade} · {duvida, trecho} = parece comando, mas não está claro: nada é feito */
export function analisarJanela(texto) {
  const t = norm(texto); if (!falaDeJanela(t)) return null;
  const frases = t.split(/(?<=[.!?;])\s+|\n+/).map((f) => f.replace(/^[-*•\d.)\s]+/, "").trim()).filter(Boolean), achados = [], resto = []; let duvida = null;
  for (const f of frases) {
    if (RE_REVOGA.test(f)) { achados.push({ op: "revogar", agentes: [null] }); continue; }
    resto.push(f);
    const comeca = (r) => new RegExp(`${COMECO}(?:${r}) (?:(?:a|as|uma|essa|esta|novas?|todas) )*janelas?\\b`).test(f);
    const v = comeca("volt(?:e|ar) a abrir") ? ["retomar"] : comeca("par(?:e|ar) de abrir") ? ["encerrar"] : VERBOS.find(([, r]) => comeca(r));
    if (!v) { if (/\bjanelas?\b/.test(f) && TRAVA.test(f) && VERBOS.some(([, r]) => new RegExp(`\\b(?:${r})\\b`).test(f)) && agentesDe(f).length) duvida ??= f; continue; }
    const ags = agentesDe(f), todos = /\b(?:todas as janelas|todos os desenvolvedores|todos|todas)\b/.test(f), solta = new RegExp(`janelas?(?: (?:de acionamento|dos desenvolvedores|agora|por favor|joana|por \\d+ ?h(?:oras?)?|com \\d+ (?:acionamentos?|ordens)))*[.!?]*$`).test(f);
    if (!ags.length && !todos && !solta) continue;   // "abra uma janela de confirmação na tela" é do produto
    if (TRAVA.test(f) || (/\?$/.test(f) && !/\b(?:pode|poderia)\b/.test(f)) || !(ags.length || todos)) { duvida ??= f; continue; }
    resto.pop(); const h = /\b(\d{1,2}) ?(?:h|hs|horas?)\b/.exec(f), q = /\b(\d{1,3}) (?:acionamentos?|ordens|ordem|disparos?)\b/.exec(f);
    achados.push({ op: v[0], agentes: todos && !ags.length ? "todos" : ags, horas: h ? +h[1] : null, quantidade: q ? +q[1] : null });
  }
  if (duvida || achados.length > 1) return { duvida: true, trecho: duvida ?? "mais de um comando na mesma mensagem" };
  if (!achados[0]) return null; const c = ["encerrar", "revogar"].includes(achados[0].op) ? null : condicao(texto) ?? (achados[0].op === "retomar" ? inteiras(texto).find((f) => !conhecida(f) || (/\?$/.test(f) && /\bja (?:aprov|autoriz|liber)/.test(f))) ?? null : null), R = resto.join(" ");
  if (c && !R) return { duvida: true, trecho: c }; return { ...achados[0], resto: R, ...(c ? { condicao: c } : {}) };
}
const erro = (e) => String(e?.message || e).slice(0, 160), nome = (a) => (a === "dev1-claude" ? "D1" : String(a).replace("desenvolvedor-", "D"));
const q = (t) => { const d = new Date(t); return Number.isNaN(d.getTime()) ? "sem hora" : new Intl.DateTimeFormat("pt-BR", { timeZone: "America/Bahia", day: "2-digit", month: "2-digit", hour: "2-digit", minute: "2-digit" }).format(d).replace(",", "") + " (Bahia)"; };
export function criarJanelas({ rpc }) {
  const porta = (op, p = {}) => rpc("joana_janelas", { op, p });
  const duas = async (op, p) => { try { return await porta(op, p); } catch { return await porta(op, p); } };   // resposta perdida: a mesma mensagem devolve o mesmo resultado
  return {
    /** antes de emitir: garante a janela do agente, se a delegação cobrir. Falha aqui não impede nada: quem decide a emissão é a Central */
    async garantir(agente, motivo) { try { return await porta("abrir", { agente, origem: "rotina", motivo }); } catch (e) { return { status: 0, erro: erro(e) }; } },
    rodada: () => porta("rodada"), situacao: () => porta("situacao"),
    /** comando do titular na conversa. null = não é comando, ou a delegação está desligada (vale o comportamento de antes) */
    async atender(msg, texto, ehPedido = () => false) {
      const c = analisarJanela(texto); if (!c) return null;
      let s; try { s = await porta("situacao"); } catch (e) { return { incerto: erro(e) }; }
      if (!s?.ligado) return null; if (c.duvida) return { duvida: c.trecho };
      if (c.resto && ehPedido(c.resto)) return c.op === "abrir" ? null : { duvida: "pedido de desenvolvimento e comando de janela na mesma mensagem" };   // abrir: o próprio encaminhamento já garante a janela, e a condição do pedido é conferida lá
      if (c.condicao) return { duvida: c.condicao };
      const ags = c.agentes === "todos" ? s.agentes.filter((x) => (c.op === "encerrar" ? x.janela || x.assinado : x.assinado)).map((x) => x.agente) : c.agentes, feitos = [];
      if (!ags.length) return { nenhum: true };
      for (const agente of ags) {
        const p = { origem: "conversa", protocolo: msg.protocolo, seq: msg.seq, ...(agente ? { agente } : {}), ...(c.horas !== null && c.horas !== undefined ? { horas: c.horas } : {}), ...(c.quantidade !== null && c.quantidade !== undefined ? { quantidade: c.quantidade } : {}) };
        try { feitos.push({ op: c.op, agente, r: await duas(c.op, p) }); } catch (e) { feitos.push({ op: c.op, agente, incerto: erro(e) }); } }
      return { feitos };
    },
    /** leitura para o modelo responder sobre janelas, só com o que o banco devolveu */
    async texto() { try { return textoJanelas(await porta("situacao")); } catch { return "JANELAS: indisponíveis agora; não afirme se há janela aberta."; } },
  };
}
/** chamada do banco (pg_net) quando há pedido parado e a Central já aceita: só emite o que o titular já tinha pedido. Sem modelo */
export async function rodadaNativa({ rpc, segredo, encaminhador }) {
  if ((await rpc("joana_janelas_retomada", { segredo })) !== true) return { status: 403 };
  const r = await encaminhador.retomar(); return { status: 200, feitos: r.map((i) => ({ tarefa: i.tarefa ?? null, ordem: i.ordem?.codigo ?? null, erro: i.erro ?? null })) };
}
export function textoJanelas(s) {
  if (!s?.ligado) return null; const L = [s.delegacao ? `JANELAS (lidas agora). Delegação ${s.delegacao.codigo} em vigor ${s.delegacao.permanente ? "sem prazo, até o titular revogar" : "até " + q(s.delegacao.ate)}:` : "JANELAS (lidas agora): não há delegação em vigor; abrir depende de assinatura do titular."];
  for (const a of s.agentes || []) L.push(`- ${nome(a.agente)}: ` + (a.janela ? `janela ${a.janela.codigo} aberta até ${q(a.janela.fim)}, ${a.janela.usados} de ${a.janela.quantidade} acionamentos usados${a.janela.delegada ? "" : " (assinada pelo titular)"}` : "sem janela aberta") + (a.pausa ? `; pausada: ${a.pausa.motivo}` : "") + (a.pronto ? "" : `; falta: ${a.faltas.map((f) => f.falta).join("; ")}`));
  return L.join("\n");
}
/** linha final, escrita pelo servidor */
export function reciboJanela(j) {
  if (j.incerto) return "Registro: comando de janela NÃO confirmado: a Central não respondeu. Nada pode ser afirmado; peça de novo.";
  if (j.duvida) return `Registro: nenhuma janela foi alterada. Não ficou claro o trecho "${j.duvida.replace(/"/g, "").slice(0, 90)}". Diga, por exemplo, "abra a janela do D1" ou "encerre a janela do D3". As janelas da delegação seguem automáticas; para parar, diga "pause as janelas do D1".`;
  if (j.nenhum) return "Registro: nenhuma janela foi alterada: não há desenvolvedor na delegação em vigor.";
  return "Registro: " + j.feitos.map(({ op, agente, r, incerto }) => { const n = nome(agente);
    if (incerto) return `${agente ? "janela do " + n : "delegação"}: resultado NÃO confirmado`;
    if (r.status >= 400) return `${agente ? `janela do ${n} não alterada` : "delegação não alterada"}: ${String(r.erro || r.status).replace(/\.$/, "")}${r.libera_em ? `; libera em ${q(r.libera_em)}` : ""}${r.pausado ? `; as janelas do ${n} ficam pausadas até você mandar retomar` : ""}`;
    if (op === "revogar") return "delegação revogada; as janelas delegadas foram encerradas e só uma nova assinatura sua as libera de novo";
    if (r.codigo === "ja_aberta") return `a janela do ${n} já estava aberta: ${r.janela}, até ${q(r.fim)}`;
    if (r.codigo === "aberta" || r.codigo === "renovada") return `janela do ${n} ${r.codigo}: ${r.janela}, ${r.quantidade} acionamento(s), até ${q(r.fim)}`;
    if (r.codigo === "encerrada") return `janela do ${n} encerrada; não reabro até você mandar retomar`;
    if (r.codigo === "retomado") return `janelas do ${n} liberadas de novo; abro quando houver trabalho`;
    return `${n}: ${r.codigo}`; }).join("; ") + ".";
}
