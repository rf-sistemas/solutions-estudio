// Bancada da integração: agente.mjs, executar.mjs e o passo de push do workflow DESTE ramo, git de verdade, e a Central real (central-real.mjs).
// Simulados: o GitHub (repositório local), o /fire (a ordem é marcada "acionada"), a passkey do Renato e as chaves, todas geradas na hora e descartadas.
import assert from "node:assert/strict"; import fs from "node:fs"; import os from "node:os"; import path from "node:path"; import crypto from "node:crypto"; import { spawn, execFileSync } from "node:child_process";
import * as C from "./central-real.mjs";
export const RAIZ = path.resolve(import.meta.dirname, "../.."), V2 = process.env.LAB_V2 || path.join(RAIZ, "ponte/v2"), YML = process.env.LAB_YML || path.join(RAIZ, ".github/workflows/ponte-agentes.yml");
export const D1 = "dev1-claude", D2 = "desenvolvedor-2", S1 = "11111111-1111-4111-8111-111111111111", S2 = "22222222-2222-4222-8222-222222222222", S3 = "33333333-3333-4333-8333-333333333333";
const K = await import(path.join(RAIZ, "custodia/ordens-core.mjs")), { decifrar } = await import(path.join(RAIZ, "ponte/v2/cripto.mjs"));
export const T = fs.mkdtempSync(path.join(os.tmpdir(), "lab-d2-")), COD = path.join(T, "codigo"), DADOS = path.join(T, "dados"), ORIGEM = path.join(T, "origem.git"), OBRA = path.join(T, "obra");
const par = (t) => { const k = crypto.generateKeyPairSync(t); return { pub: k.publicKey.export({ type: "spki", format: "pem" }), priv: k.privateKey.export({ type: "pkcs8", format: "pem" }), k }; }, hex = () => crypto.randomBytes(32).toString("hex"), sha = (x) => crypto.createHash("sha256").update(x);
export const AG = { [D1]: { id: "dev1-rotina", emissor: D1, seg: "PTS_DEV1", s: S1 }, [D2]: { id: "d2-rotina", emissor: "d2-hml", seg: "PTS_D2", s: S2 } };
const joana = par("ed25519"), SEG = { PONTE_RESERVAS_HMAC: hex() }; for (const a of Object.values(AG)) { a.ass = par("ed25519"); a.cif = par("x25519"); a.ch = path.join(T, a.id); SEG[a.seg + "_TOKEN"] = a.token = hex(); SEG[a.seg + "_HMAC"] = a.hmac = hex(); }
C.segredos.PTS_HMAC_DEV1_LAB = AG[D1].hmac; C.segredos.PTS_HMAC_D2_HML = AG[D2].hmac;   // o segundo é o nome que o ligar.sql cadastra
const GIT = { PATH: process.env.PATH, HOME: T, GIT_CONFIG_NOSYSTEM: "1", GIT_AUTHOR_NAME: "x", GIT_AUTHOR_EMAIL: "x@x", GIT_COMMITTER_NAME: "x", GIT_COMMITTER_EMAIL: "x@x" };
export const g = (d, ...a) => execFileSync("git", ["-C", d, ...a], { encoding: "utf8", stdio: "pipe", env: GIT }).trim();
export const escreve = (d, f, t) => { fs.mkdirSync(path.dirname(path.join(d, f)), { recursive: true }); fs.writeFileSync(path.join(d, f), t); };
const roda = (cmd, args, env, cwd) => new Promise((ok) => { const p = spawn(cmd, args, { cwd, env: { ...GIT, ...env } }); let o = "", e = ""; p.stdout.on("data", (x) => (o += x)); p.stderr.on("data", (x) => (e += x)); p.on("close", (c) => ok({ c, o, e })); });

