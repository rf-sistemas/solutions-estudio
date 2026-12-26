// D1: Playwright com o Chrome do sistema, para máquinas que não baixam o Chromium do Playwright.
// Uso: PLAYWRIGHT=<este arquivo> PLAYWRIGHT_REAL=<.../node_modules/playwright/index.mjs> CHROME=/usr/bin/google-chrome bash testes/assinatura-delegacao/rodar.sh
import { pathToFileURL } from "node:url";
const real = process.env.PLAYWRIGHT_REAL || "/opt/node-tools/node_modules/playwright/index.mjs";
const pw = await import(real.startsWith("/") ? pathToFileURL(real).href : real), base = pw.chromium;
export const chromium = new Proxy(base, { get: (t, k) => (k === "launch" ? (o = {}) => t.launch({ executablePath: process.env.CHROME || "/usr/bin/google-chrome", ...o }) : typeof t[k] === "function" ? t[k].bind(t) : t[k]) });
export default { ...pw, chromium };
