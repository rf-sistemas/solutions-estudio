// D4 · DEV102 correções finais v16 (pareceres D3 db9a5df e D5 1e2cc2d) — só o delta posterior ao 1014d11, no PG16 descartável.
// item 6 (chave única agente|tarefa|finalidade em JS, emitir_unico, abertas_chave, fila e gatilho) e item 8 (modo C do D3).
// A política do D3 só é mexida onde está escrito SIMULAÇÃO, e só neste banco descartável.
import { test } from "node:test";
import assert from "node:assert/strict";
import { chaveDe } from "../fila/classificar.mjs";
import { D1, D3 } from "../coordenacao/proximo-passo.mjs";
import { banco, prefixo, PSQL, TSK } from "./apoio/banco.mjs";

const SEM = !PSQL && "sem banco (rode rodar.sh)";
prefixo.v = "F";
// corpus de variantes de finalidade (as que mais enganam um regex)
const CORPUS = [
  ["executar", "[finalidade: auditoria] x"], ["executar", "[Finalidade: Auditoria-1] x"], ["executar", "  [finalidade:  ab_c ] x"],
  ["executar", "[finalidade: -x] x"], ["executar", "x [finalidade: y]"], ["executar", "[finalidade: " + "a".repeat(40) + "] x"],
  ["executar", "[finalidade: " + "a".repeat(41) + "] x"], ["executar", "\t[finalidade:\tt] x"], ["executar", "\n[finalidade: nl] x"],
  ["auditar", "\u00A0[finalidade: nbsp] x"], ["auditar", "[finalidade:\u00A0nbsp2] x"], ["auditar", "[finalidade: ação] x"],
  ["informar", "[FINALIDADE: CAPS] x"], ["informar", "[finalidade: a b] x"], ["informar", "sem marca"],
];
const RE_ANTIGO = /^\s*\[finalidade:\s*([a-z0-9][a-z0-9_-]{0,39})\s*\]/i;   // o do 1014d11
const chaveAntiga = (o) => { const m = o.texto.match(RE_ANTIGO); return `${o.para}|${o.tarefa}|${m ? m[1].toLowerCase() : o.tipo}`; };
const codigos = [];   // a tarefa tem de existir na Central: todas as variantes usam a TSK; cada uma é encerrada (só no descartável) antes da próxima
const encerrar = (b, codigo) => b.run(`set session_replication_role = replica; update pts_hml.ordens set estado = 'concluida' where ordem_id = '${codigo}'`);

test("K-PAR item 6: a MESMA chave agente|tarefa|finalidade em JS (chaveDe), emitir_unico, abertas_chave, fila SQL e gatilho — 15 variantes", { skip: SEM }, () => {
  const b = banco("f_par");   // hml + gatilho d4_ordem_unica
  CORPUS.forEach(([tipo, texto], i) => {
    const tarefa = TSK, k = chaveDe({ para: D1, tarefa, tipo, texto });
    const e = b.emitirUnico(D1, tipo, texto, { tarefa }); assert.equal(e.status, 201, texto);
    assert.equal(b.run(`select chave from pts_hml.d4_fila_classificada(now()) where codigo = '${e.codigo}'`), k, "fila SQL: " + JSON.stringify(texto));
    const ab = b.js(`select public.pts_central_d4('abertas_chave', jsonb_build_object('para','${D1}','tarefa','${tarefa}','tipo','${tipo}','texto',$t$${texto}$t$))`);
    assert.deepEqual(ab.ordens.map((x) => x.codigo), [e.codigo], "abertas_chave: " + JSON.stringify(texto));
    const d = b.emitirUnico(D1, tipo, texto, { tarefa }); assert.equal(d.status, 409); assert.ok(d.erro.includes(`(${k})`), "emitir_unico: " + d.erro);
    const g = b.emitirCru(D1, tipo, texto, { tarefa, emissor: "dev1-claude", origem: "agente" });
    assert.equal(g.status, "recusada"); assert.ok(g.erro.includes(`(${k})`), "gatilho: " + g.erro);
    codigos[i] = e.codigo; encerrar(b, e.codigo);
  });
});
test("K-PAR' contraprova: com o regex do 1014d11 (\\s do JS) as duas variantes com NBSP dariam chave DIFERENTE da do banco", { skip: SEM }, () => {
  const b = banco("f_par"), dif = [];
  CORPUS.forEach(([tipo, texto], i) => {
    const o = { para: D1, tarefa: TSK, tipo, texto };
    if (chaveAntiga(o) !== b.run(`select chave from pts_hml.d4_fila_classificada(now()) where codigo = '${codigos[i]}'`)) dif.push(texto);
  });
  assert.deepEqual(dif, ["\u00A0[finalidade: nbsp] x", "[finalidade:\u00A0nbsp2] x"]);
});
test("K-CON item 6: variantes da MESMA finalidade consolidam numa chave (2ª = 409); finalidades diferentes do mesmo tipo não se bloqueiam", { skip: SEM }, () => {
  const b = banco("f_par"), tarefa = TSK;
  assert.equal(b.emitirUnico(D1, "executar", "[Finalidade: Rev-1] a", { tarefa }).status, 201);
  assert.equal(b.emitirUnico(D1, "executar", "  [finalidade:rev-1 ] outra redação", { tarefa }).status, 409);
  assert.equal(b.emitirUnico(D1, "executar", "[finalidade: rev-2] a", { tarefa }).status, 201);
  assert.equal(b.emitirUnico(D3, "executar", "[finalidade: rev-1] a", { tarefa }).status, 201, "outro agente, mesma tarefa e finalidade: chave diferente");
});

