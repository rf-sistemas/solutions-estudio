// D4 · Demanda nº 20 · etapa 8 (v5) — C-2 (histórico de aprovações validado pelo servidor), guarda do Maestro, uma conversa por demanda
// e INT-1 (SHA-256 dos bytes), contra o banco REAL do laboratório (Postgres 16 descartável) e a rota HTTP do D4. Dados fictícios.
import test from "node:test";
import assert from "node:assert/strict";
import { createHash, webcrypto } from "node:crypto";
import { banco, JOANA_MCP, ANA, BRUNO, CARLA, pid, hex, linhaEntrega, CHAVE_TESTE, assinarPasskey, outraChave } from "./apoio/banco.mjs";
import { pRevisor, corpoRevisor } from "./apoio/assinar.mjs";
import { rotaEstudioJoana } from "../rota/estudio-joana.ts";
import { criarConferenciaCadastro } from "../rota/conferir-cadastro.ts";
import { criarAssinadorDeJwk, conferirReciboC2, canonico, kidDe } from "../rota/aprovacoes.ts";
import { ferramentasJoanaEstudio } from "../mcp/joana-estudio.ts";
import { criarCliente } from "../nucleo/cliente-estudio.mjs";
import { criarCanalJoanaD4 } from "../adaptador/canal-joana-d4.mjs";

const b = banco();
const sha = (x) => createHash("sha256").update(x).digest("hex");
const H = (t) => "sha256:" + sha(t);
const tenta = (sql) => { try { b.run(sql, false); return "ok"; } catch (e) { return String(e.stderr || e.message); } };
const par = await webcrypto.subtle.generateKey({ name: "ECDSA", namedCurve: "P-256" }, true, ["sign", "verify"]);   // chave FICTÍCIA do servidor (no real: cofre)
const assinador = await criarAssinadorDeJwk(await webcrypto.subtle.exportKey("jwk", par.privateKey));
const conferencia = criarConferenciaCadastro(b.rpcAsync, CHAVE_TESTE);
const rota = (quem, m, cam, corpo, { semChave = false } = {}) => rotaEstudioJoana(m, cam, corpo === undefined ? null : JSON.stringify(corpo), { id: quem, nome: "Fictícia" },
  b.rpcAsync, undefined, conferencia, semChave ? undefined : assinador);
let nDV = 100; const DV = () => "DV-" + String(nDV++);   // demandas visuais distintas nesta rodada (o banco é recarregado a cada rodada)
const rev = "REV-" + hex(6);
const decisao = (o = {}) => { const demanda = o.demanda || "DV-001", tipo = o.tipo || "aprovacao", hc = o.hash_conteudo || H("conteudo " + demanda);
  return { idem: "apv-" + hex(24), tipo, projeto: "teste", revisao: rev, demanda, hash_conteudo: hc, versao: { marcada: H("tela marcada") }, ...o }; };

test("E00 cadastro de revisor visual só com a passkey (corpo ESTUDIO-CADASTRO/1 revisor); a Ana (dono) vira revisora; o Bruno (desenvolvimento) também, para o teste de papel", () => {
  assert.equal(b.rpc("incluir_revisor", { humano: "renato.couto", projeto: "teste", pessoa: ANA }).status, 403);                     // sem passkey
  const p = pRevisor("teste", ANA);
  assert.equal(b.rpc("incluir_revisor", { ...p, assinatura: assinarPasskey(corpoRevisor("teste", BRUNO, p.em)) }).status, 403);    // assinatura de outro corpo
  assert.equal(b.rpc("incluir_revisor", { ...p, humano: "joana" }).status, 403);
  assert.equal(b.rpc("incluir_revisor", p).status, 201);
  assert.equal(b.rpc("incluir_revisor", p).status, 409);                                                                             // a mesma assinatura não serve duas vezes
  assert.equal(b.rpc("incluir_revisor", pRevisor("teste", BRUNO)).status, 201);
  const c = b.rpc("cadastro_para_conferir", { solicitante: ANA }); assert.equal(c.revisores.length, 1); assert.equal(c.revisores[0].projeto, "teste");
});

