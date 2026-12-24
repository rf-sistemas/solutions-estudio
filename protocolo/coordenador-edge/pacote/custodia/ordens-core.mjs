// OD 016 · correções C-01 a C-05 (parecer D3, GWT7AE ev. 34) — núcleo ÚNICO de conferência de ordens.
// Roda igual no Deno (pts-hml, mcp-estudio) e no Node (agentes, D3): só WebCrypto, sem dependências.
//
// Formato: ORD/1 do D2 (IAP 0125c11, _shared/ordens.ts), estendido com dois campos opcionais para a fila única:
//   "para" (agente destino) e "tipo" (executar|revisar|auditar|informar|parar). Sem "para", vale o D2 (compatível).
// Texto assinado = JSON com chaves em ordem de ponto de código, sem espaços (canonicoOrdem, idêntico ao do D2).
// Quem assina:
//   • Renato  → PASSKEY dele (WebAuthn ES256, chave do aparelho); chave pública fixada em custodia/renato-passkey.json
//               (cadeia protegida: troca só com a assinatura da anterior).
//   • Joana e demais → Ed25519; chave pública em custodia/chaves-ordens.json.
// A DELEGAÇÃO (quem pode mandar o quê, para quem e por quanto tempo) e as chaves Ed25519 ficam em custodia/chaves-ordens.json,
// que só vale se trouxer "autorizacao" = assinatura da passkey do Renato sobre o arquivo (sem esse campo). Sem isso,
// só o Renato ordena. Quem administra o banco não consegue nem fabricar ordem nem estender delegação.

