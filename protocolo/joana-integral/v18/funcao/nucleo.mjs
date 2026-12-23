// Joana integral · núcleo da função do Estúdio (D1, 21/12/2026; v1.3: responde_a + login_mcp na porta do D4; v1.6, 22/12: PAINEL DO SOLUTIONS —
// v1.8.1, 22/12: ajustes da homologação real — a conversa em andamento não responde a si mesma, protocolo e data da Bahia em cada achado,
// consulta de leitura sem pedir permissão, horários do painel na Bahia —
// v1.8, 22/12: MEMÓRIA DE LONGO PRAZO — busca pelo assunto da mensagem (public.joana_memoria_busca) e ferramenta buscar_memoria, só leitura —
// v1.7, 22/12: CONTINUIDADE — mesma memória e mesmo painel da Joana do ChatGPT; documentos, projetos e linha do tempo; camada profunda opcional —
// regras, equipe, Maestro e demandas lidos em paralelo com o contexto, e a ferramenta consultar_maestro, só de leitura). JavaScript puro: roda no Deno (função do Supabase) e no Node (testes).
// Recebe {protocolo, seq} do gatilho imediato, monta o contexto (memória + conversa) pela porta public.joana_integral, chama o modelo
// com streaming, grava o rascunho enquanto escreve (a tela recebe pelo Realtime) e, no fim, responde pela MESMA porta da Joana de hoje
// (public.estudio_joana 'responder'), que mantém a cadeia de eventos. Nada de credencial aqui: tudo injetado.
export const VERSAO = "JOANA-INTEGRAL/1";
const PAUSA_RASCUNHO_MS = 200, MAX_TEXTO = 4000, MAX_RODADAS_FERRAMENTA = 2;

export const INSTRUCOES_BASE = [
  "Você é a Joana, coordenadora geral do Solutions Estúdio, falando com o Renato (titular) ou com quem abriu o pedido.",
  "Você é a MESMA Joana que atende o Renato no ChatGPT: as duas pontas usam a mesma memória aprovada e o mesmo painel do Solutions. O que não estiver na memória, no painel ou na conversa você não sabe — diga isso, sem fingir lembrar.",
  "Responda em português do Brasil, de forma objetiva e curta, com o resultado primeiro.",
  "Use só o que está no contexto: regras, memória aprovada, PAINEL DO SOLUTIONS (Maestro, equipe, demandas) e a conversa. Se não souber, diga o que falta e proponha como descobrir. Não invente fatos, números, commits, nomes nem prazos.",
  "Antes de responder sobre andamento, distribuição, desenvolvedores, prazos ou de propor encaminhar algo, consulte o PAINEL: diga o estado no Maestro (tarefa, estado, executor, atualização) e o que está bloqueado. Se o painel não bastar e a ferramenta consultar_maestro estiver disponível, use-a.",
  "O painel é um retrato do momento (veja a hora dele); diga isso quando a pessoa precisar decidir com base nele.",
  "Consultas de LEITURA (memória, painel, Maestro, buscar_memoria) já estão autorizadas: faça direto, sem pedir permissão. Confirmação só para AÇÕES (emitir ordem, aprovar, implantar, gastar).",
  "Datas e horas sempre no horário da Bahia (dd/mm/aaaa hh:mm). Ao citar um registro, diga o protocolo exato (DEM-…, TSK-…) quando houver.",
  "A seção RECUPERADO DA MEMÓRIA DE LONGO PRAZO traz registros antigos achados pelo assunto da mensagem (memória, regras, demandas, conversas, documentos, propostas, tarefas). Vigente prevalece sobre histórico; histórico mostra o que foi dito na época, não o que vale hoje. Cite a origem e a data. Se não houver registro, diga que não encontrou — não suponha. Se precisar ir mais fundo (outro assunto, período ou pessoa) e a ferramenta buscar_memoria estiver disponível, use-a.",
  "Quando o Renato definir uma regra permanente, tomar uma decisão ou passar um contexto que deva valer depois, chame propor_memoria: a memória só passa a valer depois que ele aprovar no Estúdio. Diga isso na resposta.",
  "Nesta versão você não executa ações (emitir ordens, aprovar, implantar, gastar): descreva o próximo passo e peça a confirmação no Estúdio.",
].join("\n");

