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
const DIAS = 30, JANELA = 100, TETO_TEXTO = 3_000_000, TETO_IMAGEM = 5_000_000;
const IMAGEM: Record<string, string> = { png: "image/png", jpg: "image/jpeg", jpeg: "image/jpeg", gif: "image/gif", webp: "image/webp", svg: "image/svg+xml" };

export type Entrega = { ordem: string; tarefa: string; titulo: string; agente: string; criada: string; em: string; repo: string; ramo: string; commit: string };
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
    candidatas.push({ ordem: o.codigo, tarefa: o.tarefa, titulo: "", agente: o.para, criada: o.criada_em, em: fim.em, ...e });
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
type Separada = { arquivos: Arquivo[]; base: string; cortada: boolean; de_fora: number; commits_de_fora: string[]; sem_citacao: boolean };
/** Só o trabalho DESTA ordem (R-1 do D5). O ramo pode nascer de cima de outro ainda não incorporado: comparar com o main trazia as ordens de baixo.
 *  Base = primeiro commit, seguindo o primeiro pai, anterior à emissão da ordem (hora da Central). Do que veio depois, valem os arquivos tocados
 *  pelos commits que citam a ordem; commit de outro trabalho trazido para o ramo, ou junção de ramos, não entra e a tela diz quantos ficaram de fora.
 *  Sem como separar: recusa, em vez de mostrar trabalho alheio. */
async function arquivosDe(dep: Dep, e: Entrega): Promise<Separada> {
  const alvo = `${e.repo}@${e.commit.slice(0, 7)}`, emitida = Date.parse(e.criada);
  if (!Number.isFinite(emitida)) throw new Recusa(409, "não há como separar esta entrega: a ordem está sem a hora de emissão");
  const lista: any[] = await ghJson(dep, `/repos/${e.repo}/commits?sha=${e.commit}&per_page=${JANELA}`, alvo);
  const porSha = new Map(lista.map((c) => [c.sha, c])), proprios: any[] = [];
  let c = porSha.get(e.commit);
  while (c && Date.parse(c.commit.committer.date) >= emitida) { proprios.push(c); c = porSha.get(c.parents[0]?.sha); }
  if (!proprios.length) throw new Recusa(409, "o commit entregue é anterior à ordem: não há como separar o que é dela");
  if (!c) throw new Recusa(409, "não há como separar esta entrega do trabalho anterior do ramo");
  const base = c.sha, fs = (await ghJson(dep, `/repos/${e.repo}/compare/${base}...${e.commit}`, alvo)).files || [];
  let arquivos: Arquivo[] = fs.map((f: any) => ({ caminho: f.filename, situacao: f.status, mais: f.additions || 0, menos: f.deletions || 0 }));
  const total = arquivos.length, cita = (x: any) => String(x.commit.message).toUpperCase().includes(e.ordem.slice(-8));
  const sem_citacao = !proprios.some(cita), dela = proprios.filter((x) => x.parents.length === 1 && (sem_citacao || cita(x))), fora = proprios.filter((x) => !dela.includes(x));
  if (fora.length) {
    const tocados = new Set<string>();
    for (const x of await Promise.all(dela.map((x) => ghJson(dep, `/repos/${e.repo}/commits/${x.sha}`, alvo)))) for (const f of x.files || []) tocados.add(f.filename);
    arquivos = arquivos.filter((a) => tocados.has(a.caminho));
  }
  return { arquivos, base, cortada: fs.length >= 300, de_fora: total - arquivos.length, commits_de_fora: fora.map((x) => x.sha), sem_citacao };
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
