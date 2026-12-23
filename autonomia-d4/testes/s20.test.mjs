// D4 · S20-1 e S20-2 (parecer D3 98d7424). Cada correção tem a contraprova: o mesmo caso no banco de hoje (s20_hoje) mostra a falha.
import { test } from "node:test"; import assert from "node:assert/strict"; import { spawn, execFileSync } from "node:child_process";
import { proximoPasso, foraDoProjeto, D1, D3 } from "../coordenacao/proximo-passo.mjs";
import { tique } from "../coordenacao/laco.mjs";
import { sha40, sha64, AUTORIA_OK } from "./apoio/vinculo.mjs";
const [cmd, ...base] = process.env.D4_PSQL.split(" "), MOLDE = process.env.MOLDE || "s20_novo", SUF = process.env.SUFIXO || "";
const SOL = "TSK-20261222-S20SOL", IAP = "TSK-20261222-S20IAP", CLI = "TSK-20261222-S20CLI", EST = "rf-sistemas/solutions-estudio", RIAP = "rf-sistemas/ia-propria-solutions";
const arg = (d) => [...base, "-d", d, "-At", "-q", "-v", "ON_ERROR_STOP=1", "-f", "-"];
const sql = (d, q) => execFileSync(cmd, arg(d), { input: q, encoding: "utf8", stdio: ["pipe", "pipe", "pipe"] }).trim();
const ao_mesmo_tempo = (d, q) => new Promise((ok) => { const p = spawn(cmd, arg(d)); let o = "", e = ""; p.stdout.on("data", (x) => o += x); p.stderr.on("data", (x) => e += x); p.on("close", (c) => ok({ ok: c === 0, o: o.trim(), e })); p.stdin.end(q); });
let n = 0;
function banco(nome, molde = MOLDE) {
  const d = nome + SUF; sql("postgres", `drop database if exists ${d}`); sql("postgres", `create database ${d} template ${molde}`);
  const run = (q) => sql(d, "set pts_hml.fixture_local = on;\n" + q);
  const tenta = (q) => { try { return JSON.parse(run(q).split("\n").pop()); } catch (e) { return { status: "recusada", erro: String(e.stderr || e.message) }; } };
  const id = () => "ORD-20261222-" + String(++n).padStart(8, "0");
  const q = (o) => { const ord = { versao: "ORD/1", ordem_id: o.id, emissor: o.emissor ?? "joana", chave_id: "j1", classe: o.classe ?? "hml_baixo_risco", para: o.para ?? D1, tipo: o.tipo ?? "executar", tarefa: o.tarefa ?? SOL,
      texto: o.texto ?? "[finalidade: execucao] x", referencia: o.referencia, emitida_em: new Date().toISOString(), expira_em: new Date(Date.now() + (o.min ?? 300) * 6e4).toISOString() };
    const p = { conferida: true, origem: o.origem ?? "joana_mcp", humano: ord.emissor, assinatura: {}, conhecidas: o.conhecidas, ord };
    return `select public.${o.unico ? "pts_central_d4('emitir_unico'" : "pts_central('emitir'"}, $j$${JSON.stringify(p)}$j$::jsonb)`; };
  const emitir = (o = {}) => { const c = o.id ?? id(); return { ...tenta(q({ ...o, id: c })), codigo: c }; };
  const fase = (codigo, f, detalhe = "x", emissor = "dev1-claude") => tenta(`select public.pts_central('fase', $j$${JSON.stringify({ codigo, emissor, fase: f, detalhe, sessao: "s20" })}$j$::jsonb)`);
  const hist = (t) => tenta(`select public.pts_central_d4('historico_tarefa', '{"tarefa":"${t}"}')`);
  const estado = (c) => run(`select estado from pts_hml.ordens where ordem_id = '${c}'`);
  const vence = (c) => run(`update pts_hml.ordens set expira_em = now() - interval '1 minute' where ordem_id = '${c}'`);
  const ativas = (t = SOL) => Number(run(`select count(*) from pts_hml.d4_fila_classificada(now()) where tarefa = '${t}' and categoria in ('pendente_valida','em_andamento','duplicada','sem_validade_legado')`));
  return { d, run, tenta, id, q, emitir, fase, hist, estado, vence, ativas, passo: (t) => proximoPasso(hist(t), t, new Date(), { autoria: AUTORIA_OK, aceitarSemEd25519: true }) };
}
const L = (repo = EST, c = "a") => `ENTREGA: repo=${repo} ramo=claude/d1-x commit=${sha40(c)}`;
const PAR = (v, ordem, c = "a") => `PARECER: ${v} ordem=${ordem} commit=${sha40(c)} parecer=rf-sistemas/solutions-tests@${sha40("p")}/p.md sha256=${sha64("p")}`;

