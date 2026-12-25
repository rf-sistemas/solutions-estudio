// D4 · CA-3 (parecer D3 9b43b2c) — rota autenticada de decisão do Maestro na pts-hml. PROPOSTA, NÃO IMPLANTADA. Contrato: ../CONTRATO-D8.md
//   POST /pts/v1/maestro/apresentar  o servidor monta a prévia a partir do commit e emite o selo (10 min, 1 uso)
//   POST /pts/v1/maestro/decisoes    aprovar | rejeitar | pedir_ajuste | autorizar_publicacao, com a passkey do Renato
//   POST /pts/v1/maestro/conferir    relê tudo; aprovação que não vale mais é invalidada
//   GET  /pts/v1/maestro/situacao?tarefa=TSK-…
//   POST /pts/v1/maestro/retirada/{apresentar,decisoes}  novo ajuste ou desistência depois de aprovar, ou interrupção de publicação parada, com passkey: RETIRADA-MAESTRO/1 (CONTRATO-RETIRADA.md)
//   POST /pts/v1/maestro/publicacao/{iniciar,interromper}  registra o instante em que a publicação começa; daí em diante não há retirada
//   POST /pts/v1/maestro/publicacao  comprova: commit AUTORIZADO no main = "incorporada"; site entregando o conteúdo aprovado = "publicada" (não publica nada)
//   POST /pts/v1/maestro/tecnica/{apresentar,decisoes}  tarefa sem prévia visual: DECISAO-TECNICA/1, relatório conferido (decisao-tecnica.ts)
// Nada do que o navegador manda é aceito como verdade: serve só para comparar com o que o servidor leu na Central e no GitHub.
// Sem leitura, sem chave fixada ou sem segredo = recusa. Nenhuma rota faz merge nem publica: "publicada" é só o registro de uma leitura.
// deno-lint-ignore-file no-explicit-any
import { lerRelatorio } from "./decisao-tecnica.ts";
export const VALIDADE_PASSKEY_MIN = 5, MAX_TELA = 2_000_000;
export type Dep = {
  rpc: (op: string, p: Record<string, unknown>) => Promise<any>; fetch: typeof fetch; token: string | undefined;
  login: (req: Request) => Promise<any>; servico: (req: Request) => Promise<{ id: string } | null>; chaveFixada: () => Promise<any>; conferirAssinatura: (chave: any, corpo: string, a: any) => Promise<string | null>;
  corpoDecisao: (x: any) => string; tarefaIntegra: (tarefa: string) => Promise<boolean>;
  ancora: (x: { decisao: number; tarefa: string; resultado: string; por: string; motivo: string }) => Promise<Record<string, unknown>>;
  assinarMensagem: (x: { tarefa: string; por: string; para: string; texto: string }) => Promise<Record<string, unknown>>;
};
export class Recusa extends Error { status: number; extra?: Record<string, unknown>; constructor(status: number, m: string, extra?: Record<string, unknown>) { super(m); this.status = status; this.extra = extra; } }
const SHA40 = /^[0-9a-f]{40}$/, SHA64 = /^[0-9a-f]{64}$/, TSK = /^TSK-[0-9]{8}-[0-9A-Z]{6}$/;
const hex = (b: ArrayBuffer) => [...new Uint8Array(b)].map((x) => x.toString(16).padStart(2, "0")).join("");
export const sha256 = async (b: Uint8Array | string) => hex(await crypto.subtle.digest("SHA-256", (typeof b === "string" ? new TextEncoder().encode(b) : b) as BufferSource));
export const caminhoOk = (c: unknown): c is string => typeof c === "string" && c.length <= 200 && c.split("/").every((s) => /^[\w-][\w.-]*$/.test(s));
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
    /** o commit já faz parte do main? (o ponto comum dos dois é o próprio commit) */
    async noMain(repo: string, commit: string): Promise<boolean> {
      const r = await pedir(`${repo}/compare/main...${commit}?per_page=1`); return !!r && (await r.json())?.merge_base_commit?.sha === commit;
    },
    /** arquivos que mudaram entre dois commits. O GitHub lista no máximo 300: acima disso não dá para garantir a lista inteira */
    async mudancas(repo: string, de: string, ate: string): Promise<{ arquivo: string; situacao: string; mais: number; menos: number; blob: string | null; antes?: string }[]> {
      const r = await pedir(`${repo}/compare/${de}...${ate}?per_page=1`), f = r ? (await r.json())?.files : null;
      if (!Array.isArray(f)) throw new Recusa(409, "não encontrei a lista de arquivos alterados");
      if (f.length >= 300) throw new Recusa(422, "a alteração tem 300 arquivos ou mais: não dá para conferir a lista inteira");
      return f.map((x: any) => ({ arquivo: String(x.filename), situacao: String(x.status), mais: Number(x.additions) || 0, menos: Number(x.deletions) || 0, blob: x.sha ?? null, ...(x.previous_filename ? { antes: String(x.previous_filename) } : {}) }))
        .sort((a, b) => a.arquivo < b.arquivo ? -1 : 1);
    },
  };
}
export type Leitor = ReturnType<typeof leitorGitHub>;
export const texto = (b: Uint8Array, c: string) => { try { return new TextDecoder("utf-8", { fatal: true, ignoreBOM: true }).decode(b); } catch { throw new Recusa(422, c + " não é texto UTF-8"); } };

