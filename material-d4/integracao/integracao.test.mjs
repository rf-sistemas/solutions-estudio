// MATERIAL/1 sobre a base pós-D2, com o D2 LIGADO. Completa os testes do D4 (../testes/material.test.mjs), que rodam sem alteração na mesma bancada.
import test from "node:test"; import assert from "node:assert/strict"; import fs from "node:fs"; import path from "node:path"; import * as M from "../testes/apoio.mjs";
const { T, L, D1, D2, D3, banco, ateAuditoria, parecer, conclusao, d3, drenar, minuto, correcoes, ateCorrecao, sit, ret, fires, anexar, tarefa, ordens } = M, { sql, js, N } = L, eq = assert.deepEqual;
const espera = ["aguardando", "corrigir", "material_incompleto"], conf = (b, f = "material_conferir") => Object.fromEntries(L.rodar(b, f).trim().split("\n").map((l) => l.split("|"))), EXEC = [["D1", D1], ["D2", D2]];
const INTACTAS = "funções do D2 intactas, descontado o encaixe (15; menos = PARAR)", ok = (r) => assert.ok(!r.startsWith("ERRO"), r);

test("PI-01 conferidor: antes, instalado e depois da volta dá 15; função alterada por baixo do encaixe é apontada", async () => {
  const b = await L.banco({ molde: "lab", on: false }); let c = conf(b); eq([c[INTACTAS], c["funções com o encaixe (0 = não instalado; 2 = instalado)"], c.modo], ["15", "0", "não instalado"]);
  ok(L.rodar(b, "material")); c = conf(b); eq([c[INTACTAS], c["funções com o encaixe (0 = não instalado; 2 = instalado)"], c["peças do MATERIAL/1 (0 ou 8)"], c["gatilho material_guarda ativo (0 ou 1)"], c.modo, c["alcance cadastrado de D1, D2 e D3 (3)"]], ["15", "2", "8", "1", "desligado", "3"]);
  assert.match(L.rodar(b, "conferir"), /funções do D2 no lugar[^|]*\|13\n/);   // por que o conferidor novo é necessário
  sql(b, "do $p$ declare d text := pg_get_functiondef('joana_memoria._ret_avaliar(bigint,boolean)'::regprocedure); begin execute replace(d, 'r.chamadas >= 40', 'r.chamadas >= 41'); end $p$"); c = conf(b); eq([c[INTACTAS], c["função diferente: joana_memoria._ret_avaliar(bigint,boolean)"]], ["14", "PARAR"]); });

test("PI-02 ligar e desligar o D2 não mexe no material; o D2 não sai por baixo dele; na ordem certa, cada volta devolve o banco idêntico", async () => {
  const b = await L.banco({ molde: "lab", on: false }), d0 = M.dump(b); ok(L.rodar(b, "material")); const cfg = () => js(b, "select valor from pts_hml.config where chave = 'material'"), c0 = cfg();
  ok(L.ligar(b)); ok(L.rodar(b, "desligar")); eq([cfg(), conf(b)[INTACTAS]], [c0, "15"]); const d1 = M.dump(b); assert.match(L.rodar(b, "d2_integracao_volta"), /PARAR: .*não é a deste delta/); eq(M.dump(b), d1);
  ok(L.rodar(b, "material_volta")); eq(M.dump(b).split("|").slice(0, 2), d0.split("|").slice(0, 2)); ok(L.rodar(b, "d2_integracao_volta")); eq(M.dump(b).split("|").slice(0, 2), M.dump(await L.banco({ molde: "lab_antes", on: false })).split("|").slice(0, 2)); });

/** a sessão do executor abre; sem "recebida" a Central reaciona sozinha a ordem depois de 10 min, com ou sem este pacote */
const abrir = async (b, ag, c) => { for (const f of ["recebida", "sessao_iniciada", "execucao"]) { const r = await (ag === D2 ? L.fase2(b, c, f) : N.fase(b, c, f)); assert.equal(r.status, 201, f + JSON.stringify(r)); } };
/** o ciclo inteiro até a correção, sem o que muda a cada rodada (códigos, somas e horas) */
async function ciclo(molde, quem, ag) {
  const b = await L.banco({ molde }), x = await ateAuditoria(b, { quem }), p = parecer(x.aud); await d3(b, x, x.aud, conclusao(x.aud, p)); const [c] = await ateCorrecao(b, x, ag); assert.ok(c, "a correção não saiu: " + ret(b, x.aud)?.motivo); await abrir(b, ag, c.codigo); await minuto(b, 2, 11);
  const limpo = (s) => JSON.stringify(s).replace(/ORD-\d{8}-[0-9A-Z]{8}/gi, "ORD").replace(/DEM-\d{8}-[0-9A-Z]{8}/g, "DEM").replace(/TSK-\d{8}-[0-9A-Z]{6}/g, "TSK").replace(/[0-9a-f]{64}/g, "SHA").replace(/\d{4}-\d\d-\d\d[T ][\d:.]+(?:Z|[+-][\d:]+)?/g, "HORA").replace(/\d\d\/\d\d(?:\/\d{4})?,? (?:às )?\d\d:\d\d/g, "HORA");
  return { ordens: limpo(js(b, `select jsonb_agg(jsonb_build_array(para, tipo, classe, estado, texto) order by id) from pts_hml.ordens where tarefa = '${x.tarefa}'`)), ciclo: limpo(js(b, "select jsonb_agg(jsonb_build_array(fase, estado, decisao, codigo, motivo) order by atividade) from joana_memoria.retornos")), fires: [fires(b, D1), fires(b, D2), fires(b, D3)], falas: limpo(L.falas(b, x.p)) }; }
