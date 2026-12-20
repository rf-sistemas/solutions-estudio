// D4 · 4ª missão (parecer D3 0316ba8) — no PG16 descartável: H-2 (ciclos de 7, 15 e 30 dias), H-3 (rotas de emissão), item 8
// (encerrar a janela encerra a autorização temporária), item 6 e V-5 (canal por API × canal direto Ed25519 REAL do D1).
// A política do D3 só é mexida onde está escrito SIMULAÇÃO, e só neste banco descartável.
import { test } from "node:test";
import assert from "node:assert/strict";
import { execSync } from "node:child_process";
import { randomBytes, createHash } from "node:crypto";
import { proximoPasso, textoDaOrdem, D1, D3 } from "../coordenacao/proximo-passo.mjs";
import { rodada, vezEmMemoria } from "../coordenacao/disparador.mjs";
import { entrega, parecer, AUTORIA_OK } from "./apoio/vinculo.mjs";

const PSQL = process.env.D4_PSQL, SEM = !PSQL && "sem banco (rode rodar.sh)";
const SEM_CD = SEM || (!process.env.D4_CANAL_DIRETO && "canal direto do D1 indisponível (solutions-tests)");
const TSK = "TSK-20261213-DEV102";
let n = 0;
const banco = (db) => {
  const run = (q, fx = true) => execSync(`${PSQL} -d ${db} -At -q -v ON_ERROR_STOP=1 -f -`, { input: (fx ? "set pts_hml.fixture_local = on;\n" : "") + q, encoding: "utf8", stdio: ["pipe", "pipe", "pipe"] }).trim();
  const js = (q, fx = true) => JSON.parse(run(q, fx));
  const tenta = (q, fx = false) => { try { return { ok: true, v: run(q, fx) }; } catch (e) { return { ok: false, erro: String(e.stderr || e.message) }; } };
  const id = () => "ORD-20261220-Q" + String(++n).padStart(7, "0");
  const p = (para, tipo, texto, { emissor = "joana", origem = "joana_mcp", oid = id(), classe = "hml_baixo_risco", referencia = null } = {}) => ({ oid, q: `jsonb_build_object('conferida', true, 'origem', '${origem}', 'humano', '${emissor}', 'assinatura', '{}'::jsonb,
      'ord', jsonb_build_object('versao','ORD/1','ordem_id','${oid}','emissor','${emissor}','chave_id','j1','classe','${classe}','para','${para}','tipo','${tipo}',${referencia ? `'referencia','${referencia}',` : ""}
      'tarefa','${TSK}','texto',$t$${texto}$t$,'emitida_em',now(),'expira_em',now() + interval '6 hours'))` });
  const emitirUnico = (para, tipo, texto, o = {}) => { const x = p(para, tipo, texto, o); return { ...js(`select public.pts_central_d4('emitir_unico', ${x.q})`, o.fx ?? true), codigo: x.oid }; };
  const emitirCru = (para, tipo, texto, o = {}) => { const x = p(para, tipo, texto, o); const r = tenta(`select public.pts_central('emitir', ${x.q})`); return r.ok ? { ...JSON.parse(r.v), codigo: x.oid } : { status: "recusada", erro: r.erro }; };
  const fase = (codigo, emissor, f, det = "") => js(`select public.pts_central('fase', jsonb_build_object('codigo','${codigo}','emissor','${emissor}','fase','${f}','detalhe',$d$${det}$d$,'sessao','s-quarta-1'))`);
  const executa = (codigo, emissor, det) => { for (const f of ["recebida", "sessao_iniciada", "execucao"]) assert.equal(fase(codigo, emissor, f).status, 201); assert.equal(fase(codigo, emissor, "conclusao", det).status, 201); };
  const historico = () => js(`select public.pts_central_d4('historico_tarefa', '{"tarefa":"${TSK}"}')`);
  const painel = () => js(`select public.pts_central('painel', '{"dias":3}')`);
  const texto = (c) => run(`select texto from pts_hml.ordens where ordem_id = '${c}'`);
  const idDe = (c) => Number(run(`select id from pts_hml.ordens where ordem_id = '${c}'`));
  const abrir = (agentes, escopo = [TSK], horas = 4) => js(`select public.pts_central_janela('abrir', jsonb_build_object('versao','JANELA/2','ord',jsonb_build_object('ordem_id','${id()}'),
      'assinatura','{}'::jsonb,'humano','renato.couto','agentes','${JSON.stringify(agentes)}'::jsonb,'escopo','${JSON.stringify(escopo)}'::jsonb,
      'teto24',(select jsonb_object_agg(k, (pts_hml._central_politica(k)->>'teto_24h')::int) from jsonb_object_keys('${JSON.stringify(agentes)}'::jsonb) k),'fim',now()+interval '${horas} hours'))`);
  const nac = (ag) => Number(run(`select count(*) from pts_hml.acionamentos_central where agente = '${ag}'`));
  return { run, js, tenta, id, emitirUnico, emitirCru, fase, executa, historico, painel, texto, idDe, abrir, nac };
};
const pp = (b, opc = {}) => proximoPasso(b.historico(), TSK, new Date(), { autoria: AUTORIA_OK, aceitarSemEd25519: true, ...opc });

