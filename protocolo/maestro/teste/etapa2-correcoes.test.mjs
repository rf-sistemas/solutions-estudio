// MAESTRO/1 · correções da auditoria D3 (nota 139) — ORD-20261216-NWVPCRKW, sobre 04bda5d.
// E2-01 trava órfã · E2-02 leitura de uso único · E2-03 âncora externa (cauda truncada) · E2-06 P3 com assinatura do Renato ·
// E2-08 ponte sem gravação cega (nota/entregar/relatorio) · E2-09 plano sem "para" · E2-10 confirmação com prazo e uso único ·
// A1 fila de ordem barrada por intervalo, disparo único (concorrência em processos e expiração).
// Tudo sintético e local. Rodar: node --test protocolo/maestro/teste/*.test.mjs
import { test } from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import crypto, { webcrypto } from "node:crypto";
import { spawn } from "node:child_process";
import { assinar, impressaoDe, canon, escritaPts } from "../maestro-core.mjs";
import { abrirRegistroDuravel, criarRelogioConfiavel, ancoraEmArquivo } from "../registro-duravel.mjs";
import { carregarPapeis, textoAutorizacaoD2 } from "../papeis.mjs";
import { montarPlano, autorizarPlano, usadasEmPasta, CONFIRMACAO_MAX_MS } from "../prova/fluxo.mjs";
import { abrirFila, decidir } from "../fila-intervalo.mjs";
import { exigirSeq, notaComSeq } from "../../../ponte/v2/nota-core.mjs";
import { canonicoOrdem, assinarEd25519 } from "../../../custodia/ordens-core.mjs";

const RAIZ = path.join(path.dirname(new URL(import.meta.url).pathname), "..");
const ler = (p) => JSON.parse(fs.readFileSync(path.join(RAIZ, p), "utf8"));
const schema = ler("maestro-1.schema.json");
const papeisCfg = ler("papeis-maestro-1.json");
const ex = { entrega: ler("exemplos/01-entrega.json"), reprovado: ler("exemplos/02-parecer-reprovado.json") };
const chavesEx = ler("exemplos/chaves-sinteticas.json").chaves;
const ordemEx = ler("exemplos/ordem-sintetica.json");
const T = (iso) => Date.parse(iso);
const tmp = () => fs.mkdtempSync(path.join(os.tmpdir(), "maestro-e2c-"));
const leituraDe = (ev) => ({ tarefa_proximo_seq: ev.leitura.tarefa_proximo_seq, ordem_estado: ev.leitura.ordem_estado, estado_sha256: ev.leitura.estado_sha256 });
const ctxPapeis = carregarPapeis(papeisCfg);
const relogioFixo = (iso) => criarRelogioConfiavel({ referencia: () => iso, local: () => T(iso) });

const S = webcrypto.subtle;
async function par(agente) {
  const k = await S.generateKey({ name: "Ed25519" }, true, ["sign", "verify"]);
  const pem = "-----BEGIN PUBLIC KEY-----\n" + Buffer.from(await S.exportKey("spki", k.publicKey)).toString("base64") + "\n-----END PUBLIC KEY-----\n";
  return { privada: k.privateKey, publico: { agente, assinatura_ed25519: pem, impressao: impressaoDe(pem), ativa: true } };
}
const assinaTexto = async (k, texto) => Buffer.from(new Uint8Array(await S.sign({ name: "Ed25519" }, k.privada, new TextEncoder().encode(texto)))).toString("base64url");
const kD3 = await par("desenvolvedor-3"), kR = await par("renato");
const chaves = { ...chavesEx, "sint-d3": kD3.publico, "sint-renato": kR.publico };
const reassinar = async (ev, mudar, ident, k) => { const c = structuredClone(ev); delete c.id; delete c.integridade; mudar(c); return assinar(c, k.privada, ident, k.publico.impressao); };

function registro(pasta, { leitura, relogio = relogioFixo("2099-01-01T15:00:00Z"), travaMaxMs } = {}) {
  let atual = leitura;
  const reg = abrirRegistroDuravel(pasta, { base: { schema, ordem: ordemEx, chaves, ...ctxPapeis }, relogio, leituraAtual: () => atual,
    ancora: ancoraEmArquivo(pasta + "-ancora/ancora.json"), ...(travaMaxMs ? { travaMaxMs } : {}) });
  return { reg, mudar: (l) => { atual = l; } };
}

