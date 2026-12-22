// D8 · SOL20-BOTAO-01 · um PROCESSO separado sobre o mesmo laboratório (teste de execuções simultâneas).
// Uso: node bin/processo.mjs <dir do laboratório> ciclo|ciclo-esperando|solicitar '<json>'
import { montarLaboratorio, fecharNavegador } from "../laboratorio.mjs";
const [dir, acao, arg] = process.argv.slice(2);
const L = await montarLaboratorio({ dir });
const f = L.fluxo();
let r;
try {
  if (acao === "ciclo") r = await f.ciclo();
  else if (acao === "ciclo-esperando") r = await f.ciclo({ esperarMs: 60000 });
  else if (acao === "solicitar") r = await f.solicitar(JSON.parse(arg));
  process.stdout.write(JSON.stringify({ pid: process.pid, ocupado: !!r.ocupado, passos: r.passos ?? null, novo: r.novo ?? null, pedido: r.pedido?.codigo ?? null }) + "\n");
} finally { await fecharNavegador(); }
