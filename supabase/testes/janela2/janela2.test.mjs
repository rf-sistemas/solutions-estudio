// TSK-20261217-G1EB1T — formato assinado JANELA/2 e assinatura pela passkey (simulada, P-256, mesmo formato WebAuthn do aparelho).
// node --test supabase/testes/janela2/janela2.test.mjs   (sem rede, sem chave real)
import { test } from "node:test";
import assert from "node:assert/strict";
import * as K from "../../../custodia/ordens-core.mjs";

const S = globalThis.crypto.subtle, te = new TextEncoder();
const b64u = (b) => Buffer.from(b).toString("base64url");
const sha = async (b) => new Uint8Array(await S.digest("SHA-256", typeof b === "string" ? te.encode(b) : b));
function brutoParaDer(raw) {   // WebCrypto dá r||s; o aparelho (e o núcleo) usa DER
  const int = (v) => { let i = 0; while (i < v.length - 1 && v[i] === 0) i++; v = v.slice(i); if (v[0] & 0x80) v = Uint8Array.of(0, ...v); return Uint8Array.of(0x02, v.length, ...v); };
  const r = int(raw.slice(0, 32)), s = int(raw.slice(32)); return Uint8Array.of(0x30, r.length + s.length, ...r, ...s);
}
// passkey de teste (nunca a do Renato)
const par = await S.generateKey({ name: "ECDSA", namedCurve: "P-256" }, true, ["sign", "verify"]);
const chave = { credencial: "credencial-de-teste", spki: b64u(await S.exportKey("spki", par.publicKey)), rp: "rf-sistemas.github.io", origem: "https://rf-sistemas.github.io" };
async function assinar(corpo, { origem = chave.origem, flags = 0x05 } = {}) {
  const cliente = te.encode(JSON.stringify({ type: "webauthn.get", challenge: b64u(await sha(corpo)), origin: origem }));
  const aut = new Uint8Array(37); aut.set(await sha(chave.rp), 0); aut[32] = flags;
  const dados = new Uint8Array(37 + 32); dados.set(aut, 0); dados.set(await sha(cliente), 37);
  const sig = new Uint8Array(await S.sign({ name: "ECDSA", hash: "SHA-256" }, par.privateKey, dados));
  return { credencial: chave.credencial, autenticador: b64u(aut), cliente: b64u(cliente), assinatura: b64u(brutoParaDer(sig)) };
}
const agora = new Date("2026-12-17T17:00:00.000Z");
const ordem = (texto, horas = 6, extra = {}) => ({ versao: "ORD/1", ordem_id: "ORD-20261217-ABCD1234", emissor: "renato.couto", chave_id: "passkey", classe: "janela",
  tarefa: "TSK-20261217-G1EB1T", texto, emitida_em: agora.toISOString(), expira_em: new Date(agora.getTime() + horas * 3600e3).toISOString(), ...extra });
const ctx = { passkey: chave, arquivo: null, agora };
const T_D1 = "JANELA/2 dev1-claude=2 | teto24 dev1-claude=12 | escopo TSK-20261217-G1EB1T,TSK-20261217-NZ1PNT | só D1";

