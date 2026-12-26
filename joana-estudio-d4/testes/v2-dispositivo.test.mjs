// D4 · V-2 (parecer D3 d9f3e1f) — a conversa existente vem do SERVIDOR quando a pessoa troca de dispositivo, com o vínculo do pedido.
// Banco real do canal (Postgres 16 descartável), rota e cliente reais; cada "aparelho" tem a sua própria guarda (localStorage). Fictício.
//   VB01 caso de 26/12: pedido no computador, "Prossiga com o pedido da mensagem N" no celular = o MESMO protocolo e a MESMA demanda
//   VB02 várias conversas: volta aquela em que a pessoa escreveu por último, não a criada por último
//   VB03 outra pessoa do mesmo projeto não recebe a conversa; ela abre a dela
//   VB04 "+ Nova" no celular abre conversa nova e a do computador continua intacta
//   VB05 demanda visual em outro aparelho: a mensagem fica GRAVADA na conversa da demanda (antes o texto se perdia)
//   VB06 sem resposta do servidor nada é aberto; o reenvio com a mesma chave entra na conversa certa, uma vez, com o anexo
import test from "node:test";
import assert from "node:assert/strict";
import { execFileSync, execSync } from "node:child_process";
import { createHash } from "node:crypto";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { banco, PSQL, ANA, BRUNO, CHAVE_TESTE, hex } from "./apoio/banco.mjs";
import { criarCliente } from "../nucleo/cliente-estudio.mjs";
import { rotaEstudioJoana } from "../rota/estudio-joana.ts";
import { criarConferenciaCadastro } from "../rota/conferir-cadastro.ts";
import { criarCanalJoanaD4 } from "../adaptador/canal-joana-d4.mjs";

const D4DIR = new URL("../", import.meta.url).pathname, DB = "v2_" + (process.env.D4_DB || "d4").replace(/[^a-z0-9]/g, "");
const psql = (args, input) => execSync(`${PSQL} ${args}`, { input, encoding: "utf8", stdio: ["pipe", "pipe", "pipe"] });
/** cada teste tem o seu banco: a conversa "da pessoa no projeto" não pode vir de outro teste */
let n = 0;
function servidor() {
  const db = `${DB}_${++n}`;
  psql(`-q -c "drop database if exists ${db}" -c "create database ${db} template base"`);
  psql(`-d ${db} -q -1 -v ON_ERROR_STOP=1 -f -`, readFileSync(join(D4DIR, "sql/d4_joana_estudio.sql"), "utf8"));
  psql(`-d ${db} -q -v ON_ERROR_STOP=1 -f -`, execFileSync(process.execPath, [join(D4DIR, "testes/apoio/acessos-ficticios.mjs")], { encoding: "utf8" }));
  const b = banco(db), armazem = new Map();
  const storage = { gravar: async (c, x) => void armazem.set(c, Uint8Array.from(x)), info: async (c) => (armazem.has(c) ? { tamanho: armazem.get(c).length } : null), ler: async (c) => armazem.get(c) };
  const conferencia = criarConferenciaCadastro(b.rpcAsync, CHAVE_TESTE);
  function aparelho(quem, nome) {
    const m = new Map(), guarda = { ler: (k) => (m.has(k) ? JSON.parse(m.get(k)) : null), pôr: (k, v) => (v === null ? m.delete(k) : m.set(k, JSON.stringify(v))) };
    const est = { fora: false };
    const chamar = async (met, cam, corpo) => { if (est.fora && met === "GET") return { status: 503, j: { erro: "fora do ar" } };
      const r = await rotaEstudioJoana(met, cam, corpo === undefined ? null : JSON.stringify(corpo), { id: quem, nome }, b.rpcAsync, storage, conferencia); return { status: r.status, j: r.corpo }; };
    const canal = criarCanalJoanaD4({ cliente: criarCliente({ chamar, guarda, aleatorio: (t) => crypto.getRandomValues(new Uint8Array(t)) }), guarda, lerAnexo: async () => null });
    return { est, guarda, enviar: (texto, o = {}) => canal.enviar({ projeto: "teste", pessoa: quem, texto, chave: "sol-" + hex(24), ...o }),
      nova: async () => { guarda.pôr(`joana_conversa:${quem}:teste`, null); guarda.pôr(`joana_nova:${quem}:teste`, new Date().toISOString()); await new Promise((r) => setTimeout(r, 5)); } };   // a pessoa não digita no mesmo milissegundo do toque
  }
  const minhas = (prot, quem) => b.rpc("conversa", { protocolo: prot, solicitante: quem }).eventos.filter((e) => e.autor === "solicitante");
  const pedidos = (quem) => b.rpc("meus_pedidos", { solicitante: quem, projeto: "teste" }).pedidos;
  return { b, aparelho, minhas, pedidos };
}