export const VERSAO = "ORD/1";
export const CAMPOS = ["versao", "ordem_id", "emissor", "chave_id", "classe", "tarefa", "referencia", "texto", "emitida_em", "expira_em", "para", "tipo"];
export const TIPOS = ["executar", "revisar", "auditar", "informar", "parar"];
export const CLASSES_CONTROLE = ["reabrir", "cancelar"];
// "credencial": só o Renato. Entrega a credencial do registro ao agente "para", cifrada para a chave pública dele (custodia/agentes/).
export const CLASSES_SO_RENATO = ["hml_alteracao", "credencial", "janela"];
// "janela" (OD 016, parecer D3 FMSYECVE): só o Renato. Liga os canais listados por tempo limitado; a central desliga sozinha no fim
// ou quando o trabalho termina.
// JANELA/1 (legado, aceito para volta): "JANELA/1 dev1-claude=1 desenvolvedor-3=1" (+ " | obs"); até 12 h; teto 1..12.
// JANELA/2 (TSK-20261217-G1EB1T): a assinatura cobre agentes, quantidade NA JANELA, o teto das últimas 24 h que o Renato viu,
// o escopo (tarefas) e a validade (1 a 24 h, qualquer horário):
//   "JANELA/2 dev1-claude=2 | teto24 dev1-claude=12 | escopo TSK-20261217-G1EB1T,TSK-20261217-NZ1PNT | obs livre"
// A quantidade na janela NÃO é o teto diário: o teto das 24 h é contado à parte, sem zerar ao reabrir (o banco confere os dois).
export const JANELA_AGENTES = ["dev1-claude", "desenvolvedor-2", "desenvolvedor-3", "desenvolvedor-4", "desenvolvedor-5", "desenvolvedor-6", "desenvolvedor-7", "desenvolvedor-8"];
export const JANELA2 = { horas_min: 1, horas_max: 24, quantidade_max: 12, teto24_max: 24, escopo_max: 10 };
const PARES = (s, max) => {
  const out = {};
  for (const par of s.trim().split(" ")) {
    const m = par.match(/^([a-z0-9-]{3,40})=(\d{1,2})$/); if (!m) return { erro: `par inválido: ${par.slice(0, 40)}` };
    const [, a, n] = m; const t = Number(n);
    if (!JANELA_AGENTES.includes(a)) return { erro: `agente ${a} fora da janela` };
    if (!(t >= 1 && t <= max)) return { erro: `valor de ${a} fora de 1..${max}` };
    if (out[a]) return { erro: `agente ${a} repetido` };
    out[a] = t;
  }
  return { out };
};
export function lerJanela(o) {
  const texto = String(o?.texto || "");
  if (o?.para || o?.tipo || o?.referencia) return { ok: false, motivo: "janela não leva para/tipo/referência" };
  const dur = Date.parse(o?.expira_em) - Date.parse(o?.emitida_em);
  if (texto.startsWith("JANELA/2 ")) {
    const partes = texto.split(" | ");
    if (partes.length < 3) return { ok: false, motivo: 'texto da janela: "JANELA/2 agente=n | teto24 agente=t | escopo ..."' };
    const q = PARES(partes[0].slice(9), JANELA2.quantidade_max); if (q.erro) return { ok: false, motivo: "quantidade: " + q.erro };
    if (!partes[1].startsWith("teto24 ")) return { ok: false, motivo: "falta o teto das 24 h assinado (teto24 agente=t)" };
    const t24 = PARES(partes[1].slice(7), JANELA2.teto24_max); if (t24.erro) return { ok: false, motivo: "teto24: " + t24.erro };
    const ag = Object.keys(q.out).sort(), ag24 = Object.keys(t24.out).sort();
    if (ag.join(",") !== ag24.join(",")) return { ok: false, motivo: "os agentes do teto24 têm de ser os mesmos da janela" };
    for (const a of ag) if (q.out[a] > t24.out[a]) return { ok: false, motivo: `quantidade de ${a} acima do teto das 24 h` };
    const em = partes[2].match(/^escopo (\*|TSK-\d{8}-[0-9A-Z]{6}(?:,TSK-\d{8}-[0-9A-Z]{6})*)$/);
    if (!em) return { ok: false, motivo: 'escopo: "*" ou lista de tarefas TSK-AAAAMMDD-XXXXXX separadas por vírgula' };
    const escopo = em[1] === "*" ? null : em[1].split(",");
    if (escopo && (escopo.length > JANELA2.escopo_max || new Set(escopo).size !== escopo.length)) return { ok: false, motivo: `escopo: até ${JANELA2.escopo_max} tarefas, sem repetir` };
    if (!(dur >= JANELA2.horas_min * 3600e3 && dur <= JANELA2.horas_max * 3600e3)) return { ok: false, motivo: `janela de ${JANELA2.horas_min} a ${JANELA2.horas_max} h` };
    return { ok: true, versao: "JANELA/2", agentes: q.out, teto24: t24.out, escopo, fim: o.expira_em };
  }
  const m = texto.match(/^JANELA\/1((?: [a-z0-9-]{3,40}=\d{1,2})+)(?: \| .*)?$/s);
  if (!m) return { ok: false, motivo: 'texto da janela: "JANELA/2 agente=n | teto24 agente=t | escopo ..."' };
  const q = PARES(m[1], 12); if (q.erro) return { ok: false, motivo: q.erro.replace("valor", "teto") };
  if (!(dur > 0 && dur <= 12 * 3600e3)) return { ok: false, motivo: "janela de no máximo 12 h" };
  return { ok: true, versao: "JANELA/1", agentes: q.out, teto24: null, escopo: null, fim: o.expira_em };
}
const ISO = /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}(\.\d{1,3})?Z$/;
const te = new TextEncoder();
const S = globalThis.crypto.subtle;

export function canonicoOrdem(o) {
  const ks = Object.keys(o).filter((k) => o[k] !== undefined).sort((a, b) => (a < b ? -1 : a > b ? 1 : 0));
  return "{" + ks.map((k) => JSON.stringify(k) + ":" + JSON.stringify(o[k])).join(",") + "}";
}
export const b64u = {
  dec: (s) => Uint8Array.from(atob(String(s).replace(/-/g, "+").replace(/_/g, "/") + "===".slice((String(s).length + 3) % 4)), (c) => c.charCodeAt(0)),
  enc: (b) => btoa(String.fromCharCode(...new Uint8Array(b))).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, ""),
};
const hex = (b) => [...new Uint8Array(b)].map((x) => x.toString(16).padStart(2, "0")).join("");
const sha = async (b) => new Uint8Array(await S.digest("SHA-256", b));

