// D4 · apoio comum dos testes de banco (4ª missão e correções finais v16): emitir pela proposta, pela rota crua, fases, janela.
import assert from "node:assert/strict";
import { execSync } from "node:child_process";
export const PSQL = process.env.D4_PSQL;
export const TSK = "TSK-20261213-DEV102";
let n = 0;
export const prefixo = { v: "Q" };
export const banco = (db) => {
  const run = (q, fx = true) => execSync(`${PSQL} -d ${db} -At -q -v ON_ERROR_STOP=1 -f -`, { input: (fx ? "set pts_hml.fixture_local = on;\n" : "") + q, encoding: "utf8", stdio: ["pipe", "pipe", "pipe"] }).trim();
  const js = (q, fx = true) => JSON.parse(run(q, fx));
  const tenta = (q, fx = false) => { try { return { ok: true, v: run(q, fx) }; } catch (e) { return { ok: false, erro: String(e.stderr || e.message) }; } };
  const id = () => "ORD-20261220-" + prefixo.v + String(++n).padStart(7, "0");
  const p = (para, tipo, texto, { emissor = "joana", origem = "joana_mcp", tarefa = TSK, oid = id(), classe = "hml_baixo_risco", referencia = null, rotina = null, conhecidas = null } = {}) => ({ oid, q: `jsonb_build_object('conferida', true, 'origem', '${origem}', 'humano', '${emissor}', 'assinatura', '{}'::jsonb,${rotina ? `'rotina','${rotina}',` : ""}${conhecidas ? `'conhecidas','${JSON.stringify(conhecidas)}'::jsonb,` : ""}
      'ord', jsonb_build_object('versao','ORD/1','ordem_id','${oid}','emissor','${emissor}','chave_id','j1','classe','${classe}','para','${para}','tipo','${tipo}',${referencia ? `'referencia','${referencia}',` : ""}
      'tarefa','${tarefa}','texto',$t$${texto}$t$,'emitida_em',now(),'expira_em',now() + interval '6 hours'))` });
  const emitirUnico = (para, tipo, texto, o = {}) => { const x = p(para, tipo, texto, o); return { ...js(`select public.pts_central_d4('emitir_unico', ${x.q})`, o.fx ?? true), codigo: x.oid }; };
  const emitirCru = (para, tipo, texto, o = {}) => { const x = p(para, tipo, texto, o); const r = tenta(`${o.antes ?? ""}select public.pts_central('emitir', ${x.q})`); return r.ok ? { ...JSON.parse(r.v), codigo: x.oid } : { status: "recusada", erro: r.erro }; };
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