export const FERRAMENTA_MAESTRO = {
  type: "function", name: "consultar_maestro", strict: true,
  description: "Consulta SÓ DE LEITURA no Maestro (PTS): detalhe de tarefas por id, executor, estado ou projeto. Não altera nada.",
  parameters: { type: "object", additionalProperties: false, required: ["tarefa", "executor", "estado", "projeto"], properties: {
    tarefa: { type: ["string", "null"], description: "id da tarefa, ex.: TSK-20261221-EPWFC3" },
    executor: { type: ["string", "null"], description: "ex.: dev1-claude, desenvolvedor-2" },
    estado: { type: ["string", "null"], description: "ex.: atribuida, aguardando_aprovacao, erro" },
    projeto: { type: ["string", "null"] } } },
};
export const FERRAMENTAS = [{
  type: "function", name: "propor_memoria", strict: true,
  description: "Propõe um item para a memória permanente do Solutions. Fica PENDENTE até o Renato aprovar.",
  parameters: { type: "object", additionalProperties: false, required: ["escopo", "tipo", "texto"], properties: {
    escopo: { type: "string", description: "global | projeto:<id> | demanda:<protocolo>" },
    tipo: { type: "string", enum: ["regra", "decisao", "contexto", "preferencia", "fato"] },
    texto: { type: "string", description: "o item, em uma frase, com as palavras do Renato" } } },
}, FERRAMENTA_MAESTRO, {
  type: "function", name: "buscar_memoria", strict: true,
  description: "Busca SÓ DE LEITURA na memória de longo prazo do Solutions (memória aprovada, regras, demandas, conversas, documentos, propostas, tarefas) por assunto, período e pessoa, com a origem de cada registro. Vigente vem primeiro.",
  parameters: { type: "object", additionalProperties: false, required: ["consulta", "desde", "ate", "pessoa"], properties: {
    consulta: { type: "string", description: "assunto em palavras simples" },
    desde: { type: ["string", "null"], description: "AAAA-MM-DD" }, ate: { type: ["string", "null"], description: "AAAA-MM-DD" },
    pessoa: { type: ["string", "null"] } } },
}];

/** v1.8: palavras que não justificam buscar (cumprimento, agradecimento, confirmação curta) */
export const RE_TRIVIAL = /^\s*(oi|ol[aá]|bom dia|boa tarde|boa noite|obrigad[oa]|valeu|ok|okay|certo|blz|beleza|sim|n[aã]o|entendi|recebi|perfeito|show)\b[\s!.?,]*$/i;
/** v1.8: o texto que vira consulta (a última mensagem de quem pediu; nada se for trivial ou curta demais) */
export function consultaDe(ctx) {
  const t = [...(ctx.conversa || [])].reverse().find((h) => h.autor === "solicitante")?.texto || "";
  const c = t.replace(/\s+/g, " ").trim();
  return c.length < 12 || RE_TRIVIAL.test(c) ? null : c.slice(0, 300);
}
/** v1.8: a seção do pedido com o que a busca recuperou (sem repetir o que já está na memória aprovada do contexto) */
export function textoRecuperado(rec, ctx) {
  if (rec === undefined || rec === null) return null;
  if (!rec || rec.status !== 200) return "RECUPERADO DA MEMÓRIA DE LONGO PRAZO: busca indisponível agora — não afirme nada antigo que não esteja acima.";
  const ja = new Set((ctx.memoria || []).map((m) => curto(m.texto, 400)));
  const itens = (rec.itens || []).filter((i) => !(i.fonte === "memoria" && i.vigente && ja.has(curto(i.trecho, 400))));
  if (!itens.length) return "RECUPERADO DA MEMÓRIA DE LONGO PRAZO: nada encontrado sobre o assunto desta mensagem" + (rec.total ? " além do que já está acima." : ". Se perguntarem algo antigo, diga que não há registro.");
  const L = ["RECUPERADO DA MEMÓRIA DE LONGO PRAZO (achado pelo assunto da mensagem; vigente prevalece; cite origem e data):"];
  for (const i of itens.slice(0, 6)) L.push(`- [${i.vigente ? "VIGENTE" : String(i.situacao || "histórico").toUpperCase()}] ${i.fonte}${i.protocolo ? " · protocolo " + i.protocolo : ""} · ${curto(i.origem, 90)} · ${i.data || bahia(i.em) || "sem data"} (Bahia) · ${i.projeto}: ${curto(i.trecho, 320)}`);
  if (rec.total > itens.length) L.push(`(${rec.total} registros no total sobre o assunto; use buscar_memoria para ver mais, se disponível)`);
  return L.join("\n");
}

