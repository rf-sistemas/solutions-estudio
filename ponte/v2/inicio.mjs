// Ponte v2 · início rápido do agente (D4, 25/12/2026): menos idas e voltas até "recebida" e "em execução".
//   • iniciar: UM pedido assinado devolve a chave dos pedidos e as ordens conferidas e grava "recebida" em UMA ordem;
//   • fases:   UM pedido cifrado grava as fases de abertura em sequência (para na primeira recusa) e devolve a tarefa.
// Puro: recebe o cliente `api` ({ chamar(metodo, rota, corpo) → { status, d } }) e a conferência da ordem; testável sem rede.
import { sessaoReal } from "./sessao.mjs";

const CODIGO = /^ORD-\d{8}-[0-9A-Z]{8}$/;
const PESO = { maxima: 0, alta: 1, normal: 2, baixa: 3 };
export const ABERTURA = ["recebida", "sessao_iniciada", "execucao"];

/** "iniciar" é a única ação, além de chave_pedido, aceita sem cifra: o agente ainda não tem a chave. Por isso nada além da sessão pode vir nela. */
const CAMPOS_ABERTOS = ["v", "id", "agente", "em", "assinatura", "acao", "sessao"];
export function podeSemCifra(p) {
  if (p?.acao === "chave_pedido") return true;
  if (p?.acao !== "iniciar") return false;
  const extra = Object.keys(p).filter((k) => !CAMPOS_ABERTOS.includes(k));
  if (extra.length) throw new Error("iniciar sem cifra só leva a sessão");
  return true;
}

/** C-01: o agente não confia no banco — cada ordem é conferida com o núcleo único e as chaves do main. `conferir(ord, assinatura)` → { ok, motivo } */
export async function conferirOrdens(ordens, agente, conferir) {
  for (const o of ordens || []) {
    const v = await conferir(o.ord, o.assinatura);
    o.conferida = v.ok; o.motivo = v.ok ? null : v.motivo; o.pode_executar = v.ok && (!o.ord?.para || o.ord.para === agente);
  }
  return ordens;
}

/**
 * A ordem que esta sessão foi chamada a atender: conferida, endereçada a este agente, e ainda só "acionada" (nunca regride uma ordem que
 * já está recebida ou em execução, talvez por outra sessão). Maior prioridade primeiro; empate: a mais antiga (ordem da lista da Central).
 * O código da linha do banco tem de ser o da ordem ASSINADA.
 */
export function escolherOrdem(ordens, agente) {
  const aptas = (ordens || []).filter((o) => o.pode_executar === true && o.ord?.para === agente && o.estado === "acionada" && CODIGO.test(String(o.codigo)) && o.codigo === o.ord?.ordem_id);
  const peso = (o) => PESO[o.prioridade] ?? PESO.normal;
  return aptas.sort((a, b) => peso(a) - peso(b))[0] || null;   // sort estável: mantém a mais antiga primeiro
}

/** Grava as fases uma de cada vez, só avançando depois do 201. Falha de rede = incerto: não repete nem segue. */
async function gravar(api, codigo, fases, sessao, detalhe) {
  const feitas = [];
  for (const fase of fases) {
    let r; try { r = await api.chamar("POST", `/pts/v1/ordens/${codigo}/fase`, { fase, detalhe, sessao }); }
    catch (e) { feitas.push({ fase, status: null, incerto: true, erro: String(e?.message || e).slice(0, 200) }); break; }
    feitas.push({ fase, status: r.status, ...(r.status === 201 ? {} : { erro: String(r.d?.erro || "recusada").slice(0, 300) }) });
    if (r.status !== 201) break;
  }
  return feitas;
}

/** @returns { chave_pedido, ordens: { status, d }, recebida: { codigo, tarefa, status, … } | null, motivo } — a chave sempre volta, mesmo se a Central falhar */
export async function iniciar(api, p, agente, chave, conferir) {
  const saida = { chave_pedido: chave, ordens: null, recebida: null, motivo: null };
  try { saida.ordens = await api.chamar("GET", "/pts/v1/ordens"); }
  catch (e) { return { ...saida, motivo: "Central não respondeu às ordens: " + String(e?.message || e).slice(0, 200) }; }
  if (saida.ordens.status !== 200 || !Array.isArray(saida.ordens.d?.ordens)) return { ...saida, motivo: "ordens ilegíveis; nada gravado" };
  await conferirOrdens(saida.ordens.d.ordens, agente, conferir);
  const sessao = sessaoReal(p.sessao);
  if (!sessao) return { ...saida, motivo: "pedido sem sessão real; nada gravado" };
  const o = escolherOrdem(saida.ordens.d.ordens, agente);
  if (!o) return { ...saida, motivo: "nenhuma ordem válida acionada; nada gravado" };
  const [f] = await gravar(api, o.codigo, ["recebida"], sessao, "sessão " + sessao);
  return { ...saida, recebida: { codigo: o.codigo, tarefa: o.ord.tarefa, ...f } };
}

/** fases de abertura pedidas: trecho seguido de recebida → sessao_iniciada → execucao, sem pular, repetir ou inverter */
export function fasesDoPedido(v) {
  const i = Array.isArray(v) ? ABERTURA.indexOf(v[0]) : -1;
  if (i < 0 || v.length > ABERTURA.length - i || v.some((f, k) => f !== ABERTURA[i + k])) throw new Error("fases: só recebida, sessao_iniciada e execucao, seguidas e nesta ordem (nada gravado)");
  return v;
}

/** @returns { status, fases: [...], tarefa: { status, d } | null } — status 201 só se TODAS as fases entraram; só então lê a tarefa */
export async function fases(api, p) {
  const lista = fasesDoPedido(p.fases), sessao = sessaoReal(p.sessao);
  if (!CODIGO.test(String(p.codigo || ""))) throw new Error("código de ordem inválido");
  if (!sessao) throw new Error("fases exige a sessão real do agente (nada gravado)");
  if (p.tarefa !== undefined && !/^TSK-\d{8}-[0-9A-Z]{6}$/.test(String(p.tarefa))) throw new Error("tarefa inválida (nada gravado)");
  const feitas = await gravar(api, p.codigo, lista, sessao, "sessão " + sessao), ultima = feitas.at(-1);
  const ok = ultima.status === 201;
  let tarefa = null;
  if (ok && p.tarefa) { try { tarefa = await api.chamar("GET", "/pts/v1/tarefas/" + encodeURIComponent(p.tarefa)); } catch (e) { tarefa = { status: null, d: { erro: String(e?.message || e).slice(0, 200) } }; } }
  return { status: ok ? 201 : ultima.status, fases: feitas, tarefa };
}