test("E01 C-2 POST: lista fechada (por = 422), quem decide vem do login, recibo ECDSA conferido com a chave pública da rota; publicacao_autorizada falso", async () => {
  const ch = await rota(ANA, "GET", "/estudio/v1/aprovacoes/chave");
  assert.equal(ch.status, 200); assert.equal(ch.corpo.contrato, "sol.aprovacoes-visuais/1"); assert.equal(ch.corpo.chave.d, undefined); assert.equal(ch.corpo.kid, await kidDe(ch.corpo.chave));
  for (const extra of [{ por: BRUNO }, { pessoa: BRUNO }, { papel: "dono" }, { publicacao_autorizada: true }, { seq: 1 }])
    assert.equal((await rota(ANA, "POST", "/estudio/v1/aprovacoes", decisao(extra))).status, 422, JSON.stringify(extra));
  for (const ruim of [{ idem: "x" }, { tipo: "publicar" }, { demanda: "D-1" }, { hash_conteudo: "abc" }, { protocolo: "x" }, { versao: { marcada: "x" } }, { versao: { marcada: H("a"), outra: 1 } }, { nota: 5 }])
    assert.equal((await rota(ANA, "POST", "/estudio/v1/aprovacoes", decisao(ruim))).status, 422, JSON.stringify(ruim));
  const d = decisao({ demanda: DV() });
  const r = await rota(ANA, "POST", "/estudio/v1/aprovacoes", d);
  assert.equal(r.status, 201, JSON.stringify(r.corpo));
  const ev = r.corpo.recibo.evento;
  assert.equal(ev.por, ANA); assert.equal(ev.papel, "dono"); assert.equal(ev.publicacao_autorizada, false); assert.equal(ev.contrato, "sol.aprovacoes-visuais/1");
  assert.equal(ev.hash, H(canonico((({ hash, ...x }) => x)(ev))));
  assert.equal(await conferirReciboC2(r.corpo.recibo, ch.corpo.chave), null);
  assert.match(await conferirReciboC2({ ...r.corpo.recibo, evento: { ...ev, publicacao_autorizada: true } }, ch.corpo.chave), /alterado/);
  assert.equal(r.corpo.recibo.kid, ch.corpo.kid);
  const gravado = b.js(`select row_to_json(a) from estudio_joana.aprovacoes_visuais a where hash = '${ev.hash}'`);
  assert.equal(gravado.por, ANA); assert.equal(gravado.publicacao_autorizada, false); assert.equal(gravado.kid, ch.corpo.kid);
});

test("E02 só decide quem tem acesso dono/coordenacao E é revisor visual: Bruno (revisor, desenvolvimento) 403; Carla (não revisora) 403; sem login 401", async () => {
  assert.equal((await rota(BRUNO, "POST", "/estudio/v1/aprovacoes", decisao())).status, 403);
  assert.equal((await rota(CARLA, "POST", "/estudio/v1/aprovacoes", decisao())).status, 403);
  assert.equal((await rotaEstudioJoana("POST", "/estudio/v1/aprovacoes", JSON.stringify(decisao()), null, b.rpcAsync, undefined, conferencia, assinador)).status, 401);
  // dono que deixou de ser revisor não decide; volta a decidir só com nova passkey
  b.rpc("retirar_revisor", { humano: "renato.couto", projeto: "teste", pessoa: ANA });
  assert.equal((await rota(ANA, "POST", "/estudio/v1/aprovacoes", decisao())).status, 403);
  assert.equal(b.rpc("incluir_revisor", pRevisor("teste", ANA)).status, 201);
  // o banco sozinho (sem a rota) também recusa: quem não é revisor não chega a preparar
  assert.equal(b.rpc("aprovacao_preparar", { pessoa: CARLA, ...((({ versao, ...x }) => x)(decisao())), versao_marcada: H("m") }).status, 403);
});

