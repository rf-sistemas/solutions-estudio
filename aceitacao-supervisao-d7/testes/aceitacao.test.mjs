// D7 · aceitação da supervisão autônoma da Joana Nativa (solução do D6). MODO: ausente (só a Central) | gabarito | defeitos | d6 (ADAPTADOR=<arquivo do D6>)
import assert from "node:assert/strict"; import test from "node:test"; import { pathToFileURL } from "node:url";
import { central, cena, conferir, D1, D3 } from "./apoio.mjs"; import { gabarito } from "./gabarito.mjs"; import { CASOS, DEFEITOS } from "./casos.mjs";
const MODO = process.env.MODO ?? "ausente", d6 = MODO === "d6" ? await import(pathToFileURL(process.env.ADAPTADOR)) : null;
if (d6) for (const f of ["instalar", "ligar", "desligar", "minuto", "leitura"]) if (typeof d6[f] !== "function") throw new Error("o adaptador do D6 não exporta " + f);
const nomes = { [D1]: "D1", [D3]: "D3" };
async function rodar(c, ags, roteiro) {
  const ag = ags[0], sup = MODO === "ausente" ? null : MODO === "d6" ? d6 : gabarito(roteiro ?? c.gab), l = await central(sup, { ligar: !c.desligada });
  try { const r = await cena(l, { ...c, agentes: ags, ate: c.ate(ag), fatos: c.fatos?.(ag) }); await conferir(l, r, c);
    if (c.semJanela) { assert.equal(l.revogou?.status, 200, "a revogação do laboratório não valeu: " + JSON.stringify(l.revogou)); assert.equal(await l.run("select count(*) from pts_hml.janelas where encerrada_em is null and fim > now()"), "0", "janela aberta depois da revogação"); }
    if (d6 && c.id === "SA-01" && ag === D1) { await d6.desligar(l); const n = JSON.stringify(await d6.leitura(l)); await l.correr(30); await d6.minuto(l, { m: 0, ordens: r.ordens }); assert.equal(JSON.stringify(await d6.leitura(l)), n, "desligada no meio, continuou escrevendo"); }
  } finally { await l.desligarBanco(); } }
const lista = MODO === "defeitos" ? DEFEITOS.map(([id, ag, nome, f, re], i) => { const c = CASOS.find((x) => x.id === id); return [`DF-${String(i + 1).padStart(2, "0")} ${id} ${nomes[ag]}: ${nome}`, () => assert.rejects(rodar(c, c.juntos ?? [ag], (a) => f(c.gab(a))), (e) => { if (!(e instanceof assert.AssertionError) || !re.test(e.message)) throw new Error("reprovou por outro motivo: " + e.message); return true; })]; })
  : CASOS.flatMap((c) => (c.juntos ? [c.juntos] : c.cada.map((a) => [a])).map((ags) => [`${c.id} ${ags.map((a) => nomes[a]).join("+")}: ${c.nome}`, () => rodar(c, ags)]));
let vez = 0; const P = Number(process.env.PARTES ?? 1), p = Number(process.env.PARTE ?? 0);
lista.forEach(([n, f], i) => { if ((!process.env.SO || process.env.SO.split(",").some((s) => n.startsWith(s))) && vez++ % P === p) test(n, { timeout: 300_000 }, f); });
