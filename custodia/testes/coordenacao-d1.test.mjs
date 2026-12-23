// D1 · C-8 e C-9 (parecer D3 da coordenação 2ca9fc4) no laboratório da coordenação do D4, com o SQL do D1 por cima.
// Rodar por custodia/testes/rodar-coordenacao-d1.sh. Banco descartável, chaves de teste, sem rede.
import test from "node:test"; import assert from "node:assert/strict"; import path from "node:path"; import { pathToFileURL } from "node:url";
const R = path.resolve(path.dirname(new URL(import.meta.url).pathname), "../.."), imp = (p) => import(pathToFileURL(path.join(R, p)).href);
const { novo, item, D, sha, CHAVE_TESTE, assinarPasskey, outraChave } = await imp("coordenacao-d4/testes/lab.mjs"), { conferirTodas } = await imp("custodia/conferir.mjs");
const J = JSON.stringify, CH = { ...CHAVE_TESTE, desde: null };
const caso = (nome, f) => test(nome, async (t) => { const ab = []; t.after(async () => { for (const l of ab) await l.rot.fechar(); }); await f(async (o) => { const l = await novo(o); ab.push(l); return l; }); });
const admin = (l, q) => l.run(`set session_replication_role = replica; ${q}`);
const ate = async (l, itens, x) => { const c = await l.pronto(itens, x); await l.rodar(); await l.janela(c.prp); await l.rodar(); return c; };
const ev = async (l, em, por, t, dados) => JSON.parse(await l.run(`select pts_hml.registrar_evento('${em}','${t}',(select seq+1 from pts_hml.tarefas where id='${t}'),'${por}',now(),$j$${J(dados)}$j$::jsonb,null)`));
const listar = async (l) => l.rpc("pts_custodia", "listar", { emissor: "d3-hml" });
const conf = async (l) => { const d = await listar(l); return conferirTodas(CH, d.decisoes, null, d); };

caso("K-01 C-9: autorização COORDENA/1 válida é conferida com a chave do Renato, e a ordem que depende dela passa", async (novo) => {
  const l = await novo(), c = await ate(l), d = await listar(l), r = conferirTodas(CH, d.decisoes, null, d);
  assert.ok(d.autorizacoes.some((a) => a.proposta === c.prp)); assert.ok(d.ordens_coordenadas.some((o) => o.proposta === c.prp));
  assert.equal(r.integra, true, J(r.linhas)); assert.ok(r.autorizacoes.conferidas >= 1); });
caso("K-02 C-9: autorização apagada no banco → a ordem coordenada fica sem autorização e é acusada", async (novo) => {
  const l = await novo(), c = await ate(l); await admin(l, `delete from pts_hml.d4_co_assinaturas where proposta = '${c.prp}'`);
  const r = await conf(l); assert.equal(r.integra, false); assert.ok(r.autorizacoes.ordens_sem_autorizacao >= 1); assert.ok(r.linhas.some((x) => /ORDEM COORDENADA SEM AUTORIZAÇÃO VÁLIDA — proposta /.test(x.situacao) && x.situacao.includes(c.prp))); });
caso("K-03 C-9: assinatura trocada no banco por outra chave (ou corpo de outra proposta) → acusada", async (novo) => {
  const l = await novo(), c = await ate(l), d = await listar(l), a = d.autorizacoes.find((x) => x.proposta === c.prp);
  await admin(l, `update pts_hml.d4_co_assinaturas set assinatura = $j$${J(assinarPasskey(a.corpo, { chave: outraChave() }))}$j$::jsonb where proposta = '${c.prp}'`);
  const r = await conf(l); assert.equal(r.integra, false); assert.ok(r.linhas.some((x) => /AUTORIZAÇÃO COORDENA\/1 NÃO CUSTODIADA — assinatura inválida/.test(x.situacao)));
  const outra = conferirTodas(CH, [], null, { autorizacoes: [{ ...a, proposta: "PRP-20990101-00000000" }] }); assert.match(outra.linhas[0].situacao, /corpo é de outra proposta/); });
caso("K-04 C-8: os estados citam o FATO da Central (ordem, commit e parecer) e só andam com ele", async (novo) => {
  const l = await novo(), c = await ate(l), t = (await l.itens(c.prp))[0].tarefa;
  const antes = await ev(l, "d6-lab", D(6), t, { tipo: "estado", estado: "em_execucao" });
  assert.equal(antes.status, 422); assert.match(antes.erro, /^C-8: a ordem .* ainda não foi recebida/);
  await l.entrega(); await l.passar(15); await l.rodar(); await l.parecer(); await l.rodar();
  const passos = [];
  for (const [em, por, d] of [["d6-lab", D(6), { tipo: "estado", estado: "em_execucao" }], ["d6-lab", D(6), { tipo: "estado", estado: "executada" }], ["revisor-auto", "revisor-auto", { tipo: "estado", estado: "em_teste" }]]) passos.push((await ev(l, em, por, t, d)).status);
  assert.deepEqual(passos, [201, 201, 201]);
  const f = await l.run(`select coalesce(jsonb_agg(dados->'fato' order by seq), '[]')::text from pts_hml.eventos where tarefa='${t}' and tipo='estado' and dados ? 'fato'`);
  assert.match(f, /"ordem": ?"ORD-/); assert.match(f, /"commit": ?"[0-9a-f]{40}"/); assert.match(f, /"parecer": ?"ORD-/);
  const x = await l.run(`select pts_hml.conferir_cadeia('${t}')`); assert.match(x, /"cadeia_ok": ?true/); });
caso("K-05 C-8: o executor não pula para 'executada' sem ENTREGA, nem o revisor para 'em_teste' com parecer CORRIGIR", async (novo) => {
  const l = await novo(), c = await ate(l), t = (await l.itens(c.prp))[0].tarefa;
  const e = await ev(l, "d6-lab", D(6), t, { tipo: "estado", estado: "executada" }); assert.ok([403, 422].includes(e.status), J(e));
  await l.entrega(); await l.passar(15); await l.rodar(); await l.parecer("CORRIGIR"); await l.passar(15); await l.rodar();
  const r = await ev(l, "revisor-auto", "revisor-auto", t, { tipo: "estado", estado: "em_teste" }); assert.notEqual(r.status, 201, J(r)); });