// ------------------------------------------------------------------ E2-01 trava órfã
test("E2-01: trava de processo morto (mesmo host) é recuperada; trava viva e recente continua ocupada", async () => {
  const pasta = tmp(), trava = path.join(pasta, ".trava");
  const { reg } = registro(pasta, { leitura: leituraDe(ex.entrega) });
  // processo morto: pid de um filho que já terminou
  const morto = await new Promise((ok) => { const c = spawn(process.execPath, ["-e", "0"]); c.on("exit", () => ok(c.pid)); });
  fs.writeFileSync(trava, JSON.stringify({ pid: morto, host: os.hostname(), nonce: "n-morto", em: new Date().toISOString() }));
  const r = await reg.aplicar(ex.entrega);
  assert.equal(r.situacao, "novo", r.erros.join(" | "));
  assert.ok(r.avisos.some((a) => a.startsWith("E2-01: trava órfã recuperada")), r.avisos.join(" | "));
  assert.ok(!fs.existsSync(trava), "trava solta ao fim");
  // trava viva (este processo) e recente: ocupado, não atropela
  fs.writeFileSync(trava, JSON.stringify({ pid: process.pid, host: os.hostname(), nonce: "n-vivo", em: new Date().toISOString() }));
  assert.equal((await reg.aplicar(ex.entrega)).situacao, "ocupado");
  assert.equal(JSON.parse(fs.readFileSync(trava, "utf8")).nonce, "n-vivo", "trava alheia intacta");
});
test("E2-01: trava ilegível ou de outro host só é recuperada depois de travaMaxMs (idade pelo mtime)", async () => {
  const pasta = tmp(), trava = path.join(pasta, ".trava");
  const { reg } = registro(pasta, { leitura: leituraDe(ex.entrega), travaMaxMs: 5_000 });
  fs.writeFileSync(trava, "lixo");
  assert.equal((await reg.aplicar(ex.entrega)).situacao, "ocupado", "recente: ocupado");
  const velho = new Date(Date.now() - 60_000); fs.utimesSync(trava, velho, velho);
  const r = await reg.aplicar(ex.entrega);
  assert.equal(r.situacao, "novo"); assert.ok(r.avisos.some((a) => a.includes("mais velha")));
  fs.writeFileSync(trava, JSON.stringify({ pid: 1, host: "outra-maquina", nonce: "x", em: new Date(Date.now() - 60_000).toISOString() }));
  fs.utimesSync(trava, velho, velho);
  assert.equal((await reg.aplicar(ex.entrega)).situacao, "duplicado", "trava de outro host velha recuperada; reenvio é duplicado");
});
test("E2-01: trava órfã + 6 PROCESSOS disputando o mesmo evento ⇒ exatamente 1 novo, cadeia íntegra, sem trava sobrando", async () => {
  const pasta = tmp(), trava = path.join(pasta, ".trava");
  const velho = new Date(Date.now() - 120_000);
  fs.writeFileSync(trava, JSON.stringify({ pid: 999_999_9, host: os.hostname(), nonce: "orfa", em: velho.toISOString() })); fs.utimesSync(trava, velho, velho);
  const filho = path.join(tmp(), "filho.mjs");
  fs.writeFileSync(filho, `
    import { abrirRegistroDuravel, criarRelogioConfiavel, ancoraEmArquivo } from ${JSON.stringify(path.join(RAIZ, "registro-duravel.mjs"))};
    import { carregarPapeis } from ${JSON.stringify(path.join(RAIZ, "papeis.mjs"))};
    import fs from "node:fs";
    const [pasta, raiz] = process.argv.slice(2);
    const ler = (p) => JSON.parse(fs.readFileSync(raiz + "/" + p, "utf8"));
    const ev = ler("exemplos/01-entrega.json");
    const reg = abrirRegistroDuravel(pasta, { base: { schema: ler("maestro-1.schema.json"), ordem: ler("exemplos/ordem-sintetica.json"), chaves: ler("exemplos/chaves-sinteticas.json").chaves, ...carregarPapeis(ler("papeis-maestro-1.json")) },
      relogio: criarRelogioConfiavel({ referencia: () => "2099-01-01T15:00:00Z", local: () => Date.parse("2099-01-01T15:00:00Z") }),
      leituraAtual: () => ({ tarefa_proximo_seq: ev.leitura.tarefa_proximo_seq, ordem_estado: ev.leitura.ordem_estado, estado_sha256: ev.leitura.estado_sha256 }),
      ancora: ancoraEmArquivo(pasta + "-ancora/ancora.json") });
    let r; for (let i = 0; i < 50; i++) { r = await reg.aplicar(ev); if (r.situacao !== "ocupado") break; await new Promise((x) => setTimeout(x, 5)); }
    console.log(r.situacao);`);
  const saidas = await Promise.all(Array.from({ length: 6 }, () => new Promise((ok, falha) => {
    const c = spawn(process.execPath, [filho, pasta, RAIZ]); let o = "", e = "";
    c.stdout.on("data", (d) => (o += d)); c.stderr.on("data", (d) => (e += d));
    c.on("exit", (code) => (code === 0 ? ok(o.trim()) : falha(new Error(e))));
  })));
  assert.equal(saidas.filter((s) => s === "novo").length, 1, saidas.join(","));
  assert.ok(saidas.every((s) => s === "novo" || s === "duplicado"), saidas.join(","));
  assert.equal(registro(pasta).reg.ler().length, 1);
  assert.ok(!fs.existsSync(trava));
});

