// VOLTA COM CONVERSA EM ANDAMENTO: o roteiro de volta aplicado sobre um banco em uso. Os arquivos vêm de rodar.sh (VOLTA_COMUNICACAO, na ordem).
import { test, after } from "node:test"; import assert from "node:assert/strict"; import { readFileSync } from "node:fs";
import { novo, item, EV, DEV, subirEdge, descerEdge } from "./lab.mjs";
await subirEdge(); after(descerEdge);
test("IC-20 volta da comunicação no meio de uma conversa: nada gravado se perde, a v28 segue respondendo uma a uma, o v0.2 assume, e reinstalar retoma sem repetir", async () => {
  const l = await novo(); try {
    await l.inscrever("a"); await l.inscrever("d", DEV); const c = await l.partida([item(1)]), m1 = await l.mandar(c.prot, "Primeira"), m2 = await l.mandar(c.prot, "Segunda"); await l.ciclo(); const de = (s) => l.recebidos.filter((x) => x.nome === EV && x.data.seq === s);
    await l.atender(de(m2)[0], "Resposta à segunda"); const retrato = () => l.s(`select md5(string_agg(x::text, '|' order by x::text)) from (select to_jsonb(e) x from estudio_joana.eventos e union all select to_jsonb(r) from estudio_joana.recebimento r union all select to_jsonb(v) from prova_eventos.envios v union all select to_jsonb(o) from pts_hml.ordens o) z`);
    const antes = await retrato(); for (const f of process.env.VOLTA_COMUNICACAO.split(" ")) await l.s(readFileSync(f, "utf8")); assert.equal(await retrato(), antes); assert.equal(await l.s("select to_regprocedure('public.prova_eventos_canal(text,jsonb)') is null"), "t");
    const m3 = await l.mandar(c.prot, "Terceira"); await l.ciclo(); await l.ciclo(); assert.equal(de(m3).length, 1, "o v0.2 avisa"); assert.deepEqual((await l.atender(de(m3)[0], "Resposta à terceira")).respondidas, [m3]); assert.deepEqual(await l.pend(c.prot), [m1]);
    for (const f of process.env.IDA_COMUNICACAO.split(" ")) await l.s(readFileSync(f, "utf8")); await l.s("select public.prova_eventos_canal('ligar')"); await l.ciclo(); await l.ciclo(); assert.deepEqual([m1, m2, m3].map((s) => de(s).length), [1, 1, 1]);
    await l.atender(de(m1)[0], "Resposta à primeira"); assert.deepEqual((await l.respostas(c.prot)).filter((x) => x[1] > c.seq).map((x) => x[1]), [m2, m3, m1]); assert.equal(await l.erros(), "");
  } finally { await l.encerrar(); } });
