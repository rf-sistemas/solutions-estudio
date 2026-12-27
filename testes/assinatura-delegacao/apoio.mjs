// apoio dos testes de navegador: serve o ramo em https://rf-sistemas.github.io (interceptado, nada sai da máquina) e cria uma passkey VIRTUAL no Chromium
import { createHash, createECDH, createPrivateKey, createPublicKey } from "node:crypto"; import { readFile } from "node:fs/promises"; import path from "node:path"; import { fileURLToPath, pathToFileURL } from "node:url";
const pw = process.env.PLAYWRIGHT || "/opt/node-tools/node_modules/playwright/index.mjs"; export const { chromium } = await import(pw.startsWith("/") ? pathToFileURL(pw).href : pw);
const R = fileURLToPath(new URL("../../", import.meta.url)), T = { ".html": "text/html", ".css": "text/css", ".mjs": "text/javascript", ".png": "image/png" }; export const O = "https://rf-sistemas.github.io";
/** par P-256 FICTÍCIO, derivado de uma frase pública */
export function chaveVirtual(frase) { const d = createHash("sha256").update(frase).digest(), e = createECDH("prime256v1"); e.setPrivateKey(d); const q = e.getPublicKey(), b = (x) => Buffer.from(x).toString("base64url"), jwk = { kty: "EC", crv: "P-256", x: b(q.subarray(1, 33)), y: b(q.subarray(33)) }, id = createHash("sha256").update("id" + frase).digest().subarray(0, 16);
  return { id, pkcs8: createPrivateKey({ key: { ...jwk, d: b(d) }, format: "jwk" }).export({ type: "pkcs8", format: "der" }), json: { credencial: b(id), spki: b(createPublicKey({ key: jwk, format: "jwk" }).export({ type: "spki", format: "der" })), rp: "rf-sistemas.github.io", origem: O } }; }
export async function pagina(nav, { ligado = false, modo = "completo", chave = null, api = null, vista = { width: 1280, height: 752 } } = {}) {
  const cx = await nav.newContext({ viewport: vista, timezoneId: "Asia/Tokyo" }), fora = [], erros = [];   // fuso trocado de propósito: a tela fala sempre no horário da Bahia
  await cx.route("**/*", async (r) => { const u = new URL(r.request().url());
    if (u.origin === O) { let b; try { b = await readFile(path.join(R, decodeURIComponent(u.pathname).replace(/^\/solutions-estudio\//, "/"))); } catch { return r.fulfill({ status: 404 }); } if (u.pathname.endsWith("delegacao/central.html")) b = Buffer.from(b.toString().replace(/<body [^>]*>/, (t) => (modo === "publicada" ? t : `<body data-ligado="${ligado ? 1 : 0}" data-modo="${modo}">`))); return r.fulfill({ body: b, contentType: T[path.extname(u.pathname)] || "text/plain" }); }
    if (api) return api(r, u).catch((e) => { erros.push("rota: " + e.message); return r.abort().catch(() => {}); }); fora.push(u.href); return r.abort(); });
  const p = await cx.newPage(); p.setDefaultTimeout(8000); p.on("pageerror", (e) => erros.push(e.message));
  if (chave) { const c = await cx.newCDPSession(p); await c.send("WebAuthn.enable"); const { authenticatorId } = await c.send("WebAuthn.addVirtualAuthenticator", { options: { protocol: "ctap2", transport: "internal", hasResidentKey: true, hasUserVerification: true, isUserVerified: true, automaticPresenceSimulation: true } });
    await c.send("WebAuthn.addCredential", { authenticatorId, credential: { credentialId: chave.id.toString("base64"), isResidentCredential: false, rpId: "rf-sistemas.github.io", privateKey: chave.pkcs8.toString("base64"), signCount: 1 } }); }
  return { p, fora, erros, cx };
}
