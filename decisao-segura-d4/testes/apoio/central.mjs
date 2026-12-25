// D4 · LABORATÓRIO: uma Central inteira por teste (banco descartável + pts-hml real + GitHub fictício + passkey fictícia).
import { consulta, lit } from "./ganchos.mjs"; import { assinarPasskey, outraChave, CHAVE_TESTE } from "./assinar.mjs"; import { montarDecisao } from "../../cliente/decisao-cliente.mjs"; import { montarDecisaoTecnica } from "../../cliente/decisao-tecnica-cliente.mjs"; import { montarRetirada } from "../../cliente/retirada-cliente.mjs";
import assert from "node:assert/strict"; import { createHash, createHmac, randomUUID } from "node:crypto";
export { assinarPasskey, outraChave, consulta, lit };
export const h = (x) => createHash("sha256").update(x).digest("hex"), sha = (c) => c.repeat(40);
export const REPO = "rf-sistemas/solutions-estudio", PAR = "rf-sistemas/solutions-tests", BASE = sha("b"), TELA = "app/index.html", RENATO = "renato.couto", SITE = "https://site.ficticio/estudio/";
const MOLDE = process.env.MOLDE || "ds_novo", SUF = process.env.SUFIXO || "", EMAIL = "renato.couto@rflogistica.com.br";
const imp = h(Buffer.from(CHAVE_TESTE.spki, "base64url")).slice(0, 32), CHAVE = { v: 1, humano: RENATO, alg: -7, ...CHAVE_TESTE, impressao: imp, desde: "2026-12-01T00:00:00Z", posse: assinarPasskey(JSON.stringify({ v: "PTS-POSSE/1", impressao: imp, humano: RENATO })) };
let porta, gh; const amb = { SUPABASE_URL: "http://banco.ficticio", SUPABASE_ANON_KEY: "anon", SUPABASE_SERVICE_ROLE_KEY: "service-role-ficticia-de-laboratorio", PTS_ANCORA_CHAVE: "ancora-ficticia-de-laboratorio-0123456789", D4_GITHUB_LEITURA: "leitura-ficticia" };
globalThis.LAB = { banco: "" }; globalThis.Deno = { env: { get: (k) => amb[k] }, serve: (f) => { porta = f; } };
globalThis.fetch = async (u, o = {}) => { const url = new URL(u), J = (x, s = 200) => new Response(typeof x === "string" || x instanceof Uint8Array ? x : JSON.stringify(x), { status: s });
  if (url.host === "banco.ficticio") { const s = o.headers.Authorization; return s === "Bearer renato" ? J({ email: EMAIL }) : s === "Bearer joana" ? J({ email: "joana@ficticio.invalid" }) : J({}, 401); }
  if (url.host === "raw.githubusercontent.com") return J(CHAVE);
  if (url.host === "site.ficticio") { assert.equal(o.method ?? "GET", "GET"); assert.ok(!o.headers?.authorization, "o site é lido sem credencial"); gh.visitas++; if (gh.siteFora) throw new Error("sem rede"); const f = gh.site[url.pathname.replace("/estudio/", "")]; return f === undefined ? J({}, 404) : J(f); }
  assert.equal(url.host, "api.github.com", "rede inesperada: " + u); assert.equal(o.method ?? "GET", "GET", "a rota só lê o GitHub"); assert.equal(o.headers.authorization, "Bearer leitura-ficticia");
  gh.leituras++; if (gh.antes) await gh.antes(url); if (gh.fora) return J({}, gh.fora);
  let m = /^\/repos\/([\w-]+\/[\w-]+)\/git\/ref\/heads\/(.+)$/.exec(url.pathname); if (m) { const r = decodeURIComponent(m[2]), s = gh.ramos[m[1] + "|" + r]; return s ? J({ ref: "refs/heads/" + r, object: { sha: s } }) : J({}, 404); }
  m = /^\/repos\/([\w-]+\/[\w-]+)\/compare\/main\.\.\.([0-9a-f]{40})$/.exec(url.pathname); if (m) return J({ merge_base_commit: { sha: gh.noMain.has(m[2]) ? m[2] : gh.base } });
  m = /^\/repos\/([\w-]+\/[\w-]+)\/compare\/([0-9a-f]{40})\.\.\.([0-9a-f]{40})$/.exec(url.pathname); if (m) return J({ files: (gh.mudou[`${m[2]}...${m[3]}`] ?? []).map((x) => ({ status: "modified", additions: 3, deletions: 1, sha: h(x.filename).slice(0, 40), ...x })) });
  m = /^\/repos\/([\w-]+\/[\w-]+)\/contents\/(.+)$/.exec(url.pathname); if (m) { const f = gh.arquivos[`${m[1]}@${url.searchParams.get("ref")}/${decodeURIComponent(m[2])}`]; return f === undefined ? J({}, 404) : J(f); }
  throw new Error("rota do GitHub não prevista: " + u); };