// ------------------------------------------------------------------ E2-02 leitura de uso único
test("E2-02: segundo evento sobre a MESMA leitura da tarefa é recusado; com leitura posterior é aceito", async () => {
  const pasta = tmp();
  const { reg, mudar } = registro(pasta, { leitura: leituraDe(ex.entrega) });
  assert.equal((await reg.aplicar(ex.entrega)).situacao, "novo");
  // parecer refeito sobre a leitura do seq 5 (a mesma da entrega) — a PTS não mudou, mas a leitura já foi consumida
  const mesmo = await reassinar(ex.reprovado, (c) => { c.leitura = { ...c.leitura, ...leituraDe(ex.entrega) }; }, "sint-d3", kD3);
  const r = await reg.aplicar(mesmo);
  assert.equal(r.situacao, "recusado"); assert.ok(r.erros.some((x) => x.startsWith("E2-02")), r.erros.join(" | "));
  // a nota da entrega foi gravada na PTS (seq 5 → 6): leitura nova, parecer aceito
  const novo = await reassinar(ex.reprovado, () => {}, "sint-d3", kD3);
  mudar(leituraDe(novo));
  assert.equal((await reg.aplicar(novo)).situacao, "novo");
});
test("E2-02: plano com duas notas sobre a mesma (tarefa, seq) é recusado inteiro", () => {
  const n = (id) => ({ id, ok: true, proposta: [{ acao: "nota", tarefa: "TSK-20990101-EXEMPL", seq_esperada: 7, texto: id }] });
  assert.throws(() => montarPlano([n("MEV-a"), n("MEV-b")], { ordem: "ORD-20990101-EXEMPLO1", criado_em: "2099-01-01T00:00:00Z" }), /mesma leitura.*E2-02/);
});

