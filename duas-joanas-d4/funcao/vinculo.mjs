// D4 · VINCULO/1 (28/12/2026): a nativa conduz sozinha, com os mesmos assuntos da Joana do ChatGPT. Vai POR DENTRO de comContinuidade(): nenhum arquivo da nativa muda, só o index.ts.
// Lê public.joana_vinculo antes de responder e, depois da resposta gravada, anota a conversa no assunto. Desligado, porta fora do ar ou outra pessoa: tudo como antes. Sem chamada a mais ao modelo; nada aqui emite ordem.
export const VERSAO_VINCULO = "VINCULO/1";
const lista = (t, l) => (l?.length ? ` ${t}: ${l.join(" | ")}.` : "");
const ordens = (a) => (a.tarefas || []).flatMap((t) => (t.ordens_abertas || []).map((o) => `${o.codigo} (${o.para}, ${o.estado}, tarefa ${t.tarefa})`));
const cabeca = (a) => `${a.codigo} · ${a.titulo}${a.projeto ? ` (projeto ${a.projeto})` : ""}${a.situacao === "encerrado" ? " · ENCERRADO" : ""}`;
export function textoVinculo(v) {
  const L = ["VOCÊ CONDUZ SOZINHA:",
    "- Você e a Joana do ChatGPT são a mesma Joana, com a mesma memória. Conduza o assunto até o fim por aqui: responda, acompanhe e encaminhe pelas suas próprias regras. Não espere a outra ponta, não diga que depende dela e não mande o Renato voltar ao ChatGPT.",
    "- Só o Renato aprova. O que ele decidiu no ChatGPT e está abaixo já é sabido: siga, citando a data, sem perguntar de novo. Se a decisão daqui for diferente, vale a mais recente.",
    "- Registro de assunto é contexto, não é pedido: ordem nova continua dependendo do pedido dele nesta conversa. Se o assunto já tem ordem aberta, não encaminhe outra para o mesmo trabalho; diga qual é."];
  if (v.atual) { const o = ordens(v.atual); L.push(`ASSUNTO DESTA MENSAGEM: ${cabeca(v.atual)}`); for (const r of v.atual.registros || []) L.push(`· ${r.em}, no ${r.onde}: ${r.resumo}${lista("Decidido", r.decisoes)}${lista("Falta", r.pendencias)}`); L.push(o.length ? `· ORDENS ABERTAS AGORA: ${o.join("; ")}.` : "· Nenhuma ordem aberta agora neste assunto."); }
  if (v.outros?.length) { L.push("Outros assuntos em andamento (cite só se ele perguntar):"); for (const a of v.outros) { const r = a.registros?.[0], o = ordens(a); L.push(`· ${cabeca(a)}${r ? ` · ${r.em}, no ${r.onde}: ${r.resumo}` : ""}${o.length ? ` · ordens abertas: ${o.join("; ")}` : ""}`); } }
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