// ---- o workflow de verdade: só chegam à ponte os segredos que o .yml entrega; o passo de push é o texto do .yml
const yml = fs.readFileSync(YML, "utf8"); export const ENTREGUES = [...yml.matchAll(/^\s+([A-Z0-9_]+): \$\{\{ secrets\.([A-Z0-9_]+) \}\}$/gm)].map((m) => [m[1], m[2]]);
const PASSO = yml.slice(yml.indexOf("run: |", yml.indexOf("Devolver as respostas")) + 7).split("\n").map((l) => l.replace(/^ {10}/, "")).join("\n").replace("${{ github.run_id }}", "1").replace("sleep 5", "sleep 0.2");
export const est = { segredos: {}, codigo: COD }; let srv, chaves;
export const ponte = () => roda(process.execPath, [path.join(est.codigo, "ponte/v2/executar.mjs"), DADOS], { PTS_URL: srv.url, RUNNER_TEMP: T, ...Object.fromEntries(ENTREGUES.map(([n, s]) => [n, { ...SEG, ...est.segredos }[s] ?? ""])) });
export const sobe = () => roda("bash", ["-e", "-c", PASSO], {}, DADOS);

export function montarCodigo(dir, v2) { fs.rmSync(dir, { recursive: true, force: true }); fs.cpSync(v2, path.join(dir, "ponte/v2"), { recursive: true }); fs.mkdirSync(path.join(dir, "custodia")); fs.copyFileSync(path.join(RAIZ, "custodia/ordens-core.mjs"), path.join(dir, "custodia/ordens-core.mjs"));
  const d = path.join(dir, "ponte/v2/chaves"); fs.rmSync(d, { recursive: true, force: true }); fs.mkdirSync(d); for (const [f, t] of Object.entries(chaves)) fs.writeFileSync(path.join(dir, "custodia", f), t);
  for (const [agente, a] of Object.entries(AG)) identidade(agente, true, dir); }
export const identidade = (agente, ativa, dir = COD) => { const a = AG[agente]; fs.writeFileSync(path.join(dir, `ponte/v2/chaves/${a.id}.json`), JSON.stringify({ agente, identidade: a.id, ...(a.emissor === agente ? {} : { emissor: a.emissor }), assinatura_ed25519: a.ass.pub, cifra_x25519: a.cif.pub, segredos: a.seg, pedido_cifrado_obrigatorio: true, ativa })); };
export const modo = (m) => fs.writeFileSync(path.join(COD, "ponte/v2/recursos-modo.json"), JSON.stringify({ modo: m }));
export async function abrir() {
  const pk = crypto.generateKeyPairSync("ec", { namedCurve: "P-256" }), rp = "rf-sistemas.github.io", origem = "https://" + rp, u = (b) => Buffer.from(b).toString("base64url");
  const arq = { versao: "PTS-CHAVES/1", chaves: [{ emissor: "joana", chave_id: "j1", tipo: "agente", publica_b64url: joana.k.publicKey.export({ format: "jwk" }).x, valida_ate: "2099-01-01T00:00:00Z" }], delegacoes: { joana: { classes: ["hml_baixo_risco", "reabrir", "cancelar"], validade_max_horas: 48, para: [D1, D2], tipos: ["executar", "informar"] } } };
  const cli = Buffer.from(JSON.stringify({ type: "webauthn.get", origin: origem, challenge: u(sha(K.corpoAutorizacao(arq)).digest()) })), aut = Buffer.concat([sha(rp).digest(), Buffer.from([5, 0, 0, 0, 1])]);
  arq.autorizacao = { credencial: "lab", cliente: u(cli), autenticador: u(aut), assinatura: u(crypto.sign("sha256", Buffer.concat([aut, sha(cli).digest()]), pk.privateKey)) };
  chaves = { "renato-passkey.json": JSON.stringify({ credencial: "lab", spki: u(pk.publicKey.export({ type: "spki", format: "der" })), rp, origem }), "chaves-ordens.json": JSON.stringify(arq) };
  for (const a of Object.values(AG)) { fs.mkdirSync(a.ch); fs.writeFileSync(path.join(a.ch, "assinatura.pem"), a.ass.priv); fs.writeFileSync(path.join(a.ch, "cifra.pem"), a.cif.priv); } srv = await C.servir(); }
export function fechar() { srv.fechar(); C.limpar(); fs.rmSync(T, { recursive: true, force: true }); }

