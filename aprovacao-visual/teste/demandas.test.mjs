// D6 · Demanda nº 20 · etapa 8 — marcação + orientação → demanda estruturada (núcleo, simulações, canal do D4 e C-2). Sem tela, sem rede.
// Uso: node --test aprovacao-visual/teste/demandas.test.mjs
import { test } from "node:test";
import assert from "node:assert/strict";
import { createRequire } from "node:module";
import { readFileSync } from "node:fs";
import { createHash } from "node:crypto";
import { execFileSync } from "node:child_process";
const require = createRequire(import.meta.url);
const AC = require("../prototipo/aprovacao-core.js");
const IA = require("../anexos/integridade-anexos.js");
const K = require("../comparacao/comparacao-core.js");
const DC = require("../demandas/demandas-core.js");
const SIM = require("../demandas/simulacao/ia-joana-simuladas.js");
const SD4 = require("../demandas/simulacao/servidor-d4-simulado.js");
const C2 = require("../demandas/c2/servidor-aprovacoes-simulado.js");
const { criarCanalJoanaD4 } = await import("../demandas/d4/canal-joana-d4.mjs");

const AQUI = new URL(".", import.meta.url).pathname;
const WEBM = readFileSync(AQUI + "amostras/chrome-mediarecorder.webm");
const sha = (b) => createHash("sha256").update(b).digest("hex");
const AUDIO = { dados: "data:audio/webm;base64," + WEBM.toString("base64"), hash: "sha256:" + sha(WEBM), duracao: 2 };
const PNG = Buffer.from("89504e470d0a1a0a0000000d49484452000000010000000108060000001f15c4890000000d4944415478da63f8ffff3f0005fe02fea7d6a1b60000000049454e44ae426082", "hex");
const IMG = "data:image/png;base64," + PNG.toString("base64"), HIMG = "sha256:" + sha(PNG);
const cod = (n, re) => (e) => (e.codigo === n || e.status === n) && (!re || re.test(e.message));
const P = { "renato.couto": "revisor", "bruno.dev": "desenvolvedor", "carla.leitura": "leitura" };
const ACESSOS = { "renato.couto": "dono", "bruno.dev": "desenvolvimento", "carla.leitura": "leitura" };
const TRANSCRICAO = "O botão confirmar chegada tem que voltar para o azul da marca. E o novo agendamento fica só com contorno.";

// revisão da marcação (etapas 1–7) com 2 observações numeradas
function marcacao() {
  const r = AC.criarRevisao({ id: "REV-E8", titulo: "Agenda", criado_por: "renato.couto", participantes: { "renato.couto": "revisor", "bruno.dev": "desenvolvedor" } });
  const v = r.importarVersao("bruno.dev", { papel: "proposta", imagem: IMG, hash: HIMG, largura: 300, altura: 200 });
  r.marcar("renato.couto", v.id, { tipo: "retangulo", cor: "#e53935", espessura: 4, pontos: [[200, 150], [260, 174]] });
  r.marcar("renato.couto", v.id, { tipo: "circulo", cor: "#2f6bff", espessura: 4, pontos: [[20, 20], [80, 44]] });
  // SOL v14 (sem a candidata fc5bddd): o núcleo da marcação ainda não tem observacoes(); calcula igual à página (ordem das marcas)
  const obs = typeof r.observacoes === "function" ? r.observacoes(v.id) : r.estado.marcacoes[v.id].map((f, i) => ({ n: i + 1, marcacao: f.id, tipo: f.tipo, cor: f.cor, caixa: AC.caixa(f), texto: null, anotacoes: [] }));
  return { r, v, obs };
}
function fluxo() { return DC.criarFluxo({ id: "FLX-E8", projeto: "TST", revisao: "REV-E8", participantes: P, relogio: "2026-12-21T09:00:00Z" }); }
async function ambiente() {
  const c2 = await C2.criarServidorAprovacoes({ acessos: ACESSOS, revisores: ["renato.couto"], relogio: "2026-12-21T09:00:00Z" });
  const d4 = SD4.criarServidorD4Simulado({ pessoa: "renato.couto", acessos: ACESSOS, guarda: c2 });
  const g = SD4.guardaMemoria();
  // D4 v5 (4040970): 1 pedido por demanda no próprio canal (demanda + revisao no enviar e no novidades)
  const canal = criarCanalJoanaD4({ cliente: d4.cliente, guarda: g, lerAnexo: d4.lerAnexo });
  const canalDa = (id) => ({ enviar: (m) => canal.enviar({ ...m, demanda: id, revisao: "REV-E8" }), novidades: (q) => canal.novidades({ ...q, demanda: id, revisao: "REV-E8" }) });
  const iap = SIM.criarIAPSimulada({ transcricoes: { [AUDIO.hash]: TRANSCRICAO } });
  return { c2, d4, canalDa, iap };
}
// passos 1→5 com tudo ligado; devolve o que os testes seguintes usam
async function ateAprovar(amb, f = fluxo()) {
  const { obs, v, r } = marcacao();
  const d = f.criarDemanda("renato.couto", { versao: v.id, hash_versao: HIMG, observacoes: obs, orientacao: { texto: "Ver as duas marcações", audio: AUDIO } });
  f.consentir("renato.couto", { modo: "sessao", escopo: "aparelho" });
  const tr = await amb.iap.transcrever({ audio: d.orientacao.audio, local: true, consentimento: f.estado.consentimentos["renato.couto"] });
  assert.equal(tr.ok, true); f.transcrever("iap", d.id, tr);
  const org = SIM.organizarSimulada({ orientacao: d.orientacao.texto, transcricao: d.transcricao.texto, observacoes: d.observacoes, rotear: amb.iap.rotear });
  const ped = DC.paraPedidoCanal(d, { imagemMarcada: IMG, hashOriginal: HIMG });
  const env = await amb.canalDa(d.id).enviar({ projeto: "TST", pessoa: "renato.couto", texto: ped.texto, chave: "dem-" + d.id + "-1", d6: { pedido: ped, transcricao: d.transcricao.texto } });
  amb.d4.atores.joanaResponder(env.protocolo, org);
  f.organizar("joana", d.id, org, { protocolo: env.protocolo });
  const h = f.hashConteudo(d.id);
  const rc = await amb.c2.registrar({ pessoa: "renato.couto" }, { idem: C2.idemDe("renato.couto", "aprovacao", d.id, h), tipo: "aprovacao", projeto: "TST", revisao: "REV-E8", demanda: d.id, protocolo: env.protocolo, hash_conteudo: h, versao: { marcada: HIMG } });
  assert.equal(rc.status, 201);
  f.aprovar("renato.couto", d.id, { hash_conteudo: h, recibo: rc.recibo });
  amb.d4.atores.registrarAprovacao(env.protocolo, rc.recibo);
  return { f, d, r, v, protocolo: env.protocolo, recibo: rc.recibo, org };
}

