// Ponte v2 — ferramenta do AGENTE (roda na sessão dele, não no GitHub). Assina pedidos e lê respostas cifradas.
// As chaves privadas ficam fora do repositório: PONTE_CHAVES (padrão ~/.ponte-<agente>/assinatura.pem e cifra.pem).
//   node agente.mjs pedir <pasta do ramo ponte-agentes> <agente> '<json do pedido sem v/id/em/assinatura>' [id]
//   node agente.mjs ler   <arquivo de resposta> <agente>
//   node agente.mjs guardar-chave <resposta da ação chave_pedido> <agente>   (grava pedido.key, modo 600)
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
if (cmd === "pedir") {
  const corpo = JSON.parse(a3);
  if (Array.isArray(corpo.anexos)) corpo.anexos = corpo.anexos.map((f) => ({ nome: path.basename(f), base64: fs.readFileSync(f).toString("base64") }));
  const id = a4 || `${new Date().toISOString().replace(/[-:T.Z]/g, "").slice(0, 14)}-${crypto.randomBytes(3).toString("hex")}-${String(corpo.acao || "x").toLowerCase().replace(/[^a-z0-9-]/g, "-").slice(0, 12)}`;   // OD 016: o id aceito pela ponte é [a-z0-9-] ("chave_pedido" → "chave-pedido")
  const cab = { v: 2, id, agente, em: new Date().toISOString() };
  const arqChave = path.join(pasta(agente), "pedido.key");
  let pedido = { ...cab, ...corpo };
  if (fs.existsSync(arqChave) && corpo.acao !== "chave_pedido") {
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
} else console.log("uso: pedir <pasta> <agente> '<json>' [id] | ler <resposta.json> <agente>");
