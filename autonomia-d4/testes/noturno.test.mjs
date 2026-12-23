// D4 · 3ª missão — autonomia noturna e recuperação, com o LAÇO da coordenação (coordenacao/laco.mjs) rodando contra a Central do
// repositório + estado do HML de 20/12 + travas do D4, num PG16 descartável. Os agentes são simulados pelas fases oficiais.
// N-1 usa uma AUTORIZAÇÃO ÚNICA SIMULADA (só neste banco descartável) para mostrar o D3 acionado pela Central sem o Renato a cada rodada.
import { test } from "node:test";
import assert from "node:assert/strict";
import { execSync } from "node:child_process";
import { entrega, parecer, AUTORIA_OK } from "./apoio/vinculo.mjs";

const PSQL = process.env.D4_PSQL, SEM = !PSQL && "sem banco (rode rodar.sh)";
const T1 = "TSK-20261213-DEV102", T2 = "TSK-20261220-NOITE2";
const LACO = new URL("../coordenacao/laco.mjs", import.meta.url).href;
let n = 0;
const banco = (db) => {
  const sql = (q) => execSync(`${PSQL} -d ${db} -At -q -v ON_ERROR_STOP=1 -f -`, { input: "set pts_hml.fixture_local = on;\n" + q, encoding: "utf8" }).trim();
  const js = (q) => JSON.parse(sql(q));
  sql(`set session_replication_role = replica; insert into pts_hml.tarefas (id, projeto, ambiente, emissor, corpo_sha256, envelope, estado, seq, executor, revisor, camada, processamento, peso)
    values ('${T2}', 'teste', 'homologacao', 'solutions-estudio', repeat('0', 64), '{}'::jsonb, 'criada', 0, 'dev1-claude', 'desenvolvedor-3', 'x', 'x', 1) on conflict (id) do nothing`);
  const acionarFim = (g) => { if (g?.acionar) sql(`select public.pts_central('acionamento_resultado', '{"acionamento":${g.acionamento},"status_http":200,"resposta":"ok"}')`); return { acionado: !!g?.acionar, motivo: g?.motivo }; };
  const avaliar = (id) => js(`select public.pts_central_janela('avaliar', '{"id":${id}}')`);
  // portas reais do laço (as mesmas que a v16 liga no MCP): painel, situação, retomáveis, emitir (emitir_unico + acionar), retomar (acionar_retomada)
  const portas = {
    painel: () => js(`select public.pts_central('painel', '{"dias":3}')`),
    historico: (t) => js(`select public.pts_central_d4('historico_tarefa', '{"tarefa":"${t}"}')`),   // H-2
    autoria: async (e) => AUTORIA_OK[e.commit],                                                       // V-6 (porta de teste)
    autenticidade: async (c) => js(`select public.pts_central_d4('parecer_autenticado', '{"codigo":"${c}"}')`),   // V-5 (sem canal direto aqui)
    situacao: () => js(`select public.pts_central_janela('situacao', '{}')`),
    retomaveis: () => js(`select public.pts_central_d4('candidatos_retomada', '{}')`).candidatos,
    emitir: (o) => { const id = "ORD-20261220-N" + String(++n).padStart(7, "0");
      const r = js(`select public.pts_central_d4('emitir_unico', jsonb_build_object('conferida',true,'origem','joana_mcp','humano','joana','assinatura','{}'::jsonb,'ord',jsonb_build_object('versao','ORD/1','ordem_id','${id}','emissor','joana','chave_id','j1','classe','hml_baixo_risco','para','${o.para}','tipo','${o.tipo}','tarefa','${o.tarefa}','texto',$t$${o.texto}$t$,'emitida_em',now(),'expira_em',now()+interval '6 hours')))`);
      if (r.status !== 201 || !r.acionar) return { ...r, codigo: id, acionamento: null };
      const av = avaliar(r.id); if (!av.pode) return { ...r, codigo: id, acionamento: { acionado: false, motivo: av.motivo } };
      return { ...r, codigo: id, acionamento: acionarFim(js(`select public.pts_central_d4('acionar_seguro', '{"id":${r.id}}')`)) }; },   // v16: centralComTravas
    retomar: (id) => { const av = avaliar(id); if (!av.pode) return { acionado: false, motivo: av.motivo };
      return acionarFim(js(`select public.pts_central_d4('acionar_retomada', '{"id":${id},"quem":"joana"}')`)); },
  };
  const fase = (codigo, emissor, f, det = "") => js(`select public.pts_central('fase', jsonb_build_object('codigo','${codigo}','emissor','${emissor}','fase','${f}','detalhe',$d$${det}$d$,'sessao','s-noite'))`);
  // agentes simulados: quem tem ordem ACIONADA (D1, ou D3 se a Central o aciona) trabalha; D3 bloqueado só trabalha se a rotina dele for disparada
  const pareceres = {};
  const agentes = ({ d3Externo = false } = {}) => {
    for (const o of js(`select coalesce(jsonb_agg(jsonb_build_object('codigo',ordem_id,'para',para,'tarefa',tarefa,'estado',estado,'texto',texto) order by id), '[]') from pts_hml.ordens where tipo <> 'controle' and estado in ('acionada','pendente')`)) {
      const d3 = o.para === "desenvolvedor-3";
      if (o.estado === "pendente" && !(d3 && d3Externo)) continue;
      const em = d3 ? "d3-hml" : "dev1-claude";
      for (const f of ["recebida", "sessao_iniciada", "execucao"]) fase(o.codigo, em, f);
      const k = (pareceres[o.tarefa] = (pareceres[o.tarefa] || 0) + (d3 ? 1 : 0));
      fase(o.codigo, em, "conclusao", d3 ? parecer(k === 1 ? "CORRIGIR" : "APROVADO", o.codigo, o.texto, { resto: k === 1 ? "A1" : "ok" }) : entrega(o.codigo));
    }
  };
  const passarTempo = (min = 15) => sql(`update pts_hml.acionamentos_central set em = em - interval '${min} minutes'`);
  const abrirJanela = (agentes, escopo) => js(`select public.pts_central_janela('abrir', jsonb_build_object('versao','JANELA/2','ord',jsonb_build_object('ordem_id','ORD-20261220-JN${String(++n).padStart(6, "0")}'),
      'assinatura','{}'::jsonb,'humano','renato.couto','agentes','${JSON.stringify(agentes)}'::jsonb,'escopo','${JSON.stringify(escopo)}'::jsonb,
      'teto24',(select jsonb_object_agg(k, (pts_hml._central_politica(k)->>'teto_24h')::int) from jsonb_object_keys('${JSON.stringify(agentes)}'::jsonb) k),'fim',now()+interval '8 hours'))`);
  return { sql, js, portas, fase, agentes, passarTempo, abrirJanela };
};
// a noite: cada tique com uma coordenação NOVA (módulo recarregado = reinício da Joana a cada passo), depois os agentes, depois o tempo passa
async function noite(b, tarefas, { tiques = 14, d3Externo = false, reiniciar = true } = {}) {
  const humano = [], acoes = [];
  for (let i = 0; i < tiques; i++) {
    const { tique } = await import(reiniciar ? `${LACO}?reinicio=${i}-${Math.random()}` : LACO);
    const r = await tique(b.portas, tarefas, { corpo: () => "trabalho da noite", aceitarSemEd25519: true });   // V-5 em transição (até o T3); H-6
    acoes.push(...r.feitos.filter((f) => ["emitir", "retomar"].includes(f.acao)).map((f) => `${f.tarefa.slice(-6)}:${f.acao}:${f.etapa}`));
    for (const h of r.paraHumano) if (!humano.some((x) => x.tarefa === h.tarefa && x.acao === h.acao)) humano.push(h);
    if (r.paraHumano.length === tarefas.length && r.paraHumano.every((h) => h.acao === "levar_ao_renato")) break;
    b.agentes({ d3Externo }); b.passarTempo();
  }
  return { humano, acoes };
}

