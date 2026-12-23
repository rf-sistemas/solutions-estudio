// Ponte v2 — ferramenta do AGENTE (roda na sessão dele, não no GitHub). Assina pedidos e lê respostas cifradas.
// As chaves privadas ficam fora do repositório: PONTE_CHAVES (padrão ~/.ponte-<agente>/assinatura.pem e cifra.pem).
//   node agente.mjs pedir <pasta do ramo ponte-agentes> <agente> '<json do pedido sem v/id/em/assinatura>' [id]
//   node agente.mjs ler   <arquivo de resposta> <agente>
//   node agente.mjs guardar-chave <resposta da ação chave_pedido> <agente>   (grava pedido.key, modo 600)
//   node agente.mjs conferir <raiz do checkout do main> <agente>   (portão C4: só lê; confere as chaves da sessão com a identidade pública)
// Com pedido.key presente, o corpo do pedido vai CIFRADO (AES-256-GCM); anexos: "anexos": ["caminho/local", ...] viram conteúdo cifrado.
import fs from "node:fs"; import path from "node:path"; import os from "node:os"; import crypto from "node:crypto";
import { assinarPedido, decifrar, canon } from "./cripto.mjs";

// Rotina na nuvem (OD 016): as chaves chegam por variáveis de ambiente (PONTE_<AGENTE>_ASSINATURA, _CIFRA, _PEDIDO) e vão
// para uma pasta temporária só desta sessão (modo 600). Fora disso, a pasta ~/.ponte-<agente>.
function pasta(agente) {
  if (process.env.PONTE_CHAVES) return process.env.PONTE_CHAVES;
  const pre = "PONTE_" + agente.replace(/-claude$/, "").replace(/[^a-z0-9]/gi, "_").toUpperCase() + "_";
  if (process.env[pre + "ASSINATURA"]) {
    // OD 016 (falha do teste ORD-20261214-LWYATEJX): pasta FIXA por agente nesta sessão — antes cada comando criava outra pasta
    // e a pedido.key guardada por "guardar-chave" sumia no comando seguinte (pedido cifrado obrigatório falhava).
    const d = path.join(os.tmpdir(), "ponte-" + agente.replace(/[^a-z0-9-]/gi, "") + "-" + process.getuid?.());
    if (!fs.existsSync(d)) fs.mkdirSync(d, { mode: 0o700 }); fs.chmodSync(d, 0o700);
    const pem = (v) => v.includes("BEGIN") ? v : Buffer.from(v, "base64").toString("utf8");
    fs.writeFileSync(path.join(d, "assinatura.pem"), pem(process.env[pre + "ASSINATURA"]), { mode: 0o600 });
    if (process.env[pre + "CIFRA"]) fs.writeFileSync(path.join(d, "cifra.pem"), pem(process.env[pre + "CIFRA"]), { mode: 0o600 });
    if (process.env[pre + "PEDIDO"]) fs.writeFileSync(path.join(d, "pedido.key"), process.env[pre + "PEDIDO"].trim() + "\n", { mode: 0o600 });
    return (process.env.PONTE_CHAVES = d);
  }
  return path.join(os.homedir(), ".ponte-" + agente.replace(/-claude$/, ""));
}
const [cmd, a1, agente, a3, a4] = process.argv.slice(2);
if (cmd === "conferir") {
  // OD 016 · portão C4: prova de prontidão SEM gravar nada. Mostra commit, sha256 das instruções, impressão das chaves da sessão
  // (derivada das privadas, que nunca são impressas) contra o arquivo público, e o identificador da sessão.
  const { execFileSync } = await import("node:child_process");
  const raiz = path.resolve(a1 || "."), d = pasta(agente), r = { agente, ok: true, problemas: [] };
  const sha = (f) => fs.existsSync(f) ? crypto.createHash("sha256").update(fs.readFileSync(f)).digest("hex") : null;
  try { r.commit = execFileSync("git", ["-C", raiz, "rev-parse", "HEAD"], { encoding: "utf8" }).trim(); } catch { r.commit = null; r.problemas.push("não é um checkout git"); }
  r.instrucoes_sha256 = sha(path.join(raiz, "docs/acionamento/dev1-rotina.md")); if (!r.instrucoes_sha256) r.problemas.push("docs/acionamento/dev1-rotina.md ausente");
  r.agente_mjs_sha256 = sha(path.join(raiz, "ponte/v2/agente.mjs")); r.ordens_core_sha256 = sha(path.join(raiz, "custodia/ordens-core.mjs"));
  r.sessao = process.env.CLAUDE_CODE_SESSION_ID || null; r.node = process.version;
  try {
    const pub = JSON.parse(fs.readFileSync(path.join(raiz, "ponte/v2/chaves", agente + ".json"), "utf8"));
    const der = (k) => k.export({ type: "spki", format: "der" });
    const kA = crypto.createPublicKey(crypto.createPrivateKey(fs.readFileSync(path.join(d, "assinatura.pem"))));
    const kC = crypto.createPublicKey(crypto.createPrivateKey(fs.readFileSync(path.join(d, "cifra.pem"))));
    r.impressao_sessao = crypto.createHash("sha256").update(Buffer.concat([der(kA), der(kC)])).digest("hex").slice(0, 32);
    r.impressao_publicada = pub.impressao; r.identidade_ativa = pub.ativa === true;
    r.assinatura_confere = der(crypto.createPublicKey(pub.assinatura_ed25519)).equals(der(kA));
    r.cifra_confere = der(crypto.createPublicKey(pub.cifra_x25519)).equals(der(kC));
    if (!r.assinatura_confere || !r.cifra_confere || r.impressao_sessao !== pub.impressao) r.problemas.push("as chaves da sessão não são as da identidade publicada");
    if (!r.identidade_ativa) r.problemas.push("identidade publicada com ativa=false");
  } catch (e) { r.problemas.push("chaves: " + String(e.message || e).slice(0, 160)); }
  r.ok = r.problemas.length === 0; console.log(JSON.stringify(r, null, 1)); process.exit(r.ok ? 0 : 1);
} else if (cmd === "pedir") {
  const corpo = JSON.parse(a3);
  if (Array.isArray(corpo.anexos)) corpo.anexos = corpo.anexos.map((f) => ({ nome: path.basename(f), base64: fs.readFileSync(f).toString("base64") }));
  const id = a4 || `${new Date().toISOString().replace(/[-:T.Z]/g, "").slice(0, 14)}-${crypto.randomBytes(3).toString("hex")}-${String(corpo.acao || "x").toLowerCase().replace(/[^a-z0-9-]/g, "-").slice(0, 12)}`;   // OD 016: o id aceito pela ponte é [a-z0-9-] ("chave_pedido" → "chave-pedido")
  const cab = { v: 2, id, agente, em: new Date().toISOString() };
  const arqChave = path.join(pasta(agente), "pedido.key");
  let pedido = { ...cab, ...corpo };
  if (fs.existsSync(arqChave) && !["chave_pedido", "receber"].includes(corpo.acao)) {
    const iv = crypto.randomBytes(12), c = crypto.createCipheriv("aes-256-gcm", Buffer.from(fs.readFileSync(arqChave, "utf8").trim(), "base64"), iv);
    c.setAAD(Buffer.from(canon(cab)));
    const dados = Buffer.concat([c.update(JSON.stringify(corpo)), c.final()]);
    pedido = { ...cab, cifra: { alg: "AES-256-GCM", iv: iv.toString("base64"), tag: c.getAuthTag().toString("base64"), dados: dados.toString("base64") } };
  }
  const p = assinarPedido(pedido, fs.readFileSync(path.join(pasta(agente), "assinatura.pem"), "utf8"));
  const destino = path.join(a1, "ponte", "pedidos", id + ".json");
  fs.writeFileSync(destino, JSON.stringify(p, null, 1) + "\n");
  console.log(destino);
} else if (cmd === "ler") {
  const r = JSON.parse(fs.readFileSync(a1, "utf8"));
  if (!r.cifra) { console.log(JSON.stringify(r, null, 1)); process.exit(0); }
  console.log(JSON.stringify({ ...r, cifra: undefined, conteudo: decifrar(r.cifra, fs.readFileSync(path.join(pasta(agente), "cifra.pem"), "utf8")) }, null, 1));
} else if (cmd === "guardar-chave") {
  const r = JSON.parse(fs.readFileSync(a1, "utf8"));
  const k = decifrar(r.cifra, fs.readFileSync(path.join(pasta(agente), "cifra.pem"), "utf8"))?.resultado?.chave_pedido;
  if (!k) { console.error("a resposta não traz a chave"); process.exit(1); }
  fs.writeFileSync(path.join(pasta(agente), "pedido.key"), k + "\n", { mode: 0o600 }); console.log("chave dos pedidos guardada (fora do repositório)");
} else if (cmd === "receber") {
  // PIL-04: node agente.mjs receber <pasta do ramo ponte-agentes> <agente> [código do aviso]  → cria o pedido único de recepção
  const { alvoDe } = await import("./receber-core.mjs");
  if (a3 && !/^ORD-\d{8}-[0-9A-Z]{8}$/.test(a3)) { console.error("código de ordem inválido"); process.exit(1); }
  const id = `${new Date().toISOString().replace(/[-:T.Z]/g, "").slice(0, 14)}-${crypto.randomBytes(3).toString("hex")}-receber`;
  const p = assinarPedido({ v: 2, id, agente, em: new Date().toISOString(), acao: "receber", sessao_agente: process.env.CLAUDE_CODE_SESSION_ID, ...(a3 ? { alvo: alvoDe(id, a3) } : {}) }, fs.readFileSync(path.join(pasta(agente), "assinatura.pem"), "utf8"));
  const destino = path.join(a1, "ponte", "pedidos", id + ".json");
  fs.writeFileSync(destino, JSON.stringify(p, null, 1) + "\n"); console.log(destino);
} else if (cmd === "abrir-recepcao") {
  // PIL-04: node agente.mjs abrir-recepcao <resposta> <agente>  → guarda a chave, confere a ordem DE NOVO aqui e diz se pode executar (saída 0) ou não (3)
  const { conferirLocal } = await import("./receber-core.mjs"), K = await import("../../custodia/ordens-core.mjs");
  const raiz = path.join(path.dirname(new URL(import.meta.url).pathname), "..", ".."), json = (n) => JSON.parse(fs.readFileSync(path.join(raiz, n), "utf8"));
  const r = JSON.parse(fs.readFileSync(a1, "utf8"));
  const c = r.cifra ? decifrar(r.cifra, fs.readFileSync(path.join(pasta(agente), "cifra.pem"), "utf8")) : null, res = c?.resultado;
  if (res?.chave_pedido) fs.writeFileSync(path.join(pasta(agente), "pedido.key"), res.chave_pedido + "\n", { mode: 0o600 });
  const pk = json("custodia/renato-passkey.json"), ctx = { passkey: { credencial: pk.credencial, spki: pk.spki, rp: pk.rp, origem: pk.origem }, arquivo: json("custodia/chaves-ordens.json") };
  const l = res ? await conferirLocal(res, (o, s) => K.conferirOrdem(o, s, ctx), json(`ponte/v2/chaves/${agente}.json`).agente) : { executar: false, motivo: r.motivo || c?.erro || "resposta sem resultado" };
  console.log(JSON.stringify({ pedido: r.pedido, execucao: r.execucao, em: r.em, situacao: r.situacao, registro: res?.registro, ...l,
    outras: (res?.d?.ordens || []).filter((o) => o.codigo !== l.codigo).map((o) => ({ codigo: o.codigo, estado: o.estado, motivo: o.motivo })) }, null, 1));
  process.exit(l.executar ? 0 : 3);
} else console.log("uso: pedir <pasta> <agente> '<json>' [id] | ler <resposta.json> <agente>");
