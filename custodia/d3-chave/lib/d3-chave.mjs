// Canal direto D3 → Central · documento D3-CHAVE/1 (parecer D3 7f923a5, P-2 regras 1–9; P-3 pontos 1, 2, 3 e 5).
// Biblioteca ÚNICA para a Edge (registro e uso), a rotina do D3 (passo 0) e o verificador offline. Só WebCrypto; roda em Node e Deno.
// A conferência da passkey e o texto canônico vêm do núcleo PINADO (custodia/ordens-core.mjs, sha256 319505…f651), injetado em `K`
// ({ canonicoOrdem, conferirPasskey, b64u }) — nunca copiado para cá.
export const VERSAO_DOC = "D3-CHAVE/1", EMISSOR = "d3-hml", AGENTE = "desenvolvedor-3", JANELA_MAX_MS = 24 * 3600e3;
export const NUCLEO_SHA256 = "319505919aaebb9b68eb541933a206ee55392306ae8b5468e63e3c9d64d8f651";
export const CAMPOS_DOC = ["versao", "acao", "emissor", "agente", "projeto", "chave_id", "publica_spki_b64url", "impressao_sha256", "seq", "anterior", "registros_n", "registros_hash", "emitido_em", "aplicar_ate", "motivo"];
const ISO = /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}Z$/, HEX64 = /^[0-9a-f]{64}$/;
const te = new TextEncoder(), S = globalThis.crypto.subtle;
const hex = (b) => [...new Uint8Array(b)].map((x) => x.toString(16).padStart(2, "0")).join("");
export const sha256hex = async (txt) => hex(await S.digest("SHA-256", typeof txt === "string" ? te.encode(txt) : txt));
// prefixo fixo do SPKI DER de uma chave Ed25519 (RFC 8410): 12 bytes + 32 da chave = 44
const SPKI_ED25519 = "302a300506032b6570032100";
export const ZERO64 = "0".repeat(64);

/** Regras 1, 2, 4, 5, 7, 8 (forma) e 9. Devolve null ou o motivo. Não confere assinatura nem cadeia. */
export async function validarForma(doc, { projeto, K }) {
  if (!doc || typeof doc !== "object" || Array.isArray(doc)) return "documento ausente";
  if (doc.versao !== VERSAO_DOC) return "versão diferente de D3-CHAVE/1";                       // regra 1, conferida primeiro
  const ks = Object.keys(doc).filter((k) => k !== "autorizacao");
  for (const k of ks) if (!CAMPOS_DOC.includes(k)) return "campo não previsto";                 // regra 2
  for (const k of CAMPOS_DOC) if (!(k in doc)) return `campo ausente: ${k}`;
  if (doc.acao !== "registrar" && doc.acao !== "revogar") return "ação";
  if (doc.emissor !== EMISSOR || doc.agente !== AGENTE) return "emissor ou agente fora do formato"; // regra 9
  if (typeof projeto !== "string" || !/^[a-z0-9]{20}$/.test(projeto) || doc.projeto !== projeto) return "projeto de outro ambiente"; // regra 7
  if (typeof doc.chave_id !== "string" || !/^[a-z0-9]{2,16}$/.test(doc.chave_id)) return "chave_id";
  if (!Number.isInteger(doc.seq) || doc.seq < 1) return "seq";
  if (doc.seq === 1 ? doc.anterior !== null : !(typeof doc.anterior === "string" && HEX64.test(doc.anterior))) return "anterior";
  // D3-2 (parecer 55e5fcf): liga a cadeia de documentos à cadeia de registros. registrar: a chave vale só para n > registros_n;
  // revogar: só para n ≤ registros_n, e o hash do registro registros_n tem de ser registros_hash. Escalares (o canônico não ordena aninhados).
  if (!Number.isInteger(doc.registros_n) || doc.registros_n < 0 || doc.registros_n > 999999999) return "registros_n";
  if (typeof doc.registros_hash !== "string" || !HEX64.test(doc.registros_hash)) return "registros_hash";
  if ((doc.registros_n === 0) !== (doc.registros_hash === ZERO64)) return "registros_hash tem de ser 64 zeros se e só se registros_n = 0";
  if (typeof doc.motivo !== "string" || doc.motivo.length < 3 || doc.motivo.length > 200) return "motivo";
  if (!ISO.test(String(doc.emitido_em)) || !ISO.test(String(doc.aplicar_ate))) return "datas (ISO UTC, segundos)";
  const d = Date.parse(doc.aplicar_ate) - Date.parse(doc.emitido_em);
  if (!(d > 0 && d <= JANELA_MAX_MS)) return "janela de aplicação acima de 24 h";                // regra 8
  if (typeof doc.impressao_sha256 !== "string" || !HEX64.test(doc.impressao_sha256)) return "impressão (64 hex)";
  let spki; try { spki = K.b64u.dec(doc.publica_spki_b64url); } catch { return "chave pública ilegível"; }
  if (typeof doc.publica_spki_b64url !== "string" || !/^[A-Za-z0-9_-]{59}$/.test(doc.publica_spki_b64url) || spki.length !== 44 || hex(spki.slice(0, 12)) !== SPKI_ED25519) return "chave pública não é SPKI Ed25519";
  if ((await sha256hex(spki)) !== doc.impressao_sha256) return "impressão não confere com a chave pública"; // regra 4
  try { await S.importKey("spki", spki, { name: "Ed25519" }, false, ["verify"]); } catch { return "chave pública inválida"; }
  return null;
}
const semAut = (doc) => { const { autorizacao, ...r } = doc; return r; };
/** Regra 3: texto que a passkey assina. */
export const textoAssinado = (doc, K) => K.canonicoOrdem(semAut(doc));
/** Regra 6: hash que o documento seguinte carrega em `anterior` (texto canônico COM autorizacao). */
export const hashDocumento = (doc, K) => sha256hex(K.canonicoOrdem({ ...semAut(doc), autorizacao: K.canonicoOrdem(doc.autorizacao || {}) }));