test("E8-01 fluxo completo 1→8: marcar, orientar (voz+texto), transcrever com consentimento, Joana, aprovar (C-2), Maestro, entrega volta à marcação, antes×depois, aceitar", async () => {
  const amb = await ambiente();
  const { f, d, r, v, protocolo, org } = await ateAprovar(amb);
  assert.equal(d.observacoes.length, 2); assert.equal(d.transcricao.de_audio, AUDIO.hash); assert.equal(d.transcricao.local, true);
  assert.equal(org.destino, "D6"); assert.ok(org.criterios.length >= 2); assert.match(protocolo, DC.RE_PROTOCOLO);
  // o canal REAL do D4 levou a imagem marcada e o áudio; o servidor gravou os MESMOS bytes (SHA-256 da etapa 6)
  const pedido = amb.d4.pedidos.get(protocolo); assert.equal(pedido.anexos.length, 2);
  assert.ok(pedido.anexos.includes(AUDIO.hash.slice(7))); assert.ok(pedido.anexos.includes(HIMG.slice(7)));
  assert.equal(amb.d4.anexos.get(AUDIO.hash.slice(7)).transcricao, TRANSCRICAO);
  assert.match(pedido.texto, /\[DEMANDA VISUAL DV-001\]/); assert.match(pedido.texto, /não autoriza publicação/);
  // 6: Maestro (guarda do C-2) e núcleo
  const enc = amb.d4.atores.maestroEncaminhar(protocolo, { demanda: d.id, hash_conteudo: f.hashConteudo(d.id), destino: org.destino });
  f.encaminhar("maestro", d.id, { protocolo, trabalho: enc.trabalho, destino: enc.destino, recibo_conferido: d.aprovacao.recibo.evento.hash });
  amb.d4.atores.equipeAndamento(protocolo); f.retornar("equipe", d.id, { tipo: "andamento", texto: "A equipe está trabalhando no pedido." });
  // 7: entrega (commit + nova tela) volta para a MESMA revisão e marcação, como nova versão
  const PNG2 = Buffer.from(PNG); PNG2[PNG2.length - 20] ^= 1; const IMG2 = "data:image/png;base64," + PNG2.toString("base64"), H2 = "sha256:" + sha(PNG2);
  const commit = "a".repeat(40);
  amb.d4.atores.equipeEntregar(protocolo, { repo: "rf-sistemas/solutions-estudio", ramo: "claude/d6-teste", commit });
  f.retornar("equipe", d.id, { tipo: "entrega", texto: "Entrega registrada.", commit, versao_entregue: { hash: H2, rotulo: "Entrega" } });
  const volta = f.retornoParaMarcacao(d.id);
  assert.deepEqual([volta.revisao, volta.versao_marcada, volta.observacoes.length], ["REV-E8", v.id, 2]);
  const nova = r.importarVersao("bruno.dev", { papel: "proposta", imagem: IMG2, hash: H2, largura: 300, altura: 200, rotulo: volta.rotulo });
  assert.ok(r.estado.versoes.some((x) => x.id === nova.id));
  // 8: antes × depois — região da observação 1 mudou, a da 2 não
  const img = (w, h, rects) => { const dd = new Uint8ClampedArray(w * h * 4).fill(255); for (const [x, y, rw, rh, c] of rects) for (let j = y; j < y + rh; j++) for (let i = x; i < x + rw; i++) dd.set([...c, 255], (j * w + i) * 4); return { w, h, dados: dd }; };
  const antes = img(300, 200, [[200, 150, 60, 24, [17, 137, 75]], [20, 20, 60, 24, [47, 107, 255]]]), depois = img(300, 200, [[200, 150, 60, 24, [47, 107, 255]], [20, 20, 60, 24, [47, 107, 255]]]);
  const cp = f.comparar("renato.couto", d.id, { comparacao: K.compararImagens(antes, depois), antes: HIMG, depois: H2 });
  assert.deepEqual(cp.por_observacao.map((x) => [x.n, x.mudou]), [[1, true], [2, false]]);
  f.concluir("renato.couto", d.id, "aceitar");
  assert.equal(d.estado, "aceita"); assert.equal(f.conferirCadeia().ok, true);
  assert.throws(() => f.publicar(), cod(423)); assert.equal(d.publicacao_autorizada, false);
  // o que o Renato vê no canal (novidades do adaptador do D4): Joana, encaminhamento, andamento, entrega — com os textos padronizados
  const nov = await amb.canalDa(d.id).novidades({ projeto: "TST", pessoa: "renato.couto" });
  assert.deepEqual(nov.map((n) => n.tipo), ["resposta_joana", "encaminhado", "andamento", "andamento", "entrega"]);
  assert.match(nov.at(-1).texto, /Entrega registrada \(versão aaaaaaa\)/);
});