test("E03 idem repetido com o MESMO corpo = 200 e o MESMO recibo; com outro corpo = 409; corrida de duas decisões = cadeia sem buraco", async () => {
  const d = decisao({ demanda: DV() });
  const r1 = await rota(ANA, "POST", "/estudio/v1/aprovacoes", d), r2 = await rota(ANA, "POST", "/estudio/v1/aprovacoes", d);
  assert.equal(r1.status, 201); assert.equal(r2.status, 200); assert.equal(r2.corpo.ja_existia, true);
  assert.equal(JSON.stringify(r2.corpo.recibo), JSON.stringify(r1.corpo.recibo));
  assert.equal((await rota(ANA, "POST", "/estudio/v1/aprovacoes", { ...d, hash_conteudo: H("outro") })).status, 409);
  assert.equal((await rota(ANA, "POST", "/estudio/v1/aprovacoes", { ...d, nota: "outra nota" })).status, 409);
  // sem a chave do servidor: nada é gravado (503); o idem já gravado continua devolvendo o recibo
  const antes = Number(b.run("select count(*) from estudio_joana.aprovacoes_visuais"));
  assert.equal((await rota(ANA, "POST", "/estudio/v1/aprovacoes", decisao(), { semChave: true })).status, 503);
  assert.equal(Number(b.run("select count(*) from estudio_joana.aprovacoes_visuais")), antes);
  assert.equal((await rota(ANA, "POST", "/estudio/v1/aprovacoes", d, { semChave: true })).status, 200);
  // corrida: preparar de duas decisões da MESMA demanda ao mesmo tempo; a segunda a gravar recebe "a cadeia mudou" e a rota prepara de novo
  let segurar = true; const fila = [];
  const rpcLento = async (op, p) => { if (op === "aprovacao_gravar" && segurar) await new Promise((ok) => fila.push(ok)); return b.rpcAsync(op, p); };
  const rLenta = (x) => rotaEstudioJoana("POST", "/estudio/v1/aprovacoes", JSON.stringify(x), { id: ANA, nome: "Ana" }, rpcLento, undefined, conferencia, assinador);
  const dm = DV(), pa = rLenta(decisao({ demanda: dm, hash_conteudo: H("a " + dm) })), pb = rLenta(decisao({ demanda: dm, hash_conteudo: H("b " + dm) }));
  while (fila.length < 2) await new Promise((ok) => setTimeout(ok, 20));
  segurar = false; fila.forEach((ok) => ok());
  const [ra, rb] = await Promise.all([pa, pb]);
  assert.deepEqual([ra.status, rb.status].sort(), [201, 201]);
  assert.deepEqual([ra.corpo.recibo.evento.seq, rb.corpo.recibo.evento.seq].sort(), [1, 2]);
  // v5.1 (I-2): duas demandas diferentes NÃO disputam a mesma cadeia — cada uma começa em seq 1 com anterior zerado, ao mesmo tempo
  segurar = true; fila.length = 0;
  const pc = rLenta(decisao({ demanda: DV() })), pd = rLenta(decisao({ demanda: DV() }));
  while (fila.length < 2) await new Promise((ok) => setTimeout(ok, 20));
  segurar = false; fila.forEach((ok) => ok());
  for (const r of await Promise.all([pc, pd])) { assert.equal(r.status, 201); assert.equal(r.corpo.recibo.evento.seq, 1); assert.equal(r.corpo.recibo.evento.anterior, "0".repeat(64)); }
  assert.equal(b.rpc("aprovacoes_historico", { pessoa: ANA, projeto: "teste" }).cadeia.ok, true);
});

test("E04 pedido de correção exige nota e versão entregue; aceite exige versão entregue (rota E banco)", async () => {
  const ent = { marcada: H("tela marcada"), entregue: H("tela entregue") };
  assert.equal((await rota(ANA, "POST", "/estudio/v1/aprovacoes", decisao({ tipo: "pedido_correcao", versao: ent }))).status, 422);
  assert.equal((await rota(ANA, "POST", "/estudio/v1/aprovacoes", decisao({ tipo: "pedido_correcao", versao: ent, nota: "   " }))).status, 422);
  assert.equal((await rota(ANA, "POST", "/estudio/v1/aprovacoes", decisao({ tipo: "pedido_correcao", nota: "falta o contorno" }))).status, 422);
  assert.equal((await rota(ANA, "POST", "/estudio/v1/aprovacoes", decisao({ tipo: "aceite_entrega" }))).status, 422);
  const base = { pessoa: ANA, idem: "apv-" + hex(24), projeto: "teste", revisao: rev, demanda: "DV-002", hash_conteudo: H("c"), versao_marcada: H("m") };
  assert.equal(b.rpc("aprovacao_preparar", { ...base, tipo: "pedido_correcao", versao_entregue: H("e") }).status, 422);
  assert.equal(b.rpc("aprovacao_preparar", { ...base, tipo: "aceite_entrega" }).status, 422);
});

