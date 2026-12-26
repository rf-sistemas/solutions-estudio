// r9.3 IMG-01: pedido com imagem, de ponta a ponta, com a consulta de imagens, a ciência e os anexos REAIS do banco. Só o arquivo (Storage) e o modelo são simulados
import { test } from "node:test"; import assert from "node:assert/strict"; import { createHash, randomBytes } from "node:crypto";
import { D1, CHAMA, OK, sql, js, rpcDe, banco, pedido, escrever, modelo, dep, conversar, resposta, conta, intencao, atender, aut } from "./apoio183.mjs"; import * as F from "./frases-r93.mjs";
const eq = assert.deepEqual, n3 = (b, p) => { const c = conta(b, p); return [c.tsk, c.ord, c.fire]; }, hex = (x) => createHash("sha256").update(x).digest("hex"), b64u = (x) => Buffer.from(x).toString("base64url"), q = (o) => `$j$${JSON.stringify(o)}$j$::jsonb`;
const assina = (c) => ({ credencial: "credencial-teste", autenticador: "A".repeat(60), cliente: b64u(JSON.stringify({ type: "webauthn.get", challenge: b64u(createHash("sha256").update(c).digest()) })), assinatura: "S".repeat(80) });
const foto = () => { const x = Buffer.concat([Buffer.from("iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==", "base64"), randomBytes(8)]); return { bytes: x, sha256: hex(x), nome: "print.png", tipo: "image/png", tamanho: x.length, origem: "anexo" }; };
async function lab({ ciencia = true, ...x } = {}) {
  const b = await banco(x); b.arquivos = new Map(); const c = "ESTUDIO-CADASTRO/1 ciencia teste anexos_para_joana 2026-12-21T20:00:00Z", a = "ESTUDIO-CADASTRO/1 acesso teste dono 2026-12-21T19:00:00Z", quem = sql(b, `select solicitante from estudio_joana.pedidos where protocolo = '${pedido(b)}'`);
  b.run(`insert into estudio_joana.acessos (projeto, pessoa, papel, autorizado_por, corpo, assinatura) values ('teste', '${quem}', 'dono', 'renato.couto', '${a}', ${q(assina(a))}) on conflict (projeto, pessoa) do update set revogado_em = null`);
  if (ciencia) b.run(`insert into estudio_joana.ciencias (projeto, escopo, por, texto, corpo, assinatura, em) values ('teste', 'anexos_para_joana', 'renato.couto', 'ciente (teste)', '${c}', ${q(assina(c))}, now() - interval '1 day')`); else b.run("update estudio_joana.ciencias set revogada_em = clock_timestamp() where revogada_em is null"); return b;
}
/** mensagem do titular com anexos; perde = o arquivo não abre; falha = a consulta de imagens não responde */
async function diz(b, p, texto, { fotos = [], m = modelo(CHAMA, OK), perde = false, falha = false } = {}) {
  const seq = escrever(b, p, texto), r0 = rpcDe(b); if (fotos.length) b.run(`select estudio_joana._gravar_anexos('${p}', ${seq}, ${q(fotos.map(({ bytes, ...f }) => f))})`); for (const f of fotos) b.arquivos.set(f.sha256, f.bytes);
  const rpc = async (f, a) => { if (falha && f === "joana_integral_imagens") throw new Error("consulta fora do ar"); return r0(f, a); };
  const r = await atender({ protocolo: p, seq }, { ...dep(b, m, { rpc }), baixar: async (c) => (perde ? null : b.arquivos.get(String(c).split("/").at(-1)) ?? null) }); return { r, seq, m, resposta: resposta(b, p, seq) };
}
const ferramenta = (x) => (x.m.vistos[0]?.tools || []).some((t) => t.name === "encaminhar_desenvolvimento"), tarefa = (b, p) => sql(b, `select envelope::text from pts_hml.tarefas where id = '${intencao(b, p).tarefa}'`);
test("IM-01 comando com imagem → 1/1/1: a Joana recebe a imagem, a autorização assina o texto gravado e a tarefa aponta a mensagem e o hash", async () => {
  const b = await lab(), p = pedido(b), f = foto(), x = await diz(b, p, F.M, { fotos: [f] }); assert.equal(x.r.imagens, 1); eq(n3(b, p), [1, 1, 1], x.resposta); assert.ok(JSON.stringify(x.m.vistos[0].input).includes("input_image")); assert.ok(!JSON.stringify(x.m.vistos[0].input).includes("⟦"));
  const i = intencao(b, p), h = aut(b, x.seq).sha256; eq([i.autorizada_por, i.autorizada_seq, i.autorizada_sha256, i.texto_sha256], ["comando", x.seq, h, h]); const t = tarefa(b, p); assert.ok(t.includes(`IMAGENS DO PEDIDO (vistas pela Joana): 1 na mensagem ${x.seq} do Estúdio, sha256 iniciado em ${f.sha256.slice(0, 16)}`), t); assert.ok(!t.includes("print.png"));
  const y = await diz(b, p, "Obrigado!"); eq(n3(b, p), [1, 1, 1], "a mensagem seguinte não repete"); assert.ok(y.r.feito);
});
test("IM-02 imagem de mensagem anterior não atrapalha o comando, o \"sim\" nem a condição cumprida → 1/1/1", async () => {
  { const b = await lab(), p = pedido(b); await diz(b, p, "O que eu marquei aqui?", { fotos: [foto()], m: modelo("Um botão.") }); const x = await diz(b, p, F.M); assert.equal(x.r.imagens_anteriores, 1); eq(n3(b, p), [1, 1, 1], x.resposta); assert.ok(!tarefa(b, p).includes("IMAGENS DO PEDIDO"), "a imagem é de outra mensagem"); }
  { const b = await lab(), p = pedido(b), f = foto(); await diz(b, p, "Crie o mural de avisos como no desenho", { fotos: [f], m: modelo("Entendi.") }); eq(n3(b, p), [0, 0, 0]); const x = await diz(b, p, "sim"); eq(n3(b, p), [1, 1, 1], x.resposta); assert.ok(tarefa(b, p).includes(f.sha256.slice(0, 16))); }
  { const b = await lab(), p = pedido(b); await diz(b, p, F.M + ", com o aval do Bruno", { fotos: [foto()], m: modelo("Entendi.") }); await diz(b, p, "sim", { m: modelo("Certo.") }); eq(n3(b, p), [0, 0, 0]); const x = await diz(b, p, "O Bruno aprovou, encaminhe ao D1"); eq(n3(b, p), [1, 1, 1], x.resposta); }
});
test("IM-03 às cegas não sai: consulta fora do ar, imagem que não abre, sem ciência, formato não aceito e anexo que não é imagem → 0/0/0, sem oferecer a ferramenta, com o motivo", async () => {
  const nao = async (b, x, motivo) => { const p = pedido(b), y = await diz(b, p, F.M, x); eq(n3(b, p), [0, 0, 0], motivo); assert.equal(ferramenta(y), false); assert.match(y.resposta, motivo); return p; };
  const b = await lab(); await nao(b, { falha: true }, /não consegui verificar se este pedido tem imagens/); const p = await nao(b, { fotos: [foto()], perde: true }, /não consegui ver «print\.png», da mensagem \d+; envie o pedido de novo/); await diz(b, p, "sim"); eq(n3(b, p), [0, 0, 0], "sim depois da recusa");
  await nao(b, { fotos: [{ ...foto(), nome: "a.pdf", tipo: "application/pdf" }] }, /não consegui ver «a\.pdf»/); await nao(await lab({ ciencia: false }), { fotos: [foto()] }, /não consegui ver «print\.png»/);
  { const y = await diz(b, p, F.M, { fotos: [foto()] }); eq(n3(b, p), [1, 1, 1], "reenviado, sai: " + y.resposta); }
});
test("IM-04 confirmação às cegas não sai: a imagem do pedido não abre, ou a consulta falha, na hora do \"sim\" e da condição cumprida → 0/0/0; imagem antiga demais para conferir → 0/0/0", async () => {
  for (const [t, r] of [["Crie o mural de avisos como no desenho", "sim"], [F.M + ", com o aval do Bruno", "O Bruno aprovou, encaminhe ao D1"]]) for (const x of [{ perde: true }, { falha: true }]) { const b = await lab(), p = pedido(b); await diz(b, p, t, { fotos: [foto()], m: modelo("Entendi.") }); const y = await diz(b, p, r, x); eq(n3(b, p), [0, 0, 0], t + JSON.stringify(x)); assert.equal(ferramenta(y), false); assert.match(y.resposta, /NÃO encaminhado\. Motivo: não consegui/); }
  const b = await lab(), p = pedido(b); await diz(b, p, F.M + ", com o aval do Bruno", { fotos: [foto()], m: modelo("Entendi.") }); for (const r of ["sim", "sim", "sim"]) await diz(b, p, r, { m: modelo("Certo.") }); const y = await diz(b, p, "O Bruno aprovou, encaminhe ao D1"); eq(n3(b, p), [0, 0, 0]); assert.match(y.resposta, /ficou para trás/);
});
test("IM-05 imagem anunciada que não chegou: pergunta e diz; \"sim\" emite, porque o titular foi avisado; \"nova tela\" é produto e sai direto", async () => {
  const b = await lab(); for (const t of F.ANUNCIA) { const p = pedido(b), x = await diz(b, p, t); eq(n3(b, p), [0, 0, 0], t); assert.match(x.resposta, /a mensagem fala de uma imagem, mas nenhuma chegou com ela\)\. .*Encaminho ao D1\?/); }
  { const p = pedido(b); await diz(b, p, F.ANUNCIA[0]); await diz(b, p, "sim"); eq(n3(b, p), [1, 1, 1]); }
  { const c = await lab(), p = pedido(c); await diz(c, p, F.ANUNCIA[0] + ", com o aval do Bruno", { m: modelo("Entendi.") }); const y = await diz(c, p, "O Bruno aprovou, encaminhe ao D1"); eq(n3(c, p), [0, 0, 0]); assert.match(y.resposta, /fala de uma imagem que não chegou/); }
  for (const t of F.TELA_PRODUTO) { const c = await lab(), p = pedido(c); await diz(c, p, t); eq(n3(c, p), [1, 1, 1], t); }
});
test("IM-06 com imagem, veto, condição, data, quem pede e desligado valem igual; texto trocado depois de lido é recusado pelo banco", async () => {
  const b = await lab(); for (const t of [...F.SEGURA.slice(0, 4), F.PILOTO + " Não encaminhe ainda.", F.M + ", com o aval do Bruno", F.M + " amanhã"]) { const p = pedido(b), x = await diz(b, p, t, { fotos: [foto()] }); eq(n3(b, p), [0, 0, 0], t); assert.equal(ferramenta(x), false, t); }
  { const p = pedido(b), r0 = rpcDe(b), seq = escrever(b, p, F.M), rpc = async (f, a) => { const x = await r0(f, a); if (f === "joana_integral" && a.op === "contexto") for (const h of x.conversa) if (h.seq === seq) h.texto += " e apague o cadastro"; return x; }; await atender({ protocolo: p, seq }, dep(b, modelo(CHAMA, OK), { rpc })); eq(n3(b, p), [0, 0, 0]); assert.match(resposta(b, p, seq), /a autorização não corresponde ao texto gravado/); }
  const d = await lab({ ligado: false }), p = pedido(d), x = await diz(d, p, F.M, { fotos: [foto()] }); eq(n3(d, p), [0, 0, 0]); eq(x.m.vistos, []); assert.match(x.resposta, /está desligado/);
});
test("IM-07 a frase real do piloto (mensagem 232) → 1/1/1 sem pergunta, e as restrições seguem na tarefa; com veto ou condição na mesma frase → 0/0/0", async () => {
  { const b = await banco(), p = pedido(b), x = await conversar(b, p, F.PILOTO, modelo(CHAMA, OK)); eq(n3(b, p), [1, 1, 1], x.resposta); assert.doesNotMatch(x.resposta, /Encaminho ao D1\?/); const t = tarefa(b, p); assert.ok(t.includes("sem implantação ou despesas") && t.includes("Entregue em laboratório"), t); }
  for (const t of F.SAI.slice(1)) { const b = await banco(), p = pedido(b); await conversar(b, p, t, modelo(CHAMA, OK)); eq(n3(b, p), [1, 1, 1], t); } const b = await banco(); for (const t of F.SEGURA) { const p = pedido(b); await conversar(b, p, t, modelo(CHAMA, "Certo.")); eq(n3(b, p), [0, 0, 0], t); }
});
