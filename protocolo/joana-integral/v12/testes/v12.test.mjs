// Joana integral v1.2 (prints e imagens) — PG16 local com o estado implantado (v1 + mudanças da Joana) + v1.1 + v1.2.
// Storage e modelo SIMULADOS; imagens FICTÍCIAS geradas aqui (testes/imagens). Nenhuma imagem real, nenhuma chamada paga.
// Uso: node --test v12/testes/v12.test.mjs
import test from "node:test"; import assert from "node:assert/strict";
import { execFileSync } from "node:child_process"; import http from "node:http"; import path from "node:path"; import crypto from "node:crypto";
import { fileURLToPath } from "node:url"; import fs from "node:fs";
import pg from "pg";
import { modeloOpenAI } from "../funcao/nucleo.mjs"; import { atender } from "../funcao/atender.mjs"; import { carregarImagens } from "../funcao/imagens.mjs";
const V12 = path.join(path.dirname(fileURLToPath(import.meta.url)), ".."), RAIZ = path.join(V12, "..");
const psqlArq = (f) => execFileSync(path.join(RAIZ, "pg.sh"), ["psql", "-q", "-f", f], { stdio: "pipe" }).toString();
execFileSync(path.join(RAIZ, "v11/carregar-v11.sh"), { stdio: "ignore" });
psqlArq(path.join(RAIZ, "v11/joana_integral_v1_1_tst.sql"));
const V12SQL = path.join(V12, "joana_integral_v1_2_imagens.sql"); psqlArq(V12SQL);
const cfg = { host: "/tmp/pg-joana", port: 55433, user: "t", database: "postgres" };
const cliente = async (claims) => { const c = new pg.Client(cfg); await c.connect(); for (const [k, v] of Object.entries(claims)) await c.query("select set_config($1, $2, false)", [k, v]); return c; };
const RENATO = "a8900fbb-9838-45cd-9c27-897ccb7837fb", OUTRO = "11111111-2222-3333-4444-555555555555", SEG = "segredo-de-teste";
const adm = await cliente({}), servico = await cliente({ "request.jwt.claims": JSON.stringify({ role: "service_role" }) }), autenticado = await cliente({ "request.jwt.claim.sub": RENATO, "request.jwt.claim.role": "authenticated" });
const q = (c, sql, a = []) => c.query(sql, a).then((r) => r.rows); const um = async (c, sql, a = []) => (await q(c, sql, a))[0];
const rpc = async (fn, args) => fn === "joana_integral_imagens" ? (await um(servico, "select public.joana_integral_imagens($1::jsonb) r", [JSON.stringify(args.p)])).r
  : (await um(servico, `select public.${fn}($1, $2::jsonb) r`, [args.op, JSON.stringify(args.p)])).r;
const sha = (b) => crypto.createHash("sha256").update(b).digest("hex");
const sha256hex = async (t) => sha(t);