test("E05 só de inserção: update, delete e truncate barrados; adulteração por fora (réplica) quebra a cadeia no banco E na rota", async () => {
  for (const sql of ["update estudio_joana.aprovacoes_visuais set tipo = 'revogacao' where seq = 1", "delete from estudio_joana.aprovacoes_visuais where seq = 1",
                     "truncate estudio_joana.aprovacoes_visuais", "update estudio_joana.aprovacoes_visuais set publicacao_autorizada = true where seq = 1"])
    assert.match(tenta(sql), /só de inserção|violates check/, sql);
  assert.equal((await rota(ANA, "GET", "/estudio/v1/aprovacoes?projeto=teste")).corpo.cadeia.ok, true);
  const h = await rota(CARLA, "GET", "/estudio/v1/aprovacoes?projeto=teste");                                  // quem tem acesso ao projeto lê
  assert.equal(h.status, 200); assert.ok(h.corpo.eventos.length >= 3);
  assert.equal((await rota(ANA, "GET", "/estudio/v1/aprovacoes?projeto=demo-cliente")).status, 403);
  assert.equal((await rota(ANA, "GET", "/estudio/v1/aprovacoes?projeto=teste&revisao=" + rev)).corpo.eventos.every((e) => e.revisao === rev), true);
  b.run(`begin; set local session_replication_role = replica;
         update estudio_joana.aprovacoes_visuais set evento = jsonb_set(evento, '{nota}', '"adulterada"') where seq = 1; commit;`, false);
  const q = await rota(ANA, "GET", "/estudio/v1/aprovacoes?projeto=teste");
  assert.equal(q.corpo.cadeia.ok, false);
  b.run(`begin; set local session_replication_role = replica;
         update estudio_joana.aprovacoes_visuais set evento = jsonb_set(evento, '{nota}', 'null') where seq = 1; commit;`, false);
  assert.equal((await rota(ANA, "GET", "/estudio/v1/aprovacoes?projeto=teste")).corpo.cadeia.ok, true);
});

test("E06 revisor gravado por fora (sem passkey válida) não decide e suspende o acesso da pessoa (rota)", async () => {
  b.run(`insert into estudio_joana.revisores_visuais (projeto, pessoa, incluido_por, corpo, assinatura) values ('teste', '${CARLA}', 'renato.couto',
         '${corpoRevisor("teste", CARLA, new Date().toISOString())}', '{}'::jsonb)`, false);
  assert.equal(b.rpc("aprovacao_preparar", { pessoa: CARLA, idem: "apv-" + hex(24), tipo: "aprovacao", projeto: "teste", revisao: rev, demanda: "DV-003", hash_conteudo: H("c"), versao_marcada: H("m") }).status, 403);
  const r = await rota(CARLA, "GET", "/estudio/v1/pedidos?projeto=teste"); assert.equal(r.status, 403); assert.match(r.corpo.erro, /revisor visual/);
  // com uma assinatura VÁLIDA de outra chave: o banco liga o desafio, mas a rota confere com a chave fixada e recusa
  const c = corpoRevisor("teste", CARLA, new Date().toISOString());
  b.run(`update estudio_joana.revisores_visuais set corpo = '${c}', assinatura = '${JSON.stringify(assinarPasskey(c, { chave: outraChave() }))}'::jsonb where pessoa = '${CARLA}'`, false);
  assert.equal((await rota(CARLA, "GET", "/estudio/v1/pedidos?projeto=teste")).status, 403);
  b.rpc("retirar_revisor", { humano: "renato.couto", projeto: "teste", pessoa: CARLA });
  // a linha da Ana (dono) adulterada no banco: sem a assinatura ligada, ou com o corpo assinado de OUTRO projeto, ela não decide
  const prep = () => b.rpc("aprovacao_preparar", { pessoa: ANA, idem: "apv-" + hex(24), tipo: "aprovacao", projeto: "teste", revisao: rev, demanda: "DV-004", hash_conteudo: H("c"), versao_marcada: H("m") }).status;
  assert.equal(prep(), 200);
  b.run(`update estudio_joana.revisores_visuais set assinatura = '{}'::jsonb where pessoa = '${ANA}' and projeto = 'teste'`, false);
  assert.equal(prep(), 403);
  const outro = corpoRevisor("demo-cliente", ANA, new Date().toISOString());
  b.run(`update estudio_joana.revisores_visuais set corpo = '${outro}', assinatura = '${JSON.stringify(assinarPasskey(outro))}'::jsonb where pessoa = '${ANA}' and projeto = 'teste'`, false);
  assert.equal(prep(), 403);
  assert.equal(b.rpc("incluir_revisor", pRevisor("teste", ANA)).status, 201); assert.equal(prep(), 200);
  assert.equal((await rota(CARLA, "GET", "/estudio/v1/pedidos?projeto=teste")).status, 200);
});

