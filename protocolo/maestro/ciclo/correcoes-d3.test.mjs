// Correções do parecer D3 sobre 31e9626 (DS-A1..A6, DS-B1..B4) — um teste por achado, cenário mínimo e isolado.
// Uso: REGISTRO=<dir registro-agentes D7 da249c4> node --test correcoes-d3.test.mjs
import test from "node:test"; import assert from "node:assert/strict";
import path from "node:path"; import fs from "node:fs"; import { pathToFileURL } from "node:url";
import { distribuir, validarDependencias } from "../distribuicao/distribuicao.mjs";
import { simulado, H, ord } from "../distribuicao/cenarios.mjs";
import { conferirConclusao } from "./entrega.mjs";
import { salvarEstado, carregarEstado } from "./estado.mjs";
import { verificarDecisaoPTS } from "./ciclo.mjs";
import { classificarFila, conferirDuplicidade } from "../../../autonomia-d4/fila/classificar.mjs";
import { lerEntrega, lerParecerVinculado } from "../../../autonomia-d4/coordenacao/proximo-passo.mjs";
const REG = process.env.REGISTRO;
const { avaliarAcionamento } = await import(pathToFileURL(path.join(REG, "registro-agentes/registro-core.mjs")).href);
const escopo = JSON.parse(fs.readFileSync(path.join(REG, "registro-agentes/escopo.json"), "utf8"));
// decisão do Renato com prova (FS-9): linha da PTS SIMULADA para os testes
const LINHAS_PTS = [{ id: 1, tarefa: "TSK-20261221-ZZZ001", motivo: "aprovacao", por: "renato.couto", decisao: "aprovada", decidido_em: H(3) }];
const dep = { avaliarAcionamento, classificarFila, conferirDuplicidade, lerEntrega, lerParecerVinculado, conferirConclusao, verificarDecisao: verificarDecisaoPTS(LINHAS_PTS) };
const S1 = "1".repeat(40), S2 = "2".repeat(40), P40 = "a".repeat(40), P64 = "b".repeat(64), T = "TSK-20261221-ZZZ001";
const devs = ["x1", "x2", "x3", "x4"].map((id) => ({ id, apelido: id.toUpperCase() }));
const REGB = [simulado("x1", "X1", "executor", ["executar"]), simulado("x2", "X2", "executor", ["executar"]), simulado("x3", "X3", "auditor", ["auditar"]), simulado("x4", "X4", "auditor", ["auditar"])];
const ESP = { x1: { areas: ["backend"] }, x2: { areas: ["backend"] }, x3: { areas: ["auditoria"] }, x4: { areas: ["auditoria"] } };
const JAN = { x1: true, x2: true, x3: true, x4: true };
const DM = { id: "Z", titulo: "z", area: "backend", tipo: "executar", prioridade: 2, criada_em: H(0), tarefa: T, finalidade: "execucao" };
const ent = (sha) => `feito\nENTREGA: repo=rf-sistemas/solutions-estudio ramo=@ORD commit=${sha}`;   // @ORD → entrega/<código da ordem> (E-6)
const par = (v, ordem, sha) => `PARECER: ${v} ordem=${ordem} commit=${sha} parecer=rf-sistemas/solutions-tests@${P40}/p.md sha256=${P64}`;
const C = (ordem, para, fin, detalhe) => ({ ordem, para, tarefa: T, finalidade: fin, detalhe: detalhe.replace("ramo=@ORD", "ramo=entrega/" + ordem.toLowerCase()) });
// roda uma sequência de rodadas, passando o estado SALVO EM TEXTO de uma para a outra (como em produção)
function rodadas(passos, base = {}) {
  let txt = null; const out = [];
  for (const [h, extra] of passos) {
    const r = distribuir({ desenvolvedores: devs, especialidades: ESP, registro: REGB, painel: { ordens: [] }, janela: JAN, escopo, lido_em: H(h),
      estado: txt ? carregarEstado(txt) : null, demandas: txt ? [] : [DM], ...base, ...extra }, dep, new Date(H(h)));
    txt = salvarEstado(r.estado); out.push(r);
  }
  return out;
}
const sit = (r, id) => r.estado.demandas.find((d) => d.id === id)?.situacao;
const sug = (r) => r.sugestoes.map((s) => [s.agente, s.demanda]);

