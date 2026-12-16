// Testes do contrato MAESTRO/1: schema, exemplos sintéticos e regras M1..M14. Rodar: node --test protocolo/maestro/teste/
import { test } from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { webcrypto } from "node:crypto";
import { validarSchema, conferirEvento, criarRegistro, escritaPts, idDoEvento, assinar, impressaoDe, canon, sha256hex, LIMITES_PADRAO, instanteMs } from "../maestro-core.mjs";

const RAIZ = path.join(path.dirname(new URL(import.meta.url).pathname), "..");
const ler = (p) => JSON.parse(fs.readFileSync(path.join(RAIZ, p), "utf8"));
const schema = ler("maestro-1.schema.json");
const ex = {
  entrega: ler("exemplos/01-entrega.json"), reprovado: ler("exemplos/02-parecer-reprovado.json"), correcao: ler("exemplos/03-correcao.json"),
  aprovado: ler("exemplos/04-parecer-aprovado.json"), impedimento: ler("exemplos/05-impedimento.json"),
};
const chavesEx = ler("exemplos/chaves-sinteticas.json").chaves;
const ordem = ler("exemplos/ordem-sintetica.json");
const AGORA = Date.parse("2099-01-01T15:00:00Z");
const leituraDe = (ev) => ({ tarefa_proximo_seq: ev.leitura.tarefa_proximo_seq, ordem_estado: ev.leitura.ordem_estado, estado_sha256: ev.leitura.estado_sha256 });

// contexto padrão: o registro está exatamente como o agente leu; referido e ciclos conforme o fluxo do exemplo
function ctxPara(ev, extra = {}) {
  const referido = { [ex.reprovado.id]: ex.entrega, [ex.correcao.id]: ex.reprovado, [ex.aprovado.id]: ex.correcao }[ev.id]
    ?? (ev.tipo === "parecer" ? (ev.em_resposta_a === ex.correcao.id ? ex.correcao : ex.entrega) : ev.tipo === "correcao" ? ex.reprovado : null);
  return { schema, ordem, chaves: chavesT, leituraAtual: leituraDe(ev), referido, ciclosReprovados: ev.tipo === "correcao" ? ev.corpo.ciclo : 0,
    eventosNaOrdem: 0, custoUsdNaOrdem: 0, agora: AGORA, ...extra };
}

// chaves de teste (geradas a cada execução) para reassinar eventos alterados
const S = webcrypto.subtle;
async function parT(agente, identidade) {
  const k = await S.generateKey({ name: "Ed25519" }, true, ["sign", "verify"]);
  const pem = "-----BEGIN PUBLIC KEY-----\n" + Buffer.from(await S.exportKey("spki", k.publicKey)).toString("base64") + "\n-----END PUBLIC KEY-----\n";
  return { privada: k.privateKey, publico: { agente, assinatura_ed25519: pem, impressao: impressaoDe(pem), ativa: true } };
}
const t1 = await parT("dev1-claude", "t-d1"), t3 = await parT("desenvolvedor-3", "t-d3"), t2 = await parT("desenvolvedor-2", "t-d2");
const chavesT = { ...chavesEx, "t-d1": t1.publico, "t-d3": t3.publico, "t-d2": t2.publico };
const porAgente = { "dev1-claude": ["t-d1", t1], "desenvolvedor-3": ["t-d3", t3], "desenvolvedor-2": ["t-d2", t2] };
/** clona, altera e reassina (id recalculado) com a chave de teste do agente em "de" (ou de outro, se `como` vier) */
async function re(ev, mudar, como) {
  const c = structuredClone(ev); delete c.id; delete c.integridade; mudar(c);
  const [ident, p] = porAgente[como || c.de]; return assinar(c, p.privada, ident, p.publico.impressao);
}
const falha = async (ev, ctx, regra) => {
  const r = await conferirEvento(ev, ctx);
  assert.equal(r.ok, false, "deveria recusar: " + regra);
  assert.ok(r.erros.some((x) => x.startsWith(regra)), `esperado ${regra}, veio ${r.erros.join(" | ")}`);
  return r;
};