test("PI-03 desligado = como antes: com o D1 e com o D2, ordens, textos, ciclo, disparos e avisos são iguais aos do banco sem o pacote", async () => {
  for (const [q, ag] of EXEC) { const sem = await ciclo("lab", q, ag), com = await ciclo(process.env.MOLDE, q, ag); eq(com, sem, q); assert.match(sem.ordens, /PARECER DE REFERÊNCIA/); assert.doesNotMatch(com.ordens, /MATERIAL/); eq(com.fires, q === "D1" ? [2, 0, 1] : [0, 2, 1]); } });

test("PI-04 avisar: nada é barrado, nem com o D1 nem com o D2, e a ordem diz o que falta", async () => {
  for (const [q, ag] of EXEC) { const b = await banco("avisar"), x = await ateAuditoria(b, { quem: q }); await d3(b, x, x.aud, conclusao(x.aud, parecer(x.aud))); const c = await ateCorrecao(b, x, ag); eq([c.length, c[0]?.fires], [1, 1], q); assert.match(c[0].texto, /MATERIAL: INCOMPLETO \(o parecer não está inteiro/); } });

test("PI-05 exigir com o D2: incompleto não abre sessão; completo libera UMA vez, mesmo com material repetido e chamadas simultâneas; o D1 não recebe nada", async () => {
  const b = await banco(), x = await ateAuditoria(b, { quem: "D2" }), p = parecer(x.aud, { exige: [{ ref: "repo:rf-sistemas/ia-propria-solutions", motivo: "só o D2 alcança" }] }), n = T.partir(p, { marca: "Joana" }).notas, f0 = fires(b, D2); await d3(b, x, x.aud, conclusao(x.aud, p)); for (const t of n.slice(0, -1)) M.nota(b, x.tarefa, "joana", t); await minuto(b, 3, 11);
  eq([sit(b, x.aud), correcoes(b, x, D2), fires(b, D2)], [espera, [], f0]); assert.match(ret(b, x.aud).motivo, new RegExp(`chegaram ${n.length - 1} de ${n.length} partes`));
  M.nota(b, x.tarefa, "joana", n.at(-1)); await drenar(b, { vezes: 3, juntas: 4 }); anexar(b, x.tarefa, "joana", p); let c = await ateCorrecao(b, x, D2); assert.ok(c[0], "a correção não saiu: " + ret(b, x.aud)?.motivo); await abrir(b, D2, c[0].codigo); for (let k = 0; k < 3; k++) { await minuto(b, 1, 11); await drenar(b, { vezes: 2, juntas: 4 }); }
  c = correcoes(b, x, D2); eq([c.length, c[0].fires, fires(b, D2), fires(b, D1), correcoes(b, x, D1)], [1, 1, f0 + 1, 0, []]); assert.match(c[0].texto, /MATERIAL: completo e conferido, 5 itens/); });

test("PI-06 mudar de modo no meio: a correção parada em exigir sai ao desligar, uma vez; ligar exigir não mexe em ordem já emitida", async () => {
  const b = await banco(), x = await ateAuditoria(b); await d3(b, x, x.aud, conclusao(x.aud, parecer(x.aud))); await minuto(b, 2, 11); eq([sit(b, x.aud), correcoes(b, x)], [espera, []]); M.definir(b, "desligado"); const [c, ...mais] = await ateCorrecao(b, x); eq([mais, c.fires], [[], 1]); assert.doesNotMatch(c.texto, /MATERIAL/);
  M.definir(b, "exigir"); for (const f of ["recebida", "sessao_iniciada", "execucao"]) await N.fase(b, c.codigo, f); await minuto(b, 1, 11); eq(correcoes(b, x).map((o) => [o.codigo, o.estado, o.fires]), [[c.codigo, "em_execucao", 1]]); });

test("PI-07 com a classificação 7N61AYDE, já na main: instalar antes ou depois dá o mesmo banco", async () => {
  const v = []; for (const o of [["enc_neutro", "material"], ["material", "enc_neutro"]]) { const b = await L.banco({ molde: "lab", on: false }); for (const f of o) ok(L.rodar(b, f)); eq(conf(b)[INTACTAS], "15"); v.push(M.dump(b)); } eq(v[0], v[1]); });

test("PI-08 rotinas do D1 e do D2: mesma regra, comando que existe, e correção sem a linha MATERIAL (desligado) não vira impedimento", async () => {
  const raiz = path.resolve(import.meta.dirname, "../.."), le = (f) => fs.readFileSync(path.join(raiz, "docs/acionamento", f), "utf8"), bloco = (t) => { const m = /   - \*\*se a ordem trouxer a linha `MATERIAL:`[\s\S]*?(?=\n   - faça o trabalho)/.exec(t); assert.ok(m, "regra ausente"); return m[0]; };
  const a = bloco(le("dev1-rotina.md")), c = bloco(le("d2-rotina.md")); eq(a.replaceAll("dev1-rotina", "X"), c.replaceAll("d2-rotina", "X")); assert.match(a, /Sem a linha `MATERIAL:`[^\n]*não é impedimento/); const f = /node (material-d4\S+)/.exec(a)[1]; assert.ok(fs.existsSync(path.join(raiz, f)));
  const b = await banco("desligado"), x = await ateAuditoria(b); await d3(b, x, x.aud, conclusao(x.aud, parecer(x.aud))); const [o] = await ateCorrecao(b, x); assert.match(o.texto, /PARECER DE REFERÊNCIA:/); assert.doesNotMatch(o.texto, /MATERIAL:/); eq(T.montar(tarefa(b, x.tarefa).eventos).prontos, []); });
