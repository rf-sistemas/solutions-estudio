// D7 (26/12/2026, TSK-20261226-VM2QF1): de onde sai a entrega de um desenvolvedor. Só leitura.
// O repositório cadastrado no projeto (projetos.repo) NÃO diz onde a entrega está: as tarefas do projeto "teste" são entregues no
// solutions-estudio, e o cadastro dele é o solutions-tests. Quem diz é a linha ENTREGA que o agente registrou na conclusão da ordem.
// A tela manda só projeto + ordem (+ arquivo da lista). Repositório, ramo e commit saem sempre da Central, nunca do pedido da tela.

/** Repositórios aceitos por projeto. ESPELHO de pts_hml.d4_repos_do_projeto (D4), que já recusa a entrega na conclusão da ordem.
 *  Projeto que não está aqui (sistema de cliente) não tem entrega: nada é lido. */
export const REPOS_DO_PROJETO: Record<string, string[]> = {
  sol: ["rf-sistemas/solutions-estudio"],
  iap: ["rf-sistemas/ia-propria-solutions"],
  teste: ["rf-sistemas/solutions-estudio", "rf-sistemas/solutions-tests"],
};
const DIAS = 30, BASE = "main", TETO_TEXTO = 3_000_000, TETO_IMAGEM = 5_000_000;
const IMAGEM: Record<string, string> = { png: "image/png", jpg: "image/jpeg", jpeg: "image/jpeg", gif: "image/gif", webp: "image/webp", svg: "image/svg+xml" };

export type Entrega = { ordem: string; tarefa: string; titulo: string; agente: string; em: string; repo: string; ramo: string; commit: string };
export type Dep = {
  rpc: (nome: string, args: Record<string, unknown>) => Promise<any>;
  gh: (caminho: string, accept: string) => Promise<Response>;
};
export class Recusa extends Error { status: number; constructor(status: number, texto: string) { super(texto); this.status = status; } }

/** Uma única linha ENTREGA válida (mesma regra da Central, d1_fato_estado). Duas diferentes = não dá para saber qual é: nenhuma. */
export function lerEntrega(detalhe: unknown): { repo: string; ramo: string; commit: string } | null {
  const re = /^[ \t]*ENTREGA:[ \t]*repo=([\w.-]+\/[\w.-]+)[ \t]+ramo=(\S+)[ \t]+commit=([0-9a-f]{40})[ \t\r]*$/gm;
  const achadas = new Map<string, { repo: string; ramo: string; commit: string }>();
  for (const m of String(detalhe ?? "").matchAll(re)) achadas.set(`${m[1]} ${m[2]} ${m[3]}`, { repo: m[1], ramo: m[2], commit: m[3] });
  if (achadas.size !== 1) return null;
  const e = [...achadas.values()][0];
  return /^[\w][\w./-]{0,199}$/.test(e.ramo) && !e.ramo.includes("..") && !e.ramo.includes("//") ? e : null;
}

export async function listar(dep: Dep, projeto: string): Promise<Entrega[]> {
  const aceitos = Object.hasOwn(REPOS_DO_PROJETO, projeto) ? REPOS_DO_PROJETO[projeto] : [];
  if (!aceitos.length) return [];
  const [central, resumo] = await Promise.all([dep.rpc("pts_central", { op: "painel", p: { dias: DIAS } }), dep.rpc("pts_api", { op: "painel_resumo", p: {} })]);
  const candidatas: Entrega[] = [];
  for (const o of central?.ordens || []) {
    if (o.tipo !== "executar" || o.estado !== "concluida") continue;
    const fim = (o.atividade || []).filter((a: any) => a.fase === "conclusao").at(-1), e = lerEntrega(fim?.detalhe);
    if (!e || !aceitos.includes(e.repo)) continue;
    candidatas.push({ ordem: o.codigo, tarefa: o.tarefa, titulo: "", agente: o.para, em: fim.em, ...e });
  }
  // o projeto da entrega é o da TAREFA, lido no registro; o resumo traz as 100 últimas, as mais antigas são lidas uma a uma
  const tarefas = new Map<string, any>((resumo?.tarefas || []).map((t: any) => [t.id, t]));
  await Promise.all([...new Set(candidatas.map((c) => c.tarefa))].filter((t) => !tarefas.has(t)).map(async (t) => {
    const r = await dep.rpc("pts_api", { op: "painel_tarefa", p: { tarefa: t } }); if (r) tarefas.set(t, r);
  }));
  return candidatas.filter((c) => tarefas.get(c.tarefa)?.projeto === projeto)
    .map((c) => ({ ...c, titulo: String(tarefas.get(c.tarefa)?.titulo || c.tarefa) }))
    .sort((a, b) => String(b.em).localeCompare(String(a.em)));
}

