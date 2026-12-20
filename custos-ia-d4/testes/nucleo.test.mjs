// Testes do núcleo (node --test). Nada de rede, banco ou credencial real.
import test from "node:test";
import assert from "node:assert/strict";
import { generateKeyPairSync, sign } from "node:crypto";
import { micro, usdParaBrl, custoTokensUsdMicro } from "../nucleo/dinheiro.mjs";
import { CATALOGO_REFERENCIA, validarCatalogo, homologada } from "../nucleo/catalogo.mjs";
import { complexidade } from "../nucleo/classificador.mjs";
import { Livro, diaBahia } from "../nucleo/livro.mjs";
import { Orcamento } from "../nucleo/orcamento.mjs";
import { Autorizacoes, canonico, verificadorEd25519 } from "../nucleo/autorizacao.mjs";
import { candidatos, custoMaximoUsdMicro } from "../nucleo/seletor.mjs";
import { Controlador, custoLocal } from "../nucleo/controlador.mjs";
import { economia, equilibrio } from "../nucleo/economia.mjs";
import { montarPainel, validarPainel } from "../nucleo/painel.mjs";

const DIMS = { ia: "gpt-5.4-mini", provedor: "openai", rota: "externo", funcionario: "ana", projeto: "sol", cliente: "rf" };
const relogio = (iso) => { const r = { t: new Date(iso) }; return { r, agora: () => r.t }; };
const HOMOL = { classificacao: { nivel_max: 1, evidencia: "EVID-TESTE" }, resumo: { nivel_max: 1, evidencia: "EVID-TESTE", valida_ate: "2027-06-30" } };
const catalogoCom = (homologacao = HOMOL) => validarCatalogo(CATALOGO_REFERENCIA.map((m) => m.id === "iap-qwen2.5-1.5b" ? { ...m, homologacao } : { ...m }));

// ---------- chave Ed25519 de TESTE (gerada aqui, descartada no fim) ----------
const { publicKey, privateKey } = generateKeyPairSync("ed25519");
const PUB = publicKey.export({ type: "spki", format: "pem" });
const assinar = (t) => sign(null, Buffer.from(t), privateKey).toString("base64");
const AUT = (over = {}) => ({ id: "AUT-20270111-TST1", emissor: "renato", emitida_em: "2027-01-10T00:00:00Z", valida_ate: "2027-01-30T00:00:00Z",
  funcionarios: ["ana"], projetos: ["sol"], modelos: ["gpt-5.4-mini"], teto_brl: 5, finalidade: "teste do protótipo", ...over });

test("T01 dinheiro: inteiros, custo exato por token e câmbio arredondado para cima", () => {
  assert.equal(micro(1.5), 1_500_000);
  assert.equal(custoTokensUsdMicro({ entrada_usd_mtok: 0.75, saida_usd_mtok: 4.5 }, 1_000_000, 0), 750_000);    // 1 M tokens = US$ 0,75
  assert.equal(custoTokensUsdMicro({ entrada_usd_mtok: 0.75, saida_usd_mtok: 4.5 }, 1000, 100), 1200);           // 0,00075 + 0,00045
  assert.equal(usdParaBrl(1, 5.7), 6);   // 5,7 micro → 6 (nunca para baixo)
  let s = 0; for (let i = 0; i < 100000; i++) s += custoTokensUsdMicro({ entrada_usd_mtok: 0.1, saida_usd_mtok: 0.3 }, 7, 3);
  assert.equal(s, 100000 * Math.ceil(7 * 0.1 + 3 * 0.3));   // soma inteira, sem deriva de ponto flutuante
});

test("T02 catálogo: IA paga sem preço é recusada; homologação vale por tipo, nível e validade", () => {
  assert.throws(() => validarCatalogo([{ id: "x", rota: "externo", pago: true, capacidade: 2 }]), /sem preço/);
  assert.throws(() => validarCatalogo([{ id: "x", rota: "externo", pago: false, capacidade: 2 }]), /sempre paga/);
  assert.throws(() => validarCatalogo([{ id: "x", rota: "local", pago: false, capacidade: 1, homologacao: { resumo: { nivel_max: 1 } } }]), /sem evidência/);
  const [iap] = catalogoCom();
  assert.equal(homologada(iap, "classificacao", 1).ok, true);
  assert.match(homologada(iap, "analise", 1).motivo, /não homologada/);
  assert.match(homologada(iap, "classificacao", 2).motivo, /só até complexidade 1/);
  assert.match(homologada(iap, "resumo", 1, new Date("2027-07-01")).motivo, /venceu/);
  assert.deepEqual(CATALOGO_REFERENCIA[0].homologacao, {}, "hoje a IA própria não está homologada para nada");
});

