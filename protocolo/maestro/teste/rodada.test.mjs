// DEV102 · M7/M8 conferidos contra a IAP v0.1.29 (código 919d988, marco 037729f) e entrega por ORDEM e RODADA (rodada.mjs). Sintético.
// Os eventos são montados e assinados pelo CÓDIGO REAL da IAP (supabase/functions/_shared/maestro_d2.mjs: montarEvento, corpoEntrega,
// assinarD2, chavesMaestro) e conferidos pelo maestro-core do D1 com a configuração do D2 ASSINADA (proposta P3/P7, passkey fictícia).
// O texto terminal do D1 (textoTerminal) é comparado byte a byte com o do executor do D2 (central-http.mjs: declararRodada).
// Rodar: IAP_DIR=<checkout 037729f> node --test protocolo/maestro/teste/rodada.test.mjs   (sem IAP_DIR, os testes que usam a IAP são pulados)
import { test } from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { webcrypto } from "node:crypto";
import { conferirEvento, escritaPts, impressaoDe } from "../maestro-core.mjs";
import { carregarPapeis, textoAutorizacaoD2 } from "../papeis.mjs";
import { rodadaDaChave, textoTerminal, escritaPtsRodada, conferirTerminal, arquivoDaRodada, ramoDaOrdem, RE_TERMINAL } from "../rodada.mjs";

const RAIZ = path.join(path.dirname(new URL(import.meta.url).pathname), "..");
const ler = (p) => JSON.parse(fs.readFileSync(path.join(RAIZ, p), "utf8"));
const schema = ler("maestro-1.schema.json"), papeisCfg = ler("papeis-maestro-1.json"), proposta = ler("papeis-maestro-1-d2-proposta.json");
const ex = { entrega: ler("exemplos/01-entrega.json"), impedimento: ler("exemplos/05-impedimento.json") };
const chavesEx = ler("exemplos/chaves-sinteticas.json").chaves, ordemD1 = ler("exemplos/ordem-sintetica.json");
const ordemD2 = { ...ordemD1, para: "desenvolvedor-2" };
const AGORA = Date.parse("2099-01-01T15:00:00Z"), IAP = "rf-sistemas/ia-propria-solutions";
const IAP_DIR = process.env.IAP_DIR, SEM_IAP = !IAP_DIR && "IAP_DIR não informado (checkout da IAP 037729f)";
const D2 = IAP_DIR ? await import(path.join(IAP_DIR, "supabase/functions/_shared/maestro_d2.mjs")) : null;
const CH = IAP_DIR ? await import(path.join(IAP_DIR, "estacao/maestro/central-http.mjs")) : null;
const S = webcrypto.subtle;
async function par() {
  const k = await S.generateKey({ name: "Ed25519" }, true, ["sign", "verify"]);
  return { privada: k.privateKey, pem: "-----BEGIN PUBLIC KEY-----\n" + Buffer.from(await S.exportKey("spki", k.publicKey)).toString("base64") + "\n-----END PUBLIC KEY-----\n" };
}
const kR = await par(), k2 = await par();
const chavesBase = { ...chavesEx, "t-renato": { agente: "renato", assinatura_ed25519: kR.pem, impressao: impressaoDe(kR.pem), ativa: true } };
const assinaTexto = async (t) => Buffer.from(new Uint8Array(await S.sign({ name: "Ed25519" }, kR.privada, new TextEncoder().encode(t)))).toString("base64url");
async function papeisD2Ligado() {
  const c = structuredClone(proposta); const a = { por: "renato", nota: 999, ordem: "ORD-20990101-EXEMPLO1", emitida_em: "2099-01-01T10:00:00Z", identidade: "t-renato" };
  c.agentes["desenvolvedor-2"].autorizacao = null; a.assinatura = await assinaTexto(textoAutorizacaoD2(c, a)); c.agentes["desenvolvedor-2"].autorizacao = a;
  return carregarPapeis(c, { chaves: chavesBase, agora: AGORA });
}
const chaves = () => ({ ...chavesBase, ...D2.chavesMaestro({ assinatura_ed25519: k2.pem }, {}, { d2Ativa: true }) });
const leituraDe = (ev) => ({ tarefa_proximo_seq: ev.leitura.tarefa_proximo_seq, ordem_estado: ev.leitura.ordem_estado, estado_sha256: ev.leitura.estado_sha256 });
const ctx = (p, ev, ordem = ordemD2) => ({ schema, ordem, chaves: chaves(), leituraAtual: leituraDe(ev), referido: null, ciclosReprovados: 0, eventosNaOrdem: 0,
  custoUsdNaOrdem: 0, agora: AGORA, ...p.contextoDaOrdem(ordem) });