// ---------------------------------------------------------------- uma conversa por demanda + guarda do Maestro
const mem = () => { const m = new Map(); return { ler: (k) => (m.has(k) ? JSON.parse(m.get(k)) : null), pôr: (k, v) => (v === null ? m.delete(k) : m.set(k, JSON.stringify(v))) }; };
function canalDe(quem) {
  const guarda = mem(), armazem = new Map();
  const storage = { gravar: async (c, x) => void armazem.set(c, Uint8Array.from(x)), info: async (c) => (armazem.has(c) ? { tamanho: armazem.get(c).length } : null), ler: async (c) => armazem.get(c) };
  const chamar = async (m, cam, corpo) => { const r = await rotaEstudioJoana(m, cam, corpo === undefined ? null : JSON.stringify(corpo), { id: quem, nome: "Fictícia" }, b.rpcAsync, storage, conferencia, assinador); return { status: r.status, j: r.corpo }; };
  const cliente = criarCliente({ chamar, guarda, aleatorio: (n) => webcrypto.getRandomValues(new Uint8Array(n)) });
  return { cliente, canal: criarCanalJoanaD4({ cliente, guarda, lerAnexo: async () => null }) };
}
const zf = new Proxy({}, { get: () => (..._a) => zf });
function mcp() {
  const criadas = [], regs = {};
  ferramentasJoanaEstudio((n, _d, _s, fn) => (regs[n] = fn), zf, b.rpcAsync, { loginMcp: JOANA_MCP, criarTarefa: async (p) => { criadas.push(p);
    return b.js(`select public.pts_hml_joana('criar', $j$${JSON.stringify({ titulo: p.titulo, executor: p.executor, revisor: p.revisor, projeto: p.projeto, demanda: p.demanda, descricao: p.descricao })}$j$::jsonb)`); } });
  return { regs, criadas };
}

test("E07 uma conversa por demanda: DV-a e DV-b da mesma pessoa no mesmo projeto = 2 pedidos; mesma demanda (outro aparelho, outra chave) = o mesmo; outra pessoa = 409", async () => {
  const a = DV(), bb = a === "DV-998" ? "DV-997" : "DV-998";
  const ana = canalDe(ANA);
  const p1 = await ana.canal.enviar({ projeto: "teste", pessoa: ANA, revisao: rev, demanda: a, texto: "[DEMANDA VISUAL] botão da agenda fora do padrão (fictício)", chave: "dv-a-0001" });
  const p2 = await ana.canal.enviar({ projeto: "teste", pessoa: ANA, revisao: rev, demanda: bb, texto: "[DEMANDA VISUAL] botão da agenda fora do padrão (fictício)", chave: "dv-b-0001" });
  assert.notEqual(p1.protocolo, p2.protocolo);                                          // o mesmo texto não junta duas demandas
  const m1 = await ana.canal.enviar({ projeto: "teste", pessoa: ANA, revisao: rev, demanda: a, texto: "e o contorno também", chave: "dv-a-0002" });
  assert.equal(m1.protocolo, p1.protocolo);
  const outroAparelho = canalDe(ANA);
  const p3 = await outroAparelho.canal.enviar({ projeto: "teste", pessoa: ANA, revisao: rev, demanda: a, texto: "[DEMANDA VISUAL] mesma demanda em outro aparelho (fictício)", chave: "dv-a-tab-1" });
  assert.equal(p3.protocolo, p1.protocolo);
  await assert.rejects(canalDe(BRUNO).canal.enviar({ projeto: "teste", pessoa: BRUNO, revisao: rev, demanda: a, texto: "[DEMANDA VISUAL] a mesma demanda por outra pessoa", chave: "dv-a-bru-1" }), (e) => e.codigo === 409);
  await assert.rejects(ana.canal.enviar({ projeto: "teste", pessoa: ANA, demanda: "DV-001", texto: "demanda visual sem a revisão", chave: "dv-x-0002" }), (e) => e.codigo === 422);
  // a MESMA DV de OUTRA revisão é outra demanda (o D6 numera por revisão) = outra conversa
  const pr = await ana.canal.enviar({ projeto: "teste", pessoa: ANA, revisao: rev + "-B", demanda: a, texto: "[DEMANDA VISUAL] mesma DV em outra revisão (fictício)", chave: "dv-a-revb" });
  assert.notEqual(pr.protocolo, p1.protocolo);
  await assert.rejects(ana.canal.enviar({ projeto: "teste", pessoa: ANA, revisao: rev, demanda: "DV-1", texto: "demanda fora do formato", chave: "dv-x-0001" }), (e) => e.codigo === 422);
  const c = b.rpc("conversa", { protocolo: p1.protocolo, solicitante: ANA }); assert.equal(c.demanda_visual, a); assert.equal(c.revisao_visual, rev);
  // V-2 (26/12): a mensagem do OUTRO aparelho também fica gravada na conversa da demanda (antes voltava o protocolo e o texto se perdia)
  assert.deepEqual(c.eventos.map((e) => e.tipo), ["pedido", "mensagem_solicitante", "mensagem_solicitante"]);
  assert.match(c.eventos[2].texto, /mesma demanda em outro aparelho/);
  const mp = b.rpc("meus_pedidos", { solicitante: ANA, projeto: "teste" }).pedidos;
  assert.equal(mp.filter((x) => x.demanda_visual === a && x.revisao_visual === rev).length, 1); assert.equal(mp.filter((x) => x.demanda_visual === a).length, 2);
  // sem `demanda`, o comportamento de antes (uma conversa por pessoa e projeto) não muda
  const s1 = await ana.canal.enviar({ projeto: "teste", pessoa: ANA, texto: "Pedido comum, sem demanda visual (fictício) " + hex(4), chave: "comum-0001" });
  const s2 = await ana.canal.enviar({ projeto: "teste", pessoa: ANA, texto: "segunda mensagem do pedido comum", chave: "comum-0002" });
  assert.equal(s1.protocolo, s2.protocolo); assert.ok(![p1.protocolo, p2.protocolo].includes(s1.protocolo));
});