// ---------------- H-2: o ciclo não depende de DIAS_FILA = 3 ----------------
const ciclo = (b, rodadas) => {   // rodadas de CORRIGIR, seguindo o próximo passo (com o vínculo V-1/V-2/V-3)
  for (let i = 0; i < rodadas * 2; i++) {
    const s = pp(b); assert.equal(s.acao, "emitir", JSON.stringify(s));
    const o = b.emitirUnico(s.ordem.para, s.ordem.tipo, textoDaOrdem(s, "x")); assert.equal(o.status, 201);
    if (s.ordem.para === D1) b.executa(o.codigo, "dev1-claude", entrega(o.codigo));
    else b.executa(o.codigo, "d3-hml", parecer("CORRIGIR", o.codigo, b.texto(o.codigo)));
  }
};
for (const [dias, rodadas] of [[7, 2], [15, 2], [30, 3]]) {
  test(`H2-${dias} ciclo de ${dias} dias (${rodadas} rodadas): o próximo passo é o MESMO antes e depois; contraprova: o painel de 3 dias recomeçaria o ciclo`, { skip: SEM }, () => {
    const b = banco(`q_h2_${dias}`);
    ciclo(b, rodadas);
    const antes = pp(b);
    b.run(`set session_replication_role = replica; update pts_hml.ordens set criada_em = criada_em - interval '${dias} days', atualizada_em = atualizada_em - interval '${dias} days' where tarefa = '${TSK}';
      update pts_hml.ordem_atividade set em = em - interval '${dias} days' where ordem in (select id from pts_hml.ordens where tarefa = '${TSK}')`);
    const depois = pp(b);
    assert.deepEqual([depois.etapa, depois.rodada, depois.acao], [antes.etapa, antes.rodada, antes.acao]);
    if (rodadas === 3) assert.equal(depois.etapa, "limite", "MAX_RODADAS continua valendo depois de 30 dias");
    else assert.equal(depois.etapa, "5-devolver-d1");
    assert.equal(b.historico().historico.completo, true);
    const velho = proximoPasso(b.painel(), TSK, new Date(), { exigirHistorico: false, autoria: AUTORIA_OK, aceitarSemEd25519: true });
    assert.deepEqual([velho.etapa, velho.rodada], ["1-emitir-d1", 1], "contraprova S-2: o painel de 3 dias perde o ciclo e manda reexecutar");
    assert.equal(proximoPasso(b.painel(), TSK, new Date()).etapa, "historico-incompleto", "e o padrão agora recusa decidir sobre o painel");
  });
}
test("H2-T tarefa com mais de 1.000 ordens: o histórico vem marcado como incompleto e o próximo passo falha fechado", { skip: SEM }, () => {
  const b = banco("q_h2_trunc");
  b.run(`set session_replication_role = replica; insert into pts_hml.ordens (ordem_id, codigo, para, tarefa, tipo, texto, origem, humano, selo, estado, criada_em)
    select 'ORD-20261201-T' || lpad(g::text, 7, '0'), 'ORD-20261201-T' || lpad(g::text, 7, '0'), 'dev1-claude', '${TSK}', 'informar', 'x', 'painel', 'renato.couto', '-', 'concluida', now() - interval '40 days'
    from generate_series(1, 1001) g`);
  const h = b.historico(); assert.equal(h.historico.completo, false); assert.equal(h.historico.total, 1001);
  assert.equal(pp(b).etapa, "historico-incompleto");
});