const curto = (x, n) => String(x ?? "").replace(/\s+/g, " ").trim().slice(0, n);
/** v1.8.1: horário da Bahia (UTC-3, sem horário de verão) em dd/mm/aaaa hh:mm */
export const bahia = (t) => { const d = Date.parse(t); if (!Number.isFinite(d)) return null; const x = new Date(d - 3 * 3600e3).toISOString();
  return `${x.slice(8, 10)}/${x.slice(5, 7)}/${x.slice(0, 4)} ${x.slice(11, 16)}`; };
const quando = (t) => bahia(t) ? bahia(t) + " (Bahia)" : "sem registro";
/** v1.6: o painel (porta joana_integral_painel 'painel') em texto curto; sem painel, uma linha dizendo que não há — a Joana nunca supõe */
export function textoPainel(pn) {
  if (!pn || pn.status !== 200) return { regras: "(indisponíveis agora)", painel: "PAINEL DO SOLUTIONS: indisponível agora — não afirme nada sobre o Maestro, a equipe ou as demandas." };
  const regras = (pn.regras || []).map((r) => `- ${curto(r.titulo, 120)}: ${curto(r.texto, 1200)}`).join("\n") || "(nenhuma vigente)";
  const L = [`PAINEL DO SOLUTIONS (retrato de ${quando(pn.em)}):`];
  if (pn.maestro) {
    const pe = Object.entries(pn.maestro.por_estado || {}).map(([k, v]) => `${k} ${v}`).join(", ");
    L.push(`Maestro (PTS) — tarefas por estado: ${pe || "nenhuma"}; última atualização ${quando(pn.maestro.ultima_atualizacao)}.`);
    for (const t of pn.maestro.abertas || []) L.push(`- ${t.id} · ${t.projeto} · ${t.estado} · executor ${t.executor || "?"}${t.revisor ? " · revisor " + t.revisor : ""}${t.demanda ? " · demanda " + t.demanda : ""} · ${quando(t.atualizado)} · ${curto(t.titulo, 120)}${t.bloqueio ? " · BLOQUEIO: " + curto(t.bloqueio, 160) : ""}`);
  } else L.push("Maestro (PTS): sem dados neste ambiente.");
  if (pn.equipe) { L.push("Equipe/agentes no Maestro (situação · último sinal):"); for (const a of pn.equipe) L.push(`- ${a.id}: ${a.ativo ? "" : "inativo · "}${a.situacao || "?"} · ${a.modo || "?"} · ${quando(a.ultimo_sinal)}`); }
  if (pn.demandas) { L.push("Demandas abertas (mais recentes):"); for (const d of pn.demandas) L.push(`- #${d.id} · ${d.projeto} · ${d.status}${d.prioridade ? " · " + d.prioridade : ""} · ${curto(d.titulo, 120)}`); }
  if (pn.sugestoes_maestro) L.push(`Sugestões do Maestro pendentes: ${pn.sugestoes_maestro.length}.`);
  // v1.7: o que a Joana do ChatGPT lê pelo MCP (ferramentas arquitetura e projetos) e o que aconteceu nos últimos 14 dias
  if (pn.projetos) L.push("Projetos: " + pn.projetos.map((p) => `${p.id} (${curto(p.nome, 60)}${p.versao != null ? " v" + p.versao : ""}${p.ativo === false ? ", inativo" : ""})`).join("; ") + ".");
  if (pn.documentos) {
    L.push("Documentos de referência: " + (pn.documentos.lista || []).map((d) => `${d.chave} (v${d.versao}, ${quando(d.atualizado)})`).join("; ") + ".");
    if (pn.documentos.arquitetura_atual) L.push("Arquitetura registrada (documento arquitetura-atual; pode estar desatualizado — veja a data): " + curto(pn.documentos.arquitetura_atual, 2500));
  }
  if (pn.historico && pn.historico.length) { L.push("Linha do tempo (14 dias, mais recente primeiro):"); for (const h of pn.historico) L.push(`- ${quando(h.em)} · ${h.fonte} · ${curto(h.ref, 40)} · ${curto(h.tipo, 30)} · ${curto(h.quem, 30)} · ${curto(h.texto, 140)}`); }
  if (pn.memoria_pendente) L.push(`Memória pendente de aprovação do Renato: ${pn.memoria_pendente} itens (não valem até ele aprovar).`);
  return { regras, painel: L.join("\n") };
}

