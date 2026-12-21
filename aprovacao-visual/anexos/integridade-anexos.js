/* D6 · Demanda nº 20, etapa 6 — integridade de imagens, áudios e anexos (achados G-3 e G-10 do parecer D5 1dacd07).
 *
 * Um só formato para levar JUNTOS, sem perder nada no caminho: imagem original, recorte, imagem marcada, áudio, texto,
 * projeto e versão de referência. Formato "sol.anexos-d6/1" (contrato em aprovacao-visual/anexos/CONTRATO-ANEXOS-D6.md).
 *
 *  - SHA-256 sempre sobre os BYTES do arquivo (o mesmo que o D4 confere no servidor e o D8 grava no IndexedDB), em hexadecimal.
 *    Registros anteriores (hash calculado sobre o texto do data URL) continuam valendo: conferirHash() reconhece os dois e diz qual.
 *  - Nada é descartado em silêncio: o que não puder seguir (corrompido, vazio, tipo não aceito, grande demais) fica em
 *    `preservados` com o conteúdo original intacto e um aviso claro em `avisos`. Duplicados viram um anexo só, com os papéis somados.
 *  - Saídas para os adaptadores que JÁ EXISTEM (nenhum arquivo do D4 ou do D8 é alterado):
 *      D4  dePedidoCapturaD6(pedido) ← paraPedidoD4(pacote)        (leva todos os papéis)
 *      D4  deMensagemD6(mensagem, pacote) ← paraMensagemD4(pacote)  (só marcada + áudio; o resto vem em `fora`, nunca some)
 *      D8  ClienteEstudio.Anexos.guardar(arquivo, print) ← paraArquivosD8(pacote)
 *    e conferências de recebimento (conferirSaidaD4 / conferirSaidaD8) que provam que o adaptador ficou com os MESMOS bytes.
 *
 * UMD, sem dependências: navegador (window.IntegridadeAnexosD6) e Node (require). Não envia nada, não grava nada, não publica.
 */
