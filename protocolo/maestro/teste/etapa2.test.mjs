// MAESTRO/1 · etapa 2 (ORD-20261216-W21J101Q): ponte seq_esperada/409, transação com relógio confiável, idempotência durável,
// papéis, revogação com chaves sintéticas, validação cruzada de esquema e prova evento → vigia → Joana → plano autorizado.
// Tudo sintético e local (diretório temporário). Rodar: node --test protocolo/maestro/teste/
import { test } from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { webcrypto } from "node:crypto";
import { assinar, impressaoDe, conferirEvento, canon } from "../maestro-core.mjs";
import { abrirRegistroDuravel, criarRelogioConfiavel, ancoraEmArquivo } from "../registro-duravel.mjs";
import { carregarPapeis } from "../papeis.mjs";
import { compararBlocos, validarCruzado, paraPts } from "../cruzado.mjs";
import { vigiar, joanaLer, montarPlano, autorizarPlano, usadasEmPasta } from "../prova/fluxo.mjs";
import { notaComSeq, seqDoPedido } from "../../../ponte/v2/nota-core.mjs";

const RAIZ = path.join(path.dirname(new URL(import.meta.url).pathname), "..");
const ler = (p) => JSON.parse(fs.readFileSync(path.join(RAIZ, p), "utf8"));
const schema = ler("maestro-1.schema.json");
const pts = JSON.parse(fs.readFileSync(path.join(RAIZ, "..", "pts-1.2.schema.json"), "utf8"));
const papeisCfg = ler("papeis-maestro-1.json");
const ex = { entrega: ler("exemplos/01-entrega.json"), reprovado: ler("exemplos/02-parecer-reprovado.json"), correcao: ler("exemplos/03-correcao.json"),
  aprovado: ler("exemplos/04-parecer-aprovado.json"), impedimento: ler("exemplos/05-impedimento.json") };
const chavesEx = ler("exemplos/chaves-sinteticas.json").chaves;
const ordemEx = ler("exemplos/ordem-sintetica.json");
const T = (iso) => Date.parse(iso);
const tmp = () => fs.mkdtempSync(path.join(os.tmpdir(), "maestro-e2-"));
// E2-03: a âncora externa fica FORA da pasta do registro (pasta irmã)
const ancoraDe = (pasta) => ancoraEmArquivo(pasta + "-ancora/ancora.json");
const leituraDe = (ev) => ({ tarefa_proximo_seq: ev.leitura.tarefa_proximo_seq, ordem_estado: ev.leitura.ordem_estado, estado_sha256: ev.leitura.estado_sha256 });

const S = webcrypto.subtle;
async function par(agente) {
  const k = await S.generateKey({ name: "Ed25519" }, true, ["sign", "verify"]);
  const pem = "-----BEGIN PUBLIC KEY-----\n" + Buffer.from(await S.exportKey("spki", k.publicKey)).toString("base64") + "\n-----END PUBLIC KEY-----\n";
  return { privada: k.privateKey, publico: { agente, assinatura_ed25519: pem, impressao: impressaoDe(pem), ativa: true } };
}
const kD1 = await par("dev1-claude"), kD3 = await par("desenvolvedor-3"), kR = await par("renato");
const chaves = { ...chavesEx, "sint-d1": kD1.publico, "sint-d3": kD3.publico, "sint-renato": kR.publico };
const reassinar = async (ev, mudar, ident = "sint-d1", k = kD1) => { const c = structuredClone(ev); delete c.id; delete c.integridade; mudar(c); return assinar(c, k.privada, ident, k.publico.impressao); };
const assinarConfirmacao = async (c, k = kR) => ({ ...c, assinatura: Buffer.from(new Uint8Array(await S.sign({ name: "Ed25519" }, k.privada, new TextEncoder().encode(canon(c))))).toString("base64url") });

const ctxPapeis = carregarPapeis(papeisCfg);
const relogioFixo = (iso) => criarRelogioConfiavel({ referencia: () => iso, local: () => T(iso) });

