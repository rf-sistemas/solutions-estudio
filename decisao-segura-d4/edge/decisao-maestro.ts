// D4 · CA-3 (parecer D3 9b43b2c) — rota autenticada de decisão do Maestro na pts-hml. PROPOSTA, NÃO IMPLANTADA. Contrato: ../CONTRATO-D8.md
//   POST /pts/v1/maestro/apresentar  o servidor monta a prévia a partir do commit e emite o selo (10 min, 1 uso)
//   POST /pts/v1/maestro/decisoes    aprovar | rejeitar | pedir_ajuste | autorizar_publicacao, com a passkey do Renato
//   POST /pts/v1/maestro/conferir    relê tudo; aprovação que não vale mais é invalidada
//   GET  /pts/v1/maestro/situacao?tarefa=TSK-…
// Nada do que o navegador manda é aceito como verdade: serve só para comparar com o que o servidor leu na Central e no GitHub.
// Sem leitura, sem chave fixada ou sem segredo = recusa. Nenhuma rota faz merge nem publica.
// deno-lint-ignore-file no-explicit-any
export const VALIDADE_PASSKEY_MIN = 5, MAX_TELA = 2_000_000;
export type Dep = {
  rpc: (op: string, p: Record<string, unknown>) => Promise<any>; fetch: typeof fetch; token: string | undefined;
  login: (req: Request) => Promise<any>; chaveFixada: () => Promise<any>; conferirAssinatura: (chave: any, corpo: string, a: any) => Promise<string | null>;
  corpoDecisao: (x: any) => string; tarefaIntegra: (tarefa: string) => Promise<boolean>;
  ancora: (x: { decisao: number; tarefa: string; resultado: string; por: string; motivo: string }) => Promise<Record<string, unknown>>;
  assinarMensagem: (x: { tarefa: string; por: string; para: string; texto: string }) => Promise<Record<string, unknown>>;
};
class Recusa extends Error { status: number; constructor(status: number, m: string) { super(m); this.status = status; } }
const SHA40 = /^[0-9a-f]{40}$/, SHA64 = /^[0-9a-f]{64}$/, TSK = /^TSK-[0-9]{8}-[0-9A-Z]{6}$/;
const hex = (b: ArrayBuffer) => [...new Uint8Array(b)].map((x) => x.toString(16).padStart(2, "0")).join("");
const sha256 = async (b: Uint8Array | string) => hex(await crypto.subtle.digest("SHA-256", (typeof b === "string" ? new TextEncoder().encode(b) : b) as BufferSource));
const caminhoOk = (c: unknown): c is string => typeof c === "string" && c.length <= 200 && c.split("/").every((s) => /^[\w-][\w.-]*$/.test(s));
export const motivoAssinado = (texto: string, conteudoSha: string) => `${texto} [conteudo sha256=${conteudoSha}]`.trimStart();

export function leitorGitHub(f: typeof fetch, token: string | undefined) {
  async function pedir(rota: string, cru = false): Promise<Response | null> {
    if (!token) throw new Recusa(503, "o servidor não tem acesso de leitura ao GitHub: nada pode ser conferido");
    let r: Response;
    try { r = await f("https://api.github.com/repos/" + rota, { headers: { accept: cru ? "application/vnd.github.raw+json" : "application/vnd.github+json", authorization: "Bearer " + token, "x-github-api-version": "2022-11-28" } }); }
    catch { throw new Recusa(503, "o GitHub não respondeu: nada foi registrado"); }
    if (r.status === 404) return null;
    if (r.status !== 200) throw new Recusa(503, `o GitHub respondeu ${r.status}: nada foi registrado`);
    return r;
  }
  const seg = (c: string) => c.split("/").map(encodeURIComponent).join("/");
  return {
    async arquivo(repo: string, commit: string, caminho: string): Promise<Uint8Array | null> {
      const r = await pedir(`${repo}/contents/${seg(caminho)}?ref=${commit}`, true); if (!r) return null;
      const b = new Uint8Array(await r.arrayBuffer()); if (b.length > MAX_TELA) throw new Recusa(422, `${caminho} passa de 2 MB`); return b;
    },
    async ponta(repo: string, ramo: string): Promise<string | null> {
      const r = await pedir(`${repo}/git/ref/heads/${seg(ramo)}`), j = r ? await r.json() : null;
      return j?.ref === "refs/heads/" + ramo && SHA40.test(j?.object?.sha ?? "") ? j.object.sha : null;
    },
    async base(repo: string, commit: string): Promise<string> {
      const r = await pedir(`${repo}/compare/main...${commit}?per_page=1`), s = r ? (await r.json())?.merge_base_commit?.sha : null;
      if (!SHA40.test(s ?? "")) throw new Recusa(409, "não encontrei a versão anterior deste commit no main");
      if (s === commit) throw new Recusa(409, "este commit já está no main: não há o que decidir");
      return s;
    },
  };
}
type Leitor = ReturnType<typeof leitorGitHub>;
const texto = (b: Uint8Array, c: string) => { try { return new TextDecoder("utf-8", { fatal: true, ignoreBOM: true }).decode(b); } catch { throw new Recusa(422, c + " não é texto UTF-8"); } };

