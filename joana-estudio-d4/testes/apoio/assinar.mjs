// D4 · Demanda nº 20 · 3ª missão — apoio dos testes, SEM banco.
import { createHash, generateKeyPairSync, sign } from "node:crypto";
// ---- passkey FICTÍCIA de teste (WebAuthn ES256, mesmo formato que custodia/ordens-core.mjs conferirPasskey confere) ----
const b64u = (b) => Buffer.from(b).toString("base64url");
const parTeste = generateKeyPairSync("ec", { namedCurve: "P-256" });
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