// ------------------------------------------------------------------ 1. ponte: seq_esperada / 409
function apiFalsa(proximo_seq, respostaPost = { status: 201, d: { seq: proximo_seq } }) {
  const chamadas = [];
  return { chamadas, chamar: async (m, rota, corpo) => { chamadas.push({ m, rota, corpo }); return m === "GET" ? { status: 200, d: { proximo_seq } } : respostaPost; } };
}
test("ponte: nota sem seq_esperada é RECUSADA sem nenhuma chamada (E2-08: acabou a gravação às cegas)", async () => {
  const api = apiFalsa(7);
  await assert.rejects(notaComSeq(api, { tarefa: "TSK-20990101-EXEMPL", texto: "x" }, "dev1-claude", "2099-01-01T00:00:00Z"), /seq_esperada obrigatória/);
  assert.deepEqual(api.chamadas, [], "nem leitura nem escrita");
});
test("ponte: seq_esperada igual ao atual grava com ESSE seq; diferente dá 409 sem chamada de escrita (zero toques)", async () => {
  const ok = apiFalsa(7);
  assert.equal((await notaComSeq(ok, { tarefa: "TSK-20990101-EXEMPL", texto: "x", seq_esperada: 7 }, "dev1-claude")).status, 201);
  assert.equal(ok.chamadas[1].corpo.seq_esperada, 7);
  const velho = apiFalsa(8);
  const r = await notaComSeq(velho, { tarefa: "TSK-20990101-EXEMPL", texto: "x", seq_esperada: 7 }, "dev1-claude");
  assert.equal(r.status, 409); assert.equal(r.d.proximo_seq, 8); assert.equal(r.d.origem, "ponte");
  assert.deepEqual(velho.chamadas.map((c) => c.m), ["GET"], "nenhum POST quando o seq mudou");
});
test("ponte: corrida entre leitura e escrita — o 409 do pts-hml é repassado; seq_esperada inválido é erro; tarefa ilegível não grava", async () => {
  const corrida = apiFalsa(7, { status: 409, d: { seq: 7, erro: "fora de ordem: o próximo seq é 8" } });
  const r = await notaComSeq(corrida, { tarefa: "TSK-20990101-EXEMPL", texto: "x", seq_esperada: 7 }, "dev1-claude");
  assert.equal(r.status, 409); assert.equal(r.d.origem, "pts-hml");
  for (const ruim of [0, -1, 1.5, "7", 1_000_001, NaN]) assert.throws(() => seqDoPedido(ruim), String(ruim));
  assert.throws(() => seqDoPedido(undefined), /obrigatória/); assert.throws(() => seqDoPedido(null), /obrigatória/);
  const sem = { chamadas: [], chamar: async (m) => { sem.chamadas.push(m); return { status: 404, d: { erro: "não achei" } }; } };
  assert.equal((await notaComSeq(sem, { tarefa: "TSK-20990101-EXEMPL", texto: "x", seq_esperada: 3 }, "dev1-claude")).status, 404);
  assert.deepEqual(sem.chamadas, ["GET"]);
});
test("ponte: executar.mjs usa o nota-core (não ignora mais o seq_esperada do pedido)", () => {
  const src = fs.readFileSync(path.join(RAIZ, "..", "..", "ponte", "v2", "executar.mjs"), "utf8");
  assert.ok(/import \{ notaComSeq, exigirSeq(, receberEConferir)? \} from "\.\/nota-core\.mjs"/.test(src))   // R-01 acrescentou receberEConferir;
  assert.ok(/acao === "nota"\)\s*\{[\s\S]{0,200}notaComSeq\(api, p, c\.agente\)/.test(src));
  const bloco = src.slice(src.indexOf('p.acao === "nota"'), src.indexOf('p.acao === "entregar"'));
  assert.ok(!bloco.includes("t.proximo_seq"), "o caminho antigo da nota, que ignorava o seq do agente, saiu");
});

