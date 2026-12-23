// PIL-04 · laboratório: chaves, ordens e Central FICTÍCIAS, geradas na hora. Nenhum segredo real, nenhuma rede externa.
import fs from "node:fs"; import os from "node:os"; import path from "node:path"; import http from "node:http"; import crypto from "node:crypto"; import { spawn } from "node:child_process";
export const RAIZ = process.env.RAIZ || path.resolve(path.dirname(new URL(import.meta.url).pathname), "../../..");
export const SESSAO = "00000000-1111-4222-8333-444444444444", AG = "teste-rotina", DONO = "dev1-claude";
const sha = (b) => crypto.createHash("sha256").update(b).digest();
const pub = (k) => k.publicKey.export({ type: "spki", format: "pem" }), priv = (k) => k.privateKey.export({ type: "pkcs8", format: "pem" });
export async function lab({ rapida = true, obrigatorio = true } = {}) {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), "pil04-")), cod = path.join(dir, "codigo"), dados = path.join(dir, "dados"), chaves = path.join(dir, "chaves");
  fs.cpSync(path.join(RAIZ, "ponte/v2"), path.join(cod, "ponte/v2"), { recursive: true });
  fs.mkdirSync(path.join(cod, "custodia")); fs.copyFileSync(path.join(RAIZ, "custodia/ordens-core.mjs"), path.join(cod, "custodia/ordens-core.mjs"));
  fs.mkdirSync(path.join(cod, "docs/acionamento"), { recursive: true }); fs.writeFileSync(path.join(cod, "docs/acionamento/dev1-rotina.md"), "teste\n");
  for (const d of ["pedidos", "respostas"]) fs.mkdirSync(path.join(dados, "ponte", d), { recursive: true }); fs.mkdirSync(chaves);
  const K = await import(path.join(cod, "custodia/ordens-core.mjs"));
  // passkey fictícia (WebAuthn ES256) autoriza a delegação fictícia
  const pk = crypto.generateKeyPairSync("ec", { namedCurve: "P-256" }), joana = crypto.generateKeyPairSync("ed25519"), ass = crypto.generateKeyPairSync("ed25519"), cif = crypto.generateKeyPairSync("x25519");
  const chave = { credencial: "cred-teste", spki: K.b64u.enc(pk.publicKey.export({ type: "spki", format: "der" })), rp: "rf-sistemas.github.io", origem: "https://rf-sistemas.github.io" };
  const arq = { versao: "PTS-CHAVES/1", chaves: [{ emissor: "joana", chave_id: "t1", tipo: "agente", publica_b64url: K.b64u.enc(joana.publicKey.export({ type: "spki", format: "der" }).subarray(-32)), valida_ate: "2099-01-01T00:00:00Z" }],
    delegacoes: { joana: { classes: ["hml_baixo_risco"], validade_max_horas: 48, para: [DONO, "desenvolvedor-3"], tipos: ["executar", "informar"] } } };
  const cliente = Buffer.from(JSON.stringify({ type: "webauthn.get", origin: chave.origem, challenge: K.b64u.enc(sha(K.corpoAutorizacao(arq))) }));
  const aut = Buffer.concat([sha(chave.rp), Buffer.from([5, 0, 0, 0, 1])]);
  arq.autorizacao = { credencial: chave.credencial, cliente: K.b64u.enc(cliente), autenticador: K.b64u.enc(aut), assinatura: K.b64u.enc(crypto.sign("sha256", Buffer.concat([aut, sha(cliente)]), pk.privateKey)) };
  fs.writeFileSync(path.join(cod, "custodia/renato-passkey.json"), JSON.stringify(chave)); fs.writeFileSync(path.join(cod, "custodia/chaves-ordens.json"), JSON.stringify(arq));
  const der = (k) => k.publicKey.export({ type: "spki", format: "der" });
  fs.writeFileSync(path.join(cod, `ponte/v2/chaves/${AG}.json`), JSON.stringify({ agente: DONO, assinatura_ed25519: pub(ass), cifra_x25519: pub(cif), segredos: "PTS_TESTE", ativa: true, pedido_cifrado_obrigatorio: obrigatorio,
    impressao: crypto.createHash("sha256").update(Buffer.concat([der(ass), der(cif)])).digest("hex").slice(0, 32), ...(rapida ? { recepcao_rapida: true } : {}) }));
  fs.writeFileSync(path.join(chaves, "assinatura.pem"), priv(ass)); fs.writeFileSync(path.join(chaves, "cifra.pem"), priv(cif));
  // Central fictícia: mesmas transições de pts_hml._fase (v5.10), inclusive a FALTA de idempotência
  const banco = [], posts = []; const c = { banco, posts, recusar: {}, atraso: 0 };
  const srv = http.createServer((q, r) => { let b = ""; q.on("data", (x) => b += x); q.on("end", () => setTimeout(() => {
    const sai = (s, d) => { r.writeHead(s, { "Content-Type": "application/json" }); r.end(JSON.stringify(d)); };
    if (q.headers.authorization !== "Bearer token-ficticio") return sai(401, { erro: "token" });
    if (c.fora) return sai(503, { erro: "fora do ar" });
    if (q.method === "GET" && q.url === "/pts/v1/ordens") return sai(200, { ordens: banco });
    const m = q.url.match(/^\/pts\/v1\/ordens\/([^/]+)\/fase$/), f = m && JSON.parse(b); if (!m) return sai(404, {});
    if (c.recusar[f.fase]) return sai(c.recusar[f.fase], { erro: "recusado" });
    const o = banco.find((x) => x.codigo === m[1]); if (!o) return sai(404, {});
    posts.push({ codigo: m[1], ...f, em: new Date().toISOString() });
    o.estado = { recebida: "recebida", sessao_iniciada: "recebida", execucao: "em_execucao", conclusao: "concluida", impedimento: "impedida" }[f.fase]; sai(201, { codigo: m[1], status: 201 });
  }, c.atraso)); });
  await new Promise((ok) => srv.listen(0, "127.0.0.1", ok));
  const roda = (cmd, args, env = {}, cwd = cod) => new Promise((ok) => { const p = spawn(cmd, args, { cwd, env: { PATH: process.env.PATH, HOME: dir, PONTE_CHAVES: chaves, CLAUDE_CODE_SESSION_ID: SESSAO, ...env } }); let s = "", e = ""; p.stdout.on("data", (x) => s += x); p.stderr.on("data", (x) => e += x); p.on("close", (rc) => ok({ rc, s, e })); });
  const ENV = { PTS_URL: `http://127.0.0.1:${srv.address().port}`, PTS_TESTE_TOKEN: "token-ficticio", PTS_TESTE_HMAC: "hmac-ficticio", EXECUCAO_URL: "https://exemplo.invalid/execucao/1" };
  const agente = (...a) => roda("node", ["ponte/v2/agente.mjs", ...a]);
  const nova = async (o = {}, { estado = "acionada", adulterar } = {}) => {
    const agora = Date.now(), iso = (t) => new Date(t).toISOString().slice(0, 19) + "Z";
    const ord = { versao: "ORD/1", ordem_id: K.novoIdOrdem(), emissor: "joana", chave_id: "t1", classe: "hml_baixo_risco", tarefa: "TSK-20990101-TESTE0", texto: "ordem fictícia", emitida_em: iso(agora - 60e3), expira_em: iso(agora + 3600e3), para: DONO, tipo: "informar", ...o };
    const assinatura = K.b64u.enc(crypto.sign(null, Buffer.from(K.canonicoOrdem(ord)), joana.privateKey)); if (adulterar) adulterar(ord);
    const x = { codigo: ord.ordem_id, ord, assinatura, estado, tarefa: ord.tarefa, tipo: ord.tipo }; banco.push(x); return x; };
  const pedir = async (codigo) => { const r = await agente("receber", dados, AG, ...(codigo ? [codigo] : [])); if (r.rc) throw new Error(r.e); return path.basename(r.s.trim(), ".json"); };
  const executor = (env = {}, d = dados) => roda("node", ["ponte/v2/executar.mjs", d], { ...ENV, ...env });
  const abrir = async (id) => { const r = await agente("abrir-recepcao", path.join(dados, "ponte/respostas", id + ".json"), AG); let j; try { j = JSON.parse(r.s); } catch { throw new Error(r.s + r.e); } return { rc: r.rc, ...j }; };
  const bruta = (id) => JSON.parse(fs.readFileSync(path.join(dados, "ponte/respostas", id + ".json"), "utf8"));
  return { ...c, c, dir, cod, dados, chaves, K, ENV, assPriv: priv(ass), cifPub: pub(cif), roda, agente, nova, pedir, executor, abrir, bruta, fim: () => { srv.closeAllConnections?.(); srv.close(); fs.rmSync(dir, { recursive: true, force: true }); } };
}
