// Chamado por contrato-d1.sh. O documento vem da função REAL do D1; a emissão é a da Central real da bancada. O painel é conferido contra o banco.
import { test } from "node:test";
import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { readFileSync } from "node:fs";
import { createRequire } from "node:module";
const { X, PSQL, RITMO, PAINEL } = process.env, [cmd, ...arg] = PSQL.split(" "), require = createRequire(import.meta.url);
const C = require(PAINEL + "/acompanhamento-core.js"), O = require(PAINEL + "/operacional/estado-operacional.js");
const { novo, abrir, emitir, passar, prep, D3, TSK } = await import(X + "/apoio.mjs");
const psql = (b, q) => execFileSync(cmd, [...arg, "-d", b.db, "-At", "-q", "-v", "ON_ERROR_STOP=1", "-f", "-"], { input: q, encoding: "utf8", maxBuffer: 64e6 }).trim();
const direto = (b, q) => psql(b, "set session_replication_role = replica; " + q);   // só preparo do cenário
const ler = (b, p = {}) => JSON.parse(psql(b, `select public.joana_operacional($j$${JSON.stringify(p)}$j$::jsonb)`));
// a leitura completa que o painel já faz hoje, com a hora em segundos
const completa = (b) => JSON.parse(psql(b, `select jsonb_build_object('alertas', '[]'::jsonb, 'canais', (select jsonb_agg(jsonb_build_object('agente', agente, 'tipo', tipo, 'ativo', ativo)) from pts_hml.canais),
  'ordens', coalesce((select jsonb_agg(jsonb_build_object('codigo', o.ordem_id, 'para', o.para, 'tipo', o.tipo, 'estado', o.estado, 'tarefa', o.tarefa, 'criada_em', o.criada_em, 'texto', '',
    'atividade', (select coalesce(jsonb_agg(jsonb_build_object('fase', a.fase, 'em', date_trunc('second', a.em), 'por', a.por, 'detalhe', a.detalhe) order by a.id), '[]') from pts_hml.ordem_atividade a where a.ordem = o.id))) from pts_hml.ordens o where o.tipo <> 'controle'), '[]'))`));
const quadro = (central, op) => C.montar({ agora: op.lido_em, central, operacional: op, resumo: { agentes: [], tarefas: [], decisoes: [] } }).desenvolvedores;
const d3 = (central, op) => quadro(central, op).find((d) => d.apelido === "D3");
const pronto = async () => { prep(); const b = await novo({ molde: "ritmo", janela: null }); psql(b, readFileSync(RITMO + "/ligar.sql", "utf8")); const r = await abrir(b, { [D3]: 6 }, [TSK]); assert.equal(r.status, 201, JSON.stringify(r)); return b; };
const aud = (b, f) => emitir(b, { texto: `[finalidade: ${f}] audite` });

test("CT-01 ordem impedida e vencida: o painel diz disponível para outras finalidades, e a Central real aceita outra e recusa a mesma", async () => {
  const b = await pronto(), r = await aud(b, "auditoria-a"); assert.ok(r.codigo);
  psql(b, `select pts_hml._fase(${r.id}, '${D3}', 'impedimento', 'falta acesso', null, 'd3-hml')`);
  direto(b, `update pts_hml.ordens set expira_em = now() - interval '1 minute' where id = ${r.id}`); passar(b, 40);
  const base = completa(b), tarefas = O.tarefasImpedidas(base); assert.deepEqual(tarefas, [TSK]);
  const op = ler(b, { tarefas }); assert.equal(O.valido(op), true);
  const d = d3(O.juntar(base, op, null).central, op), f = d.impedimentos[0].fatos;
  assert.equal(d.monitor.situacao.chave, "disponivel");
  assert.deepEqual([f.validade.chave, f.impedimento.chave, f.acionamento.chave, f.acionamento.outraFinalidade], ["vencida", "aberto", "ocupada", true]);
  let mesma; try { mesma = await aud(b, "auditoria-a"); } catch (e) { mesma = { erro: String(e.message) }; }
  assert.ok(!(mesma.ac && mesma.ac.acionado), "a mesma finalidade não aciona: " + JSON.stringify(mesma).slice(0, 200));
  const outra = await aud(b, "auditoria-b"); assert.equal(outra.ac && outra.ac.acionado, true, "outra finalidade aciona: " + JSON.stringify(outra).slice(0, 200));
  const op2 = ler(b, { cursor: op.cursor, tarefas }), e = d3(O.juntar(O.juntar(base, op, null).central, op2, op, op.cursor).central, op2);
  assert.equal(e.monitor.situacao.chave, "aguardando"); assert.match(e.monitor.motivo.texto, new RegExp(outra.codigo));
});