test("N-1 D3 acionado pela Central por canal autorizado, com UMA autorização prévia (simulada) e nenhuma intervenção por rodada", { skip: SEM }, async () => {
  const b = banco("n_aut");
  // ---- o que seria a autorização única do Renato antes da noite (SIMULADA, só neste banco): política do D3 liberada com teto e uma JANELA/2 de 8 h
  b.sql(`update pts_hml.config set valor = jsonb_set(valor, '{desenvolvedor-3,bloqueado}', 'false') where chave = 'central_politica'`);
  assert.equal(b.abrirJanela({ "dev1-claude": 8, "desenvolvedor-3": 6 }, [T1, T2]).status, 201);
  // ---- daqui em diante, só o laço
  const r = await noite(b, [T1, T2]);
  assert.deepEqual(r.humano.map((h) => h.acao), ["levar_ao_renato", "levar_ao_renato"], JSON.stringify(r));
  assert.ok(r.acoes.some((a) => a.includes(":retomar:")), "simultâneas ao mesmo agente foram adiadas e retomadas: " + r.acoes.join(" "));
  assert.equal(b.sql(`select count(*) from pts_hml.acionamentos_central where agente = 'desenvolvedor-3'`), "4", "2 rodadas × 2 tarefas acionadas pela Central");
  assert.equal(b.sql(`select count(*) from pts_hml.ordens where estado in ('pendente','acionada','impedida')`), "0");
  assert.equal(b.sql(`select count(*) from pts_hml.ordens where tipo <> 'controle'`), "8", "exatamente 8 ordens: nenhuma duplicata");
  assert.ok(Number(b.sql(`select count(*) from pts_hml.acionamentos_central where agente = 'desenvolvedor-3'`)) <= 6, "dentro da quantidade autorizada");
});

