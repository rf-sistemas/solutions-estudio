// D2 · parada dirigida da missão (ORD-20261228-G51TYN41). A função só PERGUNTA ao banco: quem decide se a mensagem é comando, grava o veto e prova é public.joana_missao_parar.
// "Parada" só é dita com o veto relido numa segunda chamada, depois do commit da primeira. Falha ou resposta estranha = NÃO confirmada.
const MIS = /\bMIS-\d{8}-[0-9A-Z]{6}\b/i, PARECE = /\b(?:par[ae]|parem|parar|interromp\w*|suspend\w*|paus(?:a|e|em|ar))\b/i;
const erro = (e) => String(e?.message || e).slice(0, 160);
const hora = (t) => { const d = new Date(t); return Number.isNaN(+d) ? "" : ` às ${d.toLocaleString("pt-BR", { timeZone: "America/Bahia", day: "2-digit", month: "2-digit", hour: "2-digit", minute: "2-digit" })} (Bahia)`; };
/** null = a mensagem não manda parar missão (ou o pacote está desligado): segue tudo como antes. Senão {estado: "parada" | "nao_parada" | "incerto", frase} */
export async function pararMissao(rpc, msg, texto) {
  if (!MIS.test(String(texto))) return null;
  const chamar = async (op) => { const f = () => rpc("joana_missao_parar", { p: { op, protocolo: msg.protocolo, seq: msg.seq } }); try { return await f(); } catch { return await f(); } };   // repetir é seguro: a mesma mensagem devolve o mesmo veto
  const alvo = MIS.exec(String(texto))[0].toUpperCase(), incerto = (m) => ({ estado: "incerto", missao: alvo, frase: `a parada da missão ${alvo} NÃO está confirmada (${m}). Não considere a missão parada; envie o comando de novo` });
  let r; try { r = await chamar("parar"); } catch (e) { return PARECE.test(texto) && !/\?/.test(texto) ? incerto("o registro não respondeu: " + erro(e)) : null; }
  if (!r || typeof r !== "object" || typeof r.parada !== "boolean") return incerto("resposta inesperada do registro");
  if (r.comando === false || r.codigo === "desligado") return null;
  if (r.parada !== true) return { estado: "nao_parada", missao: r.missao || alvo, codigo: r.codigo, frase: `a missão ${r.missao || alvo} NÃO foi parada por esta mensagem: ${r.erro || "recusado"}` + (r.codigo === "ambigua" ? `. Para parar, envie só: "Pare a missão ${alvo}"` : "") };
  let c; try { c = await chamar("conferir"); } catch (e) { return incerto("a conferência falhou: " + erro(e)); }
  if (c?.parada !== true || !c.veto || c.veto !== r.veto || c.missao !== r.missao || Number(c.mensagem) !== Number(msg.seq)) return incerto(c?.erro || "a conferência não achou o veto gravado");
  const seguem = (c.seguem || []).map((o) => `${o.codigo} (${o.estado})`), susp = (c.suspensas || []).map((s) => s.tarefa).filter(Boolean);
  return { estado: "parada", missao: c.missao, frase: `missão ${c.missao} parada pela sua mensagem ${c.mensagem}; veto gravado${hora(c.em)}. Nenhuma etapa nova sai dela` + (susp.length ? `. Ainda sem ordem acionada e suspensa junto: ${susp.join(", ")}` : "")
    + (seguem.length ? `. NÃO cancelei nem parei na Central: ${seguem.join(", ")}` : ". Nenhuma ordem da Central foi cancelada") + `. Para aproveitar depois o que já existe, peça uma missão nova citando a ordem ou a tarefa` };
}
/** vai como recusa de propósito: o núcleo descarta o texto do modelo e deixa só o registro do servidor. Assim o modelo não confirma nem desmente uma parada */
export const resultadoParada = (p) => ({ paradaMissao: p, recusa: { codigo: "missao_" + p.estado, motivo: p.frase } });
export const reciboParada = (p) => `Registro: ${p.frase}.`;
