// D6 · Demanda nº 20, etapa 6 — integridade de imagens, áudios e anexos (G-3 e G-10 do parecer D5 1dacd07).
// Uso: node --test aprovacao-visual/teste/anexos.test.mjs
// Os adaptadores do D4 (be0b5be) e do D8 (d65ff96) são LIDOS do git (git show) para uma pasta temporária e usados como estão:
// nenhum arquivo deles é alterado. Arquivos de teste gerados aqui (PNG, JPEG, WebM, WAV, PDF, texto), sem dados reais.
import { readFileSync } from "node:fs";
import { test } from "node:test";
import assert from "node:assert/strict";
import { createRequire } from "node:module";
import { execFileSync } from "node:child_process";
import { mkdtempSync, writeFileSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join, resolve, dirname } from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";
import { createHash, randomBytes } from "node:crypto";
import { deflateSync } from "node:zlib";

const AQUI = dirname(fileURLToPath(import.meta.url));
const RAIZ = process.env.D6_GIT || resolve(AQUI, "../..");   // D6_GIT: as mutações rodam numa cópia fora do git
const require = createRequire(import.meta.url);
const I = require("../anexos/integridade-anexos.js");
const REF_D4 = process.env.D4_REF || "be0b5be";
const REF_D8 = process.env.D8_REF || "d65ff96";
const TMP = mkdtempSync(join(tmpdir(), "d6-anexos-"));
process.on("exit", () => rmSync(TMP, { recursive: true, force: true }));
function doGit(ref, caminho, nome) {
  try { const t = execFileSync("git", ["-C", RAIZ, "show", `${ref}:${caminho}`], { encoding: "utf8", stdio: ["ignore", "pipe", "ignore"] }); const f = join(TMP, nome); writeFileSync(f, t); return f; }
  catch (_) { return null; }
}
const ARQ_D4 = doGit(REF_D4, "joana-estudio-d4/adaptador/canal-joana-d4.mjs", "canal-joana-d4.mjs");
const D4 = ARQ_D4 ? await import(pathToFileURL(ARQ_D4).href) : null;
const semD4 = !D4 && `adaptador do D4 ${REF_D4} não encontrado (git fetch origin claude/d4-joana-estudio-maestro)`;

// ---------- arquivos de teste ----------
const sha = (b) => createHash("sha256").update(b).digest("hex");
const crc = (b) => { let c, t = []; for (let n = 0; n < 256; n++) { c = n; for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1; t[n] = c >>> 0; } let x = 0xffffffff; for (const y of b) x = t[(x ^ y) & 255] ^ (x >>> 8); return (x ^ 0xffffffff) >>> 0; };
function png(w, h, cor = [47, 107, 255]) {
  const linha = Buffer.alloc(1 + w * 4); for (let x = 0; x < w; x++) linha.set([...cor, 255], 1 + x * 4);
  const bruto = Buffer.concat(Array.from({ length: h }, () => linha));
  const ch = (t, d) => { const c = Buffer.alloc(4); c.writeUInt32BE(crc(Buffer.concat([Buffer.from(t), d]))); const l = Buffer.alloc(4); l.writeUInt32BE(d.length); return Buffer.concat([l, Buffer.from(t), d, c]); };
  const ih = Buffer.alloc(13); ih.writeUInt32BE(w, 0); ih.writeUInt32BE(h, 4); ih.set([8, 6, 0, 0, 0], 8);
  return Buffer.concat([Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]), ch("IHDR", ih), ch("IDAT", deflateSync(bruto)), ch("IEND", Buffer.alloc(0))]);
}
const jpeg = (n = 600) => Buffer.concat([Buffer.from([0xff, 0xd8, 0xff, 0xe0]), randomBytes(n), Buffer.from([0xff, 0xd9])]);
// áudios REAIS (correções 4761702, I-1): a conferência de fim agora percorre a estrutura de WebM/WAV; bytes aleatórios depois da marca não são áudio
const AMOSTRA = (n) => readFileSync(new URL("./amostras/" + n, import.meta.url));
const webm = () => AMOSTRA("chrome-mediarecorder.webm");
const wav = () => AMOSTRA("ffmpeg.wav");
const pdf = () => Buffer.from("%PDF-1.4\n%fictício\n1 0 obj<<>>endobj\ntrailer<<>>\n%%EOF\n");
const du = (tipo, b) => `data:${tipo};base64,${Buffer.from(b).toString("base64")}`;
const ORIGINAL = png(64, 40), RECORTE = png(20, 12, [229, 72, 77]), MARCADA = png(64, 40, [10, 42, 107]), AUDIO = webm();
const TODOS = () => [
  { papel: "original", dados: du("image/png", ORIGINAL), nome: "Tela inteira (original)" },
  { papel: "recorte", dados: du("image/png", RECORTE), nome: "Região", regiao: { x: 4, y: 4, largura: 20, altura: 12 } },
  { papel: "marcada", dados: du("image/png", MARCADA), nome: "Imagem marcada" },
  { papel: "audio", dados: du("audio/webm;codecs=opus", AUDIO), nome: "Áudio", duracao: 3.2 },
];
const BASE = { origem: "captura", autor: "pessoa.ficticia", projeto: "EXE", versao: "12", texto: "Trocar a cor do botão Salvar para o azul do Solutions." };
const b64sha = (s) => sha(Buffer.from(s, "base64"));