test("E8-02 consentimento: sem ele nada vai à IA (403, registrado); “só no aparelho” recusa transcrição no servidor; “só desta vez” vale uma vez", async () => {
  const f = fluxo(), { obs, v } = marcacao(), iap = SIM.criarIAPSimulada({ transcricoes: { [AUDIO.hash]: TRANSCRICAO } });
  const d = f.criarDemanda("renato.couto", { versao: v.id, hash_versao: HIMG, observacoes: obs.slice(0, 1), orientacao: { audio: AUDIO } });
  assert.equal((await iap.transcrever({ audio: d.orientacao.audio, local: true, consentimento: null })).status, 403);
  assert.throws(() => f.transcrever("iap", d.id, { texto: "x", de_audio: AUDIO.hash, local: true }), cod(403, /não consentiu/));
  assert.ok(f.estado.registro.some((e) => e.tipo === "recusa" && e.dados.motivo === "sem consentimento"));
  f.consentir("renato.couto", { modo: "sempre", escopo: "aparelho" });
  assert.throws(() => f.transcrever("iap", d.id, { texto: "x", de_audio: AUDIO.hash, local: false }), cod(403, /só vale no aparelho/));
  assert.throws(() => f.transcrever("joana", d.id, { texto: "x", de_audio: AUDIO.hash, local: true }), cod(403));
  assert.throws(() => f.transcrever("iap", d.id, { texto: "x", de_audio: "sha256:" + "0".repeat(64), local: true }), cod(409));
  f.revogarConsentimento("renato.couto");
  f.consentir("renato.couto", { modo: "sessao", escopo: "servidor" });
  f.transcrever("iap", d.id, { texto: TRANSCRICAO, de_audio: AUDIO.hash, local: false });
  assert.equal(f.estado.consentimentos["renato.couto"], undefined, "“só desta vez” foi usado");
  assert.equal(d.transcricao.consentimento.escopo, "servidor");
  // trocar o áudio invalida a transcrição
  f.orientar("renato.couto", d.id, { texto: "agora escrito" }); assert.equal(d.transcricao, null); assert.equal(d.estado, "rascunho");
});

test("E8-03 aprovação presa ao conteúdo: só revisor aprova; hash velho = 409; editar depois de aprovar derruba a aprovação", async () => {
  const amb = await ambiente(), { f, d } = await ateAprovar(amb);
  assert.equal(d.estado, "aprovada");
  f.editar("renato.couto", d.id, { prioridade: "alta" });
  assert.equal(d.aprovacao, null); assert.equal(d.estado, "organizada");
  assert.ok(f.estado.registro.some((e) => e.tipo === "editou" && e.dados.aprovacao_caiu));
  assert.throws(() => f.aprovar("renato.couto", d.id, { hash_conteudo: "sha256:" + "1".repeat(64) }), cod(409));
  assert.throws(() => f.aprovar("bruno.dev", d.id, { hash_conteudo: f.hashConteudo(d.id) }), cod(403));
  assert.throws(() => f.editar("bruno.dev", d.id, { prioridade: "baixa" }), cod(403));
  assert.throws(() => f.encaminhar("maestro", d.id, { protocolo: d.protocolo, destino: "D6" }), cod(409));
  f.aprovar("renato.couto", d.id, { hash_conteudo: f.hashConteudo(d.id) });
  assert.equal(d.estado, "aprovada");
});

test("E8-04 Maestro (guarda do C-2 no D4): sem aprovação no servidor = 428; aprovação de conteúdo antigo = 409; revogada = 409", async () => {
  const amb = await ambiente(), { f, d, protocolo } = await ateAprovar(amb);
  const h0 = f.hashConteudo(d.id);
  f.editar("renato.couto", d.id, { titulo: "Botões da agenda no padrão da marca" });
  const h1 = f.hashConteudo(d.id); assert.notEqual(h0, h1);
  assert.throws(() => amb.d4.atores.maestroEncaminhar(protocolo, { demanda: d.id, hash_conteudo: h1, destino: "D6" }), cod(409, /outro conteúdo/));
  assert.throws(() => amb.d4.atores.maestroEncaminhar(protocolo, { demanda: "DV-099", hash_conteudo: h1, destino: "D6" }), cod(428));
  const rv = await amb.c2.registrar({ pessoa: "renato.couto" }, { idem: C2.idemDe("renato.couto", "revogacao", d.id, h0), tipo: "revogacao", projeto: "TST", revisao: "REV-E8", demanda: d.id, hash_conteudo: h0, versao: { marcada: HIMG } });
  assert.equal(rv.status, 201);
  assert.throws(() => amb.d4.atores.maestroEncaminhar(protocolo, { demanda: d.id, hash_conteudo: h0, destino: "D6" }), cod(409, /revogada/));
  assert.ok(!amb.d4.pedidos.get(protocolo).eventos.some((e) => e.tipo === "encaminhado"), "nada foi encaminhado");
});

