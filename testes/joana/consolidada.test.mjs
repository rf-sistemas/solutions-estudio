// D1 · CONSOLIDAÇÃO DA JOANA (22/12/2026, ramo claude/d1-joana-consolidada): validação CONJUNTA, ponta a ponta, num Postgres DESCARTÁVEL.
//   tela  = index.html da main com o PR 19 (4e078b9) + encaixe do D8 (c4fa4e3) + cliente/adaptador do D4 v5.5 + C-3c (1b25853, com C-8/C-10)
//   rota  = rota HTTP do D4 (rota/estudio-joana.ts) atrás do anfitrião do D8 (3589450), armazém em memória (o "Storage")
//   banco = D4 v5.5 + C-3c (com C-8/C-9) + Joana integral v1 → v1.4 (como no HML) → v1.5   (protocolo/joana-integral/v15/bin/banco-d455.sh, banco "ji")
//   Joana = a FUNÇÃO v1.5 de verdade (protocolo/joana-integral/v15/funcao/atender.mjs), acionada pelo GATILHO do banco (pg_net → NOTIFY no
//           laboratório), com a trava, a ciência, os anexos e a porta 'responder' do D4. SÓ o modelo é simulado (atraso configurável) e os
//           trechos que ela grava em joana_memoria.rascunhos são entregues à tela como o Realtime entregaria.
// Uso: bash testes/joana/rodar-consolidada.sh   (MODELO_MS = atraso do modelo simulado; padrão 1200 ms ≈ o pior medido no HML)
import { test, before, after } from "node:test";
import assert from "node:assert/strict";
import { createServer } from "node:http";
import { readFileSync, existsSync, writeFileSync } from "node:fs";
import { join, extname } from "node:path";
import { createHash, randomBytes } from "node:crypto";
import { deflateSync } from "node:zlib";

const RAIZ = new URL("../../", import.meta.url).pathname;
const D8WT = process.env.D8_WT, D4WT = process.env.D4_WT;
const pular = !D8WT || !D4WT || !process.env.D4_PSQL || !process.env.JI_CONN ? "rode por testes/joana/rodar-consolidada.sh" : false;
const MODELO_MS = Number(process.env.MODELO_MS || 1200), META_MS = 15000;
const PW = process.env.PLAYWRIGHT || ["/opt/node-tools/node_modules/playwright/index.mjs", "/opt/npm-tools/node_modules/playwright/index.mjs"].find(existsSync);
const CHROME = process.env.CHROME || (existsSync("/usr/bin/google-chrome") ? "/usr/bin/google-chrome" : undefined);
const TIPOS = { ".html": "text/html; charset=utf-8", ".js": "text/javascript", ".mjs": "text/javascript", ".png": "image/png", ".css": "text/css", ".webmanifest": "application/manifest+json" };
const ORIGEM = "http://estudio.laboratorio.invalid", SEGREDO = "segredo-de-teste";
const PESSOAS_TESTE = "ana.ficticia,bruno.ficticio,giane.ficticia";

/** prints FICTÍCIOS (PNG válido, cor diferente por número) — nada real */
function printFicticio(n) {
  const w = 48, h = 32, cor = [[29, 78, 216], [220, 38, 38], [22, 163, 74], [202, 138, 4]][n % 4], linhas = [];
  for (let y = 0; y < h; y++) { const l = [0]; for (let x = 0; x < w; x++) l.push(...(y > 8 && y < 20 ? cor : [226, 232, 240])); linhas.push(Buffer.from(l)); }
  const crc = (b) => { let c, t = []; for (let k = 0; k < 256; k++) { c = k; for (let j = 0; j < 8; j++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1; t[k] = c >>> 0; } let x = 0xffffffff; for (const v of b) x = t[(x ^ v) & 0xff] ^ (x >>> 8); return (x ^ 0xffffffff) >>> 0; };
  const bloco = (tp, d) => { const L = Buffer.alloc(4); L.writeUInt32BE(d.length); const td = Buffer.concat([Buffer.from(tp), d]); const c = Buffer.alloc(4); c.writeUInt32BE(crc(td)); return Buffer.concat([L, td, c]); };
  const ih = Buffer.alloc(13); ih.writeUInt32BE(w, 0); ih.writeUInt32BE(h, 4); ih[8] = 8; ih[9] = 2;
  return Buffer.concat([Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]), bloco("IHDR", ih), bloco("IDAT", deflateSync(Buffer.concat(linhas))), bloco("IEND", Buffer.alloc(0))]);
}
const sha = (b) => createHash("sha256").update(b).digest("hex");

