// D4 · Demanda nº 20 · 2ª missão — o ciclo completo da demonstração, conferido, em DOIS bancos limpos:
//   d4ciclo    = base (ORDEM.txt de 51e61a1 + fictícios) + proposta
//   d4v16ciclo = base16 (+ v16 do D1 5e13325/e68da73: leitura v15, fila classificada, Central segura, trava d4_ordem_unica) + proposta
//   d4v16semciclo = base16sem (a mesma v16 SEM o gatilho opcional d4_ordem_unica, como na 1ª homologação) + proposta
// A-15: a saída só vai para evidencias/ com D4_EVIDENCIAS=1 (senão, para o diretório temporário); nada versionado é reescrito.
import test from "node:test";
import assert from "node:assert/strict";
import { writeFileSync, mkdtempSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { execSync } from "node:child_process";
import { fileURLToPath } from "node:url";
import { executarCiclo } from "../demo/ciclo-completo.mjs";

const P = process.env.D4_PSQL, SQL = fileURLToPath(new URL("../sql/d4_joana_estudio.sql", import.meta.url));
const ACESSOS = fileURLToPath(new URL("./apoio/acessos-ficticios.mjs", import.meta.url));   // v4 (B-1): cadastro individual fictício ASSINADO
const destino = process.env.D4_EVIDENCIAS === "1" ? fileURLToPath(new URL("../evidencias/", import.meta.url)) : mkdtempSync(join(tmpdir(), "d4-ciclo-"));
const limpo = (db, base) => { execSync(`${P} -q -c "drop database if exists ${db}" -c "create database ${db} template ${base}"`); execSync(`${P} -d ${db} -q -v ON_ERROR_STOP=1 -f ${SQL}`); execSync(`node ${ACESSOS} | ${P} -d ${db} -q -v ON_ERROR_STOP=1 -f -`); };

async function conferir(db, arquivo) {
  const linhas = []; const r = await executarCiclo((l) => linhas.push(l), db);
  writeFileSync(join(destino, arquivo), linhas.join("\n") + "\n");
  assert.equal(r.e1.offline, true); assert.equal(r.r1b.protocolo, r.prot); assert.equal(r.duplicadas, 1);
  assert.equal(r.invasor.status, 403);
  assert.equal(r.img.content[1].type, "image"); assert.match(JSON.parse(r.voz.content[0].text).transcricao, /dentro do quadro/);
  assert.equal(r.arquivos, 2); assert.equal(r.nov.filter((n) => n.tipo === "resposta_joana").length, 1);
  assert.equal(r.enc2.ja_encaminhado, true); assert.deepEqual(r.tela.tarefas, [r.tarefa]); assert.equal(r.tela.trabalho, r.trab);
  const tipos = r.tela.eventos.map((e) => e.tipo);
  for (const t of ["pedido", "mensagem_solicitante", "resposta_joana", "encaminhado", "andamento", "impedimento", "entrega", "correcao_solicitada", "motor_autorizado", "motor_uso"]) assert.ok(tipos.includes(t), t);
  assert.equal(tipos.filter((t) => t === "correcao_solicitada").length, 2);     // D3 + Ana (toque duplo = 1; 3º toque pede confirmação)
  assert.equal(tipos.filter((t) => t === "entrega").length, 2); assert.equal(tipos.filter((t) => t === "motor_uso").length, 1);
  assert.ok(!tipos.includes("motor_recusado") && !tipos.includes("vinculo_recusado"));
  assert.equal(r.tela.situacao, "entregue"); assert.equal(r.devolucao.at(-1).tipo, "entrega");
  assert.equal(r.c1.status, 201); assert.equal(r.c2.status, 201); assert.equal(r.c3.confirmar, true);
  assert.equal(r.m0.status, 428); assert.equal(r.m1.status, 403); assert.equal(r.aj.status, 403); assert.equal(r.ar.status, 201);
  assert.equal(r.mOutro.status, 403); assert.equal(r.m2.ok, true); assert.equal(r.m2r.ok, false); assert.equal(r.m2r.status, 403);   // B-2/M-4: retentativa depois do uso único não dispara trabalho pago de novo assert.equal(r.m3.status, 403);
  assert.equal(r.cadeia.ok, true); assert.equal(r.pedidosMotor, 0);
  const ems = r.tela.eventos.map((e) => Date.parse(e.em)); assert.deepEqual(ems, [...ems].sort((a, b) => a - b));   // A-7
  return r;
}

test("Z01 ciclo completo (base 51e61a1): pedido → protocolo → anexos/D6 → Joana → Maestro → impedimento → entrega → correção → devolução; Motor só autorizado", async () => {
  limpo("d4ciclo", "base"); await conferir("d4ciclo", "saida-ciclo.txt");
});

test("Z02 o MESMO ciclo sobre a candidata v16 do D1 (5e13325; SQL idêntico a e68da73), com a trava d4_ordem_unica ativa", { skip: process.env.D4_V16 !== "1" && "v16 ausente" }, async () => {
  limpo("d4v16ciclo", "base16"); await conferir("d4v16ciclo", "saida-ciclo-v16.txt");
  // a trava da v16 continua valendo: a mesma finalidade com ordem viva é recusada
  const sem = execSync(`${P} -d d4v16ciclo -At -c "select count(*) from pg_trigger where tgname = 'd4_ordem_unica'"`, { encoding: "utf8" }).trim();
  assert.equal(sem, "1");
});

test("Z03 o MESMO ciclo sobre a v16 SEM o gatilho opcional d4_ordem_unica (1ª homologação)", { skip: process.env.D4_V16 !== "1" && "v16 ausente" }, async () => {
  const n = execSync(`${P} -d base16sem -At -c "select count(*) from pg_trigger where tgname = 'd4_ordem_unica'"`, { encoding: "utf8" }).trim();
  assert.equal(n, "0");                                                          // o banco de partida não tem a trava
  limpo("d4v16semciclo", "base16sem"); await conferir("d4v16semciclo", "saida-ciclo-v16-sem-gatilho.txt");
  const n2 = execSync(`${P} -d d4v16semciclo -At -c "select count(*) from pg_trigger where tgname = 'd4_ordem_unica'"`, { encoding: "utf8" }).trim();
  assert.equal(n2, "0");                                                         // e a proposta do D4 não o recria
});