test("JW-01 preset só D1: lê agentes, quantidade, teto24, escopo e fim", () => {
  const j = K.lerJanela(ordem(T_D1));
  assert.deepEqual({ ok: j.ok, v: j.versao, a: j.agentes, t: j.teto24, e: j.escopo }, { ok: true, v: "JANELA/2", a: { "dev1-claude": 2 }, t: { "dev1-claude": 12 }, e: ["TSK-20261217-G1EB1T", "TSK-20261217-NZ1PNT"] });
});
test("JW-02 duração: 1 h e 24 h valem; 59 min e 24 h + 1 min não", () => {
  assert.ok(K.lerJanela(ordem(T_D1, 1)).ok); assert.ok(K.lerJanela(ordem(T_D1, 24)).ok);
  assert.match(K.lerJanela(ordem(T_D1, 59 / 60)).motivo, /de 1 a 24 h/); assert.match(K.lerJanela(ordem(T_D1, 24 + 1 / 60)).motivo, /de 1 a 24 h/);
});
test("JW-03 quantidade 1..12, teto24 1..24 e quantidade ≤ teto24", () => {
  assert.match(K.lerJanela(ordem("JANELA/2 dev1-claude=13 | teto24 dev1-claude=24 | escopo *")).motivo, /quantidade/);
  assert.match(K.lerJanela(ordem("JANELA/2 dev1-claude=1 | teto24 dev1-claude=25 | escopo *")).motivo, /teto24/);
  assert.match(K.lerJanela(ordem("JANELA/2 dev1-claude=0 | teto24 dev1-claude=12 | escopo *")).motivo, /quantidade/);
  assert.match(K.lerJanela(ordem("JANELA/2 dev1-claude=5 | teto24 dev1-claude=3 | escopo *")).motivo, /acima do teto das 24 h/);
});
test("JW-04 agente fora da lista, repetido, ou teto24 de outro conjunto → recusa", () => {
  assert.match(K.lerJanela(ordem("JANELA/2 maestro=1 | teto24 maestro=1 | escopo *")).motivo, /fora da janela/);
  assert.match(K.lerJanela(ordem("JANELA/2 dev1-claude=1 dev1-claude=1 | teto24 dev1-claude=12 | escopo *")).motivo, /repetido/);
  assert.match(K.lerJanela(ordem("JANELA/2 dev1-claude=1 | teto24 desenvolvedor-3=6 | escopo *")).motivo, /mesmos/);
});
test("JW-05 escopo obrigatório: * explícito ou até 10 tarefas válidas sem repetir", () => {
  assert.equal(K.lerJanela(ordem("JANELA/2 dev1-claude=1 | teto24 dev1-claude=12 | escopo *")).escopo, null);
  assert.equal(K.lerJanela(ordem("JANELA/2 dev1-claude=1 | teto24 dev1-claude=12")).ok, false);
  assert.match(K.lerJanela(ordem("JANELA/2 dev1-claude=1 | teto24 dev1-claude=12 | escopo TSK-1")).motivo, /escopo/);
  const muitas = Array.from({ length: 11 }, (_, i) => `TSK-20261217-AAAAA${"0123456789A"[i]}`).join(",");
  assert.match(K.lerJanela(ordem(`JANELA/2 dev1-claude=1 | teto24 dev1-claude=12 | escopo ${muitas}`)).motivo, /até 10/);
});
test("JW-06 JANELA/1 legado continua aceito até 12 h (volta) e recusado acima", () => {
  assert.equal(K.lerJanela(ordem("JANELA/1 dev1-claude=2 desenvolvedor-3=2 | teste", 12)).versao, "JANELA/1");
  assert.match(K.lerJanela(ordem("JANELA/1 dev1-claude=2", 13)).motivo, /12 h/);
});
test("JW-07 janela não leva para/tipo/referência", () => {
  assert.match(K.lerJanela(ordem(T_D1, 6, { para: "dev1-claude" })).motivo, /não leva/);
});
test("JW-08 assinatura válida da passkey confere a ordem JANELA/2 inteira", async () => {
  const o = ordem(T_D1); const v = await K.conferirOrdem(o, await assinar(K.canonicoOrdem(o)), ctx);
  assert.equal(v.ok, true, v.motivo);
});
test("JW-09 assinatura adulterada: mudar quantidade, teto24, escopo ou validade depois de assinar → recusa", async () => {
  const o = ordem(T_D1); const a = await assinar(K.canonicoOrdem(o));
  for (const mexe of [{ texto: T_D1.replace("dev1-claude=2", "dev1-claude=9") }, { texto: T_D1.replace("teto24 dev1-claude=12", "teto24 dev1-claude=24") },
    { texto: T_D1.replace(",TSK-20261217-NZ1PNT", "") }, { expira_em: new Date(agora.getTime() + 24 * 3600e3).toISOString() }]) {
    const v = await K.conferirOrdem({ ...o, ...mexe }, a, ctx);
    assert.equal(v.ok, false); assert.match(v.motivo, /assinou outro conteúdo/);
  }
});
test("JW-10 assinatura com bytes trocados, outra origem ou sem verificação do usuário → recusa", async () => {
  const o = ordem(T_D1); const c = K.canonicoOrdem(o); const a = await assinar(c);
  const sig = Buffer.from(a.assinatura, "base64url"); sig[sig.length - 1] ^= 1;
  assert.match((await K.conferirOrdem(o, { ...a, assinatura: b64u(sig) }, ctx)).motivo, /inválida|ilegível/);
  assert.match((await K.conferirOrdem(o, await assinar(c, { origem: "https://outro.site" }), ctx)).motivo, /origem/);
  assert.match((await K.conferirOrdem(o, await assinar(c, { flags: 0x01 }), ctx)).motivo, /presença\/verificação/);
});
test("JW-11 validade expirada: ordem já vencida não confere", async () => {
  const o = ordem(T_D1, 1, { emitida_em: "2026-12-17T10:00:00.000Z", expira_em: "2026-12-17T11:00:00.000Z" });
  assert.match((await K.conferirOrdem(o, await assinar(K.canonicoOrdem(o)), ctx)).motivo, /vencida/);
});
test("JW-12 só o Renato abre janela: outro emissor é recusado antes da assinatura", async () => {
  const o = ordem(T_D1, 6, { emissor: "joana" });
  assert.equal((await K.conferirOrdem(o, await assinar(K.canonicoOrdem(o)), ctx)).ok, false);
});