test("N01 SHA-256 sobre os bytes: igual ao do Node (e ao do D4/D8) para png, jpeg, webm, wav, pdf e texto; implementação local = WebCrypto", async () => {
  for (const [tipo, b] of [["image/png", ORIGINAL], ["image/jpeg", jpeg()], ["audio/webm", AUDIO], ["audio/wav", wav()], ["application/pdf", pdf()], ["text/plain", Buffer.from("olá, mundo ✓")]]) {
    assert.equal(await I.hashD6(du(tipo, b)), "sha256:" + sha(b), tipo);
    assert.notEqual(await I.hashD6(du(tipo, b)), await I.hashLegado(du(tipo, b)), "bytes ≠ texto do data URL");
  }
  for (const n of [0, 1, 55, 56, 63, 64, 65, 1000, 300000]) { const b = randomBytes(n); assert.equal(I.sha256Js(new Uint8Array(b)), sha(b), "tamanho " + n); assert.equal(await I.sha256(new Uint8Array(b)), sha(b)); }
  // data URL sem base64 (percent-encoding): bytes UTF-8 do conteúdo
  assert.equal(await I.hashD6("data:text/plain,ol%C3%A1"), "sha256:" + sha(Buffer.from("olá")));
});

test("N02 registros anteriores preservados: hash antigo (sobre o texto do data URL) continua conferindo como legado e fica anotado", async () => {
  const d = du("image/png", ORIGINAL), antigo = await I.hashLegado(d);
  assert.deepEqual(await I.conferirHash(antigo, d), { ok: true, metodo: "legado_texto" });
  assert.deepEqual(await I.conferirHash("sha256:" + sha(ORIGINAL), d), { ok: true, metodo: "bytes" });
  assert.equal((await I.conferirHash("sha256:" + "0".repeat(64), d)).ok, false);
  const p = await I.montar({ ...BASE, itens: [{ papel: "original", dados: d, hash: antigo }] });
  assert.equal(p.anexos[0].sha256, sha(ORIGINAL));
  assert.deepEqual(p.anexos[0].hash_registrado, { hash: antigo, metodo: "legado_texto" });
  assert.equal(p.avisos.filter((a) => a.codigo === "hash_registrado_diferente").length, 0, "legado válido não gera alarme");
  const p2 = await I.montar({ ...BASE, itens: [{ papel: "original", dados: d, hash: "sha256:" + "f".repeat(64) }] });
  assert.ok(p2.avisos.some((a) => a.codigo === "hash_registrado_diferente") && p2.anexos.length === 1, "hash errado avisa, e o arquivo segue com o SHA-256 dos bytes");
});