/** Um documento: forma + passkey fixada. ctx = { K, passkey, projeto }. null = válido. */
export async function conferirDocumento(doc, ctx) {
  const f = await validarForma(doc, ctx); if (f) return f;
  const a = doc.autorizacao;
  if (!a || typeof a !== "object" || Object.keys(a).sort().join() !== "assinatura,autenticador,cliente,credencial") return "autorização da passkey ausente ou fora do formato";
  return await ctx.K.conferirPasskey(ctx.passkey, textoAssinado(doc, ctx.K), a);
}
/** Regra 8 no momento do registro (Edge). */
export const dentroDaJanela = (doc, agora = Date.now()) => agora >= Date.parse(doc.emitido_em) - 300e3 && agora <= Date.parse(doc.aplicar_ate);

/**
 * A cadeia inteira de documentos (regras 5 e 6), na ordem de seq. Devolve { ok, motivo?, ativa, historico }.
 * ativa = { chave_id, publica_spki_b64url, impressao_sha256, seq } | null. É o que a Edge faz a cada pedido, a rotina no passo 0 e o offline.
 */
export async function conferirCadeiaDocumentos(docs, ctx) {
  if (!Array.isArray(docs)) return { ok: false, motivo: "lista de documentos ausente" };
  let ant = null, ativa = null, ultN = 0, ultH = ZERO64; const ids = new Set(), imps = new Set(), hist = [], chaves = [];
  for (let i = 0; i < docs.length; i++) {
    const d = docs[i], m = await conferirDocumento(d, ctx);
    if (m) return { ok: false, motivo: `documento ${i + 1}: ${m}` };
    if (d.seq !== i + 1) return { ok: false, motivo: `documento ${i + 1}: seq repetido ou pulado` };
    if (d.anterior !== ant) return { ok: false, motivo: `documento ${i + 1}: anterior não confere` };
    if (d.acao === "registrar") {
      if (ativa) return { ok: false, motivo: `documento ${i + 1}: já existe chave ativa (revogue antes)` };
      if (ids.has(d.chave_id) || imps.has(d.impressao_sha256)) return { ok: false, motivo: `documento ${i + 1}: chave_id ou impressão já usados` };
      // sem chave ativa nenhum registro é válido: a chave nova começa EXATAMENTE onde a anterior parou (0 no primeiro documento)
      if (d.registros_n !== ultN || d.registros_hash !== ultH) return { ok: false, motivo: `documento ${i + 1}: registros_n/registros_hash diferentes da cabeça em que a chave anterior foi revogada` };
      ids.add(d.chave_id); imps.add(d.impressao_sha256);
      ativa = { chave_id: d.chave_id, publica_spki_b64url: d.publica_spki_b64url, impressao_sha256: d.impressao_sha256, seq: d.seq, de: d.registros_n + 1, hash_de: d.registros_hash, ate: null, hash_ate: null };
      chaves.push(ativa);
    } else {
      if (!ativa || ativa.chave_id !== d.chave_id || ativa.impressao_sha256 !== d.impressao_sha256 || ativa.publica_spki_b64url !== d.publica_spki_b64url) return { ok: false, motivo: `documento ${i + 1}: revogação não corresponde à chave ativa` };
      if (d.registros_n < ativa.de - 1) return { ok: false, motivo: `documento ${i + 1}: revogação antes do início da chave` };
      if (d.registros_n === ativa.de - 1 && d.registros_hash !== ultH) return { ok: false, motivo: `documento ${i + 1}: registros_hash não confere com a cabeça do registro da chave` };
      ativa.ate = d.registros_n; ativa.hash_ate = d.registros_hash; ultN = d.registros_n; ultH = d.registros_hash; ativa = null;
    }
    ant = await hashDocumento(d, ctx.K); hist.push({ seq: d.seq, acao: d.acao, chave_id: d.chave_id, impressao_sha256: d.impressao_sha256, registros_n: d.registros_n, hash: ant });
  }
  return { ok: true, ativa, chaves, historico: hist, cabeca: ant };
}
/** Intervalo de validade (D3-2): a chave `chave_id` pode assinar o registro n? Devolve null ou o motivo. */
export function chaveValeParaRegistro(chaves, chave_id, n) {
  const c = chaves.find((x) => x.chave_id === chave_id);
  if (!c) return "chave sem documento de registro";
  if (n < c.de) return "registro anterior ao início da validade da chave";
  if (c.ate !== null && n > c.ate) return "registro assinado com chave revogada (depois do limite da revogação)";
  return null;
}

export const impressaoEmGrupos = (h) => String(h).match(/.{4}/g).join(" ");
/** Texto que a tela da passkey mostra ANTES do toque — derivado só do documento (nunca de campo livre). */
export function textoDaTela(doc, { nomeAmbiente = "HOMOLOGAÇÃO" } = {}) {
  return [`${doc.acao === "registrar" ? "REGISTRAR" : "REVOGAR"} chave do D3 na Central de ${nomeAmbiente} (${doc.projeto})`,
    `chave_id ${doc.chave_id} · documento nº ${doc.seq} · aplicar até ${doc.aplicar_ate}`,
    doc.acao === "registrar" ? `A chave vale a partir do registro nº ${doc.registros_n + 1}` : `A chave vale só até o registro nº ${doc.registros_n} (o que vier depois com ela é falso)`,
    "Impressão da chave (compare com a que o Termux mostrou ao gerar o par):", impressaoEmGrupos(doc.impressao_sha256)].join("\n");
}