(function (raiz, fabrica) {
  const api = fabrica(raiz);
  if (typeof module !== "undefined" && module.exports) module.exports = api; else raiz.IntegridadeAnexosD6 = api;
})(typeof globalThis !== "undefined" ? globalThis : this, function (raiz) {
  "use strict";

  const FORMATO = "sol.anexos-d6/1";
  const PAPEIS = ["original", "recorte", "marcada", "audio", "texto", "print", "imagem"];
  // mesmos tipos e limites do canal do D4 (CONTRATO-JOANA-ESTUDIO-2.0 §1: 25 MB por arquivo, 10 por mensagem)
  const TIPOS = ["image/png", "image/jpeg", "image/webp", "image/gif", "application/pdf", "text/plain",
    "audio/webm", "audio/ogg", "audio/mp4", "audio/mpeg", "audio/wav"];
  const LIMITES = Object.freeze({
    arquivo: 25 * 1024 * 1024,   // bytes por arquivo (D4 e captura do D6)
    anexos: 10,                  // anexos por mensagem (D4 e captura do D6)
    texto: 3800,                 // texto da mensagem: o D4 corta em 4000 depois de juntar "[projeto …, versão …]"
    audio_s: 600,                // o D4 guarda a duração entre 1 e 600 s
  });

  class Recusa extends Error { constructor(codigo, motivo) { super(motivo); this.codigo = codigo; this.motivo = motivo; } }

  // ---------- bytes ----------
  const B64 = "ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789+/";
  const B64_REV = (() => { const t = new Int16Array(128).fill(-1); for (let i = 0; i < 64; i++) t[B64.charCodeAt(i)] = i; t[45] = 62; t[95] = 63; return t; })();
  function deBase64(s) {
    const t = String(s).replace(/[\s]/g, "").replace(/=+$/, "");
    if (t.length % 4 === 1) throw new Recusa(422, "base64 com tamanho impossível (arquivo cortado)");
    const out = new Uint8Array(Math.floor(t.length * 3 / 4));
    let o = 0, acc = 0, n = 0;
    for (let i = 0; i < t.length; i++) {
      const c = t.charCodeAt(i), v = c < 128 ? B64_REV[c] : -1;
      if (v < 0) throw new Recusa(422, "base64 com caractere inválido na posição " + i);
      acc = (acc << 6) | v; n += 6;
      if (n >= 8) { n -= 8; out[o++] = (acc >> n) & 255; }
    }
    return out.subarray(0, o);
  }
  function paraBase64(b) {
    let s = "", i = 0;
    for (; i + 2 < b.length; i += 3) { const x = (b[i] << 16) | (b[i + 1] << 8) | b[i + 2]; s += B64[x >> 18] + B64[(x >> 12) & 63] + B64[(x >> 6) & 63] + B64[x & 63]; }
    if (i < b.length) { const x = (b[i] << 16) | ((b[i + 1] || 0) << 8); s += B64[x >> 18] + B64[(x >> 12) & 63] + (i + 1 < b.length ? B64[(x >> 6) & 63] : "=") + "="; }
    return s;
  }
  const utf8 = (t) => new TextEncoder().encode(String(t));

  /** data URL → { tipo (sem parâmetros), parametros, base64:boolean, bytes }. Recusa 422 se ilegível. */
  function lerDataUrl(u) {
    const s = String(u == null ? "" : u);
    const m = /^data:([^,]*?),/i.exec(s);
    if (!m) throw new Recusa(422, s.startsWith("ref:") ? "sem conteúdo: só a referência " + s.slice(0, 40) : "não é um data URL");
    const partes = m[1].split(";"), tipo = (partes[0] || "text/plain").trim().toLowerCase();
    const base64 = partes.slice(1).some((p) => p.trim().toLowerCase() === "base64");
    const corpo = s.slice(m[0].length);
    let bytes;
    if (base64) bytes = deBase64(corpo);
    else { try { bytes = utf8(decodeURIComponent(corpo)); } catch (_) { throw new Recusa(422, "data URL com escape inválido"); } }
    return { tipo, parametros: partes.slice(1).filter((p) => p.trim().toLowerCase() !== "base64"), base64, bytes };
  }
  const dataUrl = (tipo, bytes) => "data:" + tipo + ";base64," + paraBase64(bytes);

  // ---------- SHA-256 (WebCrypto; sem ela — página fora de https — usa a implementação abaixo, com o MESMO resultado) ----------
  const hex = (b) => Array.from(b, (x) => x.toString(16).padStart(2, "0")).join("");
  const K256 = new Uint32Array([0x428a2f98, 0x71374491, 0xb5c0fbcf, 0xe9b5dba5, 0x3956c25b, 0x59f111f1, 0x923f82a4, 0xab1c5ed5, 0xd807aa98, 0x12835b01, 0x243185be, 0x550c7dc3,
    0x72be5d74, 0x80deb1fe, 0x9bdc06a7, 0xc19bf174, 0xe49b69c1, 0xefbe4786, 0x0fc19dc6, 0x240ca1cc, 0x2de92c6f, 0x4a7484aa, 0x5cb0a9dc, 0x76f988da, 0x983e5152, 0xa831c66d,
    0xb00327c8, 0xbf597fc7, 0xc6e00bf3, 0xd5a79147, 0x06ca6351, 0x14292967, 0x27b70a85, 0x2e1b2138, 0x4d2c6dfc, 0x53380d13, 0x650a7354, 0x766a0abb, 0x81c2c92e, 0x92722c85,
    0xa2bfe8a1, 0xa81a664b, 0xc24b8b70, 0xc76c51a3, 0xd192e819, 0xd6990624, 0xf40e3585, 0x106aa070, 0x19a4c116, 0x1e376c08, 0x2748774c, 0x34b0bcb5, 0x391c0cb3, 0x4ed8aa4a,
    0x5b9cca4f, 0x682e6ff3, 0x748f82ee, 0x78a5636f, 0x84c87814, 0x8cc70208, 0x90befffa, 0xa4506ceb, 0xbef9a3f7, 0xc67178f2]);
  function sha256Js(dados) {
    const l = dados.length, total = ((l + 9 + 63) >> 6) << 6, m = new Uint8Array(total);
    m.set(dados); m[l] = 0x80; const bits = l * 8, dv = new DataView(m.buffer);
    dv.setUint32(total - 4, bits >>> 0); dv.setUint32(total - 8, Math.floor(bits / 4294967296));
    const h = new Uint32Array([0x6a09e667, 0xbb67ae85, 0x3c6ef372, 0xa54ff53a, 0x510e527f, 0x9b05688c, 0x1f83d9ab, 0x5be0cd19]), w = new Uint32Array(64);
    const r = (x, n) => (x >>> n) | (x << (32 - n));
    for (let p = 0; p < total; p += 64) {
      for (let i = 0; i < 16; i++) w[i] = dv.getUint32(p + i * 4);
      for (let i = 16; i < 64; i++) { const a = w[i - 15], b = w[i - 2]; w[i] = (w[i - 16] + (r(a, 7) ^ r(a, 18) ^ (a >>> 3)) + w[i - 7] + (r(b, 17) ^ r(b, 19) ^ (b >>> 10))) >>> 0; }
      let [a, b, c, d, e, f, g, k] = h;
      for (let i = 0; i < 64; i++) {
        const t1 = (k + (r(e, 6) ^ r(e, 11) ^ r(e, 25)) + ((e & f) ^ (~e & g)) + K256[i] + w[i]) >>> 0;
        const t2 = ((r(a, 2) ^ r(a, 13) ^ r(a, 22)) + ((a & b) ^ (a & c) ^ (b & c))) >>> 0;
        k = g; g = f; f = e; e = (d + t1) >>> 0; d = c; c = b; b = a; a = (t1 + t2) >>> 0;
      }
      h[0] += a; h[1] += b; h[2] += c; h[3] += d; h[4] += e; h[5] += f; h[6] += g; h[7] += k;
    }
    const out = new Uint8Array(32), ov = new DataView(out.buffer); h.forEach((x, i) => ov.setUint32(i * 4, x)); return hex(out);
  }
  async function sha256(bytes) {
    const sub = raiz.crypto && raiz.crypto.subtle;
    if (sub) { try { return hex(new Uint8Array(await sub.digest("SHA-256", bytes))); } catch (_) { /* segue para a implementação local */ } }
    return sha256Js(bytes);
  }
  /** O hash do D6 a partir da etapa 6: "sha256:" + SHA-256 dos BYTES do arquivo. Texto que não é data URL: dos bytes UTF-8 do texto. */
  async function hashD6(conteudo) {
    let b; try { b = lerDataUrl(conteudo).bytes; } catch (_) { b = utf8(conteudo); }
    return "sha256:" + await sha256(b);
  }
  /** Como o D6 calculava até a etapa 5 (sobre o TEXTO do data URL). Só para conferir registros anteriores. */
  const hashLegado = async (conteudo) => "sha256:" + await sha256(utf8(conteudo));
  /** Confere um hash guardado contra o conteúdo: metodo "bytes" (padrão novo), "legado_texto" (registro anterior) ou null (não confere). */
  async function conferirHash(hash, conteudo) {
    const h = String(hash || "").replace(/^sha256:/, "").toLowerCase();
    if (!/^[0-9a-f]{64}$/.test(h)) return { ok: false, metodo: null, motivo: "hash ausente ou fora do formato" };
    try { if (h === (await sha256(lerDataUrl(conteudo).bytes))) return { ok: true, metodo: "bytes" }; } catch (_) { /* conteúdo ilegível: tenta o legado */ }
    if (h === (await sha256(utf8(conteudo)))) return { ok: true, metodo: "legado_texto" };
    return { ok: false, metodo: null, motivo: "o hash não confere com o conteúdo" };
  }

  // ---------- tipo pelo conteúdo (os primeiros bytes), não pelo rótulo ----------
  const tem = (b, i, ...xs) => xs.every((x, j) => b[i + j] === x);
  const asc = (b, i, s) => tem(b, i, ...Array.from(s, (c) => c.charCodeAt(0)));
  function farejar(b) {
    if (!b || !b.length) return null;
    if (tem(b, 0, 0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a)) return "image/png";
    if (tem(b, 0, 0xff, 0xd8, 0xff)) return "image/jpeg";
    if (asc(b, 0, "GIF87a") || asc(b, 0, "GIF89a")) return "image/gif";
    if (asc(b, 0, "RIFF") && asc(b, 8, "WEBP")) return "image/webp";
    if (asc(b, 0, "RIFF") && asc(b, 8, "WAVE")) return "audio/wav";
    if (asc(b, 0, "%PDF-")) return "application/pdf";
    if (tem(b, 0, 0x1a, 0x45, 0xdf, 0xa3)) return "audio/webm";
    if (asc(b, 0, "OggS")) return "audio/ogg";
    if (asc(b, 4, "ftyp")) return "audio/mp4";
    if (asc(b, 0, "ID3") || (b[0] === 0xff && (b[1] & 0xe0) === 0xe0)) return "audio/mpeg";
    try { const t = new TextDecoder("utf-8", { fatal: true }).decode(b); if (/^\s*(<\?xml[^>]*>\s*)?(<!--[\s\S]*?-->\s*)*<svg[\s>]/i.test(t)) return "image/svg+xml"; if (!/\u0000/.test(t)) return "text/plain"; } catch (_) { /* binário desconhecido */ }
    return null;
  }
  // arquivo cortado no meio (download, cópia ou gravação interrompidos) ou com a estrutura quebrada.
  // Correções 4761702 (I-1, I-2): cada formato é percorrido pela própria estrutura; um bloco que declara mais bytes do que o
  // arquivo tem, ou que não chega à marca de fim, é cortado. Antes só PNG, JPEG e GIF (este pelos últimos 16 bytes) eram conferidos.
  const u32le = (b, i) => (b[i] | (b[i + 1] << 8) | (b[i + 2] << 16) | (b[i + 3] << 24)) >>> 0;
  const u32be = (b, i) => ((b[i] << 24) | (b[i + 1] << 16) | (b[i + 2] << 8) | b[i + 3]) >>> 0;
  function gifCortado(b) {   // percorre os blocos até o 0x3B do fim; dado que acaba antes, ou bloco desconhecido, é cortado/corrompido
    if (b.length < 13) return true;
    let p = 13; if (b[10] & 0x80) p += 3 * (1 << ((b[10] & 7) + 1));
    const sub = () => { for (;;) { if (p >= b.length) return false; const n = b[p]; p += 1 + n; if (n === 0) return true; } };
    for (;;) {
      if (p >= b.length) return true;
      const x = b[p];
      if (x === 0x3b) return false;
      if (x === 0x21) { p += 2; if (!sub()) return true; continue; }
      if (x === 0x2c) { p += 10; if (p > b.length) return true; const f = b[p - 1]; if (f & 0x80) p += 3 * (1 << ((f & 7) + 1)); p += 1; if (!sub()) return true; continue; }
      return true;
    }
  }
  function riffCortado(b, ondeDados) {   // WAV e WebP: o tamanho do RIFF (e do bloco "data" do WAV) não pode passar do arquivo
    if (b.length < 12) return true;
    const d = u32le(b, 4); if (d !== 0 && d !== 0xffffffff && d + 8 > b.length) return true;
    if (!ondeDados) return false;
    for (let p = 12; p + 8 <= b.length;) {
      const t = u32le(b, p + 4);
      if (asc(b, p, "data")) return t !== 0 && t !== 0xffffffff && p + 8 + t > b.length;
      p += 8 + t + (t & 1);
    }
    return true;   // WAV sem bloco de dados
  }
  function vint(b, i, tamanho) {   // número de tamanho variável do EBML (WebM); tamanho=true tira o marcador e reconhece "desconhecido"
    const x = b[i]; if (x === undefined || x === 0) return null;
    let n = 1, m = 0x80; while (!(x & m)) { n++; m >>= 1; }
    if (i + n > b.length) return null;
    let v = tamanho ? x & (m - 1) : x, uns = (x & (m - 1)) === m - 1;
    for (let k = 1; k < n; k++) { v = v * 256 + b[i + k]; if (b[i + k] !== 0xff) uns = false; }
    return { v, n, desconhecido: !!tamanho && uns };
  }
  function webmCortado(b) {
    const cab = vint(b, 4, true); if (!tem(b, 0, 0x1a, 0x45, 0xdf, 0xa3) || !cab || cab.desconhecido) return true;
    const fimCab = 4 + cab.n + cab.v; if (fimCab > b.length) return true;
    let doc = null;   // o cabeçalho precisa dizer que é WebM/Matroska (DocType 0x4282)
    for (let p = 4 + cab.n; p < fimCab;) { const id = vint(b, p, false); if (!id) return true; const t = vint(b, p + id.n, true); if (!t) return true;
      const ini = p + id.n + t.n; if (id.v === 0x4282) doc = String.fromCharCode(...b.subarray(ini, Math.min(ini + t.v, fimCab))); p = ini + t.v; }
    if (doc !== "webm" && doc !== "matroska") return true;
    const seg = vint(b, fimCab, false); if (!seg || seg.v !== 0x18538067) return true;
    const ts = vint(b, fimCab + seg.n, true); if (!ts) return true;
    let p = fimCab + seg.n + ts.n; if (!ts.desconhecido && p + ts.v > b.length) return true;
    const CONTEM = [0x18538067, 0x1f43b675, 0xa0];   // segmento, cluster e grupo de bloco: entra nos filhos
    while (p < b.length) {
      const id = vint(b, p, false); if (!id) return true;
      const t = vint(b, p + id.n, true); if (!t) return true;
      const ini = p + id.n + t.n;
      if (t.desconhecido || CONTEM.includes(id.v)) { if (!t.desconhecido && ini + t.v > b.length) return true; p = ini; continue; }
      if (ini + t.v > b.length) return true;   // bloco de áudio (ou outro) que termina depois do fim: gravação interrompida
      p = ini + t.v;
    }
    return false;
  }
  const BR = { "1-1": [0, 32, 64, 96, 128, 160, 192, 224, 256, 288, 320, 352, 384, 416, 448], "1-2": [0, 32, 48, 56, 64, 80, 96, 112, 128, 160, 192, 224, 256, 320, 384],
    "1-3": [0, 32, 40, 48, 56, 64, 80, 96, 112, 128, 160, 192, 224, 256, 320], "2-3": [0, 32, 48, 56, 64, 80, 96, 112, 128, 144, 160, 176, 192, 224, 256],
    "2-2": [0, 8, 16, 24, 32, 40, 48, 56, 64, 80, 96, 112, 128, 144, 160] };
  const SR = { 3: [44100, 48000, 32000], 2: [22050, 24000, 16000], 0: [11025, 12000, 8000] };
  function mp3Cortado(b) {   // pula o ID3v2 e percorre os quadros MPEG pelo tamanho que cada cabeçalho declara
    let p = 0, quadros = 0;
    if (asc(b, 0, "ID3")) { if (b.length < 10) return true; p = 10 + ((b[6] & 127) << 21 | (b[7] & 127) << 14 | (b[8] & 127) << 7 | (b[9] & 127)) + (b[5] & 0x10 ? 10 : 0); if (p > b.length) return true; }
    while (p < b.length) {
      if (quadros && asc(b, p, "TAG") && p + 128 === b.length) return false;   // ID3v1 no fim
      if (p + 4 > b.length) return true;
      if (b[p] !== 0xff || (b[p + 1] & 0xe0) !== 0xe0) return true;
      const ver = (b[p + 1] >> 3) & 3, cam = (b[p + 1] >> 1) & 3, bi = b[p + 2] >> 4, si = (b[p + 2] >> 2) & 3, pad = (b[p + 2] >> 1) & 1;
      if (ver === 1 || cam === 0 || bi === 0 || bi === 15 || si === 3) return true;
      const camada = 4 - cam, br = BR[(ver === 3 ? 1 : 2) + "-" + (ver === 3 ? camada : camada === 1 ? 3 : 2)][bi] * 1000, sr = SR[ver][si];
      const tam = camada === 1 ? (Math.floor(12 * br / sr) + pad) * 4 : Math.floor((camada === 3 && ver !== 3 ? 72 : 144) * br / sr) + pad;
      if (tam < 4 || p + tam > b.length) return true;
      p += tam; quadros++;
    }
    return quadros === 0;
  }
  function oggCortado(b) {   // páginas OggS: cada uma declara o próprio tamanho; a última precisa marcar o fim do fluxo
    let p = 0, fim = false;
    while (p < b.length) {
      if (!asc(b, p, "OggS") || p + 27 > b.length) return true;
      const n = b[p + 26]; if (p + 27 + n > b.length) return true;
      let corpo = 0; for (let k = 0; k < n; k++) corpo += b[p + 27 + k];
      fim = !!(b[p + 5] & 4); p += 27 + n + corpo; if (p > b.length) return true;
    }
    return !fim;
  }
  function mp4Cortado(b) {   // caixas de topo: tamanho de 32 ou 64 bits; caixa que passa do fim é cortada
    let p = 0, caixas = 0;
    while (p < b.length) {
      if (p + 8 > b.length) return true;
      let t = u32be(b, p); if (t === 1) { if (p + 16 > b.length) return true; t = u32be(b, p + 8) * 4294967296 + u32be(b, p + 12); } else if (t === 0) t = b.length - p;
      if (t < 8 || p + t > b.length) return true;
      p += t; caixas++;
    }
    return caixas === 0;
  }
  function cortado(tipo, b) {
    if (tipo === "image/png") { for (let i = b.length - 8; i >= Math.max(8, b.length - 64); i--) if (asc(b, i, "IEND")) return false; return true; }
    if (tipo === "image/jpeg") { for (let i = b.length - 2; i >= Math.max(2, b.length - 64); i--) if (b[i] === 0xff && b[i + 1] === 0xd9) return false; return true; }
    if (tipo === "image/gif") return gifCortado(b);
    if (tipo === "image/webp") return riffCortado(b, false);
    if (tipo === "audio/wav") return riffCortado(b, true);
    if (tipo === "audio/webm") return webmCortado(b);
    if (tipo === "audio/mpeg") return mp3Cortado(b);
    if (tipo === "audio/ogg") return oggCortado(b);
    if (tipo === "audio/mp4") return mp4Cortado(b);
    return false;
  }
  // corta texto sem partir um caractere em dois (emoji e outros pares UTF-16): correções 4761702, I-6
  function cortarTexto(t, n) { let r = String(t).slice(0, n); const c = r.charCodeAt(r.length - 1); if (c >= 0xd800 && c <= 0xdbff) r = r.slice(0, -1); return r; }
  const tipoBase = (t) => { const x = String(t || "").split(";")[0].trim().toLowerCase(); return x === "image/jpg" ? "image/jpeg" : x === "audio/x-wav" || x === "audio/wave" ? "audio/wav" : x === "audio/mp3" ? "audio/mpeg" : x === "audio/x-m4a" || x === "audio/m4a" ? "audio/mp4" : x; };
  const EXT = { "image/png": "png", "image/jpeg": "jpg", "image/webp": "webp", "image/gif": "gif", "application/pdf": "pdf", "text/plain": "txt",
    "audio/webm": "webm", "audio/ogg": "ogg", "audio/mp4": "m4a", "audio/mpeg": "mp3", "audio/wav": "wav" };
  const PAPEL_ESPERA = { original: "image/", recorte: "image/", marcada: "image/", print: "image/", imagem: "image/", audio: "audio/", texto: "text/plain" };
  const NOME_PAPEL = { original: "imagem original", recorte: "recorte", marcada: "imagem marcada", audio: "áudio", texto: "texto", print: "print", imagem: "imagem" };
  const limpaNome = (n, papel, tipo) => {
    const base = String(n || NOME_PAPEL[papel] || "anexo").replace(/[^\wÀ-ú .-]/g, "").replace(/\.[a-z0-9]{2,4}$/i, "").trim().slice(0, 120) || "anexo";
    return base + "." + (EXT[tipo] || "bin");
  };

  // ---------- pacote conjunto ----------
  /**
   * itens: [{ papel, dados (data URL), nome?, hash? (o que o D6 já tinha registrado), duracao?, largura?, altura?, regiao?, de? ("original") }]
   * Devolve o pacote "sol.anexos-d6/1". Nunca lança por causa de UM anexo: o problemático vai para `preservados`, com aviso.
   */
  async function montar({ origem = "d6", autor = null, projeto = null, versao = null, referencia = null, texto = "", itens = [], agora = new Date().toISOString() } = {}) {
    const avisos = [], anexos = [], preservados = [];
    const avisar = (codigo, txt, extra = {}) => avisos.push({ codigo, texto: txt, ...extra });
    const preservar = (it, codigo, motivo) => {
      preservados.push({ papel: it.papel || null, nome: it.nome || null, codigo, motivo, dados: it.dados == null ? null : it.dados, hash_registrado: it.hash || null });
      avisar("preservado", `${NOME_PAPEL[it.papel] || "Anexo"}${it.nome ? " “" + it.nome + "”" : ""} não pode seguir: ${motivo}. O conteúdo foi guardado sem mudança no pacote (preservados) para tentar de novo.`, { papel: it.papel || null, status: codigo });
    };
    for (const it of Array.isArray(itens) ? itens : []) {
      if (!it || it.dados == null || it.dados === "") { if (it && it.papel) preservar(it, 422, "veio sem conteúdo"); continue; }
      if (!PAPEIS.includes(it.papel)) { preservar(it, 422, "papel desconhecido (" + it.papel + ")"); continue; }
      let lido;
      try { lido = lerDataUrl(it.dados); } catch (e) { preservar(it, e.codigo || 422, "arquivo ilegível (" + (e.motivo || e.message) + ")"); continue; }
      const b = lido.bytes;
      if (!b.length) { preservar(it, 422, "arquivo vazio (0 bytes)"); continue; }
      if (b.length > LIMITES.arquivo) { preservar(it, 413, `arquivo de ${(b.length / 1048576).toFixed(1)} MB, acima do limite de 25 MB por arquivo`); continue; }
      const declarado = tipoBase(lido.tipo), real = farejar(b);
      if (!real || !TIPOS.includes(real)) { preservar(it, 415, real === "image/svg+xml" ? "imagem em SVG, formato que o canal não aceita (só PNG, JPEG, WebP e GIF); envie um print ou uma captura da tela" : `formato não aceito pelo canal (declarado ${declarado || "nenhum"}${real ? ", conteúdo " + real : ", conteúdo desconhecido"})`); continue; }
      if (!real.startsWith(PAPEL_ESPERA[it.papel]) && !(it.papel === "texto" && real === "text/plain")) { preservar(it, 415, `o conteúdo (${real}) não combina com o papel ${NOME_PAPEL[it.papel]}`); continue; }
      if (cortado(real, b)) { preservar(it, 422, "arquivo corrompido (cortado antes do fim ou com a estrutura quebrada)"); continue; }
      const sha = await sha256(b);
      if (declarado !== real) avisar("tipo_corrigido", `${NOME_PAPEL[it.papel]}: rotulado como ${declarado || "sem tipo"}, mas o conteúdo é ${real}. Segue como ${real}, bytes sem mudança.`, { papel: it.papel });
      // registro anterior: o hash que o D6 já tinha (texto do data URL até a etapa 5) continua aceito e fica anotado
      let registrado = null;
      if (it.hash) {
        const c = await conferirHash(it.hash, it.dados);
        registrado = { hash: String(it.hash), metodo: c.ok ? c.metodo : "nao_confere" };
        if (!c.ok) avisar("hash_registrado_diferente", `${NOME_PAPEL[it.papel]}: o hash registrado antes (${String(it.hash).slice(0, 19)}…) não confere com o conteúdo; vale o SHA-256 dos bytes.`, { papel: it.papel });
      }
      const dup = anexos.find((a) => a.sha256 === sha);
      if (dup) {
        if (!dup.papeis.includes(it.papel)) dup.papeis.push(it.papel);
        avisar("duplicado", `${NOME_PAPEL[it.papel]} tem os mesmos bytes de ${dup.id} (${NOME_PAPEL[dup.papel]}): vai um arquivo só, com os dois papéis.`, { papel: it.papel, anexo: dup.id });
        continue;
      }
      const a = { id: "A" + (anexos.length + 1), papel: it.papel, papeis: [it.papel], nome: limpaNome(it.nome, it.papel, real), tipo: real, tamanho: b.length,
        sha256: sha, hash: "sha256:" + sha, dados: declarado === real ? it.dados : dataUrl(real, b) };
      if (registrado && registrado.hash.replace(/^sha256:/, "") !== sha) a.hash_registrado = registrado;
      if (it.papel === "audio") {
        const d = Number(it.duracao);
        if (!(d > 0)) avisar("duracao_desconhecida", "Áudio sem duração informada: o canal registra 1 s; o arquivo segue inteiro.", { papel: "audio" });
        else if (d > LIMITES.audio_s) avisar("duracao_acima", `Áudio de ${Math.round(d)} s: o canal registra no máximo ${LIMITES.audio_s} s na ficha; o arquivo segue inteiro.`, { papel: "audio" });
        a.duracao = d > 0 ? Math.round(d * 10) / 10 : null;
      }
      if (it.largura) a.largura = it.largura; if (it.altura) a.altura = it.altura;
      if (it.regiao) a.regiao = it.regiao;
      anexos.push(a);
    }
    // recorte e marcada apontam para a original (pelos bytes); sem a original no pacote, vale o hash informado
    const orig = anexos.find((a) => a.papeis.includes("original"));
    for (const a of anexos) if (a.papel === "recorte" || a.papel === "marcada") {
      const it = itens.find((x) => x && x.papel === a.papel && x.hash_original);
      const ho = orig ? orig.hash : it ? String(it.hash_original) : null;
      if (ho) a.hash_original = ho;
      if (orig) a.original = orig.id;
      else avisar("sem_original", `${NOME_PAPEL[a.papel]} sem a imagem original no pacote${ho ? "; segue a referência " + ho.slice(0, 19) + "…" : ""}.`, { papel: a.papel });
    }
    // texto: o que passa do limite da mensagem vai inteiro como arquivo de texto (nada cortado em silêncio)
    let t = String(texto == null ? "" : texto).trim(), textoIntegral = null;
    if (t.length > LIMITES.texto) {
      const b = utf8(t), sha = await sha256(b);
      textoIntegral = { id: "A" + (anexos.length + 1), papel: "texto", papeis: ["texto"], nome: "texto-completo.txt", tipo: "text/plain", tamanho: b.length, sha256: sha, hash: "sha256:" + sha, dados: dataUrl("text/plain", b) };
      anexos.push(textoIntegral);
      avisar("texto_longo", `Texto com ${t.length} caracteres: a mensagem leva os primeiros ${LIMITES.texto - 60} e o texto inteiro vai no anexo texto-completo.txt.`, { papel: "texto" });
      t = cortarTexto(t, LIMITES.texto - 60).trimEnd() + " … (continua no anexo texto-completo.txt)";
    }
    if (!projeto) avisar("sem_projeto", "Pacote sem projeto: o canal só aceita com o projeto aberto no Estúdio.");
    if (!versao && !(referencia && referencia.versao_d6)) avisar("sem_versao", "Pacote sem versão de referência.");
    if (anexos.length > LIMITES.anexos) avisar("acima_de_10", `${anexos.length} anexos: o canal aceita ${LIMITES.anexos} por mensagem. Use dividir(): vão em ${Math.ceil(anexos.length / LIMITES.anexos)} mensagens, nenhuma imagem fica de fora.`);
    if (!t && !anexos.length) avisar("vazio", "Nada para enviar.");
    return { formato: FORMATO, origem, autor, criado_em: agora, projeto: projeto ? String(projeto) : null, versao: versao == null ? null : String(versao), referencia: referencia || null,
      texto: t, texto_integral: textoIntegral ? textoIntegral.id : null, anexos, preservados, avisos,
      completo: preservados.length === 0, publicacao_autorizada: false };
  }

  /** Mais de 10 anexos: parte em mensagens de até 10, cada uma com o mesmo projeto/versão e "(parte i/n)". A original vai na 1ª.
   *  Correções 4761702 (I-5): todas as partes levam o mesmo `grupo` e, da 2ª em diante, a referência da parte 1, o começo do texto
   *  e um aviso de continuação (os avisos e os preservados completos ficam na parte 1, sem repetir conteúdo). */
  function dividir(p, max = LIMITES.anexos) {
    if (p.anexos.length <= max) return [p];
    const ordem = [...p.anexos].sort((a, b) => (b.papel === "original") - (a.papel === "original"));
    const n = Math.ceil(ordem.length / max), out = [];
    const grupo = "G-" + sha256Js(utf8(p.anexos.map((a) => a.sha256).join(":") + "|" + (p.criado_em || ""))).slice(0, 12);
    const inicio = cortarTexto(String(p.texto || "").replace(/\s+/g, " "), 120).trim();
    for (let i = 0; i < n; i++) {
      const parte = { n: i + 1, de: n, grupo, primeira: grupo + "/1" };
      const texto = i ? `(parte ${i + 1}/${n} do pacote ${grupo}; começa na parte 1${inicio ? ": “" + inicio + (p.texto.length > inicio.length ? "…" : "") + "”" : ""})` : (p.texto + " " + `(parte 1/${n} do pacote ${grupo})`).trim();
      const avisos = i ? [{ codigo: "continuacao", texto: `Parte ${i + 1} de ${n} do pacote ${grupo}. O texto completo, os avisos (${p.avisos.length}) e os anexos preservados (${p.preservados.length}) estão na parte 1.`, grupo, parte: i + 1 }] : p.avisos;
      out.push({ ...p, texto, anexos: ordem.slice(i * max, (i + 1) * max), parte, avisos, preservados: i ? [] : p.preservados });
    }
    return out;
  }

  /** Confere de novo cada anexo do pacote (bytes → SHA-256). Serve para quem recebe o pacote por postMessage. */
  async function conferirPacote(p) {
    const falhas = [];
    if (!p || p.formato !== FORMATO) return { ok: false, falhas: [{ motivo: "formato desconhecido: " + (p && p.formato) }] };
    for (const a of p.anexos || []) {
      try { const b = lerDataUrl(a.dados).bytes, h = await sha256(b); if (h !== a.sha256) falhas.push({ anexo: a.id, motivo: "SHA-256 não confere" }); if (b.length !== a.tamanho) falhas.push({ anexo: a.id, motivo: "tamanho não confere" }); }
      catch (e) { falhas.push({ anexo: a.id, motivo: e.motivo || e.message }); }
    }
    return { ok: !falhas.length, falhas };
  }

  // ---------- de onde vêm os itens (formatos que o D6 já produz) ----------
  /** Mensagem da marcação (evento "mensagem" do D6) + a versão marcada → itens do pacote. */
  function daMarcacao({ imagem, hash_marcada, audio, duracao, original, hash_original }) {
    const itens = [];
    if (original) itens.push({ papel: "original", dados: original, hash: hash_original || null, nome: "original" });
    if (imagem) itens.push({ papel: "marcada", dados: imagem, hash: hash_marcada || null, nome: "marcada", hash_original: hash_original || null });
    if (audio) itens.push({ papel: "audio", dados: typeof audio === "string" ? audio : audio.dados, hash: typeof audio === "object" ? audio.hash : null, duracao: duracao || (audio && audio.duracao), nome: "audio" });
    return itens;
  }
  /** Pedido da captura ("sol.captura/1": captura|print|imagem|regiao|marcada|audio) → itens do pacote. */
  function daCaptura(pedido) {
    const MAPA = { captura: "original", regiao: "recorte", marcada: "marcada", audio: "audio", print: "print", imagem: "imagem" };
    return (pedido && pedido.anexos || []).map((a) => ({ papel: MAPA[a.tipo] || a.tipo, dados: a.dados, hash: a.hash || null, nome: a.nome, duracao: a.duracao,
      largura: a.largura, altura: a.altura, regiao: a.origem && a.origem.regiao || null, hash_original: a.origem && a.origem.hash_original || null }));
  }

  // ---------- para os adaptadores que já existem ----------
  // mesmo arquivo com dois papéis (ex.: original sem marcação = marcada): o D4 trata como o papel mais específico
  const PRIORIDADE = ["marcada", "recorte", "audio", "texto", "print", "imagem", "original"];
  const TIPO_CAPTURA = { original: "captura", recorte: "regiao", marcada: "marcada", audio: "audio", print: "print", imagem: "imagem", texto: "texto" };
  /** → objeto no formato "sol.captura/1" que o D4 já lê com dePedidoCapturaD6 / canal.enviar({d6:{pedido}}). Todos os papéis vão. */
  function paraPedidoD4(p) {
    if (!p || p.formato !== FORMATO) throw new Recusa(422, "pacote fora do formato " + FORMATO);
    if (p.anexos.length > LIMITES.anexos) throw new Recusa(413, `${p.anexos.length} anexos: use dividir() e envie uma mensagem por parte`);
    return { formato: "sol.captura/1", autor: p.autor, criado_em: p.criado_em, texto: p.texto, projeto: p.projeto, versao: p.versao, publicacao_autorizada: false,
      anexos: p.anexos.map((a) => ({ tipo: TIPO_CAPTURA[PRIORIDADE.find((x) => a.papeis.includes(x)) || a.papel], nome: a.nome.replace(/\.[a-z0-9]+$/i, ""), hash: a.hash, sha256: a.sha256, dados: a.dados,
        duracao: a.duracao || null, origem: a.hash_original ? { hash_original: a.hash_original, ...(a.regiao ? { regiao: a.regiao } : {}) } : null })) };
  }
  /**
   * → { mensagem, pacote } no formato que o D4 já lê com deMensagemD6 (`sol.aprovacao-visual/1`): imagem marcada + áudio.
   * Esse caminho do D4 só conhece esses dois papéis; os demais voltam em `fora` (para irem por paraPedidoD4), nunca somem.
   */
  function paraMensagemD4(p, { id = "G-" + Date.now() } = {}) {
    if (!p || p.formato !== FORMATO) throw new Recusa(422, "pacote fora do formato " + FORMATO);
    const marc = p.anexos.find((a) => a.papeis.includes("marcada")), aud = p.anexos.find((a) => a.papeis.includes("audio"));
    const envio = marc ? { id: "E-" + marc.sha256.slice(0, 12), imagem: marc.dados, hash_original: marc.hash_original || null, hash_marcada: marc.hash } : null;
    const fora = p.anexos.filter((a) => a !== marc && a !== aud).map((a) => ({ id: a.id, papel: a.papel, nome: a.nome }));
    return {
      mensagem: { id, autor: p.autor, texto: p.texto, envio: envio ? envio.id : null, versao: p.versao || (p.referencia && p.referencia.versao_d6) || null,
        audio: aud ? { dados: aud.dados, duracao: aud.duracao || 1, hash: aud.hash, tipo: aud.tipo } : null },
      pacote: { formato: "sol.aprovacao-visual/1", envios: envio ? [envio] : [] }, fora,
    };
  }
  /** → arquivos para ClienteEstudio.Anexos.guardar(arquivo, print) do D8 (que grava os bytes e calcula o SHA-256 deles). */
  function paraArquivosD8(p) {
    if (!p || p.formato !== FORMATO) throw new Recusa(422, "pacote fora do formato " + FORMATO);
    return p.anexos.map((a) => {
      const bytes = lerDataUrl(a.dados).bytes;
      const arquivo = typeof raiz.File === "function" ? new raiz.File([bytes], a.nome, { type: a.tipo }) : { name: a.nome, type: a.tipo, bytes };
      return { arquivo, print: a.papeis.includes("print") || a.papeis.includes("original"), sha256: a.sha256, papel: a.papel, id: a.id };
    });
  }

  // ---------- conferência do que o adaptador recebeu ----------
  /** saida = retorno de dePedidoCapturaD6/deMensagemD6 ({texto, anexos:[{dados(base64), …}]}). Prova bytes iguais, um por um. */
  async function conferirSaidaD4(p, saida, { esperados } = {}) {
    const lista = esperados || p.anexos.map((a) => a.id);
    const quero = p.anexos.filter((a) => lista.includes(a.id));
    const recebidos = [];
    for (const r of (saida && saida.anexos) || []) { try { const b = deBase64(r.dados); recebidos.push({ sha256: await sha256(b), tamanho: b.length, nome: r.nome, origem: r.origem }); } catch (e) { recebidos.push({ erro: e.message, nome: r.nome }); } }
    const faltando = quero.filter((a) => !recebidos.some((r) => r.sha256 === a.sha256)).map((a) => ({ id: a.id, papel: a.papel, nome: a.nome }));
    const estranhos = recebidos.filter((r) => !quero.some((a) => a.sha256 === r.sha256));
    return { ok: !faltando.length && !estranhos.length && recebidos.length === quero.length, faltando, estranhos, recebidos };
  }
  /** metas = retornos de Anexos.guardar do D8 ({sha256, tamanho, tipo, nome}). */
  function conferirSaidaD8(p, metas) {
    const faltando = p.anexos.filter((a) => !(metas || []).some((m) => m && m.sha256 === a.sha256 && m.tamanho === a.tamanho)).map((a) => ({ id: a.id, papel: a.papel, nome: a.nome }));
    return { ok: !faltando.length && (metas || []).length === p.anexos.length, faltando };
  }
  /** Leva pelo adaptador do D4 e confere: se faltar ou mudar um byte, Recusa 409 e o pacote continua inteiro com quem chamou. */
  async function entregarD4(dePedidoCapturaD6, p, opcoes) {
    const saida = dePedidoCapturaD6(paraPedidoD4(p), opcoes);
    const c = await conferirSaidaD4(p, saida);
    if (!c.ok) throw new Recusa(409, "o adaptador não recebeu todos os anexos iguais: " + JSON.stringify(c.faltando) + " — nada foi enviado; o pacote continua guardado");
    return saida;
  }
  async function entregarD8(Anexos, p) {
    const metas = [];
    for (const f of paraArquivosD8(p)) metas.push(await Anexos.guardar(f.arquivo, f.print));
    const c = conferirSaidaD8(p, metas);
    if (!c.ok) throw new Recusa(409, "o D8 guardou anexos diferentes: " + JSON.stringify(c.faltando));
    return metas;
  }

  /** Aviso curto para a pessoa (uma linha por problema). */
  const resumoAvisos = (p) => (p.avisos || []).filter((a) => a.codigo !== "tipo_corrigido").map((a) => a.texto).join("\n");

  return { FORMATO, PAPEIS, TIPOS, LIMITES, Recusa, cortado, cortarTexto, lerDataUrl, dataUrl, deBase64, paraBase64, sha256, sha256Js, hashD6, hashLegado, conferirHash, farejar,
    montar, dividir, conferirPacote, daMarcacao, daCaptura, paraPedidoD4, paraMensagemD4, paraArquivosD8, conferirSaidaD4, conferirSaidaD8,
    entregarD4, entregarD8, resumoAvisos };
});