test("T03 classificador: nível explicável e limitado a 1..5", () => {
  assert.equal(complexidade({ tipo: "classificacao" }).nivel, 1);
  assert.equal(complexidade({ tipo: "resumo", tokens_entrada_estimados: 9000 }).nivel, 2);
  const d = complexidade({ tipo: "desenvolvimento", requer_codigo: true, requer_ferramentas: true, criticidade: "alta", reprovacoes_anteriores: 2, tokens_entrada_estimados: 70000 });
  assert.equal(d.nivel, 5); assert.ok(d.motivos.some((m) => /limitado/.test(m)));
  assert.throws(() => complexidade({ tipo: "voar" }), /desconhecido/);
});

test("T04 livro: cadeia SHA-256 acusa adulteração; dia da Bahia; agregação por dimensão", () => {
  const l = new Livro();
  assert.equal(diaBahia("2027-01-11T02:59:59Z"), "2027-01-10");
  l.lancar({ ...DIMS, em: "2027-01-11T12:00:00Z", brl_micro: 100 });
  l.lancar({ ...DIMS, funcionario: "bia", em: "2027-01-11T13:00:00Z", brl_micro: 300, energia_brl_micro: 5 });
  l.lancar({ ...DIMS, em: "2027-02-01T13:00:00Z", brl_micro: 50 });
  assert.deepEqual(l.conferir(), { ok: true, linhas: 3 });
  const f = l.agregar(["funcionario"]);
  assert.deepEqual(f.map((g) => [g.chave.funcionario, g.total_brl_micro]), [["bia", 305], ["ana", 150]]);
  assert.equal(l.agregar(["mes"]).find((g) => g.chave.mes === "2027-01").brl_micro, 400);
  const copia = { ...l.linhas[1], brl_micro: 1 }; l.linhas[1] = copia;   // adulteração
  assert.deepEqual(l.conferir(), { ok: false, quebra_em: 2 });
  assert.throws(() => new Livro().lancar({ ...DIMS, brl_micro: 1.5 }), /inteiro/);
  assert.throws(() => new Livro().lancar({ ia: "x" }), /sem provedor/);
});

test("T05 orçamento: reserva só nasce se couber; reservas contam; alertas uma vez; trava no estouro", () => {
  const { r, agora } = relogio("2027-01-11T12:00:00Z");
  const o = new Orcamento({ agora, regras: [{ id: "F", dimensao: "funcionario", valor: "*", periodo: "dia", limite_brl: 1 }] });
  const a = o.reservar(DIMS, 600_000); assert.equal(a.ok, true);
  const b = o.reservar(DIMS, 500_000); assert.equal(b.ok, false); assert.equal(b.codigo, "bloqueio_limite");   // 0,6 reservado + 0,5 > 1
  assert.equal(o.reservar({ ...DIMS, funcionario: "bia" }, 900_000).ok, true, "cada funcionário tem o seu limite ('*')");
  o.liquidar(a.reserva.id, { brl_micro: 550_000 });
  assert.deepEqual(o.alertas.filter((x) => x.tipo === "aviso").map((x) => x.limiar), [50]);
  const c = o.reservar(DIMS, 300_000); assert.equal(c.ok, true);
  o.liquidar(c.reserva.id, { brl_micro: 300_000 });                       // 85%
  assert.deepEqual(o.alertas.filter((x) => x.tipo === "aviso" && x.chave === "ana").map((x) => x.limiar), [50, 80]);
  const d = o.reservar(DIMS, 100_000); assert.equal(d.ok, true);
  o.liquidar(d.reserva.id, { brl_micro: 400_000 });                       // fornecedor cobrou mais que o previsto → 125%
  assert.ok(o.alertas.some((x) => x.tipo === "estouro_trava"));
  r.t = new Date("2027-01-12T12:00:00Z");                                 // outro dia: o saldo voltaria, mas a trava fica
  assert.equal(o.reservar(DIMS, 1).codigo, "trava");
  o.destravar("F", "ana", "renato", "conferido");
  assert.equal(o.reservar(DIMS, 1).ok, true);
  const e = o.reservar(DIMS, 900_000); o.liberar(e.reserva.id);          // liberada devolve o espaço
  assert.equal(o.reservar(DIMS, 900_000).ok, true);
});

