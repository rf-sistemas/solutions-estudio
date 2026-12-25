// QUEDA REAL do banco (Postgres morto sem aviso, com transações abertas) e retomada. Roda sozinho: derruba o servidor descartável do laboratório.
import { test, after } from "node:test"; import assert from "node:assert/strict"; import { execSync } from "node:child_process";
import { novo, item, DEV, EV, D, LOGIN, J, espera, subirEdge, descerEdge } from "./lab.mjs";
await subirEdge(); after(descerEdge);
test("IC-19 o banco cai com um aviso aceito, outro pedido e não despachado, uma resposta e um aviso da coordenação pela metade; volta e retoma sem perder nem repetir", async () => {
  const l = await novo(); await l.inscrever("a"); await l.inscrever("d", DEV); const c = await l.partida([item(1)]), m1 = await l.mandar(c.prot, "Primeira"); await l.ciclo();
  const m2 = await l.mandar(c.prot, "Segunda"); await l.d1(c); l.perder = true; await l.ciclo();
  const p = { login_mcp: LOGIN, protocolo: c.prot, texto: "Resposta à primeira", responde_a: m1, idem: "mcp-" + "cd".repeat(12) };
  const metade = [`select public.estudio_joana('responder', $j$${J(p)}$j$::jsonb)`, "select public.pts_d4_coordenacao('comunicar', '{}')"].map((q) => l.s(`begin; ${q}; select pg_sleep(20); commit`).then(() => "gravou", () => "caiu"));
  await espera(900); execSync(process.env.DERRUBAR, { stdio: "ignore" }); assert.deepEqual(await Promise.all(metade), ["caiu", "caiu"]); l.perder = false;
  assert.deepEqual(await l.pend(c.prot), [m1, m2], "o que estava pela metade não valeu"); await l.correr(6, 3);
  const em = (s) => l.recebidos.filter((x) => x.nome === EV && x.data.seq === s); assert.deepEqual([em(m1).length, em(m2).length, l.recebidos.filter((x) => x.nome === DEV).length], [1, 1, 1]);
  for (const s of [m2, m1]) assert.deepEqual((await l.atender(em(s)[0], "Resposta a " + s)).respondidas, [s]);
  const r = await l.rodar(); await l.rodar(); assert.deepEqual(r.acionadas.map((x) => x.para), [D(3)]); assert.equal((await l.avisos(c.prot)).filter((t) => /D1 entregou/.test(t)).length, 1);
  assert.deepEqual((await l.respostas(c.prot)).filter((x) => x[1] > c.seq), [["Resposta a " + m2, m2], ["Resposta a " + m1, m1]]);
  await l.correr(30, 10); assert.equal(em(m1).length + em(m2).length, 2); assert.equal(await l.erros(), ""); await l.encerrar(); });
