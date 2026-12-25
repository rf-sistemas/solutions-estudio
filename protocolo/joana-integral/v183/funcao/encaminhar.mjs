// v1.8.3: do pedido do titular a UMA tarefa e UMA ordem, com retorno à mesma conversa. O banco decide e guarda; aqui só se orquestra.
import { classificar } from "./intencao.mjs";
import { bahia } from "./nucleo.mjs";
export const FERRAMENTA_ENCAMINHAR = {
  type: "function", name: "encaminhar_desenvolvimento", strict: true,
  description: "Registra o pedido de desenvolvimento DESTA mensagem do titular no Maestro (tarefa) e, se a Central puder, emite a ordem ao D1. Use só quando o titular PEDIU que algo seja desenvolvido, corrigido ou encaminhado. Não use para pergunta, ideia ou consulta. Quem executa, limites e permissões são fixos.",
  parameters: { type: "object", additionalProperties: false, required: ["titulo", "objetivo"], properties: {
    titulo: { type: "string", description: "o que desenvolver, em até 120 caracteres" },
    objetivo: { type: "string", description: "o que deve ficar pronto e como conferir, só com o que o titular disse" } } },
};
const erro = (e) => String(e?.message || e).slice(0, 200), q = (t) => (bahia(t) ? bahia(t) + " (Bahia)" : "sem hora");
export function criarEncaminhador({ rpc, emitir }) {
  const porta = (op, p) => rpc("joana_encaminhar", { op, p });
  /** tenta emitir a ordem da intenção; resposta perdida em qualquer ponto é reconciliada pelo que a Central tem */
  async function continuar(id) {
    const s = await porta("reservar_ordem", { id }); if (s?.status !== 200 && !s?.item) throw new Error(s?.erro || "sem resposta da porta"); if (!s.pode) return s.item;
    let motivo = null; try { motivo = (await emitir(s.ordem))?.motivo ?? null; } catch (e) { motivo = "falha na emissão: " + erro(e); }
    const f = () => porta("concluir_ordem", { id, reserva: s.reserva, motivo });
    let c; try { c = await f(); } catch { c = await f(); }
    if (!c?.item) throw new Error(c?.erro || "resultado não gravado"); return c.item;
  }
  async function registrar(msg, a) {
    const f = () => porta("registrar", { protocolo: msg.protocolo, seq: msg.seq, titulo: String(a?.titulo || "").slice(0, 200), objetivo: String(a?.objetivo || "").slice(0, 2000) });
    const recusa = (e) => /RECUSA_ENCAMINHAR: (.*)/.exec(String(e?.message))?.[1];   // o banco desfez tudo: é recusa certa, não resposta perdida
    let r; try { r = await f(); } catch (e) { const m = recusa(e); if (m) return { recusa: { codigo: "encaminhamento_recusado", motivo: m.slice(0, 300) } }; r = await f(); }   // repetir é seguro: a mesma mensagem devolve a mesma tarefa
    if (r?.item) { try { return { item: await continuar(r.item.id) }; } catch (e) { return { item: r.item, incerto: erro(e) }; } }
    return { recusa: { codigo: r?.codigo || "recusado", motivo: r?.erro || "recusado" } };
  }
  return {
    /** antes do modelo: lê a situação, classifica a mensagem e termina o que já estava registrado para ela */
    async preparar(msg, texto) {
      const classe = classificar(texto); let s;
      try { s = await porta("situacao", { protocolo: msg.protocolo, seq: msg.seq }); } catch (e) { return { classe, indisponivel: erro(e), oferecer: false, itens: [], resultado: classe === "acao" ? { recusa: { codigo: "indisponivel", motivo: "o registro de encaminhamentos não respondeu" } } : null }; }
      if (s?.status !== 200) return { classe, indisponivel: String(s?.erro || s?.status), oferecer: false, itens: [], resultado: null };
      const e = { classe, ligado: s.ligado, autorizado: s.autorizado, itens: s.itens || [], oferecer: false, resultado: null };
      if (!s.autorizado) { if (classe === "acao") e.resultado = { recusa: { codigo: "nao_titular", motivo: "só o titular encaminha desenvolvimento por aqui" } }; return e; }
      const trocar = (i) => { e.itens = [i, ...e.itens.filter((x) => x.id !== i.id)]; };
      const seguir = async (i) => { try { const n = await continuar(i.id); trocar(n); e.resultado = { item: n }; } catch (x) { e.resultado = { item: i, incerto: erro(x) }; } };
      const desta = e.itens.find((i) => i.seq === msg.seq);
      if (desta) { if (["aguardando", "emitindo"].includes(desta.estado)) await seguir(desta); else e.resultado = { item: desta }; return e; }   // reentrega: não registra outra vez
      if (classe === "desistir") { try { await porta("desistir", msg); e.itens = (await porta("situacao", msg)).itens || e.itens; } catch (x) { e.indisponivel = erro(x); } return e; }
      if (classe === "retomar") { const p = e.itens.find((i) => ["aguardando", "emitindo"].includes(i.estado)); if (p) await seguir(p); return e; }
      if (classe === "exclusiva") { e.resultado = { recusa: { codigo: "autorizacao_exclusiva", motivo: "implantar, publicar, aprovar, abrir janela, liberar acesso ou gastar é ato exclusivo do titular no Estúdio (passkey)" } }; return e; }
      if (classe !== "acao") return e;
      if (!s.ligado) e.resultado = { recusa: { codigo: "desligado", motivo: "o encaminhamento pela Joana nativa está desligado" } };
      else if (!s.projeto_ok) e.resultado = { recusa: { codigo: "projeto", motivo: `o projeto ${s.projeto} não está liberado para encaminhamento pela Joana nativa` } };
      else e.oferecer = true;
      return e;
    },
    async executar(msg, a) { try { return await registrar(msg, a); } catch (e) { return { recusa: { codigo: "incerto", motivo: "o registro não respondeu; a conferência falhou (" + erro(e) + ")" } }; } },
    /** retomada pelo SINAL do banco (janela aberta depois, ou resposta perdida). Quem chama é decisão de implantação; nada aqui agenda */
    async retomar() { const r = await porta("retomaveis", {}), feitos = []; for (const i of r?.itens || []) { try { feitos.push(await continuar(i.id)); } catch (e) { feitos.push({ id: i.id, erro: erro(e) }); } } return feitos; },
  };
}
const linha = (i) => `mensagem ${i.seq} · ${i.tarefa ? "tarefa " + i.tarefa : "sem tarefa"} · ` + (i.ordem ? `ordem ${i.ordem.codigo} (${i.ordem.para}) · estado na Central: ${i.ordem.estado}${i.ordem.acionada_em ? " · acionada em " + q(i.ordem.acionada_em) : " · D1 ainda NÃO acionado"}${i.ordem.ultima_fase ? ` · última fase ${i.ordem.ultima_fase.fase} em ${q(i.ordem.ultima_fase.em)}` : ""}` : "NENHUMA ordem emitida")
  + (i.retorno ? ` · retorno: ${i.retorno.tipo} em ${q(i.retorno.em)}` : "") + (i.motivo ? ` · motivo: ${i.motivo}` : "") + (i.estado === "cancelada" ? " · CANCELADO pelo titular" : "");
