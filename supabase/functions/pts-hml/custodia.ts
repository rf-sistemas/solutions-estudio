// OD 016 · M-01 — custódia da autoridade humana fora do Supabase.
// A decisão do Renato é assinada pela PASSKEY dele (WebAuthn, chave do aparelho, não exportável).
// A chave pública fica FIXADA no GitHub (ramo main do solutions-estudio, custodia/renato-passkey.json), não no banco:
// quem administra o projeto Supabase consegue gravar uma decisão, mas não consegue assiná-la.
// A conferência independente (custodia/conferir.mjs, D3) usa a chave do GitHub e acusa decisão sem assinatura válida.
export const ORIGEM = "https://rf-sistemas.github.io";
export const RP_ID = "rf-sistemas.github.io";
export const CHAVE_URL = Deno.env.get("CUSTODIA_CHAVE_URL") ||
  "https://raw.githubusercontent.com/rf-sistemas/solutions-estudio/main/custodia/renato-passkey.json";

const te = new TextEncoder();
const B = (x: Uint8Array) => x as unknown as BufferSource;
export const b64u = {
  dec: (s: string) => Uint8Array.from(atob(s.replace(/-/g, "+").replace(/_/g, "/") + "===".slice((s.length + 3) % 4)), (c) => c.charCodeAt(0)),
  enc: (b: Uint8Array) => btoa(String.fromCharCode(...b)).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, ""),
};
const hex = (b: ArrayBuffer | Uint8Array) => [...new Uint8Array(b)].map((x) => x.toString(16).padStart(2, "0")).join("");
export const sha = async (b: Uint8Array) => new Uint8Array(await crypto.subtle.digest("SHA-256", B(b)));

/** O que a passkey assina: a decisão inteira, em JSON canônico simples (chaves em ordem fixa). */
export function corpoDecisao(x: { decisao: number | string; resultado: string; motivo: string; em: string }) {
  return JSON.stringify({ v: "PTS-DEC-PK/1", decisao: Number(x.decisao), resultado: x.resultado, motivo: x.motivo || "", em: x.em });
}

/** Prova de posse no cadastro: a própria passkey assina a chave nova. */
export const corpoPosse = (x: { impressao: string; humano: string }) => JSON.stringify({ v: "PTS-POSSE/1", impressao: x.impressao, humano: x.humano });
/** Troca de chave: a chave ANTERIOR assina a nova. Sem isso, ninguém (nem quem administra GitHub ou Supabase) troca a chave. */
export const corpoRotacao = (x: { anterior: string; nova: string }) => JSON.stringify({ v: "PTS-ROT/1", anterior: x.anterior, nova: x.nova });
export const impressaoDe = async (spki: string) => hex(await sha(b64u.dec(spki))).slice(0, 32);

export type ChavePublica = { credencial: string; spki: string; rp?: string; origem?: string; impressao: string };
export type ChaveFixada = { v: 1; humano: string; credencial: string; spki: string; alg: -7; rp: string; origem: string; impressao: string; desde?: string;
  posse?: Assinatura; anterior?: (ChavePublica & { rotacao: Assinatura }) | null };
