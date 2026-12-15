// v5.11 (A9): a ponte anexa o token da SESSÃO só em pedido cifrado, um token por ordem, guardado na pasta da sessão (600).
// Usa chaves DESCARTÁVEIS geradas aqui (PONTE_CHAVES), nunca as do agente.
import { test } from "node:test";
import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import fs from "node:fs"; import os from "node:os"; import path from "node:path"; import crypto from "node:crypto";
import { canon } from "../cripto.mjs";

const AGENTE = path.join(import.meta.dirname, "..", "agente.mjs");
function preparar(comChave) {
  const chaves = fs.mkdtempSync(path.join(os.tmpdir(), "chaves-")), ponte = fs.mkdtempSync(path.join(os.tmpdir(), "ponte-"));
  const { privateKey } = crypto.generateKeyPairSync("ed25519");
  fs.writeFileSync(path.join(chaves, "assinatura.pem"), privateKey.export({ type: "pkcs8", format: "pem" }), { mode: 0o600 });
  fs.mkdirSync(path.join(ponte, "ponte", "pedidos"), { recursive: true });
  const k = crypto.randomBytes(32);
  if (comChave) fs.writeFileSync(path.join(chaves, "pedido.key"), k.toString("base64") + "\n", { mode: 0o600 });
  return { chaves, ponte, k };
}
function pedir(ctx, corpo) {
  const saida = execFileSync(process.execPath, [AGENTE, "pedir", ctx.ponte, "dev1-rotina", JSON.stringify(corpo)], { env: { ...process.env, PONTE_CHAVES: ctx.chaves } }).toString().trim();
  const p = JSON.parse(fs.readFileSync(saida.split("\n").pop(), "utf8"));
  if (!p.cifra) return { p, corpo: p };
  const d = crypto.createDecipheriv("aes-256-gcm", ctx.k, Buffer.from(p.cifra.iv, "base64"));
  d.setAAD(Buffer.from(canon({ v: p.v, id: p.id, agente: p.agente, em: p.em }))); d.setAuthTag(Buffer.from(p.cifra.tag, "base64"));
  return { p, corpo: JSON.parse(Buffer.concat([d.update(Buffer.from(p.cifra.dados, "base64")), d.final()]).toString()) };
}

test("A9 ponte: fase cifrada leva o token da sessão; o mesmo token por ordem; outra ordem, outro token; nada em claro", () => {
  const ctx = preparar(true);
  const a = pedir(ctx, { acao: "fase", codigo: "ORD-20261215-TESTE001", fase: "recebida" });
  assert.match(a.corpo.token, /^[0-9a-f]{64}$/);
  assert.ok(!JSON.stringify(a.p).includes(a.corpo.token), "o arquivo do pedido não tem o token em claro");
  const arq = path.join(ctx.chaves, "token-ORD-20261215-TESTE001");
  assert.equal(fs.statSync(arq).mode & 0o777, 0o600);
  assert.equal(pedir(ctx, { acao: "fase", codigo: "ORD-20261215-TESTE001", fase: "execucao" }).corpo.token, a.corpo.token);
  assert.equal(pedir(ctx, { acao: "sinal", codigo: "ORD-20261215-TESTE001" }).corpo.token, a.corpo.token);
  assert.notEqual(pedir(ctx, { acao: "fase", codigo: "ORD-20261215-TESTE002", fase: "recebida" }).corpo.token, a.corpo.token);
  assert.equal(pedir(ctx, { acao: "ordens" }).corpo.token, undefined, "outras ações não levam token");
});

test("A9 ponte: sem pedido.key (pedido em claro) o token não é anexado", () => {
  const ctx = preparar(false);
  const a = pedir(ctx, { acao: "fase", codigo: "ORD-20261215-TESTE001", fase: "recebida" });
  assert.equal(a.p.cifra, undefined); assert.equal(a.corpo.token, undefined);
  assert.ok(!fs.existsSync(path.join(ctx.chaves, "token-ORD-20261215-TESTE001")));
});