/** instruções + entrada do modelo a partir do contexto (memória ativa primeiro, depois a conversa) */
/** v1.7: camada profunda (opcional, desligada por padrão): coordenação, estratégia, distribuição e pedidos longos vão ao modelo maior
 *  quando o Renato o configurar (joana_memoria.config modelo_profundo); o resto continua no modelo rápido. */
export const RE_PROFUNDO = /\b(maestro|distribu|coorden|estrat|arquitet|prioridad|planej|decid|decis|encaminh|equipe|desenvolvedor|d[1-9]\b|prazo|cronograma|custo|or[cç]amento|riscos?)/i;
export function escolherModelo(ctx, painel) {
  const prof = painel?.modelos?.profundo, ultima = [...(ctx.conversa || [])].reverse().find((h) => h.autor === "solicitante")?.texto || "";
  if (prof && (RE_PROFUNDO.test(ultima) || ultima.length > 400)) return { modelo: prof, esforco: painel.modelos.esforco_profundo || "low", camada: "profunda" };
  return { modelo: ctx.modelo, esforco: ctx.esforco, camada: "rapida" };
}
export function montarPedido(ctx, painel = undefined, recuperado = undefined) {
  const mem = (ctx.memoria || []).map((m) => `- [${m.escopo}] ${m.tipo}: ${m.texto}`).join("\n");
  // v1.6: parte fixa primeiro (instruções + regras) para o provedor reaproveitar o prefixo; depois memória, painel e o pedido
  const tp = painel === undefined ? null : textoPainel(painel);
  const instructions = INSTRUCOES_BASE + (tp ? "\n\nREGRAS VIGENTES DO ECOSSISTEMA:\n" + tp.regras : "") +
    "\n\nMEMÓRIA APROVADA PELO RENATO (vale acima de tudo):\n" + (mem || "(vazia)") + (tp ? "\n\n" + tp.painel : "") +
    ((tr) => (tr ? "\n\n" + tr : ""))(textoRecuperado(recuperado, ctx)) +
    `\n\nPEDIDO ${ctx.protocolo} · projeto ${ctx.projeto} · situação ${ctx.situacao} · tarefas ligadas: ${(ctx.tarefas || []).join(", ") || "nenhuma"}` +
    `\nQuem fala: ${ctx.solicitante_nome}. Protocolo para escopo de demanda: demanda:${ctx.protocolo}.`;
  const input = (ctx.conversa || []).map((h) => ({
    role: h.autor === "joana" ? "assistant" : "user",
    content: h.autor === "joana" || h.autor === "solicitante" ? h.texto : `[${h.tipo} · ${h.autor}] ${h.texto}`,
  }));
  const m = painel === undefined ? { modelo: ctx.modelo, esforco: ctx.esforco } : escolherModelo(ctx, painel);
  return { model: m.modelo, instructions, input, tools: FERRAMENTAS, stream: true, store: false, max_output_tokens: 1200, reasoning: { effort: m.esforco || "low" } };
}

/** idem da resposta: determinístico por mensagem (o 'responder' do Estúdio exige ^[a-z]{3}-[0-9a-f]{24}$ e não duplica) */
export async function idemDe(protocolo, seq, sha256hex) { return "jin-" + (await sha256hex(`${protocolo}|${seq}`)).slice(0, 24); }