// ------------------------------------------------------------ schema e exemplos
test("schema: só palavras suportadas pelo validador e campos obrigatórios declarados", () => {
  const visita = (s) => { if (s && typeof s === "object") { if (s.type === "object") for (const r of s.required || []) assert.ok(r in s.properties, "obrigatório sem propriedade: " + r); Object.values(s).forEach(visita); } };
  visita(schema);
  assert.deepEqual(validarSchema(schema, ex.entrega), []);
});
test("exemplos sintéticos passam no schema e têm id determinístico", () => {
  for (const [n, ev] of Object.entries(ex)) { assert.deepEqual(validarSchema(schema, ev), [], n); assert.equal(ev.id, idDoEvento(ev), n); }
  assert.ok(ex.entrega.ordem.startsWith("ORD-2099"), "exemplos não podem usar ordem real");
});
test("schema recusa campo não previsto, commit abreviado e tipo desconhecido", () => {
  assert.ok(validarSchema(schema, { ...ex.entrega, extra: 1 }).some((x) => x.includes("não previsto")));
  const c = structuredClone(ex.entrega); c.corpo.alvo.commit = c.corpo.alvo.commit.slice(0, 39);
  assert.ok(validarSchema(schema, c).some((x) => x.includes("commit: formato")));
  assert.ok(validarSchema(schema, { ...ex.entrega, tipo: "publicar" }).length > 0);
  const s = structuredClone(ex.correcao); delete s.em_resposta_a;
  assert.ok(validarSchema(schema, s).some((x) => x.includes("em_resposta_a: obrigatório")));
});

// ------------------------------------------------------------ fluxo completo + deduplicação
test("fluxo entrega → parecer reprovado → correção → parecer aprovado → impedimento: todos aceitos", async () => {
  const reg = criarRegistro();
  for (const n of ["entrega", "reprovado", "correcao", "aprovado", "impedimento"]) {
    const ev = ex[n], ctx = ctxPara(ev, { chaves: chavesEx, eventosNaOrdem: reg.historico().length });
    const r = await conferirEvento(ev, ctx);
    assert.deepEqual(r.erros, [], n);
    assert.equal(reg.aceitar(ev).situacao, "novo");
  }
  assert.equal(reg.historico().length, 5);
  assert.ok(reg.cadeiaOk());
});
test("deduplicação: reenviar o mesmo evento não duplica; mesma chave com outro conteúdo é recusada", async () => {
  const reg = criarRegistro();
  assert.equal(reg.aceitar(ex.entrega).situacao, "novo");
  assert.equal(reg.aceitar(structuredClone(ex.entrega)).situacao, "duplicado");
  const outro = await re(ex.entrega, (c) => { c.corpo.criterio_pronto = "outro"; });
  assert.equal(outro.chave_idempotencia, ex.entrega.chave_idempotencia);
  assert.equal(reg.aceitar(outro).situacao, "recusado");
  assert.equal(reg.historico().length, 1);
});
test("id não depende de em nem da assinatura (reenvio com outro horário é o mesmo evento)", async () => {
  const a = await re(ex.entrega, (c) => { c.em = "2099-01-01T10:00:30Z"; });
  assert.equal(a.id, ex.entrega.id);
});