// ------------------------------------------------------------------ 2. relógio confiável
test("relógio confiável: referência válida e próxima do local; recusa ausente, divergente e que anda para trás", () => {
  let ref = "2099-01-01T15:00:00Z";
  const r = criarRelogioConfiavel({ referencia: () => ref, local: () => T("2099-01-01T15:00:30Z"), toleranciaMs: 60_000 });
  assert.equal(r.agora(), T("2099-01-01T15:00:00Z"));
  ref = "2099-01-01T14:59:59Z"; assert.ok(Number.isNaN(r.agora())); assert.match(r.motivo(), /para trás/);
  ref = "2099-02-30T00:00:00Z"; assert.ok(Number.isNaN(r.agora())); assert.match(r.motivo(), /inválida/);
  const longe = criarRelogioConfiavel({ referencia: () => "2099-01-01T15:00:00Z", local: () => T("2099-01-01T15:10:00Z") });
  assert.ok(Number.isNaN(longe.agora())); assert.match(longe.motivo(), /diverge/);
  assert.ok(Number.isNaN(criarRelogioConfiavel({}).agora()));
});

// ------------------------------------------------------------------ 3. transação + idempotência durável
function novoRegistro(pasta, { relogio = relogioFixo("2099-01-01T15:00:00Z"), leitura, base = {} } = {}) {
  let atual = leitura;
  const reg = abrirRegistroDuravel(pasta, { base: { schema, ordem: ordemEx, chaves: chavesEx, ...ctxPapeis, ...base }, relogio, leituraAtual: () => atual, ancora: ancoraDe(pasta) });
  return { reg, mudarLeitura: (l) => { atual = l; } };
}
test("transação: fluxo completo aceito e persistido; reabrir do disco preserva tudo (durável) e a cadeia confere", async () => {
  const pasta = tmp();
  const { reg, mudarLeitura } = novoRegistro(pasta);
  for (const n of ["entrega", "reprovado", "correcao", "aprovado", "impedimento"]) {
    mudarLeitura(leituraDe(ex[n]));
    const r = await reg.aplicar(ex[n]);
    assert.equal(r.situacao, "novo", n + ": " + r.erros.join(" | "));
  }
  const reaberto = novoRegistro(pasta).reg;
  assert.deepEqual(reaberto.ler().map((x) => x.id), ["entrega", "reprovado", "correcao", "aprovado", "impedimento"].map((n) => ex[n].id));
  assert.ok(!fs.existsSync(path.join(pasta, ".trava")), "trava solta");
});
test("idempotência durável: reenvio depois de reabrir é 'duplicado' e não grava; mesma chave com outro conteúdo é recusada", async () => {
  const pasta = tmp();
  const a = novoRegistro(pasta, { leitura: leituraDe(ex.entrega) });
  assert.equal((await a.reg.aplicar(ex.entrega)).situacao, "novo");
  const antes = fs.readFileSync(path.join(pasta, "registro.json"));
  const b = novoRegistro(pasta, { leitura: leituraDe(ex.entrega), base: { chaves } }); // "processo novo"
  assert.equal((await b.reg.aplicar(structuredClone(ex.entrega))).situacao, "duplicado");
  const outro = await reassinar(ex.entrega, (c) => { c.corpo.criterio_pronto = "outro"; });
  const r = await b.reg.aplicar(outro);
  assert.equal(r.situacao, "recusado"); assert.match(r.erros[0], /chave_idempotencia/);
  assert.deepEqual(fs.readFileSync(path.join(pasta, "registro.json")), antes, "nada gravado");
});
test("transação: contexto vem do registro, não do emissor (correção sem parecer reprovado gravado é recusada)", async () => {
  const pasta = tmp();
  const { reg } = novoRegistro(pasta, { leitura: leituraDe(ex.correcao) });
  const r = await reg.aplicar(ex.correcao);
  assert.equal(r.situacao, "recusado");
  assert.ok(r.erros.some((x) => x.startsWith("M11")), r.erros.join(" | "));
  assert.ok(!fs.existsSync(path.join(pasta, "registro.json")), "recusa não grava");
});
test("transação: estado da PTS mudou desde a leitura (P0.3) ou relógio não confiável ⇒ recusa sem gravar", async () => {
  const pasta = tmp();
  const { reg } = novoRegistro(pasta, { leitura: { ...leituraDe(ex.entrega), tarefa_proximo_seq: 6 } });
  const r = await reg.aplicar(ex.entrega);
  assert.equal(r.situacao, "recusado"); assert.ok(r.erros.some((x) => x.startsWith("M12")));
  const longe = criarRelogioConfiavel({ referencia: () => "2099-01-01T15:00:00Z", local: () => T("2099-01-01T16:00:00Z") });
  const r2 = await novoRegistro(pasta, { relogio: longe, leitura: leituraDe(ex.entrega) }).reg.aplicar(ex.entrega);
  assert.equal(r2.situacao, "recusado");
  assert.ok(r2.erros.some((x) => x.includes("relógio de conferência inválido")) && r2.erros.some((x) => x.includes("diverge")), r2.erros.join(" | "));
  assert.ok(!fs.existsSync(path.join(pasta, "registro.json")));
});
test("transação: trava ocupada recusa sem esperar; registro adulterado no disco é fail-closed", async () => {
  const pasta = tmp();
  const { reg } = novoRegistro(pasta, { leitura: leituraDe(ex.entrega) });
  fs.writeFileSync(path.join(pasta, ".trava"), "outro");
  assert.equal((await reg.aplicar(ex.entrega)).situacao, "ocupado");
  fs.rmSync(path.join(pasta, ".trava"));
  assert.equal((await reg.aplicar(ex.entrega)).situacao, "novo");
  const arq = path.join(pasta, "registro.json"), st = JSON.parse(fs.readFileSync(arq, "utf8"));
  st.eventos[0].ev.corpo.criterio_pronto = "adulterado"; st.eventos[0].ev.id = "MEV-" + "0".repeat(24); fs.writeFileSync(arq, JSON.stringify(st));
  const r = await reg.aplicar(ex.reprovado);
  assert.equal(r.situacao, "corrompido");
  assert.throws(() => reg.ler(), /corrompido/);
});
test("transação: teto de custo e limite de eventos contados pelo registro (não pelo emissor)", async () => {
  const pasta = tmp();
  const { reg } = novoRegistro(pasta, { leitura: leituraDe(ex.entrega), base: { limites: { eventosMaxPorOrdem: 1 } } });
  assert.equal((await reg.aplicar(ex.entrega)).situacao, "novo");
  const { reg: r2 } = novoRegistro(pasta, { leitura: leituraDe(ex.reprovado), base: { limites: { eventosMaxPorOrdem: 1 } } });
  const r = await r2.aplicar(ex.reprovado);
  assert.ok(r.erros.some((x) => x.startsWith("M13")), r.erros.join(" | "));
});

