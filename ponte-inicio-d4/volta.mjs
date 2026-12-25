// node ponte-inicio-d4/volta.mjs <base> — prova a volta: (1) reverter devolve os arquivos exatos da base; (2) rotina nova com a ponte ANTIGA:
// "iniciar" é recusado sem chamar a Central e "chave_pedido" segue funcionando (o caminho antigo escrito na rotina). Só pasta temporária.
import fs from "node:fs"; import os from "node:os"; import path from "node:path"; import crypto from "node:crypto"; import assert from "node:assert/strict"; import { execFileSync, spawnSync } from "node:child_process";
const RAIZ = path.resolve(path.dirname(new URL(import.meta.url).pathname), ".."), BASE = process.argv[2], T = fs.mkdtempSync(path.join(os.tmpdir(), "volta-")), git = (d, ...a) => execFileSync("git", ["-C", d, ...a], { encoding: "utf8" }).trim();
const W = path.join(T, "w"); git(RAIZ, "worktree", "add", "-q", "--detach", W, "HEAD");
try {
  git(W, "-c", "user.name=teste", "-c", "user.email=teste@invalido", "revert", "--no-edit", `${BASE}..HEAD`);
  assert.equal(git(W, "rev-parse", "HEAD^{tree}"), git(RAIZ, "rev-parse", `${BASE}^{tree}`)); console.log("ok 1 - reverter devolve a árvore exata da base " + BASE);
  const COD = path.join(T, "cod"), D = path.join(T, "dados"), CH = path.join(T, "ch"); fs.mkdirSync(path.join(D, "ponte/pedidos"), { recursive: true }); fs.mkdirSync(CH);
  fs.cpSync(path.join(W, "ponte/v2"), COD, { recursive: true });   // ponte ANTIGA
  const a = crypto.generateKeyPairSync("ed25519"), c = crypto.generateKeyPairSync("x25519"), pub = (k) => k.publicKey.export({ type: "spki", format: "pem" }), priv = (k) => k.privateKey.export({ type: "pkcs8", format: "pem" });
  fs.writeFileSync(path.join(COD, "chaves/dev1-rotina.json"), JSON.stringify({ agente: "dev1-claude", assinatura_ed25519: pub(a), cifra_x25519: pub(c), segredos: "PTS_DEV1", pedido_cifrado_obrigatorio: true, ativa: true }));
  fs.writeFileSync(path.join(CH, "assinatura.pem"), priv(a)); fs.writeFileSync(path.join(CH, "cifra.pem"), priv(c));
  const env = { PATH: process.env.PATH, PONTE_CHAVES: CH, CLAUDE_CODE_SESSION_ID: "cse_019f95wBKAubPgZJF7N61DPF", PTS_DEV1_TOKEN: "t", PTS_DEV1_HMAC: "h", PTS_URL: "http://127.0.0.1:9" };
  const pedir = (o) => path.basename(execFileSync(process.execPath, [path.join(RAIZ, "ponte/v2/agente.mjs"), "pedir", D, "dev1-rotina", JSON.stringify(o)], { env, encoding: "utf8" }).trim());   // agente NOVO
  const i = pedir({ acao: "iniciar" }), k = pedir({ acao: "chave_pedido" }); const r = spawnSync(process.execPath, [path.join(COD, "executar.mjs"), D], { env, encoding: "utf8" }); assert.equal(r.status, 0, r.stderr);
  const ler = (n) => JSON.parse(fs.readFileSync(path.join(D, "ponte/respostas", n), "utf8"));
  assert.equal(ler(i).situacao, "recusado"); assert.equal(ler(k).situacao, "ok"); console.log("ok 2 - ponte antiga recusa 'iniciar' (" + ler(i).motivo + ") e responde 'chave_pedido'");
} finally { git(RAIZ, "worktree", "remove", "--force", W); fs.rmSync(T, { recursive: true, force: true }); }