// ---------------- S20-1 ----------------
test("P1 entrega no repositório de outro projeto é recusada na Central; a ordem fica aberta e aceita a linha certa", () => {
  for (const [t, certo, errado] of [[SOL, EST, RIAP], [IAP, RIAP, EST]]) {
    const b = banco("t_p1"), o = b.emitir({ tarefa: t }); b.fase(o.codigo, "recebida");
    const r = b.fase(o.codigo, "conclusao", L(errado)); assert.equal(r.status, "recusada"); assert.match(r.erro, /ENTREGA RECUSADA \(S20-1\).*não é do projeto/);
    assert.equal(b.estado(o.codigo), "recebida"); assert.equal(b.run(`select count(*) from pts_hml.ordem_atividade where fase = 'conclusao'`), "0", "nada gravado");
    assert.equal(b.fase(o.codigo, "conclusao", L(certo)).status, 201); assert.equal(b.passo(t).etapa, "3-encaminhar-d3");
  }
});
test("P1' contraprova: hoje a mesma entrega é gravada na Central", () => { const b = banco("t_p1c", "s20_hoje"), o = b.emitir(); assert.equal(b.fase(o.codigo, "conclusao", L(RIAP)).status, 201); });
test("P2 variações da linha não escapam na Central: duas linhas, minúsculas, espaço, outra caixa do repositório, repositório de cliente", () => {
  const b = banco("t_p2"), o = b.emitir();
  for (const d of [L() + "\n" + L(RIAP), L(RIAP) + "\n" + L(), L(RIAP).toLowerCase(), L(RIAP).replace("ENTREGA:", "ENTREGA :"), L(RIAP).replace("repo=", "\n repo="), L(RIAP).replace(": repo", ":\u00a0repo"), L("RF-Sistemas/Solutions-Estudio"), L("rf-sistemas/contas-por-empresa"), L(EST + "-copia")])
    assert.equal(b.fase(o.codigo, "conclusao", d).status, "recusada", JSON.stringify(d));
  assert.equal(b.fase(o.codigo, "conclusao", "Feito.\n" + L()).status, 201);
});
test("P3 projeto sem repositório declarado (cliente) não entrega em lugar nenhum", () => {
  const b = banco("t_p3"), o = b.emitir({ tarefa: CLI });
  for (const r of [EST, RIAP, "rf-sistemas/contas-por-empresa"]) assert.match(b.fase(o.codigo, "conclusao", L(r)).erro, /projeto mr \(aceito: nenhum\)/);
});
test("P4 ordem de auditoria de entrega de outro projeto não entra na Central por nenhuma rota; a certa entra; texto comum não é julgado", () => {
  const b = banco("t_p4"), aud = (repo, x) => b.emitir({ para: D3, tipo: "auditar", texto: `[finalidade: auditoria-1] AUDITAR ${L(repo)} execucao=ORD-1`, ...x });
  for (const x of [{ origem: "painel", emissor: "renato.couto" }, { origem: "agente", emissor: "dev1-claude" }, { origem: "joana_mcp" }, { unico: true }]) assert.match(aud(RIAP, x).erro, /NÃO EMITIR \(S20-1\)/, JSON.stringify(x));
  assert.equal(aud(EST).status, 201);
  assert.equal(b.emitir({ texto: "[finalidade: outra] conclua com ENTREGA: repo=<dono/nome> ramo=<ramo> commit=<sha>" }).status, 201);
});
test("P5 o passo barra sozinho (sem os gatilhos e sem nada injetado) a entrega gravada antes da correção; o laço não emite nada", async () => {
  const b = banco("t_p5"); b.run("drop trigger d4_projeto_entrega on pts_hml.ordem_atividade; drop trigger d4_projeto_auditar on pts_hml.ordens");
  const o = b.emitir(); assert.equal(b.fase(o.codigo, "conclusao", L(RIAP)).status, 201);
  const p = b.passo(SOL); assert.deepEqual([p.etapa, p.acao], ["entrega-fora-do-projeto", "pedir_decisao"]); assert.match(p.motivo, /ia-propria-solutions não é do projeto sol/);
  const r = await tique({ historico: b.hist, situacao: () => ({}), retomaveis: () => [], autoria: () => AUTORIA_OK.x, emitir: () => assert.fail("emitiu"), retomar: () => assert.fail() }, [SOL], { aceitarSemEd25519: true });
  assert.equal(r.paraHumano[0].etapa, "entrega-fora-do-projeto"); assert.equal(r.feitos.length, 0);
});
test("P6 APROVADO do D3 sobre entrega de outro projeto não chega ao Renato como aprovado; CORRIGIR também vai à decisão", () => {
  for (const v of ["APROVADO", "CORRIGIR"]) {
    const b = banco("t_p6"); b.run("drop trigger d4_projeto_entrega on pts_hml.ordem_atividade; drop trigger d4_projeto_auditar on pts_hml.ordens");
    const o = b.emitir(); b.fase(o.codigo, "conclusao", L(RIAP));
    const a = b.emitir({ para: D3, tipo: "auditar", texto: `[finalidade: auditoria-1] AUDITAR ${L(RIAP)} execucao=${o.codigo} — ` });
    assert.equal(b.fase(a.codigo, "conclusao", PAR(v, a.codigo), "d3-hml").status, 201); assert.equal(b.passo(SOL).etapa, "entrega-fora-do-projeto");
  }
});
test("P7 falha fechada: histórico sem projeto (SQL antigo) ou com lista vazia leva à decisão; o certo segue", () => {
  const b = banco("t_p7", "s20_hoje"), o = b.emitir(); b.fase(o.codigo, "conclusao", L());
  const p = b.passo(SOL); assert.equal(p.acao, "pedir_decisao"); assert.match(p.motivo, /não traz o projeto/);
  assert.match(foraDoProjeto(EST, { projeto: "x", repositorios: [] }), /não tem repositório/); assert.equal(foraDoProjeto(EST, { projeto: "sol", repositorios: [EST] }), null);
  for (const h of [undefined, {}, { projeto: "sol" }, { projeto: "sol", repositorios: EST }]) assert.ok(foraDoProjeto(EST, h));
});
test("P8 dois projetos em paralelo: a recusa em um não mexe no outro", () => {
  const b = banco("t_p8"), s = b.emitir(), i = b.emitir({ tarefa: IAP }); assert.equal(b.fase(s.codigo, "conclusao", L(RIAP)).status, "recusada");
  assert.equal(b.fase(i.codigo, "conclusao", L(RIAP)).status, 201); assert.equal(b.passo(IAP).etapa, "3-encaminhar-d3"); assert.equal(b.passo(SOL).etapa, "2-aguardar-d1");
});

