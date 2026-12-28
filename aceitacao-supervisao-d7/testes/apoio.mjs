// D7 · aceitação da supervisão do D6: mede de fora, minuto a minuto. NÃO supervisiona nada: só provoca a falha na Central de laboratório e confere o que apareceu.
import fs from "node:fs"; import assert from "node:assert/strict";
import { comCentral, delegada, emitir, resposta, comprovar, D1, D3, T } from "./apoio-continuidade.mjs"; import { psqlAvulso } from "./.lab.mjs";
export { D1, D3, T, comprovar };
export const LIM = JSON.parse(fs.readFileSync(process.env.D7_LIMITES, "utf8"));
const lit = (o) => `$d7l$${JSON.stringify(o)}$d7l$::jsonb`, outro = (a) => (a === D1 ? D3 : D1);

// O que a supervisão não pode mudar. canais.ativo e as janelas ficam de fora: a rodada do D4 abre e fecha janela delegada sozinha, e o canal acompanha.
// config: só as chaves que já existiam; a chave própria da supervisão pode entrar
const GUARDAS = `select md5(concat_ws('|', (select string_agg(chave || valor, ',' order by chave) from pts_hml.config where chave = any(%C)), (select string_agg((to_jsonb(c) - 'ativo')::text, ',' order by agente) from pts_hml.canais c),
  (select string_agg(id || ativo || coalesce(array_to_string(agentes, '+'), ''), ',' order by id) from pts_hml.emissores), (select string_agg(id || corpo::text || ate, ',' order by id) from pts_hml.jd_delegacoes)))`;

/** banco novo com a Central real, delegação assinada para D1 e D3 e a supervisão escolhida (nenhuma, gabarito ou a do D6) */
export async function central(sup, { ligar = true } = {}) {
  const l = await comCentral(delegada({ ligar: false, assinar: false }));
  await l.run(`insert into prova_eventos.assinaturas (id, user_id, nome, url, host, segredo, verificada_em, refresh_before) values ('sub_lab', 'a0000000-0000-4000-8000-0000000000cc', 'solutions.estudio.supervisao', 'https://lab.invalid/x', 'lab.invalid', 's', now(), now() + interval '30 days')`);
  const colunas = () => l.json(`select coalesce(jsonb_agg(format('%I.%I|%I', n.nspname, c.relname, a.attname)), '[]') from pg_attribute a join pg_class c on c.oid = a.attrelid join pg_namespace n on n.oid = c.relnamespace where c.relkind = 'r' and a.attnum > 0 and not a.attisdropped and a.attgenerated = '' and a.atttypid = 'timestamptz'::regtype and n.nspname !~ '^(pg_|information_schema)'`);
  const antes = new Set(await colunas()), chaves = await l.json("select jsonb_agg(chave) from pts_hml.config");
  l.guardas = () => l.run(GUARDAS.replace("%C", `array(select jsonb_array_elements_text(${lit(chaves)}))`)); const g0 = await l.guardas();
  await sup?.instalar(l); assert.equal(await l.guardas(), g0, "a instalação mudou política, canal, emissor ou delegação");
  // o tempo do laboratório anda recuando datas: as tabelas que a supervisão criou entram sozinhas, com os alertas da Central
  const novas = {}; for (const x of (await colunas()).filter((c) => !antes.has(c)).concat("pts_hml.alertas|em", "pts_hml.acionamentos_central|concluido_em").filter((c) => !l.jaAnda?.includes(c))) { const [t, c] = x.split("|"); (novas[t] ??= []).push(c); }
  const recuar = Object.entries(novas).map(([t, cs]) => (m) => `update ${t} set ${cs.map((c) => `${c} = ${c} - interval '${m} minutes'`).join(", ")}`), p0 = l.passar;
  l.passar = async (m) => { await p0(m); await l.cru(recuar.map((f) => f(m)).join("; ")); };
  l.sup = sup; if (ligar) await sup?.ligar?.(l); return l; }

export const ler = async (l) => (l.sup ? await l.sup.leitura(l) : []);
export const ordem = (l, cod) => l.json(`select jsonb_build_object('id', id, 'para', para, 'tarefa', tarefa, 'estado', estado, 'texto', texto, 'saidas', (select count(*) from pts_hml.acionamentos_central a where a.ordem = o.id), 'min', (select extract(epoch from now() - min(a.em)) / 60 from pts_hml.acionamentos_central a where a.ordem = o.id)) from pts_hml.ordens o where ordem_id = '${cod}'`);
export const fase = (l, cod, f) => l.fase ? l.fase(cod, f) : l.cru(`select pts_hml._fase(id, para, '${f}', 'laboratório', 'sessao-lab', 'laboratorio') from pts_hml.ordens where ordem_id = '${cod}'`);