test("E08 guarda do Maestro: sem aprovação 428 (nenhuma tarefa criada); outro conteúdo 409; aprovado = encaminha; tarefa que só cita o protocolo NÃO se liga", async () => {
  const dv = DV(), ana = canalDe(ANA), conteudo = H("conteudo aprovado " + dv);
  const { protocolo } = await ana.canal.enviar({ projeto: "teste", pessoa: ANA, revisao: rev, demanda: dv, texto: "[DEMANDA VISUAL] ajustar o botão (fictício) " + dv, chave: "guarda-" + hex(8) });
  const { regs, criadas } = mcp();
  const enc = (o = {}) => regs.estudio_encaminhar({ protocolo, titulo: "Ajustar o botão (fictício)", executor: "dev1-claude", revisor: "revisor-auto", hash_conteudo: conteudo, ...o });
  await assert.rejects(enc(), /Maestro recusou: sem aprovação/); assert.equal(criadas.length, 0);
  await assert.rejects(enc({ hash_conteudo: undefined }), /hash_conteudo/); assert.equal(criadas.length, 0);
  // Joana tentando pelo caminho antigo (pts_criar_tarefa + protocolo na descrição): a tarefa NÃO se liga, aviso só para a Joana
  const c0 = b.rpc("conversa", { protocolo, leitor: "joana" });
  const t0 = b.criarTarefa(c0.demanda, { protocolo }); assert.equal(t0.status, 201);
  const cj = b.rpc("conversa", { protocolo, leitor: "joana" });
  assert.deepEqual(cj.tarefas, []); assert.match(cj.eventos.at(-1).texto, /demanda visual .*guarda do Maestro/);
  assert.ok(!b.rpc("conversa", { protocolo, solicitante: ANA }).eventos.some((e) => e.tipo === "vinculo_recusado"));
  // o vincular direto também passa pela guarda
  assert.equal(b.rpc("vincular", { protocolo, tarefa: t0.tarefa, hash_conteudo: conteudo }).status, 428);
  // aprovação da MESMA DV em OUTRA revisão não libera esta (a revisão faz parte da chave)
  assert.equal((await rota(ANA, "POST", "/estudio/v1/aprovacoes", decisao({ demanda: dv, revisao: rev + "-OUTRA", hash_conteudo: conteudo }))).status, 201);
  await assert.rejects(enc(), /sem aprovação/); assert.equal(criadas.length, 0);
  assert.equal((await rota(ANA, "POST", "/estudio/v1/aprovacoes", decisao({ demanda: dv, revisao: rev + "-OUTRA", protocolo }))).status, 409);   // protocolo de outra revisão
  // aprovado OUTRO conteúdo → 409
  const ap = await rota(ANA, "POST", "/estudio/v1/aprovacoes", decisao({ demanda: dv, protocolo, hash_conteudo: H("conteudo antigo") }));
  assert.equal(ap.status, 201, JSON.stringify(ap.corpo));
  await assert.rejects(enc(), /outro conteúdo/); assert.equal(criadas.length, 0);
  // aprovado ESTE conteúdo → encaminha, a tarefa guarda o evento da aprovação aceito
  const ap2 = await rota(ANA, "POST", "/estudio/v1/aprovacoes", decisao({ demanda: dv, protocolo, hash_conteudo: conteudo }));
  const r = await enc(); assert.equal(criadas.length, 1); assert.match(r.tarefa, /^TSK-/);
  assert.equal(b.run(`select aprovacao from estudio_joana.encaminhamentos where tarefa = '${r.tarefa}'`), ap2.corpo.recibo.evento.hash);
  assert.equal((await enc()).ja_encaminhado, true); assert.equal(criadas.length, 1);
  // o solicitante vê as decisões na conversa (autor servidor, com o hash do recibo) e o encaminhamento
  const cs = b.rpc("conversa", { protocolo, solicitante: ANA });
  const avs = cs.eventos.filter((e) => e.tipo === "aprovacao_visual");
  assert.equal(avs.length, 2); assert.equal(avs[1].recibo, ap2.corpo.recibo.evento.hash); assert.equal(avs[1].autor, "servidor"); assert.equal(avs[1].hash_conteudo, conteudo);
  assert.ok(cs.eventos.some((e) => e.tipo === "encaminhado")); assert.equal(cs.situacao, "encaminhado");
  // protocolo de outra demanda ou de outro projeto não serve para a decisão
  assert.equal((await rota(ANA, "POST", "/estudio/v1/aprovacoes", decisao({ demanda: dv === "DV-999" ? "DV-998" : "DV-999", protocolo }))).status, 409);
});