// ------------------------------------------------------------------ E2-03 âncora externa
test("E2-03: truncar a cauda (cadeia ainda coerente) é detectado pela âncora externa; sem âncora o registro não abre", async () => {
  const pasta = tmp();
  const { reg, mudar } = registro(pasta, { leitura: leituraDe(ex.entrega) });
  assert.equal((await reg.aplicar(ex.entrega)).situacao, "novo");
  const rep = await reassinar(ex.reprovado, () => {}, "sint-d3", kD3);
  mudar(leituraDe(rep));
  assert.equal((await reg.aplicar(rep)).situacao, "novo");
  const arq = path.join(pasta, "registro.json"), st = JSON.parse(fs.readFileSync(arq, "utf8"));
  fs.writeFileSync(arq, JSON.stringify({ ...st, eventos: st.eventos.slice(0, 1) }));   // apaga o último: hash-chain sozinha não vê
  assert.throws(() => reg.ler(), /cauda truncada/);
  assert.equal((await reg.aplicar(rep)).situacao, "corrompido", "não regrava o evento apagado por cima");
  // trocar o evento ancorado também é pego
  fs.writeFileSync(arq, JSON.stringify(st)); assert.equal(reg.ler().length, 2);
  fs.writeFileSync(pasta + "-ancora/ancora.json", JSON.stringify({ versao: "MAESTRO-ANCORA/1", seq: 2, hash: "f".repeat(64) }));
  assert.throws(() => reg.ler(), /difere da âncora/);
  assert.throws(() => abrirRegistroDuravel(tmp(), { base: {}, relogio: relogioFixo("2099-01-01T15:00:00Z") }), /âncora externa/);
  assert.throws(() => ancoraEmArquivo(path.join(tmp(), "a.json")).gravar({ seq: 1, hash: "a" }) || ancoraEmArquivo(pasta + "-ancora/ancora.json").gravar({ seq: 1, hash: "a" }), /para trás/);
});

// ------------------------------------------------------------------ E2-06 P3 com assinatura
async function cfgD2(mudarAntes = () => {}, k = kR, identidade = "sint-renato") {
  const c = structuredClone(papeisCfg); mudarAntes(c);
  c.agentes["desenvolvedor-2"] = { ativo: true };
  const a = { por: "renato", nota: 140, ordem: "ORD-20990101-EXEMPLO1", emitida_em: "2099-01-01T10:00:00Z", identidade };
  a.assinatura = await assinaTexto(k, textoAutorizacaoD2(c, a));
  c.agentes["desenvolvedor-2"].autorizacao = a;
  return c;
}
test("E2-06: D2 só liga com autorização ASSINADA pelo Renato sobre a configuração inteira; editar o JSON depois desliga", async () => {
  const agora = T("2099-01-01T11:00:00Z");
  const c = await cfgD2();
  assert.ok(carregarPapeis(c, { chaves, agora }).destinosAtivos.includes("desenvolvedor-2"));
  assert.throws(() => carregarPapeis(c), /P3: autorização do D2 não confere — chave do Renato ausente/, "sem chaves: fail-closed");
  const editado = structuredClone(c); editado.executores.push("desenvolvedor-2");
  assert.throws(() => carregarPapeis(editado, { chaves, agora }), /assinatura do Renato não confere/);
  const outraNota = structuredClone(c); outraNota.agentes["desenvolvedor-2"].autorizacao.nota = 141;
  assert.throws(() => carregarPapeis(outraNota, { chaves, agora }), /não confere/);
  const porD3 = await cfgD2(() => {}, kD3, "sint-d3");
  assert.throws(() => carregarPapeis(porD3, { chaves, agora }), /chave do Renato ausente ou inativa/);
  const rev = { ...chaves, "sint-renato": { ...kR.publico, revogada_em: "2099-01-01T10:30:00Z" } };
  assert.throws(() => carregarPapeis(c, { chaves: rev, agora }), /revogada/);
  assert.throws(() => carregarPapeis(c, { chaves, agora: NaN }), /relógio/);
  assert.equal(carregarPapeis(papeisCfg).destinosAtivos.includes("desenvolvedor-2"), false, "arquivo versionado: D2 desligado");
});