function derParaBruto(der) {
  if (der[0] !== 0x30) throw new Error("DER");
  let i = 2; if (der[1] & 0x80) i = 2 + (der[1] & 0x7f);
  const ler = () => { if (der[i++] !== 0x02) throw new Error("DER"); const n = der[i++]; const v = der.slice(i, i + n); i += n;
    const t = v[0] === 0 ? v.slice(1) : v; if (t.length > 32) throw new Error("DER"); const o = new Uint8Array(32); o.set(t, 32 - t.length); return o; };
  const r = ler(), s = ler(); const out = new Uint8Array(64); out.set(r, 0); out.set(s, 32); return out;
}

/** WebAuthn (passkey do Renato) sobre um texto. chave = {credencial, spki, rp, origem}. null = válida; senão o motivo. */
export async function conferirPasskey(chave, corpo, a) {
  try {
    if (!chave) return "passkey do Renato ainda não fixada";
    if (!a || typeof a !== "object" || typeof a.autenticador !== "string" || typeof a.cliente !== "string" || typeof a.assinatura !== "string") return "assinatura de passkey incompleta";
    if (a.credencial !== chave.credencial) return "não é a passkey fixada";
    const cliente = b64u.dec(a.cliente), cd = JSON.parse(new TextDecoder().decode(cliente));
    if (cd.type !== "webauthn.get") return "tipo WebAuthn";
    if (cd.origin !== (chave.origem || "https://rf-sistemas.github.io")) return "origem";
    if (cd.challenge !== b64u.enc(await sha(te.encode(corpo)))) return "a passkey assinou outro conteúdo";
    const aut = b64u.dec(a.autenticador);
    if (aut.length < 37 || hex(aut.slice(0, 32)) !== hex(await sha(te.encode(chave.rp || "rf-sistemas.github.io")))) return "rpId";
    if ((aut[32] & 0x05) !== 0x05) return "sem presença/verificação do usuário";
    const pub = await S.importKey("spki", b64u.dec(chave.spki), { name: "ECDSA", namedCurve: "P-256" }, false, ["verify"]);
    const dados = new Uint8Array(aut.length + 32); dados.set(aut, 0); dados.set(await sha(cliente), aut.length);
    return (await S.verify({ name: "ECDSA", hash: "SHA-256" }, pub, derParaBruto(b64u.dec(a.assinatura)), dados)) ? null : "assinatura de passkey inválida";
  } catch (e) { return "passkey ilegível"; }
}

async function conferirEd25519(publicaB64u, corpo, assinatura) {
  if (typeof assinatura !== "string" || !/^[A-Za-z0-9_-]{86}$/.test(assinatura)) return "assinatura (forma)";
  try {
    const k = await S.importKey("raw", b64u.dec(publicaB64u), { name: "Ed25519" }, false, ["verify"]);
    return (await S.verify({ name: "Ed25519" }, k, b64u.dec(assinatura), te.encode(corpo))) ? null : "assinatura não confere";
  } catch { return "assinatura não confere"; }
}

/** O arquivo de chaves e delegação só vale autorizado pela passkey do Renato. Devolve {ok, motivo, conf}. */
export async function conferirArquivoChaves(arquivo, passkeyRenato) {
  if (!arquivo || typeof arquivo !== "object") return { ok: false, motivo: "arquivo de chaves ausente" };
  const { autorizacao, ...resto } = arquivo;
  const m = await conferirPasskey(passkeyRenato, canonicoOrdem({ v: "PTS-DELEG/1", conteudo: canonicoOrdem(resto) }), autorizacao);
  if (m) return { ok: false, motivo: "delegação não autorizada pelo Renato: " + m };
  return { ok: true, conf: resto };
}
export const corpoAutorizacao = (arquivoSemAutorizacao) => canonicoOrdem({ v: "PTS-DELEG/1", conteudo: canonicoOrdem(arquivoSemAutorizacao) });

/**
 * Confere uma ordem: forma, prazo, assinatura do emissor e delegação.
 * ctx = { passkey: chave fixada do Renato | null, arquivo: custodia/chaves-ordens.json | null, agora?: Date, humano_renato?: "renato.couto" }
 * Devolve { ok:true, ordem, canonico, emissor, tipo_emissor } ou { ok:false, motivo }.
 */