test("E09 rodada 2: correção pedida do MESMO conteúdo deixa o Maestro encaminhar de novo; revogada = 409; aceite não conta para a guarda", async () => {
  const dv = DV(), ana = canalDe(ANA), conteudo = H("conteudo r2 " + dv), ent = { marcada: H("tela marcada"), entregue: H("tela entregue " + dv) };
  const { protocolo } = await ana.canal.enviar({ projeto: "teste", pessoa: ANA, revisao: rev, demanda: dv, texto: "[DEMANDA VISUAL] rodada 2 (fictício) " + dv, chave: "r2-" + hex(8) });
  const { regs, criadas } = mcp();
  const enc = (o = {}) => regs.estudio_encaminhar({ protocolo, titulo: "Rodada (fictício)", executor: "dev1-claude", revisor: "revisor-auto", hash_conteudo: conteudo, ...o });
  await rota(ANA, "POST", "/estudio/v1/aprovacoes", decisao({ demanda: dv, protocolo, hash_conteudo: conteudo }));
  const t1 = await enc();
  const o = b.emitir(t1.tarefa); b.fase(o.codigo, "conclusao", linhaEntrega("e".repeat(40)));
  assert.equal(b.rpc("conversa", { protocolo, solicitante: ANA }).situacao, "entregue");
  const pc = await rota(ANA, "POST", "/estudio/v1/aprovacoes", decisao({ demanda: dv, protocolo, hash_conteudo: conteudo, tipo: "pedido_correcao", versao: ent, nota: "A observação nº 2 não mudou." }));
  assert.equal(pc.status, 201);
  const c = b.rpc("conversa", { protocolo, solicitante: ANA });
  assert.equal(c.situacao, "correcao_solicitada"); assert.match(c.eventos.at(-1).texto, /Correção pedida na comparação .*observação nº 2/);
  assert.ok(b.rpc("caixa_joana", { desde: 0 }).itens.some((x) => x.protocolo === protocolo && x.tipo === "correcao_solicitada"));   // a Joana vê
  const t2 = await enc({ nova: true }); assert.notEqual(t2.tarefa, t1.tarefa); assert.equal(criadas.length, 2);
  await rota(ANA, "POST", "/estudio/v1/aprovacoes", decisao({ demanda: dv, protocolo, hash_conteudo: conteudo, tipo: "aceite_entrega", versao: ent }));
  assert.equal(b.rpc("guarda_maestro", { protocolo, hash_conteudo: conteudo }).ok, true);                   // o aceite não muda a guarda (referência do D6)
  assert.equal(b.rpc("conversa", { protocolo, solicitante: ANA }).situacao, "entrega_aceita");
  await rota(ANA, "POST", "/estudio/v1/aprovacoes", decisao({ demanda: dv, protocolo, hash_conteudo: conteudo, tipo: "revogacao" }));
  const g = b.rpc("guarda_maestro", { protocolo, hash_conteudo: conteudo }); assert.equal(g.status, 409); assert.equal(g.resultado, "revogada");
  await assert.rejects(enc({ nova: true }), /revogada/); assert.equal(criadas.length, 2);
  assert.equal(b.rpc("conversa", { protocolo, solicitante: ANA }).situacao, "aprovacao_revogada");
});