// ---------------- item 8: modo C do D3 (parecer D3 db9a5df, R-PQ1) ----------------
const modoC = (b) => {
  b.run(`update pts_hml.config set valor = jsonb_set(valor, '{desenvolvedor-3,bloqueado}', 'false') where chave = 'central_politica'`);   // SIMULAÇÃO
  assert.equal(b.abrir({ [D3]: 2 }).status, 201);
};
const acionadas = (b) => b.run(`select coalesce(string_agg(ordem_id, ',' order by id), '') from pts_hml.ordens where para = '${D3}' and estado = 'acionada'`);
test("MC-1 modo C: duas auditorias ao D3 pela v16 (emitir_unico + acionar_seguro) — UMA acionada por vez, o acionamento leva o código dela, a outra fica pendente sem impedimento", { skip: SEM }, () => {
  const b = banco("f_modoc"); modoC(b);
  const a = b.emitirUnico(D3, "auditar", "[finalidade: auditoria-a] x"); assert.deepEqual([a.status, a.acionar], [201, true]);
  const s = b.js(`select public.pts_central_d4('acionar_seguro', '{"id":${a.id}}')`);
  assert.deepEqual([s.acionar, s.codigo, s.tipo], [true, a.codigo, "claude_code_api"], "o /fire do modo C carrega o código desta ordem");
  const c = b.emitirUnico(D3, "auditar", "[finalidade: auditoria-b] x");
  assert.deepEqual([c.status, c.acionar, c.adiada], [201, false, true]);
  assert.equal(b.js(`select public.pts_central_d4('acionar_seguro', '{"id":${c.id}}')`).acionar, false);
  assert.equal(acionadas(b), a.codigo, "uma só acionada: a rotina do D3 no modo C atende exatamente a do código recebido");
  assert.equal(b.run(`select estado from pts_hml.ordens where id = ${c.id}`), "pendente");
  assert.equal(b.nac(D3), 1);
  // o D3 conclui a primeira; vencido o intervalo do canal, a retomada aciona a segunda — de novo uma só, com o código dela
  b.executa(a.codigo, "d3-hml", "PARECER: APROVADO (modo C)");
  b.run(`set session_replication_role = replica; update pts_hml.acionamentos_central set em = em - interval '11 minutes' where agente = '${D3}'`);
  const r = b.js(`select public.pts_central_d4('acionar_retomada', '{"id":${c.id},"quem":"joana"}')`, false);
  assert.deepEqual([r.acionar, r.codigo], [true, c.codigo]);
  assert.equal(acionadas(b), c.codigo); assert.equal(b.nac(D3), 2);
  assert.equal(b.run(`select count(*) from pts_hml.ordens where para = '${D3}' and estado = 'impedida'`), "0");
});
test("MC-1' contraprova: pela rota crua (pts_central emitir + acionar_checar, sem a v16) a 2ª auditoria vira IMPEDIDA (C-1)", { skip: SEM }, () => {
  const b = banco("f_modoc_cru"); modoC(b);
  const a = b.emitirCru(D3, "auditar", "[finalidade: auditoria-a] x"), c = b.emitirCru(D3, "auditar", "[finalidade: auditoria-b] x");
  b.js(`select public.pts_central('acionar_checar', '{"id":${a.id}}')`); b.js(`select public.pts_central('acionar_checar', '{"id":${c.id}}')`);
  assert.equal(b.run(`select estado from pts_hml.ordens where id = ${c.id}`), "impedida");
});
test("MC-2 com a política REAL do HML (D3 bloqueado, nota 385) nada aciona o D3: a auditoria fica pendente e visível; nada é desbloqueado", { skip: SEM }, () => {
  const b = banco("f_modoc_blq");
  assert.equal(b.abrir({ [D1]: 2 }).status, 201);
  const a = b.emitirUnico(D3, "auditar", "[finalidade: auditoria-a] x");
  assert.deepEqual([a.status, a.acionar], [201, false]);
  assert.equal(b.js(`select public.pts_central_d4('acionar_retomada', '{"id":${a.id},"quem":"joana"}')`, false).acionar, false);
  assert.equal(acionadas(b), ""); assert.equal(b.nac(D3), 0);
  assert.equal(b.run(`select estado from pts_hml.ordens where id = ${a.id}`), "pendente");
});

