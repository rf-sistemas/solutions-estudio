// Ponte v2 — ferramenta do AGENTE (roda na sessão dele, não no GitHub). Assina pedidos e lê respostas cifradas.
// As chaves privadas ficam fora do repositório: PONTE_CHAVES (padrão ~/.ponte-<agente>/assinatura.pem e cifra.pem).
//   node agente.mjs pedir <pasta do ramo ponte-agentes> <agente> '<json do pedido sem v/id/em/assinatura>' [id]
//   node agente.mjs ler   <arquivo de resposta> <agente>
import fs from "node:fs"; import path from "node:path"; import os from "node:os"; import crypto from "node:crypto";
import { assinarPedido, decifrar } from "./cripto.mjs";

const pasta = (agente) => process.env.PONTE_CHAVES || path.join(os.homedir(), ".ponte-" + agente.replace(/-claude$/, ""));
const [cmd, a1, agente, a3, a4] = process.argv.slice(2);
if (cmd === "pedir") {
  const corpo = JSON.parse(a3);
  const id = a4 || `${new Date().toISOString().replace(/[-:T.Z]/g, "").slice(0, 14)}-${crypto.randomBytes(3).toString("hex")}-${String(corpo.acao || "x").slice(0, 12)}`;
  const p = assinarPedido({ v: 2, id, agente, em: new Date().toISOString(), ...corpo }, fs.readFileSync(path.join(pasta(agente), "assinatura.pem"), "utf8"));
  const destino = path.join(a1, "ponte", "pedidos", id + ".json");
  fs.writeFileSync(destino, JSON.stringify(p, null, 1) + "\n");
  console.log(destino);
} else if (cmd === "ler") {
  const r = JSON.parse(fs.readFileSync(a1, "utf8"));
  if (!r.cifra) { console.log(JSON.stringify(r, null, 1)); process.exit(0); }
  console.log(JSON.stringify({ ...r, cifra: undefined, conteudo: decifrar(r.cifra, fs.readFileSync(path.join(pasta(agente), "cifra.pem"), "utf8")) }, null, 1));
} else console.log("uso: pedir <pasta> <agente> '<json>' [id] | ler <resposta.json> <agente>");