test("E10 o adaptador mostra as decisões ao solicitante e filtra a conversa pela demanda; nenhuma decisão autoriza publicação", async () => {
  const dv = DV(), ana = canalDe(ANA);
  const { protocolo } = await ana.canal.enviar({ projeto: "teste", pessoa: ANA, revisao: rev, demanda: dv, texto: "[DEMANDA VISUAL] novidades por demanda (fictício) " + dv, chave: "nov-" + hex(8) });
  await rota(ANA, "POST", "/estudio/v1/aprovacoes", decisao({ demanda: dv, protocolo }));
  const so = await ana.canal.novidades({ projeto: "teste", pessoa: ANA, demanda: dv, revisao: rev });
  assert.ok(so.length >= 1 && so.every((m) => m.protocolo === protocolo));
  assert.ok(so.some((m) => m.tipo === "aprovacao_visual" && /^Aprovação visual: Aprovação visual registrada .*Não autoriza publicação/.test(m.texto)));
  const todas = await ana.canal.novidades({ projeto: "teste", pessoa: ANA });
  assert.ok(new Set(todas.map((m) => m.protocolo)).size > 1);
  assert.equal(Number(b.run("select count(*) from estudio_joana.aprovacoes_visuais where publicacao_autorizada")), 0);
  assert.equal(b.rpc("versao").aprovacoes, "estudio_joana.aprovacoes/1"); assert.equal(b.rpc("versao").contrato, "estudio_joana/4");   // Motor: contrato intocado
});

test("E11 o banco confere o evento de novo antes de gravar: quem, papel, hora, publicação, hash e canônico; nada forjado entra", async () => {
  const base = { pessoa: ANA, idem: "apv-" + hex(24), tipo: "aprovacao", projeto: "teste", revisao: rev, demanda: "DV-050", protocolo: null, hash_conteudo: H("forja"), versao_marcada: H("m"), versao_entregue: null, nota: null };
  const pr = b.rpc("aprovacao_preparar", base); assert.equal(pr.status, 200);
  const ev0 = { contrato: "sol.aprovacoes-visuais/1", seq: pr.seq, tipo: "aprovacao", por: ANA, papel: pr.papel, projeto: "teste", revisao: rev, demanda: "DV-050", protocolo: null,
    hash_conteudo: H("forja"), versao: { marcada: H("m"), entregue: null }, nota: null, em: pr.em, anterior: pr.anterior, publicacao_autorizada: false };
  const gravar = (ev, extra = {}) => { const can = canonico(ev), hash = H(can); return b.rpc("aprovacao_gravar", { ...base, evento: { ...ev, hash }, canonico: can, hash, assinatura: "A".repeat(88), kid: "c2-" + "0".repeat(16), ...extra }); };
  for (const [nome, ev] of [["por", { ...ev0, por: BRUNO }], ["papel", { ...ev0, papel: "coordenacao" }], ["publicação", { ...ev0, publicacao_autorizada: true }],
                            ["hora", { ...ev0, em: "2026-01-01T00:00:00.000Z" }], ["versão", { ...ev0, versao: { marcada: H("outra tela"), entregue: null } }], ["conteúdo", { ...ev0, hash_conteudo: H("outro") }], ["nota", { ...ev0, nota: "x" }]])
    assert.equal(gravar(ev).status, 422, nome);
  const can = canonico(ev0);
  assert.equal(b.rpc("aprovacao_gravar", { ...base, evento: { ...ev0, hash: H(can) }, canonico: can.replace("DV-050", "DV-051"), hash: H(can), assinatura: "A".repeat(88), kid: "c2-" + "0".repeat(16) }).status, 422);
  const can2 = canonico({ ...ev0, demanda: "DV-051" });                                                                // canônico coerente com o hash, mas outro evento
  assert.equal(b.rpc("aprovacao_gravar", { ...base, evento: { ...ev0, hash: H(can2) }, canonico: can2, hash: H(can2), assinatura: "A".repeat(88), kid: "c2-" + "0".repeat(16) }).status, 422);
  assert.equal(gravar({ ...ev0, seq: pr.seq + 1 }).status, 409);                                                       // cadeia mudou
  assert.equal(gravar(ev0, { assinatura: "" }).status, 422);
  assert.equal(Number(b.run("select count(*) from estudio_joana.aprovacoes_visuais where demanda = 'DV-050'")), 0);
  assert.equal(gravar(ev0).status, 201);                                                                               // o certo entra
});
