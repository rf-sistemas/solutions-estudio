// Confere o ritmo sem relógio controlado (leva ~37 s). node cores-frases-exemplo/testes/tempo-real.mjs
import { createRequire } from "node:module"; import { join, dirname } from "node:path"; import { fileURLToPath, pathToFileURL } from "node:url";
const { chromium } = createRequire(import.meta.url)(process.env.PLAYWRIGHT || "playwright");
const nav = await chromium.launch(), p = await nav.newPage();
await p.addInitScript(() => { window.vistas = []; addEventListener("DOMContentLoaded", () => { const t0 = performance.now(); new MutationObserver(() => vistas.push([Math.round(performance.now() - t0), document.getElementById("nome").textContent])).observe(document.getElementById("nome"), { childList: true }); }); });
await p.goto(pathToFileURL(join(dirname(fileURLToPath(import.meta.url)), "../index.html")).href); await p.waitForTimeout(37000);
const v = await p.evaluate(() => vistas); await nav.close();
for (const [ms, nome] of v) console.log(`${(ms / 1000).toFixed(2)} s  ${nome}`);
const certo = v.length === 7 && v.every(([ms], i) => Math.abs(ms - (i + 1) * 5000) < 500); console.log("TEMPO REAL: " + (certo ? "certo" : "FALHOU")); process.exitCode = certo ? 0 : 1;