test("N03 arquivos individuais: cada papel sozinho chega ao adaptador do D4 com os mesmos bytes", { skip: semD4 }, async () => {
  const casos = [...TODOS(), { papel: "print", dados: du("image/jpeg", jpeg()), nome: "print" }, { papel: "imagem", dados: du("image/png", png(8, 8)), nome: "img" }];
  for (const it of casos) {
    const p = await I.montar({ ...BASE, itens: [it] });
    assert.equal(p.completo, true, it.papel); assert.equal(p.anexos.length, 1);
    const s = D4.dePedidoCapturaD6(I.paraPedidoD4(p));
    assert.equal(s.anexos.length, 1, it.papel);
    assert.equal(b64sha(s.anexos[0].dados), p.anexos[0].sha256, it.papel + ": bytes diferentes no D4");
    assert.ok((await I.conferirSaidaD4(p, s)).ok);
  }
  // só texto
  const t = await I.montar({ ...BASE, itens: [] }); const st = D4.dePedidoCapturaD6(I.paraPedidoD4(t));
  assert.equal(st.anexos.length, 0); assert.ok(st.texto.startsWith(BASE.texto) && st.texto.includes("[projeto EXE, versão 12]"));
});

test("N04 combinados: original + recorte + marcada + áudio + texto + projeto/versão vão JUNTOS e iguais pelo dePedidoCapturaD6 do D4", { skip: semD4 }, async () => {
  const p = await I.montar({ ...BASE, itens: TODOS() });
  assert.equal(p.formato, "sol.anexos-d6/1"); assert.equal(p.completo, true); assert.equal(p.anexos.length, 4); assert.equal(p.publicacao_autorizada, false);
  assert.deepEqual(p.anexos.map((a) => a.papel), ["original", "recorte", "marcada", "audio"]);
  const o = p.anexos[0];
  for (const a of p.anexos.slice(1, 3)) { assert.equal(a.hash_original, "sha256:" + sha(ORIGINAL)); assert.equal(a.original, o.id); }
  const s = D4.dePedidoCapturaD6(I.paraPedidoD4(p));
  assert.equal(s.anexos.length, 4);
  assert.deepEqual(s.anexos.map((a) => a.origem), ["anexo", "imagem_marcada", "imagem_marcada", "audio"]);
  assert.deepEqual(s.anexos.map((a) => b64sha(a.dados)), [ORIGINAL, RECORTE, MARCADA, AUDIO].map(sha), "bytes diferentes no D4");
  assert.equal(s.anexos[1].hash_original, sha(ORIGINAL), "G-10: hash_original agora é o dos bytes que o D4 confere");
  assert.equal(s.anexos[3].tipo, "audio/webm"); assert.equal(s.anexos[3].duracao_s, 4);
  assert.ok(s.texto.includes("[projeto EXE, versão 12]"));
  assert.ok((await I.conferirSaidaD4(p, s)).ok);
});