let cache: { em: number; chave: ChaveFixada | null } | null = null;
// o registro guarda a última chave aceita (impressão + data); quem chama injeta como ler e gravar
let aceita: (() => Promise<{ impressao: string } | null>) | null = null, aceitar: ((c: ChaveFixada) => Promise<void>) | null = null;
export function ligarRegistro(ler: typeof aceita, gravar: typeof aceitar) { aceita = ler; aceitar = gravar; }
/** Lê a chave fixada no GitHub (cache de 2 min). null = ainda não cadastrada (fase de transição). */
export async function chaveFixada(forcar = false): Promise<ChaveFixada | null> {
  if (!forcar && cache && Date.now() - cache.em < 120_000) return cache.chave;
  try { return await lerChave(); }
  catch (e) { cache = null; throw e; }   // falha de custódia: nada de chave em cache — as decisões ficam bloqueadas (503)
}
async function lerChave(): Promise<ChaveFixada | null> {
  const r = await fetch(CHAVE_URL, { headers: { "cache-control": "no-cache" } });
  if (r.status === 404) { cache = { em: Date.now(), chave: null }; return null; }
  if (!r.ok) throw new Error("não consegui ler a chave fixada no GitHub (" + r.status + ")");
  const c = await r.json();
  if (c?.v !== 1 || c.alg !== -7 || typeof c.spki !== "string" || typeof c.credencial !== "string") throw new Error("chave fixada em formato inválido");
  c.impressao = await impressaoDe(c.spki);
  // 1) prova de posse: a chave fixada assinou a si mesma no cadastro (no aparelho do Renato)
  const mp = await conferirAssinatura(c, corpoPosse({ impressao: c.impressao, humano: c.humano }), c.posse);
  if (mp) throw new Error("chave fixada sem prova de posse válida: " + mp);
  // 2) troca só com a assinatura da chave anterior: o registro lembra a última chave aceita
  if (aceita) {
    const atual = await aceita();
    if (atual && atual.impressao !== c.impressao) {
      const ant = c.anterior;
      if (!ant || ant.impressao !== atual.impressao || (await impressaoDe(ant.spki)) !== atual.impressao)
        throw new Error("CUSTÓDIA: a chave do GitHub foi trocada sem a assinatura da chave anterior — decisões bloqueadas");
      const mr = await conferirAssinatura({ ...c, credencial: ant.credencial, spki: ant.spki } as ChaveFixada, corpoRotacao({ anterior: ant.impressao, nova: c.impressao }), ant.rotacao);
      if (mr) throw new Error("CUSTÓDIA: assinatura da troca de chave inválida (" + mr + ") — decisões bloqueadas");
      await aceitar!(c);
    } else if (!atual) await aceitar!(c);
  }
  cache = { em: Date.now(), chave: c };
  return c;
}

/** ECDSA em DER → r||s (64 bytes) para o WebCrypto */
function derParaBruto(der: Uint8Array): Uint8Array {
  if (der[0] !== 0x30) throw new Error("assinatura não está em DER");
  let i = 2; if (der[1] & 0x80) i = 2 + (der[1] & 0x7f);
  const ler = () => { if (der[i++] !== 0x02) throw new Error("DER inválido"); const n = der[i++]; const v = der.slice(i, i + n); i += n;
    const t = v[0] === 0 ? v.slice(1) : v; if (t.length > 32) throw new Error("DER inválido"); const o = new Uint8Array(32); o.set(t, 32 - t.length); return o; };
  const r = ler(), s = ler(); const out = new Uint8Array(64); out.set(r, 0); out.set(s, 32); return out;
}

export type Assinatura = { credencial: string; autenticador: string; cliente: string; assinatura: string };
/** Confere a assinatura WebAuthn (ES256) da decisão contra a chave fixada. Devolve null se válida, ou o motivo. */
export async function conferirAssinatura(chave: ChaveFixada, corpo: string, a: Assinatura): Promise<string | null> {
  try {
    if (!a || typeof a.autenticador !== "string" || typeof a.cliente !== "string" || typeof a.assinatura !== "string") return "assinatura incompleta";
    if (a.credencial !== chave.credencial) return "a assinatura não é da chave fixada";
    const cliente = b64u.dec(a.cliente), cd = JSON.parse(new TextDecoder().decode(cliente));
    if (cd.type !== "webauthn.get") return "tipo WebAuthn inválido";
    if (cd.origin !== (chave.origem || ORIGEM)) return "origem inválida: " + cd.origin;
    if (cd.challenge !== b64u.enc(await sha(te.encode(corpo)))) return "a assinatura não corresponde a esta decisão";
    const aut = b64u.dec(a.autenticador);
    if (aut.length < 37) return "dados do autenticador curtos";
    if (hex(aut.slice(0, 32)) !== hex(await sha(te.encode(chave.rp || RP_ID)))) return "rpId inválido";
    if ((aut[32] & 0x01) === 0 || (aut[32] & 0x04) === 0) return "sem presença ou sem verificação do usuário (biometria/PIN)";
    const pub = await crypto.subtle.importKey("spki", B(b64u.dec(chave.spki)), { name: "ECDSA", namedCurve: "P-256" }, false, ["verify"]);
    const dados = new Uint8Array(aut.length + 32); dados.set(aut, 0); dados.set(await sha(cliente), aut.length);
    const ok = await crypto.subtle.verify({ name: "ECDSA", hash: "SHA-256" }, pub, B(derParaBruto(b64u.dec(a.assinatura))), B(dados));
    return ok ? null : "assinatura inválida";
  } catch (e) { return "assinatura ilegível: " + String((e as Error)?.message || e).slice(0, 120); }
}