/** seção do pedido ao modelo */
export function textoEncaminhamentos(e) {
  if (!e) return null; if (e.indisponivel) return "ENCAMINHAMENTOS DESTE PEDIDO: indisponíveis agora — não afirme que algo foi ou não foi encaminhado.";
  if (!e.autorizado) return "ENCAMINHAMENTOS: só o titular encaminha desenvolvimento por aqui. Não encaminhe nem prometa.";
  const L = [e.itens.length ? "ENCAMINHAMENTOS DESTE PEDIDO (lidos agora na Central; só isto está confirmado):" : "ENCAMINHAMENTOS DESTE PEDIDO: nenhum."]; for (const i of e.itens) L.push(`- ${i.titulo} · ${linha(i)}`);
  if (e.oferecer) L.push("Esta mensagem parece um pedido de desenvolvimento do titular, já coberto pela delegação: se for, chame encaminhar_desenvolvimento agora, sem pedir confirmação e sem oferecer opções. Se for só pergunta ou ideia, não chame.");
  else if (e.resultado?.recusa) L.push(`Encaminhamento desta mensagem: ${recibo(e.resultado)} Diga isso com clareza.`);
  else if (!e.resultado) L.push("Nesta resposta nada será encaminhado. Não prometa encaminhar.");
  return L.join("\n");
}
/** linha final da resposta, escrita pelo servidor e não pelo modelo */
export function recibo(r) {
  if (!r) return null; if (["incerto", "indisponivel"].includes(r.recusa?.codigo)) return `Registro: encaminhamento NÃO confirmado: ${r.recusa.motivo}. Será conferido na próxima mensagem deste pedido.`;
  if (r.recusa) return `Registro: NÃO encaminhado. Motivo: ${r.recusa.motivo}.`;
  const i = r.item; if (r.incerto) return `Registro: tarefa ${i.tarefa} criada; situação da ordem NÃO confirmada (a última conferência falhou). Será conferida na próxima mensagem deste pedido.`;
  if (i.estado === "cancelada") return `Registro: pedido cancelado; tarefa ${i.tarefa || "—"} sem ordem emitida.`;
  if (i.ordem?.acionada_em) return `Registro: tarefa ${i.tarefa}; ordem ${i.ordem.codigo} emitida e D1 acionado em ${q(i.ordem.acionada_em)}. O retorno do D1 e do D3 aparece nesta conversa.`;
  if (i.ordem) return `Registro: tarefa ${i.tarefa}; ordem ${i.ordem.codigo} emitida, mas o D1 ainda NÃO foi acionado. Motivo: ${i.motivo || "não informado"}.`;
  return `Registro: tarefa ${i.tarefa} criada; NENHUMA ordem emitida. Motivo: ${String(i.motivo || "não informado").replace(/\.$/, "")}.`;
}
export const prova = (r) => ({ tarefa: !!r?.item?.tarefa, ordem: !!r?.item?.ordem?.acionada_em });