test("T06 concorrência: 400 pedidos simultâneos nunca passam do limite", async () => {
  const o = new Orcamento({ regras: [{ id: "G", dimensao: "global", periodo: "dia", limite_brl: 10 }, { id: "F", dimensao: "funcionario", valor: "*", periodo: "dia", limite_brl: 3 }],
    agora: () => new Date("2027-01-11T12:00:00Z") });
  const espera = () => new Promise((ok) => setTimeout(ok, Math.random() * 5));
  const res = await Promise.all(Array.from({ length: 400 }, async (_, i) => {
    await espera();
    const x = o.reservar({ ...DIMS, funcionario: `f${i % 7}` }, 70_000 + (i % 13) * 10_000);
    if (!x.ok) return 0;
    await espera();
    if (i % 5 === 0) { o.liberar(x.reserva.id); return 0; }
    o.liquidar(x.reserva.id, { brl_micro: x.reserva.valor_micro - (i % 3) * 1000 });
    return 1;
  }));
  const total = o.livro.linhas.reduce((s, l) => s + l.brl_micro, 0);
  assert.ok(total <= 10_000_000, `gasto ${total} passou do limite global`);
  for (const g of o.livro.agregar(["funcionario"])) assert.ok(g.brl_micro <= 3_000_000, `${g.chave.funcionario} passou do limite`);
  assert.ok(res.filter(Boolean).length > 50 && res.filter(Boolean).length < 400);
});

test("T07 autorização do Renato: assinatura real, sem curinga, ≤ 30 dias, sem reapresentação, revogável, com teto", () => {
  const { r, agora } = relogio("2027-01-11T12:00:00Z");
  const o = new Orcamento({ agora });
  const A = new Autorizacoes({ verificar: verificadorEd25519(PUB), orcamento: o, agora });
  assert.equal(A.registrar(AUT({ funcionarios: ["*"] }), "x").codigo, "forma");
  assert.equal(A.registrar(AUT({ emissor: "joana" }), "x").codigo, "forma");
  assert.equal(A.registrar(AUT({ valida_ate: "2027-03-01T00:00:00Z" }), "x").codigo, "forma");
  assert.equal(A.registrar(AUT(), assinar(canonico(AUT({ teto_brl: 500 })))).codigo, "assinatura", "assinou outro teto");
  assert.equal(A.registrar(AUT(), assinar(canonico(AUT()))).ok, true);
  assert.equal(A.registrar(AUT(), assinar(canonico(AUT()))).codigo, "repetida");
  assert.equal(A.cobre({ funcionario: "ana", projeto: "sol", ia: "gpt-5.4-mini" }).ok, true);
  assert.equal(A.cobre({ funcionario: "bia", projeto: "sol", ia: "gpt-5.4-mini" }).ok, false);
  assert.equal(A.cobre({ funcionario: "ana", projeto: "mr", ia: "gpt-5.4-mini" }).ok, false);
  assert.equal(A.cobre({ funcionario: "ana", projeto: "sol", ia: "claude-sonnet-5-5" }).ok, false);
  // teto da autorização vira regra de orçamento
  const x = o.reservar({ ...DIMS, autorizacao: "AUT-20270111-TST1" }, 4_000_000); assert.equal(x.ok, true);
  assert.equal(o.reservar({ ...DIMS, autorizacao: "AUT-20270111-TST1" }, 2_000_000).regra, "AUT:AUT-20270111-TST1");
  assert.equal(A.revogar("AUT-20270111-TST1", "falsa").ok, false);
  assert.equal(A.revogar("AUT-20270111-TST1", assinar("REVOGA AUT-20270111-TST1"), "fim do piloto").ok, true);
  assert.match(A.cobre({ funcionario: "ana", projeto: "sol", ia: "gpt-5.4-mini" }).motivo, /revogada/);
  r.t = new Date("2027-02-01T00:00:00Z");
  assert.equal(A.registrar(AUT({ id: "AUT-20270111-TST2" }), assinar(canonico(AUT({ id: "AUT-20270111-TST2" })))).codigo, "vencida");
});