export async function conferirOrdem(o, assinatura, ctx) {
  const agora = (ctx.agora || new Date()).getTime(), RENATO = ctx.humano_renato || "renato.couto";
  if (!o || typeof o !== "object" || Array.isArray(o)) return { ok: false, motivo: "ordem ausente" };
  for (const k of Object.keys(o)) if (!CAMPOS.includes(k)) return { ok: false, motivo: `campo não previsto: ${String(k).slice(0, 30)}` };
  for (const k of CAMPOS) if (o[k] !== undefined && typeof o[k] !== "string") return { ok: false, motivo: `campo ${k} deve ser texto` };
  if (o.versao !== VERSAO) return { ok: false, motivo: "versão" };
  if (!/^ORD-\d{8}-[0-9A-Z]{8}$/.test(String(o.ordem_id))) return { ok: false, motivo: "ordem_id" };
  if (!/^TSK-\d{8}-[0-9A-Z]{6}$/.test(String(o.tarefa))) return { ok: false, motivo: "tarefa" };
  if (o.referencia !== undefined && !/^ORD-\d{8}-[0-9A-Z]{8}$/.test(String(o.referencia))) return { ok: false, motivo: "referência" };
  if (CLASSES_CONTROLE.includes(o.classe) && !o.referencia) return { ok: false, motivo: `${o.classe} exige referência` };
  if (o.tipo !== undefined && !TIPOS.includes(o.tipo)) return { ok: false, motivo: "tipo" };
  if (o.para !== undefined && !/^[a-z0-9-]{3,40}$/.test(o.para)) return { ok: false, motivo: "para" };
  const texto = String(o.texto ?? "");
  if (texto.length < 3 || texto.length > 4000) return { ok: false, motivo: "texto" };
  if (!ISO.test(String(o.emitida_em)) || !ISO.test(String(o.expira_em))) return { ok: false, motivo: "datas (ISO UTC)" };
  const em = Date.parse(o.emitida_em), ex = Date.parse(o.expira_em);
  if (em > agora + 5 * 60e3) return { ok: false, motivo: "emitida no futuro" };
  if (ex <= agora) return { ok: false, motivo: "ordem vencida" };
  const canonico = canonicoOrdem(o);
  // delegação (arquivo autorizado pela passkey do Renato); sem arquivo válido, só o Renato ordena
  let conf = null;
  if (ctx.arquivo) { const a = await conferirArquivoChaves(ctx.arquivo, ctx.passkey); if (a.ok) conf = a.conf; else if (o.emissor !== RENATO) return { ok: false, motivo: a.motivo }; }
  const deleg = conf?.delegacoes?.[o.emissor] || (o.emissor === RENATO ? { classes: ["hml_baixo_risco", "hml_alteracao", "reabrir", "cancelar", "credencial", "janela"], validade_max_horas: 168 } : null);
  if (o.emissor !== RENATO && CLASSES_SO_RENATO.includes(o.classe)) return { ok: false, motivo: `classe ${o.classe} é só do Renato` };
  if (o.classe === "credencial" && !o.para) return { ok: false, motivo: "credencial exige o agente (para)" };
  if (!deleg) return { ok: false, motivo: "emissor sem delegação" };
  if (!deleg.classes.includes(o.classe)) return { ok: false, motivo: `classe ${String(o.classe).slice(0, 30)} fora da delegação` };
  if ((ex - em) > deleg.validade_max_horas * 3600e3) return { ok: false, motivo: "validade acima do permitido" };
  if (o.para && deleg.para && !deleg.para.includes(o.para)) return { ok: false, motivo: `fora da delegação: não pode ordenar ${o.para}` };
  if (o.tipo && deleg.tipos && !deleg.tipos.includes(o.tipo)) return { ok: false, motivo: `fora da delegação: tipo ${o.tipo}` };
  if (o.para && o.tipo && deleg.tipos_por_agente?.[o.para] && !deleg.tipos_por_agente[o.para].includes(o.tipo)) return { ok: false, motivo: `tipo ${o.tipo} não permitido para ${o.para}` };
  if (deleg.tarefas && !deleg.tarefas.includes(o.tarefa)) return { ok: false, motivo: "tarefa fora da permissão" };
  // assinatura do emissor
  if (o.emissor === RENATO) {
    const m = await conferirPasskey(ctx.passkey, canonico, assinatura); if (m) return { ok: false, motivo: m };
    return { ok: true, ordem: o, canonico, emissor: RENATO, tipo_emissor: "humano" };
  }
  const ch = (conf?.chaves || []).find((c) => c.emissor === o.emissor && c.chave_id === o.chave_id);
  if (!ch) return { ok: false, motivo: "chave não registrada" };
  if (Date.parse(ch.valida_ate) <= agora) return { ok: false, motivo: "chave vencida" };
  const m = await conferirEd25519(ch.publica_b64url, canonico, assinatura); if (m) return { ok: false, motivo: m };
  return { ok: true, ordem: o, canonico, emissor: o.emissor, tipo_emissor: ch.tipo };
}

