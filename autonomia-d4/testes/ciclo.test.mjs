// D4 · Entregas 2 e 3 (com o complemento de 20/12) — o ciclo Joana → D1 → D3 → Joana → D1 contra a Central do repositório
// (SQL oficial v5.10 + JANELA/2) com o ESTADO DO HML conferido pela Joana em 20/12 11h57 (apoio/20_estado_hml_20261220.sql),
// num PG16 descartável. Nenhum teste desbloqueia agente, muda política ou credencial: o D3 continua BLOQUEADO na Central.
// A Joana é o coordenador proximoPasso() (só lê o painel). A emissão imita ordem_emitir DEPOIS da assinatura; o acionamento imita
// central.ts/acionar (avaliar → acionar_checar → resultado), sem /fire. O D3 roda pela rotina DELE (disparo externo, como na T2-7):
// lê GET /pts/v1/ordens (op minhas, emissor d3-hml) e registra as fases (no real, pelo canal d3_direto, que chega à mesma op).
import { test } from "node:test";
import assert from "node:assert/strict";
import { execSync } from "node:child_process";
import { proximoPasso, textoDaOrdem, D1, D3 } from "../coordenacao/proximo-passo.mjs";
import { classificarFila } from "../fila/classificar.mjs";
import { entrega, parecer, AUTORIA_OK } from "./apoio/vinculo.mjs";