async function achar(dep: Dep, projeto: string, ordem: string): Promise<Entrega> {
  if (!/^ORD-\d{8}-[0-9A-Z]{8}$/.test(ordem)) throw new Recusa(422, "ordem inválida");
  const e = (await listar(dep, projeto)).find((x) => x.ordem === ordem);
  if (!e) throw new Recusa(404, "esta ordem não tem entrega neste projeto");
  return e;
}
async function ghJson(dep: Dep, caminho: string, oque: string): Promise<any> {
  const r = await dep.gh(caminho, "application/vnd.github+json");
  if (!r.ok) throw new Recusa(502, `GitHub ${r.status}: não li ${oque}`);
  return await r.json();
}
type Arquivo = { caminho: string; situacao: string; mais: number; menos: number };
/** Arquivos que a entrega muda em relação à versão oficial; se ela já foi incorporada, os do próprio commit. */
async function arquivosDe(dep: Dep, e: Entrega): Promise<{ arquivos: Arquivo[]; origem: "main" | "commit"; cortada: boolean }> {
  const alvo = `${e.repo}@${e.commit.slice(0, 7)}`;
  let origem: "main" | "commit" = "main", fs = (await ghJson(dep, `/repos/${e.repo}/compare/${BASE}...${e.commit}`, alvo)).files || [];
  if (!fs.length) { origem = "commit"; fs = (await ghJson(dep, `/repos/${e.repo}/commits/${e.commit}`, alvo)).files || []; }
  return { origem, cortada: fs.length >= 300, arquivos: fs.map((f: any) => ({ caminho: f.filename, situacao: f.status, mais: f.additions || 0, menos: f.deletions || 0 })) };
}
/** O commit tem de estar no ramo declarado. Ramo apagado depois da entrega não impede a leitura (o commit é fixo), mas a tela avisa. */
async function conferirRamo(dep: Dep, e: Entrega): Promise<"no_ramo" | "ramo_avancou" | "ramo_apagado"> {
  const r = await dep.gh(`/repos/${e.repo}/compare/${e.commit}...${e.ramo}`, "application/vnd.github+json");
  if (r.status === 404) return "ramo_apagado";
  if (!r.ok) throw new Recusa(502, `GitHub ${r.status}: não conferi o ramo ${e.ramo}`);
  const s = (await r.json()).status;
  if (s === "identical") return "no_ramo";
  if (s === "ahead") return "ramo_avancou";
  throw new Recusa(409, `o commit ${e.commit.slice(0, 7)} não está no ramo ${e.ramo}`);
}
/** Páginas HTML que servem de prévia: as da entrega, fora de pastas de teste; index e "previa" primeiro, depois a mais rasa. */
export function previasDe(arquivos: Arquivo[]): string[] {
  const nota = (c: string) => (/(^|\/)index\.html?$/i.test(c) ? 0 : /previa/i.test(c.split("/").pop()!) ? 1 : 2);
  return arquivos.filter((a) => a.situacao !== "removed" && /\.html?$/i.test(a.caminho) && !/(^|\/)(testes?|tests?|node_modules)\//i.test(a.caminho)).map((a) => a.caminho)
    .sort((a, b) => nota(a) - nota(b) || a.split("/").length - b.split("/").length || a.localeCompare(b));
}

export async function abrir(dep: Dep, projeto: string, ordem: string) {
  const e = await achar(dep, projeto, ordem);
  const lista = await arquivosDe(dep, e), ramo = await conferirRamo(dep, e);
  return { entrega: e, situacao_ramo: ramo, ...lista, previas: previasDe(lista.arquivos) };
}

export async function arquivo(dep: Dep, projeto: string, ordem: string, caminho: string) {
  const e = await achar(dep, projeto, ordem);
  const f = (await arquivosDe(dep, e)).arquivos.find((a) => a.caminho === caminho);
  if (!f) throw new Recusa(404, "este arquivo não faz parte da entrega");
  if (f.situacao === "removed") throw new Recusa(410, "a entrega apagou este arquivo");
  const r = await dep.gh(`/repos/${e.repo}/contents/${caminho.split("/").map(encodeURIComponent).join("/")}?ref=${e.commit}`, "application/vnd.github.raw+json");
  if (!r.ok) throw new Recusa(502, `GitHub ${r.status}: não li ${caminho} em ${e.repo}@${e.commit.slice(0, 7)}`);
  const mime = IMAGEM[(caminho.split(".").pop() || "").toLowerCase()], teto = mime ? TETO_IMAGEM : TETO_TEXTO;
  const bytes = new Uint8Array(await r.arrayBuffer());
  if (bytes.length > teto) throw new Recusa(413, "arquivo grande demais para visualizar");
  const base = { repo: e.repo, ramo: e.ramo, commit: e.commit, arquivo: caminho, bytes: bytes.length };
  if (mime) { let s = ""; for (let i = 0; i < bytes.length; i += 32768) s += String.fromCharCode(...bytes.subarray(i, i + 32768)); return { ...base, mime, base64: btoa(s) }; }
  if (bytes.subarray(0, 8000).includes(0)) return { ...base, binario: true };
  return { ...base, conteudo: new TextDecoder().decode(bytes) };
}