// ------------------------------------------------------------ uma recusa por regra
test("M2: conteúdo alterado com id antigo", async () => {
  const c = structuredClone(ex.entrega); c.corpo.criterio_pronto = "mudou";
  await falha(c, ctxPara(ex.entrega), "M2");
});
test("M3: número com expoente", async () => {
  const c = await re(ex.entrega, (x) => { x.custo = { ...x.custo, medicao: "medido", usd: 1e-7 }; });
  await falha(c, ctxPara(c, { limites: { tetoUsdPorOrdem: 1 } }), "M3");
});
test("M4: ordem não conferida, de outra ordem ou do tipo informar", async () => {
  await falha(ex.entrega, ctxPara(ex.entrega, { ordem: { ...ordem, pode_executar: false } }), "M4");
  await falha(ex.entrega, ctxPara(ex.entrega, { ordem: { ...ordem, codigo: "ORD-20990101-OUTRA001" } }), "M4");
  await falha(ex.entrega, ctxPara(ex.entrega, { ordem: { ...ordem, tipo: "informar" } }), "M4");
  await falha(ex.entrega, ctxPara(ex.entrega, { ordem: null }), "M4");
});
test("M5: assinatura adulterada, chave inativa, chave de outro agente, identidade desconhecida", async () => {
  const c = structuredClone(ex.entrega); c.integridade.assinatura = ex.reprovado.integridade.assinatura;
  await falha(c, ctxPara(c), "M5");
  await falha(ex.entrega, ctxPara(ex.entrega, { chaves: { ...chavesT, "sintetico-d1": { ...chavesEx["sintetico-d1"], ativa: false } } }), "M5");
  const comoD3 = await re(ex.entrega, () => {}, "desenvolvedor-3"); // de = dev1-claude, assinado pela chave do D3
  await falha(comoD3, ctxPara(comoD3), "M5");
  await falha(ex.entrega, ctxPara(ex.entrega, { chaves: {} }), "M5");
});
test("M6: autorrevisão, entrega pelo revisor, parecer para terceiro", async () => {
  const auto = await re(ex.reprovado, (c) => { c.de = "dev1-claude"; c.para = "desenvolvedor-3"; });
  await falha(auto, ctxPara(auto), "M6");
  const ent = await re(ex.entrega, (c) => { c.de = "desenvolvedor-3"; c.para = "dev1-claude"; });
  await falha(ent, ctxPara(ent), "M6");
  const terc = await re(ex.reprovado, (c) => { c.para = "joana"; });
  await falha(terc, ctxPara(terc), "M6");
});
test("M7: D2 desligado por padrão; ligado só por configuração explícita", async () => {
  const imp = await re(ex.impedimento, (c) => { c.para = "desenvolvedor-2"; });
  await falha(imp, ctxPara(imp), "M7");
  const r = await conferirEvento(imp, ctxPara(imp, { destinosAtivos: ["desenvolvedor-2", "desenvolvedor-3", "dev1-claude"] }));
  assert.deepEqual(r.erros, []);
});
test("M8: ramo de outra ordem e repositório fora do ambiente", async () => {
  const ramo = await re(ex.entrega, (c) => { c.corpo.alvo.ramo = "entrega/ord-20990101-outra001"; });
  await falha(ramo, ctxPara(ramo), "M8");
  const repo = await re(ex.entrega, (c) => { c.corpo.alvo.repositorio = "rf-sistemas/contas-por-empresa"; });
  await falha(repo, ctxPara(repo), "M8");
});
test("M9: entrega com testes reprovados, item em falha ou sem evidência do commit", async () => {
  const rep = await re(ex.entrega, (c) => { c.corpo.testes.resultado = "reprovado"; c.corpo.testes.itens[0].resultado = "falha"; });
  await falha(rep, ctxPara(rep), "M9");
  const sem = await re(ex.entrega, (c) => { c.corpo.evidencias[0].ref = "outro"; });
  await falha(sem, ctxPara(sem), "M9");
});
test("M10: parecer incoerente com achados ou sobre outro commit", async () => {
  const semExig = await re(ex.reprovado, (c) => { c.corpo.achados = c.corpo.achados.map((a) => ({ ...a, severidade: "nota", correcao_exigida: false })); });
  await falha(semExig, ctxPara(semExig, { referido: ex.entrega }), "M10");
  const aprBloq = await re(ex.reprovado, (c) => { c.corpo.veredito = "aprovado"; });
  await falha(aprBloq, ctxPara(aprBloq, { referido: ex.entrega }), "M10");
  const outroCommit = await re(ex.reprovado, (c) => { c.corpo.alvo.commit = "f".repeat(40); });
  await falha(outroCommit, ctxPara(outroCommit, { referido: ex.entrega }), "M10");
  const repetido = await re(ex.reprovado, (c) => { c.corpo.achados[1].id = "A1"; });
  await falha(repetido, ctxPara(repetido, { referido: ex.entrega }), "M10");
});
test("M11: correção que esquece achado exigido, inventa achado, repete commit ou passa do limite de ciclos", async () => {
  const esquece = await re(ex.correcao, (c) => { c.corpo.atende = c.corpo.atende.filter((a) => a.achado !== "A2"); });
  await falha(esquece, ctxPara(esquece), "M11");
  const inventa = await re(ex.correcao, (c) => { c.corpo.atende.push({ achado: "Z9", situacao: "corrigido", justificativa: "x" }); });
  await falha(inventa, ctxPara(inventa), "M11");
  const mesmo = await re(ex.correcao, (c) => { c.corpo.entrega.alvo.commit = ex.entrega.corpo.alvo.commit; c.corpo.entrega.evidencias = ex.entrega.corpo.evidencias; });
  await falha(mesmo, ctxPara(mesmo), "M11");
  await falha(ex.correcao, ctxPara(ex.correcao, { ciclosReprovados: 2 }), "M11");
  await falha(ex.correcao, ctxPara(ex.correcao, { limites: { ciclosMax: 0 } }), "M11");
  await falha(ex.correcao, ctxPara(ex.correcao, { referido: ex.aprovado }), "M11");
});
test("M12 (P0.3): estado mudou desde a leitura, leitura velha, sem leitura atual", async () => {
  await falha(ex.entrega, ctxPara(ex.entrega, { leituraAtual: { ...leituraDe(ex.entrega), tarefa_proximo_seq: 6 } }), "M12");
  await falha(ex.entrega, ctxPara(ex.entrega, { leituraAtual: { ...leituraDe(ex.entrega), estado_sha256: sha256hex("outro") } }), "M12");
  await falha(ex.entrega, ctxPara(ex.entrega, { leituraAtual: { ...leituraDe(ex.entrega), ordem_estado: "recebida" } }), "M12");
  await falha(ex.entrega, ctxPara(ex.entrega, { leituraAtual: null }), "M12");
  const velha = await re(ex.entrega, (c) => { c.leitura.lido_em = "2099-01-01T09:40:00Z"; });
  await falha(velha, ctxPara(velha), "M12");
  const depois = await re(ex.entrega, (c) => { c.leitura.lido_em = "2099-01-01T10:00:01Z"; });
  await falha(depois, ctxPara(depois), "M12");
});
test("P0.3 zero toques: conferir não altera o evento, o contexto nem o registro", async () => {
  const reg = criarRegistro(), ev = structuredClone(ex.entrega), ctx = ctxPara(ev);
  const antes = canon(ev), ctxAntes = canon({ ...ctx, schema: null, chaves: null });
  for (let i = 0; i < 3; i++) await conferirEvento(ev, ctx);
  await conferirEvento(structuredClone(ex.reprovado), ctxPara(ex.reprovado, { leituraAtual: null })); // recusado também não toca
  assert.equal(canon(ev), antes);
  assert.equal(canon({ ...ctx, schema: null, chaves: null }), ctxAntes);
  assert.equal(reg.historico().length, 0);
});
test("M13: limite de eventos por ordem e tamanho máximo", async () => {
  await falha(ex.entrega, ctxPara(ex.entrega, { eventosNaOrdem: LIMITES_PADRAO.eventosMaxPorOrdem }), "M13");
  await falha(ex.entrega, ctxPara(ex.entrega, { limites: { bytesMax: 500 } }), "M13");
});
test("M14: teto US$ 0, custo não medido com valor, R$ sem PTAX; não medido sem valor só gera aviso", async () => {
  const pago = await re(ex.entrega, (c) => { c.custo = { medicao: "medido", fonte: "gateway", usd: 0.01, chamadas: 1, tempo_ms: 10 }; });
  await falha(pago, ctxPara(pago), "M14");
  assert.equal((await conferirEvento(pago, ctxPara(pago, { limites: { tetoUsdPorOrdem: 0.02 } }))).ok, true);
  await falha(pago, ctxPara(pago, { limites: { tetoUsdPorOrdem: 0.02 }, custoUsdNaOrdem: 0.015 }), "M14");
  const naoMed = await re(ex.entrega, (c) => { c.custo.usd = 0.5; });
  await falha(naoMed, ctxPara(naoMed, { limites: { tetoUsdPorOrdem: 1 } }), "M14");
  const brl = await re(ex.entrega, (c) => { c.custo = { medicao: "medido", usd: 0, brl: 0, chamadas: 0, tempo_ms: 0 }; });
  await falha(brl, ctxPara(brl), "M14");
  const r = await conferirEvento(ex.entrega, ctxPara(ex.entrega));
  assert.ok(r.ok && r.avisos.some((x) => x.startsWith("M14")));
});

