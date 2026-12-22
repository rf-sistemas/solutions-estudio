// D4 · 3ª missão — compatibilidade da v16 candidata com as correções do D1 no 51e61a1: o conferirDuplicata do D1 (intacto) recebe a leitura
// por chave com finalidade do D4; a projeção de proteção do D3 (O-M1-1) vem antes da classificação; as duas leituras coexistem no banco.
import { test } from "node:test";
import assert from "node:assert/strict";
import { execSync } from "node:child_process";
import { classificarFila } from "../fila/classificar.mjs";

const PSQL = process.env.D4_PSQL, V16 = process.env.D4_V16, SEM = (!PSQL || !V16) && "sem banco ou sem a cópia da v16 (rode rodar.sh)";
const sql = (q) => execSync(`${PSQL} -d v16 -At -q -v ON_ERROR_STOP=1 -f -`, { input: "set pts_hml.fixture_local = on;\n" + q, encoding: "utf8" }).trim();
const js = (q) => JSON.parse(sql(q));
const TSK = "TSK-20261213-DEV102";
let n = 0;
const emitir = (fn, op, para, tipo, texto, extra = "") => { const id = "ORD-20261220-V" + String(++n).padStart(7, "0");
  return { ...js(`select public.${fn}('${op}', jsonb_build_object('conferida',true,'origem','joana_mcp','humano','joana','assinatura','{}'::jsonb${extra},'ord',jsonb_build_object('versao','ORD/1','ordem_id','${id}','emissor','joana','chave_id','j1','classe','hml_baixo_risco','para','${para}','tipo','${tipo}','tarefa','${TSK}','texto',$t$${texto}$t$,'emitida_em',now(),'expira_em',now()+interval '6 hours')))`), codigo: id }; };

test("P16-5 M-4 do D1 (conferirDuplicata, intacto) com a leitura da v15 × a leitura por chave do D4", { skip: SEM }, async () => {
  const { conferirDuplicata } = await import(V16 + "/supabase/functions/mcp-estudio-v21/roteamento.ts");
  const ex = emitir("pts_central", "emitir", "dev1-claude", "executar", "[finalidade: execucao] a");
  const a3 = emitir("pts_central", "emitir", "desenvolvedor-3", "auditar", "[finalidade: auditoria-1] v1");
  const a3b = emitir("pts_central", "emitir", "desenvolvedor-3", "auditar", "[finalidade: auditoria-1] v1b");
  for (const f of ["recebida", "conclusao"]) js(`select public.pts_central('fase', '{"codigo":"${a3b.codigo}","emissor":"d3-hml","fase":"${f}","detalhe":"PARECER: APROVADO"}')`);
  const v15 = (para) => js(`select public.pts_central_leitura('abertas', '{"para":"${para}","tarefa":"${TSK}"}')`);
  const d4 = (para, tipo, texto) => js(`select public.pts_central_d4('abertas_chave', jsonb_build_object('para','${para}','tarefa','${TSK}','tipo','${tipo}','texto',$t$${texto}$t$))`);
  // outra finalidade do mesmo agente e tarefa: v15 bloqueia (pede a lista conhecida), v16 deixa
  assert.equal(conferirDuplicata(v15("dev1-claude"), [], "dev1-claude", TSK).ok, false);
  assert.equal(conferirDuplicata(d4("dev1-claude", "executar", "[finalidade: documentacao] b"), [], "dev1-claude", TSK).ok, true);
  // mesma finalidade: os dois bloqueiam, e a decisão explícita do D1 (lista exata) continua funcionando na v16
  const mesma = d4("dev1-claude", "executar", "[finalidade: execucao] de novo");
  assert.equal(conferirDuplicata(mesma, [], "dev1-claude", TSK).ok, false);
  assert.equal(conferirDuplicata(mesma, [ex.codigo], "dev1-claude", TSK).ok, true);
  // superada: v15 ainda a conta como aberta (trava o D3); v16 não
  assert.ok(v15("desenvolvedor-3").ordens.some((o) => o.codigo === a3.codigo));
  assert.equal(d4("desenvolvedor-3", "auditar", "[finalidade: auditoria-1] nova").total, 0);
});

test("P16-6 (S20-2) emitir_unico recusa a 2ª ordem viva com qualquer lista de conhecidas", { skip: SEM }, () => {
  const base = emitir("pts_central", "emitir", "dev1-claude", "revisar", "[finalidade: rev-x] a");
  assert.equal(emitir("pts_central_d4", "emitir_unico", "dev1-claude", "revisar", "[finalidade: rev-x] b").status, 409);
  assert.equal(emitir("pts_central_d4", "emitir_unico", "dev1-claude", "revisar", "[finalidade: rev-x] b", `,'conhecidas','["ORD-20261220-XXXXXXXX"]'::jsonb`).status, 409);
  assert.equal(emitir("pts_central_d4", "emitir_unico", "dev1-claude", "revisar", "[finalidade: rev-x] b", `,'conhecidas','["${base.codigo}"]'::jsonb`).status, 409);
});

test("P16-7 a classificação sobre o painel PROTEGIDO pelo D3 (O-M1-1) é igual à do painel cru", { skip: SEM }, async () => {
  const { protegerPainelAtividade } = await import(V16 + "/supabase/functions/mcp-estudio-v21/protecao-atividade.ts");
  const cru = js(`select public.pts_central('painel', '{"dias":3}')`), prot = protegerPainelAtividade(cru);
  const cat = (p) => Object.fromEntries(classificarFila(p, new Date()).itens.map((i) => [i.codigo, i.categoria]));
  assert.ok(Object.keys(cat(cru)).length >= 4);   // S20-2: a 2ª ordem de P16-6 não existe mais assert.deepEqual(cat(prot), cat(cru));
});

test("P16-8 as leituras do D1 (pts_central_leitura) e do D4 (pts_central_d4, pts_central_fila) coexistem; nenhuma escreve", { skip: SEM }, () => {
  const md5 = () => sql(`select md5((select string_agg(o::text,'|' order by id) from pts_hml.ordens o) || (select string_agg(a::text,'|' order by id) from pts_hml.ordem_atividade a))`);
  const a = md5();
  js(`select public.pts_central_leitura('janela', '{"dias":1}')`); js(`select public.pts_central_fila('{}')`); js(`select public.pts_central_d4('candidatos_retomada', '{}')`);
  js(`select public.pts_central_d4('abertas_chave', '{"para":"dev1-claude","tarefa":"${TSK}","tipo":"executar"}')`);
  assert.equal(md5(), a);
});