const PSQL = process.env.D4_PSQL, SEM = !PSQL && "sem banco (rode rodar.sh)";
const TSK = "TSK-20261213-DEV102";
let n = 0;
const banco = (db) => {
  const sql = (q) => execSync(`${PSQL} -d ${db} -At -q -v ON_ERROR_STOP=1 -f -`, { input: "set pts_hml.fixture_local = on;\n" + q, encoding: "utf8" }).trim();
  const js = (q) => JSON.parse(sql(q));
  const painel = () => js("select public.pts_central('painel', '{\"dias\":3}')");
  // 4ª missão: o próximo passo lê o histórico INTEIRO da tarefa (H-2) e exige o vínculo V-1..V-4 e a autoria V-6; a autenticidade
  // Ed25519 (V-5) é testada à parte (vinculo.test.mjs): aqui o modo de transição até o T3, com APROVADO só levando ao Renato (H-6)
  const historico = (t = TSK) => js(`select public.pts_central_d4('historico_tarefa', '{"tarefa":"${t}"}')`);
  const pp = (opc = {}) => proximoPasso(historico(), TSK, new Date(), { autoria: AUTORIA_OK, aceitarSemEd25519: true, ...opc });
  const textoDe = (codigo) => sql(`select texto from pts_hml.ordens where ordem_id = '${codigo}'`);
  const situacao = () => js("select public.pts_central_janela('situacao', '{}')");
  const novoId = () => "ORD-20261220-" + ("T" + String(++n).padStart(7, "0"));
  const p = (para, tipo, texto, validadeMin, id) => `jsonb_build_object('conferida', true, 'origem', 'joana_mcp', 'humano', 'joana', 'assinatura', '{}'::jsonb,
      'ord', jsonb_build_object('versao','ORD/1','ordem_id','${id}','emissor','joana','chave_id','j1','classe','hml_baixo_risco','para','${para}','tipo','${tipo}',
      'tarefa','${TSK}','texto',$t$${texto}$t$,'emitida_em',now(),'expira_em',now() + interval '${validadeMin} minutes'))`;
  // caminho de HOJE (MCP v15): pts_central('emitir') e, se acionar, central.ts/acionar
  const emitirHoje = (para, tipo, texto, validadeMin = 360) => { const id = novoId(); const r = js(`select public.pts_central('emitir', ${p(para, tipo, texto, validadeMin, id)})`); return { ...r, codigo: id }; };
  // caminho PROPOSTO (d4_central_seguro.sql): emitir_unico
  const emitirSeguro = (para, tipo, texto, validadeMin = 360) => { const id = novoId(); const r = js(`select public.pts_central_d4('emitir_unico', ${p(para, tipo, texto, validadeMin, id)})`); return { ...r, codigo: id }; };
  const acionar = (idOrdem, op = "acionar_checar", extra = {}) => {
    const av = js(`select public.pts_central_janela('avaliar', '{"id":${idOrdem}}')`);
    if (!av.pode) return { acionado: false, motivo: av.motivo, impedida: !!av.impedida };
    const g = op === "acionar_checar" ? js(`select public.pts_central('acionar_checar', '{"id":${idOrdem}}')`)
      : js(`select public.pts_central_d4('acionar_retomada', '${JSON.stringify({ id: idOrdem, quem: "joana", ...extra })}')`);
    if (!g.acionar) return { acionado: false, motivo: g.motivo, impedida: !!g.impedida };
    sql(`select public.pts_central('acionamento_resultado', '{"acionamento":${g.acionamento},"status_http":200,"resposta":"ok"}')`);
    return { acionado: true };
  };
  const minhas = (emissor) => js(`select public.pts_central('minhas', '{"emissor":"${emissor}"}')`).ordens;
  const fase = (codigo, emissor, f, det = null) => js(`select public.pts_central('fase', jsonb_build_object('codigo','${codigo}','emissor','${emissor}','fase','${f}','detalhe',$d$${det ?? ""}$d$,'sessao','s-teste'))`);
  const executa = (codigo, emissor, entrega) => { for (const f of ["recebida", "sessao_iniciada", "execucao"]) assert.equal(fase(codigo, emissor, f).status, 201); assert.equal(fase(codigo, emissor, "conclusao", entrega).status, 201); };
  const passarIntervalo = (min = 15) => sql(`update pts_hml.acionamentos_central set em = em - interval '${min} minutes'`);   // só com fixture_local (G-2)
  const abrirJanela = (agentes, escopo = null) => js(`select public.pts_central_janela('abrir', jsonb_build_object('versao','JANELA/2','ord',jsonb_build_object('ordem_id','${novoId()}'),
      'assinatura','{}'::jsonb,'humano','renato.couto','agentes','${JSON.stringify(agentes)}'::jsonb, 'escopo', ${escopo ? `'${JSON.stringify(escopo)}'::jsonb` : "null"},
      'teto24',(select jsonb_object_agg(k, (pts_hml._central_politica(k)->>'teto_24h')::int) from jsonb_object_keys('${JSON.stringify(agentes)}'::jsonb) k),'fim',now()+interval '4 hours'))`);
  // a Joana segue o proximoPasso pelo caminho PROPOSTO: emitir_unico e, se a Central puder acionar, aciona
  const joana = (corpo) => {
    const ps = pp({ saldos: situacao().saldos });
    if (ps.acao !== "emitir") return { p: ps };
    const o = emitirSeguro(ps.ordem.para, ps.ordem.tipo, textoDaOrdem(ps, corpo));
    assert.equal(o.status, 201, JSON.stringify(o));
    return { p: ps, o, ac: o.acionar ? acionar(o.id) : { acionado: false, motivo: o.sem_acionamento } };
  };
  const md5Historico = () => sql(`select md5(coalesce((select string_agg(a.id || a.fase || coalesce(a.detalhe,'') || a.hash, '|' order by a.id) from pts_hml.ordem_atividade a), ''))`);
  return { sql, js, painel, historico, pp, textoDe, situacao, emitirHoje, emitirSeguro, acionar, minhas, fase, executa, passarIntervalo, abrirJanela, joana, md5Historico };
};

