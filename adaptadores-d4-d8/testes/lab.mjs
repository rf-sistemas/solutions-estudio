// D7 · laboratório ponta a ponta com o código real de cada peça:
//   despachante do D4 → /fire simulado → cliente de D4 a D8 (processo) → git (repositório local) → executar.mjs da ponte (processo) → pts-hml em Deno
//   (processo) → PostgREST de teste → PostgreSQL com o conjunto D1+D4 → gatilho do despertar → fila da Joana.
// Simulados: GitHub Actions (mesmos passos do workflow, um por vez), /fire, chaves, relógio (passar) e a aprovação do Renato.
import crypto from "node:crypto"; import fs from "node:fs"; import http from "node:http"; import os from "node:os"; import path from "node:path"; import { spawn, execFileSync, execFile } from "node:child_process"; import { promisify } from "node:util";
import { banco, rotinas, iso, janelaAgora, registroSimulado } from "../../acionamento-d4/laboratorio/lab.mjs"; import { rodada } from "../../acionamento-d4/nucleo/despachante.mjs"; import { Ordens as K } from "../../acionamento-d4/nucleo/pecas.mjs";
import { assinarPasskey, CHAVE_TESTE } from "../../joana-estudio-d4/testes/apoio/assinar.mjs";
globalThis.Deno ??= { env: { get: () => undefined } }; const { corpoPosse, impressaoDe } = await import(path.join(process.env.D7_EDGE, "supabase/functions/pts-hml/custodia.ts"));
const { D7_EDGE, D7_SAIDA, DENO } = process.env, J = JSON.stringify, AQUI = path.resolve("adaptadores-d4-d8/testes"), exec = promisify(execFile), TMP = fs.mkdtempSync(path.join(os.tmpdir(), "d7-lab-")); process.on("exit", () => fs.rmSync(TMP, { recursive: true, force: true }));
export const D = (n) => "desenvolvedor-" + n, T = (n) => `TSK-20261225-D7LB0${n}`, sha256 = (s) => crypto.createHash("sha256").update(s).digest("hex"), TODOS = [4, 5, 6, 7, 8];
const g = (dir, ...a) => execFileSync("git", ["-C", dir, "-c", "user.name=lab", "-c", "user.email=lab@lab", ...a], { encoding: "utf8", stdio: ["ignore", "pipe", "pipe"] }).trim();

// ---- custódia de TESTE nos formatos reais: a delegação é a PROPOSTA gerada, com a chave da Joana trocada pela de teste e assinada pela passkey de teste
const joana = crypto.generateKeyPairSync("ed25519"), arq = JSON.parse(fs.readFileSync(D7_SAIDA + "/chaves-ordens.proposta.json", "utf8")); arq.chaves[0].publica_b64url = joana.publicKey.export({ type: "spki", format: "der" }).subarray(-32).toString("base64url"); arq.chaves[0].valida_ate = "2099-01-01T00:00:00Z";
export const chaves = { ...arq, autorizacao: assinarPasskey(K.corpoAutorizacao(arq)) };
const pk0 = { v: 1, humano: "renato.couto", alg: -7, anterior: null, ...CHAVE_TESTE }, pk = { ...pk0, posse: assinarPasskey(corpoPosse({ impressao: await impressaoDe(CHAVE_TESTE.spki), humano: pk0.humano })) };
export const ctx = { passkey: CHAVE_TESTE, arquivo: chaves };
export const CODIGO = path.join(TMP, "codigo"); fs.cpSync(process.env.D7_CODIGO, CODIGO, { recursive: true });
fs.writeFileSync(CODIGO + "/custodia/chaves-ordens.json", J(chaves)); fs.writeFileSync(CODIGO + "/custodia/renato-passkey.json", J(pk));
export const segredos = {}; const pem = (k, t) => k.export({ type: t, format: "pem" });
for (const n of TODOS) { const a = crypto.generateKeyPairSync("ed25519"), c = crypto.generateKeyPairSync("x25519"), f = `/ponte/v2/chaves/d${n}-rotina.json`;
  segredos[n] = { token: crypto.randomBytes(24).toString("hex"), hmac: crypto.randomBytes(32).toString("hex"), assinatura: pem(a.privateKey, "pkcs8"), cifra: pem(c.privateKey, "pkcs8") };
  fs.writeFileSync(CODIGO + f, J({ ...JSON.parse(fs.readFileSync(`${D7_SAIDA}/identidades/d${n}-rotina.json`)), assinatura_ed25519: pem(a.publicKey, "spki"), cifra_x25519: pem(c.publicKey, "spki"), ativa: true })); }