await import(process.env.D4_PTS_INDEX);
// cadeia de provas já instalada, como no HML (a instalação é da pts-hml e não é o que se testa aqui)
const kA = createHmac("sha256", amb.PTS_ANCORA_CHAVE).update("PTS-ANCORA/2").digest("hex"); let cab = createHmac("sha256", kA).update("PTS-CADEIA/1:1").digest("hex"); for (let i = 0; i < 20000; i++) cab = h(cab);
export const HTML = `<!doctype html><title>Fictício</title><link rel="stylesheet" href="estilo.css"><button id="btConsultar">Consultar</button>`, CSS = (cor) => `#btConsultar { background: ${cor}; }`;
let n = 0; const oid = () => "ORD-20261222-" + String(++n).padStart(8, "0");
export async function central(nome, { molde = MOLDE } = {}) {
  const banco = nome + SUF; await consulta("postgres", `drop database if exists ${banco}`); await consulta("postgres", `create database ${banco} template ${molde}`); LAB.banco = banco; LAB.antesRpc = null; amb.D4_GITHUB_LEITURA = "leitura-ficticia";
  gh = { ramos: {}, arquivos: { [`${REPO}@${BASE}/${TELA}`]: HTML, [`${REPO}@${BASE}/app/estilo.css`]: CSS("cinza"), [`${REPO}@${sha("a")}/${TELA}`]: HTML, [`${REPO}@${sha("a")}/app/estilo.css`]: CSS("cinza") }, base: BASE, leituras: 0, noMain: new Set(), mudou: {}, site: {}, visitas: 0 }; gh.ramos[`${REPO}|main`] = sha("a"); gh.site[TELA] = HTML; gh.site["app/estilo.css"] = CSS("cinza");
  const sql = (q) => consulta(banco, q), js = async (q) => JSON.parse((await sql(q)).split("\n").pop());
  await sql(`insert into public.operadores (email, nome) values ('${EMAIL}', 'Fictício') on conflict do nothing; insert into pts_hml.config values ('ancora_janela_instalacao', to_jsonb(now() + interval '5 minutes')) on conflict (chave) do update set valor = excluded.valor; insert into pts_hml.config values ('d4_sites', ${lit({ [REPO]: SITE })}), ('d4_publicadores', '["publicador-lab"]') on conflict (chave) do update set valor = excluded.valor; insert into pts_hml.emissores (id, nome, agentes, projetos, ativo, token_sha256) values ('publicador-lab', 'Publicador fictício', array['publicador-lab'], array['teste'], true, '${h("token-publicador")}'), ('outro-lab', 'Outro serviço fictício', array['outro-lab'], array['teste'], true, '${h("token-outro")}') on conflict (id) do nothing; select pts_hml.ancora_instalar(1, '${cab}', 20000, 'pak1-${h(kA).slice(0, 8)}', null)`);
  const criar = async (titulo = "botao") => { const r = await js(`select public.pts_hml_joana('criar', ${lit({ titulo, projeto: "teste", executor: "dev1-claude", revisor: "revisor-auto" })})`); assert.equal(r.status, 201, JSON.stringify(r)); return r.tarefa; };
  const c = { banco, sql, js, gh, criar, t: await criar(), D: "DM-PED-20261222-FICTICIA", lab: { semToken: () => amb.D4_GITHUB_LEITURA = undefined } };
  const ev = async (por, dados) => { let u; for (const em of (await sql(`select id from pts_hml.emissores where '${por}' = any(agentes)`)).split("\n")) { u = await js(`select pts_hml.registrar_evento('${em}','${c.t}',(select seq+1 from pts_hml.tarefas where id='${c.t}'),'${por}',now(),${lit(dados)},null)`); if (u.status === 201) return u; } return u; };
  c.ev = ev; c.estado = () => sql(`select estado from pts_hml.tarefas where id='${c.t}'`);
  c.ate = async () => { for (const [por, e] of [["dev1-claude", "em_execucao"], ["dev1-claude", "executada"], ["revisor-auto", "em_teste"], ["revisor-auto", "aguardando_aprovacao"]]) { if (e === "aguardando_aprovacao") for (const x of [{ tipo: "teste", testes: { resultado: "aprovado" } }, { tipo: "evidencia", evidencia: { ref: "lab", sha256: h("e") } }]) assert.equal((await ev(por, x)).status, 201);
    const r = await ev(por, { tipo: "estado", estado: e }); assert.equal(r.status, 201, e + JSON.stringify(r)); } };
  const emitir = async (para, tipo, texto, tarefa = c.t) => { const id = oid(); const r = await js(`select public.pts_central('emitir', ${lit({ conferida: true, origem: "joana_mcp", humano: "joana", assinatura: {}, ord: { versao: "ORD/1", ordem_id: id, emissor: "joana", chave_id: "j1", classe: "hml_baixo_risco", para, tipo, tarefa, texto, emitida_em: new Date().toISOString(), expira_em: new Date(Date.now() + 18e6).toISOString() } })})`); assert.equal(r.status, 201, JSON.stringify(r)); return id; };
  c.qConclui = (codigo, detalhe) => `select public.pts_central('fase', jsonb_build_object('codigo','${codigo}','emissor',(select cc.emissor from pts_hml.ordens o join pts_hml.canais cc on cc.agente = o.para where o.ordem_id = '${codigo}'),'fase','conclusao','detalhe',$d$${detalhe}$d$,'sessao','lab'))`;
  const conclui = async (id, det) => { const r = await js(c.qConclui(id, det)); assert.equal(r.status, 201, JSON.stringify(r)); return id; };
  c.emitir = emitir; c.conclui = conclui; let k = 0;
  c.linha = (o, commit, repo = REPO) => `ENTREGA: repo=${repo} ramo=entrega/${o.toLowerCase()} commit=${commit}`;
  c.publicaGit = (o, commit, cor) => { gh.ramos[`${REPO}|entrega/${o.toLowerCase()}`] = commit; gh.arquivos[`${REPO}@${commit}/${TELA}`] = HTML; gh.arquivos[`${REPO}@${commit}/app/estilo.css`] = CSS(cor); };
  c.entrega = async (commit = sha("c"), cor = "azul", x = {}) => { const o = await emitir(x.para ?? "dev1-claude", "executar", `[finalidade: exec-${++k}] botão`); c.publicaGit(o, commit, cor); await conclui(o, x.detalhe ?? c.linha(o, commit)); return { o, commit, ramo: "entrega/" + o.toLowerCase() }; };
  c.linhaParecer = (o, commit, v = "APROVADO", texto = `Parecer ${v} de ${commit}`) => { const arq = `pareceres/${o}.md`; gh.arquivos[`${PAR}@${sha("e")}/${arq}`] = texto; return `PARECER: ${v} ordem=${o} commit=${commit} parecer=${PAR}@${sha("e")}/${arq} sha256=${h(texto)}`; };
  c.parecer = async (commit = sha("c"), v = "APROVADO", x = {}) => { const o = await emitir(x.para ?? "desenvolvedor-3", "auditar", `[finalidade: aud-${++k}] auditar`); await conclui(o, x.detalhe ?? c.linhaParecer(o, commit, v)); return o; };
  c.pede = async (rota, corpo, { sessao = "renato", metodo = "POST" } = {}) => { const r = await porta(new Request("http://x/pts-hml/pts/v1/" + rota, { method: metodo, headers: { ...(sessao ? { authorization: "Bearer " + sessao } : {}) }, ...(metodo === "POST" ? { body: typeof corpo === "string" ? corpo : JSON.stringify(corpo) } : {}) })); const tx = await r.text(); return { st: r.status, ...JSON.parse(tx || "{}") }; };
  c.apresentar = (x = {}, o) => c.pede("maestro/apresentar", { tarefa: c.t, demanda: c.D, tela: TELA, largura: 1280, ...x }, o);
  // o corpo do envio é montado pelo mesmo módulo entregue ao D8
  c.corpo = async (a, tipo = "aprovar", { texto = "", chave = randomUUID(), em, assinar = assinarPasskey, ...x } = {}) => ({ ...await montarDecisao({ apresentacao: a, tipo, texto, chave, em, assinar: async (corpo) => assinar(corpo) }), ...x });
  c.decidir = async (a, tipo, x, o) => c.pede("maestro/decisoes", await c.corpo(a, tipo, x), o);
  // o GitHub fictício passa a ter o commit no main (junção com commit de junção "f…"), com a tela do próprio commit
  c.juntar = (commit = c.e.commit, main = sha("f"), cor = "azul") => { gh.noMain.add(commit); gh.ramos[`${REPO}|main`] = main; gh.arquivos[`${REPO}@${main}/${TELA}`] = HTML; gh.arquivos[`${REPO}@${main}/app/estilo.css`] = CSS(cor); };
  c.noSite = (cor = "azul") => { gh.site["app/estilo.css"] = CSS(cor); };
  c.publicacao = (o) => c.pede("maestro/publicacao", { tarefa: c.t }, o);
  c.iniciar = (chave = "pub-" + randomUUID(), o) => c.pede("maestro/publicacao/iniciar", { tarefa: c.t, chave }, o);
  // sem a chave do serviço, o Renato segue o que a recusa indica: a interrupção assinada por ele (RT-2)
  c.interromper = async (i, chave, x = {}, o) => { const r = await c.pede("maestro/publicacao/interromper", { tarefa: c.t, inicio: i.inicio, chave, motivo: "a junção não foi feita", ...x }, o); return r.st === 403 && !o && String(r.iniciada_por).startsWith("servico:") ? c.retirar("interromper") : r; };
  // novo ajuste e desistência: pedido + assinatura, com o módulo entregue ao D8
  c.pedirRetirada = (tipo, x = {}, o) => c.pede("maestro/retirada/apresentar", { tarefa: c.t, tipo, ...x }, o);
  c.corpoRetirada = async (a, tipo, { texto = { novo_ajuste: "deixar o botão mais baixo", interromper: "quem publicava parou; confirmei que nada está em andamento" }[tipo] ?? "", valores, chave = randomUUID(), em, assinar = assinarPasskey, ...x } = {}) => ({ ...await montarRetirada({ apresentacao: a, tipo, esperado: { aprovacao: a.conteudo.aprovacao, commit: a.conteudo.commit }, texto, valores, chave, em, assinar: async (t) => assinar(t) }), ...x });
  c.retirar = async (tipo, x) => { const a = await c.pedirRetirada(tipo); return a.st === 201 ? c.pede("maestro/retirada/decisoes", await c.corpoRetirada(a, tipo, x)) : a; };
  c.autorizada = async () => { await c.aprovada(); const p = await c.apresentar(); assert.equal(p.st, 201, JSON.stringify(p)); const r = await c.decidir(p, "autorizar_publicacao"); assert.equal(r.st, 201, JSON.stringify(r)); c.pub = p; c.rp = r; return c; };
  // ---- tarefa sem prévia visual ----
  c.REL = "entregas/relatorio.json"; c.EV = "entregas/testes.txt"; c.arqs = ["supabase/fila.sql", "coordenacao/laco.mjs"];
  c.relatorio = (o, x = {}) => ({ formato: "RELATORIO-TECNICO/1", tarefa: c.t, ordem: o, demanda: c.D, sem_previa: "Mudança só no banco e na rotina interna.", efeito_na_tela: "nenhum", resumo: "A fila deixa de reler ordens já vencidas a cada rodada.",
    alteracoes: c.arqs.map((arquivo) => ({ arquivo, o_que: "ajuste da leitura da fila" })), testes: [{ nome: "suíte da fila", resultado: "aprovado", evidencia: c.EV, sha256: h("36 de 36") }], riscos: [{ risco: "Consulta mais longa no início.", gravidade: "baixo", cuidado: "Índice criado junto." }, { risco: "Ordem lenta pode sair da lista.", gravidade: "medio", cuidado: "Prazo de leitura mantido em dobro." }], reversao: "Rodar o SQL de volta entregue no mesmo commit.", ...x });
  c.gitTec = (o, commit, rel, { base = BASE, mudou } = {}) => { gh.ramos[`${REPO}|entrega/${o.toLowerCase()}`] = commit; gh.arquivos[`${REPO}@${commit}/${c.REL}`] = typeof rel === "string" ? rel : JSON.stringify(rel); gh.arquivos[`${REPO}@${commit}/${c.EV}`] = "36 de 36"; gh.mudou[`${base}...${commit}`] = mudou ?? [...c.arqs.map((filename) => ({ filename })), { filename: c.REL, status: "added" }, { filename: c.EV, status: "added" }]; };
  c.prontaTec = async (x = {}, g = {}, commit = sha("c")) => { const o = await emitir("dev1-claude", "executar", `[finalidade: exec-${++k}] fila`); c.gitTec(o, commit, typeof x === "function" ? x(o) : c.relatorio(o, x), g); await conclui(o, c.linha(o, commit)); c.e = { o, commit, ramo: "entrega/" + o.toLowerCase() }; c.p = await c.parecer(commit); await c.ate(); return c; };
  c.apresentarTec = (x = {}) => c.pede("maestro/tecnica/apresentar", { tarefa: c.t, demanda: c.D, relatorio: c.REL, ...x });
  c.corpoTec = async (a, tipo = "aprovar", { texto = "", chave = randomUUID(), em, assinar = assinarPasskey, ...x } = {}) => ({ ...await montarDecisaoTecnica({ apresentacao: a, tipo, texto, chave, em, assinar: async (corpo) => assinar(corpo) }), ...x });
  c.decidirTec = async (a, tipo, x) => c.pede("maestro/tecnica/decisoes", await c.corpoTec(a, tipo, x));
  c.pronta = async () => { c.e = await c.entrega(); c.p = await c.parecer(c.e.commit); await c.ate(); return c; };
  c.aprovada = async () => { await c.pronta(); const a = await c.apresentar(); assert.equal(a.st, 201, JSON.stringify(a)); const r = await c.decidir(a, "aprovar"); assert.equal(r.st, 201, JSON.stringify(r)); c.a = a; c.r = r; return c; };
  c.decisoes = async () => js(`select coalesce(jsonb_agg(to_jsonb(d) order by id), '[]') from pts_hml.decisoes d where tarefa = '${c.t}'`);
  c.feitas = async (r = "aprovada") => (await c.decisoes()).filter((d) => d.decisao === r).length;
  c.situacao = () => c.pede("maestro/situacao?tarefa=" + c.t, null, { metodo: "GET" });
  c.conferir = () => c.pede("maestro/conferir", { tarefa: c.t });
  return c;
}
