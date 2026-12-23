// Ponte v2 · PIL-04 (ORD-20261223-3E788BXB) — recepção em UMA ida e volta. DESLIGADA por padrão ("recepcao_rapida": true na identidade).
// Antes: chave_pedido → ordens → fase recebida (3 ciclos do GitHub Actions). Aqui: 1 pedido assinado "receber" faz, no código fixo do main:
//   lê as ordens → confere CADA UMA com o núcleo e as chaves do GitHub → só então grava recebida e sessao_iniciada → devolve tudo cifrado.
// Regras: sem ordem válida e nova, nada é gravado; mais de uma candidata sem alvo, nada é gravado; ordem já recebida nunca é regravada
// (a Central não é idempotente em "fase": repetir "recebida" depois de "execucao" faria o estado voltar).
// "execucao" NÃO sai daqui: só a sessão a registra, depois de conferir a ordem de novo localmente (conferirLocal).
// Puro: sem rede nem disco; recebe o cliente e o conferidor.
import crypto from "node:crypto";

export const NOVAS = ["pendente", "acionada"];
const PERMITIDOS = ["v", "id", "agente", "em", "assinatura", "acao", "sessao_agente", "alvo"];
/** o alvo vai como resumo ligado ao id do pedido: o ramo é público e o código da ordem não aparece nele */
export const alvoDe = (id, codigo) => crypto.createHash("sha256").update(`RECEBER/1:${id}:${codigo}`).digest("hex");

/** "receber" pode ir em claro (é o primeiro pedido da sessão), por isso só aceita campos que não revelam nada. Lança se fora do formato. */
export function validarPedido(p) {
  for (const k of Object.keys(p)) if (!PERMITIDOS.includes(k)) throw new Error("receber: campo não previsto: " + k.slice(0, 30));
  if (!/^[0-9a-f]{8}(-[0-9a-f]{4}){3}-[0-9a-f]{12}$/.test(String(p.sessao_agente || ""))) throw new Error("receber: sessao_agente ausente ou inválida");
  if (p.alvo !== undefined && !/^[0-9a-f]{64}$/.test(String(p.alvo))) throw new Error("receber: alvo inválido");
}

export async function receber(api, p, { agente, conferir, execucao }) {
  validarPedido(p);
  const lida = await api.chamar("GET", "/pts/v1/ordens");
  if (lida.status !== 200 || !Array.isArray(lida.d?.ordens)) return { status: lida.status, d: lida.d, registro: { gravado: false, motivo: "ordens ilegíveis" } };
  for (const o of lida.d.ordens) {
    const v = await conferir(o.ord, o.assinatura);
    const mesma = o.ord?.ordem_id === o.codigo;   // a fase é gravada pelo código do banco: tem de ser o código ASSINADO
    o.conferida = v.ok && mesma; o.motivo = !v.ok ? v.motivo : mesma ? null : "código do banco difere do assinado";
    o.pode_executar = o.conferida && o.ord.para === agente;
  }
  const alvo = lida.d.ordens.filter((o) => p.alvo === undefined || alvoDe(p.id, o.codigo) === p.alvo);
  const validas = alvo.filter((o) => o.pode_executar), novas = validas.filter((o) => NOVAS.includes(o.estado));
  const nada = (motivo, extra) => ({ status: 200, d: lida.d, registro: { gravado: false, motivo, ...extra } });
  if (!novas.length) return validas.length ? nada("ordem válida, mas já recebida antes", { ja_recebida: validas.map((o) => o.codigo) }) : nada("sem ordem válida");
  if (novas.length > 1) return nada("mais de uma ordem nova: registre uma a uma", { novas: novas.map((o) => o.codigo) });
  const { codigo } = novas[0], registro = { gravado: false, codigo };
  const fase = async (nome, detalhe) => { const r = await api.chamar("POST", `/pts/v1/ordens/${codigo}/fase`, { fase: nome, detalhe, sessao: execucao || null }); registro[nome] = r.status; return r.status === 201; };
  if (!await fase("recebida", `recebida pela sessão ${p.sessao_agente}; assinatura, validade e destino conferidos pela ponte (código e chaves do main)`)) return { status: 200, d: lida.d, registro: { ...registro, motivo: "a Central recusou recebida" } };
  registro.gravado = true;
  if (!await fase("sessao_iniciada", `sessão ${p.sessao_agente}`)) registro.motivo = "recebida gravada; a Central recusou sessao_iniciada";
  return { status: 200, d: lida.d, registro };
}

/** Na SESSÃO, antes de "execucao": confere de novo a ordem registrada, com o núcleo e as chaves do checkout do main.
 *  Não usa nada que a resposta afirme (conferida/pode_executar): qualquer um pode cifrar uma resposta para a chave pública do agente. */
export async function conferirLocal(resultado, conferir, agente) {
  const g = resultado?.registro;
  if (!g?.gravado || g.recebida !== 201 || g.sessao_iniciada !== 201) return { executar: false, motivo: g?.motivo || "recebimento não gravado" };
  const o = (resultado.d?.ordens || []).find((x) => x?.ord?.ordem_id === g.codigo);
  if (!o) return { executar: false, codigo: g.codigo, motivo: "a ordem registrada não veio na resposta" };
  const v = await conferir(o.ord, o.assinatura);
  if (!v.ok) return { executar: false, codigo: g.codigo, motivo: "conferência local: " + v.motivo };
  if (o.ord.para !== agente) return { executar: false, codigo: g.codigo, motivo: "conferência local: ordem de outro agente" };
  return { executar: true, codigo: g.codigo, ord: o.ord };
}