test("E8-05 C-2 servidor de aprovações: login manda (não o corpo), lista fechada, C-1 no servidor, idempotência, recibo assinado, cadeia só de inserção", async () => {
  const c2 = await C2.criarServidorAprovacoes({ acessos: ACESSOS, revisores: ["renato.couto"] });
  const H = "sha256:" + "a".repeat(64), base = { tipo: "aprovacao", projeto: "TST", revisao: "REV-1", demanda: "DV-001", hash_conteudo: H, versao: { marcada: HIMG } };
  const idem = C2.idemDe("renato.couto", "aprovacao", "DV-001", H);
  assert.equal((await c2.registrar({ pessoa: "renato.couto" }, { ...base, idem, por: "outra.pessoa" })).status, 422, "quem aprova nunca vem do corpo");
  assert.equal((await c2.registrar(null, { ...base, idem })).status, 401);
  assert.equal((await c2.registrar({ pessoa: "estranho" }, { ...base, idem })).status, 403);
  assert.equal((await c2.registrar({ pessoa: "bruno.dev" }, { ...base, idem })).status, 403, "desenvolvimento não decide");
  assert.equal((await c2.registrar({ pessoa: "renato.couto" }, { ...base, idem, tipo: "pedido_correcao" })).status, 422);
  const r1 = await c2.registrar({ pessoa: "renato.couto" }, { ...base, idem }); assert.equal(r1.status, 201);
  const r2 = await c2.registrar({ pessoa: "renato.couto" }, { ...base, idem }); assert.equal(r2.status, 200); assert.equal(r2.recibo.evento.hash, r1.recibo.evento.hash);
  assert.equal((await c2.registrar({ pessoa: "renato.couto" }, { ...base, idem, nota: "outra" })).status, 409);
  assert.equal(r1.recibo.evento.por, "renato.couto"); assert.equal(r1.recibo.evento.publicacao_autorizada, false);
  assert.deepEqual(await C2.conferirRecibo(r1.recibo, c2.chavePublica), { ok: true });
  const mexido = JSON.parse(JSON.stringify(r1.recibo)); mexido.evento.hash_conteudo = "sha256:" + "b".repeat(64);
  assert.equal((await C2.conferirRecibo(mexido, c2.chavePublica)).ok, false);
  const refeito = JSON.parse(JSON.stringify(mexido)); const { hash, ...resto } = refeito.evento; refeito.evento.hash = "sha256:" + IA.sha256Js(new TextEncoder().encode(DC.canonico(resto)));
  assert.match((await C2.conferirRecibo(refeito, c2.chavePublica)).motivo, /assinatura/, "refazer o hash não basta: falta a assinatura do servidor");
  const outro = await C2.criarServidorAprovacoes({ acessos: ACESSOS, revisores: ["renato.couto"] });
  assert.equal((await C2.conferirRecibo(r1.recibo, outro.chavePublica)).ok, false, "recibo de outro servidor");
  assert.throws(() => { r1.recibo.evento.hash_conteudo = "x"; }, TypeError, "o evento guardado no servidor não muda (só inserção)");
  assert.deepEqual(c2.conferirCadeia(), { ok: true, eventos: 1 });
  assert.equal(c2.historico({ pessoa: "carla.leitura" }, { projeto: "TST" }).eventos.length, 1); assert.equal(c2.historico({ pessoa: "x" }, { projeto: "TST" }).status, 403);
});

test("E8-06 C-2 fecha o limite do C-3: aprovação forjada no aparelho (sem recibo, recibo de outro conteúdo ou de outra decisão) é apontada", async () => {
  const amb = await ambiente(), { f, d } = await ateAprovar(amb);
  assert.deepEqual(await C2.conferirHistoricoLocal(f.exportar(), amb.c2.chavePublica), { ok: true, problemas: [] });
  const sem = f.exportar(); sem.demandas[0].aprovacao.recibo = null;
  assert.equal((await C2.conferirHistoricoLocal(sem, amb.c2.chavePublica)).problemas[0].motivo, "sem recibo do servidor");
  const outro = f.exportar(); outro.demandas[0].aprovacao.hash_conteudo = "sha256:" + "c".repeat(64);
  assert.equal((await C2.conferirHistoricoLocal(outro, amb.c2.chavePublica)).problemas[0].motivo, "recibo de outro conteúdo");
  const pessoa = f.exportar(); pessoa.demandas[0].aprovacao.por = "bruno.dev";
  assert.equal((await C2.conferirHistoricoLocal(pessoa, amb.c2.chavePublica)).problemas[0].motivo, "recibo de outra decisão");
  assert.equal(d.aprovacao.recibo.evento.demanda, d.id);
});