// a rotina do D1, como está no main, só com as chaves trocadas pelas de teste: serve para provar que a ponte publicada dela não muda
{ const a = crypto.generateKeyPairSync("ed25519"), c = crypto.generateKeyPairSync("x25519"), f = CODIGO + "/ponte/v2/chaves/dev1-rotina.json"; segredos[1] = { token: crypto.randomBytes(24).toString("hex"), hmac: crypto.randomBytes(32).toString("hex"), assinatura: pem(a.privateKey, "pkcs8"), cifra: pem(c.privateKey, "pkcs8") };
  fs.writeFileSync(f, J({ ...JSON.parse(fs.readFileSync(f, "utf8")), assinatura_ed25519: pem(a.publicKey, "spki"), cifra_x25519: pem(c.publicKey, "spki") })); }
const TODOS1 = [1, ...TODOS];
g(CODIGO, "init", "-q", "-b", "main"); g(CODIGO, "add", "-A"); g(CODIGO, "commit", "-q", "-m", "main de laboratório");

const psql = (db, q) => new Promise((ok, ko) => { const [c, ...a] = process.env.D4_PSQL.split(" "), p = spawn(c, [...a, "-d", db, "-At", "-q", "-v", "ON_ERROR_STOP=1", "-v", "VERBOSITY=verbose", "-f", "-"]); let o = "", e = ""; p.stdout.on("data", (d) => (o += d)); p.stderr.on("data", (d) => (e += d));
  p.on("close", (s) => { if (s === 0) return ok(o.trim()); const m = e.match(/ERROR:\s+(\w{5}): (.*)/); ko(Object.assign(new Error(m?.[2] ?? e), { code: m?.[1] ?? "XX000" })); }); p.stdin.end(q); });