/** a tela completa de um commit: o HTML com as folhas de estilo do próprio repositório embutidas (mesma regra do telaDoCommit do D8) */
export async function telaDoCommit(gh: Leitor, repo: string, commit: string, tela: string): Promise<string | null> {
  const b = await gh.arquivo(repo, commit, tela); if (!b) return null;
  let html = texto(b, tela); const pasta = tela.split("/").slice(0, -1);
  if (/<script\b|<iframe\b|<object\b|<embed\b|<base\b/i.test(html)) throw new Recusa(422, `a tela de ${commit.slice(0, 7)} tem script ou conteúdo externo: não dá para garantir o que foi visto`);
  for (const tag of new Set(html.match(/<link\b[^>]*>/gi) ?? [])) {
    if (!/\brel\s*=\s*["']?[^"'>]*stylesheet/i.test(tag)) continue;
    const alvo = /\bhref\s*=\s*"([^"]*)"/i.exec(tag)?.[1] ?? "", c = [...pasta, ...alvo.replace(/^\.\//, "").split("/")].join("/");
    if (!caminhoOk(alvo.replace(/^\.\//, ""))) throw new Recusa(422, "folha de estilo fora do repositório: " + alvo.slice(0, 80));
    const css = await gh.arquivo(repo, commit, c); if (!css) throw new Recusa(422, "folha de estilo ausente no commit: " + c);
    const s = texto(css, c); if (/<\/style|@import/i.test(s)) throw new Recusa(422, "folha de estilo com conteúdo não permitido: " + c);
    html = html.split(tag).join(`<style>\n${s}\n</style>`);
  }
  if (html.length > MAX_TELA) throw new Recusa(422, "a tela passa de 2 MB");
  return html;
}

/** lê tudo de novo no GitHub: ponta do ramo, as duas telas e o arquivo do parecer */
async function observar(gh: Leitor, c: any, tela: string, largura: number, base?: string) {
  const [, prepo, pcommit, pcam] = /^([^@]+)@([0-9a-f]{40})\/(.+)$/.exec(c.parecer.arquivo) ?? [];
  if (!prepo || !caminhoOk(pcam)) throw new Recusa(409, "o endereço do parecer não é válido");
  const b = base ?? await gh.base(c.repositorio, c.commit);
  const [ponta, html, antes, par] = await Promise.all([gh.ponta(c.repositorio, c.ramo), telaDoCommit(gh, c.repositorio, c.commit, tela), telaDoCommit(gh, c.repositorio, b, tela), gh.arquivo(prepo, pcommit, pcam)]);
  if (html === null) throw new Recusa(409, `a tela ${tela} não existe no commit entregue`);
  return { html, antes, observado: { em: new Date().toISOString(), ponta, tela, largura, base: b, sha256: await sha256(html), anterior_sha256: antes === null ? null : await sha256(antes), parecer_sha256: par ? await sha256(par) : null } };
}
const certo = (r: any) => { if (!r || typeof r.status !== "number") throw new Recusa(503, "a Central não respondeu"); if (r.status >= 300) throw new Recusa(r.status, r.erro); return r; };

async function apresentar(d: Dep, humano: string, b: any) {
  const largura = b?.largura ?? 1280;
  if (!TSK.test(b?.tarefa ?? "") || typeof b?.demanda !== "string" || !caminhoOk(b?.tela) || !/\.html$/.test(b.tela) || !Number.isInteger(largura) || largura < 320 || largura > 2560) throw new Recusa(422, "informe tarefa, demanda, tela (.html) e largura válidas");
  const at = await d.rpc("atual", { tarefa: b.tarefa });
  if (at?.central?.erro) throw new Recusa(409, at.central.erro);
  if (!at?.decisao) throw new Recusa(409, "não há decisão aberta para esta tarefa");
  // na publicação a base é a que já foi aprovada: o "antes" não pode mudar entre as duas decisões
  const o = await observar(leitorGitHub(d.fetch, d.token), at.central, b.tela, largura, at.finalidade === "publicacao" ? at.aprovacao?.conteudo?.previa?.base : undefined);
  const r = certo(await d.rpc("apresentar", { tarefa: b.tarefa, demanda: b.demanda, humano, observado: o.observado }));
  const chave = await d.chaveFixada();
  return { ...r, telas: { anterior: o.antes, proposta: o.html }, passkey: chave ? { rp: chave.rp, credencial: chave.credencial } : null };
}

const TIPOS: Record<string, string> = { aprovar: "aprovada", rejeitar: "rejeitada", pedir_ajuste: "ajuste", autorizar_publicacao: "publicada" };
const CAMPOS = new Set(["formato", "tipo", "codigo", "proposta", "commit", "sha256", "chave", "texto", "valores", "apresentacao", "conteudo_sha256", "passkey", "passkey_em"]);
async function decidir(d: Dep, humano: string, b: any) {
  if (!b || typeof b !== "object" || Array.isArray(b) || b.formato !== "DECISAO-MAESTRO/1") throw new Recusa(422, "formato diferente de DECISAO-MAESTRO/1");
  const fora = Object.keys(b).filter((k) => !CAMPOS.has(k)); if (fora.length) throw new Recusa(422, "campo não aceito: " + fora[0].slice(0, 40));
  const resultado = Object.hasOwn(TIPOS, b.tipo) ? TIPOS[b.tipo] : null; if (!resultado) throw new Recusa(422, "tipo de decisão inválido");
  if (typeof b.chave !== "string" || !/^[\w.:-]{8,100}$/.test(b.chave) || !/^APR-[0-9a-f]{32}$/.test(b.apresentacao ?? "") || !SHA40.test(b.commit ?? "") || !SHA64.test(b.sha256 ?? "") || !SHA64.test(b.conteudo_sha256 ?? "")) throw new Recusa(422, "faltam dados do que foi apresentado (apresentação, commit, sha256, conteúdo ou chave)");
  if (b.valores !== undefined && (resultado !== "ajuste" || typeof b.valores !== "object")) throw new Recusa(422, "valores só no pedido de ajuste");
  const txt = ((typeof b.texto === "string" ? b.texto.trim() : "") + (b.valores ? " " + JSON.stringify(b.valores) : "")).trim();
  if (txt.length > 1500 || (resultado === "ajuste" && txt.length < 5)) throw new Recusa(422, resultado === "ajuste" ? "descreva o ajuste (5 a 1500 letras)" : "texto maior que 1500");
  const a = certo(await d.rpc("apresentacao", { id: b.apresentacao, humano, chave: b.chave, resultado, texto: txt }));
  if (a.repetida) return { status: 200, repetida: true, decisao: a.decisao, resultado: a.resultado, em: a.em };
  const c = a.conteudo;
  if (b.codigo !== c.demanda || b.commit !== c.commit || b.sha256 !== c.previa.sha256 || b.conteudo_sha256 !== a.conteudo_sha256) throw new Recusa(409, "o que você viu não é o que o servidor apresentou: abra a prévia de novo");
  // passkey sobre a decisão E o conteúdo
  let chave: any = null; try { chave = await d.chaveFixada(); } catch { throw new Recusa(503, "não consegui conferir a chave de decisão no GitHub; tente de novo"); }
  if (!chave) throw new Recusa(503, "a passkey do Renato não está cadastrada: nada pode ser decidido");
  if (!b.passkey || typeof b.passkey !== "object") throw new Recusa(428, "assine a decisão com a sua passkey");
  const em = typeof b.passkey_em === "string" ? b.passkey_em : "", motivo = motivoAssinado(txt, a.conteudo_sha256);
  if (!(Math.abs(Date.parse(em) - Date.now()) <= VALIDADE_PASSKEY_MIN * 60e3)) throw new Recusa(422, "assinatura com hora inválida ou vencida (vale 5 minutos)");
  const mp = await d.conferirAssinatura(chave, d.corpoDecisao({ decisao: a.decisao, resultado, motivo, em }), b.passkey);
  if (mp) throw new Recusa(403, "passkey recusada: " + mp);
  if (["aprovada", "publicada"].includes(resultado) && !await d.tarefaIntegra(a.tarefa)) throw new Recusa(409, "a tarefa não passou na conferência da cadeia");
  // releitura independente, agora; o banco compara de novo dentro da transação
  const gh = leitorGitHub(d.fetch, d.token), { observado } = await observar(gh, c, c.previa.tela, c.previa.largura, c.previa.base);
  const p: Record<string, unknown> = { apresentacao: b.apresentacao, resultado, por: humano, texto: txt, motivo, chave: b.chave, observado, passkey: b.passkey, passkey_em: em, impressao: chave.impressao };
  let r: any;
  if (resultado === "ajuste") { p.mensagem = `Ajuste pedido na versão ${c.commit.slice(0, 7)} (${c.demanda}): ${txt}`; p.mensagem_assinatura = await d.assinarMensagem({ tarefa: a.tarefa, por: humano, para: a.executor, texto: p.mensagem as string }); r = await d.rpc("decidir", p); }
  else for (let i = 0; i < 6; i++) {   // duas decisões simultâneas disputam a mesma prova de uso único: a que perde refaz com a seguinte
    p.ancora = await d.ancora({ decisao: a.decisao, tarefa: a.tarefa, resultado, por: humano, motivo });
    try { r = await d.rpc("decidir", p); } catch (e) { if (!/prova de decisão inválida ou já usada/.test(String((e as Error)?.message))) throw e; r = { status: 403, erro: "prova válida (colisão)" }; }
    if (!(r?.status === 403 && /prova válida/.test(String(r.erro)))) break;
    await new Promise((ok) => setTimeout(ok, 60 + Math.random() * 140));
  }
  certo(r); if (r.repetida || resultado !== "aprovada") return r;
  // fecha a janela entre a leitura e a gravação: se o ramo andou nesse meio-tempo, a aprovação cai antes da resposta
  let ponta: string | null | undefined; try { ponta = await gh.ponta(c.repositorio, c.ramo); } catch { return { ...r, aviso: "não reli o ramo depois de gravar; a publicação confere de novo" }; }
  if (ponta !== c.commit) { await d.rpc("conferir", { tarefa: a.tarefa, por: "central", observado: { ...observado, em: new Date().toISOString(), ponta } }); throw new Recusa(409, "o código mudou durante a decisão: a aprovação foi invalidada"); }
  return r;
}

async function conferirDeNovo(d: Dep, humano: string, b: any) {
  if (!TSK.test(b?.tarefa ?? "")) throw new Recusa(422, "tarefa inválida");
  const ap = (await d.rpc("atual", { tarefa: b.tarefa }))?.aprovacao; if (!ap) throw new Recusa(404, "não há aprovação nesta tarefa");
  // se a Central já sabe que não vale, não depende do GitHub
  const observado = ap.motivo_invalida ? null : (await observar(leitorGitHub(d.fetch, d.token), ap.conteudo, ap.conteudo.previa.tela, ap.conteudo.previa.largura, ap.conteudo.previa.base)).observado;
  return certo(await d.rpc("conferir", { tarefa: b.tarefa, por: humano, observado }));
}

/** null = a rota não é daqui */
export async function rotaMaestro(req: Request, rota: string, d: Dep): Promise<{ status: number; corpo: any; emissor?: string; erro?: string; resposta?: Response } | null> {
  const m = /^\/pts\/v1\/maestro\/(apresentar|decisoes|conferir|situacao)$/.exec(rota); if (!m) return null;
  if (req.method !== (m[1] === "situacao" ? "GET" : "POST")) return { status: 405, corpo: { erro: "método não aceito" }, erro: "método" };
  const lg = await d.login(req); if ("recusa" in lg) return { status: lg.recusa.status, corpo: null, resposta: lg.recusa, erro: lg.erro, emissor: lg.emissor };
  const emissor = "humano:" + lg.humano;
  try {
    let r: any;
    if (m[1] === "situacao") { const t = new URL(req.url).searchParams.get("tarefa") ?? ""; if (!TSK.test(t)) throw new Recusa(422, "tarefa inválida"); r = certo(await d.rpc("situacao", { tarefa: t })); }
    else { let b: any; try { b = JSON.parse(await req.text()); } catch { throw new Recusa(400, "JSON inválido"); } r = await (m[1] === "apresentar" ? apresentar : m[1] === "decisoes" ? decidir : conferirDeNovo)(d, lg.humano, b); }
    const { status = 200, ...corpo } = r; return { status, corpo, emissor };
  } catch (e) { if (e instanceof Recusa) return { status: e.status, corpo: { erro: e.message }, emissor, erro: e.message }; throw e; }
}