// ---------------- G-4 e G-5 (parecer D3 db9a5df) ----------------
const K = `${D1}|${TSK}|g4`;
test("G4-1 pôr a marca d4.conhecidas_ok À MÃO e chamar pts_central('emitir') direto NÃO desliga o gatilho (só vale dentro de pts_central_d4)", { skip: SEM }, () => {
  const b = banco("f_g4"), a = b.emitirUnico(D1, "executar", "[finalidade: g4] a"); assert.equal(a.status, 201);
  const g = b.emitirCru(D1, "executar", "[finalidade: g4] dup", { antes: `set d4.conhecidas_ok = '${K}';\n` });
  assert.equal(g.status, "recusada"); assert.match(g.erro, /NÃO EMITIR/);
  const vivas = b.js(`select public.pts_central_d4('abertas_chave', jsonb_build_object('para','${D1}','tarefa','${TSK}','tipo','executar','texto','[finalidade: g4] x'))`).ordens.map((o) => o.codigo);
  assert.equal(b.emitirUnico(D1, "executar", "[finalidade: g4] decisão M-4", { conhecidas: vivas }).status, 201, "a lista EXATA pelo caminho certo continua passando");
});
test("G4-1' contraprova: com o gatilho do 1014d11 a marca posta à mão deixa a duplicata passar", { skip: SEM }, () => {
  const b = banco("f_g4_velho"), a = b.emitirUnico(D1, "executar", "[finalidade: g4] a"); assert.equal(a.status, 201);
  assert.equal(b.emitirCru(D1, "executar", "[finalidade: g4] dup", { antes: `set d4.conhecidas_ok = '${K}';\n` }).status, 201);
});
const g5 = (db) => {
  const b = banco(db); assert.equal(b.emitirUnico(D1, "executar", "[finalidade: g5] a").status, 201);
  const vivas = b.js(`select public.pts_central_d4('abertas_chave', jsonb_build_object('para','${D1}','tarefa','${TSK}','tipo','executar','texto','[finalidade: g5] x'))`).ordens.map((o) => o.codigo);
  return { b, vivas, com: (o) => b.emitirUnico(D1, "executar", "[finalidade: g5] nova", { conhecidas: vivas, ...o }) };
};
test("G5-1 a exceção de conhecidas (lista EXATA) é recusada para a rotina do disparador e para origem não humana; só a conversa (joana_mcp) usa", { skip: SEM }, () => {
  const { com } = g5("f_g5");
  const r = com({ rotina: "joana_disparador" }); assert.equal(r.status, 409); assert.match(r.erro, /decisão humana.*rotina joana_disparador/);
  const a = com({ origem: "agente", emissor: "dev1-claude" }); assert.equal(a.status, 409); assert.match(a.erro, /origem agente/);
  assert.equal(com({}).status, 201, "joana_mcp sem marca de rotina, lista exata: passa (decisão humana do M-4)");
});
test("G5-1' contraprova: com o d4_central_seguro do 1014d11 a rotina reaproveita a exceção e emite", { skip: SEM }, () => {
  assert.equal(g5("f_g5_velho").com({ rotina: "joana_disparador" }).status, 201);
});