test("DS-A1 CORRIGIR abre correção; APROVADO vira aprovada pelo auditor; sem parecer vinculado, de outra ordem ou outro commit → em decisão", () => {
  const corr = rodadas([[1, { conclusoes: [C("ORD-1", "x1", "execucao", ent(S1))] }], [2, { conclusoes: [C("ORD-2", "x3", "auditoria-1", par("CORRIGIR", "ORD-2", S1))] }]]);
  assert.equal(sit(corr[1], "Z"), "em_correcao"); assert.equal(sit(corr[1], "Z-COR1"), "pendente"); assert.deepEqual(sug(corr[1]), [["x1", "Z-COR1"]]);
  const apr = rodadas([[1, { conclusoes: [C("ORD-1", "x1", "execucao", ent(S1))] }], [2, { conclusoes: [C("ORD-2", "x3", "auditoria-1", par("APROVADO", "ORD-2", S1))] }]]);
  assert.equal(sit(apr[1], "Z"), "aprovada_pelo_auditor"); assert.deepEqual(sug(apr[1]), []);
  for (const [nome, det, tipo] of [["sem parecer", "ok, aprovado", "parecer_invalido"], ["parecer sem vínculo", "PARECER: APROVADO", "parecer_invalido"],
    ["outra ordem", par("APROVADO", "ORD-9", S1), "parecer_sem_vinculo"], ["outro commit", par("APROVADO", "ORD-2", S2), "parecer_divergente"]]) {
    const r = rodadas([[1, { conclusoes: [C("ORD-1", "x1", "execucao", ent(S1))] }], [2, { conclusoes: [C("ORD-2", "x3", "auditoria-1", det)] }]]);
    assert.equal(sit(r[1], "Z-AUD1"), "em_decisao", nome); assert.equal(sit(r[1], "Z"), "entregue", nome);
    assert.ok(r[1].impedimentos.some((i) => i.tipo === tipo && i.demanda === "Z-AUD1"), nome);
  }
});
test("DS-A2 cada reentrega abre uma auditoria NOVA, sobre o commit novo", () => {
  const r = rodadas([[1, { conclusoes: [C("ORD-1", "x1", "execucao", ent(S1))] }], [2, { conclusoes: [C("ORD-2", "x3", "auditoria-1", par("CORRIGIR", "ORD-2", S1))] }],
    [3, { conclusoes: [C("ORD-3", "x1", "correcao-1", ent(S2))] }]]);
  const a1 = r[2].estado.demandas.find((d) => d.id === "Z-AUD1"), a2 = r[2].estado.demandas.find((d) => d.id === "Z-AUD2");
  assert.equal(a1.commit_auditado, S1); assert.equal(a2.commit_auditado, S2); assert.equal(a2.finalidade, "auditoria-2"); assert.equal(a2.situacao, "pendente");
  assert.deepEqual(sug(r[2]), [["x3", "Z-AUD2"]]);
  // parecer da 2ª rodada sobre o commit ANTIGO não serve
  const v = rodadas([[1, { conclusoes: [C("ORD-1", "x1", "execucao", ent(S1))] }], [2, { conclusoes: [C("ORD-2", "x3", "auditoria-1", par("CORRIGIR", "ORD-2", S1))] }],
    [3, { conclusoes: [C("ORD-3", "x1", "correcao-1", ent(S2))] }], [4, { conclusoes: [C("ORD-4", "x3", "auditoria-2", par("APROVADO", "ORD-4", S1))] }]]);
  assert.equal(sit(v[3], "Z-AUD2"), "em_decisao"); assert.notEqual(sit(v[3], "Z"), "aprovada_pelo_auditor");
});
test("DS-A3 independência na cadeia: autores de qualquer rodada não auditam; quem auditou não corrige; auditoria do próprio autor → em decisão", () => {
  // x1 entrega; x3 pede correção; x1 fora da janela → a correção vai para x2 (x3 nunca)
  const r = rodadas([[1, { conclusoes: [C("ORD-1", "x1", "execucao", ent(S1))] }], [2, { janela: { ...JAN, x1: false }, conclusoes: [C("ORD-2", "x3", "auditoria-1", par("CORRIGIR", "ORD-2", S1))] }],
    [3, { conclusoes: [C("ORD-3", "x2", "correcao-1", ent(S2))] }]]);
  assert.deepEqual(sug(r[1]), [["x2", "Z-COR1"]]);
  const a2 = r[2].estado.demandas.find((d) => d.id === "Z-AUD2"); assert.deepEqual([...a2.autor_entrega].sort(), ["x1", "x2"]);
  assert.ok(sug(r[2]).every(([ag]) => !["x1", "x2"].includes(ag)));
  // auditor sem independência: um "auditor" que também foi autor (Registro com os dois papéis simulado)
  const reg2 = REGB.map((a) => (a.id === "x2" ? simulado("x2", "X2", "revisor", ["executar", "auditar"]) : a));
  const s = rodadas([[1, { conclusoes: [C("ORD-1", "x2", "execucao", ent(S1))] }], [2, { conclusoes: [C("ORD-2", "x2", "auditoria-1", par("APROVADO", "ORD-2", S1))] }]], { registro: reg2 });
  assert.equal(sit(s[1], "Z-AUD1"), "em_decisao"); assert.ok(s[1].impedimentos.some((i) => i.tipo === "independencia"));
  // agente que executa E audita (revisor): autor de QUALQUER rodada não audita; quem auditou não é sugerido para corrigir
  const reg3 = REGB.map((a) => (a.id === "x2" ? simulado("x2", "X2", "revisor", ["executar", "auditar"]) : a));
  const ESP3 = { ...ESP, x2: { areas: ["backend", "auditoria"] } };
  const u = rodadas([[1, { conclusoes: [C("ORD-1", "x2", "execucao", ent(S1))] }], [2, { janela: { ...JAN, x2: false }, conclusoes: [C("ORD-2", "x3", "auditoria-1", par("CORRIGIR", "ORD-2", S1))] }],
    [3, { janela: { ...JAN, x3: false, x4: false }, conclusoes: [C("ORD-3", "x1", "correcao-1", ent(S2))] }]], { registro: reg3, especialidades: ESP3 });
  assert.ok(!sug(u[2]).some(([ag]) => ag === "x2"), "autor da 1ª rodada sugerido para auditar a 2ª");
  // o papel no Registro muda entre rodadas (x2 auditou como revisor e agora está como executor): a cadeia continua barrando
  const reg4 = REGB.map((a) => (a.id === "x2" ? simulado("x2", "X2", "executor", ["executar"]) : a));
  const w = rodadas([[1, { conclusoes: [C("ORD-1", "x1", "execucao", ent(S1))] }], [2, { registro: reg4, janela: { ...JAN, x1: false }, conclusoes: [C("ORD-2", "x2", "auditoria-1", par("CORRIGIR", "ORD-2", S1))] }]],
    { registro: reg3, especialidades: ESP3 });
  assert.ok(w[1].aguardando.length + w[1].impedimentos.filter((i) => i.demanda === "Z-COR1").length > 0);
  assert.ok(!sug(w[1]).some(([ag]) => ag === "x2"), "quem auditou foi sugerido para corrigir");
  // quem auditou não pode entregar a correção
  const q = rodadas([[1, { conclusoes: [C("ORD-1", "x1", "execucao", ent(S1))] }], [2, { conclusoes: [C("ORD-2", "x3", "auditoria-1", par("CORRIGIR", "ORD-2", S1))] }],
    [3, { conclusoes: [C("ORD-3", "x3", "correcao-1", ent(S2))] }]]);
  assert.equal(sit(q[2], "Z-COR1"), "em_decisao"); assert.ok(q[2].impedimentos.some((i) => i.tipo === "independencia"));
});
test("DS-A4 dependência só é liberada pelo encerramento (ou pela aprovação independente, se pedido) — nunca pela entrega", () => {
  const W = { id: "W", titulo: "w", area: "backend", tipo: "executar", prioridade: 9, criada_em: H(0), tarefa: "TSK-20261221-ZZZ002", finalidade: "execucao", depende_de: ["Z"] };
  const passos = [[1, { demandas: [DM, W], conclusoes: [C("ORD-1", "x1", "execucao", ent(S1))] }], [2, { conclusoes: [C("ORD-2", "x3", "auditoria-1", par("APROVADO", "ORD-2", S1))] }],
    [3, { decisoes: [{ demanda: "Z", referencia: "ORD-2", commit: S1, resultado: "aprovar", por: "renato", em: H(3), prova: { tipo: "pts_decisao", id: 1 } }] }]];
  const r = rodadas(passos);
  assert.ok(!sug(r[0]).some(([, d]) => d === "W")); assert.ok(r[0].aguardando.some((a) => a.demanda === "W" && /Z \(entregue\)/.test(a.motivo)));
  assert.ok(!sug(r[1]).some(([, d]) => d === "W")); assert.ok(r[1].aguardando.some((a) => a.demanda === "W" && /Z \(aprovada_pelo_auditor\)/.test(a.motivo)));
  assert.equal(sit(r[2], "Z"), "encerrada"); assert.ok(sug(r[2]).some(([, d]) => d === "W"));
  const ind = rodadas(passos, { liberarApos: "aprovacao_independente" });
  assert.ok(!sug(ind[0]).some(([, d]) => d === "W")); assert.ok(sug(ind[1]).some(([, d]) => d === "W"));
  // decisão de outro commit, de outra referência ou de quem não é o Renato não encerra
  for (const d of [{ referencia: "ORD-2", commit: S2, por: "renato" }, { referencia: "ORD-9", commit: S1, por: "renato" }, { referencia: "ORD-2", commit: S1, por: "joana" },
    { referencia: "ORD-2", commit: S1, por: "renato", prova: undefined }, { referencia: "ORD-2", commit: S1, por: "renato", prova: { tipo: "pts_decisao", id: 99 } }]) {   // FS-9: sem prova / prova inexistente
    const x = rodadas([...passos.slice(0, 2), [3, { decisoes: [{ demanda: "Z", resultado: "aprovar", em: H(3), prova: { tipo: "pts_decisao", id: 1 }, ...d }] }]]);
    assert.notEqual(sit(x[2], "Z"), "encerrada", JSON.stringify(d)); assert.ok(!sug(x[2]).some(([, dd]) => dd === "W"));
  }
});
test("DS-A5 estado entre ciclos: salvo em texto e recarregado; conclusão repetida não é reaplicada; demanda reenviada não reinicia; adulteração é recusada", () => {
  const r = rodadas([[1, { conclusoes: [C("ORD-1", "x1", "execucao", ent(S1))] }], [2, { demandas: [{ ...DM, situacao: "pendente" }], conclusoes: [C("ORD-1", "x1", "execucao", ent(S1))] }]]);
  assert.equal(sit(r[1], "Z"), "entregue"); assert.equal(r[1].estado.demandas.filter((d) => d.id.startsWith("Z-AUD")).length, 1);
  assert.equal(r[1].estado.demandas.filter((d) => d.id === "Z").length, 1, "a demanda reenviada criou outra cópia"); assert.ok(!sug(r[1]).some(([, d]) => d === "Z"));
  assert.ok(r[1].andamento.some((a) => a.situacao === "ignorada")); assert.equal(r[1].rodada, 2);
  const txt = salvarEstado(r[1].estado); assert.deepEqual(carregarEstado(txt), JSON.parse(JSON.stringify(r[1].estado)));
  const o = JSON.parse(txt); o.estado.demandas[0].situacao = "encerrada";
  assert.throws(() => carregarEstado(JSON.stringify(o)), /adulterado/); assert.throws(() => carregarEstado(txt.slice(0, 50)), /ilegível/);
  assert.throws(() => carregarEstado(JSON.stringify({ estado: { ...r[1].estado, versao: "X" }, sha256: "0" })), /outra versão/);
});
test("DS-A6 disponibilidade real e vigente: sem data, retrato velho ou janela vencida → ninguém livre", () => {
  const um = (extra) => distribuir({ desenvolvedores: devs, especialidades: ESP, registro: REGB, painel: { ordens: [] }, janela: JAN, escopo, demandas: [DM], ...extra }, dep, new Date(H(5)));
  assert.deepEqual(sug(um({ lido_em: H(5) })), [["x1", "Z"]]);
  for (const [nome, extra] of [["sem data", {}], ["11 min", { lido_em: H(5 - 11 / 60) }], ["do futuro", { lido_em: H(6) }], ["janela vencida", { lido_em: H(5), janelaCentral: { janela: "J", fim: H(4.9) } }]]) {
    const r = um(extra); assert.deepEqual(r.sugestoes, [], nome); assert.ok(r.agentes.every((a) => a.estado !== "livre"), nome);
  }
});
test("DS-B1 sessão parada vira impedimento à Joana, o agente segue ocupado e a demanda não é reatribuída", () => {
  const painel = { ordens: [ord(1, "x1", T, "executar", "execucao", "em_execucao", 1, { atividade: [{ fase: "recebida", em: H(1) }] })] };
  const r = distribuir({ desenvolvedores: devs, especialidades: ESP, registro: REGB, painel, janela: JAN, escopo, lido_em: H(5), demandas: [DM] }, dep, new Date(H(5)));
  assert.equal(r.agentes.find((a) => a.id === "x1").estado, "ocupado");
  assert.ok(r.impedimentos.some((i) => i.tipo === "sessao_parada" && i.quem === "X1" && /continua reservada/.test(i.motivo)));
  assert.deepEqual(r.sugestoes, []); assert.ok(r.aguardando.some((a) => a.demanda === "Z"));
  const viva = distribuir({ desenvolvedores: devs, especialidades: ESP, registro: REGB, painel: { ordens: [{ ...painel.ordens[0], atividade: [{ fase: "recebida", em: H(4.5) }] }] }, janela: JAN, escopo, lido_em: H(5), demandas: [DM] }, dep, new Date(H(5)));
  assert.ok(!viva.impedimentos.some((i) => i.tipo === "sessao_parada"));
});
test("DS-B2 dependência inexistente, de si mesma ou circular: impedimento, e quem depende delas também trava; o resto segue", () => {
  const d = (id, dep_) => ({ id, titulo: id, area: "backend", tipo: "executar", prioridade: 1, criada_em: H(0), tarefa: "TSK-20261221-ZZZ0" + id, finalidade: "execucao", depende_de: dep_ });
  const ds = [d("A1", ["B1"]), d("B1", ["A1"]), d("C1", ["A1"]), d("D1", ["XX"]), d("E1", ["E1"]), d("F1", [])];
  const v = validarDependencias(ds);
  assert.deepEqual([...v.ciclo].sort(), ["A1", "B1"]); assert.deepEqual([...v.invalidas.keys()].sort(), ["D1", "E1"]); assert.deepEqual([...v.travadas].sort(), ["A1", "B1", "C1", "D1", "E1"]);
  const r = distribuir({ desenvolvedores: devs, especialidades: ESP, registro: REGB, painel: { ordens: [] }, janela: JAN, escopo, lido_em: H(5), demandas: ds }, dep, new Date(H(5)));
  assert.ok(r.impedimentos.some((i) => i.tipo === "dependencia_circular" && /A1 → B1/.test(i.motivo)));
  assert.ok(r.impedimentos.some((i) => i.tipo === "dependencia_invalida" && i.demanda === "D1" && /XX \(não existe\)/.test(i.motivo)));
  assert.ok(r.impedimentos.some((i) => i.tipo === "dependencia_invalida" && i.demanda === "E1" && /si mesma/.test(i.motivo)));
  assert.deepEqual(sug(r).map(([, x]) => x), ["F1"]);
  for (const id of ["A1", "B1", "C1", "D1", "E1"]) assert.ok(r.aguardando.some((a) => a.demanda === id && /dependência inválida ou circular/.test(a.motivo)), id);
});
test("DS-B3 sem papel no Registro não executa; tipo de ordem sem papel definido vira impedimento", () => {
  const semPapel = REGB.map((a) => (a.id === "x1" ? { ...a, papel: undefined } : a));
  const r = distribuir({ desenvolvedores: devs, especialidades: ESP, registro: semPapel, painel: { ordens: [] }, janela: JAN, escopo, lido_em: H(5), demandas: [DM] }, dep, new Date(H(5)));
  assert.equal(r.agentes.find((a) => a.id === "x1").estado, "indisponivel"); assert.deepEqual(sug(r), [["x2", "Z"]]);
  const so = distribuir({ desenvolvedores: [devs[0]], especialidades: ESP, registro: semPapel, painel: { ordens: [] }, janela: JAN, escopo, lido_em: H(5), demandas: [DM] }, dep, new Date(H(5)));
  assert.deepEqual(so.sugestoes, []);
  const inf = distribuir({ desenvolvedores: devs, especialidades: ESP, registro: REGB, painel: { ordens: [] }, janela: JAN, escopo, lido_em: H(5), demandas: [{ ...DM, tipo: "informar" }] }, dep, new Date(H(5)));
  assert.deepEqual(inf.sugestoes, []); assert.ok(inf.impedimentos.some((i) => i.tipo === "sem_papel" && i.demanda === "Z"));
});
test("DS-B4 ordem impedida ≠ execução ativa: o agente fica livre para OUTRA demanda; a demanda da ordem impedida continua reservada", () => {
  const Y = { id: "Y", titulo: "y", area: "backend", tipo: "executar", prioridade: 1, criada_em: H(0), tarefa: "TSK-20261221-ZZZ003", finalidade: "execucao" };
  const painel = { ordens: [ord(1, "x1", T, "executar", "execucao", "impedida", 2, { atividade: [{ fase: "impedimento", detalhe: "falta credencial", em: H(2) }] })] };
  const r = distribuir({ desenvolvedores: devs.slice(0, 1), especialidades: ESP, registro: REGB, painel, janela: JAN, escopo, lido_em: H(5), demandas: [DM, Y] }, dep, new Date(H(5)));
  assert.equal(r.agentes[0].estado, "livre"); assert.deepEqual(sug(r), [["x1", "Y"]]);
  assert.ok(r.aguardando.some((a) => a.demanda === "Z" && /reservada pela ordem impedida/.test(a.motivo)));
  assert.ok(r.impedimentos.some((i) => i.tipo === "ordem_impedida" && i.quem === "X1" && /continua reservada/.test(i.motivo)));
  const todos = distribuir({ desenvolvedores: devs, especialidades: ESP, registro: REGB, painel, janela: JAN, escopo, lido_em: H(5), demandas: [DM] }, dep, new Date(H(5)));
  assert.deepEqual(todos.sugestoes, [], "a demanda reservada não vai para outro agente");
});
