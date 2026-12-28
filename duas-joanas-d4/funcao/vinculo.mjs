// D4 · VINCULO/2 (28/12/2026): a nativa conduz sozinha, com os mesmos assuntos da Joana do ChatGPT. Vai POR DENTRO de comContinuidade(): nenhum arquivo da nativa muda, só o index.ts.
// Lê public.joana_vinculo antes de responder e, depois da resposta gravada, anota a conversa no assunto. Desligado, porta fora do ar ou outra pessoa: tudo como antes. Sem chamada a mais ao modelo; nada aqui emite ordem.
export const VERSAO_VINCULO = "VINCULO/2";
export const LIMITE = 8000;   // caracteres que o vínculo soma ao pedido, no pior caso
const lista = (t, l) => (l?.length ? ` ${t}: ${l.join(" | ")}.` : "");
const abertas = (a) => (a.tarefas || []).flatMap((t) => (t.ordens_abertas || []).map((o) => `${o.codigo} (${o.para}, ${o.estado}, tarefa ${t.tarefa})`));
const primeiras = (l, n) => l.slice(0, n).join("; ") + (l.length > n ? `; e mais ${l.length - n}` : "");
const ultimas = (a) => (a.tarefas || []).flatMap((t) => (t.ultimas || []).filter((o) => !(t.ordens_abertas || []).some((x) => x.codigo === o.codigo)).map((o) => `${o.codigo} (${o.que}, ${o.para}): ${o.estado}${o.em ? ` em ${o.em}` : ""}${o.resultado ? `. ${o.resultado}` : ""}`));
const semOrdem = (a) => (a.tarefas || []).filter((t) => t.espera && !(t.ordens_abertas || []).length).map((t) => `${t.tarefa}: ${t.espera}`);
const cabeca = (a) => `${a.codigo} · ${a.titulo}${a.projeto ? ` (projeto ${a.projeto})` : ""}${a.situacao === "encerrado" ? " · ENCERRADO" : ""}`;
// no ChatGPT quem escreve é a outra Joana: não é frase do Renato. No Estúdio, o registro é a mensagem dele, palavra por palavra
const registro = (r) => `· ${r.em}, no ${r.onde}: ${r.resumo}${lista(r.onde === "ChatGPT" ? "Registrado no ChatGPT como decisão" : "Decisão", r.decisoes)}${lista("Falta", r.pendencias)}`;
export function textoVinculo(v) {
  const L = ["VOCÊ CONDUZ SOZINHA:",
    "- Você e a Joana do ChatGPT são a mesma Joana, com a mesma memória. Conduza o assunto até o fim por aqui: responda, acompanhe e encaminhe pelas suas próprias regras. Não espere a outra ponta, não diga que depende dela e não mande o Renato voltar ao ChatGPT.",
    "- Só o Renato aprova. O que está «registrado no ChatGPT como decisão» foi escrito pela outra Joana, não é frase dele: apresente assim, com a data. Antes de agir por causa disso, confirme com ele numa pergunta só; se ele já confirmou no Estúdio, não pergunte de novo. Se houver diferença, vale o que ele disse por último.",
    "- Registro de assunto é contexto, não é pedido: ordem nova continua dependendo do pedido dele nesta conversa. Se o assunto já tem ordem aberta, não encaminhe outra para o mesmo trabalho; diga qual é.",
    "- Pedido de trabalho dele abre o assunto sozinho depois da sua resposta; não peça para ele registrar."];
  let resta = LIMITE - L.join("\n").length; const por = (t) => { if (t.length + 1 > resta) return false; L.push(t); resta -= t.length + 1; return true; };
  const a = v.atual;
  if (a) {
    por(`ASSUNTO DESTA MENSAGEM: ${cabeca(a)}`);
    if (v.comando === "encerrar") por("· Esta mensagem ENCERRA o assunto: confirme em uma linha."); else if (v.comando === "reabrir") por("· Esta mensagem REABRE o assunto: confirme em uma linha.");
    else if (v.comando === "nao_claro") por(`· A mensagem fala em abrir ou encerrar, mas não é comando claro: o assunto continua ${a.situacao}. Se ele quiser mudar, basta escrever «${a.situacao === "encerrado" ? "Reabra" : "Encerre"} o assunto ${a.codigo}», sem condição.`);
    else if (a.situacao === "encerrado") por("· Consultar não reabre: o assunto segue encerrado.");
    for (const m of a.missoes || []) por(`· Missão ${m.codigo}: ${m.estado}, etapa ${m.etapa} de ${m.etapas}.`);
    const o = abertas(a), u = ultimas(a), e = semOrdem(a); por(o.length ? `· ORDENS ABERTAS AGORA: ${primeiras(o, 6)}.` : "· Nenhuma ordem aberta agora neste assunto.");
    if (e.length) por(`· Ainda sem ordem: ${primeiras(e, 3)}.`); if (u.length) por(`· ÚLTIMO RESULTADO: ${primeiras(u, 4)}`);
    // o mais novo primeiro a caber; na tela, em ordem de data
    const cabem = []; let faltou = a.mais_antigos || 0; for (const r of [...(a.registros || [])].reverse()) { const t = registro(r); if (faltou === (a.mais_antigos || 0) && t.length + 1 <= resta - 200) { cabem.unshift(t); resta -= t.length + 1; } else faltou++; }
    L.push(...cabem); if (faltou) por(`· Há mais ${faltou} registro(s) antigo(s) neste assunto, fora daqui por tamanho.`);
  }
  if (v.outros?.length) { let titulo = false; for (const x of v.outros) { const r = x.registros?.[0], o = abertas(x), t = `· ${cabeca(x)}${r ? ` · ${r.em}, no ${r.onde}: ${r.resumo}` : ""}${o.length ? ` · ordens abertas: ${primeiras(o, 2)}` : ""}`; if (!titulo) titulo = por("Outros assuntos em andamento (cite só se ele perguntar):"); if (!titulo || !por(t)) break; } }
  return L.join("\n");
}
const ANTES = "\n\nMEMÓRIA AUTOMÁTICA:";   // a instrução da anotação continua por último
export function comVinculo(msg, dep) {
  let v = null; const porta = (op) => dep.rpc("joana_vinculo", { op, p: { protocolo: msg.protocolo, seq: msg.seq } });
  const rpc = async (fn, args) => {
    if (fn === "joana_integral" && args?.op === "contexto") { const [x, c] = await Promise.all([dep.rpc(fn, args), porta("contexto").catch(() => null)]); if (x?.status === 200 && c?.status === 200 && c.ligado && c.titular) v = c; return x; }
    const r = await dep.rpc(fn, args);
    if (v && fn === "estudio_joana" && args?.op === "responder" && [200, 201].includes(r?.status ?? 200)) {   // a resposta já está gravada: falhar aqui nunca a desfaz
      try { await porta("anotar"); } catch { try { await porta("anotar"); } catch (e) { console.log(JSON.stringify({ v: VERSAO_VINCULO, protocolo: msg.protocolo, seq: msg.seq, erro_anotar: String(e?.message || e).slice(0, 200) })); } }
    }
    return r;
  };
  const modelo = async function* (pedido) {
    if (!v) { yield* dep.modelo(pedido); return; }
    const i = String(pedido.instructions || ""), k = i.lastIndexOf(ANTES), t = "\n\n" + textoVinculo(v);
    yield* dep.modelo({ ...pedido, instructions: k < 0 ? i + t : i.slice(0, k) + t + i.slice(k) });
  };
  return { ...dep, rpc, modelo };
}