// ------------------------------------------------------------------ 4. papéis
test("papéis: arquivo padrão — D2 fora, revisor D3, autoridades da coordenação, só este repositório", () => {
  assert.ok(!ctxPapeis.destinosAtivos.includes("desenvolvedor-2"));
  assert.deepEqual(ctxPapeis.papeis, { revisor: "desenvolvedor-3" });
  assert.deepEqual(ctxPapeis.repositorios, ["rf-sistemas/solutions-estudio"]);
  assert.deepEqual(ctxPapeis.autoridadesImpedimento, ["central", "joana", "renato"]);
});
test("papéis: configurações proibidas lançam (fail-closed)", () => {
  const m = (f) => { const c = structuredClone(papeisCfg); f(c); return () => carregarPapeis(c); };
  assert.throws(m((c) => { c.agentes["desenvolvedor-2"].ativo = true; }), /P3/);
  assert.throws(m((c) => { c.agentes["desenvolvedor-2"] = { ativo: true, autorizacao: { por: "joana", nota: 1, ordem: "ORD-20990101-EXEMPLO1" } }; }), /P3/);
  assert.throws(m((c) => { c.revisor = "dev1-claude"; }), /P2/);
  assert.throws(m((c) => { c.agentes["intruso"] = { ativo: true }; }), /P1/);
  assert.throws(m((c) => { c.autoridades_impedimento.push("desenvolvedor-3"); }), /P5/);
  assert.throws(m((c) => { c.repositorios.push("rf-sistemas/contas-por-empresa"); }), /P6/);
  assert.throws(m((c) => { c.versao = "X"; }), /P0/);
  // E2-06 (nota 139): autorização só no FORMATO não liga mais o D2 — exige assinatura do Renato (ver etapa2-correcoes.test.mjs)
  assert.throws(() => carregarPapeis({ ...structuredClone(papeisCfg), agentes: { ...papeisCfg.agentes, "desenvolvedor-2": { ativo: true, autorizacao: { por: "renato", nota: 999, ordem: "ORD-20990101-EXEMPLO1" } } } }), /P3: autorização do D2 não confere/);
});
test("papéis: o contexto do arquivo é o que o núcleo aplica (D2 recusado como destino)", async () => {
  const imp = await reassinar(ex.impedimento, (c) => { c.para = "desenvolvedor-2"; });
  const r = await conferirEvento(imp, { schema, ordem: ordemEx, chaves, ...ctxPapeis, leituraAtual: leituraDe(imp), agora: T("2099-01-01T15:00:00Z") });
  assert.ok(r.erros.some((x) => x.startsWith("M7")), r.erros.join(" | "));
});