test("C-1 COMO ESTÁ HOJE (MCP v15 + HML 20/12): ordem ao D3 vira impedimento na hora e some da lista que o D3 lê", { skip: SEM }, () => {
  const b = banco("c_atual");
  assert.equal(b.abrirJanela({ [D1]: 4 }).status, 201);
  const o1 = b.emitirHoje(D1, "executar", "[finalidade: execucao] x"); assert.equal(b.acionar(o1.id).acionado, true);
  b.executa(o1.codigo, "dev1-claude", "ENTREGA: commit abc123");
  const nov = b.js(`select public.pts_hml_joana('novidades', '{}')`);
  assert.equal(nov.itens.filter((i) => /abc123/.test(i.texto || "")).length, 0, "L-2: a conclusão da ordem não chega em pts_novidades");
  const o2 = b.emitirHoje(D3, "auditar", "[finalidade: auditoria-1] auditar");
  assert.equal(o2.acionar, true, "o caminho de hoje tenta acionar o D3");
  const ac = b.acionar(o2.id);   // = o que ordem_emitir faz (avaliar da JANELA/2 via ligarJanela)
  assert.equal(ac.impedida, true, "D3 bloqueado (intencional) → avaliar registra impedimento na hora");
  assert.equal(b.sql(`select estado from pts_hml.ordens where ordem_id = '${o2.codigo}'`), "impedida");
  assert.equal(b.minhas("d3-hml").some((x) => x.codigo === o2.codigo), false, "L-3: GET /pts/v1/ordens do D3 não lista ordem impedida: o D3 nunca a vê");
  assert.equal(b.sql(`select (expira_em > now())::text from pts_hml.emissores where id = 'd3-hml'`), "true", "credencial do D3 válida (31/12)");
});

test("C-2 CICLO COMPLETO Joana → D1 → D3 → Joana → D1 → D3 → aprovado, SEM desbloquear o D3", { skip: SEM }, () => {
  const b = banco("c_completo");
  const pol = b.sql(`select pts_hml._central_politica('desenvolvedor-3')::text`);
  assert.equal(b.abrirJanela({ [D1]: 4 }).status, 201, "janela só do D1 (o D3 não entra: bloqueado)");
  const visto = [];
  let s = b.joana("executar"); visto.push(s.p.etapa); assert.equal(s.ac.acionado, true);
  b.executa(s.o.codigo, "dev1-claude", entrega("v1"));
  s = b.joana("auditar"); visto.push(s.p.etapa);
  assert.equal(s.o.acionar, false); assert.match(s.ac.motivo, /bloqueado na Central por decisão/);
  assert.equal(b.sql(`select estado from pts_hml.ordens where ordem_id = '${s.o.codigo}'`), "pendente", "sem impedimento");
  assert.ok(b.minhas("d3-hml").some((x) => x.codigo === s.o.codigo), "a rotina do D3 encontra a ordem em GET /pts/v1/ordens");
  assert.match(classificarFila(b.painel(), new Date(), { saldos: b.situacao().saldos }).itens.find((i) => i.codigo === s.o.codigo).aguarda[0], /rotina do próprio agente/);
  b.executa(s.o.codigo, "d3-hml", parecer("CORRIGIR", s.o.codigo, b.textoDe(s.o.codigo), { resto: "achado A1" }));          // rotina do D3 disparada fora da Central
  b.passarIntervalo();
  s = b.joana("corrigir A1"); visto.push(s.p.etapa); assert.equal(s.ac.acionado, true, JSON.stringify(s.ac));
  b.executa(s.o.codigo, "dev1-claude", entrega("v2", "v2 corrige A1; pede nova revisão"));
  s = b.joana("auditar de novo"); visto.push(s.p.etapa); assert.equal(s.p.rodada, 2);
  b.executa(s.o.codigo, "d3-hml", parecer("APROVADO", s.o.codigo, b.textoDe(s.o.codigo)));
  const fim = b.pp(); visto.push(fim.etapa); assert.equal(fim.consequencia_automatica, false, "H-6");
  assert.deepEqual(visto, ["1-emitir-d1", "3-encaminhar-d3", "5-devolver-d1", "3-encaminhar-d3", "fim-aprovado"]);
  assert.equal(b.sql(`select count(*) from pts_hml.ordens where estado in ('pendente','acionada','impedida')`), "0", "nada esquecido na fila");
  assert.equal(b.sql(`select count(*) from pts_hml.acionamentos_central where agente = 'desenvolvedor-3'`), "0", "a Central NUNCA acionou o D3");
  assert.equal(b.sql(`select pts_hml._central_politica('desenvolvedor-3')::text`), pol, "política do D3 intacta");
});