test("T08 seleção: própria homologada primeiro, paga mais barata capaz depois, sensível só local", () => {
  const cat = catalogoCom();
  assert.equal(candidatos({ tipo: "classificacao" }, cat).candidatos[0].modelo.id, "iap-qwen2.5-1.5b");
  const an = candidatos({ tipo: "resumo", tokens_entrada_estimados: 7000 }, cat);
  assert.equal(an.candidatos[0].modelo.id, "gpt-5.4-mini", "resumo grande (nível 2): acima da capacidade da IAP → a paga mais barata");
  assert.ok(an.descartes.some((d) => d.id === "iap-qwen2.5-1.5b" && /capacidade 1 < complexidade 2/.test(d.motivo)));
  assert.ok(candidatos({ tipo: "ficha_triagem" }, cat).descartes.some((d) => d.id === "iap-qwen2.5-1.5b" && /não homologada/.test(d.motivo)));
  const dev = candidatos({ tipo: "desenvolvimento", requer_codigo: true, requer_ferramentas: true }, cat);
  assert.deepEqual(dev.candidatos.map((c) => c.modelo.id), ["claude-sonnet-5-5"], "complexidade 5: só a IA capaz");
  const sens = candidatos({ tipo: "analise", sensivel: true }, cat);
  assert.equal(sens.candidatos.length, 0); assert.ok(sens.descartes.every((d) => /sensível|homologada|desligada|não faz/.test(d.motivo)));
  const m = cat.find((x) => x.id === "claude-sonnet-5-5");
  assert.ok(custoMaximoUsdMicro(m, { tipo: "desenvolvimento", requer_ferramentas: true, voltas_max: 20, tokens_entrada_estimados: 1000 })
    > 10 * custoMaximoUsdMicro(m, { tipo: "desenvolvimento", tokens_entrada_estimados: 1000 }), "voltas multiplicam o pior caso");
});

test("T09 controlador: sem autorização = impedimento; recusa libera; incerto conta o pior caso; local lança energia", () => {
  const { agora } = relogio("2027-01-11T12:00:00Z");
  const o = new Orcamento({ agora, regras: [{ id: "G", dimensao: "global", periodo: "dia", limite_brl: 50 }] });
  const A = new Autorizacoes({ verificar: verificadorEd25519(PUB), orcamento: o, agora });
  const c = new Controlador({ catalogo: catalogoCom(), orcamento: o, autorizacoes: A, cambio: 5.7, agora });
  const quem = { funcionario: "ana", projeto: "sol", cliente: "rf", demanda: "DEM-1", ordem: "ORD-1" };
  const sem = c.solicitar({ tipo: "analise", tokens_entrada_estimados: 2000 }, quem);
  assert.equal(sem.ok, false); assert.match(sem.motivo, /sem autorização do Renato/);
  A.registrar(AUT({ teto_brl: 20 }), assinar(canonico(AUT({ teto_brl: 20 }))));
  const d = c.solicitar({ tipo: "analise", tokens_entrada_estimados: 2000 }, quem);
  assert.equal(d.ok, true); assert.equal(d.modelo.id, "gpt-5.4-mini"); assert.ok(d.reserva);
  assert.equal(c.concluir(d, { situacao: "recusada" }), null);
  assert.equal(o.reservas.get(d.reserva).situacao, "liberada");
  const d2 = c.solicitar({ tipo: "analise", tokens_entrada_estimados: 2000 }, quem);
  const l2 = c.concluir(d2, { situacao: "incerta" });
  assert.equal(l2.resultado, "incerto"); assert.equal(l2.brl_micro, d2.custo_max_brl_micro);
  const loc = c.solicitar({ tipo: "classificacao", tokens_entrada_estimados: 500, espera_max_s: 0 }, quem);
  assert.equal(loc.tipo, "propria");
  const ocupada = c.solicitar({ tipo: "classificacao", tokens_entrada_estimados: 500, espera_max_s: 0 }, quem);
  assert.equal(ocupada.modelo.id, "gpt-5.4-mini", "IA própria ocupada e sem espera aceita → paga autorizada");
  assert.ok(ocupada.tentativas.some((t) => t.etapa === "fila"));
  const ll = c.concluir(loc, { situacao: "ok", tokens_entrada: 500, tokens_saida: 150, duracao_s: 12 });
  assert.equal(ll.brl_micro, 0); assert.ok(ll.energia_brl_micro > 0 && ll.infra_brl_micro > 0);
  assert.equal(ll.referencia.ia, "gpt-5.4-mini");
  const e = custoLocal({ id: "x", potencia_w: 1000 }, 3600, { tarifa_kwh_brl: 1, infra: {} });
  assert.deepEqual(e, { energia_brl_micro: 1_000_000, infra_brl_micro: 0 }, "1 kW por 1 h a R$ 1/kWh = R$ 1");
});