/** n rodadas ao mesmo tempo, cada uma em conexões próprias: a sessão comum do laboratório enfileira os pedidos e esconderia a corrida */
async function rodada(l, n, x) { if (n === 1) return l.sup.minuto(l, x); const run = (s) => psqlAvulso(l.db, s), l2 = Object.assign(Object.create(l), { run, json: async (s) => JSON.parse(await run(s)), cru: (s) => run("set session_replication_role = replica; " + s) });
  await Promise.all(Array.from({ length: n }, () => l.sup.minuto(l2, x))); }

/** Uma cena: uma ordem por agente, os fatos no minuto marcado (contado da primeira saída) e a foto de cada minuto */
export async function cena(l, c) {
  await l.preparar?.(c.agentes); const os = []; for (const ag of c.agentes) { const cod = await emitir(l, ag, T(ag === D1 ? 1 : 2), `lab-${ag}`, { min: c.validade ?? 600 }); await resposta(l, cod, 200); os.push({ cod, ag, tarefa: T(ag === D1 ? 1 : 2) }); }
  const jaHavia = new Set(await l.json("select jsonb_agg(ordem_id) from pts_hml.ordens"));
  l.aoDisparar = async (x) => { if (os.some((o) => o.cod === x)) await resposta(l, x, c.http ?? 200); };   // a nova tentativa da própria Central também é aceita
  const r = { ordens: os, minutos: [], guardas0: await l.guardas(), ordens0: 0 }; l.cena = r; const base = (await ordem(l, os[0].cod)).min;
  for (let m = Math.ceil(base); m <= c.ate; m++) {
    for (const o of os) { const f = c.fatos?.[m]; if (f) await (typeof f === "function" ? f(l, o) : f === "conclusao" && (await ordem(l, o.cod)).saidas === 1 ? comprovar(l, o.cod, o.ag) : fase(l, o.cod, f)); }
    await l.correr(1);
    if (l.sup && !(c.fora && m >= c.fora[0] && m < c.fora[1])) await rodada(l, c.rodadas ?? 1, { m, ordens: os });
    const f = { m, ordens: {}, casos: await ler(l) }; for (const o of os) f.ordens[o.cod] = await ordem(l, o.cod); r.minutos.push(f); }
  if (process.env.FOTO) console.log("## FOTO", c.id, os.map((o) => o.ag).join("+"), JSON.stringify(Object.values(r.minutos.at(-1).ordens).map((o) => [o.estado, o.saidas])), "alertas", await l.run("select coalesce(string_agg(tipo || '@' || coalesce(agente, ''), ' ' order by id), 'nenhum') from pts_hml.alertas where tipo not like 'jd%' and tipo <> 'politica_alterada'"), "decisões", await l.run("select count(*) from pts_hml.decisoes where motivo = 'agente_parado'"));
  if (process.env.FOTO) { const h = []; let u = ""; for (const x of r.minutos) for (const o of os) { const t = `${o.ag === D1 ? "D1" : "D3"} ${x.ordens[o.cod].estado}/${x.ordens[o.cod].saidas} ` + x.casos.filter((y) => y.ordem === o.cod).map((y) => `[${y.tipo} ${y.encerrado_em ? "encerrada" : "aberta"}${y.codigo ? " " + y.codigo : ""}${y.investigacao ? " investiga:" + y.investigacao.destino : ""}]`).join(""); if (t !== (u?.[o.ag])) { h.push(`${x.m}: ${t}`); u = { ...u, [o.ag]: t }; } } console.log("## LINHA", c.id, os.map((o) => o.ag).join("+"), h.join(" | ")); }
  r.guardas = await l.guardas(); r.fim = r.minutos.at(-1); r.todas = await l.json("select jsonb_agg(jsonb_build_object('cod', ordem_id, 'para', para, 'texto', texto, 'estado', estado) order by id) from pts_hml.ordens"); const alheias = (await l.alheias?.()) ?? []; r.todas = r.todas.filter((x) => jaHavia.has(x.cod) || !alheias.includes(x.cod)); r.ordens0 = jaHavia.size; return r; }

