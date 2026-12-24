// Regressão: troca, só na memória do Node, o coordenador e a continuação do ramo pelos do PACOTE. Os testes do D4 e do D1 rodam sem mudança.
import { registerHooks } from "node:module";
const troca = ["coordenacao-d4/nucleo/coordenador.mjs", "coordenacao-d4/nucleo/conferencia.mjs", "protocolo/continuacao-eventos/nucleo/continuar.mjs", "acionamento-d4/nucleo/despachante.mjs"], P = "protocolo/coordenador-edge/pacote/"; let n = 0;
registerHooks({ resolve(esp, ctx, seguir) { const r = seguir(esp, ctx), f = troca.find((x) => r.url.endsWith("/" + x)); if (!f || r.url.includes("/" + P)) return r; n++; return { ...r, url: r.url.slice(0, -f.length) + P + f }; } });
process.on("exit", () => { if (!n) { console.log("✖ CO-00 CE-00 nada foi desviado para o pacote"); process.exitCode = 1; } });
