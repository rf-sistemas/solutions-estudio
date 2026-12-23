// pts-revisor-auto v1 — REVISOR AUTOMÁTICO do Solutions Estúdio (OD 011, achado A-N1 da OD 010). 13/12/2026. Desenvolvedor 1.
// O que faz: quando o motor entrega um item "auditar" (tarefa em "executada"), o revisor lê a entrega ATUAL do executor
// (evidência da última tentativa, baixada do Storage do registro e conferida pelo SHA-256), confere os CRITÉRIOS DE ACEITE
// escritos na própria tarefa e registra, pela API do registro (pts-hml) com token e selo PRÓPRIOS:
//   em_teste → evidência (relatório da revisão) → teste aprovado/reprovado → (aprovado) aguardando_aprovacao.
// Reprovado: o registro devolve sozinho para correção (caixa "corrigir" com as falhas) e o revisor também avisa o executor
// por nota "para" (comunicação entre agentes, PTS 1.2: vira item "informar" na caixa do executor).
// Independência (R-PTS-02): emissor, token e chave próprios (revisor-auto); o registro recusa revisor do mesmo emissor do executor.
// Juízo por modelo: DESLIGADO (REVISOR_MODELO não configurado) — sem custo; só critérios objetivos.
// Critérios de aceite (na descrição da tarefa, depois da linha "Critérios de aceite:"), uma por linha "- chave: valor":
//   linhas: N · linhas_max: N · itens: N · contem: texto · nao_contem: texto · linha_formato: expressão regular
import { createClient } from "npm:@supabase/supabase-js@2.49.4";

const VERSAO = "pts-revisor-auto v1";
const AGENTE = "revisor-auto", EMISSOR = "revisor-auto";
let _sb: any = null;
const sbc = () => (_sb ??= createClient(Deno.env.get("SUPABASE_URL")!, Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!, { auth: { persistSession: false } }));
const BASE = "https://lxotkjkthjviuectamtl.supabase.co/functions/v1/pts-hml";
const enc = new TextEncoder();
const hex = (b: ArrayBuffer) => [...new Uint8Array(b)].map((x) => x.toString(16).padStart(2, "0")).join("");
const sha256 = async (s: string | Uint8Array) => hex(await crypto.subtle.digest("SHA-256", typeof s === "string" ? enc.encode(s) : s as BufferSource));
function canonico(v: unknown): string {
  if (v === null || typeof v !== "object") return JSON.stringify(v);
  if (Array.isArray(v)) return "[" + v.map(canonico).join(",") + "]";
  const o = v as Record<string, unknown>;
  return "{" + Object.keys(o).filter((k) => o[k] !== undefined).sort().map((k) => JSON.stringify(k) + ":" + canonico(o[k])).join(",") + "}";
}
async function hmac(chave: string, msg: string) {
  const k = await crypto.subtle.importKey("raw", enc.encode(chave), { name: "HMAC", hash: "SHA-256" }, false, ["sign"]);
  return hex(await crypto.subtle.sign("HMAC", k, enc.encode(msg)));
}
const cache = new Map<string, string>();
async function segredo(nome: string) {
  const c = cache.get(nome); if (c) return c;
  const { data, error } = await sbc().rpc("pts_api", { op: "segredo_agente_teste", p: { nome } });
  if (error || typeof data !== "string") throw new Error("segredo ausente: " + nome);
  cache.set(nome, data); return data;
}
const J = (o: unknown, st = 200) => new Response(JSON.stringify(o), { status: st, headers: { "Content-Type": "application/json" } });
const norm = (s: string) => s.normalize("NFD").replace(/[̀-ͯ]/g, "").toLowerCase().replace(/\s+/g, " ").trim();