// ---- um cenário novo: banco, repositório e chaves de pedido
export const ligar = (b) => b.arq("ligar", `set d2.token_sha256 = '${sha(AG[D2].token).digest("hex")}'`);
export async function novo({ m = "exigir", ligado = true, molde = "lab" } = {}) {
  montarCodigo(COD, V2); modo(m); Object.assign(est, { segredos: {}, codigo: COD }); const b = C.banco(molde);
  b.run(`update pts_hml.emissores set token_sha256 = '${sha(AG[D1].token).digest("hex")}', ativo = true, expira_em = null where id = '${D1}'; insert into pts_hml.chaves (emissor, chave_id, ativa, origem, env_nome) values ('${D1}', 'k1', true, 'env', 'PTS_HMAC_DEV1_LAB')`);
  if (ligado) { const r = ligar(b); assert.ok(!r.startsWith("ERRO"), r); }
  for (const d of [ORIGEM, OBRA, DADOS]) fs.rmSync(d, { recursive: true, force: true }); execFileSync("git", ["init", "-q", "--bare", "-b", "main", ORIGEM], { env: GIT }); execFileSync("git", ["clone", "-q", ORIGEM, OBRA], { env: GIT, stdio: "pipe" });
  g(OBRA, "checkout", "-qb", "main"); for (const f of ["a/x.mjs", "b/y.mjs"]) escreve(OBRA, f, "1\n"); g(OBRA, "add", "-A"); g(OBRA, "commit", "-qm", "base"); g(OBRA, "push", "-q", "origin", "main");
  g(OBRA, "checkout", "-q", "--orphan", "p"); g(OBRA, "rm", "-rqf", "."); for (const f of ["pedidos/.k", "respostas/.k", "processados.txt"]) escreve(OBRA, "ponte/" + f, ""); g(OBRA, "add", "-A"); g(OBRA, "commit", "-qm", "ponte"); g(OBRA, "push", "-q", "origin", "p:ponte-agentes");
  execFileSync("git", ["clone", "-q", "-b", "ponte-agentes", ORIGEM, DADOS], { env: GIT, stdio: "pipe" }); for (const a of Object.values(AG)) fs.rmSync(path.join(a.ch, "pedido.key"), { force: true }); return b; }
export const cod = () => K.novoIdOrdem();
const linhas = (b, t, para) => b.run(`insert into pts_hml.tarefas select (jsonb_populate_record(t, jsonb_build_object('id', '${t}', 'executor', '${para}', 'seq', 0))).* from pts_hml.tarefas t where id = 'TSK-20261213-DEV102' on conflict do nothing`);
export async function assinar(ord) { return K.assinarEd25519(ord, joana.priv); }
/** ordem assinada pela Joana, aceita pela Central real e marcada como acionada (o disparo é simulado) */
export async function ordem(b, para, { tarefa = "TSK-20261227-" + crypto.randomBytes(3).toString("hex").toUpperCase(), finalidade = "f-" + crypto.randomBytes(3).toString("hex"), tipo = "executar", horas = 2 } = {}) {
  linhas(b, tarefa, para); const ord = { versao: "ORD/1", ordem_id: cod(), emissor: "joana", chave_id: "j1", classe: "hml_baixo_risco", tarefa, texto: `[finalidade: ${finalidade}] teste`, emitida_em: new Date(Date.now() - 6e4).toISOString(), expira_em: new Date(Date.now() + horas * 36e5).toISOString(), para, tipo };
  const r = await b.rpc("pts_central", "emitir", { ord, assinatura: await assinar(ord), conferida: true, origem: "joana_mcp", humano: "joana" }); assert.equal(r.status, 201, JSON.stringify(r)); acionada(b, ord.ordem_id); return { codigo: ord.ordem_id, tarefa, ramo: "entrega/" + ord.ordem_id.toLowerCase() }; }
export const acionada = (b, c) => b.run(`set session_replication_role = replica; update pts_hml.ordens set estado = 'acionada' where ordem_id = '${c}'`);
/** retomar ou cancelar de verdade: ordem de controle assinada ("reabrir" ou "cancelar") */
export async function controle(b, classe, c) { const o = b.um(`select ord from pts_hml.ordens where ordem_id = '${c}'`), ord = { versao: "ORD/1", ordem_id: cod(), emissor: "joana", chave_id: "j1", classe, referencia: c, texto: classe, emitida_em: new Date(Date.now() - 1e3).toISOString(), expira_em: new Date(Date.now() + 36e5).toISOString(), para: o.para, tarefa: o.tarefa };
  const r = await b.rpc("pts_central", "emitir", { ord, assinatura: await assinar(ord), conferida: true, origem: "joana_mcp", humano: "joana" }); assert.equal(r.status, 201, JSON.stringify(r)); if (classe === "reabrir") acionada(b, c); }