// ------------------------------------------------------------------ E2-08 ponte
function apiFalsa(proximo_seq) {
  const chamadas = [];
  return { chamadas, chamar: async (m, rota, corpo) => { chamadas.push({ m, rota, corpo }); return m === "GET" ? { status: 200, d: { proximo_seq } } : { status: 201, d: { seq_atual: proximo_seq } }; } };
}
test("E2-08: exigirSeq — ausente/inválido lança sem chamada; divergente 409 só com GET; igual devolve a tarefa lida", async () => {
  for (const ruim of [undefined, null, 0, "7", 1.5]) { const a = apiFalsa(7); await assert.rejects(exigirSeq(a, "TSK-20990101-EXEMPL", ruim)); assert.deepEqual(a.chamadas, []); }
  const a = apiFalsa(8), r = await exigirSeq(a, "TSK-20990101-EXEMPL", 7);
  assert.equal(r.ok, false); assert.equal(r.resposta.status, 409); assert.deepEqual(a.chamadas.map((c) => c.m), ["GET"]);
  const b = apiFalsa(7), ok = await exigirSeq(b, "TSK-20990101-EXEMPL", 7);
  assert.equal(ok.ok, true); assert.equal(ok.t.proximo_seq, 7);
  const n = apiFalsa(7); assert.equal((await notaComSeq(n, { tarefa: "TSK-20990101-EXEMPL", texto: "x", seq_esperada: 7 }, "dev1-claude")).status, 201);
});
test("E2-08: executar.mjs — entregar e relatorio conferem o seq do agente ANTES de qualquer escrita; nota sem leitura própria", () => {
  const src = fs.readFileSync(path.join(RAIZ, "..", "..", "ponte", "v2", "executar.mjs"), "utf8");
  const corpo = (nome) => src.slice(src.indexOf(`async function ${nome}(`), src.indexOf("\n}\n", src.indexOf(`async function ${nome}(`)));
  for (const nome of ["entregar", "relatorio"]) {
    const f = corpo(nome), i = Math.max(f.indexOf("exigirSeq(api,"), f.indexOf("receberEConferir(api,"));   // R-01: entregar usa receberEConferir (que chama exigirSeq primeiro)
    assert.ok(i > 0, nome + " usa exigirSeq/receberEConferir");
    for (const escrita of ['"POST"', "/pts/v1/caixa", "/pts/v1/arquivos"]) { const j = f.indexOf(escrita); assert.ok(j === -1 || j > i, `${nome}: ${escrita} só depois do exigirSeq`); }
    assert.ok(f.includes("p.seq_esperada"), nome + " usa o seq do pedido");
  }
  assert.ok(!/seq_esperada: t\.proximo_seq, por: c\.agente, em: new Date\(\)\.toISOString\(\), evento: \{ tipo: "nota"/.test(src), "sem nota cega");
});

// ------------------------------------------------------------------ E2-09 plano sem "para"
test("E2-09: escritaPts não põe 'para' na nota; plano com 'para' (ou campo fora da lista) é recusado inteiro", () => {
  for (const ev of [ex.entrega, ex.reprovado]) for (const p of escritaPts(ev)) assert.equal("para" in p, false);
  const base = { acao: "nota", tarefa: "TSK-20990101-EXEMPL", seq_esperada: 7, texto: "x" };
  const op = { ordem: "ORD-20990101-EXEMPLO1", criado_em: "2099-01-01T00:00:00Z" };
  assert.throws(() => montarPlano([{ id: "MEV-a", ok: true, proposta: [{ ...base, para: "desenvolvedor-3" }] }], op), /E2-09/);
  assert.throws(() => montarPlano([{ id: "MEV-a", ok: true, proposta: [{ ...base, para: undefined }] }], op), /E2-09/);
  assert.throws(() => montarPlano([{ id: "MEV-a", ok: true, proposta: [{ ...base, destino: "central" }] }], op), /campo não permitido/);
  assert.equal(montarPlano([{ id: "MEV-a", ok: true, proposta: [base] }], op).passos.length, 1);
});

// ------------------------------------------------------------------ E2-10 confirmação
const planoSimples = () => montarPlano([{ id: "MEV-a", ok: true, proposta: [{ acao: "nota", tarefa: "TSK-20990101-EXEMPL", seq_esperada: 7, texto: "x" }] }], { ordem: "ORD-20990101-EXEMPLO1", criado_em: "2099-01-01T00:00:00Z" });
const confirmar = async (plano, em, expira_em) => { const c = { plano_sha256: plano.sha256, por: "renato", em, expira_em, identidade: "sint-renato" }; return { ...c, assinatura: await assinaTexto(kR, canon(c)) }; };
test("E2-10: validade máxima, expira_em > em e registro de usadas obrigatório", async () => {
  const plano = planoSimples(), agora = T("2099-01-01T10:01:00Z");
  const dezAnos = await confirmar(plano, "2099-01-01T10:00:00Z", "2109-01-01T10:00:00Z");
  assert.ok((await autorizarPlano(plano, dezAnos, { chaves, agora, usadas: usadasEmPasta(tmp()) })).motivos.some((m) => m.includes("validade acima do máximo")));
  const invertida = await confirmar(plano, "2099-01-01T10:00:00Z", "2099-01-01T09:00:00Z");
  assert.ok((await autorizarPlano(plano, invertida, { chaves, agora: T("2099-01-01T08:59:00Z"), usadas: usadasEmPasta(tmp()) })).motivos.some((m) => m.includes("não posterior")));
  const limite = await confirmar(plano, "2099-01-01T10:00:00Z", new Date(T("2099-01-01T10:00:00Z") + CONFIRMACAO_MAX_MS).toISOString());
  assert.equal((await autorizarPlano(plano, limite, { chaves, agora, usadas: usadasEmPasta(tmp()) })).estado, "autorizado", "exatamente 1 h vale");
  assert.ok((await autorizarPlano(plano, limite, { chaves, agora })).motivos.some((m) => m.includes("uso único")));
});
test("E2-10: uso único — 2ª autorização com a mesma confirmação é recusada; 8 autorizações simultâneas ⇒ só 1 autoriza", async () => {
  const plano = planoSimples(), agora = T("2099-01-01T10:01:00Z");
  const conf = await confirmar(plano, "2099-01-01T10:00:00Z", "2099-01-01T10:30:00Z");
  const u = usadasEmPasta(tmp());
  assert.equal((await autorizarPlano(plano, conf, { chaves, agora, usadas: u })).estado, "autorizado");
  assert.ok((await autorizarPlano(plano, conf, { chaves, agora, usadas: u })).motivos.includes("confirmação já usada"));
  const conf2 = await confirmar(plano, "2099-01-01T10:00:30Z", "2099-01-01T10:30:00Z"), u2 = usadasEmPasta(tmp());
  const rs = await Promise.all(Array.from({ length: 8 }, () => autorizarPlano(plano, conf2, { chaves, agora, usadas: u2 })));
  assert.equal(rs.filter((r) => r.estado === "autorizado").length, 1);
  // "usadas" durável: outro processo (nova instância na mesma pasta) também vê como usada
  assert.ok((await autorizarPlano(plano, conf2, { chaves, agora, usadas: u2 })).motivos.includes("confirmação já usada"));
});

// ------------------------------------------------------------------ A1 fila por intervalo
const emissor = crypto.generateKeyPairSync("ed25519");
const pkcs8 = emissor.privateKey.export({ type: "pkcs8", format: "pem" }), spki = emissor.publicKey.export({ type: "spki", format: "pem" });
const ORD = { versao: "ORD/1", ordem_id: "ORD-20990101-A1TESTE1", emissor: "joana", chave_id: "j9", classe: "hml_baixo_risco", tarefa: "TSK-20990101-EXEMPL",
  texto: "auditar entrega (sintético)", emitida_em: "2099-01-01T01:00:00Z", expira_em: "2099-01-01T05:00:00Z", para: "desenvolvedor-3", tipo: "auditar" };
const ASS = await assinarEd25519(ORD, pkcs8);
/** conferência sintética no lugar de ordens-core.conferirOrdem: mesma forma de resposta, chaves ATUAIS a cada chamada */
const conferirSint = (chavesAtuais, agora) => (o, a) => {
  if (Date.parse(o.expira_em) <= agora) return { ok: false, motivo: "ordem vencida" };
  const k = chavesAtuais[`${o.emissor}/${o.chave_id}`];
  if (!k) return { ok: false, motivo: "chave não registrada" };
  return crypto.verify(null, Buffer.from(canonicoOrdem(o)), k, Buffer.from(a, "base64url")) ? { ok: true, ordem: o } : { ok: false, motivo: "assinatura" };
};
function cenario(m = {}) {
  const st = { agora: T("2099-01-01T01:30:00Z"), chaves: { "joana/j9": spki }, estado: "impedida_intervalo", acionamentos: 3, ultimo: "2099-01-01T01:22:00Z",
    janela: { inicio: "2099-01-01T01:00:00Z", fim: "2099-01-01T04:00:00Z", agentes: ["dev1-claude", "desenvolvedor-3"], encerrada_em: null, revogada_em: null },
    canal: { agente: "desenvolvedor-3", ativo: true, autorizado: true, limite: 6, intervalo_min: 30 }, ...m };
  const ctxDe = () => ({ agora: st.agora, conferido: conferirSint(st.chaves, st.agora)(ORD, ASS), ordemEstado: st.estado, janela: st.janela, canal: st.canal,
    acionamentosNaJanela: st.acionamentos, ultimoAcionamento: st.ultimo, validadeMinMs: 25 * 60_000 });
  return { st, ctxDe };
}
const barrarEm = (fila) => fila.barrar({ codigo: ORD.ordem_id, para: ORD.para, ultimo_acionamento: "2099-01-01T01:22:00Z", intervalo_min: 30, barrada_em: "2099-01-01T01:22:31Z" });
test("A1: ordem barrada por intervalo aguarda e dispara SOZINHA uma vez ao vencer, sem nova assinatura; barrar é idempotente", async () => {
  const fila = abrirFila(tmp()), { st, ctxDe } = cenario();
  assert.equal(barrarEm(fila).situacao, "nova"); assert.equal(barrarEm(fila).situacao, "ja_pendente");
  assert.equal(fila.pendentes()[0].liberada_em, "2099-01-01T01:52:00Z");
  let disparos = 0; const disparar = async () => { disparos++; };
  assert.deepEqual((await fila.rodar(ctxDe, disparar)).map((x) => x.acao), ["aguardar"]);
  st.agora = T("2099-01-01T01:52:00Z");
  const r = await fila.rodar(ctxDe, disparar);
  assert.deepEqual(r.map((x) => [x.acao, x.situacao]), [["disparar", "feita"]]); assert.equal(disparos, 1);
  assert.deepEqual(await fila.rodar(ctxDe, disparar), [], "não há segunda vez"); assert.equal(disparos, 1);
  assert.equal(fila.resultado(ORD.ordem_id).acao, "disparar");
});
test("A1: outro acionamento no meio empurra a fila (o intervalo vale a partir do último)", () => {
  const { st, ctxDe } = cenario({ agora: T("2099-01-01T01:53:00Z"), ultimo: "2099-01-01T01:40:00Z" });
  const p = { codigo: ORD.ordem_id, para: ORD.para, liberada_em: "2099-01-01T01:52:00Z" };
  assert.deepEqual(decidir(p, ctxDe()), { acao: "aguardar", ate: "2099-01-01T02:10:00.000Z" });
  st.agora = T("2099-01-01T02:10:00Z"); assert.equal(decidir(p, ctxDe()).acao, "disparar");
});
test("A1: revalida no disparo — expiração, janela, revogação, cancelamento, teto e autorização viram impedimento (terminal)", async () => {
  const p = { codigo: ORD.ordem_id, para: ORD.para, liberada_em: "2099-01-01T01:52:00Z" };
  const casos = [
    [{ agora: T("2099-01-01T05:00:00Z"), janela: { inicio: "2099-01-01T01:00:00Z", fim: "2099-01-01T06:00:00Z", agentes: ["desenvolvedor-3"] } }, /F1.*vencida/],
    [{ agora: T("2099-01-01T04:40:00Z"), janela: { inicio: "2099-01-01T01:00:00Z", fim: "2099-01-01T06:00:00Z", agentes: ["desenvolvedor-3"] } }, /F4/],
    [{ agora: T("2099-01-01T04:00:00Z") }, /F3: janela terminou/],
    [{ agora: T("2099-01-01T02:00:00Z"), chaves: {} }, /F1.*chave não registrada/],
    [{ agora: T("2099-01-01T02:00:00Z"), estado: "cancelada" }, /F2/],
    [{ agora: T("2099-01-01T02:00:00Z"), estado: "acionada" }, /F2/],
    [{ agora: T("2099-01-01T02:00:00Z"), janela: { inicio: "2099-01-01T01:00:00Z", fim: "2099-01-01T04:00:00Z", agentes: ["desenvolvedor-3"], revogada_em: "2099-01-01T01:55:00Z" } }, /F3: janela encerrada ou revogada/],
    [{ agora: T("2099-01-01T02:00:00Z"), janela: { inicio: "2099-01-01T01:00:00Z", fim: "2099-01-01T04:00:00Z", agentes: ["dev1-claude"] } }, /F3: janela não lista/],
    [{ agora: T("2099-01-01T02:00:00Z"), janela: null }, /F3: sem janela/],
    [{ agora: T("2099-01-01T02:00:00Z"), acionamentos: 6 }, /F6/],
    [{ agora: T("2099-01-01T02:00:00Z"), canal: { agente: "desenvolvedor-3", ativo: true, autorizado: false, limite: 6, intervalo_min: 30 } }, /F5/],
    [{ agora: NaN }, /F0/],
  ];
  for (const [m, re] of casos) { const d = decidir(p, cenario(m).ctxDe()); assert.equal(d.acao, "impedir", JSON.stringify(m)); assert.match(d.motivo, re); }
  // impedida pela fila: registro terminal, nunca dispara depois (nem se o motivo "sumir")
  const fila = abrirFila(tmp()), c = cenario({ agora: T("2099-01-01T02:00:00Z"), estado: "cancelada" });
  barrarEm(fila); let n = 0;
  assert.equal((await fila.rodar(c.ctxDe, async () => n++))[0].acao, "impedir");
  c.st.estado = "impedida_intervalo"; assert.deepEqual(await fila.rodar(c.ctxDe, async () => n++), []); assert.equal(n, 0);
});
test("A1: falha no acionamento não volta para a fila (no máximo uma vez)", async () => {
  const fila = abrirFila(tmp()), { ctxDe } = cenario({ agora: T("2099-01-01T02:00:00Z") });
  barrarEm(fila); let n = 0;
  const r = await fila.rodar(ctxDe, async () => { n++; throw new Error("canal fora"); });
  assert.equal(r[0].acao, "falha_disparo"); assert.equal(fila.resultado(ORD.ordem_id).acao, "falha_disparo");
  assert.deepEqual(await fila.rodar(ctxDe, async () => n++), []); assert.equal(n, 1);
});
test("A1: concorrência — 8 vigias no mesmo processo + 4 PROCESSOS na mesma fila ⇒ exatamente 1 disparo", async () => {
  const pasta = tmp(), fila = abrirFila(pasta), log = path.join(tmp(), "disparos.log");
  barrarEm(fila);
  const filho = path.join(tmp(), "vigia.mjs");
  fs.writeFileSync(filho, `
    import { abrirFila } from ${JSON.stringify(path.join(RAIZ, "fila-intervalo.mjs"))};
    import fs from "node:fs";
    const [pasta, log, conf] = process.argv.slice(2);
    const ctx = JSON.parse(conf); ctx.agora = Date.parse("2099-01-01T02:00:00Z");
    const r = await abrirFila(pasta).rodar(async () => ctx, async (p) => fs.appendFileSync(log, "processo " + process.pid + " " + p.codigo + "\\n"));
    console.log(JSON.stringify(r));`);
  const { ctxDe } = cenario({ agora: T("2099-01-01T02:00:00Z") });
  const ctxSerial = JSON.stringify({ ...ctxDe(), agora: null });
  const procs = Array.from({ length: 4 }, () => new Promise((ok, falha) => {
    const c = spawn(process.execPath, [filho, pasta, log, ctxSerial]); let e = "";
    c.stderr.on("data", (d) => (e += d)); c.on("exit", (code) => (code === 0 ? ok() : falha(new Error(e))));
  }));
  const locais = Array.from({ length: 8 }, () => abrirFila(pasta).rodar(ctxDe, async (p) => fs.appendFileSync(log, "local " + p.codigo + "\n")));
  await Promise.all([...procs, ...locais]);
  const linhas = fs.readFileSync(log, "utf8").trim().split("\n");
  assert.equal(linhas.length, 1, linhas.join(" | "));
  assert.equal(fila.resultado(ORD.ordem_id).acao, "disparar");
});