// ------------------------------------------------------------------ 5. revogação com chaves sintéticas
test("revogação: depois de revogada a chave não assina evento novo; o histórico aceito antes continua íntegro", async () => {
  const pasta = tmp();
  const ent = await reassinar(ex.entrega, () => {});
  let chavesVivas = { ...chaves };
  const relogio = { t: "2099-01-01T15:00:00Z" };
  const reg = abrirRegistroDuravel(pasta, { base: { schema, ordem: ordemEx, get chaves() { return chavesVivas; }, ...ctxPapeis },
    relogio: criarRelogioConfiavel({ referencia: () => relogio.t, local: () => T(relogio.t) }), leituraAtual: () => leituraDe(ent), ancora: ancoraDe(pasta) });
  // base é espalhada a cada transação; o getter reflete a revogação publicada
  assert.equal((await reg.aplicar(ent)).situacao, "novo");
  chavesVivas = { ...chaves, "sint-d1": { ...kD1.publico, revogada_em: "2099-01-01T15:00:30Z" } };
  relogio.t = "2099-01-01T15:01:00Z";
  const imp = await reassinar(ex.impedimento, (c) => { c.em = "2099-01-01T15:00:50Z"; c.leitura.lido_em = "2099-01-01T15:00:40Z"; c.leitura = { ...c.leitura, ...leituraDe(ent) }; });
  const r = await reg.aplicar(imp);
  assert.equal(r.situacao, "recusado"); assert.ok(r.erros.includes("M5: chave revogada"), r.erros.join(" | "));
  assert.deepEqual(reg.ler().map((x) => x.id), [ent.id]);
});
test("revogação: evento datado depois da revogação, revogada_em inválido e relógio inválido recusam (fail-closed)", async () => {
  const base = { schema, ordem: ordemEx, ...ctxPapeis, leituraAtual: leituraDe(ex.entrega) };
  const ent = await reassinar(ex.entrega, () => {});
  const ok = await conferirEvento(ent, { ...base, chaves: { ...chaves, "sint-d1": { ...kD1.publico, revogada_em: "2099-01-02T00:00:00Z" } }, agora: T("2099-01-01T10:00:10Z") });
  assert.deepEqual(ok.erros, [], "revogação futura ainda não vale");
  const depois = await conferirEvento(ent, { ...base, chaves: { ...chaves, "sint-d1": { ...kD1.publico, revogada_em: "2099-01-01T09:59:59Z" } }, agora: T("2099-01-01T09:59:58Z") });
  assert.ok(depois.erros.includes("M5: evento emitido depois da revogação da chave"), depois.erros.join(" | "));
  const ruim = await conferirEvento(ent, { ...base, chaves: { ...chaves, "sint-d1": { ...kD1.publico, revogada_em: "2099-02-30T00:00:00Z" } }, agora: T("2099-01-01T10:00:10Z") });
  assert.ok(ruim.erros.includes("M5: chave revogada"));
  const semRel = await conferirEvento(ent, { ...base, chaves: { ...chaves, "sint-d1": { ...kD1.publico, revogada_em: "2099-01-02T00:00:00Z" } }, agora: NaN });
  assert.ok(semRel.erros.includes("M5: chave revogada"));
});