const regras = (r) => r.erros.map((x) => x.split(":")[0]);
/** evento do D2 como o executor da v0.1.29 monta (chave <ord>:r<N>:<tipo>:<seq>; entrega no ramo da ordem, arquivo da rodada) */
async function eventoD2(tipo, rodada, { chave, ramo } = {}) {
  const ordem = { codigo: ordemD2.ordem_id ?? ordemD2.codigo, tarefa: ordemD2.tarefa };
  const leitura = { ...ex[tipo].leitura, lido_em: new Date(AGORA - 90e3).toISOString().replace(/\.\d{3}Z$/, "Z") };   // M12: leitura recente
  const corpo = tipo === "entrega"
    ? { ...D2.corpoEntrega({ ordem, commit: ex.entrega.corpo.alvo.commit, arquivos: [arquivoDaRodada(ordem.codigo, rodada)], testes: ex.entrega.corpo.testes,
        evidencias: ex.entrega.corpo.evidencias.map((e) => ({ ...e, ref: e.ref.replace("rf-sistemas/solutions-estudio", IAP) })), criterio_pronto: ex.entrega.corpo.criterio_pronto,
        instrucoes_revisao: ex.entrega.corpo.instrucoes_revisao }) }
    : structuredClone(ex.impedimento.corpo);
  if (ramo) corpo.alvo.ramo = ramo;
  const ev = D2.montarEvento({ tipo, ordem, leitura, corpo, em: new Date(AGORA - 60e3), chave_idempotencia: chave ?? `${ordem.codigo.toLowerCase()}:r${rodada}:${tipo}:${leitura.tarefa_proximo_seq}` });
  return D2.assinarD2(ev, k2.privada, k2.pem);
}