/** a tela completa de um commit: o HTML com as folhas de estilo do próprio repositório embutidas (mesma regra do telaDoCommit do D8) */
export async function telaDoCommit(gh: Pick<Leitor, "arquivo">, repo: string, commit: string, tela: string): Promise<string | null> {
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

/** o SITE, lido como qualquer visitante: mesma montagem de tela do repositório, para comparar o mesmo hash. O endereço vem só da configuração da Central */
export function leitorSite(f: typeof fetch, endereco: string, commit: string): Pick<Leitor, "arquivo"> {
  const raiz = new URL(endereco); if (raiz.protocol !== "https:" || !raiz.pathname.endsWith("/") || raiz.search || raiz.username) throw new Recusa(503, "o endereço do site cadastrado na Central não é válido");
  return { async arquivo(_repo: string, _commit: string, caminho: string) {
    const r = await f(new URL(caminho + "?v=" + commit, raiz), { redirect: "error", cache: "no-store", headers: { "cache-control": "no-cache" }, signal: AbortSignal.timeout(15_000) });
    if (r.status === 404) return null; if (r.status !== 200) throw new Error("o site respondeu " + r.status);
    const b = new Uint8Array(await r.arrayBuffer()); if (b.length > MAX_TELA) throw new Error("arquivo do site passa de 2 MB"); return b;
  } };
}

type Alvo = { tela: string; largura: number; base?: string } | { relatorio: string; base?: string };
const alvoDe = (c: any): Alvo => c.relatorio ? { relatorio: c.relatorio.arquivo, base: c.relatorio.base } : { tela: c.previa.tela, largura: c.previa.largura, base: c.previa.base };
/** lê tudo de novo no GitHub: ponta do ramo, o arquivo do parecer e o que será decidido (as duas telas, ou o relatório técnico) */
async function observar(gh: Leitor, c: any, alvo: Alvo, demanda: string) {
  const [, prepo, pcommit, pcam] = /^([^@]+)@([0-9a-f]{40})\/(.+)$/.exec(c.parecer.arquivo) ?? [];
  if (!prepo || !caminhoOk(pcam)) throw new Recusa(409, "o endereço do parecer não é válido");
  const b = alvo.base ?? await gh.base(c.repositorio, c.commit);
  if ("relatorio" in alvo) {
    const [ponta, rel, par] = await Promise.all([gh.ponta(c.repositorio, c.ramo), lerRelatorio(gh, c, alvo.relatorio, b, demanda), gh.arquivo(prepo, pcommit, pcam)]);
    return { rel, html: "", antes: null, observado: { em: new Date().toISOString(), ponta, relatorio: alvo.relatorio, base: b, ...rel.observado, parecer_sha256: par ? await sha256(par) : null } };
  }
  const { tela, largura } = alvo;
  const [ponta, html, antes, par] = await Promise.all([gh.ponta(c.repositorio, c.ramo), telaDoCommit(gh, c.repositorio, c.commit, tela), telaDoCommit(gh, c.repositorio, b, tela), gh.arquivo(prepo, pcommit, pcam)]);
  if (html === null) throw new Recusa(409, `a tela ${tela} não existe no commit entregue`);
  return { rel: null, html, antes, observado: { em: new Date().toISOString(), ponta, tela, largura, base: b, sha256: await sha256(html), anterior_sha256: antes === null ? null : await sha256(antes), parecer_sha256: par ? await sha256(par) : null } };
}
const certo = (r: any) => { if (!r || typeof r.status !== "number") throw new Recusa(503, "a Central não respondeu"); if (r.status >= 300) { const { status, erro, ...extra } = r; throw new Recusa(status, erro, extra); } return r; };

// ---------- o que o main tem agora, comparado com o que o Renato aprovou ----------
/** 422 = o arquivo existe, mas não dá para comparar (tela com script, lista cortada em 300): isso não é falta de resposta do GitHub */
const semComparar = <T>(p: Promise<T>): Promise<T | "nao_da"> => p.catch((e) => { if (e instanceof Recusa && e.status === 422) return "nao_da" as const; throw e; });
type Main = { conteudo_no_main: boolean | null; main_livre: boolean };
/** conteudo_no_main: o conteúdo aprovado já está no main, mesmo que por outro commit (RT-7; null = não dá para saber).
 *  main_livre: juntar o commit agora resulta no que foi aprovado (RT-1): o main está igual ao "antes" que o Renato viu, ou já igual ao aprovado */
async function compararMain(gh: Leitor, c: any, main: string): Promise<Main> {
  if (c.previa) {
    const t = await semComparar(telaDoCommit(gh, c.repositorio, main, c.previa.tela)), s = t === null || t === "nao_da" ? null : await sha256(t);
    if (t === "nao_da") return { conteudo_no_main: false, main_livre: false };
    return { conteudo_no_main: s === c.previa.sha256 && s !== c.previa.anterior_sha256, main_livre: s === c.previa.anterior_sha256 || s === c.previa.sha256 };
  }
  const [meus, dele] = await Promise.all([gh.mudancas(c.repositorio, c.relatorio.base, c.commit), semComparar(gh.mudancas(c.repositorio, c.relatorio.base, main))]);
  if (dele === "nao_da") return { conteudo_no_main: null, main_livre: false };
  const no = new Map(dele.flatMap((x) => x.antes ? [[x.arquivo, x], [x.antes, { ...x, situacao: "removed" }]] as [string, any][] : [[x.arquivo, x]] as [string, any][]));
  const igual = (x: any) => { const y = no.get(x.arquivo); return !!y && (x.situacao === "removed" ? y.situacao === "removed" : !!x.blob && y.blob === x.blob && y.situacao !== "removed"); };
  return { conteudo_no_main: meus.length > 0 && meus.every(igual), main_livre: meus.every((x) => igual(x) || (!no.has(x.arquivo) && !(x.antes && no.has(x.antes)))) };
}
async function lerMain(gh: Leitor, c: any): Promise<Main & { main: string; no_main: boolean }> {
  const main = await gh.ponta(c.repositorio, "main"); if (!main) throw new Recusa(503, "não consegui ler o main: nada foi registrado");
  const [no_main, x] = await Promise.all([gh.noMain(c.repositorio, c.commit), compararMain(gh, c, main)]); return { main, no_main, ...x };
}

async function apresentar(d: Dep, humano: string, b: any, tecnica = false) {
  const largura = b?.largura ?? 1280;
  if (tecnica) { if (!TSK.test(b?.tarefa ?? "") || typeof b?.demanda !== "string" || !caminhoOk(b?.relatorio) || !/\.json$/.test(b.relatorio)) throw new Recusa(422, "informe tarefa, demanda e relatorio (.json) válidos"); }
  else if (!TSK.test(b?.tarefa ?? "") || typeof b?.demanda !== "string" || !caminhoOk(b?.tela) || !/\.html$/.test(b.tela) || !Number.isInteger(largura) || largura < 320 || largura > 2560) throw new Recusa(422, "informe tarefa, demanda, tela (.html) e largura válidas");
  const at = await d.rpc("atual", { tarefa: b.tarefa });
  if (at?.central?.erro) throw new Recusa(409, at.central.erro);
  if (!at?.decisao) throw new Recusa(409, "não há decisão aberta para esta tarefa");
  // na publicação a base é a que já foi aprovada: o "antes" não pode mudar entre as duas decisões
  const pub = at.finalidade === "publicacao", ap = at.aprovacao?.conteudo, base = pub ? (tecnica ? ap?.relatorio?.base : ap?.previa?.base) : undefined, gh = leitorGitHub(d.fetch, d.token);
  if (pub && !base) throw new Recusa(409, tecnica ? "a aprovação desta tarefa foi visual: autorize pela prévia" : "a aprovação desta tarefa foi técnica: autorize pelo relatório");
  if (pub && await gh.noMain(at.central.repositorio, at.central.commit)) throw new Recusa(409, "este commit já está no main sem autorização registrada: avise a coordenação");
  const o = await observar(gh, at.central, tecnica ? { relatorio: b.relatorio, base } : { tela: b.tela, largura, base }, b.demanda);
  const r = certo(await d.rpc("apresentar", { tarefa: b.tarefa, demanda: b.demanda, humano, observado: o.observado }));
  const chave = await d.chaveFixada();
  return { ...r, ...(o.rel ? { relatorio: { texto: o.rel.texto, dados: o.rel.dados, avisos: o.rel.avisos } } : { telas: { anterior: o.antes, proposta: o.html } }), passkey: chave ? { rp: chave.rp, credencial: chave.credencial } : null };
}

/** passkey sobre a decisão E o conteúdo */
async function conferirPasskey(d: Dep, b: any, decisao: number, resultado: string, txt: string, conteudoSha: string) {
  let chave: any = null; try { chave = await d.chaveFixada(); } catch { throw new Recusa(503, "não consegui conferir a chave de decisão no GitHub; tente de novo"); }
  if (!chave) throw new Recusa(503, "a passkey do Renato não está cadastrada: nada pode ser decidido");
  if (!b.passkey || typeof b.passkey !== "object") throw new Recusa(428, "assine a decisão com a sua passkey");
  const em = typeof b.passkey_em === "string" ? b.passkey_em : "", motivo = motivoAssinado(txt, conteudoSha);
  if (!(Math.abs(Date.parse(em) - Date.now()) <= VALIDADE_PASSKEY_MIN * 60e3)) throw new Recusa(422, "assinatura com hora inválida ou vencida (vale 5 minutos)");
  const mp = await d.conferirAssinatura(chave, d.corpoDecisao({ decisao, resultado, motivo, em }), b.passkey);
  if (mp) throw new Recusa(403, "passkey recusada: " + mp);
  return { chave, em, motivo };
}
/** grava com a âncora da Central. Duas decisões simultâneas disputam a mesma prova de uso único: a que perde refaz com a seguinte */
async function comAncora(d: Dep, op: string, p: Record<string, unknown>, x: Parameters<Dep["ancora"]>[0]): Promise<any> {
  let r: any;
  for (let i = 0; i < 6; i++) {
    p.ancora = await d.ancora(x);
    try { r = await d.rpc(op, p); } catch (e) { if (!/prova de decisão inválida ou já usada|desistência não gravada: .*decisão sem prova válida/.test(String((e as Error)?.message))) throw e; r = { status: 403, erro: "prova válida (colisão)" }; }
    if (!(r?.status === 403 && /prova válida/.test(String(r.erro)))) break;
    await new Promise((ok) => setTimeout(ok, 60 + Math.random() * 140));
  }
  return r;
}

const TIPOS: Record<string, string> = { aprovar: "aprovada", rejeitar: "rejeitada", pedir_ajuste: "ajuste", autorizar_publicacao: "publicada" };
const CAMPOS = new Set(["formato", "tipo", "codigo", "proposta", "commit", "sha256", "chave", "texto", "valores", "apresentacao", "conteudo_sha256", "passkey", "passkey_em"]);
// no envio técnico (contrato novo) a palavra assinada para autorizar já é a definitiva
const TIPOS_TEC: Record<string, string> = { ...TIPOS, autorizar_publicacao: "publicacao_autorizada" }, FORA_TEC = new Set(["proposta", "valores"]);
async function decidir(d: Dep, humano: string, b: any, tecnica = false) {
  const formato = tecnica ? "DECISAO-TECNICA/1" : "DECISAO-MAESTRO/1", tipos = tecnica ? TIPOS_TEC : TIPOS;
  if (!b || typeof b !== "object" || Array.isArray(b) || b.formato !== formato) throw new Recusa(422, "formato diferente de " + formato);
  const fora = Object.keys(b).filter((k) => !CAMPOS.has(k) || (tecnica && FORA_TEC.has(k))); if (fora.length) throw new Recusa(422, "campo não aceito: " + fora[0].slice(0, 40));
  const resultado = Object.hasOwn(tipos, b.tipo) ? tipos[b.tipo] : null; if (!resultado) throw new Recusa(422, "tipo de decisão inválido");
  if (typeof b.chave !== "string" || !/^[\w.:-]{8,100}$/.test(b.chave) || !/^APR-[0-9a-f]{32}$/.test(b.apresentacao ?? "") || !SHA40.test(b.commit ?? "") || !SHA64.test(b.sha256 ?? "") || !SHA64.test(b.conteudo_sha256 ?? "")) throw new Recusa(422, "faltam dados do que foi apresentado (apresentação, commit, sha256, conteúdo ou chave)");
  if (b.valores !== undefined && (resultado !== "ajuste" || typeof b.valores !== "object")) throw new Recusa(422, "valores só no pedido de ajuste");
  const txt = ((typeof b.texto === "string" ? b.texto.trim() : "") + (b.valores ? " " + JSON.stringify(b.valores) : "")).trim();
  if (txt.length > 1500 || (resultado === "ajuste" && txt.length < 5)) throw new Recusa(422, resultado === "ajuste" ? "descreva o ajuste (5 a 1500 letras)" : "texto maior que 1500");
  const a = certo(await d.rpc("apresentacao", { id: b.apresentacao, humano, chave: b.chave, resultado, texto: txt }));
  if (a.repetida) return { status: 200, repetida: true, decisao: a.decisao, resultado: a.resultado, em: a.em };
  const c = a.conteudo;
  if (tecnica !== !!c.relatorio) throw new Recusa(422, "esta apresentação é " + (c.relatorio ? "técnica" : "visual") + ": use a rota dela");
  if (b.codigo !== c.demanda || b.commit !== c.commit || b.sha256 !== (c.relatorio?.apresentado_sha256 ?? c.previa?.sha256) || b.conteudo_sha256 !== a.conteudo_sha256) throw new Recusa(409, "o que você viu não é o que o servidor apresentou: abra a prévia de novo");
  const { chave, em, motivo } = await conferirPasskey(d, b, a.decisao, resultado, txt, a.conteudo_sha256);
  if (["aprovada", "publicada", "publicacao_autorizada"].includes(resultado) && !await d.tarefaIntegra(a.tarefa)) throw new Recusa(409, "a tarefa não passou na conferência da cadeia");
  // releitura independente, agora; o banco compara de novo dentro da transação
  const gh = leitorGitHub(d.fetch, d.token), { observado } = await observar(gh, c, alvoDe(c), c.demanda);
  const p: Record<string, unknown> = { apresentacao: b.apresentacao, resultado, por: humano, texto: txt, motivo, chave: b.chave, observado, passkey: b.passkey, passkey_em: em, impressao: chave.impressao };
  let r: any;
  if (resultado === "ajuste") { p.mensagem = `Ajuste pedido na versão ${c.commit.slice(0, 7)} (${c.demanda}): ${txt}`; p.mensagem_assinatura = await d.assinarMensagem({ tarefa: a.tarefa, por: humano, para: a.executor, texto: p.mensagem as string }); r = await d.rpc("decidir", p); }
  else r = await comAncora(d, "decidir", p, { decisao: a.decisao, tarefa: a.tarefa, resultado: resultado === "publicada" ? "publicacao_autorizada" : resultado, por: humano, motivo });
  certo(r); if (r.repetida || !["aprovada", "publicada", "publicacao_autorizada"].includes(resultado)) return r;
  // fecha a janela entre a leitura e a gravação: se o ramo andou nesse meio-tempo, a aprovação (e a autorização) cai antes da resposta
  let ponta: string | null | undefined; try { ponta = await gh.ponta(c.repositorio, c.ramo); } catch { return { ...r, aviso: "não reli o ramo depois de gravar; a publicação confere de novo" }; }
  if (ponta !== c.commit) { await d.rpc("conferir", { tarefa: a.tarefa, por: "central", observado: { ...observado, em: new Date().toISOString(), ponta } }); throw new Recusa(409, "o código mudou durante a decisão: a aprovação foi invalidada"); }
  return r;
}

async function conferirDeNovo(d: Dep, humano: string, b: any) {
  if (!TSK.test(b?.tarefa ?? "")) throw new Recusa(422, "tarefa inválida");
  const at = await d.rpc("atual", { tarefa: b.tarefa }), ap = at?.aprovacao; if (!ap) throw new Recusa(404, "não há aprovação nesta tarefa");
  const retirada = await retiradaNoMain(d, at);   // RT-3
  // se a Central já sabe que não vale, não depende do GitHub
  const c = ap.conteudo, gh = leitorGitHub(d.fetch, d.token), observado: any = ap.motivo_invalida || at.inicio ? null : (await observar(gh, c, alvoDe(c), c.demanda)).observado;
  let extra: Record<string, unknown> = {};
  if (at.inicio) extra = { aviso: at.estado === "publicacao_autorizada" ? "publicação em curso: vale a conferência feita no início dela" : "já incorporada ao main" };
  if (observado && await gh.noMain(c.repositorio, c.commit)) {
    // autorizado e já no main: o ramo pode ter sido apagado depois da junção, e isso não é mudança de código
    if (at.estado === "publicacao_autorizada") { if (observado.ponta === null) observado.ponta = c.commit; extra = { alerta: "o commit autorizado foi para o main sem início de publicação registrado: confirme em /maestro/publicacao" }; }
    else if (at.estado === "aprovada") extra = { alerta: "o commit já está no main SEM autorização de publicação registrada" };
  }
  const r = certo(await d.rpc("conferir", { tarefa: b.tarefa, por: humano, observado })), mudou = r.publicacao?.mudou_depois_do_inicio;
  const alerta = [extra.alerta, retirada.alerta, mudou && "mudou depois do início: " + mudou].filter(Boolean).join("; "), aviso = [extra.aviso, retirada.aviso].filter(Boolean).join("; ");
  return { ...r, ...(alerta ? { alerta } : {}), ...(aviso ? { aviso } : {}) };
}
/** RT-3: uma versão de que o Renato desistiu (ou mandou ajustar) apareceu no main? Vale também com a tarefa encerrada ou devolvida */
async function retiradaNoMain(d: Dep, at: any): Promise<{ alerta?: string; aviso?: string }> {
  const l: any[] = at.retiradas ?? []; if (!l.length || ["incorporada", "publicada"].includes(at.estado)) return {};
  const gh = leitorGitHub(d.fetch, d.token), c = at.aprovacao?.conteudo;
  try {
    // a versão nova costuma nascer da antiga: se ela já está no main, a antiga veio junto e isso não é desvio
    if (c && !l.some((x) => x.commit === c.commit) && await gh.noMain(c.repositorio, c.commit)) return {};
    for (const x of l) if (await gh.noMain(x.repositorio, x.commit)) return { alerta: `a versão ${x.commit.slice(0, 7)}, ${x.tipo === "desistir" ? "de que o Renato desistiu" : "em que o Renato pediu novo ajuste"}, ESTÁ no main: avise a coordenação` };
    if (c?.previa && l.some((x) => x.commit === c.commit)) { const main = await gh.ponta(c.repositorio, "main"); if (main && (await compararMain(gh, c, main)).conteudo_no_main) return { alerta: `o conteúdo da versão ${c.commit.slice(0, 7)}, retirada pelo Renato, ESTÁ no main por outro commit: avise a coordenação` }; }
    return {};
  } catch (e) { if (e instanceof Recusa) return { aviso: "não consegui conferir se a versão retirada está no main" }; throw e; }
}

// ---------- voltar atrás depois de aprovar, antes de a publicação começar ----------
const CAMPOS_RET = new Set(["formato", "tipo", "retirada", "aprovacao", "commit", "conteudo_sha256", "chave", "texto", "valores", "passkey", "passkey_em"]);
/** o que a passkey assina em cada pedido; desistir encerra a tarefa, e o registro da Central para isso é "cancelada" */
const ASSINA_RET: Record<string, string> = { novo_ajuste: "novo_ajuste", desistir: "cancelada", interromper: "publicacao_interrompida" };
/** a Central é quem garante a ordem; o GitHub só mostra se alguém juntou sem avisar. Sem resposta dele, parar continua possível, com aviso */
async function mainNaRetirada(d: Dep, c: any) { const em = new Date().toISOString(); try { return { em, ...await lerMain(leitorGitHub(d.fetch, d.token), c) }; } catch (e) { if (!(e instanceof Recusa)) throw e; return { em, no_main: null, conteudo_no_main: null, aviso: "não consegui conferir no GitHub se esta versão já estava no main" }; } }
const FORA_DO_FLUXO = "o commit já está no main sem início de publicação registrado: voltar atrás por aqui não o retira de lá", POR_OUTRO = "o conteúdo desta versão já está no main por outro commit (squash ou rebase): voltar atrás por aqui não o retira de lá";

async function apresentarRetirada(d: Dep, humano: string, b: any) {
  if (!TSK.test(b?.tarefa ?? "") || !Object.hasOwn(ASSINA_RET, b?.tipo)) throw new Recusa(422, "informe tarefa e tipo (novo_ajuste, desistir ou interromper)");
  const r = certo(await d.rpc("retirada_apresentar", { tarefa: b.tarefa, tipo: b.tipo, humano })), chave = await d.chaveFixada();
  return { ...r, passkey: chave ? { rp: chave.rp, credencial: chave.credencial } : null };
}
async function retirar(d: Dep, humano: string, b: any) {
  if (!b || typeof b !== "object" || Array.isArray(b) || b.formato !== "RETIRADA-MAESTRO/1") throw new Recusa(422, "formato diferente de RETIRADA-MAESTRO/1");
  const fora = Object.keys(b).find((k) => !CAMPOS_RET.has(k)); if (fora) throw new Recusa(422, "campo não aceito: " + fora.slice(0, 40));
  if (!Object.hasOwn(ASSINA_RET, b.tipo)) throw new Recusa(422, "tipo inválido");
  if (typeof b.chave !== "string" || !/^[\w.:-]{8,100}$/.test(b.chave) || !/^RET-[0-9a-f]{32}$/.test(b.retirada ?? "") || !SHA40.test(b.commit ?? "") || !SHA64.test(b.conteudo_sha256 ?? "") || !Number.isInteger(b.aprovacao)) throw new Recusa(422, "faltam dados do pedido (retirada, aprovação, commit, conteúdo ou chave)");
  if (b.valores !== undefined && (b.tipo !== "novo_ajuste" || !b.valores || typeof b.valores !== "object")) throw new Recusa(422, "valores só no novo ajuste");
  const txt = ((typeof b.texto === "string" ? b.texto.trim() : "") + (b.valores ? " " + JSON.stringify(b.valores) : "")).trim();
  if (txt.length > 1500 || (b.tipo !== "desistir" && txt.length < 5)) throw new Recusa(422, b.tipo === "novo_ajuste" ? "descreva o ajuste (5 a 1500 letras)" : b.tipo === "interromper" ? "diga por que a publicação foi interrompida (5 a 1500 letras)" : "texto maior que 1500");
  const a = certo(await d.rpc("retirada", { id: b.retirada, humano, chave: b.chave, texto: txt, tipo: b.tipo })); if (a.repetida) return a;
  const c = a.conteudo; if (b.tipo !== c.tipo || b.aprovacao !== c.aprovacao || b.commit !== c.commit || b.conteudo_sha256 !== a.conteudo_sha256) throw new Recusa(409, "o que você viu não é o que o servidor apresentou: abra de novo");
  const resultado = ASSINA_RET[b.tipo], { chave, em, motivo } = await conferirPasskey(d, b, a.decisao, resultado, txt, a.conteudo_sha256);
  const ap = (await d.rpc("atual", { tarefa: a.tarefa }))?.aprovacao?.conteudo, observado: any = await mainNaRetirada(d, ap?.commit === c.commit ? ap : c);
  if (b.tipo === "interromper" && observado.no_main === null) throw new Recusa(503, "não consegui conferir o main: nada foi registrado");
  if (observado.no_main) throw new Recusa(409, b.tipo === "interromper" ? "o commit já está no main: confirme em /maestro/publicacao" : FORA_DO_FLUXO); if (observado.conteudo_no_main) throw new Recusa(409, POR_OUTRO);
  const r = certo(await comAncora(d, "retirar", { retirada: b.retirada, tipo: b.tipo, por: humano, texto: txt, motivo, chave: b.chave, observado, passkey: b.passkey, passkey_em: em, impressao: chave.impressao }, { decisao: a.decisao, tarefa: a.tarefa, resultado, por: humano, motivo }));
  return observado.no_main === null ? { ...r, aviso: "registrado, mas " + observado.aviso } : r;
}

// ---------- publicação ----------
/** quem publica pede o início ANTES de juntar. Só com esta resposta (201, ou 200 repetida) a junção pode acontecer */
async function iniciar(d: Dep, por: string, b: any) {
  if (!TSK.test(b?.tarefa ?? "") || typeof b?.chave !== "string") throw new Recusa(422, "informe tarefa e chave");
  const at = await d.rpc("atual", { tarefa: b.tarefa }), c = at?.aprovacao?.conteudo; let o: any = null; const gh = leitorGitHub(d.fetch, d.token);
  if (c && at.estado === "publicacao_autorizada" && !at.inicio && !at.aprovacao.motivo_invalida && !at.bloqueio) {
    const [{ observado }, m] = await Promise.all([observar(gh, c, alvoDe(c), c.demanda), lerMain(gh, c)]);
    if (m.no_main) throw new Recusa(409, "o commit já está no main sem início registrado: confirme em /maestro/publicacao"); o = { ...observado, ...m };
  }
  const r = certo(await d.rpc("iniciar", { tarefa: b.tarefa, chave: b.chave, por, observado: o }));
  if (r.repetida) {   // quem publica pergunta de novo antes de juntar: o main ou a tarefa podem ter mudado desde o início (RT-1, RT-9)
    let main: string | undefined, aviso: string | undefined;
    if (at.estado === "publicacao_autorizada") try { const m = await lerMain(gh, c); if (!m.no_main && !m.main_livre) main = "o main mudou no que o Renato aprovou: não junte, interrompa"; } catch (e) { if (!(e instanceof Recusa)) throw e; aviso = "não consegui reler o main: não junte antes de repetir"; }
    const alerta = [r.alerta, main].filter(Boolean).join("; "); return { ...r, ...(alerta ? { alerta } : {}), ...(aviso ? { aviso } : {}) };
  }
  // o ramo pode ter andado entre a leitura e a gravação: nesse caso o início é desfeito e a aprovação cai, antes de alguém juntar
  let ponta: string | null; try { ponta = await gh.ponta(c.repositorio, c.ramo); } catch { return { ...r, aviso: "não reli o ramo depois de gravar: junte só o commit informado" }; }
  if (ponta !== c.commit) {
    const lido = { ...o, em: new Date().toISOString(), ponta }; await d.rpc("interromper", { tarefa: b.tarefa, inicio: r.inicio, chave: b.chave, por: "central", motivo: "o ramo mudou no instante do início", observado: lido });
    await d.rpc("conferir", { tarefa: b.tarefa, por: "central", observado: lido }); throw new Recusa(409, "o código mudou no instante do início: nada pode ser publicado");
  }
  return r;
}
async function interromper(d: Dep, por: string, b: any) {
  if (!TSK.test(b?.tarefa ?? "") || !/^PUB-[0-9a-f]{32}$/.test(b?.inicio ?? "") || typeof b?.chave !== "string" || typeof b?.motivo !== "string" || b.motivo.length > 500) throw new Recusa(422, "informe tarefa, inicio, chave e motivo");
  const c = (await d.rpc("atual", { tarefa: b.tarefa }))?.aprovacao?.conteudo; if (!c) throw new Recusa(404, "não há aprovação com conteúdo nesta tarefa");
  const em = new Date().toISOString(), m = await lerMain(leitorGitHub(d.fetch, d.token), c);
  return certo(await d.rpc("interromper", { tarefa: b.tarefa, inicio: b.inicio, chave: b.chave, motivo: b.motivo, por, observado: { em, ...m } }));
}
/** dois fatos, duas leituras: o commit autorizado no main (incorporada) e o conteúdo aprovado no site (publicada). Nada é publicado aqui */
async function comprovar(d: Dep, por: string, b: any) {
  if (!TSK.test(b?.tarefa ?? "")) throw new Recusa(422, "tarefa inválida");
  const at = await d.rpc("atual", { tarefa: b.tarefa }), c = at?.aprovacao?.conteudo; if (!c) throw new Recusa(404, "não há aprovação com conteúdo nesta tarefa");
  const o: any = { em: new Date().toISOString(), repositorio: c.repositorio, commit: c.commit }; let aviso: string | undefined;
  if (!["publicacao_autorizada", "incorporada", "publicada"].includes(at.estado)) { const x = await retiradaNoMain(d, at); if (x.alerta) throw new Recusa(409, `não há publicação autorizada (${at.estado}); ATENÇÃO: ${x.alerta}`); }
  if (at.estado === "publicacao_autorizada") {
    const gh = leitorGitHub(d.fetch, d.token), main = await gh.ponta(c.repositorio, "main"), no_main = !!main && await gh.noMain(c.repositorio, c.commit); let conteudo_igual: boolean | null = false, conteudo_no_main: boolean | null = null;
    if (main && !no_main) conteudo_no_main = (await compararMain(gh, c, main)).conteudo_no_main;
    // "incorporada" é o fato de o commit estar no main; se o conteúdo ainda é o aprovado fica anotado à parte e não impede o registro (RT-1)
    if (no_main && c.previa) { const t = await semComparar(telaDoCommit(gh, c.repositorio, main!, c.previa.tela)); conteudo_igual = t !== null && t !== "nao_da" && await sha256(t) === c.previa.sha256; }
    if (no_main && c.relatorio) {   // nenhum arquivo aprovado foi mexido no main depois do commit
      const [meus, depois] = await Promise.all([gh.mudancas(c.repositorio, c.relatorio.base, c.commit), main === c.commit ? [] : semComparar(gh.mudancas(c.repositorio, c.commit, main!))]), dela = new Set(meus.flatMap((x) => [x.arquivo, x.antes]));
      conteudo_igual = depois === "nao_da" ? null : !depois.some((x) => dela.has(x.arquivo) || (x.antes && dela.has(x.antes)));
    }
    Object.assign(o, { main, no_main, conteudo_igual, conteudo_no_main });
  }
  if (c.previa && at.site && (at.estado === "incorporada" || o.no_main)) {   // o site fora do ar não apaga o que já se sabe do main
    try { const t = await telaDoCommit(leitorSite(d.fetch, at.site, c.commit), c.repositorio, c.commit, c.previa.tela); o.site = { endereco: at.site, sha256: t === null ? null : await sha256(t) };
      if (o.site.sha256 !== c.previa.sha256) aviso = "está no main, mas o site ainda não entrega a versão aprovada"; }
    catch (e) { aviso = "está no main; " + (e instanceof Recusa ? e.message : "não consegui ler o site agora"); }
  }
  const r = certo(await d.rpc("comprovar", { tarefa: b.tarefa, por, observado: o })); return aviso ? { ...r, aviso } : r;
}

/** null = a rota não é daqui */
export async function rotaMaestro(req: Request, rota: string, dep: Dep): Promise<{ status: number; corpo: any; emissor?: string; erro?: string; resposta?: Response } | null> {
  const m = /^\/pts\/v1\/maestro\/(apresentar|decisoes|conferir|situacao|publicacao|publicacao\/iniciar|publicacao\/interromper|retirada\/apresentar|retirada\/decisoes|tecnica\/apresentar|tecnica\/decisoes)$/.exec(rota); if (!m) return null;
  // duas decisões ao mesmo tempo podem se travar no banco (RT-8): ele desfaz uma por inteiro, e ela é tentada de novo
  const d: Dep = { ...dep, rpc: async (op, p) => { for (let i = 0; ; i++) try { return await dep.rpc(op, p); } catch (e: any) { if (i >= 3 || !(e?.code === "40P01" || /deadlock detected/.test(String(e?.message)))) throw e; await new Promise((ok) => setTimeout(ok, 50 + Math.random() * 150)); } } };
  if (req.method !== (m[1] === "situacao" ? "GET" : "POST")) return { status: 405, corpo: { erro: "método não aceito" }, erro: "método" };
  // as rotas de publicação também atendem o serviço que publica, se a Central o tiver na lista d4_publicadores (vazia = só o Renato). Ele não decide nada
  if (m[1].startsWith("publicacao")) {
    const sv = await d.servico(req);
    if (sv) {
      const emissor = sv.id; let tarefa = "-"; try { const t = JSON.parse(await req.clone().text())?.tarefa; if (typeof t === "string" && TSK.test(t)) tarefa = t; } catch { /* o corpo é conferido em atender */ }
      if (!(await d.rpc("atual", { tarefa, emissor }))?.publica) return { status: 403, corpo: { erro: "este serviço não publica tarefas deste projeto" }, emissor, erro: "não publica" };
      return await atender(req, m[1], d, emissor, "servico:" + emissor);
    }
  }
  const lg = await d.login(req); if ("recusa" in lg) return { status: lg.recusa.status, corpo: null, resposta: lg.recusa, erro: lg.erro, emissor: lg.emissor };
  return await atender(req, m[1], d, "humano:" + lg.humano, lg.humano);
}
async function atender(req: Request, qual: string, d: Dep, emissor: string, quem: string): Promise<{ status: number; corpo: any; emissor: string; erro?: string }> {
  try {
    let r: any;
    if (qual === "situacao") { const t = new URL(req.url).searchParams.get("tarefa") ?? ""; if (!TSK.test(t)) throw new Recusa(422, "tarefa inválida"); r = certo(await d.rpc("situacao", { tarefa: t })); }
    else {
      let b: any; try { b = JSON.parse(await req.text()); } catch { throw new Recusa(400, "JSON inválido"); }
      const fazer: Record<string, () => Promise<any>> = { apresentar: () => apresentar(d, quem, b), decisoes: () => decidir(d, quem, b), "tecnica/apresentar": () => apresentar(d, quem, b, true), "tecnica/decisoes": () => decidir(d, quem, b, true), conferir: () => conferirDeNovo(d, quem, b),
        "retirada/apresentar": () => apresentarRetirada(d, quem, b), "retirada/decisoes": () => retirar(d, quem, b), "publicacao/iniciar": () => iniciar(d, quem, b), "publicacao/interromper": () => interromper(d, quem, b), publicacao: () => comprovar(d, quem, b) };
      r = await fazer[qual]();
    }
    const { status = 200, ...corpo } = r; return { status, corpo, emissor };
  } catch (e) { if (e instanceof Recusa) return { status: e.status, corpo: { erro: e.message, ...e.extra }, emissor, erro: e.message }; throw e; }
}