// ------------------------------------------------------------------ 6. validação cruzada MAESTRO/1 × PTS 1.2
test("cruzada X1: todo campo/enum dos blocos evidencia, testes e custo existe na PTS 1.2 (salvo extras declarados)", () => {
  assert.deepEqual(compararBlocos(schema, pts), []);
});
test("cruzada X1: detecta divergência introduzida (enum novo, campo novo)", () => {
  const s = structuredClone(schema);
  s.$defs.testes.properties.resultado.enum.push("talvez");
  s.$defs.custo.properties.inventado = { type: "number" };
  const d = compararBlocos(s, pts);
  assert.ok(d.some((x) => x.includes("testes.resultado = talvez")) && d.some((x) => x.includes("custo.inventado")), d.join(" | "));
});
test("cruzada X2: todos os exemplos geram blocos PTS 1.2 válidos; parecer vira teste de auditoria_independente com suíte", () => {
  for (const [n, ev] of Object.entries(ex)) assert.deepEqual(validarCruzado(pts, ev), [], n);
  const p = paraPts(ex.reprovado);
  assert.equal(p.testes.origem, "auditoria_independente"); assert.equal(p.testes.resultado, "reprovado");
  assert.equal(p.testes.suite.commit, ex.reprovado.corpo.suite.commit);
});
test("cruzada X2: custo em US$ sem R$ e data impossível na evidência não passam para a PTS", async () => {
  const c = await reassinar(ex.entrega, (x) => { x.custo = { ...x.custo, medicao: "medido", usd: 0.5 }; });
  assert.ok(validarCruzado(pts, c).some((x) => x.includes("R-PTS-06")));
  const d = structuredClone(ex.entrega); d.corpo.evidencias[0].em = "2099-02-30T00:00:00Z";
  assert.ok(validarCruzado(pts, d).some((x) => x.includes("date-time")));
});

