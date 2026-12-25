// D1 · L-1 — o banco confere a passkey exatamente como o conferidor oficial. Rodar por custodia/testes/rodar-passkey-banco.sh.
import test from "node:test"; import assert from "node:assert/strict"; import { execFileSync } from "node:child_process"; import crypto from "node:crypto";
import { conferir } from "../conferir.mjs";
const { assinarPasskey, CHAVE_TESTE, outraChave } = await import(process.env.D1_ASSINAR);
const [cmd, ...args] = process.env.PSQL.split(" ");
const sql = (q) => execFileSync(cmd, [...args, "-At", "-c", q], { encoding: "utf8" }).trim();
const lit = (s) => "'" + String(s).replace(/'/g, "''") + "'";
const banco = (corpo, a) => { const r = sql(`select coalesce(pts_hml.d1_passkey_confere(${lit(corpo)}, ${lit(JSON.stringify(a))}::jsonb), 'OK')`); return r === "OK" ? null : r; };
const igual = (corpo, a, esperado) => { const j = conferir(CHAVE_TESTE, corpo, a), b = banco(corpo, a); assert.equal(b, j, "banco e conferidor divergem");
  if (esperado === null) assert.equal(b, null); else assert.match(String(b), esperado); };
const b64u = (b) => Buffer.from(b).toString("base64url"), de = (s) => Buffer.from(s, "base64url");
const CORPO = "COORDENA/1 autorizar PRP-20261222-0A1B2C3D PROT-1 sol sha256:" + "a".repeat(64) + " ordens=2 custo_brl=0.00 horas=8 ato=1 em=2026-12-22T22:00:00.000Z";
const N = 115792089210356248762697446949407573529996955224135760342422259061068512044369n;

test("PB-01 assinatura válida confere no banco", () => igual(CORPO, assinarPasskey(CORPO), null));
test("PB-02 assinatura de OUTRA chave privada com a mesma credencial (LM-04/LM-05) é recusada", () => igual(CORPO, assinarPasskey(CORPO, { chave: outraChave() }), /assinatura inválida/));
test("PB-03 corpo trocado depois de assinado", () => igual(CORPO.replace("ordens=2", "ordens=9"), assinarPasskey(CORPO), /não corresponde/));
test("PB-04 credencial diferente", () => igual(CORPO, assinarPasskey(CORPO, { credencial: "outra" }), /outra chave/));
test("PB-05 origem diferente", () => igual(CORPO, assinarPasskey(CORPO, { origem: "https://exemplo.invalid" }), /origem/));
test("PB-06 sem presença/verificação do usuário", () => igual(CORPO, assinarPasskey(CORPO, { flags: 0x01 }), /presença/));
test("PB-07 bits da assinatura trocados, autenticador trocado e DER malformado", () => {
  const a = assinarPasskey(CORPO), s = de(a.assinatura); s[s.length - 1] ^= 1; igual(CORPO, { ...a, assinatura: b64u(s) }, /inválida/);
  const t = de(a.autenticador); t[36] ^= 1; igual(CORPO, { ...a, autenticador: b64u(t) }, /inválida/);
  assert.match(banco(CORPO, { ...a, assinatura: b64u(Buffer.from([0x30, 0x02, 0x02, 0x00])) }), /inválida|ilegível/);
  assert.match(banco(CORPO, { ...a, cliente: "%%%" }), /ilegível|inválid/); assert.equal(banco(CORPO, null), "sem assinatura da passkey"); });
test("PB-08 r = 0, s = 0 e s ≥ n são recusados", () => {
  const a = assinarPasskey(CORPO), der = (r, s) => { const h = (x) => { let b = Buffer.from(x.toString(16).padStart(2, "0").replace(/^(.(..)*)$/, "0$1"), "hex"); if (b[0] & 0x80) b = Buffer.concat([Buffer.from([0]), b]); return Buffer.concat([Buffer.from([2, b.length]), b]); };
    const c = Buffer.concat([h(r), h(s)]); return b64u(Buffer.concat([Buffer.from([0x30, c.length]), c])); };
  for (const [r, s] of [[0n, 1n], [1n, 0n], [1n, N], [N, 1n]]) assert.match(banco(CORPO, { ...a, assinatura: der(r, s) }), /inválida/); });
test("PB-09 40 corpos aleatórios: válidos conferem e, com a outra chave, não; banco = conferidor em todos", () => {
  const k2 = outraChave();
  for (let i = 0; i < 20; i++) { const c = CORPO + " " + crypto.randomBytes(12).toString("hex"); igual(c, assinarPasskey(c), null); igual(c, assinarPasskey(c, { chave: k2 }), /inválida/); } });
test("PB-10 a chave de serviço não executa a conferência nem lê a chave fixada", () => {
  const acl = sql("select string_agg(p.proname || ':' || coalesce(p.proacl::text, '-'), ' ') from pg_proc p join pg_namespace n on n.oid = p.pronamespace where n.nspname = 'pts_hml' and (p.proname like 'd1_p256%' or p.proname in ('d1_b64u','d1_der_rs','d1_passkey_confere','d1_chave_renato'))");
  assert.doesNotMatch(acl, /service_role=|anon=|authenticated=|[{,]=X\//, acl); });
test("PB-11 tempo: uma conferência no banco leva menos de 1 s", () => {
  const a = assinarPasskey(CORPO), lit2 = lit(JSON.stringify(a));
  const t = Date.now(); for (let i = 0; i < 5; i++) banco(CORPO + " " + i, assinarPasskey(CORPO + " " + i)); const ms = (Date.now() - t) / 5;
  console.log("PB-11 média no banco: " + Math.round(ms) + " ms por conferência"); assert.ok(ms < 1000, "lenta: " + ms + " ms"); });