test("N05 G-3 antes × depois: a mensagem do D6 no formato da SOL perdia imagem e áudio no deMensagemD6; o pacote novo leva os dois", { skip: semD4 }, async () => {
  // antes (como o parecer D5 J-06): mensagem entregue à SOL → deMensagemD6 → só texto
  const doD6 = { revisao: "REV-0001", mensagem: "M-1", autor: "Usuário A", texto: "ajuste", imagem: du("image/png", MARCADA), hash_marcada: "sha256:" + "a".repeat(64), versao: "V-1", audio: du("audio/webm", AUDIO), duracao: 2 };
  assert.equal(D4.deMensagemD6(doD6, { envios: [] }).anexos.length, 0, "o comportamento do D4 com o formato antigo (documentado, não alterado)");
  // depois: pacote sol.anexos-d6/1 → paraMensagemD4 → deMensagemD6 com imagem e áudio
  const p = await I.montar({ ...BASE, origem: "marcacao", itens: I.daMarcacao({ imagem: doD6.imagem, audio: doD6.audio, duracao: 2, original: du("image/png", ORIGINAL) }) });
  const m = I.paraMensagemD4(p, { id: "M-1" });
  const s = D4.deMensagemD6(m.mensagem, m.pacote);
  assert.equal(s.anexos.length, 2); assert.deepEqual(s.anexos.map((a) => a.origem), ["imagem_marcada", "audio"]);
  assert.deepEqual(s.anexos.map((a) => b64sha(a.dados)), [sha(MARCADA), sha(AUDIO)]);
  assert.equal(s.anexos[0].hash_original, sha(ORIGINAL));
  assert.deepEqual(m.fora.map((f) => f.papel), ["original"], "o que esse caminho do D4 não leva volta em `fora`, nunca some");
  const c = await I.conferirSaidaD4(p, s, { esperados: p.anexos.filter((a) => !m.fora.some((f) => f.id === a.id)).map((a) => a.id) });
  assert.ok(c.ok);
  // e pelo caminho do pedido vão os três
  assert.equal(D4.dePedidoCapturaD6(I.paraPedidoD4(p)).anexos.length, 3);
});

test("N06 corrompidos: nada some em silêncio — vai para preservados com o conteúdo intacto e aviso claro; o resto segue", { skip: semD4 }, async () => {
  const pngCortado = ORIGINAL.subarray(0, ORIGINAL.length - 20), jpgCortado = jpeg().subarray(0, 300);
  const ruins = [
    { papel: "imagem", dados: "data:image/png;base64,iVBORw0K$$$", nome: "caractere inválido" },
    { papel: "imagem", dados: "data:image/png;base64,iVBORw0KG", nome: "base64 cortado" },
    { papel: "imagem", dados: du("image/png", pngCortado), nome: "png cortado" },
    { papel: "print", dados: du("image/jpeg", jpgCortado), nome: "jpeg cortado" },
    { papel: "imagem", dados: "data:image/png;base64,", nome: "vazio" },
    { papel: "marcada", dados: "ref:E-1", nome: "só referência" },
    { papel: "imagem", dados: du("image/png", randomBytes(500)), nome: "binário desconhecido" },
    { papel: "audio", dados: du("audio/webm", ORIGINAL), nome: "imagem rotulada de áudio" },
    { papel: "imagem", dados: "não é data URL", nome: "texto solto" },
  ];
  const p = await I.montar({ ...BASE, itens: [TODOS()[0], ...ruins, TODOS()[3]] });
  assert.equal(p.completo, false); assert.equal(p.anexos.length, 2, "original e áudio seguem");
  assert.equal(p.preservados.length, ruins.length, "todos os ruins preservados");
  ruins.forEach((r, i) => { assert.equal(p.preservados[i].dados, r.dados, r.nome + ": conteúdo mudou"); assert.ok(p.preservados[i].motivo, r.nome); });
  assert.equal(p.avisos.filter((a) => a.codigo === "preservado").length, ruins.length);
  assert.ok(I.resumoAvisos(p).split("\n").length >= ruins.length);
  const s = D4.dePedidoCapturaD6(I.paraPedidoD4(p)); assert.ok((await I.conferirSaidaD4(p, s)).ok);
  // tipo trocado mas conteúdo aceito: corrige o rótulo, bytes iguais, avisa
  const q = await I.montar({ ...BASE, itens: [{ papel: "imagem", dados: du("image/png", jpeg()), nome: "jpeg rotulado png" }] });
  assert.equal(q.anexos[0].tipo, "image/jpeg"); assert.ok(q.avisos.some((a) => a.codigo === "tipo_corrigido"));
  assert.equal(b64sha(D4.dePedidoCapturaD6(I.paraPedidoD4(q)).anexos[0].dados), q.anexos[0].sha256);
  // SVG (as telas de exemplo do D6 são SVG): o canal do D4 não aceita → preservado com motivo claro
  const sv = await I.montar({ ...BASE, itens: [{ papel: "original", dados: "data:image/svg+xml;charset=utf-8," + encodeURIComponent('<svg xmlns="http://www.w3.org/2000/svg" width="4" height="4"/>') }] });
  assert.equal(sv.preservados.length, 1); assert.match(sv.preservados[0].motivo, /SVG/);
  // pdf como anexo genérico não é aceito no papel de imagem (preservado, não descartado)
  const r = await I.montar({ ...BASE, itens: [{ papel: "imagem", dados: du("application/pdf", pdf()) }] });
  assert.equal(r.preservados.length, 1); assert.match(r.preservados[0].motivo, /não combina/);
});

