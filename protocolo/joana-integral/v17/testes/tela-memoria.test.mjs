// D1 · v1.7 — a tela "Memória da Joana" num navegador de verdade (Chromium), com a porta do banco simulada. Sem rede.
// Confere: pendentes e valendo aparecem com a origem (ChatGPT/Estúdio/decisão), aprovar e revogar mandam a decisão de UM item,
// o lote vai inteiro para 'transferir' e o texto de quem propôs é mostrado escapado (nada de HTML injetado).
// Uso: node --test protocolo/joana-integral/v17/testes/tela-memoria.test.mjs
import { test, before, after } from "node:test";
import assert from "node:assert/strict";
import { readFileSync, existsSync } from "node:fs";
const RAIZ = new URL("../../../../", import.meta.url).pathname;
const PW = process.env.PLAYWRIGHT || ["/opt/node-tools/node_modules/playwright/index.mjs", "/opt/npm-tools/node_modules/playwright/index.mjs"].find(existsSync);
const { chromium } = await import(PW), CHROME = process.env.CHROME || (existsSync("/usr/bin/google-chrome") ? "/usr/bin/google-chrome" : undefined);
let nav;
before(async () => { nav = await chromium.launch({ executablePath: CHROME, args: ["--no-sandbox"] }); });
after(async () => { await nav?.close(); });

async function abrir() {
  const p = await nav.newPage(); const chamadas = [];
  let pend = [{ id: 7, escopo: "global", tipo: "regra", texto: "Toda despesa nova precisa da aprovação do Renato.", origem: "conversa", proposto_por: "joana-chatgpt", situacao: "pendente" },
              { id: 8, escopo: "projeto:mr", tipo: "decisao", texto: "<img src=x onerror=alert(1)> Aprovado pelo Renato", origem: "decisao_pts", proposto_por: "sincronizacao", situacao: "pendente" }];
  let ativos = [{ id: 3, escopo: "global", tipo: "contexto", texto: "O Maestro distribui pelo PTS.", origem: "transferencia", proposto_por: "transferencia", situacao: "ativa" }];
  await p.exposeFunction("__porta", (corpo) => {
    const { op, p: a } = JSON.parse(corpo); chamadas.push({ op, a });
    if (op === "pendentes") return { status: 200, itens: pend };
    if (op === "memoria") return { status: 200, itens: [...pend, ...ativos] };
    if (op === "decidir") { const id = a.itens[0]; if (a.acao === "aprovar") { const it = pend.find((x) => x.id === id); pend = pend.filter((x) => x.id !== id); ativos = [...ativos, { ...it, situacao: "ativa" }]; } else if (a.acao === "revogar") ativos = ativos.filter((x) => x.id !== id); return { status: 201, decididos: 1 }; }
    if (op === "transferir") return { status: 201, itens_pendentes: [9, 10], linhas_ignoradas: ["linha solta"] };
    return { status: 400 };
  });
  await p.setContent(`<!doctype html><meta charset="utf-8"><body><section id="v"></section><div id="aviso"></div><script>
    const MENU = [["aprovacoes", "Aprovações"]]; const I = {}; const VISTAS = {}; const CONFIG = { url: "https://x", anon: "a" }; const sessao = { access_token: "t" };
    function aviso(t) { document.getElementById("aviso").textContent = t; }
    window.fetch = async (u, o) => ({ ok: true, status: 200, json: async () => window.__porta(o.body) });
  </script><script>${readFileSync(RAIZ + "paineis/estudio-memoria.js", "utf8")}</script></body>`);
  await p.evaluate(() => VISTAS.memoria(document.getElementById("v")));
  return { p, chamadas };
}
test("TM-01 mostra o que espera o Renato (com quem propôs) e o que está valendo; texto proposto não vira HTML", async () => {
  const { p } = await abrir();
  const t = await p.textContent("#v");
  assert.match(t, /Esperando você \(2\)/); assert.match(t, /Valendo agora \(1\)/); assert.match(t, /Joana do ChatGPT/); assert.match(t, /decisão registrada · sincronização/);
  assert.equal(await p.locator("#v img").count(), 0); assert.match(t, /<img src=x onerror=alert\(1\)>/);
  await p.close();
});
test("TM-02 aprovar manda a decisão de UM item e o item passa para 'Valendo agora'", async () => {
  const { p, chamadas } = await abrir();
  await p.click('[data-ac="aprovar"][data-i="7"]'); await p.waitForFunction(() => /Valendo agora \(2\)/.test(document.body.textContent));
  assert.deepEqual(chamadas.filter((c) => c.op === "decidir").map((c) => c.a), [{ acao: "aprovar", itens: [7] }]);
  assert.match(await p.textContent("#aviso"), /passa a valer nas duas pontas/);
  await p.close();
});
test("TM-03 revogar também é item a item e fica registrado", async () => {
  const { p, chamadas } = await abrir();
  await p.click('[data-ac="revogar"][data-i="3"]'); await p.waitForFunction(() => /Valendo agora \(0\)/.test(document.body.textContent));
  assert.deepEqual(chamadas.filter((c) => c.op === "decidir").map((c) => c.a), [{ acao: "revogar", itens: [3] }]);
  await p.close();
});
test("TM-04 o lote vai inteiro para 'transferir' e o aviso diz quantos ficaram pendentes e quantas linhas ficaram fora", async () => {
  const { p, chamadas } = await abrir();
  await p.fill("#memLote", "[global] fato: um\n[global] fato: dois\nlinha solta"); await p.click("#memEnviar");
  await p.waitForFunction(() => /2 itens pendentes; 1 linhas fora do formato/.test(document.getElementById("aviso").textContent));
  assert.equal(chamadas.find((c) => c.op === "transferir").a.texto, "[global] fato: um\n[global] fato: dois\nlinha solta");
  await p.close();
});