/** Regras de CONTROLE (C-02, C-03): reabrir só ordem impedida; cancelar só ordem aberta; quem não é o Renato só mexe nas ordens que ele mesmo emitiu. */
export function conferirControle(ordemControle, referida) {
  if (!referida) return "ordem referida inexistente";
  if (ordemControle.emissor !== "renato.couto" && referida.emissor_ord !== ordemControle.emissor) return "só o Renato mexe em ordem de outro emissor";
  if (ordemControle.classe === "reabrir" && referida.estado !== "impedida") return `reabrir só ordem impedida (está ${referida.estado})`;
  if (ordemControle.classe === "cancelar" && ["concluida", "cancelada", "recusada"].includes(referida.estado)) return `ordem já encerrada (${referida.estado})`;
  if (ordemControle.para && referida.para !== ordemControle.para) return "controle para agente diferente da ordem referida";
  return null;
}

/** Assina uma ordem com Ed25519 (PKCS8 em PEM ou base64 de PEM). Usado pelo MCP da Joana. */
export async function assinarEd25519(o, pkcs8Pem) {
  const pem = pkcs8Pem.includes("BEGIN") ? pkcs8Pem : atob(pkcs8Pem);
  const der = Uint8Array.from(atob(pem.replace(/-----[^-]+-----/g, "").replace(/\s+/g, "")), (c) => c.charCodeAt(0));
  const k = await S.importKey("pkcs8", der, { name: "Ed25519" }, false, ["sign"]);
  return b64u.enc(await S.sign({ name: "Ed25519" }, k, te.encode(canonicoOrdem(o))));
}
export function novoIdOrdem(agora = new Date()) {
  const d = agora.toISOString().slice(0, 10).replace(/-/g, ""), A = "0123456789ABCDEFGHJKLMNPQRSTUVWXYZ";
  const r = globalThis.crypto.getRandomValues(new Uint8Array(8)); return `ORD-${d}-${[...r].map((x) => A[x % A.length]).join("")}`;
}

/** Cifra no formato PONTE/1 (X25519 efêmero + HKDF-SHA256 com sal = efêmera DER e info "PONTE/1" + AES-256-GCM), idêntico ao
 *  ponte/v2/cripto.mjs (cifrar), só com WebCrypto: roda na função. Só quem tem a X25519 privada do destino abre. */
export async function cifrarPonte(objeto, destinoPublicaPem) {
  const der = Uint8Array.from(atob(destinoPublicaPem.replace(/-----[^-]+-----/g, "").replace(/\s+/g, "")), (c) => c.charCodeAt(0));
  const dest = await S.importKey("spki", der, { name: "X25519" }, false, []);
  const ef = await S.generateKey({ name: "X25519" }, true, ["deriveBits"]);
  const efDer = new Uint8Array(await S.exportKey("spki", ef.publicKey));
  const comp = await S.deriveBits({ name: "X25519", public: dest }, ef.privateKey, 256);
  const hk = await S.importKey("raw", comp, "HKDF", false, ["deriveBits"]);
  const k = await S.importKey("raw", await S.deriveBits({ name: "HKDF", hash: "SHA-256", salt: efDer, info: te.encode("PONTE/1") }, hk, 256), { name: "AES-GCM" }, false, ["encrypt"]);
  const iv = globalThis.crypto.getRandomValues(new Uint8Array(12));
  const ct = new Uint8Array(await S.encrypt({ name: "AES-GCM", iv }, k, te.encode(JSON.stringify(objeto))));
  const b64 = (u) => btoa(String.fromCharCode(...u));
  return { alg: "PONTE/1 X25519-HKDF-SHA256-AES256GCM", efemera: b64(efDer), iv: b64(iv), tag: b64(ct.slice(ct.length - 16)), dados: b64(ct.slice(0, ct.length - 16)) };
}
