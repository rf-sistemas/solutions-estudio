// Ponte v2 · início rápido do agente (D4, 25/12/2026): menos idas e voltas até "recebida" e "em execução".
//   • iniciar: UM pedido assinado devolve a chave dos pedidos e as ordens conferidas e grava "recebida" em UMA ordem;
//   • fases:   UM pedido cifrado grava as fases de abertura em sequência (para na primeira recusa) e devolve a tarefa.
// Puro: recebe o cliente `api` ({ chamar(metodo, rota, corpo) → { status, d } }) e a conferência da ordem; testável sem rede.
import crypto from "node:crypto";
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

/**
 * E-1 (parecer D3 1cd571a): qual sessão abriu cada ordem e a última fase CONFIRMADA dela. A Central não devolve isso ao agente, então a ponte anota no próprio
 * livro (ponte/processados.txt, no fim da linha do pedido). Só vão HMACs com o segredo da ponte: o ramo público não mostra ordem, sessão nem fase.
 */
export function registro(segredo, linhas = []) {
  const h = (...x) => crypto.createHmac("sha256", segredo).update("PONTE-DONA/1:" + x.join("|")).digest("hex").slice(0, 32), donas = new Map(); let marca = "";
  for (const l of linhas) { const m = /\sdona=([0-9a-f]{32})\.([0-9a-f]{32})$/.exec(l); if (m) donas.set(m[1], m[2]); }   // a última vale
  return {
    /** @returns { minha: true | false | null (ninguém anotado), n: índice da última fase confirmada desta sessão } */
    ver(codigo, sessao) { const d = donas.get(h(codigo)); if (!d) return { minha: null, n: -1 }; const n = ABERTURA.findIndex((f) => h(codigo, sessao, f) === d); return { minha: n >= 0, n }; },
    anotar(codigo, sessao, fase) { const k = h(codigo), d = h(codigo, sessao, fase); donas.set(k, d); marca = ` dona=${k}.${d}`; },
    /** C3 (D3, ORD-20261227-CV05MPW2): fase de abertura gravada pelo pedido `fase`. Não volta fase nem toma a ordem de outra sessão, salvo ordem retomada (C5). */
    anotarFase(codigo, sessao, fase, retomada = false) { const i = ABERTURA.indexOf(fase), { minha, n } = this.ver(codigo, sessao); if (sessao && i >= 0 && (retomada || (minha !== false && i > n))) this.anotar(codigo, sessao, fase); },
    marca: () => marca,
  };
}

/** E-1: o que ESTA sessão ainda pode gravar na ordem, pelo estado real na Central e pela dona anotada. null = não é dela (ou não vale): não tocar. [] = já aberta por ela. */
export function proximas(o, agente, sessao, reg) {
  if (o?.pode_executar !== true || o.ord?.para !== agente || o.codigo !== o.ord?.ordem_id) return null;
  if (["pendente", "acionada"].includes(o.estado)) return ABERTURA;
  const { minha, n } = reg.ver(o.codigo, sessao);
  if (o.estado === "recebida" && minha !== false) return ABERTURA.slice(n >= 1 ? 2 : 1);   // sem dona anotada: a primeira sessão que seguir vira a dona
  return o.estado === "em_execucao" && minha ? [] : null;
}

/**
 * C5: a ordem anotada para outra sessão foi retomada? Só se a Central a mostra AGORA, antes da fase, pendente ou acionada (a mesma regra de `fases`): começa um
 * ciclo novo e a sessão que a abre pelo pedido `fase` vira a dona. Sem resposta clara da Central: erro, nada gravado; o agente manda a mesma fase de novo.
 */
export async function retomada(api, p, agente, conferir, reg) {
  const sessao = sessaoReal(p.sessao);
  if (!sessao || !ABERTURA.includes(p.fase) || reg.ver(p.codigo, sessao).minha !== false) return false;
  const l = await api.chamar("GET", "/pts/v1/ordens").catch(() => null);
  if (l?.status !== 200 || !Array.isArray(l.d?.ordens)) throw new Error("não consegui conferir se a ordem foi retomada (nada gravado; mande a mesma fase de novo)");
  await conferirOrdens(l.d.ordens, agente, conferir);
  return proximas(l.d.ordens.find((o) => o.codigo === p.codigo), agente, sessao, reg) !== null;
}

/**
 * Grava as fases uma de cada vez, só avançando depois do 201. Falha de rede ou 5xx = incerto: para ali.
 * N-1 (parecer D3 f2cebb5): fase incerta NUNCA é anotada como gravada. A sessão continua dona, na última fase confirmada, e o reenvio manda a incerta
 * de novo. `recebida` e `execucao` não se repetem, porque o estado da ordem mostra se entraram; `sessao_iniciada` pode aparecer duas vezes, nunca faltar.
 */
async function gravar(api, codigo, fases, sessao, detalhe, reg) {
  const feitas = [];
  for (const fase of fases) {
    let r, erro; try { r = await api.chamar("POST", `/pts/v1/ordens/${codigo}/fase`, { fase, detalhe, sessao }); } catch (e) { erro = String(e?.message || e).slice(0, 200); }
    const ok = r?.status === 201, incerto = !r || r.status >= 500;
    if (ok) reg.anotar(codigo, sessao, fase);
    else if (incerto) reg.anotar(codigo, sessao, ABERTURA[Math.max(0, ABERTURA.indexOf(fase) - 1)]);
    feitas.push({ fase, status: r?.status ?? null, ...(incerto ? { incerto: true } : {}), ...(ok ? {} : { erro: erro ?? String(r.d?.erro || "recusada").slice(0, 300) }) });
    if (!ok) break;
  }
  return feitas;
}