test("C-3 RETOMADA automática: acionada sem sessão → 1 reacionamento → impedimento + decisão; 'reabrir' devolve, histórico preservado", { skip: SEM }, () => {
  const b = banco("c_ret");
  b.abrirJanela({ [D1]: 4 });
  const s = b.joana("executar"); assert.equal(s.ac.acionado, true);
  b.sql(`update pts_hml.ordens set atualizada_em = now() - interval '25 minutes' where ordem_id = '${s.o.codigo}'`);
  assert.equal(b.js(`select pts_hml.central_ciclo()`).reacionar, 1);
  assert.equal(b.pp().acao, "aguardar", "em retomada: a Joana não emite outra");
  assert.equal(b.js(`select public.pts_central('acionar_checar', '{"id":${s.o.id},"reacionamento":"true"}')`).acionar, true);
  b.sql(`select public.pts_central_v57('reacionado', '{"id":${s.o.id}}'); update pts_hml.ordens set atualizada_em = now() - interval '25 minutes' where ordem_id = '${s.o.codigo}'`);
  assert.equal(b.js(`select pts_hml.central_ciclo()`).impedidas, 1);
  assert.equal(b.pp().acao, "resolver_impedimento");
  const n0 = Number(b.sql(`select count(*) from pts_hml.ordem_atividade`));
  const r = b.js(`select public.pts_central('emitir', jsonb_build_object('conferida',true,'origem','joana_mcp','humano','joana','assinatura','{}'::jsonb,'ord',
    jsonb_build_object('versao','ORD/1','ordem_id','ORD-20261220-REABRIR1','emissor','joana','chave_id','j1','classe','reabrir','referencia','${s.o.codigo}','tarefa','${TSK}','texto','canal corrigido','emitida_em',now(),'expira_em',now()+interval '1 day')))`);
  assert.equal(r.status, 201); assert.equal(b.pp().etapa, "2-aguardar-d1");
  assert.ok(Number(b.sql(`select count(*) from pts_hml.ordem_atividade`)) > n0, "só acrescentou ao histórico");
});