// ------------------------------------------------------------------ 7. prova: evento real simulado → vigia → Joana → plano autorizado
// "Real simulado": a forma e os identificadores são os da ordem REAL desta entrega (saída da ponte {acao:ordens} em 16/12/2026),
// mas a assinatura é de chave SINTÉTICA gerada no teste e nada sai do diretório temporário.
const ORDEM_REAL = { codigo: "ORD-20261216-W21J101Q", tarefa: "TSK-20261213-DEV102", para: "dev1-claude", tipo: "executar", pode_executar: true };
const AGORA_REAL = "2026-12-16T02:00:00Z";
async function eventoRealSimulado() {
  const base = structuredClone(ex.entrega); delete base.id; delete base.integridade;
  Object.assign(base, { ordem: ORDEM_REAL.codigo, tarefa: ORDEM_REAL.tarefa, em: "2026-12-16T01:59:30Z", chave_idempotencia: "w21j101q:entrega:1" });
  base.leitura = { tarefa_proximo_seq: 140, ordem_estado: "em_execucao", lido_em: "2026-12-16T01:59:00Z", estado_sha256: "a".repeat(64) };
  base.corpo.alvo = { repositorio: "rf-sistemas/solutions-estudio", ramo: "entrega/ord-20261216-w21j101q", commit: "e28b77a2aa6e2377aa0c3b632c81a50daee6144b" };
  base.corpo.evidencias[0] = { ...base.corpo.evidencias[0], ref: "rf-sistemas/solutions-estudio@" + base.corpo.alvo.commit, em: "2026-12-16T01:58:00Z" };
  base.corpo.criterio_pronto = "simulação etapa 2"; base.corpo.instrucoes_revisao = "node --test protocolo/maestro/teste/";
  return assinar(base, kD1.privada, "sint-d1", kD1.publico.impressao);
}
async function prepararFluxo() {
  const pasta = tmp(), ev = await eventoRealSimulado();
  const leitura = leituraDe(ev);
  const base = { schema, ordem: ORDEM_REAL, chaves, ...ctxPapeis };
  const reg = abrirRegistroDuravel(pasta, { base, relogio: relogioFixo(AGORA_REAL), leituraAtual: () => leitura, ancora: ancoraDe(pasta) });
  { const r0 = await reg.aplicar(ev); assert.equal(r0.situacao, "novo", r0.erros.join(" | ")); }
  const ctxDe = (e) => ({ ...base, leituraAtual: leitura, agora: T(AGORA_REAL) });
  return { pasta, ev, reg, ctxDe };
}
test("prova: vigia e Joana só leem (zero toques); plano sem confirmação fica aguardando", async () => {
  const { pasta, ev, reg, ctxDe } = await prepararFluxo();
  const antes = fs.readFileSync(path.join(pasta, "registro.json"));
  const v = vigiar(reg, 0);
  assert.equal(v.cursor, 1); assert.equal(v.sinais[0].id, ev.id); assert.equal(v.sinais[0].para, "joana");
  assert.equal(vigiar(reg, v.cursor).sinais.length, 0, "cursor avança: sem sinal repetido");
  const leituras = await joanaLer(v.sinais, ctxDe);
  assert.equal(leituras[0].ok, true, leituras[0].erros.join(" | "));
  assert.equal(leituras[0].proposta[0].seq_esperada, 140);
  const plano = montarPlano(leituras, { ordem: ORDEM_REAL.codigo, criado_em: AGORA_REAL });
  assert.equal(plano.estado, "aguardando_confirmacao");
  const a = await autorizarPlano(plano, null, { chaves, agora: T(AGORA_REAL), usadas: usadasEmPasta(tmp()) });
  assert.equal(a.estado, "aguardando_confirmacao"); assert.ok(a.motivos.includes("sem confirmação do Renato"));
  assert.deepEqual(fs.readFileSync(path.join(pasta, "registro.json")), antes, "vigia/Joana/plano não gravaram nada");
});
test("prova: confirmação assinada do Renato autoriza; plano alterado, outra pessoa, vencida ou chave revogada não autorizam", async () => {
  const { reg, ctxDe } = await prepararFluxo();
  const plano = montarPlano(await joanaLer(vigiar(reg).sinais, ctxDe), { ordem: ORDEM_REAL.codigo, criado_em: AGORA_REAL });
  const conf = await assinarConfirmacao({ plano_sha256: plano.sha256, por: "renato", em: "2026-12-16T02:00:10Z", expira_em: "2026-12-16T03:00:00Z", identidade: "sint-renato" });
  const agora = T("2026-12-16T02:01:00Z");
  assert.deepEqual(await autorizarPlano(plano, conf, { chaves, agora, usadas: usadasEmPasta(tmp()) }), { estado: "autorizado", motivos: [] });
  // plano alterado depois da confirmação (passo a mais escondido)
  const mexido = { ...plano, passos: [...plano.passos, { ...plano.passos[0], texto: "outra coisa" }] };
  assert.ok((await autorizarPlano(mexido, conf, { chaves, agora, usadas: usadasEmPasta(tmp()) })).motivos.includes("plano alterado depois de montado"));
  // confirmação de outra pessoa (D3 assinando como renato)
  const falsa = await assinarConfirmacao({ ...conf, assinatura: undefined, identidade: "sint-d3" }, kD3);
  assert.equal((await autorizarPlano(plano, falsa, { chaves, agora, usadas: usadasEmPasta(tmp()) })).estado, "aguardando_confirmacao");
  // assinatura adulterada
  assert.ok((await autorizarPlano(plano, { ...conf, expira_em: "2026-12-17T03:00:00Z" }, { chaves, agora, usadas: usadasEmPasta(tmp()) })).motivos.includes("assinatura da confirmação não confere"));
  // vencida
  assert.ok((await autorizarPlano(plano, conf, { chaves, agora: T("2026-12-16T04:00:00Z"), usadas: usadasEmPasta(tmp()) })).motivos.includes("confirmação vencida"));
  // chave do Renato revogada
  const rev = { ...chaves, "sint-renato": { ...kR.publico, revogada_em: "2026-12-16T02:00:30Z" } };
  assert.ok((await autorizarPlano(plano, conf, { chaves: rev, agora, usadas: usadasEmPasta(tmp()) })).motivos.includes("chave do Renato revogada"));
  // relógio inválido
  assert.ok((await autorizarPlano(plano, conf, { chaves, agora: NaN, usadas: usadasEmPasta(tmp()) })).motivos.some((m) => m.includes("fail-closed")));
});
test("prova: passos reservados (conclusão, publicar) nunca entram no plano; evento adulterado no registro é barrado na leitura da Joana", async () => {
  const lei = [{ id: "MEV-x", ok: true, proposta: [{ acao: "fase", codigo: ORDEM_REAL.codigo, fase: "conclusao", detalhe: "x" }] }];
  assert.throws(() => montarPlano(lei, { ordem: ORDEM_REAL.codigo, criado_em: AGORA_REAL }), /fase reservada/);
  assert.throws(() => montarPlano([{ id: "MEV-y", ok: true, proposta: [{ acao: "publicar" }] }], { ordem: ORDEM_REAL.codigo, criado_em: AGORA_REAL }), /ação proibida/);
  assert.throws(() => montarPlano([{ id: "MEV-z", ok: true, proposta: [{ acao: "nota", tarefa: "T", texto: "x" }] }], { ordem: ORDEM_REAL.codigo, criado_em: AGORA_REAL }), /seq_esperada/);
  const { ev, reg, ctxDe } = await prepararFluxo();
  const sinais = vigiar(reg).sinais.map((s) => ({ ...s, ev: { ...s.ev, corpo: { ...s.ev.corpo, criterio_pronto: "trocado depois" } } }));
  const l = await joanaLer(sinais, ctxDe);
  assert.equal(l[0].ok, false); assert.deepEqual(l[0].proposta, []);
  const plano = montarPlano(l, { ordem: ORDEM_REAL.codigo, criado_em: AGORA_REAL });
  assert.equal(plano.passos.length, 0); assert.equal(plano.recusados[0].id, ev.id);
});
test("prova: D2 (ia-vigia) não consegue emitir evento enquanto desligado, mesmo com chave sintética ativa", async () => {
  const kD2 = await par("desenvolvedor-2");
  const imp = await reassinar(ex.impedimento, (c) => { c.de = "desenvolvedor-2"; c.para = "joana"; }, "sint-d2", kD2);
  const r = await conferirEvento(imp, { schema, ordem: ordemEx, chaves: { ...chaves, "sint-d2": kD2.publico }, ...ctxPapeis, leituraAtual: leituraDe(imp), agora: T("2099-01-01T15:00:00Z") });
  assert.ok(r.erros.some((x) => x.includes("emissor desenvolvedor-2 desligado")), r.erros.join(" | "));
});
