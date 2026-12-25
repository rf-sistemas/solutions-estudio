// D8 · avisos-vigia-tablet, núcleo (LABORATÓRIO, não implantado). Entrega um aviso da vigia no tablet por Web Push (RFC 8030, 8188, 8291 e 8292).
// Sem biblioteca e sem despesa: o serviço de notificação do navegador é gratuito. O texto vai cifrado para o aparelho; o serviço não o lê.
const enc = new TextEncoder();
type Bytes = Uint8Array;
export const b64u = (b: ArrayBuffer | Uint8Array) => btoa(String.fromCharCode(...new Uint8Array(b as ArrayBuffer))).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
export const deB64u = (s: string): Bytes => Uint8Array.from(atob(s.replace(/-/g, "+").replace(/_/g, "/")), (c) => c.charCodeAt(0));
const junta = (...p: Uint8Array[]): Bytes => { const r = new Uint8Array(p.reduce((n, x) => n + x.length, 0)); let i = 0; for (const x of p) { r.set(x, i); i += x.length; } return r; };
const hkdf = async (sal: Bytes, ikm: Bytes, info: Bytes, n: number): Promise<Bytes> =>
  new Uint8Array(await crypto.subtle.deriveBits({ name: "HKDF", hash: "SHA-256", salt: sal, info }, await crypto.subtle.importKey("raw", ikm, "HKDF", false, ["deriveBits"]), n * 8));

/** os serviços de notificação dos navegadores; qualquer outro destino é recusado (a mesma lista do banco) */
export function destinoPermitido(url: string): boolean {
  let u: URL; try { u = new URL(url); } catch { return false; }
  return u.protocol === "https:" && !u.port && !u.username && !u.password
    && (u.hostname === "fcm.googleapis.com" || u.hostname === "updates.push.services.mozilla.com" || /^[a-z0-9-]+\.push\.apple\.com$/.test(u.hostname) || /^[a-z0-9.-]+\.notify\.windows\.com$/.test(u.hostname));
}
/** aes128gcm num registro só (o aviso tem menos de 1 KB) */
export async function cifrar(texto: string, p256dh: string, auth: string): Promise<Bytes> {
  const ua = deB64u(p256dh), par = await crypto.subtle.generateKey({ name: "ECDH", namedCurve: "P-256" }, true, ["deriveBits"]) as CryptoKeyPair;
  const as = new Uint8Array(await crypto.subtle.exportKey("raw", par.publicKey)), sal = crypto.getRandomValues(new Uint8Array(16));
  const pub = await crypto.subtle.importKey("raw", ua, { name: "ECDH", namedCurve: "P-256" }, false, []);
  const segredo = new Uint8Array(await crypto.subtle.deriveBits({ name: "ECDH", public: pub }, par.privateKey, 256));
  const ikm = await hkdf(deB64u(auth), segredo, junta(enc.encode("WebPush: info\0"), ua, as), 32);
  const chave = await hkdf(sal, ikm, enc.encode("Content-Encoding: aes128gcm\0") as Bytes, 16), nonce = await hkdf(sal, ikm, enc.encode("Content-Encoding: nonce\0") as Bytes, 12);
  const k = await crypto.subtle.importKey("raw", chave, "AES-GCM", false, ["encrypt"]);
  const corpo = new Uint8Array(await crypto.subtle.encrypt({ name: "AES-GCM", iv: nonce }, k, junta(enc.encode(texto), new Uint8Array([2]))));
  return junta(sal, new Uint8Array([0, 0, 16, 0, as.length]), as, corpo);
}
/** VAPID: prova ao serviço de notificação que quem envia é o dono da inscrição */
export async function autorizacao(endpoint: string, chaves: Chaves, agora: number): Promise<string> {
  const pub = deB64u(chaves.publica), k = await crypto.subtle.importKey("jwk", { kty: "EC", crv: "P-256", x: b64u(pub.slice(1, 33)), y: b64u(pub.slice(33, 65)), d: chaves.privada }, { name: "ECDSA", namedCurve: "P-256" }, false, ["sign"]);
  const t = b64u(enc.encode(JSON.stringify({ typ: "JWT", alg: "ES256" }))) + "." + b64u(enc.encode(JSON.stringify({ aud: new URL(endpoint).origin, exp: Math.floor(agora / 1000) + 3600, sub: chaves.contato })));
  return `vapid t=${t}.${b64u(await crypto.subtle.sign({ name: "ECDSA", hash: "SHA-256" }, k, enc.encode(t)))}, k=${chaves.publica}`;
}
export type Chaves = { publica: string; privada: string; contato: string };
export type Deps = { rpc: (op: string, p: Record<string, unknown>) => Promise<any>; buscar: (url: string, init: RequestInit) => Promise<Response>; chaves: Chaves; agora: () => number };

/** um envio já gravado; quem chama é o banco, com o token de uso daquele envio */
export async function despachar(envio: unknown, token: unknown, d: Deps): Promise<{ status: number; tablet?: number }> {
  if (!Number.isSafeInteger(envio) || typeof token !== "string") return { status: 400 };
  const g = await d.rpc("pegar", { envio, token }); if (g?.status !== 200) return { status: g?.status || 500 };
  let st = 0, erro = "";
  try {
    if (!destinoPermitido(g.endpoint)) erro = "destino não permitido";
    else st = (await d.buscar(g.endpoint, { method: "POST", redirect: "manual", signal: AbortSignal.timeout(10_000), body: await cifrar(g.corpo, g.p256dh, g.auth), headers: {
      Authorization: await autorizacao(g.endpoint, d.chaves, d.agora()), "Content-Encoding": "aes128gcm", "Content-Type": "application/octet-stream",
      TTL: "14400", Urgency: g.grave ? "high" : "normal", Topic: g.topico } })).status;   // Topic: com o tablet sem rede, o aviso novo do mesmo problema substitui o anterior
  } catch (e) { erro = String((e as any)?.name || e).slice(0, 80); }
  await d.rpc("resultado", { envio, token, status_http: st, erro });
  return { status: 200, tablet: st };
}