test("C-4 RETOMADA SEGURA das ordens emitidas ANTES da janela (prioridade 1)", { skip: SEM }, () => {
  const b = banco("c_pre");
  // antes da janela: válida, vencida, duplicada, superada, de agente bloqueado e outra com validade curta
  const ok1 = b.emitirHoje(D1, "executar", "[finalidade: execucao] antes da janela");
  b.acionar(ok1.id);                                                     // sem janela: não registra nada, fica pendente
  const venc = b.emitirHoje(D1, "revisar", "[finalidade: revisao] antiga", -10);
  const dupA = b.emitirHoje(D1, "informar", "[finalidade: aviso] 1"), dupB = b.emitirHoje(D1, "informar", "[finalidade: aviso] 2");
  const sup = b.emitirHoje(D1, "auditar", "[finalidade: conferencia] v1"), supB = b.emitirHoje(D1, "auditar", "[finalidade: conferencia] v2");
  b.executa(supB.codigo, "dev1-claude", "feito");
  const d3 = b.emitirHoje(D3, "auditar", "[finalidade: auditoria-1] a");
  const curta = b.emitirHoje(D1, "executar", "[finalidade: curta] c", 20);
  assert.equal(b.abrirJanela({ [D1]: 4 }).status, 201);
  assert.equal(b.sql(`select count(*) from pts_hml.ordens where reacionar`), "0", "a JANELA/2 não reenfileira nada (por desenho)");
  const cand = b.js(`select public.pts_central_d4('candidatos_retomada', '{}')`).candidatos;
  const porCod = Object.fromEntries(cand.map((c) => [c.codigo, c]));
  assert.equal(porCod[ok1.codigo].pode_retomar, true);
  assert.equal(porCod[dupB.codigo].pode_retomar, true); assert.equal(porCod[dupA.codigo], undefined, "duplicada não é candidata");
  assert.equal(porCod[venc.codigo], undefined, "vencida não é candidata"); assert.equal(porCod[sup.codigo], undefined, "superada não é candidata");
  assert.match(porCod[d3.codigo].motivo, /bloqueado/); assert.match(porCod[curta.codigo].motivo, /validade oficial insuficiente/);
  const h0 = b.md5Historico();
  // a retomada segura: só a válida anda; recusas NÃO viram impedimento
  for (const [o, esperado] of [[venc, /vencida/], [dupA, /duplicada/], [sup, /superada/], [d3, /bloqueado/], [curta, /validade oficial insuficiente/]]) {
    const r = b.js(`select public.pts_central_d4('acionar_retomada', '{"id":${o.id},"quem":"joana"}')`);
    assert.equal(r.acionar, false, JSON.stringify(r)); assert.match(r.motivo, esperado);
  }
  assert.equal(b.md5Historico(), h0, "recusas não escrevem nada no histórico");
  assert.equal(b.js(`select public.pts_central_d4('acionar_retomada', '{"id":${ok1.id},"quem":"outro"}')`).acionar, false, "só o emissor retoma (A-4: sem atalho)");
  assert.equal(b.acionar(ok1.id, "acionar_retomada").acionado, true);
  assert.equal(b.sql(`select estado from pts_hml.ordens where id = ${ok1.id}`), "acionada");
  assert.match(b.js(`select public.pts_central_d4('acionar_retomada', '{"id":${dupB.id},"quem":"joana"}')`).motivo, /intervalo|sessão em curso/, "uma de cada vez por agente");
  assert.match(b.js(`select public.pts_central_d4('acionar_retomada', '{"id":${ok1.id},"quem":"joana"}')`).motivo, /não está pendente/, "não aciona duas vezes");
  assert.equal(b.sql(`select count(*) from pts_hml.ordens where estado = 'impedida'`), "0");
});

test("C-5 VENCIMENTO: validade oficial × proposta de 48 h para o legado (prioridade 6)", { skip: SEM }, () => {
  const b = banco("c_ven");
  const velha = b.emitirHoje(D1, "executar", "[finalidade: execucao] antiga", -30);
  b.sql(`set session_replication_role = replica; insert into pts_hml.ordens (ordem_id, codigo, para, tarefa, tipo, texto, origem, humano, selo, estado, criada_em)
    values ('ORD-20261210-LEGADO01', 'ORD-20261210-LEGADO01', 'dev1-claude', '${TSK}', 'informar', 'legado', 'painel', 'renato.couto', '-', 'pendente', now() - interval '10 days')`);
  const f = Object.fromEntries(b.js(`select jsonb_agg(to_jsonb(x)) from pts_hml.d4_fila_classificada(now()) x`).map((x) => [x.codigo, x]));
  assert.equal(f[velha.codigo].categoria, "vencida"); assert.equal(f[velha.codigo].motivo, "validade oficial vencida");
  assert.equal(f["ORD-20261210-LEGADO01"].categoria, "sem_validade_legado"); assert.match(f["ORD-20261210-LEGADO01"].motivo, /PROPOSTO \(não oficial\)/);
  const js = classificarFila(b.js("select public.pts_central('painel', '{\"dias\":30}')"), new Date()).itens.find((i) => i.codigo === "ORD-20261210-LEGADO01");
  assert.equal(js.categoria, "sem_validade_legado"); assert.equal(js.proposta_vencida, true);
  b.abrirJanela({ [D1]: 4 });
  const p = b.pp(); assert.equal(p.acao, "emitir"); assert.match(p.motivo, /venceu/);
  const s = b.joana("executar de novo"); assert.equal(s.ac.acionado, true); assert.equal(b.pp().acao, "aguardar");
});