test("N-2 a mesma noite com o D3 BLOQUEADO (estado atual): nada trava nem vira impedimento; o laço espera a rotina do D3", { skip: SEM }, async () => {
  const b = banco("n_blq");
  assert.equal(b.abrirJanela({ "dev1-claude": 8 }, [T1, T2]).status, 201);
  const parcial = await noite(b, [T1, T2], { tiques: 4 });
  assert.deepEqual(parcial.humano, []);
  assert.equal(b.sql(`select count(*) from pts_hml.ordens where para = 'desenvolvedor-3' and estado = 'pendente'`), "2", "as duas auditorias esperam o D3, visíveis para ele");
  assert.equal(b.sql(`select count(*) from pts_hml.ordens where estado = 'impedida'`), "0");
  const r = await noite(b, [T1, T2], { d3Externo: true });   // a rotina do D3 é disparada fora da Central (como na T2-7)
  assert.deepEqual(r.humano.map((h) => h.acao), ["levar_ao_renato", "levar_ao_renato"]);
  assert.equal(b.sql(`select count(*) from pts_hml.acionamentos_central where agente = 'desenvolvedor-3'`), "0", "a Central nunca acionou o D3");
});

test("R-1 coordenação cai entre emitir e acionar: a coordenação reiniciada RETOMA a mesma ordem (não emite outra)", { skip: SEM }, async () => {
  const b = banco("r_queda1");
  b.abrirJanela({ "dev1-claude": 4 }, [T1]);
  const { proximoPasso } = await import("../coordenacao/proximo-passo.mjs");
  const p = proximoPasso(b.portas.historico(T1), T1);
  b.js(`select public.pts_central_d4('emitir_unico', jsonb_build_object('conferida',true,'origem','joana_mcp','humano','joana','assinatura','{}'::jsonb,'ord',jsonb_build_object('versao','ORD/1','ordem_id','ORD-20261220-QUEDA001','emissor','joana','chave_id','j1','classe','hml_baixo_risco','para','${p.ordem.para}','tipo','${p.ordem.tipo}','tarefa','${T1}','texto','[finalidade: execucao] x','emitida_em',now(),'expira_em',now()+interval '6 hours')))`);
  // ← a coordenação "caiu" aqui: a ordem existe, pendente, nunca acionada
  const { tique } = await import(`${LACO}?r1=${Math.random()}`);
  const r = await tique(b.portas, [T1]);
  assert.equal(r.feitos[0].acao, "retomar"); assert.equal(r.feitos[0].resultado.acionado, true);
  assert.equal(b.sql(`select count(*) from pts_hml.ordens where tipo <> 'controle'`), "1");
  assert.equal(b.sql(`select estado from pts_hml.ordens where ordem_id = 'ORD-20261220-QUEDA001'`), "acionada");
});