export type Criterio = { chave: string; valor: string };
export function lerCriterios(descricao: string): Criterio[] {
  const i = descricao.search(/crit[ée]rios de aceite\s*:/i);
  if (i < 0) return [];
  const out: Criterio[] = [];
  for (const l of descricao.slice(i).split("\n").slice(1)) {
    const m = l.match(/^\s*[-*•]\s*([a-z_]+)\s*:\s*(.+?)\s*$/i);
    if (m) out.push({ chave: m[1].toLowerCase(), valor: m[2] });
    else if (l.trim() && out.length) break;
  }
  return out;
}
/** a parte da entrega que é o conteúdo (resultado da IAP: depois da linha "---"; outros: o arquivo todo) */
export function conteudo(txt: string) {
  const p = txt.split(/\r?\n---\r?\n/);
  return (p.length > 1 ? p.slice(1).join("\n---\n") : txt).trim();
}
export function avaliar(texto: string, criterios: Criterio[]) {
  const linhas = texto.split(/\r?\n/).map((l) => l.trim()).filter(Boolean);
  const itens: { nome: string; resultado: "ok" | "falha"; detalhe: string }[] = [];
  const add = (nome: string, ok: boolean, detalhe: string) => itens.push({ nome, resultado: ok ? "ok" : "falha", detalhe: ok ? "" : detalhe });
  for (const c of criterios) {
    const n = Number(c.valor);
    if (c.chave === "linhas") add(`exatamente ${n} linhas`, linhas.length === n, `a entrega tem ${linhas.length} linhas, o pedido é ${n}`);
    else if (c.chave === "linhas_max") add(`no máximo ${n} linhas`, linhas.length <= n, `a entrega tem ${linhas.length} linhas, o máximo é ${n}`);
    else if (c.chave === "itens") {
      const k = linhas.filter((l) => /^(\d+\s*[.)—-]|[-*•])\s*/.test(l)).length;
      add(`${n} itens`, k === n, `a entrega tem ${k} itens, o pedido é ${n}`);
    } else if (c.chave === "contem") add(`cita "${c.valor}"`, norm(texto).includes(norm(c.valor)), `não cita "${c.valor}"`);
    else if (c.chave === "nao_contem") add(`não contém "${c.valor}"`, !norm(texto).includes(norm(c.valor)), `contém "${c.valor}", que a tarefa proíbe`);
    else if (c.chave === "linha_formato") {
      let re: RegExp | null = null; try { re = new RegExp(c.valor); } catch { /* inválida */ }
      const fora = re ? linhas.filter((l) => !re!.test(l)) : linhas;
      add(`toda linha no formato ${c.valor}`, !!re && fora.length === 0, re ? `${fora.length} linha(s) fora do formato: ${fora.slice(0, 2).join(" | ").slice(0, 200)}` : "expressão inválida na tarefa");
    }
  }
  return { linhas: linhas.length, itens, aprovado: itens.length > 0 && itens.every((i) => i.resultado === "ok") };
}

async function cliente() {
  const token = await segredo("pts_hml_token:" + EMISSOR), chave = await segredo("pts_hml_hmac:" + EMISSOR + ":k1");
  const selar = async (c: any) => ({ ...c, integridade: { alg: "HMAC-SHA256", emissor: EMISSOR, chave_id: "k1", assinatura: await hmac(chave, canonico(c)) } });
  return async (metodo: string, rota: string, corpo?: any) => {
    const r = await fetch(BASE + rota, { method: metodo, headers: { Authorization: "Bearer " + token, "Content-Type": "application/json" }, body: corpo ? JSON.stringify(await selar(corpo)) : undefined });
    return { status: r.status, d: await r.json().catch(() => ({})) };
  };
}