test("CT-02 bloqueio da política é geral: impedido", async () => {
  const b = await pronto();
  direto(b, `update pts_hml.config set valor = jsonb_set(jsonb_set(valor, '{desenvolvedor-3,bloqueado}', 'true'), '{desenvolvedor-3,motivo}', '"decisão pendente"') where chave = 'central_politica'`);
  const op = ler(b), d = d3(completa(b), op); assert.equal(d.monitor.situacao.chave, "impedido"); assert.match(d.monitor.motivo.texto, /decisão pendente/);
});

test("CT-03 155 fases, 60 abertas antigas e resposta perdida: seguindo o cursor, o painel fica igual ao banco, sem leitura completa", async () => {
  const b = await pronto();
  const ordem = (n, estado, idade) => `insert into pts_hml.ordens (codigo, ordem_id, para, tarefa, tipo, texto, origem, humano, selo, estado, criada_em, expira_em) values ('L${n}', 'ORD-20261201-${String(n).padStart(8, "0")}', '${D3}', '${TSK}', 'auditar', '[finalidade: lote-${n}] x', 'joana_mcp', 'joana', 's', '${estado}', now() - interval '${idade}', now() - interval '1 hour');`;
  let q = ""; for (let n = 1; n <= 60; n++) q += ordem(n, "impedida", (100 - n) + " hours");
  for (let n = 61; n <= 91; n++) q += ordem(n, "em_execucao", "3 hours");
  direto(b, q);
  let central = completa(b), op = ler(b), cursor = op.cursor, ant = op; central = O.juntar(central, op, null).central; assert.equal(op.ordens_abertas_resumo.ha_mais, true);
  q = "begin;";
  for (let n = 61; n <= 91; n++) {
    for (const f of ["recebida", "sessao_iniciada", "execucao", "impedimento", "conclusao"]) q += `insert into pts_hml.ordem_atividade (ordem, agente, fase, por) select id, para, '${f}', 'd3-hml' from pts_hml.ordens where codigo = 'L${n}';`;
    q += `update pts_hml.ordens set estado = 'concluida' where codigo = 'L${n}';`;
  }
  direto(b, q + "commit;");
  let paginas = 0; const rever = []; ler(b, { cursor });   // resposta perdida: repete o mesmo cursor
  do {
    op = ler(b, { cursor, tarefas: O.tarefasImpedidas(central) }); const j = O.juntar(central, op, ant, cursor);
    rever.push(...j.rever); central = j.central; cursor = op.cursor; ant = op; paginas++;
  } while (op.ha_mais && paginas < 20);
  assert.ok(paginas > 1 && paginas <= 4, paginas + " páginas"); assert.deepEqual(rever, []);
  const resumo = (c) => c.ordens.map((o) => o.codigo + " " + o.estado + " " + o.atividade.map((a) => a.fase).sort().join(",")).sort();
  assert.deepEqual(resumo(central), resumo(completa(b)));
  const d = d3(central, op); assert.equal(d.ordens.impedidas, 60); assert.ok(d.impedimentos.every((i) => i.fatos.validade.chave === "vencida"), "também as que ficaram fora da página");
});
