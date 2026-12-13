// Ponte dos agentes v2 (OD 016) — criptografia comum ao executor (código fixo no main) e à ferramenta do agente.
// Assinatura do pedido: Ed25519 sobre o canônico do pedido sem o campo "assinatura" (chave privada só na sessão do agente).
// Resposta cifrada para o agente: X25519 efêmero + HKDF-SHA256 + AES-256-GCM ("PONTE/1"). O repositório público só vê cifra.
import crypto from "node:crypto";

export const canon = (v) => v === null || typeof v !== "object" ? JSON.stringify(v) : Array.isArray(v) ? "[" + v.map(canon).join(",") + "]"
  : "{" + Object.keys(v).filter((k) => v[k] !== undefined).sort().map((k) => JSON.stringify(k) + ":" + canon(v[k])).join(",") + "}";

const semAssinatura = (p) => { const { assinatura, ...resto } = p; return resto; };
export function assinarPedido(pedido, chavePrivadaPem) {
  const corpo = semAssinatura(pedido);
  return { ...corpo, assinatura: crypto.sign(null, Buffer.from(canon(corpo)), chavePrivadaPem).toString("base64") };
}
export function conferirPedido(pedido, chavePublicaPem) {
  if (typeof pedido?.assinatura !== "string" || !/^[A-Za-z0-9+/=]{80,100}$/.test(pedido.assinatura)) return false;
  try { return crypto.verify(null, Buffer.from(canon(semAssinatura(pedido))), chavePublicaPem, Buffer.from(pedido.assinatura, "base64")); }
  catch { return false; }
}

function chaveSimetrica(compartilhado, efemeraDer) {
  return Buffer.from(crypto.hkdfSync("sha256", compartilhado, efemeraDer, Buffer.from("PONTE/1"), 32));
}
export function cifrar(objeto, destinoPublicaPem) {
  const ef = crypto.generateKeyPairSync("x25519");
  const efDer = ef.publicKey.export({ type: "spki", format: "der" });
  const k = chaveSimetrica(crypto.diffieHellman({ privateKey: ef.privateKey, publicKey: crypto.createPublicKey(destinoPublicaPem) }), efDer);
  const iv = crypto.randomBytes(12), c = crypto.createCipheriv("aes-256-gcm", k, iv);
  const dados = Buffer.concat([c.update(Buffer.from(JSON.stringify(objeto))), c.final()]);
  return { alg: "PONTE/1 X25519-HKDF-SHA256-AES256GCM", efemera: efDer.toString("base64"), iv: iv.toString("base64"), tag: c.getAuthTag().toString("base64"), dados: dados.toString("base64") };
}
export function decifrar(cifra, minhaPrivadaPem) {
  const efDer = Buffer.from(cifra.efemera, "base64");
  const k = chaveSimetrica(crypto.diffieHellman({ privateKey: crypto.createPrivateKey(minhaPrivadaPem), publicKey: crypto.createPublicKey({ key: efDer, format: "der", type: "spki" }) }), efDer);
  const d = crypto.createDecipheriv("aes-256-gcm", k, Buffer.from(cifra.iv, "base64"));
  d.setAuthTag(Buffer.from(cifra.tag, "base64"));
  return JSON.parse(Buffer.concat([d.update(Buffer.from(cifra.dados, "base64")), d.final()]).toString());
}