async function revisar(msg: any) {
  const id = msg.tarefa?.id as string;
  const chamar = await cliente();
  let t = (await chamar("GET", "/pts/v1/tarefas/" + id)).d;
  if (!t?.tarefa || t.revisor !== AGENTE || t.estado !== "executada") return { ignorado: "tarefa não está aguardando este revisor" };
  const evento = async (ev: any) => {
    const r = await chamar("POST", `/pts/v1/tarefas/${id}/eventos`, { tarefa: id, seq_esperada: t.proximo_seq, por: AGENTE, em: new Date().toISOString(), evento: ev });
    if (r.status === 201) t.proximo_seq = r.d.seq_atual + 1; else t = (await chamar("GET", "/pts/v1/tarefas/" + id)).d;
    return r;
  };
  // entrega atual: evidência do executor depois do último em_execucao
  const evs: any[] = t.eventos || [];
  const ini = Math.max(0, ...evs.filter((e) => e.tipo === "estado" && e.dados?.estado === "em_execucao").map((e) => e.seq));
  const ent = evs.filter((e) => e.tipo === "evidencia" && e.por === t.executor && e.seq > ini).at(-1);
  const tentativa = t.tentativas + 1;
  const r1 = await evento({ tipo: "estado", estado: "em_teste", obs: `${VERSAO}: revisão automática da tentativa ${tentativa}` });
  if (r1.status !== 201) return { erro: "em_teste recusado", r: r1 };
  const descricao = String(t.envelope?.tarefa?.descricao || msg.tarefa?.descricao || "");
  const criterios = lerCriterios(descricao);
  let texto = "", conferido = false, motivoEntrega = "";
  if (!ent) motivoEntrega = "o executor não registrou evidência nesta tentativa";
  else {
    const caminho = String(ent.dados?.ref || "").replace(/^pts-hml\//, "");
    const { data, error } = await sbc().storage.from("pts-hml").download(caminho);
    if (error || !data) motivoEntrega = "a evidência não foi encontrada no armazenamento";
    else {
      const bytes = new Uint8Array(await data.arrayBuffer());
      conferido = (await sha256(bytes)) === ent.dados?.sha256;
      if (!conferido) motivoEntrega = "o SHA-256 do arquivo não confere com a evidência registrada";
      texto = conteudo(new TextDecoder().decode(bytes));
    }
  }
  const av = avaliar(texto, criterios);
  const itens = [
    { nome: "entrega da tentativa atual conferida (SHA-256)", resultado: !motivoEntrega ? "ok" : "falha", detalhe: motivoEntrega },
    ...av.itens,
  ];
  if (!criterios.length) itens.push({ nome: "critérios de aceite na tarefa", resultado: "falha", detalhe: "a tarefa não traz \"Critérios de aceite:\"; sem critério objetivo o revisor automático não aprova (juízo por modelo desligado)" });
  const aprovado = !motivoEntrega && av.aprovado && criterios.length > 0;
  const relatorio = [`Revisão automática da ${id}, tentativa ${tentativa} (${VERSAO}, agente ${AGENTE})`,
    `Resultado: ${aprovado ? "APROVADA" : "REPROVADA"}`, `Entrega: ${ent ? ent.dados?.ref + " (sha256 " + ent.dados?.sha256 + ")" : "—"} · ${av.linhas} linhas`,
    ...itens.map((i) => `- ${i.nome}: ${i.resultado.toUpperCase()}${i.detalhe ? " — " + i.detalhe : ""}`),
    "Juízo por modelo: desligado (sem autorização de custo)."].join("\n") + "\n";
  const b = enc.encode(relatorio), s = await sha256(b);
  const up = await chamar("POST", "/pts/v1/arquivos", { tarefa: id, nome: `revisao-auto-t${tentativa}.txt`, conteudo_base64: btoa(String.fromCharCode(...b)), sha256: s });
  if (up.status === 201 || up.d?.ja_existia) await evento({ tipo: "evidencia", evidencia: { tipo: "relatorio", ref: up.d.ref, sha256: s, em: new Date().toISOString() } });
  if (!aprovado) {
    const falhas = itens.filter((i) => i.resultado === "falha").map((i) => i.detalhe || i.nome).join("; ");
    await evento({ tipo: "nota", para: t.executor, texto: `Revisão automática reprovou a tentativa ${tentativa}: ${falhas}`.slice(0, 1500) });
  }
  await evento({ tipo: "teste", testes: { resultado: aprovado ? "aprovado" : "reprovado", origem: "revisor", ambiente: "homologacao", executado_por: AGENTE, itens } });
  if (aprovado) await evento({ tipo: "estado", estado: "aguardando_aprovacao", obs: "revisão automática aprovada; a decisão final é do Renato" });
  return { aprovado, itens: itens.length };
}

export async function atender(req: Request): Promise<Response> {
  if (req.method === "GET") return J({ ok: true, servidor: VERSAO, agente: AGENTE, modelo: "desligado" });
  if (req.method !== "POST") return J({ erro: "método" }, 405);
  let msg: any;
  try { msg = await req.json(); } catch { return J({ erro: "JSON inválido" }, 400); }
  try {
    const i = msg?.integridade;
    if (!i || i.emissor !== "solutions-estudio" || typeof i.assinatura !== "string") return J({ erro: "sem selo do Estúdio" }, 401);
    const { data: ok, error } = await sbc().rpc("pts_api", { op: "conferir_selo_estudio", p: { mensagem: msg } });
    if (error) throw new Error("conferência do selo indisponível");
    if (ok !== true) return J({ erro: "selo inválido" }, 401);
    if (msg.agente !== AGENTE) return J({ erro: "agente desconhecido" }, 404);
    if (msg.tarefa?.projeto !== "teste") return J({ aceito: true, ignorado: "fora do projeto teste" }, 200);
    if (msg.motivo !== "auditar") return J({ aceito: true, ignorado: "item " + msg.motivo }, 200);
    const r = await revisar(msg);
    return J({ aceito: true, concluido: true, item: msg.item, servidor: VERSAO, ...r }, 200);
  } catch (e) {
    console.error(e); return J({ erro: "indisponível" }, 503);
  }
}
if (import.meta.main) Deno.serve(atender);