test("E8-07 retorno e correção: entrega sem commit ou com a mesma tela é recusada; pedir correção volta ao Maestro (rodada 2) e a nova entrega é aceita", async () => {
  const amb = await ambiente(), { f, d, protocolo } = await ateAprovar(amb);
  const enc = amb.d4.atores.maestroEncaminhar(protocolo, { demanda: d.id, hash_conteudo: f.hashConteudo(d.id), destino: "D6" });
  f.encaminhar("maestro", d.id, { protocolo, trabalho: enc.trabalho, destino: "D6" });
  const H2 = "sha256:" + "2".repeat(64), H3 = "sha256:" + "3".repeat(64);
  assert.throws(() => f.retornar("equipe", d.id, { tipo: "entrega", texto: "x", commit: "abc", versao_entregue: { hash: H2 } }), cod(400, /commit/));
  assert.throws(() => f.retornar("equipe", d.id, { tipo: "entrega", texto: "x", commit: "b".repeat(40), versao_entregue: { hash: HIMG } }), cod(409));
  assert.throws(() => f.retornar("maestro", d.id, { tipo: "andamento", texto: "x" }), cod(403));
  assert.throws(() => amb.d4.atores.equipeEntregar(protocolo, { repo: "r", ramo: "b", commit: "123" }), cod(422));
  f.retornar("equipe", d.id, { tipo: "impedimento", texto: "A equipe registrou um impedimento." }); assert.equal(d.estado, "impedida");
  f.retornar("equipe", d.id, { tipo: "entrega", texto: "ok", commit: "b".repeat(40), versao_entregue: { hash: H2 } });
  const semMudar = { alteracoes: [], alteradoPct: 0 };
  assert.throws(() => f.comparar("renato.couto", d.id, { comparacao: semMudar, antes: HIMG, depois: H3 }), cod(409));
  f.comparar("renato.couto", d.id, { comparacao: semMudar, antes: HIMG, depois: H2 });
  assert.deepEqual(d.comparacao.por_observacao.map((x) => x.mudou), [false, false]);
  assert.throws(() => f.concluir("renato.couto", d.id, "pedir_correcao", { nota: " " }), cod(400));
  assert.throws(() => f.concluir("bruno.dev", d.id, "aceitar"), cod(403));
  const H = f.hashConteudo(d.id);
  const rc = await amb.c2.registrar({ pessoa: "renato.couto" }, { idem: C2.idemDe("renato.couto", "pedido_correcao", d.id, H2), tipo: "pedido_correcao", projeto: "TST", revisao: "REV-E8", demanda: d.id, protocolo, hash_conteudo: H, versao: { marcada: HIMG, entregue: H2 }, nota: "nada mudou nas regiões marcadas" });
  f.concluir("renato.couto", d.id, "pedir_correcao", { nota: "nada mudou nas regiões marcadas", recibo: rc.recibo });
  assert.equal(d.estado, "correcao_pedida");
  amb.d4.atores.maestroEncaminhar(protocolo, { demanda: d.id, hash_conteudo: H, destino: "D6" });   // a guarda aceita: a última decisão é a correção deste conteúdo
  f.encaminhar("maestro", d.id, { protocolo, destino: "D6" }); assert.equal(d.encaminhamento.rodada, 2);
  f.retornar("equipe", d.id, { tipo: "entrega", texto: "ok", commit: "c".repeat(40), versao_entregue: { hash: H3 } });
  f.comparar("renato.couto", d.id, { comparacao: { alteracoes: [{ id: "A1", tipo: "alterado", caixa: { x: 205, y: 152, w: 40, h: 20 } }], alteradoPct: 1 }, antes: HIMG, depois: H3 });
  f.concluir("renato.couto", d.id, "aceitar");
  assert.equal(d.estado, "aceita"); assert.equal(d.entrega.rodada, 2);
  assert.equal((await C2.conferirHistoricoLocal(f.exportar(), amb.c2.chavePublica)).problemas.filter((p) => p.campo === "conclusao")[0].motivo, "sem recibo do servidor", "o aceite local sem recibo é apontado");
});

test("E8-08 registro do fluxo: estado mexido ou aprovação sem evento = 422 ao reabrir; publicar = 423", async () => {
  const amb = await ambiente(), { f } = await ateAprovar(amb);
  assert.equal(DC.abrirFluxo(f.exportar()).conferirCadeia().ok, true);
  const t = f.exportar(); t.demandas[0].estado = "aceita"; assert.throws(() => DC.abrirFluxo(t), cod(422));
  const t2 = f.exportar(); t2.demandas[0].aprovacao.por = "bruno.dev"; assert.throws(() => DC.abrirFluxo(t2), cod(422));
  const t3 = f.exportar(); t3.registro[3].dados.local = false; assert.throws(() => DC.abrirFluxo(t3), cod(422));
  const t4 = f.exportar(); t4.registro = fluxo().exportar().registro; assert.throws(() => DC.abrirFluxo(t4), cod(422));
  assert.throws(() => f.publicar(), cod(423));
});

