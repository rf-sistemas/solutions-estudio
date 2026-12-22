// D4 · Demanda nº 20 · 3ª missão — apoio dos testes, SEM banco.
import { createECDH, createHash, createPrivateKey, createPublicKey, generateKeyPairSync, sign } from "node:crypto";
// ---- passkey FICTÍCIA de teste (WebAuthn ES256, mesmo formato que custodia/ordens-core.mjs conferirPasskey confere) ----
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

// ---- B-1 (v4): corpos ESTUDIO-CADASTRO/1 assinados (cadastro individual e ciência) ----
export const corpoAcesso = (projeto, pessoa, papel, em = new Date().toISOString()) => `ESTUDIO-CADASTRO/1 acesso ${projeto} ${pessoa} ${papel} ${em}`;
export const corpoCiencia = (projeto, em = new Date().toISOString()) => `ESTUDIO-CADASTRO/1 ciencia ${projeto} anexos_para_joana ${em}`;
/** parâmetros de public.estudio_joana('autorizar_acesso') com a passkey (de teste) */
export function pAcesso(projeto, pessoa, papel, { em = new Date().toISOString(), assinar = assinarPasskey, humano = "renato.couto" } = {}) {
  const corpo = corpoAcesso(projeto, pessoa, papel, em);
  return { humano, projeto, pessoa, papel, em, corpo, assinatura: assinar(corpo) };
}
export const corpoRevisor = (projeto, pessoa, em = new Date().toISOString()) => `ESTUDIO-CADASTRO/1 revisor ${projeto} ${pessoa} ${em}`;
/** v5 · C-2: parâmetros de public.estudio_joana('incluir_revisor') com a passkey (de teste) */
export function pRevisor(projeto, pessoa, { em = new Date().toISOString(), assinar = assinarPasskey, humano = "renato.couto" } = {}) {
  const corpo = corpoRevisor(projeto, pessoa, em);
  return { humano, projeto, pessoa, em, corpo, assinatura: assinar(corpo) };
}
export function pCiencia(projeto, { em = new Date().toISOString(), assinar = assinarPasskey, humano = "renato.couto" } = {}) {
  const corpo = corpoCiencia(projeto, em);
  return { humano, projeto, em, corpo, assinatura: assinar(corpo) };
}