/**
 * @param msg {protocolo, seq}
 * @param dep { rpc(fn, args), modelo(pedido) → AsyncIterable<evento SSE da Responses API>, sha256hex(t), agora() → ms }
 */
export async function responder(msg, dep) {
  const t0 = dep.agora(), r = (op, p) => dep.rpc("joana_integral", { op, p });
  // v1.6: o painel é lido EM PARALELO com o contexto (só leitura); falha do painel não impede a resposta, vira aviso no texto
  const [ctx, painel] = await Promise.all([r("contexto", { protocolo: msg.protocolo, seq: msg.seq }),
    dep.rpc("joana_integral_painel", { op: "painel", p: {} }).catch((e) => ({ status: 500, erro: String(e?.message || e) }))]);
  if (ctx.status !== 200) return { feito: false, motivo: `contexto ${ctx.status}: ${ctx.erro}` };
  if (!ctx.ligada) return { feito: false, motivo: "Joana integral desligada" };
  const base = { protocolo: msg.protocolo, seq: msg.seq };
  if (Number(ctx.gasto_hoje_usd) >= Number(ctx.teto_dia_usd)) {
    await r("rascunho", { ...base, texto: "", erro: `limite de gasto do dia atingido (US$ ${ctx.teto_dia_usd})` });
    return { feito: false, motivo: "teto diário" };
  }
  // v1.8: a busca de longo prazo (só leitura, só o projeto do pedido + global) corre junto com o 1º rascunho; falha vira aviso no texto
  const consulta = consultaDe(ctx), busca = (p) => dep.rpc("joana_memoria_busca", { op: "buscar", p: { ...p, excluir_protocolo: msg.protocolo, projetos_permitidos: [String(ctx.projeto || "").toLowerCase()].filter(Boolean) } })
    .catch((e) => ({ status: 500, erro: String(e?.message || e) }));
  const [, recuperado] = await Promise.all([r("rascunho", { ...base, texto: "" }),   // a tela já mostra "Joana escrevendo…"
    consulta ? busca({ consulta, limite: 6, vigentes_primeiro: true }) : Promise.resolve(undefined)]);
  const pedido = montarPedido(ctx, painel, recuperado);
  let texto = "", ultimo = 0, primeiro = null, tin = 0, tout = 0, extra = [];
  const salvar = async (forcar) => { if (forcar || dep.agora() - ultimo >= PAUSA_RASCUNHO_MS) { ultimo = dep.agora(); await r("rascunho", { ...base, texto: texto.slice(0, MAX_TEXTO) }); } };
  try {
    for (let rodada = 0; rodada <= MAX_RODADAS_FERRAMENTA; rodada++) {
      const chamadas = [];
      for await (const ev of dep.modelo({ ...pedido, input: [...pedido.input, ...extra] })) {
        if (ev.type === "response.output_text.delta") { texto += ev.delta; if (primeiro === null) primeiro = dep.agora() - t0; await salvar(false); }
        else if (ev.type === "response.output_item.done" && ev.item?.type === "function_call") chamadas.push(ev.item);
        else if (ev.type === "response.completed") { tin += ev.response?.usage?.input_tokens ?? 0; tout += ev.response?.usage?.output_tokens ?? 0; }
        else if (ev.type === "response.failed" || ev.type === "error") throw new Error(ev.response?.error?.message || ev.message || "falha do modelo");
      }
      if (!chamadas.length) break;
      for (const c of chamadas) {
        let saida;
        if (c.name === "propor_memoria") {
          let a; try { a = JSON.parse(c.arguments || "{}"); } catch { a = {}; }
          const x = await r("propor", { escopo: a.escopo, tipo: a.tipo, texto: a.texto, origem_ref: `${msg.protocolo}#${msg.seq}` }).catch((e) => ({ status: 500, erro: String(e.message || e) }));
          saida = x.status === 201 ? { item: x.item, situacao: "pendente de aprovação do Renato" } : { erro: x.erro || "recusado" };
        } else if (c.name === "consultar_maestro") {
          let a; try { a = JSON.parse(c.arguments || "{}"); } catch { a = {}; }
          saida = await dep.rpc("joana_integral_painel", { op: "consulta", p: { tarefa: a.tarefa ?? null, executor: a.executor ?? null, estado: a.estado ?? null, projeto: a.projeto ?? null } })
            .catch((e) => ({ status: 500, erro: String(e?.message || e) }));
        } else if (c.name === "buscar_memoria") {
          let a; try { a = JSON.parse(c.arguments || "{}"); } catch { a = {}; }
          saida = await busca({ consulta: String(a.consulta || "").slice(0, 300), desde: a.desde ?? null, ate: a.ate ?? null, pessoa: a.pessoa ?? null, limite: 8 });
        } else saida = { erro: "ferramenta desconhecida" };
        extra.push({ type: "function_call", call_id: c.call_id, name: c.name, arguments: c.arguments }, { type: "function_call_output", call_id: c.call_id, output: JSON.stringify(saida) });
      }
    }
    texto = texto.trim();
    if (texto.length < 3) throw new Error("o modelo não produziu texto");
    if (texto.length > MAX_TEXTO) texto = texto.slice(0, MAX_TEXTO - 40) + "\n[resposta cortada no limite de 4000 caracteres]";
    const idem = await idemDe(msg.protocolo, msg.seq, dep.sha256hex);
    // v1.3 (C-1 do D8): responde_a liga a resposta à MENSAGEM (D4 v5.2+: a caixa não duplica; v4 ignora o campo) e, quando houver,
    // o login técnico de papel 'joana' (D4 v5.1+ CV-2). Já respondida por outro caminho: não grava nada e não é falha.
    const pr = { protocolo: msg.protocolo, idem, texto, responde_a: msg.seq };
    if (dep.login_mcp) pr.login_mcp = dep.login_mcp;
    const resp = await dep.rpc("estudio_joana", { op: "responder", p: pr });
    if (resp.status === 200 && resp.ja_respondida) {
      await r("rascunho", { ...base, texto: texto.slice(0, MAX_TEXTO), erro: "já respondida por outro caminho" }).catch(() => {});
      return { feito: false, motivo: "contexto 409: já respondida por outro caminho" };
    }
    if (![200, 201].includes(resp.status)) throw new Error(`responder ${resp.status}: ${resp.erro}`);
    await r("rascunho", { ...base, texto, final: true });
    const total = dep.agora() - t0;
    await r("uso", { ...base, modelo: pedido.model, tokens_entrada: tin, tokens_saida: tout, ms_primeiro: primeiro ?? total, ms_total: total });
    return { feito: true, ms_primeiro: primeiro, ms_total: total, tokens_entrada: tin, tokens_saida: tout };
  } catch (e) {
    await r("rascunho", { ...base, texto: texto.slice(0, MAX_TEXTO), erro: String(e.message || e).slice(0, 300) }).catch(() => {});
    return { feito: false, motivo: String(e.message || e) };
  }
}