test("T10 economia: comprovada exige C1..C5; falha local conta contra", () => {
  const l = new Livro();
  const base = { ia: "iap-qwen2.5-1.5b", provedor: "solutions", rota: "local", funcionario: "ana", projeto: "sol", cliente: "rf",
    em: "2027-01-11T12:00:00Z", tokens_entrada: 500, tokens_saida: 100, energia_brl_micro: 1000, infra_brl_micro: 2000,
    referencia: { ia: "gpt-5.4-mini", brl_micro: 10_000 }, homologacao: "EVID", aprovada_por_humano: true, ancora_aprovacao: "ANC-1", prova_sha256: "a".repeat(64) };
  l.lancar(base);                                    // comprovada: 10000 − 3000 = 7000
  l.lancar({ ...base, simulado: true });             // só estimada
  l.lancar({ ...base, ancora_aprovacao: null });     // só estimada (sem âncora)
  l.lancar({ ...base, referencia: null });           // sensível: nada evitado, só custo
  l.lancar({ ...base, resultado: "falha" });         // contra: −3000
  const r = economia(l);
  assert.equal(r.comprovadas, 1);
  assert.equal(r.comprovada_micro, 7000 - 3000);
  assert.equal(r.estimada_micro, 3 * 10_000 - 4 * 3000 - 3000);
  assert.deepEqual(r.nao_comprovadas.map((x) => x.falta[0]), ["C1 execução real com prova SHA-256", "C3 aprovação humana com âncora", "C4 alternativa paga permitida"]);
  assert.equal(equilibrio({ custo_fixo_mensal_brl: 1000, custo_variavel_tarefa_brl: 0.01, custo_api_tarefa_brl: 0.11 }).tarefas_mes, 10000);
});

test("T11 painel: contrato válido, somas por dimensão batem com o total, adulteração detectada", () => {
  const { agora } = relogio("2027-01-11T20:00:00Z");
  const o = new Orcamento({ agora, regras: [{ id: "G", dimensao: "global", periodo: "dia", limite_brl: 50 }] });
  o.livro.lancar({ ...DIMS, em: "2027-01-11T12:00:00Z", brl_micro: 1000, demanda: "D1", ordem: "O1" });
  o.livro.lancar({ ...DIMS, rota: "local", ia: "iap", provedor: "solutions", em: "2027-01-11T13:00:00Z", energia_brl_micro: 7 });
  const p = montarPainel({ orcamento: o, ini: "2027-01-11", fim: "2027-01-11", agora: agora(), cambio: 5.7 });
  assert.deepEqual(validarPainel(p), []);
  assert.equal(p.totais.total_brl_micro, 1007);
  assert.equal(p.limites.find((x) => x.regra === "G").gasto_micro, 1000);
  assert.ok(validarPainel({ ...p, totais: { ...p.totais, total_brl_micro: 9 } }).length > 0);
  assert.deepEqual(validarPainel({ ...p, totais: { ...p.totais, brl_micro: p.totais.brl_micro + 1 } }), ["totais: total ≠ api + energia + infra"]);
  assert.ok(validarPainel(JSON.parse(JSON.stringify({ ...p, formato: "X" }))).includes("formato"));
});