test("VB01 computador → celular: 'Prossiga com o pedido da mensagem N' entra no mesmo protocolo e na mesma demanda", async () => {
  const s = servidor(), pc = s.aparelho(ANA, "Ana"), cel = s.aparelho(ANA, "Ana");
  const a = await pc.enviar("Encaminhe ao D1: corrija a divergência (fictício)."), seq = s.minhas(a.protocolo, ANA)[0].seq;
  const r = await cel.enviar(`Prossiga com o pedido da mensagem ${seq}.`);
  assert.equal(r.protocolo, a.protocolo);
  assert.equal(s.pedidos(ANA).length, 1, "nenhuma demanda a mais");
  assert.deepEqual(s.minhas(a.protocolo, ANA).map((e) => e.tipo), ["pedido", "mensagem_solicitante"]);
  assert.equal((await cel.enviar("Pode seguir.")).protocolo, a.protocolo, "e o celular continua nela");
});

test("VB02 com várias conversas, volta a que recebeu a última mensagem da pessoa, não a criada por último", async () => {
  const s = servidor(), pc = s.aparelho(ANA, "Ana"), cel = s.aparelho(ANA, "Ana");
  const a = await pc.enviar("Pedido A, o que está em uso (fictício)."); await cel.nova();
  const c = await cel.enviar("Pedido B, aberto por engano (fictício)."); assert.notEqual(c.protocolo, a.protocolo);
  await pc.enviar("Continuo no pedido A.");
  assert.equal((await s.aparelho(ANA, "Ana").enviar("Prossiga.")).protocolo, a.protocolo);
  await cel.enviar("Agora sigo no B.");
  assert.equal((await s.aparelho(ANA, "Ana").enviar("Prossiga.")).protocolo, c.protocolo);
  assert.equal(s.pedidos(ANA).length, 2);
});

test("VB03 a conversa de uma pessoa não é recuperada no aparelho de outra", async () => {
  const s = servidor(), a = await s.aparelho(ANA, "Ana").enviar("Pedido da Ana (fictício).");
  const r = await s.aparelho(BRUNO, "Bruno").enviar("Pedido do Bruno (fictício).");
  assert.notEqual(r.protocolo, a.protocolo); assert.equal(s.minhas(a.protocolo, ANA).length, 1);
});

test("VB04 '+ Nova' no celular abre conversa nova; a do computador segue nele", async () => {
  const s = servidor(), pc = s.aparelho(ANA, "Ana"), cel = s.aparelho(ANA, "Ana");
  const a = await pc.enviar("Pedido do computador (fictício)."); await cel.nova();
  const c = await cel.enviar("Outro assunto, conversa nova (fictício)."); assert.notEqual(c.protocolo, a.protocolo);
  assert.equal((await cel.enviar("segue no novo")).protocolo, c.protocolo); assert.equal((await pc.enviar("segue no primeiro")).protocolo, a.protocolo);
});

test("VB05 demanda visual em outro aparelho: a mensagem fica gravada na conversa da demanda", async () => {
  const s = servidor(), dv = { demanda: "DV-001", revisao: "rev-1" };
  const comum = await s.aparelho(ANA, "Ana").enviar("Pedido comum, sem demanda (fictício).");
  const a = await s.aparelho(ANA, "Ana").enviar("Botão fora do padrão (fictício).", dv); assert.notEqual(a.protocolo, comum.protocolo);
  const r = await s.aparelho(ANA, "Ana").enviar("O contorno também, no celular.", dv);
  assert.equal(r.protocolo, a.protocolo);
  assert.deepEqual(s.minhas(a.protocolo, ANA).map((e) => e.texto), ["Botão fora do padrão (fictício).", "O contorno também, no celular."]);
  const outra = await s.aparelho(ANA, "Ana").enviar("Mesma DV em outra revisão (fictício).", { ...dv, revisao: "rev-2" }); assert.notEqual(outra.protocolo, a.protocolo);
  assert.equal((await s.aparelho(ANA, "Ana").enviar("Conversa comum, outro aparelho.")).protocolo, comum.protocolo, "a conversa comum nunca vira a da demanda visual");
});

test("VB06 servidor fora: nada é aberto; o reenvio com a mesma chave entra na conversa certa, uma vez, com o anexo", async () => {
  const s = servidor(), a = await s.aparelho(ANA, "Ana").enviar("Pedido do computador (fictício)."), cel = s.aparelho(ANA, "Ana");
  const dados = Buffer.from("anexo fictício do celular"), m = { chave: "sol-" + hex(24), anexos: [{ nome: "nota.txt", tipo: "text/plain", dados: dados.toString("base64"), origem: "anexo" }] };
  cel.est.fora = true; await assert.rejects(cel.enviar("Mensagem com anexo.", m), (e) => e.codigo === 503); assert.equal(s.pedidos(ANA).length, 1);
  cel.est.fora = false; const r = await cel.enviar("Mensagem com anexo.", m); assert.equal(r.protocolo, a.protocolo);
  await cel.enviar("Mensagem com anexo.", m);
  const ev = s.minhas(a.protocolo, ANA); assert.equal(ev.length, 2); assert.equal(ev[1].anexos[0].sha256, createHash("sha256").update(dados).digest("hex"));
});