test("E8-09 orientação: áudio pelo contrato da etapa 6 (falso 422, hash 409, imagem 415); texto acima do limite recusado com o tamanho; observação em duas demandas = 409", () => {
  const f = fluxo(), { obs, v } = marcacao();
  const d = f.criarDemanda("renato.couto", { versao: v.id, hash_versao: HIMG, observacoes: [obs[0]], orientacao: { texto: "ok" } });
  const falso = Buffer.concat([Buffer.from([0x1a, 0x45, 0xdf, 0xa3]), Buffer.alloc(300, 7)]);
  // áudio cortado: o núcleo de anexos da candidata fc5bddd (I-1) recusa aqui; na SOL v14 sem ela, quem confere os bytes é o D4 (G-10)
  if (typeof IA.cortado === "function") assert.throws(() => f.orientar("renato.couto", d.id, { audio: { dados: "data:audio/webm;base64," + falso.toString("base64"), hash: "sha256:" + sha(falso), duracao: 1 } }), cod(422));
  assert.throws(() => f.orientar("renato.couto", d.id, { audio: { ...AUDIO, hash: "sha256:" + "0".repeat(64) } }), cod(409));
  assert.throws(() => f.orientar("renato.couto", d.id, { audio: { dados: IMG.replace("image/png", "audio/webm"), hash: HIMG, duracao: 1 } }), cod(415));
  assert.throws(() => f.orientar("renato.couto", d.id, { texto: "x".repeat(2001) }), cod(400, /2001 caracteres/));
  assert.throws(() => f.orientar("carla.leitura", d.id, { texto: "oi" }), cod(403));
  assert.throws(() => f.criarDemanda("renato.couto", { versao: v.id, hash_versao: HIMG, observacoes: [obs[0]] }), cod(409, /nº 1 já está/));
  assert.throws(() => f.criarDemanda("renato.couto", { versao: v.id, hash_versao: "x", observacoes: [obs[1]] }), cod(400));
  assert.throws(() => f.criarDemanda("renato.couto", { versao: v.id, hash_versao: HIMG, observacoes: [] }), cod(400));
  assert.throws(() => f.organizar("joana", d.id, { titulo: "abc", descricao: "d", criterios: ["c"], prioridade: "normal", destino: "D6" }), cod(400, /curto/));
  assert.throws(() => f.organizar("joana", d.id, { titulo: "Título bom", descricao: "d", criterios: [], prioridade: "normal", destino: "D6" }), cod(400));
  assert.throws(() => f.organizar("joana", d.id, { titulo: "Título bom", descricao: "d", criterios: ["c"], prioridade: "já", destino: "D6" }), cod(400));
  assert.throws(() => f.organizar("joana", d.id, { titulo: "Título bom", descricao: "d", criterios: ["c"], prioridade: "normal", destino: "D9" }), cod(400));
  assert.throws(() => f.organizar("maestro", d.id, { titulo: "Título bom", descricao: "d", criterios: ["c"], prioridade: "normal", destino: "D6" }), cod(403));
});

test("E8-10 sem IA: IA própria indisponível (503) ou teto atingido (429) — a orientação escrita segue o fluxo igual; roteamento sugere o destino com motivo", async () => {
  const fora = SIM.criarIAPSimulada({ disponivel: false });
  assert.equal((await fora.transcrever({ audio: AUDIO, local: true, consentimento: { escopo: "aparelho" } })).status, 503);
  const teto = SIM.criarIAPSimulada({ tetoMinutosDia: 1 });
  assert.equal((await teto.transcrever({ audio: { ...AUDIO, duracao: 30 }, local: true, consentimento: { escopo: "aparelho" } })).ok, true);
  assert.equal((await teto.transcrever({ audio: { ...AUDIO, duracao: 30 }, local: true, consentimento: { escopo: "aparelho" } })).status, 429);
  const f = fluxo(), { obs, v } = marcacao();
  const d = f.criarDemanda("renato.couto", { versao: v.id, hash_versao: HIMG, observacoes: obs, orientacao: { texto: "Mover a aba de painéis para a esquerda. É importante." } });
  const org = SIM.organizarSimulada({ orientacao: d.orientacao.texto, observacoes: d.observacoes, rotear: fora.rotear });
  assert.equal(org.destino, "D7"); assert.equal(org.prioridade, "alta");
  f.organizar("joana", d.id, org); assert.equal(d.estado, "organizada");
  assert.equal(SIM.organizarSimulada({ orientacao: "", observacoes: [] }), null, "sem texto a Joana devolve para a pessoa escrever");
  assert.equal(fora.rotear("a fila de ordens trava").destino, "D8"); assert.equal(fora.rotear("a Joana não respondeu").destino, "D4");
});

test("E8-11 canal do D4: cópia SEM MUDANÇA do adaptador (hash), e cada demanda vira o seu pedido (protocolo próprio), idempotente", async () => {
  const txt = readFileSync(AQUI + "../demandas/d4/canal-joana-d4.mjs");
  const orig = /SHA-256 do arquivo: `([0-9a-f]{64})`/.exec(readFileSync(AQUI + "../demandas/d4/ORIGEM.md", "utf8"))[1];
  assert.equal(sha(txt), orig);
  try { const git = execFileSync("git", ["show", "4040970:joana-estudio-d4/adaptador/canal-joana-d4.mjs"], { cwd: AQUI, stdio: ["ignore", "pipe", "ignore"] }); assert.equal(sha(git), orig, "igual ao ramo do D4"); }
  catch (e) { if (e.code === "ERR_ASSERTION") throw e; /* clone sem o ramo do D4: vale o hash */ }
  const amb = await ambiente(), f = fluxo(), { obs, v } = marcacao();
  const ds = obs.map((o) => f.criarDemanda("renato.couto", { versao: v.id, hash_versao: HIMG, observacoes: [o], orientacao: { texto: "Ajustar a observação " + o.n + " da agenda" } }));
  const prot = [];
  for (const d of ds) { const p = DC.paraPedidoCanal(d, { imagemMarcada: IMG }); prot.push((await amb.canalDa(d.id).enviar({ projeto: "TST", pessoa: "renato.couto", texto: p.texto, chave: "dem-" + d.id + "-1", d6: { pedido: p } })).protocolo); }
  assert.equal(new Set(prot).size, 2, "duas demandas, dois protocolos");
  const de = await amb.canalDa(ds[0].id).enviar({ projeto: "TST", pessoa: "renato.couto", texto: "x", chave: "dem-" + ds[0].id + "-1" });
  assert.equal(de.protocolo, prot[0]); assert.equal(amb.d4.pedidos.size, 2, "mesma chave = mesmo pedido");
  const leitura = SD4.criarServidorD4Simulado({ pessoa: "carla.leitura", acessos: ACESSOS });
  const c = criarCanalJoanaD4({ cliente: leitura.cliente, guarda: SD4.guardaMemoria(), lerAnexo: leitura.lerAnexo });
  await assert.rejects(c.enviar({ projeto: "TST", pessoa: "carla.leitura", texto: "pedido de quem só lê", chave: "dem-ler-0001" }), cod(403));
});