// ------------------------------------------------------------ ligação com a PTS
test("escrita PTS: nota com seq_esperada da leitura; impedimento também registra a fase", () => {
  const [n] = escritaPts(ex.entrega);
  assert.equal(n.acao, "nota"); assert.equal(n.seq_esperada, ex.entrega.leitura.tarefa_proximo_seq); assert.equal(n.tarefa, ex.entrega.tarefa);
  assert.ok(n.texto.includes(ex.entrega.id) && n.texto.includes(ex.entrega.corpo.alvo.commit));
  const w = escritaPts(ex.impedimento);
  assert.deepEqual(w.map((x) => x.acao), ["fase", "nota"]); assert.equal(w[0].fase, "impedimento");
});

// ------------------------------------------------------------ correções D3-M1..M3 (nota 131, ORD-20261216-JFQ4Z1SZ): regressão e adversariais
const tJ = await parT("joana", "t-joana"), tX = await parT("desenvolvedor-3", "t-d3b");
const chavesT2 = { ...chavesT, "t-joana": tJ.publico };
const assinarComo = async (ev, mudar, ident, par) => { const c = structuredClone(ev); delete c.id; delete c.integridade; mudar(c); return assinar(c, par.privada, ident, par.publico.impressao); };

test("D3-M1: instanteMs aceita só datas reais (ida-e-volta ISO) e recusa as que o V8 'rola'", () => {
  for (const ok of ["2099-01-01T15:00:00Z", "2024-02-29T23:59:59.999Z", "2099-12-31T00:00:00.5Z"]) assert.ok(Number.isFinite(instanteMs(ok)), ok);
  for (const ruim of ["2099-13-45T99:99:99Z", "2026-02-30T00:00:00Z", "2025-02-29T00:00:00Z", "2026-04-31T00:00:00Z", "2026-01-01T24:00:00Z",
    "2026-01-01T23:59:60Z", "2026-00-10T00:00:00Z", "2026-01-01T00:00:00+00:00", "2026-01-01", "", null, undefined, 0, {}]) assert.ok(Number.isNaN(instanteMs(ruim)), String(ruim));
});
test("D3-M1 (adversarial): data impossível não desliga as checagens de tempo do M12 (fail-closed)", async () => {
  // casa com o regex do schema, mas Date.parse dá NaN — antes passava por todas as 3 checagens de tempo
  for (const [campo, valor] of [["lido", "2099-13-45T99:99:99Z"], ["em", "2099-13-45T99:99:99Z"], ["lido", "2099-02-30T10:00:00Z"], ["em", "2099-01-01T24:00:00Z"]]) {
    const ev = await re(ex.entrega, (c) => { if (campo === "lido") c.leitura.lido_em = valor; else c.em = valor; });
    assert.deepEqual(validarSchema(schema, ev), [], "o regex do schema aceita " + valor);
    const r = await falha(ev, ctxPara(ev), "M12");
    assert.ok(r.erros.some((x) => x.includes("instante")), r.erros.join(" | "));
  }
  // emitido no futuro distante com leitura inválida: antes NaN escondia o "evento no futuro"
  const fut = await re(ex.entrega, (c) => { c.em = "2199-01-01T10:00:00Z"; c.leitura.lido_em = "2199-02-30T09:59:00Z"; });
  await falha(fut, ctxPara(fut), "M12");
  // relógio de conferência inválido também recusa
  await falha(ex.entrega, ctxPara(ex.entrega, { agora: NaN }), "M12");
  // instante de evidência inexistente
  const evid = await re(ex.entrega, (c) => { c.corpo.evidencias[0].em = "2099-02-31T00:00:00Z"; });
  await falha(evid, ctxPara(evid), "M1");
});
test("D3-M2 (adversarial): emissor desligado (D2) com chave ativa não emite, nem impedimento para destino ativo", async () => {
  const imp = await re(ex.impedimento, (c) => { c.de = "desenvolvedor-2"; c.para = "joana"; });
  const r = await falha(imp, ctxPara(imp), "M7");
  assert.ok(r.erros.some((x) => x.includes("emissor desenvolvedor-2 desligado")));
  // M5 passou (chave ativa do próprio D2): o bloqueio é do M7, não da assinatura
  assert.ok(!r.erros.some((x) => x.startsWith("M5")), r.erros.join(" | "));
  // ligado só por configuração explícita (e ainda sujeito à regra de papel do impedimento)
  const lig = await conferirEvento(imp, ctxPara(imp, { destinosAtivos: ["desenvolvedor-2", "joana"], autoridadesImpedimento: ["desenvolvedor-2"] }));
  assert.deepEqual(lig.erros, []);
});
test("D3-M3 (adversarial): impedimento em ordem alheia por agente com chave é recusado; executor e central/joana/renato podem", async () => {
  // D3 (revisor, chave ativa, destino ativo) tentando impedir a ordem do D1
  const d3 = await re(ex.impedimento, (c) => { c.de = "desenvolvedor-3"; c.para = "joana"; });
  const r = await falha(d3, ctxPara(d3), "M6");
  assert.ok(r.erros.some((x) => x.includes("impedimento só do executor")));
  // outra identidade do D3, mesmo resultado
  const d3b = await assinarComo(ex.impedimento, (c) => { c.de = "desenvolvedor-3"; c.para = "dev1-claude"; }, "t-d3b", tX);
  await falha(d3b, ctxPara(d3b, { chaves: { ...chavesT2, "t-d3b": tX.publico } }), "M6");
  // executor (exemplo original) segue aceito
  assert.deepEqual((await conferirEvento(ex.impedimento, ctxPara(ex.impedimento))).erros, []);
  // joana (coordenação) aceita
  const jo = await assinarComo(ex.impedimento, (c) => { c.de = "joana"; c.para = "dev1-claude"; }, "t-joana", tJ);
  assert.deepEqual((await conferirEvento(jo, ctxPara(jo, { chaves: chavesT2 }))).erros, []);
  // sem ordem conferida não há executor: só a coordenação poderia, e mesmo assim M4 recusa
  await falha(d3, ctxPara(d3, { ordem: null }), "M6");
});