test("RD-0 pino: a cópia do maestro-core na IAP v0.1.29 é byte a byte a deste ramo (o D2 confere com o mesmo núcleo)", { skip: SEM_IAP }, () => {
  assert.equal(fs.readFileSync(path.join(IAP_DIR, "supabase/functions/_shared/estudio/maestro-core.mjs"), "utf8"), fs.readFileSync(path.join(RAIZ, "maestro-core.mjs"), "utf8"));
});
test("RD-1 M7/M8 com a IAP v0.1.29: entrega r0 e r1 e impedimento r0/r2 montados e assinados pelo código REAL do D2 → aceitos pelo núcleo com o D2 ligado (assinado); recusados (M7) com a configuração de HOJE", { skip: SEM_IAP }, async () => {
  const p = await papeisD2Ligado(), hoje = carregarPapeis(papeisCfg);
  for (const [tipo, n] of [["entrega", 0], ["entrega", 1], ["impedimento", 0], ["impedimento", 2]]) {
    const ev = await eventoD2(tipo, n); const r = await conferirEvento(ev, ctx(p, ev));
    assert.deepEqual(r.erros, [], `${tipo} r${n}: ${r.erros.join(" | ")}`); assert.equal(rodadaDaChave(ev), n);
    if (tipo === "entrega") { assert.equal(ev.corpo.alvo.ramo, ramoDaOrdem(ev.ordem)); assert.deepEqual(ev.corpo.arquivos, [arquivoDaRodada(ev.ordem, n)]); }
    assert.ok(regras(await conferirEvento(ev, ctx(hoje, ev))).includes("M7"), "configuração de hoje: D2 desligado");
  }
});
test("RD-2 texto terminal do D1 = texto do executor do D2, byte a byte (declararRodada sobre o escritaPts do núcleo), e passa na regex da Central 1.2.0", { skip: SEM_IAP }, async () => {
  for (const [tipo, n] of [["entrega", 0], ["entrega", 3], ["impedimento", 0], ["impedimento", 1]]) {
    const ev = await eventoD2(tipo, n); const nota = escritaPts(ev).find((w) => w.acao === "nota").texto;
    assert.equal(textoTerminal(ev), CH.declararRodada(nota, n), `${tipo} r${n}`);
    const m = RE_TERMINAL.exec(textoTerminal(ev)); assert.ok(m); assert.equal(m[4], String(n)); assert.equal(m[5], ev.id);
  }
});
test("RD-3 escritaPtsRodada: mesma estrutura do núcleo (impedimento = fase + nota; entrega = nota), só o texto da nota ganha r<N>; seq_esperada e detalhe intactos", { skip: SEM_IAP }, async () => {
  for (const [tipo, n] of [["entrega", 2], ["impedimento", 1]]) {
    const ev = await eventoD2(tipo, n), a = escritaPts(ev), b = escritaPtsRodada(ev);
    assert.equal(a.length, b.length); assert.deepEqual(b.map((w) => w.acao), a.map((w) => w.acao));
    for (let i = 0; i < a.length; i++) { const { texto: ta, ...ra } = a[i], { texto: tb, ...rb } = b[i]; assert.deepEqual(rb, ra); if (ta) assert.equal(tb, CH.declararRodada(ta, n)); }
  }
});
test("RD-4 conferidor externo (O-1b do D3): aceita o terminal exato; recusa tipo trocado no texto, ordem da chave de outra ordem, MEV diferente, rodada do texto ≠ chave, rodada vencida e entrega fora do ramo da ordem (o núcleo recusa já no esquema, M1)", { skip: SEM_IAP }, async () => {
  const ev = await eventoD2("entrega", 1), t = textoTerminal(ev);
  assert.deepEqual(conferirTerminal(ev, t), { ok: true, rodada: 1 }); assert.equal(conferirTerminal(ev, t, { rodadaEsperada: 1 }).ok, true);
  const casos = [
    [t.replace("[MAESTRO/1 entrega]", "[MAESTRO/1 impedimento]"), ev, /tipo do texto/],
    [t, await eventoD2("entrega", 1, { chave: `ord-20991231-zzzzzzzz:r1:entrega:${ev.leitura.tarefa_proximo_seq}` }), /chave sem rodada, ou de outra ordem/],
    [t.replace(ev.id, "MEV-" + "0".repeat(24)), ev, /MEV/], [t.replace(" r1 ", " r2 "), ev, /rodada do texto \(r2\)/], [t.replace(" r1 ", " "), ev, /rodada do texto \(r0\)/],
  ];
  for (const [texto, e, re] of casos) assert.match(conferirTerminal(e, texto).motivo, re);
  assert.match(conferirTerminal(ev, t, { rodadaEsperada: 2 }).motivo, /não é a rodada atual/);
  const fora = await eventoD2("entrega", 1, { ramo: ramoDaOrdem(ev.ordem) + "-r1" }); assert.match(conferirTerminal(fora, textoTerminal(fora)).motivo, /fora do ramo/);
  const rf = await conferirEvento(fora, ctx(await papeisD2Ligado(), fora)); assert.ok(regras(rf).some((x) => x === "M1" || x === "M8"), "o núcleo também recusa (esquema M1 ou M8): " + rf.erros.join(" | ") + " ramo=" + fora.corpo.alvo.ramo);
  // o conferidor da IAP v0.1.29 (O-1b ainda aberto) aceita o tipo trocado no texto quando a chave e o evento combinam — o do D1 não
  const ruim = t.replace("[MAESTRO/1 entrega]", "[MAESTRO/1 impedimento]");
  assert.equal(conferirTerminal(ev, ruim).ok, false);
});
test("RD-5 chave sem rodada (formato da v0.1.26: <ord>:<tipo>:<seq>) → textoTerminal recusa; correção e parecer não são terminais", { skip: SEM_IAP }, async () => {
  const ev = await eventoD2("entrega", 0, { chave: `${String(ordemD2.ordem_id ?? ordemD2.codigo).toLowerCase()}:entrega:${ex.entrega.leitura.tarefa_proximo_seq}` });
  assert.equal(rodadaDaChave(ev), null); assert.throws(() => textoTerminal(ev), /sem rodada/); assert.equal(conferirTerminal(ev, "x").ok, false);
  assert.throws(() => textoTerminal({ ...ev, tipo: "correcao" }), /só entrega e impedimento/);
});
test("RD-6 sem a IAP: arquivos e ramos por rodada e a regex do terminal são os mesmos da Central rev. 2–4", () => {
  assert.equal(arquivoDaRodada("ORD-20261220-ABCDEFGH", 0), "resultados/ORD-20261220-ABCDEFGH.md"); assert.equal(arquivoDaRodada("ORD-20261220-ABCDEFGH", 2), "resultados/ORD-20261220-ABCDEFGH-r2.md");
  assert.equal(ramoDaOrdem("ORD-20261220-ABCDEFGH"), "entrega/ord-20261220-abcdefgh");
  assert.equal(RE_TERMINAL.source, String.raw`^\[MAESTRO\/1 (entrega|impedimento)\] (ORD-[0-9]{8}-[0-9A-Z]{8})( r(0|[1-9][0-9]{0,2}))? (MEV-[0-9a-f]{24})(\s|$)`);
});