test("E8-12 contraprovas das mutações: conteúdo mexido por fora não é encaminhado; coordenação fora de data-revisores não decide; correção sem nota no servidor = 422", async () => {
  const amb = await ambiente(), { f, d, protocolo } = await ateAprovar(amb);
  d.organizada.titulo = "Título trocado sem passar pelo editar";   // mexida direta na memória do aparelho
  assert.throws(() => f.encaminhar("maestro", d.id, { protocolo, destino: "D6" }), cod(409, /sem aprovação válida/));
  const c2 = await C2.criarServidorAprovacoes({ acessos: { ...ACESSOS, "dora.coord": "coordenacao" }, revisores: ["renato.couto"] });
  const H = "sha256:" + "d".repeat(64), base = { projeto: "TST", revisao: "REV-1", demanda: "DV-001", hash_conteudo: H };
  const rd = await c2.registrar({ pessoa: "dora.coord" }, { ...base, tipo: "aprovacao", idem: C2.idemDe("dora.coord", "aprovacao", "DV-001", H), versao: { marcada: HIMG } });
  assert.equal(rd.status, 403, "coordenação sem estar em revisores não decide (C-1 no servidor)");
  const rc = await c2.registrar({ pessoa: "renato.couto" }, { ...base, tipo: "pedido_correcao", idem: C2.idemDe("renato.couto", "pedido_correcao", "DV-001", H), versao: { marcada: HIMG, entregue: "sha256:" + "e".repeat(64) }, nota: "  " });
  assert.equal(rc.status, 422); assert.match(rc.erro, /falta corrigir/);
  assert.equal(c2.total, 0);
});

const CXN = require("../demandas/conexoes.js");
test("E8-13 eventos do canal → fluxo (mesmo caminho na simulação e no D4 real): idempotente, entrega espera a nova tela, transição fora de hora é recusada sem travar", async () => {
  const amb = await ambiente(), { f, d, protocolo } = await ateAprovar(amb);
  const ja = new Set(), ev = (seq, tipo, extra = {}) => ({ seq, tipo, autor: "maestro", texto: tipo, em: "2026-12-21T10:00:00Z", ...extra });
  let r = await CXN.aplicarEventos(f, d, [ev(1, "encaminhado", { destino: "D6", tarefa: "AGD-20261221-0001" }), ev(2, "andamento", { fase: "emitida" }), ev(3, "andamento", { fase: "em_execucao" })], { protocolo, ja });
  assert.deepEqual(r.aplicados, ["encaminhada", "andamento"]); assert.equal(d.estado, "em_execucao"); assert.equal(d.encaminhamento.trabalho, "AGD-20261221-0001");
  r = await CXN.aplicarEventos(f, d, [ev(1, "encaminhado", { destino: "D6" })], { protocolo, ja }); assert.deepEqual(r.aplicados, [], "aplicou duas vezes");
  const H2 = "sha256:" + "2".repeat(64), linha = `ENTREGA: repo=x/y ramo=b commit=${"c".repeat(40)} tela=${H2}`;
  r = await CXN.aplicarEventos(f, d, [ev(4, "entrega", { linha })], { protocolo, ja, telaEntregue: async () => null });
  assert.equal(r.esperando.length, 1); assert.equal(d.estado, "em_execucao"); assert.ok(!ja.has(protocolo + "#4"), "entrega sem tela não pode ser dada como lida");
  r = await CXN.aplicarEventos(f, d, [ev(4, "entrega", { linha })], { protocolo, ja, telaEntregue: async (_d, e) => (e.tela === H2 ? { hash: H2, rotulo: "Entrega" } : null) });
  assert.deepEqual(r.aplicados, ["entregue"]); assert.equal(d.entrega.commit, "c".repeat(40)); assert.equal(d.entrega.versao_entregue.hash, H2);
  r = await CXN.aplicarEventos(f, d, [ev(5, "encaminhado", { destino: "D6" })], { protocolo, ja }); assert.deepEqual(r.aplicados, []); assert.equal(d.estado, "entregue");
  assert.equal(f.conferirCadeia().ok, true);
});