test("C-6 ORDENS SIMULTÂNEAS com finalidades diferentes na mesma tarefa (prioridade 2)", { skip: SEM }, () => {
  const b = banco("c_sim");
  b.abrirJanela({ [D1]: 4 });
  // hoje: duas ordens ao mesmo agente em sequência → a 2ª cai no intervalo mínimo e vira IMPEDIMENTO
  const h1 = b.emitirHoje(D1, "executar", "[finalidade: execucao] a"); assert.equal(b.acionar(h1.id).acionado, true);
  const h2 = b.emitirHoje(D1, "executar", "[finalidade: documentacao] b"); const ac2 = b.acionar(h2.id);
  assert.equal(ac2.impedida, true, "hoje: a 2ª finalidade simultânea vira impedimento 'intervalo'");
  // proposto: a 3ª entra 'adiada' (pendente, sem impedimento); a do D3 fica para a rotina dele; a repetida é recusada
  const s3 = b.emitirSeguro(D1, "revisar", "[finalidade: revisao-doc] c");
  assert.equal(s3.status, 201); assert.equal(s3.adiada, true); assert.equal(s3.acionar, false);
  const s4 = b.emitirSeguro(D3, "auditar", "[finalidade: auditoria-1] d"); assert.equal(s4.status, 201); assert.equal(s4.acionar, false);
  assert.equal(b.emitirSeguro(D1, "revisar", "[finalidade: revisao-doc] c de novo").status, 409, "mesma finalidade = duplicata");
  const fila = classificarFila(b.painel(), new Date(), { saldos: b.situacao().saldos });
  const cat = Object.fromEntries(fila.itens.map((i) => [i.codigo, i.categoria]));
  assert.deepEqual([cat[h1.codigo], cat[h2.codigo], cat[s3.codigo], cat[s4.codigo]], ["em_andamento", "impedida", "pendente_valida", "pendente_valida"]);
  // D1 termina a 1ª; depois do intervalo, a retomada segura aciona a adiada
  b.executa(h1.codigo, "dev1-claude", "ok"); b.passarIntervalo();
  assert.equal(b.acionar(s3.id, "acionar_retomada").acionado, true);
  assert.equal(b.sql(`select estado from pts_hml.ordens where id = ${s3.id}`), "acionada");
});

test("C-7 SUPERADA × AINDA NECESSÁRIA, com o histórico intacto (prioridade 4)", { skip: SEM }, () => {
  const b = banco("c_dup");
  const a1 = b.emitirHoje(D3, "auditar", "[finalidade: auditoria-1] v1");
  const doc = b.emitirHoje(D1, "executar", "[finalidade: documentacao] doc");
  const a1b = b.emitirHoje(D3, "auditar", "[finalidade: auditoria-1] v1 reenvio");
  b.executa(a1b.codigo, "d3-hml", "PARECER: APROVADO");
  const h0 = b.md5Historico(), o0 = b.sql(`select md5(string_agg(o::text, '|' order by id)) from pts_hml.ordens o`);
  const f = Object.fromEntries(b.js(`select jsonb_agg(to_jsonb(x)) from pts_hml.d4_fila_classificada(now()) x`).map((x) => [x.codigo, x]));
  assert.equal(f[a1.codigo].categoria, "superada"); assert.equal(f[a1.codigo].referencia, a1b.codigo);
  assert.equal(f[doc.codigo].categoria, "pendente_valida", "outra finalidade continua necessária");
  const j = classificarFila(b.painel(), new Date()).itens;
  assert.deepEqual(j.filter((i) => i.necessaria).map((i) => i.codigo), [doc.codigo]);
  assert.equal(b.md5Historico(), h0); assert.equal(b.sql(`select md5(string_agg(o::text, '|' order by id)) from pts_hml.ordens o`), o0, "nenhuma ordem alterada");
  assert.equal(b.sql(`select estado from pts_hml.ordens where ordem_id = '${a1.codigo}'`), "pendente", "a superada continua no banco como estava");
});