/** @returns { chave_pedido, ordens: { status, d }, recebida: { codigo, tarefa, status, … } | null, motivo } — a chave sempre volta, mesmo se a Central falhar */
export async function iniciar(api, p, agente, chave, conferir, reg) {
  const saida = { chave_pedido: chave, ordens: null, recebida: null, motivo: null };
  try { saida.ordens = await api.chamar("GET", "/pts/v1/ordens"); }
  catch (e) { return { ...saida, motivo: "Central não respondeu às ordens: " + String(e?.message || e).slice(0, 200) }; }
  if (saida.ordens.status !== 200 || !Array.isArray(saida.ordens.d?.ordens)) return { ...saida, motivo: "ordens ilegíveis; nada gravado" };
  await conferirOrdens(saida.ordens.d.ordens, agente, conferir);
  const sessao = sessaoReal(p.sessao);
  if (!sessao) return { ...saida, motivo: "pedido sem sessão real; nada gravado" };
  const lista = saida.ordens.d.ordens; for (const o of lista) o.proximas = proximas(o, agente, sessao, reg);
  if (lista.some((o) => o.pode_executar && ["recebida", "em_execucao"].includes(o.estado))) return { ...saida, motivo: "já há ordem deste agente recebida ou em execução; nada gravado" };   // E-1 (P-1)
  const o = escolherOrdem(lista, agente);
  if (!o) return { ...saida, motivo: "nenhuma ordem válida acionada; nada gravado" };
  const [f] = await gravar(api, o.codigo, ["recebida"], sessao, "sessão " + sessao, reg);
  if (f.status === 201) o.proximas = ABERTURA.slice(1);
  return { ...saida, recebida: { codigo: o.codigo, tarefa: o.ord.tarefa, ...f } };
}

/** fases de abertura pedidas: trecho seguido de recebida → sessao_iniciada → execucao, sem pular, repetir ou inverter */
export function fasesDoPedido(v) {
  const i = Array.isArray(v) ? ABERTURA.indexOf(v[0]) : -1;
  if (i < 0 || v.length > ABERTURA.length - i || v.some((f, k) => f !== ABERTURA[i + k])) throw new Error("fases: só recebida, sessao_iniciada e execucao, seguidas e nesta ordem (nada gravado)");
  return v;
}

/**
 * Lê as ordens ANTES de gravar, na mesma execução (nenhuma ida a mais à ponte), e grava só o que falta. Reenviar o mesmo pedido depois de uma
 * resposta incerta é seguro: o que está confirmado não se repete e o que ficou incerto é mandado antes de seguir (E-2, N-1).
 * @returns { status, fases, ja_registradas, tarefa, erro?, incerto? } — 201 gravou o que faltava; 200 já estava tudo gravado por esta sessão. Só nesses dois lê a tarefa.
 */
export async function fases(api, p, agente, conferir, reg) {
  const lista = fasesDoPedido(p.fases), sessao = sessaoReal(p.sessao);
  if (!CODIGO.test(String(p.codigo || ""))) throw new Error("código de ordem inválido");
  if (!sessao) throw new Error("fases exige a sessão real do agente (nada gravado)");
  if (p.tarefa !== undefined && !/^TSK-\d{8}-[0-9A-Z]{6}$/.test(String(p.tarefa))) throw new Error("tarefa inválida (nada gravado)");
  const nada = (status, erro, incerto) => ({ status, erro: erro + " (nada gravado)", ...(incerto ? { incerto } : {}), fases: [], ja_registradas: [], tarefa: null });
  let l; try { l = await api.chamar("GET", "/pts/v1/ordens"); } catch (e) { return nada(null, "Central não respondeu às ordens: " + String(e?.message || e).slice(0, 200), true); }
  if (l.status !== 200 || !Array.isArray(l.d?.ordens)) return nada(l.status === 200 ? 502 : l.status, "ordens ilegíveis", l.status === 200 || l.status >= 500);
  await conferirOrdens(l.d.ordens, agente, conferir);
  const o = l.d.ordens.find((x) => x.codigo === p.codigo), faltam = proximas(o, agente, sessao, reg);
  if (!faltam) return nada(409, !o ? "ordem ausente ou já encerrada" : !o.pode_executar ? "ordem não vale: " + (o.motivo || "de outro agente") : `ordem ${o.estado} por outra sessão`);
  const gravarFases = lista.filter((f) => faltam.includes(f)), ja = lista.filter((f) => !faltam.includes(f));
  if (gravarFases.length && gravarFases[0] !== faltam[0]) return nada(409, `fase fora da sequência: a ordem está ${o.estado} e a próxima é ${faltam[0]}`);
  const feitas = await gravar(api, p.codigo, gravarFases, sessao, "sessão " + sessao, reg), ultima = feitas.at(-1);
  const status = ultima ? ultima.status : 200, ok = status === 200 || status === 201;
  let tarefa = null;
  if (ok && p.tarefa) { try { tarefa = await api.chamar("GET", "/pts/v1/tarefas/" + encodeURIComponent(p.tarefa)); } catch (e) { tarefa = { status: null, d: { erro: String(e?.message || e).slice(0, 200) } }; } }
  return { status, ...(ultima?.incerto ? { incerto: true } : {}), fases: feitas, ja_registradas: ja, tarefa };
}