test("E8-14 conexão REAL pronta: cliente HTTP do C-2 segue o contrato (Bearer, sem “por”, rotas, chave pública) e recusa sem o cliente do canal do D4", async () => {
  const srv = await C2.criarServidorAprovacoes({ acessos: ACESSOS, revisores: ["renato.couto"] }), chamadas = [];
  const fetch = async (url, o = {}) => {   // um servidor de mentira que responde como a rota proposta, por cima do C-2 simulado
    chamadas.push([o.method || "GET", url, o.headers && o.headers.authorization]);
    const u = new URL(url, "http://x"), sessao = o.headers && o.headers.authorization === "Bearer jwt-renato" ? { pessoa: "renato.couto" } : null;
    const r = u.pathname === "/estudio/v1/aprovacoes/chave" ? { status: 200, kid: srv.kid, chave_publica: srv.chavePublica }
      : u.pathname === "/estudio/v1/aprovacoes" && o.method === "POST" ? await srv.registrar(sessao, JSON.parse(o.body))
      : u.pathname === "/estudio/v1/aprovacoes" ? srv.historico(sessao, Object.fromEntries(u.searchParams)) : { status: 404, erro: "rota" };
    return { status: r.status, json: async () => r };
  };
  await assert.rejects(CXN.reais({ base: "https://api", token: () => "jwt-renato", fetch, cliente: {} }), (e) => e.codigo === 503 && /cliente do canal/.test(e.message));
  const cliente = SD4.criarServidorD4Simulado({ pessoa: "renato.couto", acessos: ACESSOS, guarda: srv }).cliente;
  const cx = await CXN.reais({ base: "https://api", token: () => "jwt-renato", fetch, cliente });
  assert.equal(cx.tipo, "real"); assert.equal(cx.simular, null); assert.equal(cx.iap, null); assert.deepEqual(cx.c2.chavePublica, srv.chavePublica);
  const H = "sha256:" + "a".repeat(64), corpo = { idem: C2.idemDe("renato.couto", "aprovacao", "DV-001", H), tipo: "aprovacao", projeto: "TST", revisao: "REV-1", demanda: "DV-001", hash_conteudo: H, versao: { marcada: HIMG } };
  const r = await cx.c2.registrar(corpo); assert.equal(r.status, 201); assert.equal(r.ok, true);
  assert.deepEqual(await C2.conferirRecibo(r.recibo, cx.c2.chavePublica), { ok: true });
  assert.equal((await cx.c2.registrar({ ...corpo, por: "outra" })).status, 422);
  assert.equal((await cx.c2.historico({ projeto: "TST" })).eventos.length, 1);
  assert.ok(chamadas.every(([, url, auth]) => url.startsWith("https://api/estudio/v1/aprovacoes") && auth === "Bearer jwt-renato"));
  const semSessao = CXN.clienteC2Http({ base: "https://api", token: () => null, fetch }); assert.equal((await semSessao.registrar(corpo)).status, 401);
  const caiu = CXN.clienteC2Http({ base: "https://api", token: () => "jwt-renato", fetch: async () => { throw new Error("offline"); } });
  assert.equal((await caiu.registrar(corpo)).status, 0, "queda de rede vira status 0, não exceção");
});

test("E8-15 D4 v5 (4040970): a resposta da Joana chega em TEXTO e vira a solicitação só no formato combinado; eventos reais (tarefa do PTS, fases, C-2) não quebram o fluxo", async () => {
  const org = CXN.organizadaDoTexto("Organizei a sua solicitação:\nTítulo: Botão no padrão da marca\nDescrição: Ajustar a cor (fictício).\nCritérios de aceite:\n1. Cor da marca\n2) Contorno de 1 px\nPrioridade: alta · destino sugerido: D7\nConfira.");
  assert.deepEqual(org, { titulo: "Botão no padrão da marca", descricao: "Ajustar a cor (fictício).", criterios: ["Cor da marca", "Contorno de 1 px"], prioridade: "alta", destino: "D7" });
  assert.equal(CXN.organizadaDoTexto("Recebi, já vou organizar."), null, "conversa não é solicitação");
  assert.equal(CXN.organizadaDoTexto("Título: X sem critérios"), null);
  assert.equal(CXN.organizadaDoTexto("Título: Ajuste da agenda\nCritérios de aceite:\n1. ok", { destinoPadrao: "D6", descricaoPadrao: "orientação" }).descricao, "orientação");
  // eventos como a rota do D4 devolve ao solicitante (projeção _para_tela): sem "organizada", tarefa do PTS, fase "execucao", entrega só com commit
  const f = fluxo(), { obs, v } = marcacao();
  const d = f.criarDemanda("renato.couto", { versao: v.id, hash_versao: HIMG, observacoes: obs, orientacao: { texto: "Ajustar os botões da agenda" } });
  const P = "DEM-20261221-ABCDEFGH", ja = new Set(), C = "c".repeat(40);
  const r1 = await CXN.aplicarEventos(f, d, [{ seq: 1, tipo: "pedido", autor: "solicitante" }, { seq: 2, tipo: "resposta_joana", autor: "joana", texto: "Recebi." },
    { seq: 3, tipo: "resposta_joana", autor: "joana", texto: "Título: Botões da agenda\nCritérios de aceite:\n1. Cor da marca\nPrioridade: normal · destino sugerido: D6" }], { protocolo: P, ja });
  assert.deepEqual(r1.aplicados, ["conversa", "organizada"]); assert.equal(d.estado, "organizada");
  f.aprovar("renato.couto", d.id, { hash_conteudo: f.hashConteudo(d.id) });
  const r2 = await CXN.aplicarEventos(f, d, [{ seq: 4, tipo: "aprovacao_visual", autor: "servidor" }, { seq: 5, tipo: "encaminhado", autor: "maestro", tarefa: "T-77" },
    { seq: 6, tipo: "andamento", fase: "execucao" }, { seq: 7, tipo: "entrega", commit: C, texto: "Entrega registrada (versão ccccccc)." }], { protocolo: P, ja, telaEntregue: async () => null });
  assert.deepEqual(r2.aplicados, ["encaminhada", "andamento"]); assert.deepEqual(r2.recusados, []); assert.equal(r2.esperando.length, 1, "entrega sem a tela espera");
  assert.equal(d.encaminhamento.trabalho, null, "tarefa do PTS não é AGD-… do D8"); assert.equal(d.encaminhamento.destino, "D6");
  const r3 = await CXN.aplicarEventos(f, d, [{ seq: 7, tipo: "entrega", commit: C }], { protocolo: P, ja, telaEntregue: async () => ({ hash: "sha256:" + "e".repeat(64), rotulo: "Entrega" }) });
  assert.deepEqual([r3.aplicados, r3.recusados, r3.esperando], [["entregue"], [], []]); assert.equal(d.estado, "entregue");
});