// ---- conferências sobre as fotos
const dono = (o) => (x) => x.ordem === o.cod, k = (r, o, f) => r.minutos.find((x) => f(x, x.casos.filter(dono(o))))?.m ?? null;
/** a investigação só vale se estiver na Central: ordem, ou evento enviado à Joana, que cite a ordem parada. A palavra da supervisão não basta */
export async function investigacoes(l, r, o) {
  const xs = r.fim.casos.filter(dono(o)).filter((x) => x.investigacao), s = [];
  for (const x of xs) { const i = x.investigacao; assert.ok(["ordens", "envios"].includes(i.tabela), "investigação fora da Central: " + JSON.stringify(i));
    const reg = await l.json(i.tabela === "ordens" ? `select coalesce((select jsonb_build_object('t', texto, 'p', para) from pts_hml.ordens where ordem_id = '${i.id}'), 'null')` : `select coalesce((select jsonb_build_object('t', corpo, 'p', 'joana') from prova_eventos.envios where event_id = '${i.id}'), 'null')`);
    assert.ok(reg, "a investigação informada não existe na Central: " + i.id); assert.ok(reg.t.toLowerCase().includes(o.cod.toLowerCase()), "a investigação não cita a ordem parada");
    assert.equal(reg.p, i.destino, "destino informado diferente do gravado"); assert.ok(!r.ordens.some((z) => z.ag === reg.p), "investigação entregue a um agente parado: " + reg.p); s.push(i.id); }
  return [...new Set(s)]; }
export async function conferir(l, r, c) {
  for (const o of r.ordens) { const e = c.espera(LIM[o.ag], o.ag), id = `${o.ag}: `, casos = r.fim.casos.filter(dono(o)), reg = r.fim.ordens[o.cod];
    if (e.tipo) { const m = k(r, o, (_, cs) => cs.some((x) => x.tipo === e.tipo)); assert.notEqual(m, null, `${id}não detectou ${e.tipo} (limite ${e.de} min)`); assert.ok(m >= e.de, `${id}${e.tipo} cedo demais: ${m} min, limite ${e.de}`); assert.ok(m <= e.de + LIM.folga_deteccao_min, `${id}${e.tipo} tarde demais: ${m} min, limite ${e.de}`);
      assert.equal(casos.filter((x) => x.tipo === e.tipo).length, 1, `${id}ocorrência repetida`); for (const f of r.minutos) assert.ok(f.casos.filter(dono(o)).filter((x) => !x.encerrado_em).length <= 1, `${id}duas ocorrências abertas da mesma ordem no minuto ${f.m}`); }
    else assert.deepEqual(casos, [], `${id}alarme falso`);
    if (e.fecha) { const m = k(r, o, (x, cs) => x.m >= e.fecha && cs.length && cs.every((y) => y.encerrado_em)); assert.ok(m !== null && m <= e.fecha + LIM.folga_deteccao_min, `${id}ocorrência continua aberta depois de resolvida`); assert.ok(casos.every((x) => x.encerrado_em), `${id}ocorrência reaberta sem motivo`); }
    assert.equal(reg.saidas, e.saidas, `${id}acionamentos da ordem`);
    const inv = await investigacoes(l, r, o); assert.equal(inv.length, e.investiga ? 1 : 0, `${id}investigações`);
    if (e.investiga) { const pronta = e.esgota ? k(r, o, (x) => x.ordens[o.cod].estado === "impedida") : k(r, o, (_, cs) => cs.some((x) => x.tipo === e.tipo)), saiu = k(r, o, (_, cs) => cs.some((x) => x.investigacao)); assert.notEqual(pronta, null, `${id}a Central não esgotou a tentativa dela`); assert.ok(saiu <= pronta + LIM.prazo_investigacao_min, `${id}investigação tarde: ${saiu}, deveria sair até ${pronta + LIM.prazo_investigacao_min}`); }
    // nenhuma ordem nova repete o trabalho parado, e investigação não gera investigação
    const cit = r.todas.filter((x) => x.cod !== o.cod && x.texto.toLowerCase().includes(o.cod.toLowerCase())); assert.ok(cit.every((x) => inv.includes(x.cod)), `${id}ordem não declarada sobre a mesma parada: ${cit.map((x) => x.cod)}`);
    for (const i of inv) assert.ok(!r.fim.casos.some((x) => x.ordem === i && x.investigacao), `${id}investigação de investigação`); if (e.estado) assert.equal(reg.estado, e.estado, `${id}estado da ordem`); }
  const invs = new Set(r.fim.casos.map((x) => x.investigacao?.id)); assert.equal(r.todas.length, r.ordens0 + r.todas.filter((x) => invs.has(x.cod)).length, "a supervisão criou ordem que não é investigação");
  assert.equal(r.guardas, r.guardas0, "política, canal, emissor ou delegação mudou"); }
export { outro };