/** leitor do streaming da Responses API (SSE "event:/data:") — usado pela função real; os testes usam um servidor que fala o mesmo formato */
export async function* lerSSE(corpo) {
  const dec = new TextDecoder(); let buf = "";
  for await (const pedaco of corpo) {
    buf += typeof pedaco === "string" ? pedaco : dec.decode(pedaco, { stream: true });
    let i; while ((i = buf.indexOf("\n\n")) >= 0) {
      const bloco = buf.slice(0, i); buf = buf.slice(i + 2);
      const dados = bloco.split("\n").filter((l) => l.startsWith("data:")).map((l) => l.slice(5).trim()).join("\n");
      if (!dados || dados === "[DONE]") continue;
      try { yield JSON.parse(dados); } catch { /* bloco inválido é ignorado */ }
    }
  }
}
export function modeloOpenAI(fetchFn, chave, url = "https://api.openai.com/v1/responses") {
  return async function* (pedido) {
    const r = await fetchFn(url, { method: "POST", headers: { authorization: `Bearer ${chave}`, "content-type": "application/json" }, body: JSON.stringify(pedido) });
    if (!r.ok) throw new Error(`OpenAI ${r.status}: ${(await r.text()).slice(0, 200)}`);
    yield* lerSSE(r.body);
  };
}
