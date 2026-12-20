// D4 · Demanda nº 20 — o ciclo completo da demonstração, conferido (e a saída guardada em evidencias/saida-ciclo.txt).
import test from "node:test";
import assert from "node:assert/strict";
import { writeFileSync } from "node:fs";
import { execSync } from "node:child_process";
import { fileURLToPath } from "node:url";
import { executarCiclo } from "../demo/ciclo-completo.mjs";
// banco LIMPO só para a demonstração: base (cadeia real + fictícios) + a proposta, sem o que os outros testes gravaram
const P = process.env.D4_PSQL;
execSync(`${P} -q -c "drop database if exists d4ciclo" -c "create database d4ciclo template base"`);
execSync(`${P} -d d4ciclo -q -v ON_ERROR_STOP=1 -f ${fileURLToPath(new URL("../sql/d4_joana_estudio.sql", import.meta.url))}`);

test("Z01 ciclo completo: pedido → protocolo → Joana → Maestro → impedimento → entrega → correção → nova entrega; Motor só autorizado", async () => {
  const linhas = []; const r = await executarCiclo((l) => linhas.push(l), "d4ciclo");
  writeFileSync(new URL("../evidencias/saida-ciclo.txt", import.meta.url), linhas.join("\n") + "\n");
  assert.equal(r.r1.ok, false); assert.equal(r.r1.pendente, true);
  assert.equal(r.r2.status, 201); assert.equal(r.r3.protocolo, r.prot); assert.equal(r.r4.protocolo, r.prot); assert.equal(r.duplicadas, 1);
  const tipos = r.tela.eventos.map((e) => e.tipo);
  for (const t of ["pedido", "resposta_joana", "mensagem_solicitante", "encaminhado", "andamento", "impedimento", "entrega", "correcao_solicitada", "motor_autorizado"]) assert.ok(tipos.includes(t), t);
  assert.equal(tipos.filter((t) => t === "resposta_joana").length, 2);          // 1 do estudio_responder (repetido) + 1 do comentar_demanda
  assert.equal(tipos.filter((t) => t === "correcao_solicitada").length, 2);     // D3 + Ana (dois toques = 1)
  assert.equal(tipos.filter((t) => t === "entrega").length, 2);
  assert.equal(r.tela.situacao, "entregue"); assert.deepEqual(r.tela.tarefas, [r.tarefa]);
  assert.equal(r.c1.status, 201); assert.equal(r.c2.status, 200);
  assert.equal(r.m1.status, 403); assert.equal(r.m2.status, 428); assert.equal(r.aj.status, 403); assert.equal(r.ar.status, 201); assert.equal(r.m3.ok, true);
  assert.equal(r.cadeia.ok, true); assert.equal(r.pedidosMotor, 0);
});
