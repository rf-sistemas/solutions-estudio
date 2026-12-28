// D1 · contexto atual (ORD-20261228-VXBHA74C, TSK-20261225-WR6XAD). A Joana nativa responde à mensagem de AGORA: mensagem neutra só é confirmada; assunto antigo não entra sem ser pedido; ordem "em execução" só com registro lido agora.
// JavaScript puro, sem credencial e sem escrita. Na dúvida, tudo aqui devolve o comportamento de antes (a trava de leitura continua segurando o que não reconhece).
const norm = (t) => String(t ?? "").normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase().replace(/\s+/g, " ").trim();

// ---- 1. mensagem neutra: TODAS as partes têm de ser cumprimento, agradecimento, aviso de teste ou pedido de confirmar o recebimento. Palavra desconhecida = não é neutra
const N = "(?: (?:n[oº°.]{0,2} |numero )?\\d{1,4})?(?: de \\d{1,4})?", SO = "(?:(?:so|apenas|somente) )?", MSG = "(?:(?:d?esta|d?essa|a|minha) )?mensagem(?: de teste)?" + N;
const CUMPRE = /^(?:(?:oi|ola|bom dia|boa tarde|boa noite|(?:muito )?obrigad[oa]|valeu)(?: joana)?)$/;
const TESTE = new RegExp(`^(?:(?:isto|isso|este|esta) e )?${SO}(?:(?:um|uma|mais um|mais uma|outro|outra|novo|nova|primeiro|segundo|primeira|segunda) )?(?:mensagem (?:simples )?de )?teste(?: simples| rapido)?(?: (?:de|do|da) (?:comunicacao|canal|conexao|envio|recebimento|mensagem|mensagens|conversa|chat))?${N}$`);
const TESTANDO = new RegExp(`^(?:estou )?${SO}testando(?: (?:a|o) (?:comunicacao|canal|conexao|envio|conversa|chat))?${N}$`);
const CONFIRMA_MSG = new RegExp(`^${SO}(?:me )?(?:confirme|confirma|responda|diga|avise)(?: (?:so|apenas|somente))?(?: que| se)? (?:(?:voce )?recebeu|(?:o )?recebimento|chegou)(?: ${MSG})?$|^(?:voce )?recebeu ${MSG}$|^${MSG} chegou$`);
const JUNTO = /^(?:joana|por favor|tudo bem|\d{1,4}|(?:voce )?recebeu|chegou)$/;   // só valem ao lado de uma das partes acima
const NADA = /^(?:e )?nao (?:e preciso |precisa )?(?:faca|fazer|execute|executar|encaminhe|encaminhar|emita|emitir|acione|acionar) nada$/;   // "não execute nada": continua sendo VETO na trava; aqui só não vira assunto
/** comVeto = aceita também a parte "não execute nada" */
export function neutra(texto, comVeto = false) {
  if (String(texto ?? "").length > 300) return false;
  const p = norm(texto).split(/[.,;:!?()«»"]+|\s[-–—]\s/).map((x) => x.trim().replace(/^joana (?=\S)/, "")).filter(Boolean), base = (x) => CUMPRE.test(x) || TESTE.test(x) || TESTANDO.test(x) || CONFIRMA_MSG.test(x);
  return p.some(base) && p.every((x) => base(x) || JUNTO.test(x) || (comVeto && NADA.test(x)));
}
/** a confirmação, escrita pelo servidor: diz QUAL mensagem chegou e nada mais */
export function confirmar(texto) {
  const t = String(texto).replace(/\s+/g, " ").trim(), s = /\b(bom dia|boa tarde|boa noite)\b/.exec(norm(t))?.[1], c = s ? s[0].toUpperCase() + s.slice(1) + "! " : /\b(?:obrigad[oa]|valeu)\b/.test(norm(t)) ? "De nada! " : "";
  return `${c}Mensagem recebida: «${t.length > 160 ? t.slice(0, 159) + "…" : t.replace(/[«»]/g, "")}».`;
}

// ---- 2. a mensagem fala do que está em curso? Pergunta curta, código, palavra de andamento ou palavra do título de um pedido = sim (o registro entra, como antes)
const OPERA = /\b(?:tsk|ord|mis|dem|d ?\d|dev|devs|desenvolvedor\w*|maestro|central|pts|painel|fila|orde[mn]s?|taref\w*|pedid\w*|demanda\w*|missao|missoes|etapa\w*|janela\w*|encaminh\w*|emit\w*|emiss\w*|acion\w*|dispar\w*|execu\w*|andamento|status|estado|situac\w*|curso|rodando|pront[oa]s?|parad[oa]s?|parou|pendent\w*|pendenc\w*|bloque\w*|suspen\w*|cancel\w*|veto\w*|retom\w*|continu\w*|prossig\w*|segu\w*|esper\w*|aguard\w*|audit\w*|parecer\w*|aprov\w*|entreg\w*|conclu\w*|termin\w*|comec\w*|inici\w*|corrig\w*|correc\w*|public\w*|implant\w*|prazo\w*|falta\w*|resum\w*|novidade\w*|proxim\w*|ultim\w*|anterior\w*|combin\w*|ficou|saiu|deu certo|resolv\w*|isso|isto|aquilo|ja|ainda)\b/;
const chaves = (t) => (norm(t).match(/[a-z0-9]{5,}/g) || []).map((w) => w.slice(0, 6));
export function sobreEstado(texto, itens = []) {
  const t = norm(texto); if ((t.match(/[a-z0-9]+/g) || []).length <= 3 || OPERA.test(t)) return true;
  const c = new Set(chaves(t)); return itens.some((i) => chaves(i?.titulo).some((w) => c.has(w)));
}
export const FORA = "ENCAMINHAMENTOS DESTE PEDIDO: fora do assunto da última mensagem. Responda SÓ à última mensagem. Não cite pedido parado, missão, veto, ordem ou tarefa de mensagens anteriores e não peça para retomar nada. Nesta resposta nada será encaminhado.";

const frases = (t) => String(t).split(/(?<=[.!?;])(?=\s)|(?=\n)/), COD = /\b(?:TSK-\d{8}-[0-9A-Z]{6}|(?:ORD|DEM)-\d{8}-[0-9A-Z]{8}|MIS-\d{8}-[0-9A-Z]{6})\b/, ANTIGO = /\bprossiga\b|\b(?:retomar|retomada|retome)\b|\bpedidos? (?:parad|suspens)|\bmissao (?:parad|suspens|vetad)/;
/** resposta a uma mensagem que não fala de andamento: sai a frase que puxa assunto antigo. Se só houver isso, fica como veio (e o registro entra, como antes) */
export function soDaMensagem(texto) { const r = frases(texto).filter((f) => !COD.test(f.toUpperCase()) && !ANTIGO.test(norm(f))).join("").trim(); return r.length >= 3 ? r : String(texto).trim(); }

// ---- 3. "em execução" só com registro lido agora
const CURSO = ["acionada", "recebida", "em_execucao"], ORD = /\bORD-\d{8}-[0-9A-Z]{8}\b/g, AG = { d1: "dev1-claude", d2: "desenvolvedor-2", d3: "desenvolvedor-3" };
const EM_CURSO = /\bem (?:execucao|andamento|curso)\b|\b(?:executando|trabalhando|rodando)\b|\bainda nao (?:foi |esta )?(?:termin|conclu|entreg|finaliz)/, NEGADO = /\b(?:nao|nem|nunca|nenhum[a]?|sem|estava|esteve|se|quando|caso)\b[^,;]*$/;
const emCurso = (s) => { const m = EM_CURSO.exec(s); return !!m && (m[0].startsWith("ainda nao") || !NEGADO.test(s.slice(0, m.index))); };
const hora = (t) => { const d = Date.parse(t); if (!Number.isFinite(d)) return ""; const x = new Date(d - 3 * 3600e3).toISOString(); return ` em ${x.slice(8, 10)}/${x.slice(5, 7)}/${x.slice(0, 4)} ${x.slice(11, 16)} (Bahia)`; };
const nome = (p) => Object.keys(AG).find((k) => AG[k] === p)?.toUpperCase() || p || "?", lidaEm = (r) => (r?.status === 200 && r.autorizado === true ? (r.tarefas || []).flatMap((t) => t.ordens || []) : []);
/** Só leitura. Tira a frase que diz "em execução" sobre ordem que o registro mostra encerrada, ou que não pôde ser lida. ler(codigos) → registros. Devolve { texto, linhas: [[código ou agente, o que o registro mostra]] }; roda ANTES da trava de promessas, que apagaria a frase sem dizer o estado */
export async function conferirEstado(texto, { estado, registros, itens = [], ler }) {
  const igual = { texto, linhas: [] }, titular = estado?.status === 200 && estado.autorizado === true; if (!titular && !(registros?.status === 200 && registros.autorizado === true)) return igual;
  const m = new Map(), por = (l) => { for (const o of l || []) if (o?.codigo) m.set(o.codigo, { ...m.get(o.codigo), ...o, estado: o.estado }); };
  if (titular) { por((estado.ultimas_concluidas || []).map((o) => ({ ...o, estado: "concluida" }))); por(estado.abertas_recentes); por(estado.em_curso); } por(itens.map((i) => i?.ordem)); por(lidaEm(registros));
  const doServidor = (f) => /^\s*Registro\b/.test(f), afirmadas = new Set(), alvo = [];
  for (const f of frases(texto)) { if (doServidor(f)) continue; let dono = [];
    for (const o of f.split(/[,;]\s|\s(?:e|mas|enquanto)\s/)) { const s = norm(o), c = o.toUpperCase().match(ORD) || []; const quem = /\bd ?([123])\b/.exec(s)?.[1]; if (c.length) dono = c; else if (quem) dono = ["d" + quem];
      if (emCurso(s)) for (const x of dono) { afirmadas.add(x); alvo.push([f, x]); } } }
  const faltam = [...afirmadas].filter((x) => x.startsWith("ORD-") && !m.has(x)).slice(0, 12); if (faltam.length && ler) por(lidaEm(await ler(faltam).catch(() => null)));
  const falsa = (x) => (x.startsWith("ORD-") ? !CURSO.includes(m.get(x)?.estado) : titular && !(estado.em_curso || []).some((o) => o.para === AG[x]) && (estado.ultimas_concluidas || []).some((o) => o.para === AG[x])),   // sem nenhuma ordem conhecida do agente, quem julga é a trava de promessas, como antes
    erradas = [...afirmadas].filter(falsa); if (!erradas.length) return igual;
  const diz = (x) => { const o = m.get(x); if (x.startsWith("ORD-")) return o ? `ordem ${x} (${nome(o.para)}): ${o.estado}${o.estado === "concluida" ? hora(o.concluida_em) : ""}` : `ordem ${x}: não foi lida agora; não confirmo que esteja em execução`;
    const u = (estado.ultimas_concluidas || []).find((z) => z.para === AG[x]); return `${x.toUpperCase()}: nenhuma ordem em curso agora${u ? `; última concluída ${u.codigo}${hora(u.concluida_em)}` : ""}`; };
  const fora = new Set(alvo.filter(([, x]) => erradas.includes(x)).map(([f]) => f));
  return { texto: frases(texto).filter((f) => !fora.has(f)).join("").replace(/\n{3,}/g, "\n\n").trim(), linhas: erradas.map((x) => [x, diz(x)]) };
}
/** o registro entra no fim, menos o que outra linha "Registro" da resposta já diz */
export function porEstado(texto, linhas, max = 4000) {
  const ditos = String(texto).split("\n").filter((l) => /^\s*Registro\b/.test(l)).join("\n"), l = linhas.filter(([x]) => !ditos.includes(x)).map(([, d]) => d); if (!l.length) return texto;
  const reg = `Registro (lido agora): ${l.join("; ")}.`; return (String(texto).slice(0, max - reg.length - 2).trim() + "\n\n" + reg).trim();
}