test("N07 duplicidade: os mesmos bytes viram um arquivo só, com os papéis somados e aviso; o D4 recebe uma vez", { skip: semD4 }, async () => {
  const d = du("image/png", ORIGINAL);
  const p = await I.montar({ ...BASE, itens: [{ papel: "original", dados: d }, { papel: "marcada", dados: d }, { papel: "imagem", dados: d.replace("image/png", "image/jpeg") }] });
  assert.equal(p.anexos.length, 1); assert.deepEqual(p.anexos[0].papeis, ["original", "marcada", "imagem"]);
  assert.equal(p.avisos.filter((a) => a.codigo === "duplicado").length, 2);
  const s = D4.dePedidoCapturaD6(I.paraPedidoD4(p));
  assert.equal(s.anexos.length, 1); assert.equal(s.anexos[0].origem, "imagem_marcada", "papel mais específico (marcada) vence");
  assert.ok((await I.conferirSaidaD4(p, s)).ok);
});

test("N08 limites: 25 MB por arquivo, 10 anexos por mensagem (dividir), texto longo vira anexo, duração do áudio", { skip: semD4 }, async () => {
  const L = I.LIMITES.arquivo;
  const noLimite = Buffer.concat([Buffer.from([0xff, 0xd8, 0xff, 0xe0]), Buffer.alloc(L - 6, 7), Buffer.from([0xff, 0xd9])]);
  const acima = Buffer.concat([noLimite.subarray(0, L - 2), Buffer.from([1]), Buffer.from([0xff, 0xd9])]);
  const p = await I.montar({ ...BASE, itens: [{ papel: "print", dados: du("image/jpeg", noLimite) }, { papel: "imagem", dados: du("image/jpeg", acima) }] });
  assert.equal(p.anexos.length, 1); assert.equal(p.anexos[0].tamanho, L);
  assert.equal(p.preservados.length, 1); assert.equal(p.preservados[0].codigo, 413); assert.match(p.preservados[0].motivo, /25 MB/);
  // 13 imagens diferentes: aviso, paraPedidoD4 recusa (413) e dividir manda em 2 mensagens que o D4 aceita; juntas = todas
  const itens = Array.from({ length: 13 }, (_, i) => ({ papel: i ? "imagem" : "original", dados: du("image/png", png(4 + i, 4)), nome: "img" + i }));
  const g = await I.montar({ ...BASE, itens });
  assert.equal(g.anexos.length, 13); assert.ok(g.avisos.some((a) => a.codigo === "acima_de_10"));
  assert.throws(() => I.paraPedidoD4(g), (e) => e.codigo === 413);
  const partes = I.dividir(g); assert.equal(partes.length, 2); assert.ok(partes.every((x) => x.anexos.length <= 10)); assert.equal(partes[0].anexos[0].papel, "original");
  const recebidos = [];
  for (const x of partes) { const s = D4.dePedidoCapturaD6(I.paraPedidoD4(x)); assert.ok((await I.conferirSaidaD4(x, s)).ok); s.anexos.forEach((a) => recebidos.push(b64sha(a.dados))); assert.ok(s.texto.includes("parte")); }
  assert.deepEqual(recebidos.sort(), g.anexos.map((a) => a.sha256).sort(), "nenhuma imagem ficou de fora");
  // texto de 10 000 caracteres: mensagem dentro do limite do D4 e o texto inteiro como arquivo
  const longo = "Pedido longo. ".repeat(715).trim();
  const t = await I.montar({ ...BASE, texto: longo, itens: [] });
  assert.ok(t.texto.length <= I.LIMITES.texto); assert.ok(t.avisos.some((a) => a.codigo === "texto_longo"));
  const st = D4.dePedidoCapturaD6(I.paraPedidoD4(t));
  assert.ok(st.texto.length <= 4000 && st.texto.endsWith("[projeto EXE, versão 12]"), "o D4 não corta a referência de projeto/versão");
  assert.equal(Buffer.from(st.anexos[0].dados, "base64").toString("utf8"), longo, "texto inteiro chega no anexo");
  // áudio: sem duração e acima de 600 s avisam; o arquivo segue inteiro
  const a1 = await I.montar({ ...BASE, itens: [{ papel: "audio", dados: du("audio/webm", AUDIO) }] }); assert.ok(a1.avisos.some((a) => a.codigo === "duracao_desconhecida"));
  const a2 = await I.montar({ ...BASE, itens: [{ papel: "audio", dados: du("audio/webm", AUDIO), duracao: 700 }] }); assert.ok(a2.avisos.some((a) => a.codigo === "duracao_acima"));
  assert.equal(b64sha(D4.dePedidoCapturaD6(I.paraPedidoD4(a2)).anexos[0].dados), sha(AUDIO));
});