export const estado = (b, c) => b.run(`select estado from pts_hml.ordens where ordem_id = '${c}'`), fases = (b, c) => b.um(`select coalesce(jsonb_agg(jsonb_build_array(a.fase, a.por, a.sessao) order by a.id), '[]') from pts_hml.ordem_atividade a join pts_hml.ordens o on o.id = a.ordem where o.ordem_id = '${c}' and a.fase in ('recebida', 'sessao_iniciada', 'execucao', 'impedimento', 'conclusao')`);

// ---- o agente: assina, sobe o pedido, a ponte responde no ramo, o agente lê
const agente = (a, args, s) => roda(process.execPath, [path.join(COD, "ponte/v2/agente.mjs"), ...args], { PONTE_CHAVES: a.ch, CLAUDE_CODE_SESSION_ID: s ?? a.s });
export async function pedir(ag, corpo, s) { const r = await agente(AG[ag], ["pedir", DADOS, AG[ag].id, JSON.stringify(corpo)], s); assert.equal(r.c, 0, r.e); const id = path.basename(r.o.trim(), ".json"); g(DADOS, "add", "-A"); g(DADOS, "commit", "-qm", "pedido"); g(DADOS, "push", "-q", "origin", "HEAD:ponte-agentes"); return id; }
export function abre(ag, id) { const r = JSON.parse(g(ORIGEM, "show", `ponte-agentes:ponte/respostas/${id}.json`)); if (!r.cifra) return { recusado: r.motivo }; const c = decifrar(r.cifra, AG[ag].cif.priv); return c.erro ? { erro: c.erro } : c.resultado; }
export async function rodada() { const p = await ponte(); assert.equal(p.c, 0, p.e); const s = await sobe(); assert.equal(s.c, 0, s.e + s.o); }
export async function vai(ag, corpo, s) { const id = await pedir(ag, corpo, s); await rodada(); return abre(ag, id); }
/** o começo de toda sessão: iniciar (chave + ordens + recebida) e guardar a chave */
export async function iniciar(ag, s) { fs.rmSync(path.join(AG[ag].ch, "pedido.key"), { force: true }); const id = await pedir(ag, { acao: "iniciar" }, s); await rodada(); const r = abre(ag, id); if (r?.chave_pedido) assert.equal((await agente(AG[ag], ["guardar-chave", path.join(DADOS, "ponte/respostas", id + ".json"), AG[ag].id], s)).c, 0); return r; }
export const executar = (ag, o, s) => vai(ag, { acao: "fases", codigo: o.codigo, fases: ["sessao_iniciada", "execucao"], tarefa: o.tarefa }, s);
export const reservar = (ag, o, recursos, s) => vai(ag, { acao: "reservar", codigo: o.codigo, recursos }, s);
export const fase = (ag, o, f, detalhe = "x", s) => vai(ag, { acao: "fase", codigo: o.codigo, fase: f, detalhe }, s);
export function entregar(o, arquivos) { g(OBRA, "checkout", "-qf", "main"); g(OBRA, "checkout", "-qB", o.ramo); for (const [f, t] of Object.entries(arquivos)) escreve(OBRA, f, t); g(OBRA, "add", "-A"); g(OBRA, "commit", "-qm", o.codigo); g(OBRA, "push", "-qf", "origin", o.ramo); return g(OBRA, "rev-parse", "HEAD"); }
export const concluir = (ag, o, commit, s) => fase(ag, o, "conclusao", `pronto\nENTREGA: repo=rf-sistemas/solutions-estudio ramo=${o.ramo} commit=${commit}`, s);
export const reservas = () => g(ORIGEM, "ls-tree", "--name-only", "ponte-agentes", "ponte/reservas/").split("\n").filter(Boolean).map((f) => path.basename(f, ".json"));
export const recebeu = C.registro;