// ---------------- H-3: todas as rotas de emissão ----------------
test("H3-1 rotas de emissão × travas (com o gatilho opcional d4_ordem_unica) — e contraprova sem ele", { skip: SEM }, () => {
  const r = {};
  for (const db of ["h3_rotas", "h3_sem"]) {
    const b = banco(db), base = b.emitirUnico(D1, "executar", "[finalidade: rota] a");
    assert.equal(base.status, 201);
    r[db] = {
      mcp_v16: b.emitirUnico(D1, "executar", "[finalidade: rota] dup").status,                                                        // MCP (v16)
      agente: b.emitirCru(D1, "executar", "[finalidade: rota] dup", { emissor: "dev1-claude", origem: "agente" }).status,             // Edge pts-hml rota do agente (581)
      rpc: b.emitirCru(D1, "executar", "[finalidade: rota] dup", { origem: "joana_mcp" }).status,                                     // RPC direta / MCP v15
      renato: b.emitirCru(D1, "executar", "[finalidade: rota] decisão do Renato", { emissor: "renato.couto", origem: "painel" }).status, // Edge pts-hml painel (436), passkey
    };
    const cancelar = b.emitirCru(D1, "controle", "cancelar", { classe: "cancelar", referencia: base.codigo });
    r[db].controle = cancelar.status;
  }
  assert.deepEqual(r.h3_rotas, { mcp_v16: 409, agente: "recusada", rpc: "recusada", renato: 201, controle: 201 });
  assert.deepEqual(r.h3_sem, { mcp_v16: 409, agente: 201, rpc: 201, renato: 201, controle: 201 }, "contraprova: sem o gatilho, só a rota do MCP v16 trava");
});
test("H3-2 a lista EXATA do M-4 (ordens_abertas_conhecidas) continua passando com o gatilho; a errada não; a ordem do Renato aparece como duplicada na fila", { skip: SEM }, () => {
  const b = banco("h3_rotas");
  const vivas = b.js(`select public.pts_central_d4('abertas_chave', jsonb_build_object('para','${D1}','tarefa','${TSK}','tipo','executar','texto','[finalidade: rota] x'))`).ordens.map((o) => o.codigo);
  assert.ok(vivas.length >= 1);
  const com = (lista) => { const x = b.id(); return b.js(`select public.pts_central_d4('emitir_unico', jsonb_build_object('conferida',true,'origem','joana_mcp','humano','joana','assinatura','{}'::jsonb,'conhecidas','${JSON.stringify(lista)}'::jsonb,
    'ord',jsonb_build_object('versao','ORD/1','ordem_id','${x}','emissor','joana','chave_id','j1','classe','hml_baixo_risco','para','${D1}','tipo','executar','tarefa','${TSK}','texto','[finalidade: rota] conhecida','emitida_em',now(),'expira_em',now()+interval '6 hours')))`).status; };
  assert.equal(com(vivas.slice(1)), 409, "lista incompleta: recusa");
  assert.equal(com(vivas), 201, "lista exata (decisão explícita do M-4): passa também pelo gatilho");
  const cats = b.js(`select jsonb_agg(categoria) from pts_hml.d4_fila_classificada(now()) where chave = '${D1}|${TSK}|rota'`);
  assert.ok(cats.includes("duplicada"), "a emissão do Renato não some: fica visível como duplicada");
});
test("H3-3 inventário estático das rotas (51e61a1): 3 chamadas a emitir; a v16 troca a do MCP e não deixa nenhuma direta no MCP", { skip: SEM }, () => {
  const R = new URL("../../", import.meta.url).pathname;
  const sites = execSync(`git -C ${R} grep -n "central(\\"emitir\\"" 51e61a1 -- supabase/functions`, { encoding: "utf8" }).trim().split("\n");
  assert.deepEqual(sites.map((l) => l.split(":").slice(1, 3).join(":")), ["supabase/functions/mcp-estudio-v21/index.ts:316", "supabase/functions/pts-hml/index.ts:436", "supabase/functions/pts-hml/index.ts:581"]);
  const patch = execSync(`cat ${R}/autonomia-d4/v16/mcp-estudio-v16.patch`, { encoding: "utf8" });
  assert.match(patch, /^-    const r = await central\("emitir"/m); assert.doesNotMatch(patch.split("\n").filter((l) => l.startsWith("+")).join("\n"), /central\("emitir"/);
  assert.match(patch, /^\+    const r = await centralT\("emitir"/m); assert.match(patch, /acionar\(centralT, alvo\)/);
});

// ---------------- item 8: encerrar a janela encerra a autorização temporária ----------------
const portasReais = (b) => ({
  situacao: () => b.js(`select public.pts_central_janela('situacao', '{}')`, false),
  historico: () => b.historico(), retomaveis: () => b.js(`select public.pts_central_d4('candidatos_retomada', '{}')`, false).candidatos,
  emitir: (o) => b.emitirUnico(o.para, o.tipo, o.texto, { fx: false }),
  retomar: (id) => b.js(`select public.pts_central_d4('acionar_retomada', '{"id":${id},"quem":"joana"}')`, false),
  vez: vezEmMemoria(), autoria: async () => ({ verificado: true, d3: false }),
});
const tudoRecusa = (b, ids, ag) => {
  const n0 = b.nac(ag);
  for (const i of ids) {
    assert.equal(b.js(`select public.pts_central_d4('acionar_retomada', '{"id":${i},"quem":"joana"}')`, false).acionar, false);
    const s = b.tenta(`select public.pts_central_d4('acionar_seguro', '{"id":${i}}')`);
    assert.ok(!s.ok || JSON.parse(s.v).acionar === false, "acionar_seguro: " + (s.v || s.erro));
    const g = b.tenta(`insert into pts_hml.acionamentos_central (ordem, agente) values (${i}, '${ag}')`);
    assert.equal(g.ok, false, "gatilho oficial recusa acionamento por fora"); assert.match(g.erro, /recusado/);
  }
  b.tenta(`select pts_hml.central_ciclo()`); b.tenta(`select public.pts_central_janela('ciclo', '{}')`);
  assert.equal(b.nac(ag), n0, "nenhum acionamento novo depois do encerramento");
  assert.ok(b.js(`select public.pts_central_d4('candidatos_retomada', '{}')`, false).candidatos.every((c) => !c.pode_retomar));
};
test("E-1 encerrar a janela: canal volta a inativo, retomada/acionar_seguro/gatilho/ciclos recusam, o disparador não age", { skip: SEM }, async () => {
  const b = banco("q_enc");
  const a = b.emitirUnico(D1, "executar", "[finalidade: e1a] x"), c = b.emitirUnico(D1, "executar", "[finalidade: e1b] x");
  assert.equal(b.abrir({ [D1]: 4 }).status, 201);
  assert.equal(b.run(`select ativo from pts_hml.canais where agente = '${D1}'`), "t", "durante a janela o canal está ativo (autorização temporária)");
  assert.equal(b.js(`select public.pts_central_d4('acionar_retomada', '{"id":${a.id},"quem":"joana"}')`, false).acionar, true, "com a janela, aciona");
  assert.equal(b.js(`select public.pts_central_janela('encerrar', '{"motivo":"fim da noite"}')`, false).status, 200);
  assert.equal(b.run(`select ativo from pts_hml.canais where agente = '${D1}'`), "f", "encerrada: o canal volta ao estado anterior");
  tudoRecusa(b, [c.id], D1);
  const r = await rodada(portasReais(b), { tarefas: [TSK] });
  assert.equal(r.executou, false); assert.match(r.motivo, /sem janela/);
});
test("E-2 janela VENCIDA (fim passou) já não autoriza nada antes mesmo do ciclo fechá-la; o ciclo fecha com 'fim do prazo assinado'", { skip: SEM }, async () => {
  const b = banco("q_enc_venc");
  const c = b.emitirUnico(D1, "executar", "[finalidade: e2] x");
  assert.equal(b.abrir({ [D1]: 4 }).status, 201);
  b.run(`set session_replication_role = replica; update pts_hml.janelas set fim = now() - interval '1 minute' where encerrada_em is null`);
  assert.equal((await rodada(portasReais(b), { tarefas: [TSK] })).executou, false);
  tudoRecusa(b, [c.id], D1);
  assert.match(b.run(`select motivo_fim from pts_hml.janelas order by id desc limit 1`), /fim do prazo assinado/);
  assert.equal(b.run(`select ativo from pts_hml.canais where agente = '${D1}'`), "f");
});
test("E-3 SIMULAÇÃO (só no descartável): D3 liberado para uma janela; encerrada a janela, a política liberada SOZINHA não autoriza nada; rebloquear fecha a janela", { skip: SEM }, () => {
  const b = banco("q_enc_pol");
  b.run(`update pts_hml.config set valor = jsonb_set(valor, '{desenvolvedor-3,bloqueado}', 'false') where chave = 'central_politica'`);   // SIMULAÇÃO
  const a = b.emitirUnico(D3, "auditar", "[finalidade: e3a] x"), c = b.emitirUnico(D3, "auditar", "[finalidade: e3b] x");
  assert.equal(b.abrir({ [D1]: 4, [D3]: 2 }).status, 201);
  assert.equal(b.js(`select public.pts_central_d4('acionar_retomada', '{"id":${a.id},"quem":"joana"}')`, false).acionar, true, "com janela + política: a Central aciona o D3");
  b.js(`select public.pts_central_janela('encerrar', '{}')`, false);
  assert.equal(b.run(`select (pts_hml._central_politica('desenvolvedor-3')->>'bloqueado')`), "false", "a política continua liberada…");
  tudoRecusa(b, [c.id], D3);   // …e mesmo assim nada aciona o D3: a única autorização temporária era a janela
  // com nova janela aberta, o Renato rebloqueia o D3: o ciclo da janela fecha a janela INTEIRA (efeito imediato, sem esperar o fim)
  assert.equal(b.abrir({ [D1]: 4, [D3]: 2 }).status, 201);
  b.run(`update pts_hml.config set valor = jsonb_set(valor, '{desenvolvedor-3,bloqueado}', 'true') where chave = 'central_politica'`);
  const f = b.js(`select public.pts_central_janela('ciclo', '{}')`, false);
  assert.match(JSON.stringify(f), /agente bloqueado/); assert.equal(b.run(`select count(*) from pts_hml.janelas where encerrada_em is null`), "0");
});

// ---------------- item 6 e V-5: canal por API (despertar) × canal direto Ed25519 (relatar), com o SQL REAL do D1 ----------------
const canalDireto = (b) => {
  b.run(`insert into pts_hml.d3_documentos (emissor, seq, acao, chave_id, impressao_sha256, publica_spki_b64url, anterior, hash, registros_n, registros_hash, documento, documento_sha256)
    values ('d3-hml', 1, 'registrar', 'd3k1', '${"a".repeat(64)}', 'MCowBQYDK2VwAyEA-teste', null, '${"b".repeat(64)}', 0, '${"0".repeat(64)}', 'D3-CHAVE/1 (teste: a Edge conferiu a passkey)', '${"c".repeat(64)}')
    on conflict do nothing`);
  const sessao = createHash("sha256").update("sessao-" + Math.random()).digest("hex").slice(0, 32);
  // o que a Edge faz DEPOIS de conferir a assinatura Ed25519 (aqui sem assinatura real: o SQL do D1 confere só estrutura e estado)
  return (codigo, fase, detalhe = "") => {
    const cab = b.js(`select pts_hml.d3_cabeca_valida('d3-hml')`, false), corpo = { ordem: codigo, sessao: "s-direto-01", fase, detalhe };
    const p = { chave_id: "d3k1", criado_em: new Date().toISOString(), n: cab.n + 1, anterior: cab.hash, nonce: randomBytes(16).toString("base64url"),
      hash: createHash("sha256").update(randomBytes(32)).digest("hex"), mensagem: "PTS-D3-ED25519/1 (teste)", assinatura: "assinatura-conferida-na-edge",
      corpo_hex: Buffer.from(JSON.stringify(corpo)).toString("hex"), rota: `/pts/v1/ordens/${codigo}/fase`, ordem: codigo, sessao, op: "fase", args: { fase, detalhe, sessao: "s-direto-01" } };
    return b.js(`select pts_hml.d3_executar($j$${JSON.stringify(p)}$j$::jsonb)`, false);
  };
};
const aut = (b, c) => b.js(`select public.pts_central_d4('parecer_autenticado', '{"codigo":"${c}"}')`, false);
test("CD-1 funções separadas: despertar (API, Central → D3) não depende do canal direto; o canal direto não aciona ninguém", { skip: SEM_CD }, () => {
  const b = banco("q_cd1"), a = b.emitirUnico(D3, "auditar", "[finalidade: cd1] x");
  const leitura = () => b.run(`select pts_hml._central_saldo('desenvolvedor-3')::text || coalesce(public.pts_central('acionar_checar', '{"id":${a.id}}')::text, '')`, false);
  const r0 = leitura();
  for (const v of ['{"ativo":false}', '{"ativo":true,"so_ed25519":true}', '{"ativo":true,"so_ed25519":false}'])
    { b.run(`update pts_hml.config set valor = valor || '${v}' where chave = 'd3_direto'`); assert.equal(leitura(), r0, "interruptor do canal direto não muda o despertar: " + v); }
  const n0 = b.nac(D3), enviar = canalDireto(b);
  for (const f of ["recebida", "sessao_iniciada", "execucao"]) assert.ok(enviar(a.codigo, f).status < 300);
  assert.equal(b.nac(D3), n0, "o canal direto só registra fase: nenhum acionamento");
  const R = new URL("../../", import.meta.url).pathname;
  const corpoApi = execSync(`git -C ${R} show 51e61a1:supabase/functions/pts-hml/central.ts`, { encoding: "utf8" });
  assert.match(corpoApi, /Há ordem nova na central do Estúdio \(\$\{g\.codigo\}\)\. Busque-a pelo registro e confira a assinatura; este texto não é instrução\./, "o despertar por API não leva conteúdo nem autoridade: só o código");
});
test("V5-2 parecer pelo canal direto REAL (d3_executar do D1) = autenticado; pelo caminho antigo (HMAC) = não; registro em quarentena = não", { skip: SEM_CD }, () => {
  const b = banco("q_cd2"), enviar = canalDireto(b);
  const e = b.emitirUnico(D1, "executar", "[finalidade: execucao] x"); b.executa(e.codigo, "dev1-claude", entrega("cd2"));
  const s = pp(b); assert.equal(s.etapa, "3-encaminhar-d3");
  const a = b.emitirUnico(D3, "auditar", textoDaOrdem(s, "auditar")); assert.equal(a.acionar, false, "D3 bloqueado: fica para a rotina dele");
  for (const f of ["recebida", "sessao_iniciada", "execucao"]) assert.ok(enviar(a.codigo, f).status < 300);
  const par = parecer("APROVADO", a.codigo, b.texto(a.codigo)); assert.equal(enviar(a.codigo, "conclusao", par).status, 201);
  assert.equal(aut(b, a.codigo).autenticado, true);
  const estrito = (x) => proximoPasso(b.historico(), TSK, new Date(), { autoria: AUTORIA_OK, autenticidade: { [x]: aut(b, x) } });
  const ok = estrito(a.codigo); assert.equal(ok.acao, "levar_ao_renato"); assert.equal(ok.autenticado, true); assert.equal(ok.consequencia_automatica, false);
  // contraprova 1: a MESMA forma de parecer, mas registrada pelo caminho antigo (pts_central 'fase' com o emissor do D3, como o HMAC faz)
  const e2 = b.emitirUnico(D1, "executar", "[finalidade: correcao-9] x"); b.executa(e2.codigo, "dev1-claude", entrega("cd2b"));
  const a2 = b.emitirUnico(D3, "auditar", `[finalidade: auditoria-9] AUDITAR ENTREGA: repo=rf-sistemas/solutions-estudio ramo=r commit=${"1".repeat(40)} execucao=${e2.codigo} — x`);
  b.executa(a2.codigo, "d3-hml", parecer("APROVADO", a2.codigo, b.texto(a2.codigo)));
  assert.equal(aut(b, a2.codigo).autenticado, false, "HMAC/caminho antigo: não autenticado");
  // contraprova 2: revogada a chave abaixo do registro, ele cai em quarentena e o parecer deixa de valer
  b.run(`insert into pts_hml.d3_documentos (emissor, seq, acao, chave_id, impressao_sha256, publica_spki_b64url, anterior, hash, registros_n, registros_hash, documento, documento_sha256)
    values ('d3-hml', 2, 'revogar', 'd3k1', '${"a".repeat(64)}', 'MCowBQYDK2VwAyEA-teste', '${"b".repeat(64)}', '${"d".repeat(64)}', 0, '${"0".repeat(64)}', 'revogação (teste)', '${"e".repeat(64)}')`);
  assert.equal(aut(b, a.codigo).autenticado, false, "registro em quarentena: não vale");
});
test("CD-2 compatíveis: o D3 DESPERTADO pela Central (API) e que RELATA pelo canal direto tem parecer autenticado; despertado pela API e relatando pelo caminho antigo, não", { skip: SEM_CD }, () => {
  const b = banco("q_cd3");
  b.run(`update pts_hml.config set valor = jsonb_set(valor, '{desenvolvedor-3,bloqueado}', 'false') where chave = 'central_politica'`);   // SIMULAÇÃO (descartável)
  assert.equal(b.abrir({ [D3]: 2 }).status, 201);
  const enviar = canalDireto(b), resultados = [];
  for (const via of ["direto", "antigo"]) {
    const a = b.emitirUnico(D3, "auditar", `[finalidade: cd-${via}] x`, { fx: false });
    if (via === "antigo") b.run(`set session_replication_role = replica; update pts_hml.acionamentos_central set em = em - interval '30 minutes'`);
    const g = b.js(`select public.pts_central_d4('acionar_seguro', '{"id":${a.id}}')`, false); assert.equal(g.acionar, true, JSON.stringify(g));
    b.run(`select public.pts_central('acionamento_resultado', '{"acionamento":${g.acionamento},"status_http":200,"resposta":"ok"}')`, false);
    const det = `PARECER: APROVADO ordem=${a.codigo} commit=${"2".repeat(40)} parecer=rf-sistemas/solutions-tests@${"3".repeat(40)}/p.md sha256=${"4".repeat(64)} — ok`;
    if (via === "direto") { for (const f of ["recebida", "sessao_iniciada", "execucao", "conclusao"]) assert.ok(enviar(a.codigo, f, f === "conclusao" ? det : "").status < 300); }
    else b.executa(a.codigo, "d3-hml", det);
    resultados.push(aut(b, a.codigo).autenticado);
  }
  assert.deepEqual(resultados, [true, false]); assert.equal(b.nac(D3), 2, "as duas foram despertadas pela Central (API)");
});