test("N09 canal completo do D4 (criarCanalJoanaD4.enviar com d6.pedido): o que chega à rota de anexos tem os mesmos bytes", { skip: semD4 }, async () => {
  const p = await I.montar({ ...BASE, itens: TODOS() });
  const subidos = [], g = new Map();
  const cliente = {
    async meusPedidos() { return { ok: true, pedidos: [] }; },
    async enviarAnexo(corpo) { const b = Buffer.from(corpo.dados, "base64"); subidos.push({ ...corpo, sha_servidor: sha(b), tamanho: b.length }); return { ok: true, anexo: { sha256: sha(b), nome: corpo.nome, tipo: corpo.tipo, tamanho: b.length } }; },
    async enviarPedido(c) { return { ok: true, protocolo: "DEM-20261220-FICTICIO", anexos: c.anexos }; },
  };
  const canal = D4.criarCanalJoanaD4({ cliente, guarda: { ler: (k) => g.get(k), pôr: (k, v) => g.set(k, v) } });
  const r = await canal.enviar({ projeto: "EXE", pessoa: "pessoa.ficticia", chave: "chave-teste-0001", d6: { pedido: I.paraPedidoD4(p) } });
  assert.equal(r.protocolo, "DEM-20261220-FICTICIO");
  assert.deepEqual(subidos.map((s) => s.sha_servidor), p.anexos.map((a) => a.sha256), "o servidor calcularia os mesmos SHA-256");
  assert.deepEqual(subidos.map((s) => s.tamanho), p.anexos.map((a) => a.tamanho));
  assert.equal(subidos[1].hash_original, sha(ORIGINAL));
});

