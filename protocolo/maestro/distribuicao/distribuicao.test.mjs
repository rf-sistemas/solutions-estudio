// Propriedades da distribuição (D1, 21/12/2026). Uso: REGISTRO=<dir com registro-agentes/ do D7 da249c4> node --test distribuicao.test.mjs
import { test } from "node:test"; import assert from "node:assert/strict"; import { spawnSync } from "node:child_process";
import fs from "node:fs"; import os from "node:os"; import path from "node:path"; import { fileURLToPath } from "node:url";
const AQUI = path.dirname(fileURLToPath(import.meta.url)), OUT = path.join(fs.mkdtempSync(path.join(os.tmpdir(), "dist-")), "s.md");
const rodar = () => { const r = spawnSync(process.execPath, [path.join(AQUI, "simulacao.mjs"), process.env.REGISTRO, OUT], { encoding: "utf8" }); assert.equal(r.status, 0, r.stderr); return JSON.parse(fs.readFileSync(OUT.replace(/\.md$/, ".json"), "utf8")); };
const R = rodar(), rodadas = [R.A, R.B1, R.B2, R.B3];
test("DS-1 Registro real: só o D1 é acionável hoje; D4/D6/D8 fora do Registro viram impedimento; D2/D3/D5/D7 indisponíveis com o motivo do Registro", () => {
  assert.deepEqual(R.A.sugestoes.map((s) => s.apelido), ["D1"]);
  const est = Object.fromEntries(R.A.agentes.map((a) => [a.apelido, a.estado]));
  assert.deepEqual(est, { D1: "livre", D2: "indisponivel", D3: "indisponivel", D4: "fora_do_registro", D5: "indisponivel", D6: "fora_do_registro", D7: "indisponivel", D8: "fora_do_registro" });
  assert.deepEqual(R.A.impedimentos.filter((i) => i.tipo === "fora_do_registro").map((i) => i.quem), ["D4", "D6", "D8"]);
});
test("DS-2 só agente LIVRE recebe sugestão, e no máximo uma por rodada", () => {
  for (const r of rodadas) { const livres = new Set(r.agentes.filter((a) => a.estado === "livre").map((a) => a.id)); const ag = r.sugestoes.map((s) => s.agente);
    assert.ok(ag.every((a) => livres.has(a))); assert.equal(new Set(ag).size, ag.length); }
});
test("DS-3 nenhuma sugestão duplica ordem viva (conferência da Central: 'pode emitir')", () => {
  for (const r of rodadas) for (const s of r.sugestoes) assert.match(s.duplicidade, /^pode emitir/);
});
test("DS-4 trabalho em andamento respeitado: D2 ocupado nas rodadas 1 e 2 não recebe nada e a DM-02 não é reatribuída", () => {
  for (const r of [R.B1, R.B2]) { assert.equal(r.agentes.find((a) => a.apelido === "D2").estado, "ocupado"); assert.ok(!r.sugestoes.some((s) => s.apelido === "D2" || s.demanda === "DM-02")); }
});
test("DS-5 auditoria nunca vai para o autor da entrega (segregação) e nunca para quem não tem 'auditar' no Registro", () => {
  for (const r of rodadas) for (const s of r.sugestoes.filter((x) => x.tipo === "auditar")) {
    const dm = r.demandas.find((d) => d.id === s.demanda); assert.ok(![].concat(dm.autor_entrega ?? []).includes(s.agente), "auditor = autor"); assert.ok(["D3", "D5"].includes(s.apelido)); }
  const aud = R.B3.sugestoes.find((s) => s.demanda === "DM-01-AUD1"); assert.equal(aud.apelido, "D3");
});
test("DS-6 dependência (DS-A4): DM-07 NÃO é liberada pela entrega da DM-01 — só depois da aprovação", () => {
  assert.ok(R.B1.aguardando.some((a) => a.demanda === "DM-07" && /depende de DM-01/.test(a.motivo)));
  for (const r of [R.B2, R.B3]) { assert.ok(!r.sugestoes.some((s) => s.demanda === "DM-07")); assert.ok(r.aguardando.some((a) => a.demanda === "DM-07" && /DM-01 \((entregue|aprovada_pelo_auditor)\).*só após aprovação/.test(a.motivo))); }
});
test("DS-7 duplicidade entre demandas: o pedido repetido DM-08 nunca vira sugestão", () => {
  for (const r of rodadas) assert.ok(!r.sugestoes.some((s) => s.demanda === "DM-08"));
  assert.ok(R.B3.aguardando.some((a) => a.demanda === "DM-08" && /duplicada de DM-02/.test(a.motivo)));
});
test("DS-8 conclusão sem ENTREGA: a demanda fica em decisão, vai à Joana e não é reatribuída", () => {
  assert.ok(R.B2.impedimentos.some((i) => i.tipo === "conclusao_sem_entrega" && i.demanda === "DM-05"));
  for (const r of [R.B2, R.B3]) assert.ok(!r.sugestoes.some((s) => s.demanda === "DM-05"));
});
test("DS-9 entregas atualizam o andamento e abrem auditoria; ordem impedida e demanda sem especialista vão à Joana", () => {
  assert.deepEqual(R.B2.andamento.filter((x) => x.situacao === "entregue").map((x) => x.demanda), ["DM-01", "DM-03"]);
  assert.ok(R.B2.andamento.some((x) => x.demanda === "DM-01-AUD1" && x.situacao === "aberta"));
  for (const r of rodadas) { assert.ok(r.impedimentos.some((i) => i.tipo === "ordem_impedida" && i.quem === "D8")); assert.ok(r.impedimentos.some((i) => i.tipo === "sem_especialista" && i.demanda === "DM-09")); }
});
test("DS-10 cada sugestão traz os motivos (prioridade, especialidade, disponibilidade e Registro)", () => {
  for (const r of rodadas) for (const s of r.sugestoes) { const m = s.motivo.join(" ");
    for (const re of [/prioridade \d/, /especialidade (principal|secundária)/, /livre \(acionável/, /permitido no Registro/]) assert.match(m, re); }
});
test("DS-11 determinismo: mesma entrada, mesma saída", () => { const B = rodar(); assert.deepEqual(B, R); });
test("DS-12 só cálculo: o módulo não importa rede, arquivo nem banco e não emite ordem", () => {
  const src = fs.readFileSync(path.join(AQUI, "distribuicao.mjs"), "utf8");
  assert.doesNotMatch(src, /^\s*import /m); assert.doesNotMatch(src, /fetch\(|ordem_emitir\(|rpc\(|node:fs|node:net/);
});

// ---------- regras isoladas (cada uma sem outra regra que a encubra) ----------
const { distribuir } = await import(path.join(AQUI, "distribuicao.mjs"));
const { classificarFila, conferirDuplicidade } = await import(path.join(AQUI, "../../../autonomia-d4/fila/classificar.mjs"));
const { lerEntrega } = await import(path.join(AQUI, "../../../autonomia-d4/coordenacao/proximo-passo.mjs"));
const { avaliarAcionamento } = await import(path.join(process.env.REGISTRO, "registro-agentes/registro-core.mjs"));
const { simulado, H, ord } = await import(path.join(AQUI, "cenarios.mjs"));
const dep = { avaliarAcionamento, classificarFila, conferirDuplicidade, lerEntrega };
const devs = [{ id: "x1", apelido: "X1" }, { id: "x2", apelido: "X2" }], jan = { x1: true, x2: true };
const dm = (o) => ({ id: "Z-1", titulo: "z", prioridade: 1, criada_em: H(1), tarefa: "TSK-20261221-ZZZ001", finalidade: "execucao", ...o });
test("DS-13 segregação isolada: o autor (revisor apto) não audita a própria entrega; o outro revisor sim", () => {
  const reg = [simulado("x1", "X1", "revisor", ["auditar"]), simulado("x2", "X2", "revisor", ["auditar"])];
  const esp = { x1: { areas: ["auditoria"] }, x2: { areas: ["auditoria"] } };
  const r = distribuir({ desenvolvedores: devs, especialidades: esp, registro: reg, painel: { ordens: [] }, janela: jan, lido_em: H(7),
    demandas: [dm({ area: "auditoria", tipo: "auditar", finalidade: "auditoria-1", autor_entrega: "x1" })] }, dep, new Date(H(7)));
  assert.deepEqual(r.sugestoes.map((s) => s.agente), ["x2"]);
});
test("DS-14 ordem viva em OUTRO agente: a mesma tarefa+finalidade não vai para um segundo agente livre", () => {
  const reg = [simulado("x1", "X1", "executor", ["executar"]), simulado("x2", "X2", "executor", ["executar"])];
  const esp = { x1: { areas: ["backend"] }, x2: { areas: ["backend"] } };
  const painel = { ordens: [ord(1, "x1", "TSK-20261221-ZZZ001", "executar", "execucao", "em_execucao", 6, { atividade: [{ fase: "recebida", em: H(6) }] })] };
  const r = distribuir({ desenvolvedores: devs, especialidades: esp, registro: reg, painel, janela: jan, lido_em: H(7), demandas: [dm({ area: "backend", tipo: "executar" })] }, dep, new Date(H(7)));
  assert.deepEqual(r.sugestoes, []); assert.match(r.aguardando[0].motivo, /ordem viva .* para X1: não duplicar/);
});
test("DS-15 tipo de ordem do Registro isolado: revisor sem 'auditar' nos tipos não recebe auditoria", () => {
  const reg = [simulado("x1", "X1", "revisor", ["revisar", "informar"]), simulado("x2", "X2", "revisor", ["auditar"])];
  const esp = { x1: { areas: ["auditoria"] }, x2: { areas: ["auditoria"] } };
  const r = distribuir({ desenvolvedores: devs, especialidades: esp, registro: reg, painel: { ordens: [] }, janela: jan, lido_em: H(7),
    demandas: [dm({ area: "auditoria", tipo: "auditar", finalidade: "auditoria-1" })] }, dep, new Date(H(7)));
  assert.deepEqual(r.sugestoes.map((s) => s.agente), ["x2"]);
});