test("R-2 queda no meio do acionamento (sem resultado): a Central marca a falha, reaciona 1 vez; o laço não aciona em dobro", { skip: SEM }, async () => {
  const b = banco("r_queda2");
  b.abrirJanela({ "dev1-claude": 4 }, [T1]);
  const o = b.js(`select public.pts_central_d4('emitir_unico', jsonb_build_object('conferida',true,'origem','joana_mcp','humano','joana','assinatura','{}'::jsonb,'ord',jsonb_build_object('versao','ORD/1','ordem_id','ORD-20261220-QUEDA002','emissor','joana','chave_id','j1','classe','hml_baixo_risco','para','dev1-claude','tipo','executar','tarefa','${T1}','texto','[finalidade: execucao] x','emitida_em',now(),'expira_em',now()+interval '6 hours')))`);
  b.js(`select public.pts_central('acionar_checar', '{"id":${o.id}}')`);   // ← caiu antes de registrar o resultado do /fire
  b.sql(`update pts_hml.acionamentos_central set em = em - interval '3 minutes'; update pts_hml.ordens set atualizada_em = now() - interval '25 minutes' where id = ${o.id}`);
  const c = b.js(`select pts_hml.central_ciclo()`);
  assert.equal(c.acionamentos_sem_resultado, 1); assert.equal(c.reacionar, 1);
  const { tique } = await import(`${LACO}?r2=${Math.random()}`);
  const r = await tique(b.portas, [T1]);
  assert.equal(r.feitos[0].acao, "aguardar", "reacionar é da Central: o laço não aciona em dobro");
  assert.match(b.js(`select public.pts_central_d4('acionar_retomada', '{"id":${o.id},"quem":"joana"}')`).motivo, /retomada automática da Central/);
});

test("R-3 sessão do agente cai depois de 'recebida': o laço detecta a sessão parada e leva à decisão (a Central não tem vigia para isso)", { skip: SEM }, async () => {
  const b = banco("r_queda3");
  b.abrirJanela({ "dev1-claude": 4 }, [T1]);
  const { tique } = await import(`${LACO}?r3=${Math.random()}`);
  const r0 = await tique(b.portas, [T1]); const cod = r0.feitos[0].resultado.codigo;
  b.fase(cod, "dev1-claude", "recebida");
  assert.equal((await tique(b.portas, [T1])).feitos[0].acao, "aguardar");
  const tarde = await tique(b.portas, [T1], { agora: () => new Date(Date.now() + 3 * 3600e3) });
  assert.equal(tarde.paraHumano[0].etapa, "sessao-parada");
  assert.equal(JSON.stringify(b.js(`select pts_hml.central_ciclo()`)), JSON.stringify({ alertas: 0, impedidas: 0, reacionar: 0, acionamentos_sem_resultado: 0 }), "a Central não percebe nada");
});

test("R-4 reinício da coordenação a CADA passo dá o mesmo resultado que a coordenação contínua", { skip: SEM }, async () => {
  const a = banco("r_cont"), c = banco("r_rein");
  for (const b of [a, c]) { b.sql(`update pts_hml.config set valor = jsonb_set(valor, '{desenvolvedor-3,bloqueado}', 'false') where chave = 'central_politica'`); b.abrirJanela({ "dev1-claude": 8, "desenvolvedor-3": 6 }, [T1, T2]); }
  const ra = await noite(a, [T1, T2], { reiniciar: false }), rc = await noite(c, [T1, T2], { reiniciar: true });
  const resumo = (b) => b.sql(`select string_agg(para || ':' || tipo || ':' || estado || ':' || substr(texto, 1, 28), ' | ' order by id) from pts_hml.ordens where tipo <> 'controle'`);
  assert.deepEqual(ra.acoes, rc.acoes); assert.equal(resumo(a), resumo(c));
});