test("N10 entregarD4 recusa (409) se o adaptador perder ou trocar um anexo; conferirPacote pega adulteração depois do postMessage", { skip: semD4 }, async () => {
  const p = await I.montar({ ...BASE, itens: TODOS() });
  await assert.doesNotReject(I.entregarD4(D4.dePedidoCapturaD6, p));
  const perdeAudio = (ped) => { const s = D4.dePedidoCapturaD6(ped); s.anexos = s.anexos.filter((a) => a.origem !== "audio"); return s; };
  await assert.rejects(I.entregarD4(perdeAudio, p), (e) => e.codigo === 409 && /audio/.test(e.message));
  const trocaByte = (ped) => { const s = D4.dePedidoCapturaD6(ped); const b = Buffer.from(s.anexos[0].dados, "base64"); b[b.length - 13] ^= 1; s.anexos[0].dados = b.toString("base64"); return s; };
  await assert.rejects(I.entregarD4(trocaByte, p), (e) => e.codigo === 409);
  assert.equal(p.anexos.length, 4, "o pacote continua inteiro com quem chamou");
  assert.ok((await I.conferirPacote(p)).ok);
  const adulterado = JSON.parse(JSON.stringify(p)); const troca = Buffer.from(MARCADA); troca[40] ^= 1; adulterado.anexos[2].dados = du("image/png", troca);   // mesmo tamanho, 1 bit
  const c = await I.conferirPacote(adulterado); assert.equal(c.ok, false); assert.equal(c.falhas[0].anexo, "A3");
});

test("N11 D8: paraArquivosD8 entrega os mesmos bytes que o Anexos.guardar do D8 vai gravar (SHA-256 e tamanho)", async () => {
  const p = await I.montar({ ...BASE, itens: TODOS() });
  const arqs = I.paraArquivosD8(p);
  assert.equal(arqs.length, 4);
  const metas = [];
  for (const f of arqs) {   // o que o D8 faz em ClienteEstudio.Anexos.guardar: arrayBuffer() → crypto.subtle.digest
    const buf = typeof f.arquivo.arrayBuffer === "function" ? await f.arquivo.arrayBuffer() : f.arquivo.bytes;
    metas.push({ sha256: sha(Buffer.from(buf)), tamanho: buf.byteLength, tipo: f.arquivo.type, nome: f.arquivo.name });
  }
  assert.deepEqual(metas.map((m) => m.sha256), [ORIGINAL, RECORTE, MARCADA, AUDIO].map(sha));
  assert.ok(I.conferirSaidaD8(p, metas).ok);
  assert.equal(I.conferirSaidaD8(p, metas.slice(0, 3)).ok, false, "faltou o áudio: a conferência acusa");
  assert.deepEqual(arqs.map((a) => a.print), [true, false, false, false], "a original vai como print no D8");
});

test("N12 formato do que a captura e a marcação produzem hoje → pacote (daCaptura / daMarcacao) sem perder papel", async () => {
  const d = (b) => du("image/png", b);
  const pedido = { formato: "sol.captura/1", autor: "pessoa.ficticia", texto: "x", projeto: "EXE", versao: "12", anexos: [
    { tipo: "captura", nome: "Tela inteira (original)", hash: await I.hashLegado(d(ORIGINAL)), dados: d(ORIGINAL) },
    { tipo: "regiao", nome: "Região", hash: await I.hashLegado(d(RECORTE)), dados: d(RECORTE), origem: { hash_original: await I.hashLegado(d(ORIGINAL)), regiao: { x: 1, y: 1, largura: 20, altura: 12 } } },
    { tipo: "marcada", nome: "Imagem marcada", hash: "sha256:" + sha(MARCADA), dados: d(MARCADA) },
    { tipo: "audio", nome: "Áudio", hash: await I.hashLegado(du("audio/webm", AUDIO)), dados: du("audio/webm", AUDIO), duracao: 3 }] };
  const p = await I.montar({ ...BASE, itens: I.daCaptura(pedido) });
  assert.deepEqual(p.anexos.map((a) => a.papel), ["original", "recorte", "marcada", "audio"]);
  assert.deepEqual(p.anexos.map((a) => a.hash_registrado?.metodo || "igual"), ["legado_texto", "legado_texto", "igual", "legado_texto"], "registros anteriores reconhecidos");
  assert.deepEqual(p.anexos[1].regiao, { x: 1, y: 1, largura: 20, altura: 12 });
  assert.equal(p.anexos[1].hash_original, "sha256:" + sha(ORIGINAL), "com a original no pacote, a referência passa a ser a dos bytes");
});