// pedidos do TST (Renato) e um de outra pessoa no TST
const PT = "DEM-20261221-IMGAAAAA", PO = "DEM-20261221-IMGBBBBB";
await q(adm, "update joana_memoria.config set valor = 'true' where chave = 'ligada'");
await q(adm, "alter table estudio_joana.eventos enable trigger joana_integral_imediato");
for (const [id, prot, solic] of [[21, PT, RENATO], [22, PO, OUTRO]]) {
  await q(adm, "insert into public.demandas (id, projeto, titulo) values ($1, 'teste', 't')", [id]);
  await q(adm, "insert into estudio_joana.pedidos (protocolo, pedido_id, demanda, projeto, solicitante, solicitante_nome, texto_sha256, canal) values ($1, $2, $3, 'teste', $4, 'X', $5, 'joana')",
    [prot, "ped-" + String(id).padStart(24, "0"), id, solic, "a".repeat(64)]);
}
let nIdem = 500;
// mesma gravação da op 'mensagem' do D4: evento + _gravar_anexos(protocolo, seq do evento, anexos)
const mensagem = async (prot, texto, anexos = []) => {
  const seq = Number((await um(adm, "select estudio_joana._evento($1, 'mensagem_solicitante', 'solicitante', 'Renato', $2, '{}'::jsonb, $3) x", [prot, texto, "mensagem:msg-" + String(++nIdem).padStart(24, "0")])).x.seq);
  await q(adm, "select estudio_joana._gravar_anexos($1, $2, $3::jsonb)", [prot, seq, JSON.stringify(anexos)]);
  return seq;
};
// Storage simulado (caminho → bytes) e imagens fictícias
const IMG = path.join(V12, "testes/imagens"), ler = (f) => new Uint8Array(fs.readFileSync(path.join(IMG, f)));
const p1 = ler("p1.png"), p2 = ler("p2.jpg"), p3 = ler("p3.png");
const storage = new Map(), baixados = [];
const guardar = (solic, bytes) => { storage.set(`teste/${solic}/${sha(bytes)}`, bytes); return sha(bytes); };
const baixar = async (c) => { baixados.push(c); return storage.get(c) || null; };
const variante = (b, k) => new Uint8Array([...b, 0, k]);   // bytes únicos por mensagem (o D4 só vincula a 1ª vez de cada SHA no pedido — ver I-10)
const anexo = (bytes, nome, tipo, origem = "anexo") => ({ sha256: sha(bytes), nome, tipo, tamanho: bytes.length, origem });
// modelo simulado
const pedidos = []; let roteiro = () => [{ type: "response.output_text.delta", delta: "Vi o print." }, { type: "response.completed", response: { usage: { input_tokens: 1500, output_tokens: 20 } } }];
const oai = http.createServer(async (req, res) => { let b = ""; for await (const c of req) b += c; pedidos.push(JSON.parse(b)); res.writeHead(200, { "content-type": "text/event-stream" });
  for (const ev of roteiro()) res.write(`event: ${ev.type}\ndata: ${JSON.stringify(ev)}\n\n`); res.end(); }).listen(0);
const modelo = modeloOpenAI(fetch, "sk-teste", `http://127.0.0.1:${oai.address().port}/v1/responses`);
const dep = { rpc, segredo: SEG, baixar, modelo, sha256hex, agora: () => Date.now() };
const ultimoUser = () => pedidos.at(-1).input.filter((i) => i.role === "user").at(-1);
const partes = () => { const c = ultimoUser().content; return Array.isArray(c) ? c : [{ type: "input_text", text: c }]; };
const imagensNoPedido = () => partes().filter((p) => p.type === "input_image");
const textoNoPedido = () => partes().filter((p) => p.type === "input_text").map((p) => p.text).join("\n");
// ciência do Renato para o TST, no formato que a função do D4 aceita (WebAuthn: desafio = SHA-256 do corpo)
const b64u = (b) => Buffer.from(b).toString("base64url");
async function registrarCiencia() {
  const corpo = "ESTUDIO-CADASTRO/1 ciencia teste anexos_para_joana 2026-12-21T18:00:00Z";
  const cliente = b64u(JSON.stringify({ type: "webauthn.get", challenge: b64u(crypto.createHash("sha256").update(corpo).digest()), origin: "https://rf-sistemas.github.io" }));
  await q(adm, "insert into estudio_joana.ciencias (projeto, escopo, por, texto, corpo, assinatura) values ('teste', 'anexos_para_joana', 'renato.couto', 'ciente (teste local)', $1, $2::jsonb)",
    [corpo, JSON.stringify({ credencial: "credencial-teste", autenticador: "A".repeat(60), cliente, assinatura: "S".repeat(80) })]);
}