let nb = 0;
export async function novo(fim, { ativos = TODOS, janela = true, ligado = true, cadencia = 150, molde = "d7base", conector = ["dev1-claude", ...[2, 3, 4, 5, 6, 7, 8].map((n) => "desenvolvedor-" + n)], inativos = [], edge = D7_EDGE } = {}) {
  const db = `d7t_${process.pid}_${++nb}`; await psql("postgres", `create database ${db} template ${molde}`); const b = banco(db);
  const arquivoSql = (n) => psql(db, fs.readFileSync(`${D7_SAIDA}/${n}.sql`, "utf8"));
  // credencial de teste e ativação por agente, na ordem do roteiro
  for (const n of TODOS) await psql(db, fs.readFileSync(`${D7_SAIDA}/credencial-d${n}.sql`, "utf8").replaceAll("TOKEN_SHA256", sha256(segredos[n].token)));
  await b.run(`set session_replication_role = replica; ` + [1, 2, 3, 4, 5, 6, 7, 8].map((t) => `insert into pts_hml.tarefas (id, projeto, ambiente, emissor, corpo_sha256, envelope, estado, seq, executor, revisor, camada, processamento, peso) values ('${T(t)}','teste','homologacao','solutions-estudio','${sha256(T(t))}','{}','criada',0,'dev1-claude','desenvolvedor-3','x','x',1);`).join("\n") + ` set session_replication_role = origin;`);
  await b.run(`update pts_hml.emissores set token_sha256 = '${sha256(segredos[1].token)}' where id = 'dev1-claude'; insert into pts_hml.chaves (emissor, chave_id, origem, env_nome) values ('dev1-claude', 'k1', 'env', 'PTS_HMAC_DEV1') on conflict (emissor, chave_id) do update set origem = 'env', env_nome = excluded.env_nome, ativa = true`);
  for (const n of ativos) await arquivoSql("ativar-d" + n);
  const h = process.env.D7_CONTINUO ? { de: "00:00", ate: "24:00" } : janelaAgora(); await b.run(`update pts_hml.d4_ac_perfis set dias='{1,2,3,4,5,6,7}', hora_ini='${h.de}', hora_fim='${h.ate}'` + (ligado ? `; insert into pts_hml.config (chave, valor) values ('d4_acionamento','{"ligado": true}') on conflict (chave) do update set valor = excluded.valor` : ""));

  // PostgREST de teste: papel service_role, erros com o código do banco
  const serv = "servico-" + crypto.randomBytes(8).toString("hex"), s = { rpcs: [], antes: null, fogos: [], fogoStatus: 200 };
  const srv = http.createServer((q, r) => { let c = ""; q.on("data", (d) => (c += d)); q.on("end", async () => { const fala = (st, x) => r.writeHead(st, { "Content-Type": "application/json" }).end(typeof x === "string" ? x : J(x));
    if (q.url === "/chaves.json") return fala(200, chaves); if (q.url === "/passkey.json") return fala(200, pk);
    if (q.url === "/auth/v1/user") { const email = s.logins?.[(q.headers.authorization ?? "").replace("Bearer ", "")]; return email ? fala(200, { email }) : fala(401, {}); }   // o login do painel (Supabase Auth)
    if (q.url === "/functions/v1/mcp-estudio?saude=1") return fala(200, { ok: true, agentes: conector }); const idt = q.url.match(/^\/ponte\/v2\/chaves\/((?:dev|d)(\d)-rotina)\.json$/); if (idt && !fs.existsSync(`${CODIGO}/ponte/v2/chaves/${idt[1]}.json`)) return fala(404, {}); if (idt) return fala(200, { ...JSON.parse(fs.readFileSync(`${CODIGO}/ponte/v2/chaves/${idt[1]}.json`, "utf8")), ...(inativos.includes(Number(idt[2])) ? { ativa: false } : {}) }); const fg = q.url.match(/^\/fogo\/d(\d)\/fire$/); if (fg) { s.fogos.push({ n: Number(fg[1]), codigo: c.match(/ORD-\d{8}-[0-9A-Z]{8}/)?.[0] }); return fala(s.fogoStatus, {}); } const fn = q.url.match(/^\/rest\/v1\/rpc\/(\w+)$/)?.[1]; if (!fn || q.headers.authorization !== "Bearer " + serv) return fala(401, {});
    const { op, p } = JSON.parse(c); s.rpcs.push({ fn, op, p }); if (await s.antes?.(fn, op, p, fala)) return;
    try { fala(200, (await psql(db, `set role service_role; select public.${fn}('${op}', $d7p$${J(p)}$d7p$::jsonb)`)) || "null"); } catch (e) { fala(400, { code: e.code, message: e.message }); } }); });
  await new Promise((ok) => srv.listen(0, "127.0.0.1", ok)); fim.push(() => { srv.closeAllConnections(); srv.close(); }); const u = "http://127.0.0.1:" + srv.address().port;
  const index = edge + "/supabase/functions/pts-hml/index.ts", e = spawn(DENO, ["run", "--no-prompt", "--no-lock", "--cached-only", "--allow-net=127.0.0.1", "--allow-env", "--allow-read", "--allow-sys", AQUI + "/rede.ts"], { env: { PATH: process.env.PATH, HOME: TMP, DENO_DIR: process.env.DENO_DIR, NO_COLOR: "1", TESTE_INDEX: "file://" + index,
    SUPABASE_URL: u, SUPABASE_SERVICE_ROLE_KEY: serv, SUPABASE_ANON_KEY: "anon", CENTRAL_CHAVES_URL: u + "/chaves.json", CUSTODIA_CHAVE_URL: u + "/passkey.json", TESTE_FOGO: u + "/fogo/", ...Object.fromEntries(TODOS1.flatMap((n) => { const a = n === 1 ? "DEV1_CLAUDE" : "DESENVOLVEDOR_" + n; return [["CENTRAL_FIRE_URL_" + a, `https://api.anthropic.com/v1/claude_code/routines/d${n}/fire`], ["CENTRAL_FIRE_TOKEN_" + a, "token-de-laboratorio"]]; })), ...Object.fromEntries(TODOS1.map((n) => ["PTS_HMAC_DEV" + n, segredos[n].hmac])) } });
  fim.push(() => e.kill("SIGKILL")); let log = ""; const porta = await new Promise((ok, ko) => { const l = (d) => { log += d; const m = log.match(/PORTA (\d+)/); if (m) ok(m[1]); }; e.stdout.on("data", l); e.stderr.on("data", l); e.on("exit", (c) => ko(new Error("pts-hml não subiu (" + c + "): " + log))); });
  const EDGE = `http://127.0.0.1:${porta}/pts-hml`;

  // git: o "GitHub" (repositórios nus) e o ramo ponte-agentes, sem pasta de pedidos, como nasce
  const casa = fs.mkdtempSync(TMP + "/t-"), hub = casa + "/hub"; const nu = (r) => { const d = `${hub}/${r}.git`; fs.mkdirSync(path.dirname(d), { recursive: true }); execFileSync("git", ["init", "-q", "--bare", "-b", "main", d]); return d; };
  const origem = nu("rf-sistemas/solutions-estudio"); nu("rf-sistemas/solutions-tests"); const sem = casa + "/semente"; fs.mkdirSync(sem + "/ponte/respostas", { recursive: true }); fs.writeFileSync(sem + "/ponte/processados.txt", ""); fs.writeFileSync(sem + "/ponte/respostas/.gitkeep", "");
  g(sem, "init", "-q", "-b", "ponte-agentes"); g(sem, "add", "-A"); g(sem, "commit", "-q", "-m", "ramo"); g(sem, "push", "-q", origem, "ponte-agentes");
  const clonar = (d) => { execFileSync("git", ["clone", "-q", "-b", "ponte-agentes", origem, d], { stdio: ["ignore", "ignore", "pipe"] }); return d; };

  // o workflow: uma execução por vez; cada uma lê o ramo, processa tudo o que há e devolve as respostas com até 3 tentativas
  const act = { falhas: [], execucoes: 0, pausada: false, log: "", fim: false }; let visto = "", na = 0;
  const execucao = async () => { const d = clonar(`${casa}/act-${++na}`); const ponta = g(d, "rev-parse", "HEAD"); if (ponta === visto) { fs.rmSync(d, { recursive: true }); return; }
    const r = await exec(process.execPath, [CODIGO + "/ponte/v2/executar.mjs", d], { env: { PATH: process.env.PATH, HOME: casa, PTS_URL: EDGE, EXECUCAO_URL: "https://github.example/actions/runs/" + na, ...Object.fromEntries(TODOS1.flatMap((n) => [[`PTS_DEV${n}_TOKEN`, segredos[n].token], [`PTS_DEV${n}_HMAC`, segredos[n].hmac]])) } }); act.log += r.stdout + r.stderr; act.execucoes++;
    g(d, "add", "ponte/respostas", "ponte/processados.txt"); visto = ponta; if (g(d, "status", "--porcelain")) { g(d, "commit", "-q", "-m", "respostas");
      for (let i = 0; i < 3; i++) try { g(d, "pull", "-q", "--rebase", "-X", "theirs", "origin", "ponte-agentes"); g(d, "push", "-q", "origin", "HEAD:ponte-agentes"); break; } catch (x) { if (i === 2) { act.falhas.push("push: " + x.message.slice(0, 300)); visto = ""; } } }   // a agenda de 15 min do workflow processa de novo
    fs.rmSync(d, { recursive: true, force: true }); };
  const laco = (async () => { while (!act.fim) { if (!act.pausada) try { if (process.env.D7_FALHA && !act.falhou && act.execucoes === 1) { act.falhou = true; throw new Error("falha posta de propósito"); } await execucao(); } catch (x) { act.falhas.push("execução: " + String(x.stack ?? x).slice(0, 600)); if (process.env.D7_SEM_NOVA) throw x; visto = ""; } await new Promise((ok) => setTimeout(ok, cadencia)); } })().catch((x) => { act.erro = x; }); fim.push(async () => { act.fim = true; await laco; });
  const l = { ...b, db, s, act, ctx, EDGE, hub, casa, logEdge: () => log, arquivoSql, psql: (q) => psql(db, q) };

  l.assinar = async (o, validadeH = 6) => { const t = new Date(), ord = { versao: "ORD/1", ordem_id: K.novoIdOrdem(t), emissor: "joana", chave_id: chaves.chaves[0].chave_id, ...o, emitida_em: iso(t), expira_em: iso(new Date(t.getTime() + validadeH * 36e5)) };
    const assinatura = await K.assinarEd25519(ord, pem(joana.privateKey, "pkcs8")), c = await K.conferirOrdem(ord, assinatura, ctx); if (!c.ok) throw new Error("ordem recusada antes da Central: " + c.motivo); return { ord, assinatura }; };
  l.abrirJanela = async (q = Object.fromEntries(ativos.map((n) => [D(n), 4])), horas = 8) => { const t = new Date(), lista = (f) => Object.keys(q).map((a) => `${a}=${f(a)}`).join(" "), ord = { versao: "ORD/1", ordem_id: K.novoIdOrdem(t), emissor: "renato.couto", chave_id: "passkey", classe: "janela", tarefa: T(1), emitida_em: iso(t), expira_em: iso(new Date(t.getTime() + horas * 36e5)),
      texto: `JANELA/2 ${lista((a) => q[a])} | teto24 ${lista((a) => (/-[4-8]$/.test(a) ? 6 : 24))} | escopo ${[1, 2, 3, 4, 5, 6, 7, 8].map(T).join(",")}` }, assinatura = assinarPasskey(K.canonicoOrdem(ord)), j = K.lerJanela(ord); if (!j.ok) throw new Error(j.motivo); return b.rpc("pts_central_janela", "abrir", { ...j, ord, assinatura, humano: "renato.couto" }); };
  if (janela && ativos.length) { const j = await l.abrirJanela(); if (j.status !== 201) throw new Error("janela: " + J(j)); }
  l.passar = (min) => b.run(`set session_replication_role = replica; update pts_hml.acionamentos_central set em = em - interval '${min} min', concluido_em = concluido_em - interval '${min} min'; update pts_hml.janelas set inicio = inicio - interval '${min} min'; update pts_hml.ordens set atualizada_em = atualizada_em - interval '${min} min', criada_em = criada_em - interval '${min} min';
    update pts_hml.d4_ac_execucoes set prazo_ate = prazo_ate - interval '${min} min', ultimo_sinal = ultimo_sinal - interval '${min} min'; update pts_hml.d4_ac_vez set ate = ate - interval '${min} min';`);
  const tipos = JSON.parse(fs.readFileSync("adaptadores-d4-d8/cadastro/decisao-proposta.json")).agentes; l.registro = registroSimulado(); for (const a of l.registro) if (tipos[a.id]) a.ordens = { tipos: tipos[a.id].tipos };
  l.rot = await rotinas(); fim.push(() => Promise.race([l.rot.fechar(), new Promise((ok) => setTimeout(ok, 300))]));
  l.rodar = () => rodada({ rpc: l.rpc, assinar: l.assinar, disparar: l.rot.disparar }, { registro: l.registro });
  l.demanda = (id, t, area, tipo = "executar", mais = {}) => l.ac("demanda", { id, titulo: "Demanda " + id, area, tipo, tarefa: T(t), finalidade: "execucao", prioridade: 3, criada_em: iso(), ...mais });
  l.estado = (c) => b.run(`select estado from pts_hml.ordens where ordem_id='${c}'`); l.conta = async (q) => Number(await b.run("select count(*) from " + q));
  l.fases = async (c) => (await b.run(`select string_agg(a.fase, ',' order by a.id) from pts_hml.ordem_atividade a join pts_hml.ordens o on o.id=a.ordem where o.ordem_id='${c}' and a.sessao is not null`)).split(",");
  l.bruto = (n, metodo, rota, corpo, { emissor = D(n), chave = segredos[n].hmac, token = segredos[n].token } = {}) => { const canon = (v) => v === null || typeof v !== "object" ? J(v) : Array.isArray(v) ? "[" + v.map(canon).join(",") + "]" : "{" + Object.keys(v).filter((k) => v[k] !== undefined).sort().map((k) => J(k) + ":" + canon(v[k])).join(",") + "}";
    return fetch(EDGE + rota, { method: metodo, headers: { Authorization: "Bearer " + token, "Content-Type": "application/json" }, body: corpo ? J({ ...corpo, integridade: { alg: "HMAC-SHA256", emissor, chave_id: "k1", assinatura: crypto.createHmac("sha256", chave).update(canon(corpo)).digest("hex") } }) : undefined }).then(async (r) => ({ status: r.status, d: await r.json() })); };

  /** a sessão da rotina: máquina própria (pasta e git próprios), identidade do agente e o cliente real, um processo por comando */
  let ns = 0; l.sessao = (n, codigo, { sessao = "sessao-" + crypto.randomUUID(), espera = 60, identidade = n } = {}) => { const maq = `${casa}/maq-${n}-${++ns}`; fs.mkdirSync(maq); clonar(maq + "/ponte"); const I = n === 1 ? "PONTE_DEV1_ROTINA_" : `PONTE_D${n}_ROTINA_`;
    const env = { PATH: process.env.PATH, HOME: maq, TMPDIR: maq, CENTRAL_IDENTIDADE: `d${n}-rotina`, CLAUDE_CODE_SESSION_ID: sessao, CENTRAL_CODIGO: CODIGO, CENTRAL_PONTE: maq + "/ponte", CENTRAL_REMOTOS: hub, CENTRAL_ESPERA_S: String(espera), CENTRAL_PASSO_MS: "200", [I + "ASSINATURA"]: segredos[identidade].assinatura, [I + "CIFRA"]: Buffer.from(segredos[identidade].cifra).toString("base64") };
    const c = (...a) => exec(process.execPath, [CODIGO + "/ponte/v2/central.mjs", ...a], { env }).then((r) => ({ saida: 0, ...JSON.parse(r.stdout) }), (x) => { if (!x.stdout) throw x; return { ...JSON.parse(x.stdout), saida: x.code }; });
    const texto = (t) => { const f = `${maq}/detalhe-${crypto.randomBytes(3).toString("hex")}.md`; fs.writeFileSync(f, t); return f; };
    return { n, codigo, sessao, maq, env, cmd: c, receber: () => c("receber", codigo), sinal: (p, ponto) => c("sinal", codigo, p, ...(ponto ? [J(ponto)] : [])), concluir: (t, ...m) => c("concluir", codigo, texto(t), ...m), impedir: (t) => c("impedir", codigo, texto(t)),
      trabalhar: (ramo, arquivo = `d${n}.txt`, repo = "rf-sistemas/solutions-estudio") => { const d = fs.mkdtempSync(maq + "/trab-"); g(d, "init", "-q", "-b", ramo); fs.writeFileSync(d + "/" + arquivo, codigo); g(d, "add", "-A"); g(d, "commit", "-q", "-m", codigo); g(d, "push", "-q", `${hub}/${repo}.git`, ramo); return g(d, "rev-parse", "HEAD"); } }; };
  /** um pedido avulso pelo agente.mjs do main, como a rotina do D1 faz: pedir, commit, push, esperar e ler. "mexe" adultera o arquivo antes do push */
  l.avulso = (s, ident) => { const P = s.maq + "/ponte", ag = (...x) => execFileSync(process.execPath, [CODIGO + "/ponte/v2/agente.mjs", ...x], { env: s.env, encoding: "utf8" }).trim(), git = (...x) => execFileSync("git", ["-C", P, "-c", "user.name=x", "-c", "user.email=x@x", ...x], { encoding: "utf8", stdio: ["ignore", "pipe", "ignore"] });
    const manda = async (corpo, mexe) => { git("fetch", "-q", "origin"); git("checkout", "-q", "--detach", "origin/ponte-agentes"); fs.mkdirSync(P + "/ponte/pedidos", { recursive: true }); const id = "manual-" + Math.random().toString(36).slice(2, 10), f = ag("pedir", P, ident, J(corpo), id); mexe?.(f); git("add", "-A"); git("commit", "-q", "-m", "m");
      for (let i = 0; i < 9; i++) try { git("pull", "-q", "--rebase", "origin", "ponte-agentes"); git("push", "-q", "origin", "HEAD:ponte-agentes"); break; } catch { /* corrida */ }
      for (let i = 0; i < 150; i++) { git("fetch", "-q", "origin"); try { fs.writeFileSync(s.maq + "/r.json", git("show", `origin/ponte-agentes:ponte/respostas/${id}.json`)); return JSON.parse(ag("ler", s.maq + "/r.json", ident)); } catch { await new Promise((ok) => setTimeout(ok, 200)); } } throw new Error("sem resposta"); };
    return { manda, guardar: () => ag("guardar-chave", s.maq + "/r.json", ident) }; };
  /** o ciclo de reacionamento REAL da pts-hml, que o agendador da Central chama a cada minuto; o /fire cai em s.fogos */
  l.ciclo = async () => { const r = await fetch(EDGE + "/pts/v1/central/ciclo", { method: "POST", body: "{}" }); if (r.status !== 200) throw new Error("ciclo: " + r.status + " " + await r.text()); return r.json(); };
  l.ultimo = (n) => l.rot.recebidos.filter((x) => x.agente === D(n)).at(-1)?.codigo;
  /** uma demanda distribuída, assinada, acionada e entregue a uma sessão */
  l.partida = async (n = 4, t = 1, tipo) => { const area = { 4: "sql", 5: "validacao", 6: "visual", 7: "frontend", 8: "funcoes" }[n]; await l.demanda("P" + n + t, t, area, tipo ?? (n === 5 ? "revisar" : "executar")); const r = await l.rodar(); if (!l.ultimo(n)) throw new Error(J(r)); return l.sessao(n, l.ultimo(n)); };
  return l;
}