// ---------------- S20-2 ----------------
const ROTAS = { painel_renato: { origem: "painel", emissor: "renato.couto" }, painel: { origem: "painel" }, agente: { origem: "agente", emissor: "dev1-claude" }, mcp: { origem: "joana_mcp" }, mcp_unico: { unico: true } };
test("U1 toda combinação de rotas (5 × 5): a 2ª ordem da mesma chave é recusada e fica 1 ativa", () => {
  const b = banco("t_u1"); let k = 0;
  for (const [n1, a] of Object.entries(ROTAS)) for (const [n2, c] of Object.entries(ROTAS)) {
    const texto = `[finalidade: r${++k}] x`, chave = `${D1}|${SOL}|r${k}`;
    assert.equal(b.emitir({ ...a, texto }).status, 201, n1);
    const r = b.emitir({ ...c, texto }); assert.ok([409, "recusada"].includes(r.status), `${n1} → ${n2}: ${r.status}`); assert.match(r.erro, /NÃO EMITIR/);
    assert.equal(b.run(`select count(*) from pts_hml.d4_fila_classificada(now()) where chave = '${chave}'`), "1");
  }
});
test("U1' contraprova: hoje painel, agente e MCP direto criam a 2ª ordem ativa", () => {
  const b = banco("t_u1c", "s20_hoje"); for (const r of ["painel", "agente", "mcp"]) assert.equal(b.emitir(ROTAS[r]).status, 201); assert.equal(b.ativas(), 3);
});
test("U2 nem a lista de conhecidas (M-4) nem a marca da transação liberam a 2ª", () => {
  const b = banco("t_u2"), o = b.emitir();
  assert.equal(b.emitir({ unico: true, conhecidas: [o.codigo] }).status, 409);
  assert.equal(b.tenta(`set d4.conhecidas_ok = '${D1}|${SOL}|execucao'; ` + b.q({ id: b.id() })).status, "recusada"); assert.equal(b.ativas(), 1);
});
test("U2' contraprova: hoje a lista de conhecidas cria a 2ª ordem viva", () => { const b = banco("t_u2c", "s20_hoje"), o = b.emitir(); assert.equal(b.emitir({ unico: true, conhecidas: [o.codigo] }).status, 201); assert.equal(b.ativas(), 2); });
test("U3 40 emissões simultâneas por rotas misturadas: 1 ordem", async () => {
  const b = banco("t_u3"), rs = Object.values(ROTAS), qs = Array.from({ length: 40 }, (_, i) => b.q({ ...rs[i % 5], id: b.id() }));
  const r = await Promise.all(qs.map((q) => ao_mesmo_tempo(b.d, q)));
  assert.equal(r.filter((x) => x.ok && JSON.parse(x.o).status === 201).length, 1); assert.ok(r.every((x) => x.ok || /NÃO EMITIR/.test(x.e)), "nenhum outro erro (deadlock, conexão)");
  assert.equal(b.run("select count(*) from pts_hml.ordens where tarefa = '" + SOL + "'"), "1");
});
test("U4 vencida, concluída ou cancelada liberam a chave; outra finalidade, tarefa ou agente não conflita; impedida segura a chave", () => {
  const b = banco("t_u4"); let o = b.emitir(); b.vence(o.codigo); assert.equal((o = b.emitir()).status, 201);
  assert.equal(b.fase(o.codigo, "conclusao", L()).status, 201); assert.equal((o = b.emitir()).status, 201);
  assert.equal(b.emitir({ classe: "cancelar", referencia: o.codigo, texto: "trocar" }).status, 201); assert.equal((o = b.emitir()).status, 201);
  assert.equal(b.emitir({ texto: "[finalidade: outra] x" }).status, 201); assert.equal(b.emitir({ tarefa: IAP }).status, 201); assert.equal(b.emitir({ para: "desenvolvedor-2" }).status, 201);
  b.fase(o.codigo, "impedimento", "parado"); assert.equal(b.emitir().status, "recusada");
});
test("U5 reabrir: a impedida volta quando está sozinha; com outra ativa na chave, é recusada e nada muda", () => {
  const b = banco("t_u5"), a = b.emitir(); b.fase(a.codigo, "impedimento", "parado");
  const reabre = () => b.emitir({ classe: "reabrir", referencia: a.codigo, texto: "de novo" });
  assert.equal(reabre().status, 201); assert.equal(b.estado(a.codigo), "pendente"); b.fase(a.codigo, "impedimento", "parado de novo");
  b.run("alter table pts_hml.ordens disable trigger d4_ordem_unica"); const c = b.emitir(); b.run("alter table pts_hml.ordens enable trigger d4_ordem_unica"); assert.equal(c.status, 201);   // herança de antes da correção
  const r = reabre(); assert.equal(r.status, "recusada"); assert.match(r.erro, /NÃO REATIVAR/); assert.equal(b.estado(a.codigo), "impedida"); assert.equal(b.ativas(), 1);
  assert.equal(b.run("select count(*) from pts_hml.ordens where tipo = 'controle'"), "1", "a ordem de reabrir recusada não fica gravada");
});
test("U6 ordem vencida não volta à vida por fase do agente enquanto a nova está ativa; conclusão e impedimento dela não travam", () => {
  for (const f of ["recebida", "execucao"]) {
    const b = banco("t_u6"), a = b.emitir(); b.vence(a.codigo); const c = b.emitir(); assert.equal(c.status, 201);
    assert.match(b.fase(a.codigo, f).erro, /NÃO REATIVAR/); assert.equal(b.ativas(), 1);
    assert.equal(b.fase(c.codigo, "recebida").status, 201); assert.equal(b.fase(a.codigo, "impedimento", "venceu").status, 201); assert.equal(b.fase(c.codigo, "conclusao", L()).status, 201);
  }
});
test("U6' contraprova: hoje a vencida é recebida e ficam 2 ativas", () => { const b = banco("t_u6c", "s20_hoje"), a = b.emitir(); b.vence(a.codigo); b.emitir(); assert.equal(b.fase(a.codigo, "recebida").status, 201); assert.equal(b.ativas(), 2); });
test("U7 superada (chave já concluída por ordem posterior) não volta com outra ativa", () => {
  const b = banco("t_u7"), a = b.emitir(); b.run("alter table pts_hml.ordens disable trigger d4_ordem_unica"); const m = b.emitir(); b.run("alter table pts_hml.ordens enable trigger d4_ordem_unica");
  b.fase(m.codigo, "conclusao", L()); assert.equal(b.emitir().status, 201, "a superada não segura a chave"); assert.match(b.fase(a.codigo, "recebida").erro, /NÃO REATIVAR/); assert.equal(b.ativas(), 1);
});
test("U8 andamento normal intacto: emitida → acionada → recebida → execução → concluída, dentro da janela", () => {
  const b = banco("t_u8"), o = b.emitir();
  assert.equal(b.tenta(`select public.pts_central_janela('abrir', jsonb_build_object('versao','JANELA/2','ord',jsonb_build_object('ordem_id','${b.id()}'),'assinatura','{}'::jsonb,'humano','renato.couto','agentes','{"${D1}":2}'::jsonb,'escopo','["${SOL}"]'::jsonb,
    'teto24',jsonb_build_object('${D1}',(pts_hml._central_politica('${D1}')->>'teto_24h')::int),'fim',now()+interval '2 hours'))`).status, 201);
  assert.equal(b.tenta(`select public.pts_central('acionar_checar', '{"id":${o.id}}')`).acionar, true); assert.equal(b.estado(o.codigo), "acionada");
  for (const f of ["recebida", "sessao_iniciada", "execucao"]) assert.equal(b.fase(o.codigo, f).status, 201); assert.equal(b.fase(o.codigo, "conclusao", L()).status, 201); assert.equal(b.estado(o.codigo), "concluida");
});
test("U9 reabrir e emitir ao mesmo tempo: sobra 1 ativa", async () => {
  const b = banco("t_u9"), a = b.emitir(); b.fase(a.codigo, "impedimento", "parado"); b.run("alter table pts_hml.ordens disable trigger d4_ordem_unica");   // sem a trava do INSERT, só a do UPDATE decide
  const lenta = ao_mesmo_tempo(b.d, `begin; select pg_advisory_xact_lock(hashtext('d4-chave:${D1}|${SOL}|execucao')); ${b.q({ id: b.id() })}; select pg_sleep(1.2); commit;`);
  await new Promise((r) => setTimeout(r, 500)); const r = await ao_mesmo_tempo(b.d, b.q({ id: b.id(), classe: "reabrir", referencia: a.codigo, texto: "volta" }));
  assert.ok((await lenta).ok); assert.equal(r.ok, false); assert.match(r.e, /NÃO REATIVAR/); assert.equal(b.ativas(), 1);
});
