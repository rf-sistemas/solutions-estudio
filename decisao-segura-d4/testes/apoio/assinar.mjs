// D4 · passkey FICTÍCIA de laboratório (cópia de joana-estudio-d4/testes/apoio/assinar.mjs @e93ad12).
import { createECDH, createHash, createPrivateKey, createPublicKey, generateKeyPairSync, sign } from "node:crypto";
const b64u = (b) => Buffer.from(b).toString("base64url");
// v4 (B-1): a chave de teste é DETERMINÍSTICA (derivada de uma frase pública, fictícia, sem valor em lugar nenhum), para que o cadastro
// fictício assinado pelo gerador (apoio/acessos-ficticios.mjs, em outro processo) seja conferido pela rota nos testes.
const parTeste = (() => {
  const d = createHash("sha256").update("D4 · Demanda 20 · passkey FICTÍCIA de laboratório (sem valor real)").digest();
  const e = createECDH("prime256v1"); e.setPrivateKey(d); const pub = e.getPublicKey();
  const jwk = { kty: "EC", crv: "P-256", x: b64u(pub.subarray(1, 33)), y: b64u(pub.subarray(33)) };
  return { privateKey: createPrivateKey({ key: { ...jwk, d: b64u(d) }, format: "jwk" }), publicKey: createPublicKey({ key: jwk, format: "jwk" }) };
})();
export const CHAVE_TESTE = Object.freeze({ credencial: "credencial-de-teste-d4", spki: b64u(parTeste.publicKey.export({ type: "spki", format: "der" })),
  rp: "rf-sistemas.github.io", origem: "https://rf-sistemas.github.io" });
/** assinatura WebAuthn (navigator.credentials.get) simulada sobre `corpo`: desafio = SHA-256(corpo); assina autenticador ‖ SHA-256(cliente) */
export function assinarPasskey(corpo, { chave = parTeste.privateKey, credencial = CHAVE_TESTE.credencial, origem = CHAVE_TESTE.origem, flags = 0x05 } = {}) {
  const cliente = Buffer.from(JSON.stringify({ type: "webauthn.get", challenge: b64u(createHash("sha256").update(corpo).digest()), origin: origem, crossOrigin: false }));
  const aut = Buffer.concat([createHash("sha256").update(CHAVE_TESTE.rp).digest(), Buffer.from([flags, 0, 0, 0, 1])]);
  const assinatura = sign("sha256", Buffer.concat([aut, createHash("sha256").update(cliente).digest()]), { key: chave, dsaEncoding: "der" });
  return { credencial, autenticador: b64u(aut), cliente: b64u(cliente), assinatura: b64u(assinatura) };
}
export const outraChave = () => generateKeyPairSync("ec", { namedCurve: "P-256" }).privateKey;