test("I-1 sem a ciência do Renato para o TST: nenhum byte sai do Storage; a Joana é avisada de que NÃO recebeu a imagem", async () => {
  guardar(RENATO, p1);
  const s = await mensagem(PT, "o que está errado neste print?", [anexo(p1, "cadastro.png", "image/png")]);
  const r = await atender({ protocolo: PT, seq: s }, dep);
  assert.equal(r.feito, true, r.motivo); assert.equal(r.imagens, 0); assert.deepEqual(baixados, []);
  assert.equal(imagensNoPedido().length, 0); assert.match(textoNoPedido(), /NÃO recebeu essas imagens/);
  assert.match(pedidos.at(-1).instructions, /Nunca descreva o conteúdo de uma imagem que você não recebeu/);
});
test("I-2 com ciência: PNG e JPG da MESMA mensagem vão ao modelo como data URL (nada de link), detalhe alto, na mensagem certa", async () => {
  await registrarCiencia(); const a1 = variante(p1, 2), a2 = variante(p2, 2); guardar(RENATO, a1); guardar(RENATO, a2);
  const sAnt = await mensagem(PT, "mensagem anterior com print", [anexo(variante(p3, 2), "antigo.png", "image/png")]);   // outro seq: não vai
  const s = await mensagem(PT, "veja os dois prints marcados", [anexo(a1, "cadastro2.png", "image/png", "imagem_marcada"), anexo(a2, "relatorio.jpg", "image/jpeg")]);
  const n0 = baixados.length, r = await atender({ protocolo: PT, seq: s }, dep);
  assert.equal(r.feito, true, r.motivo); assert.equal(r.imagens, 2);
  const im = imagensNoPedido();
  assert.deepEqual(im.map((x) => x.image_url.slice(0, 23)), ["data:image/png;base64,i", "data:image/jpeg;base64,"]);
  assert.deepEqual(im.map((x) => x.detail), ["high", "high"]);
  assert.equal(Buffer.from(im[1].image_url.split(",")[1], "base64").equals(Buffer.from(a2)), true);
  assert.match(textoNoPedido(), /veja os dois prints marcados/); assert.match(textoNoPedido(), /marcada pelo Renato no Estúdio/);
  assert.doesNotMatch(textoNoPedido(), /⟦imagens/);
  assert.deepEqual(baixados.slice(n0).sort(), [`teste/${RENATO}/${sha(a1)}`, `teste/${RENATO}/${sha(a2)}`].sort());
  assert.equal(pedidos.at(-1).store, false); assert.match(pedidos.at(-1).instructions, /círculos, setas/);
  // a mensagem anterior continua só texto no histórico (o print antigo não é reenviado)
  const anteriores = pedidos.at(-1).input.filter((i) => i.role === "user").slice(0, -1);
  assert.ok(anteriores.every((i) => typeof i.content === "string")); assert.ok(anteriores.some((i) => i.content.includes("mensagem anterior com print")));
  void sAnt;
});
test("I-3 vínculo: imagem de OUTRO pedido ou de outra pessoa nunca entra; o caminho é sempre projeto/solicitante do pedido", async () => {
  guardar(OUTRO, p3);
  const so = await mensagem(PO, "print do outro solicitante", [anexo(p3, "dele.png", "image/png")]);
  const info = await rpc("joana_integral_imagens", { p: { protocolo: PO, seq: so, segredo: SEG } });
  assert.equal(info.anexos[0].caminho, `teste/${OUTRO}/${sha(p3)}`);
  // pedir as imagens da mensagem do outro pedido usando o seq dele no MEU protocolo: não acha
  assert.equal((await rpc("joana_integral_imagens", { p: { protocolo: PT, seq: so, segredo: SEG } })).status, 404);
  // seq de uma resposta da Joana (não é mensagem do solicitante): 404
  const resp = Number((await um(adm, "select max(seq) s from estudio_joana.eventos where protocolo = $1 and tipo = 'resposta_joana'", [PT])).s);
  assert.equal((await rpc("joana_integral_imagens", { p: { protocolo: PT, seq: resp, segredo: SEG } })).status, 404);
  // evento do tipo mensagem mas gravado por outro autor (sistema): não é mensagem do solicitante → 404
  const sx = Number((await um(adm, "select estudio_joana._evento($1, 'mensagem_solicitante', 'sistema', 'sistema', 'texto do sistema', '{}'::jsonb, 'mensagem:sis-000000000000000000000001') x", [PT])).x.seq);
  await q(adm, "select estudio_joana._gravar_anexos($1, $2, $3::jsonb)", [PT, sx, JSON.stringify([anexo(variante(p3, 33), "sis.png", "image/png")])]);
  assert.equal((await rpc("joana_integral_imagens", { p: { protocolo: PT, seq: sx, segredo: SEG } })).status, 404);
  // sem o segredo do Vault ou sem papel de serviço: 403
  assert.equal((await rpc("joana_integral_imagens", { p: { protocolo: PT, seq: so, segredo: "x" } })).status, 403);
  assert.equal((await um(autenticado, "select public.joana_integral_imagens($1::jsonb) r", [JSON.stringify({ protocolo: PO, seq: so, segredo: SEG })])).r.status, 403);
  assert.deepEqual(await um(adm, "select has_function_privilege('authenticated', 'public.joana_integral_imagens(jsonb)', 'execute') a, has_function_privilege('anon', 'public.joana_integral_imagens(jsonb)', 'execute') b"), { a: false, b: false });
});
test("I-4 bytes que não conferem com o SHA-256 registrado, arquivo ausente, PDF e GIF: nada disso vai ao modelo, e cada um vira nota explícita", async () => {
  const orig = variante(p3, 4), falso = new Uint8Array([...orig, 0]); const shaReg = sha(orig);
  storage.set(`teste/${RENATO}/${shaReg}`, falso);                                        // o arquivo no Storage foi trocado
  const pdf = new TextEncoder().encode("%PDF-1.4 ficticio"), gif = new TextEncoder().encode("GIF89a ficticio");
  const s = await mensagem(PT, "vários anexos", [anexo(orig, "erro.png", "image/png"), anexo(new Uint8Array([9, 9, 9]), "sumiu.png", "image/png"),
    anexo(pdf, "nota.pdf", "application/pdf"), { ...anexo(gif, "anim.gif", "image/gif") }]);
  const r = await atender({ protocolo: PT, seq: s }, dep);
  assert.equal(r.feito, true); assert.equal(r.imagens, 0); assert.equal(imagensNoPedido().length, 0);
  const t = textoNoPedido();
  for (const re of [/"erro\.png" não confere/, /"sumiu\.png" não pôde ser aberta/, /"nota\.pdf" \(application\/pdf\) não é imagem/, /"anim\.gif" \(image\/gif\) é de um formato que não abro/]) assert.match(t, re);
});
test("I-5 mais de 4 imagens na mensagem: vão 4, as outras são citadas (limite de velocidade e custo)", async () => {
  const imgs = []; for (let i = 0; i < 6; i++) { const b = new Uint8Array([...p3, 0xff, 0xd9, i]); guardar(RENATO, b); imgs.push(anexo(b, `print${i}.png`, "image/png")); }
  const s = await mensagem(PT, "seis prints", imgs);
  const r = await atender({ protocolo: PT, seq: s }, dep);
  assert.equal(r.imagens, 4); assert.equal(imagensNoPedido().length, 4); assert.equal((textoNoPedido().match(/passou do limite de 4/g) || []).length, 2);
});
test("I-6 arquivo ainda subindo: espera curta (3 × 300 ms) e lê; sem ele, nota", async () => {
  const b = new Uint8Array([...p1, 1]); const s = await mensagem(PT, "acabei de mandar", [anexo(b, "lento.png", "image/png")]);
  setTimeout(() => guardar(RENATO, b), 350);
  const r = await atender({ protocolo: PT, seq: s }, dep);
  assert.equal(r.imagens, 1); assert.ok(r.ms_imagens >= 300 && r.ms_imagens < 1200, String(r.ms_imagens));
});
test("I-7 velocidade: preparar 3 prints (inclusive um de 838 KB, como o real do TST) custa poucos ms; mensagem sem imagem não muda nada", async () => {
  const grande = new Uint8Array(838010); crypto.randomFillSync(grande); grande[0] = 0xff; grande[1] = 0xd8;
  guardar(RENATO, grande);
  const b1 = variante(p1, 7), b2 = variante(p2, 7); guardar(RENATO, b1); guardar(RENATO, b2);
  const s = await mensagem(PT, "três prints", [anexo(b1, "a.png", "image/png"), anexo(b2, "b.jpg", "image/jpeg"), anexo(grande, "grande.jpg", "image/jpeg")]);
  const vezes = []; for (let i = 0; i < 5; i++) { const c = await carregarImagens({ protocolo: PT, seq: s }, dep); vezes.push(c.ms); assert.equal(c.enviadas, 3); }
  const med = vezes.sort((a, b) => a - b)[2]; console.log("# I-7 preparo de 3 prints (mediana, ms) " + med);
  assert.ok(med < 150, String(med));
  const s2 = await mensagem(PT, "só texto"), n = pedidos.length;
  const r = await atender({ protocolo: PT, seq: s2 }, dep);
  assert.equal(r.imagens, 0); assert.equal(pedidos.length, n + 1); assert.equal(typeof ultimoUser().content, "string");
  assert.doesNotMatch(pedidos.at(-1).instructions, /IMAGENS:/);   // sem imagem: o pedido ao modelo é o mesmo da v1.1
});
test("I-8 custo: os tokens da imagem entram no uso e no teto total; resposta continua UMA só por mensagem", async () => {
  roteiro = () => [{ type: "response.output_text.delta", delta: "Vi." }, { type: "response.completed", response: { usage: { input_tokens: 2400, output_tokens: 40 } } }];
  const c8 = variante(p1, 8); guardar(RENATO, c8); const s = await mensagem(PT, "custo do print", [anexo(c8, "c.png", "image/png")]);
  await Promise.all([atender({ protocolo: PT, seq: s }, dep), atender({ protocolo: PT, seq: s }, dep)]);
  assert.equal((await q(adm, "select 1 from estudio_joana.eventos where protocolo = $1 and seq > $2 and tipo = 'resposta_joana'", [PT, s])).length, 1);
  const u = await um(adm, "select tokens_entrada, custo_usd from joana_memoria.uso where protocolo = $1 and seq_origem = $2", [PT, s]);
  assert.equal(u.tokens_entrada, 2400); assert.equal(Number(u.custo_usd), 0.00053);   // 2400 × 0,20 + 40 × 1,25 por milhão
});
test("I-9 volta: sem a função de imagens, a v1.2 responde exatamente como a v1.1 (só texto, sem regras nem notas de imagem)", async () => {
  psqlArq(path.join(V12, "joana_integral_v1_2_imagens_volta.sql"));
  roteiro = () => [{ type: "response.output_text.delta", delta: "Só texto." }, { type: "response.completed", response: { usage: { input_tokens: 300, output_tokens: 3 } } }];
  const c9 = variante(p2, 9); guardar(RENATO, c9); const s = await mensagem(PT, "depois da volta", [anexo(c9, "v.jpg", "image/jpeg")]);
  const r = await atender({ protocolo: PT, seq: s }, dep);
  assert.equal(r.feito, true); assert.equal(r.imagens, 0); assert.equal(typeof ultimoUser().content, "string"); assert.doesNotMatch(pedidos.at(-1).instructions, /IMAGENS:/); assert.ok(r.erro_imagens);
  psqlArq(V12SQL);
});
test("I-10 IMPEDIMENTO D4 (evidência): o MESMO print reenviado em outra mensagem do mesmo pedido não fica vinculado à mensagem nova", async () => {
  const b = variante(p1, 10); guardar(RENATO, b);
  const s1 = await mensagem(PT, "primeira vez", [anexo(b, "x.png", "image/png")]);
  const s2 = await mensagem(PT, "de novo o mesmo print, agora olhe o círculo", [anexo(b, "x-de-novo.png", "image/png")]);
  const linhas = await q(adm, "select seq_evento, nome from estudio_joana.anexos where protocolo = $1 and sha256 = $2", [PT, sha(b)]);
  assert.deepEqual(linhas.map((l) => [Number(l.seq_evento), l.nome]), [[s1, "x.png"]]);   // PK (protocolo, sha256) + on conflict do nothing
  const c = await carregarImagens({ protocolo: PT, seq: s2 }, dep);
  assert.equal(c.enviadas, 0); assert.deepEqual(c.notas, []);   // a v1.2 não tem como saber que havia imagem: correção é do D4 (vínculo por mensagem)
});
test.after(async () => { for (const c of [adm, servico, autenticado]) await c.end(); oai.close(); execFileSync(path.join(RAIZ, "pg.sh"), ["down"], { stdio: "ignore" }); });