let srv, base, nav, L, troca = {}, b, ANA, pool, lis, armazem, atenderJoana, paginaAtual = null;
const sessoesMap = new Map(), chamadasModelo = [], execucoes = [], joana = {};
before(async () => {
  if (pular) return;
  const pg = (await import(process.env.PG_MODULO || join(RAIZ, "protocolo/joana-integral/node_modules/pg/lib/index.js"))).default;
  const apoio = await import(join(D4WT, "joana-estudio-d4/testes/apoio/banco.mjs"));
  ({ ANA } = apoio); b = apoio.banco();
  const { rotaEstudioJoana } = await import(join(D4WT, "joana-estudio-d4/rota/estudio-joana.ts"));
  const { criarConferenciaCadastro } = await import(join(D4WT, "joana-estudio-d4/rota/conferir-cadastro.ts"));
  const { ferramentasJoanaEstudio } = await import(join(D4WT, "joana-estudio-d4/mcp/joana-estudio.ts"));
  const { criarAnfitriao, armazemMemoria } = await import(join(D8WT, "estudio-integrado/canal-d4/anfitriao-rota.mjs"));
  ({ atender: atenderJoana } = await import(join(RAIZ, `protocolo/joana-integral/${process.env.JOANA_V || "v15"}/funcao/atender.mjs`)));
  const cadastro = criarConferenciaCadastro(b.rpcAsync, apoio.CHAVE_TESTE);
  const rota = (m, u, t, usr, rpc, arm) => rotaEstudioJoana(m, u, t, usr, rpc, arm, cadastro);
  armazem = armazemMemoria();
  const atender = criarAnfitriao({ rota, sessoes: { async conferir(t) { return sessoesMap.get(t) || null; } }, rpc: b.rpcAsync, armazem, origens: [ORIGEM] });
  const zf = new Proxy(function () {}, { get: () => () => zf, apply: () => zf });
  ferramentasJoanaEstudio((nome, _d, _s, fn) => (joana[nome] = fn), zf, b.rpcAsync, { loginMcp: apoio.JOANA_MCP });   // Joana pelo ChatGPT (MCP, login dela)
  L = { atender, entrar: (id, nome) => { const t = "lab-" + randomBytes(12).toString("hex"); sessoesMap.set(t, { id, nome, ativo: true }); return t; } };

  // ---- a Joana integral v1.5 de verdade, acionada pelo gatilho (NOTIFY do pg_net simulado) ----
  const conn = JSON.parse(process.env.JI_CONN);
  pool = new pg.Pool({ ...conn, max: 8 });
  const rpcSR = async (fn, args) => {
    const c = await pool.connect();
    try { await c.query("begin"); await c.query("set local role service_role"); await c.query(`select set_config('request.jwt.claims', '{"role":"service_role"}', true)`);
      const r = fn === "joana_integral_imagens" ? await c.query("select public.joana_integral_imagens($1::jsonb) r", [JSON.stringify(args.p)])
        : await c.query(`select public.${fn}($1::text, $2::jsonb) r`, [args.op, JSON.stringify(args.p ?? {})]);
      await c.query("commit"); return r.rows[0].r;
    } catch (e) { await c.query("rollback").catch(() => {}); throw e; } finally { c.release(); }
  };
  // rascunho gravado pela função → a tela recebe como o Realtime entregaria (canal joana-<protocolo>, filtro protocolo=eq.<DEM>)
  const rpcComRealtime = async (fn, args) => {
    const r = await rpcSR(fn, args);
    if (fn === "joana_integral" && args.op === "rascunho" && paginaAtual) {
      const linha = { protocolo: args.p.protocolo, seq_origem: args.p.seq, texto: args.p.texto ?? "", final: !!args.p.final, erro: args.p.erro ?? null, atualizado_em: new Date().toISOString() };
      await paginaAtual.evaluate((l) => { const c = (window.__rt?.canais || []).find((x) => x.cfg && x.cfg.filter === "protocolo=eq." + l.protocolo); if (c) c.cb({ new: l }); }, linha).catch(() => {});
    }
    return r;
  };
  const modelo = async function* (p) {
    const user = p.input.filter((i) => i.role === "user").at(-1);
    const partes = Array.isArray(user.content) ? user.content : [{ type: "input_text", text: user.content }];
    const texto = partes.filter((x) => x.type === "input_text").map((x) => x.text).join("\n"), imagens = partes.filter((x) => x.type === "input_image").length;
    const primeira = texto.split("\n")[0].slice(0, 80), atraso = /\[lento\]/.test(texto) ? 5000 : /\[rapido\]/.test(texto) ? 300 : MODELO_MS;
    const ch = { primeira, texto, imagens, notas: (texto.match(/\[Notas do sistema[^]*$/) || [""])[0], em: Date.now(), atraso };
    chamadasModelo.push(ch);
    const resp = `Joana (modelo simulado) sobre «${primeira}»: imagens recebidas ${imagens}.`;
    for (const [i, pedaco] of [resp.slice(0, 20), resp.slice(20, 50), resp.slice(50)].entries()) { await new Promise((r) => setTimeout(r, atraso / 3)); yield { type: "response.output_text.delta", delta: pedaco }; }
    yield { type: "response.completed", response: { usage: { input_tokens: 100 + 1800 * imagens, output_tokens: 30 } } };
  };
  const dep = { rpc: rpcComRealtime, segredo: SEGREDO, modelo, sha256hex: async (t) => sha(t), agora: () => Date.now(),
    baixar: async (c) => { try { return await armazem.ler(c); } catch { return null; } } };
  lis = new pg.Client(conn); await lis.connect(); await lis.query("listen ji_net");
  lis.on("notification", (n) => { let m; try { m = JSON.parse(n.payload); } catch { return; } if (!m?.protocolo || !m?.seq) return;
    const t0 = Date.now(); execucoes.push(atenderJoana({ protocolo: m.protocolo, seq: Number(m.seq) }, dep).then((r) => ({ ...m, ...r, ms_funcao: Date.now() - t0 })).catch((e) => ({ ...m, feito: false, motivo: String(e) }))); });
  await q("update joana_memoria.config set valor = 'true' where chave = 'ligada'");
  await q("update joana_memoria.config set valor = '[\"teste\"]' where chave = 'projetos_ligados'");
  await q("update joana_memoria.config set valor = 'null' where chave = 'login_mcp'");
  await q("update joana_memoria.config set valor = '5' where chave = 'teto_total_usd'"); await q("update joana_memoria.config set valor = '5' where chave = 'teto_dia_usd'");   // laboratório: modelo simulado, nada é pago
  await q("alter table estudio_joana.eventos enable trigger joana_integral_imediato");
  await acesso(ANA);

  srv = createServer((qq, r) => {
    const cam = decodeURIComponent(new URL(qq.url, "http://x").pathname);
    let corpo = cam in troca ? troca[cam] : null;
    if (corpo === null) { const f = join(RAIZ, cam); if (!f.startsWith(RAIZ) || !existsSync(f)) { r.writeHead(404); return r.end(); } corpo = readFileSync(f); }
    const TAG = 'data-pessoas="renato.couto" data-ligado="1"></script>';
    if (cam === "/index.html") corpo = corpo.toString().replace(TAG, `data-pessoas="${PESSOAS_TESTE}" data-ligado="1"></script>`);
    r.writeHead(200, { "Content-Type": TIPOS[extname(cam)] || "application/octet-stream", "Cache-Control": "no-store" }); r.end(corpo);
  });
  await new Promise((ok) => srv.listen(0, "127.0.0.1", ok)); base = `http://127.0.0.1:${srv.address().port}`;
  const { chromium } = await import(PW); nav = await chromium.launch({ executablePath: CHROME });
});
after(async () => { await nav?.close(); srv?.close(); await lis?.end().catch(() => {}); await Promise.allSettled(execucoes); await pool?.end().catch(() => {}); });

const q = async (s, a = []) => (await pool.query(s, a)).rows;
const um = async (s, a) => (await q(s, a))[0];
const b64u = (x) => Buffer.from(x).toString("base64url");
const assinaturaLab = (corpo) => ({ credencial: "credencial-teste", autenticador: "A".repeat(60), cliente: b64u(JSON.stringify({ type: "webauthn.get", challenge: b64u(createHash("sha256").update(corpo).digest()) })), assinatura: "S".repeat(80) });
async function acesso(pessoa) { const corpo = `ESTUDIO-CADASTRO/1 acesso teste ${pessoa} dono 2026-12-22T00:00:00Z`;
  await q("insert into estudio_joana.acessos (projeto, pessoa, papel, autorizado_por, corpo, assinatura) values ('teste', $1, 'dono', 'renato.couto', $2, $3::jsonb) on conflict (projeto, pessoa) do update set revogado_em = null", [pessoa, corpo, JSON.stringify(assinaturaLab(corpo))]); }
const revogar = () => q("update estudio_joana.ciencias set revogada_em = clock_timestamp() where projeto = 'teste' and revogada_em is null");
async function ciencia() { const corpo = `ESTUDIO-CADASTRO/1 ciencia teste anexos_para_joana ${new Date().toISOString().replace(/Z$/, "")}${randomBytes(2).toString("hex")}Z`;
  await revogar(); await new Promise((r) => setTimeout(r, 10));
  await q("insert into estudio_joana.ciencias (projeto, escopo, por, texto, corpo, assinatura, em) values ('teste', 'anexos_para_joana', 'renato.couto', 'ciente (laboratório)', $1, $2::jsonb, clock_timestamp())", [corpo, JSON.stringify(assinaturaLab(corpo))]);
  await new Promise((r) => setTimeout(r, 10)); }

const RT_FALSO = () => {
  if (window.__rt) return; window.__rt = { canais: [] };
  window.supabase = { createClient: () => ({ realtime: { setAuth: async () => {} }, removeChannel: () => {},
    channel: (nome) => { const c = { nome, on(t, cfg, cb) { c.cfg = cfg; c.cb = cb; return c; }, subscribe(cb) { window.__rt.canais.push(c); setTimeout(() => cb && cb("SUBSCRIBED"), 0); return c; } }; return c; } }) };
};
async function pagina() {
  const ctx = await nav.newContext({ viewport: { width: 1280, height: 800 }, serviceWorkers: "block" });   // Galaxy Tab em paisagem ≈ 1280×800
  const p = await ctx.newPage(), erros = []; p.on("pageerror", (e) => erros.push(e.message));
  await ctx.route((x) => !x.href.startsWith(base), async (rt) => {
    const rq = rt.request(), url = new URL(rq.url());
    if (!url.hostname.endsWith(".supabase.co")) return rt.abort();
    const m = /^\/functions\/v1\/estudio-joana(\/estudio\/v1\/.*)$/.exec(url.pathname);
    if (m) { const x = await L.atender({ metodo: rq.method(), url: m[1] + url.search, cabecalhos: { ...rq.headers(), origin: ORIGEM }, corpo: rq.postData() });
      return rt.fulfill({ status: x.status, headers: { ...x.cabecalhos, "access-control-allow-origin": "*" }, body: JSON.stringify(x.corpo) }); }
    if (url.pathname.startsWith("/rest/v1/projetos")) return rt.fulfill({ status: 200, contentType: "application/json", body: JSON.stringify([{ id: "teste", nome: "Projeto interno de teste (fictício)", codigo: "TST", sigla: "TS", cor: "#334155", ativo: true }]) });
    return rt.fulfill({ status: 200, contentType: "application/json", body: url.pathname.startsWith("/rest/") ? "[]" : "{}" });
  });
  const token = L.entrar(ANA, "ana (fictícia)");
  await ctx.addInitScript((s) => { if (!sessionStorage.getItem("__sessao_teste")) { sessionStorage.setItem("sol_sessao", s); sessionStorage.setItem("__sessao_teste", "1"); } },
    JSON.stringify({ access_token: token, user: { id: ANA, email: "ana.ficticia@teste.invalid", user_metadata: { usuario: "ana.ficticia", nome: "ana" } } }));
  await ctx.addInitScript(RT_FALSO);
  await p.goto(`${base}/index.html`);
  await p.waitForFunction(() => typeof E !== "undefined" && E.projeto && document.getElementById("txt"), null, { timeout: 20000 });
  await p.waitForFunction(() => window.SolCanalJoana && SolCanalJoana.decidir({ ia: "auto", projeto: "teste", token: "x" }), null, { timeout: 20000 });
  paginaAtual = p;
  return { p, ctx, erros };
}
const registros = (p) => p.evaluate(() => [...document.querySelectorAll("#fio .m")].map((m) => (m.textContent.match(/Registrado para a Joana com o protocolo (DEM-\d{8}-[0-9A-Z]{8})/) || [])[1]).filter(Boolean));
/** envia pela TELA (toque em Enviar): texto e/ou print; devolve protocolo e seq desta mensagem (pela rota) */
async function enviar(p, texto, { print = null, nome = "print-ficticio.png" } = {}) {
  const antes = (await registros(p)).length;
  if (print) { await p.setInputFiles("#fArquivo", { name: nome, mimeType: "image/png", buffer: print }); await p.waitForFunction(() => E.pendentes.length >= 1); }
  await p.evaluate(() => { E.ia = "joana"; }); await p.fill("#txt", texto); await p.click("#btEnv");
  await p.waitForFunction((n) => [...document.querySelectorAll("#fio .m")].filter((m) => /Registrado para a Joana com o protocolo DEM-/.test(m.textContent)).length > n, antes, { timeout: 15000 });
  const prot = (await registros(p)).pop();
  const ev = await um("select max(seq) s from estudio_joana.eventos where protocolo = $1 and autor = 'solicitante'", [prot]);
  return { prot, seq: Number(ev.s) };
}
// resposta DEFINITIVA: primeiro gravada na cadeia do D4 (resposta_joana), depois visível na tela (a bolha dos trechos sozinha não conta)
async function respostaNaTela(p, trecho, timeout = META_MS) {
  const ate = Date.now() + timeout;
  while (!(await um("select 1 x from estudio_joana.eventos where tipo = 'resposta_joana' and position($1 in texto) > 0", [trecho]))) {
    if (Date.now() > ate) throw new Error("sem resposta definitiva gravada para " + trecho); await new Promise((r) => setTimeout(r, 100)); }
  await p.waitForFunction((t) => [...document.querySelectorAll(".m.joana .corpo, .ec-bolha .corpo")].some((c) => c.textContent.includes(t)), trecho, { timeout: Math.max(2000, ate - Date.now()) });
}
const respostasDe = async (prot) => (await q("select seq, (dados->>'responde_a')::bigint responde_a, por, texto from estudio_joana.eventos where protocolo = $1 and tipo = 'resposta_joana' order by seq", [prot]))
  .map((r) => ({ ...r, seq: Number(r.seq), responde_a: r.responde_a == null ? null : Number(r.responde_a) }));
const medidas = (p) => p.evaluate(() => EstudioJoanaRapida.medidas());
const resultado = { cenarios: [] }, registrar = (nome, x) => resultado.cenarios.push({ nome, ...x });

test("C-01 mensagens CONSECUTIVAS: duas seguidas no mesmo protocolo — cada uma recebe a SUA resposta (responde_a), na tela e no banco", { skip: pular }, async () => {
  await ciencia(); const { p, ctx, erros } = await pagina();
  const m1 = await enviar(p, "C-01 primeira: o que é o painel do dia?");
  const m2 = await enviar(p, "C-01 segunda, logo em seguida: e a fila de reenvio?");
  assert.equal(m2.prot, m1.prot, "a segunda fica no mesmo protocolo");
  await respostaNaTela(p, "«C-01 primeira"); await respostaNaTela(p, "«C-01 segunda");
  const rs = await respostasDe(m1.prot);
  assert.deepEqual(rs.map((r) => r.responde_a).sort(), [m1.seq, m2.seq].sort(), JSON.stringify(rs));
  assert.equal(rs.length, 2, "nenhuma resposta duplicada");
  await p.waitForFunction((pr) => EstudioJoanaRapida.medidas().filter((m) => m.protocolo === pr && m.resposta_visivel_ms != null).length >= 2, m1.prot, { timeout: 10000 });
  const md = (await medidas(p)).filter((m) => m.protocolo === m1.prot && m.resposta_visivel_ms != null);
  for (const m of md) assert.ok(m.resposta_visivel_ms <= META_MS, JSON.stringify(m));
  registrar("C-01", { protocolo: m1.prot, medidas_ms: md.map((m) => m.resposta_visivel_ms) });
  assert.deepEqual(erros, []); await ctx.close();
});

test("C-02 FORA DE ORDEM: a 1ª demora (modelo lento), a 2ª responde antes — cada uma fica com a sua (C-3c), nenhuma perdida", { skip: pular }, async () => {
  const { p, ctx, erros } = await pagina();
  const m1 = await enviar(p, "C-02 primeira [lento]: explique a trava por mensagem.");
  const m2 = await enviar(p, "C-02 segunda [rapido]: só confirme.");
  await respostaNaTela(p, "«C-02 segunda"); await respostaNaTela(p, "«C-02 primeira", 20000);
  const rs = await respostasDe(m1.prot);
  const r1 = rs.find((r) => r.responde_a === m1.seq), r2 = rs.find((r) => r.responde_a === m2.seq);
  assert.ok(r1 && r2, JSON.stringify(rs)); assert.ok(r2.seq < r1.seq, "a 2ª foi respondida antes (fora de ordem)");
  assert.match(r1.texto, /C-02 primeira/); assert.match(r2.texto, /C-02 segunda/);
  const cx = await q("select evento, situacao, resposta from estudio_joana.recebimento where protocolo = $1 and evento in ($2, $3) order by evento", [m1.prot, m1.seq, m2.seq]);
  assert.deepEqual(cx.map((x) => [x.situacao, Number(x.resposta)]), [["respondida", r1.seq], ["respondida", r2.seq]]);
  registrar("C-02", { protocolo: m1.prot, ordem: [r2.seq, r1.seq] });
  assert.deepEqual(erros, []); await ctx.close();
});

test("C-03 REENVIO DO MESMO ANEXO no mesmo protocolo: a 2ª mensagem tem o print COMO DELA e a Joana o recebe nas duas", { skip: pular }, async () => {
  await ciencia(); const { p, ctx, erros } = await pagina(); const P = printFicticio(1);
  const m1 = await enviar(p, "C-03 veja este print do cadastro", { print: P });
  await respostaNaTela(p, "«C-03 veja este print");
  const m2 = await enviar(p, "C-03 o mesmo print de novo, agora com a dúvida certa", { print: P, nome: "mesmo-print.png" });
  await respostaNaTela(p, "«C-03 o mesmo print");
  assert.equal(m2.prot, m1.prot);
  const vinc = await q("select seq_evento from estudio_joana.anexos_mensagens where protocolo = $1 and sha256 = $2 order by seq_evento", [m1.prot, sha(P)]);
  assert.deepEqual(vinc.map((v) => Number(v.seq_evento)), [m1.seq, m2.seq], "o mesmo arquivo ligado às DUAS mensagens");
  const ch = chamadasModelo.filter((c) => /^C-03/.test(c.primeira));
  assert.deepEqual(ch.map((c) => c.imagens), [1, 1], JSON.stringify(ch.map((c) => c.primeira)));
  assert.doesNotMatch(ch[1].texto, /NÃO trouxe imagem/, "na 2ª, a imagem é dela, não 'de mensagem anterior'");
  assert.deepEqual(erros, []); await ctx.close();
});

test("C-04 IMAGEM SEM TEXTO: só o print, caixa vazia — sai com o texto fixo do C-10, a Joana recebe a imagem e responde", { skip: pular }, async () => {
  await ciencia(); const { p, ctx, erros } = await pagina(); const P = printFicticio(2);
  await enviar(p, "C-04 abrindo a conversa para o print");
  await respostaNaTela(p, "«C-04 abrindo");
  const antes = (await registros(p)).length;
  await p.setInputFiles("#fArquivo", { name: "so-imagem.png", mimeType: "image/png", buffer: P }); await p.waitForFunction(() => E.pendentes.length >= 1);
  await p.evaluate(() => { E.ia = "joana"; }); await p.fill("#txt", ""); await p.click("#btEnv");
  await p.waitForFunction((n) => [...document.querySelectorAll("#fio .m")].filter((m) => /Registrado para a Joana com o protocolo DEM-/.test(m.textContent)).length > n, antes, { timeout: 15000 });
  await respostaNaTela(p, "«Imagem enviada sem texto.");
  const ch = chamadasModelo.filter((c) => c.primeira.startsWith("Imagem enviada sem texto.")).at(-1);
  assert.equal(ch.imagens, 1, "a Joana recebeu a imagem");
  // e como PRIMEIRA mensagem de uma conversa nova (o pedido exige 10+ caracteres): também sai
  await p.click("#btNova"); const n2 = (await registros(p)).length;
  await p.setInputFiles("#fArquivo", { name: "so-imagem-nova.png", mimeType: "image/png", buffer: printFicticio(3) }); await p.waitForFunction(() => E.pendentes.length >= 1);
  await p.fill("#txt", ""); await p.click("#btEnv");
  await p.waitForFunction((n) => [...document.querySelectorAll("#fio .m")].filter((m) => /Registrado para a Joana com o protocolo DEM-/.test(m.textContent)).length > n, n2, { timeout: 15000 });
  const prot = (await registros(p)).pop();
  assert.equal((await um("select texto from estudio_joana.eventos where protocolo = $1 and tipo = 'pedido'", [prot])).texto, "Imagem enviada sem texto.");
  assert.equal(Number((await um("select count(*) n from estudio_joana.anexos where protocolo = $1", [prot])).n), 1);
  assert.deepEqual(erros, []); await ctx.close();
});

test("C-05 NOVA CONVERSA com texto E anexo IDÊNTICOS: '+ Nova' abre protocolo B ≠ A, com o anexo, e a Joana responde B com a imagem (C-8)", { skip: pular }, async () => {
  await ciencia(); const { p, ctx, erros } = await pagina(); const P = printFicticio(0);
  const T = "C-05 mesmo texto e mesmo print nas duas conversas";
  await p.click("#btNova").catch(() => {});
  const a = await enviar(p, T, { print: P }); await respostaNaTela(p, "«C-05 mesmo texto");
  await p.waitForFunction(() => !EstudioJoanaRapida.aguardando().length, null, { timeout: 20000 });
  await p.click("#btNova");
  const bb = await enviar(p, T, { print: P });
  assert.notEqual(bb.prot, a.prot, "'+ Nova' com o mesmo texto não volta ao protocolo antigo");
  await p.waitForFunction((pr) => true, bb.prot);
  const anexB = await q("select sha256 from estudio_joana.anexos where protocolo = $1", [bb.prot]);
  assert.deepEqual(anexB.map((x) => x.sha256), [sha(P)], "o anexo da conversa nova foi gravado nela");
  await new Promise((r) => setTimeout(r, MODELO_MS + 2500));
  const rsB = await respostasDe(bb.prot); assert.equal(rsB.length, 1); assert.equal(rsB[0].responde_a, bb.seq);
  const ch = chamadasModelo.filter((c) => c.primeira.startsWith("C-05"));
  assert.deepEqual(ch.map((c) => c.imagens), [1, 1]);
  assert.deepEqual(erros, []); await ctx.close();
});

test("C-06 CONFIRMAÇÃO REAL DE ENTREGA: nenhuma confirmação inventada — 'enviada' até a função começar, 'respondida' com a resposta; trechos só da função", { skip: pular }, async () => {
  const { p, ctx, erros } = await pagina();
  await p.click("#btNova"); await p.waitForTimeout(20);   // V-2 (D4): página nova continua a conversa mais recente; este teste acompanha uma conversa NOVA
  const m = await enviar(p, "C-06 [lento] mensagem para acompanhar o estado");
  const cedo = await um("select situacao, confirmado_em, confirmacao_origem from estudio_joana.recebimento where evento = $1", [m.seq]);
  assert.equal(cedo.situacao, "pendente"); assert.equal(cedo.confirmado_em, null, "nada de 'recebida' sem prova");
  await p.waitForFunction(() => !!document.querySelector("#fio .ec-cartao.ec-analisando, #fio .ec-cartao.ec-escrevendo"), null, { timeout: 8000 });   // "Joana está digitando…" (CSS do D7) só com evidência: linha gravada pela função
  const rasc = await um("select texto from joana_memoria.rascunhos where protocolo = $1 and seq_origem = $2", [m.prot, m.seq]);
  assert.ok(rasc, "o 'digitando' só aparece com a linha da função");
  await respostaNaTela(p, "«C-06", 20000);
  const fim = await um("select situacao, confirmado_em, resposta from estudio_joana.recebimento where evento = $1", [m.seq]);
  assert.equal(fim.situacao, "respondida"); assert.equal(fim.confirmado_em, null, "a resposta não vira 'confirmação técnica'");
  const passo = await p.evaluate((pr) => (document.querySelector(`.ec-cartao[data-protocolo="${pr}"]`) || {}).textContent || "", m.prot);
  assert.match(passo, /Recebimento confirmado\s*sem registro/, "o passo 'recebida' fica 'sem registro' (nenhuma confirmação inventada): " + passo.slice(0, 300));
  assert.deepEqual(erros, []); await ctx.close();
});

test("C-07 INDICADOR DE RECEBIMENTO MANUAL: resposta da Joana integral NÃO acende 'Recebimento manual' (C-9); resposta da Joana pelo ChatGPT acende", { skip: pular }, async () => {
  const { p, ctx, erros } = await pagina();
  const m = await enviar(p, "C-07 respondida pela integral");
  await respostaNaTela(p, "«C-07 respondida");
  const r = (await respostasDe(m.prot)).at(-1); assert.ok(r, "sem resposta em " + m.prot); assert.equal(r.por, "rotina:joana-integral");
  const canal = async () => { await p.waitForTimeout(26000);   // o painel do dia guarda o estado do canal por 25 s
    await p.evaluate(() => window.EstudioDia && EstudioDia.atualizar && EstudioDia.atualizar()).catch(() => {}); await p.waitForTimeout(1500);
    return p.evaluate(() => { const u = window.EstudioDia && EstudioDia.estado().ultimo; return (u && u.canal && u.canal.estado) || null; }); };
  // só pedidos recentes desta pessoa: as respostas da integral não contam como manual
  const antes = await canal(); assert.notEqual(antes, "manual", "integral classificada como recebimento manual");
  // a Joana responde pelo ChatGPT (MCP, login dela) uma nova mensagem: aí SIM é manual
  await q("update joana_memoria.config set valor = 'false' where chave = 'ligada'");
  try {
    const m2 = await enviar(p, "C-07 esta a Joana responde pela conversa dela");
    const rr = await joana.estudio_responder({ protocolo: m2.prot, texto: "Resposta da Joana pela conversa dela (C-07).", responde_a: m2.seq }); assert.ok(rr && !rr.isError, JSON.stringify(rr));
    await respostaNaTela(p, "pela conversa dela (C-07)");
    assert.equal(await canal(), "manual");
  } finally { await q("update joana_memoria.config set valor = 'true' where chave = 'ligada'"); }
  registrar("C-07", { antes, depois: "manual" });
  assert.deepEqual(erros, []); await ctx.close();
});

test("C-08 BLOQUEIO DE IMAGENS APÓS A REVOGAÇÃO: com ciência a imagem sai; revogada, nem a nova nem as anteriores saem e a Joana diz que não recebeu", { skip: pular }, async () => {
  await ciencia(); const { p, ctx, erros } = await pagina();
  await p.click("#btNova").catch(() => {});
  const m1 = await enviar(p, "C-08 print com ciência ativa", { print: printFicticio(1) }); await respostaNaTela(p, "«C-08 print com ciência");
  await revogar();
  const m2 = await enviar(p, "C-08 print depois da revogação", { print: printFicticio(2), nome: "depois.png" }); await respostaNaTela(p, "«C-08 print depois");
  const m3 = await enviar(p, "C-08 e o botão do print anterior?"); await respostaNaTela(p, "«C-08 e o botão");
  const ch = (t) => chamadasModelo.filter((c) => c.primeira.startsWith(t)).at(-1);
  assert.equal(ch("C-08 print com ciência").imagens, 1);
  assert.equal(ch("C-08 print depois").imagens, 0); assert.match(ch("C-08 print depois").texto, /ciência do Renato[^]*NÃO recebeu/);
  assert.equal(ch("C-08 e o botão").imagens, 0, "nem a anterior volta pela continuidade");
  assert.equal(m2.prot, m1.prot); assert.equal(m3.prot, m1.prot);
  await ciencia();
  assert.deepEqual(erros, []); await ctx.close();
});

test("C-09 VELOCIDADE: toque em Enviar → resposta DEFINITIVA inteira na tela ≤ 15 s em cada envio (relógio da página; a medição do D7 vai junto quando fecha)", { skip: pular }, async () => {
  const { p, ctx, erros } = await pagina();
  const tempos = [];
  for (const [i, t] of ["C-09 a: texto curto", "C-09 b: outra pergunta", "C-09 c: com print"].entries()) {
    if (i === 2) { await p.setInputFiles("#fArquivo", { name: "c09.png", mimeType: "image/png", buffer: printFicticio(i) }); await p.waitForFunction(() => E.pendentes.length >= 1); }
    await p.evaluate(() => { E.ia = "joana"; }); await p.fill("#txt", t);
    const t0 = await p.evaluate(() => performance.now()); await p.click("#btEnv");
    await respostaNaTela(p, "«" + t);
    // fim = o texto definitivo INTEIRO desenhado (a animação do D5 terminou: bolha fora de "escrevendo" e texto completo)
    await p.waitForFunction((tt) => [...document.querySelectorAll(".m.joana .corpo, .ec-bolha .corpo")].some((c) => c.textContent.endsWith("imagens recebidas " + (tt.endsWith("print") ? 1 : 0) + ".") && c.textContent.includes(tt)), t, { timeout: META_MS });
    const ms = (await p.evaluate(() => performance.now())) - t0;
    tempos.push(Math.round(ms)); assert.ok(ms <= META_MS, `${t}: ${Math.round(ms)} ms`);
  }
  const d7 = (await medidas(p)).filter((m) => m.resposta_visivel_ms != null).map((m) => Math.round(m.resposta_visivel_ms));
  const ex = (await Promise.all(execucoes)).filter((x) => x.feito);
  registrar("C-09", { modelo_simulado_ms: MODELO_MS, toque_ate_resposta_inteira_ms: tempos, medicao_d7_ms: d7, funcao_ms_ultimas: ex.slice(-3).map((x) => x.ms_funcao) });
  assert.deepEqual(erros, []); await ctx.close();
});

test("C-11 HISTÓRICO (PR 20) no banco real: recarregar traz as mensagens da pessoa e as respostas DESTA conversa, na ordem, sem repetir, com o anexo; '+ Nova' não traz a anterior", { skip: pular }, async () => {
  await ciencia(); const { p, ctx, erros } = await pagina();
  await p.click("#btNova").catch(() => {});
  const m1 = await enviar(p, "C-11 primeira do histórico", { print: printFicticio(2), nome: "historico.png" }); await respostaNaTela(p, "«C-11 primeira");
  const m2 = await enviar(p, "C-11 segunda do histórico"); await respostaNaTela(p, "«C-11 segunda");
  assert.equal(m2.prot, m1.prot);
  const visiveis = () => p.evaluate(() => [...document.querySelectorAll("#fio > .m")].filter((x) => x.getBoundingClientRect().height > 0)
    .map((x) => (x.querySelector(".corpo") || x).innerText.trim()).filter((t) => /C-11/.test(t)));
  const esperado = ["C-11 primeira do histórico", "Joana (modelo simulado) sobre «C-11 primeira do histórico»: imagens recebidas 1.", "C-11 segunda do histórico", "Joana (modelo simulado) sobre «C-11 segunda do histórico»: imagens recebidas 1."]   // continuidade A-1: a imagem anterior volta, marcada;
  for (const vez of ["recarregar", "recarregar de novo"]) {
    await p.reload(); await p.waitForFunction(() => typeof E !== "undefined" && E.projeto && document.getElementById("txt"), null, { timeout: 20000 });
    await p.waitForFunction((n) => [...document.querySelectorAll("#fio > .m")].filter((x) => x.getBoundingClientRect().height > 0 && /C-11/.test(x.innerText)).length >= n, 4, { timeout: 15000 });
    assert.deepEqual(await visiveis(), esperado, vez);
  }
  assert.ok(await p.locator("#fio .m.c .chip", { hasText: "historico.png" }).count() >= 1, "o anexo aparece na mensagem do histórico");
  await p.click("#btNova"); await p.waitForTimeout(1500);
  assert.deepEqual(await visiveis(), [], "'+ Nova' não traz a conversa anterior de volta");
  assert.deepEqual(erros, []); await ctx.close();
});

test("C-12 CAIXA RETRÁTIL e RASCUNHO (PR 20): texto e anexo sobrevivem a ocultar/mostrar; o rascunho volta ao recarregar; enviar esvazia só depois do registro", { skip: pular }, async () => {
  const { p, ctx, erros } = await pagina();
  await p.setInputFiles("#fArquivo", { name: "rascunho.png", mimeType: "image/png", buffer: printFicticio(3) }); await p.waitForFunction(() => E.pendentes.length >= 1);
  await p.fill("#txt", "C-12 rascunho que não pode sumir"); await p.dispatchEvent("#txt", "input");
  await p.click("#btCaixa"); await p.waitForTimeout(300);
  await p.click("#btCaixa"); await p.waitForTimeout(300);
  assert.equal(await p.inputValue("#txt"), "C-12 rascunho que não pode sumir"); assert.equal(await p.evaluate(() => E.pendentes.length), 1, "o anexo continua depois de ocultar e mostrar");
  await p.reload(); await p.waitForFunction(() => typeof E !== "undefined" && E.projeto && document.getElementById("txt"), null, { timeout: 20000 }); await p.waitForTimeout(800);
  assert.equal(await p.inputValue("#txt"), "C-12 rascunho que não pode sumir", "o rascunho volta ao recarregar");
  await p.evaluate(() => { E.ia = "joana"; }); await p.click("#btEnv");
  await respostaNaTela(p, "«C-12 rascunho");
  assert.equal(await p.inputValue("#txt"), ""); 
  assert.deepEqual(erros, []); await ctx.close();
});

test("C-10 fechamento: nenhuma resposta duplicada, nenhuma mensagem sem resposta, nenhuma falha da função em toda a bateria", { skip: pular }, async () => {
  await new Promise((r) => setTimeout(r, 3000));
  const ex = await Promise.all(execucoes);
  const dup = await q(`select (dados->>'responde_a') m, count(*) n from estudio_joana.eventos where tipo = 'resposta_joana' and dados ? 'responde_a'
                        and protocolo in (select distinct protocolo from estudio_joana.eventos where texto ~ '^C-(0[1-9]|1[12])' or texto = 'Imagem enviada sem texto.') group by 1 having count(*) > 1`);
  assert.deepEqual(dup, []);
  const sem = await q(`select e.protocolo, e.seq, e.texto from estudio_joana.eventos e join estudio_joana.recebimento rc on rc.evento = e.seq
                        where (e.texto ~ '^C-(0[1-9]|1[12])' or e.texto = 'Imagem enviada sem texto.') and e.autor = 'solicitante' and rc.situacao = 'pendente'`);
  assert.deepEqual(sem, [], "mensagem sem resposta");
  const falhas = ex.filter((x) => !x.feito && !/ja_respondida|já respondida|desligada|nenhuma|não cuida/.test(x.motivo || ""));
  registrar("C-10", { execucoes: ex.length, feitas: ex.filter((x) => x.feito).length, falhas: falhas.map((x) => x.motivo) });
  if (process.env.RESULTADO) writeFileSync(process.env.RESULTADO, JSON.stringify(resultado, null, 2));
  assert.deepEqual(falhas, []);
});
