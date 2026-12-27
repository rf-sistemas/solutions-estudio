// Sobre a bancada do D2. O parecer e as mensagens são FICTÍCIOS. O canal do D3 é o real (Ed25519, cadeia e limites), inclusive para as notas.
import assert from "node:assert/strict"; import { randomBytes, sign } from "node:crypto";
export const L = await import(process.env.AQ2 + "/apoio.mjs"); const { Q, H, N, A, sql, js } = L; export const T = await import(process.env.TOOL);
const { parD3, hashD3: h, u64D3: u } = await import(process.env.X + "/apoio.mjs"), lim = await import(process.env.X + "/limites.mjs");
export const { D1, D2, D3, ordens, sit, ret, drenar } = L, COM_D2 = process.env.LADO === "d2";
export const EX = { [D1]: "D1", [D2]: "D2" };
export async function banco(modo = "exigir", { molde = process.env.MOLDE } = {}) {
  const b = COM_D2 ? await L.banco({ molde }) : await Q.banco({ molde }); if (modo) L.rodar(b, "modo", [`\\set modo ${modo}`]); if (modo) definir(b, modo); return b; }
export const definir = (b, modo) => sql(b, `update pts_hml.config set valor = jsonb_set(valor, '{modo}', '"${modo}"') where chave = 'material'`);
export const tarefa = (b, t) => js(b, `select public.pts_api('tarefa', jsonb_build_object('tarefa', '${t}', 'projetos', (select jsonb_agg(distinct projeto) from pts_hml.tarefas)))`);
/** nota comum na tarefa, pela mesma função da Central */
const emissorDe = { joana: "solutions-estudio", "dev1-claude": "dev1-claude", "desenvolvedor-3": "d3-hml" };
export function nota(b, t, por, texto) { const q = (s) => "$q$" + s + "$q$", r = js(b, `select public.pts_api('evento', jsonb_build_object('emissor', '${emissorDe[por]}', 'tarefa', '${t}', 'seq', (select seq + 1 from pts_hml.tarefas where id = '${t}'), 'por', '${por}', 'em', now(), 'corpo_sha', '${"0".repeat(64)}', 'evento', jsonb_build_object('tipo', 'nota', 'texto', ${q(texto)}::text)))`); return r; }
export const anexar = (b, t, por, texto, o = {}) => { const p = T.partir(texto, { marca: por === "joana" ? "Joana" : por, maxPartes: 99, ...o }); for (const n of p.notas) { const r = nota(b, t, por, n); assert.equal(r.status, 201, JSON.stringify(r)); } return p; };
async function canal(b, codigo, sessao, op, rota, corpo, args) {
  const f = lim.conferirCorpo({ ...lim.classificarRota("POST", rota) }, corpo, { agente: D3 }); assert.ok(!f.erro, f.erro);   // o limite real da Edge
  const cab = (await b.pd3("publico")).cabeca, txt = JSON.stringify(corpo), n = cab.n + 1; assert.ok(Buffer.byteLength(txt) <= lim.MAX_CORPO);
  const mensagem = ["LAB-D3/1", codigo, n, cab.hash, h(txt).toString("hex")].join("\n"), assinatura = u(sign(null, Buffer.from(mensagem), parD3.privateKey));
  return b.pd3("executar", { chave_id: "d3lab", criado_em: new Date().toISOString(), n, anterior: cab.hash, nonce: u(randomBytes(16)), hash: h(mensagem + assinatura).toString("hex"), mensagem, assinatura, corpo_hex: Buffer.from(txt).toString("hex"), rota, ordem: codigo, sessao: h(sessao).toString("hex").slice(0, 32), op, args }); }
/** a rotina do D3 inteira: fases, as notas do material (com a ordem ainda aberta) e a conclusão */
export async function d3(b, x, aud, conclusao, notas = []) {
  const s = "s-" + randomBytes(6).toString("hex"), fase = (f, d = "") => canal(b, aud, s, "fase", `/pts/v1/ordens/${aud}/fase`, { ordem: aud, sessao: s, fase: f, detalhe: d }, { fase: f, detalhe: d, sessao: s });
  for (const f of ["recebida", "sessao_iniciada", "execucao"]) assert.equal((await fase(f)).status, 201, f);
  for (const t of notas) { const seq = tarefa(b, x.tarefa).proximo_seq, c = { ordem: aud, sessao: s, tarefa: x.tarefa, seq_esperada: seq, por: D3, em: new Date().toISOString(), evento: { tipo: "nota", texto: t } };
    const r = await canal(b, aud, s, "evento", "/pts/v1/eventos", c, { tarefa: x.tarefa, seq, por: D3, em: c.em, evento: c.evento, corpo_sha: h(JSON.stringify(c)).toString("hex") }); assert.equal(r.status, 201, JSON.stringify(r)); }
  assert.equal((await fase("conclusao", conclusao)).status, 201); }
export const COMMIT = (c = "a") => c.repeat(40);
/** parecer fictício, do tamanho do maior real (9,4 mil caracteres), com o que hoje se perde: caminhos longos, linhas de código, blocos e o último item no fim */
export function parecer(ordem, { commit = COMMIT(), itens = ["B-1", "B-2", "B-3", "B-4", "B-5"], exige = [], documentos = [], bloco = true, alterar = (j) => j, enche = 1500 } = {}) {
  const corpo = `# Parecer fictício do D3\nOrdem ${ordem}, commit ${commit}.\n\n` + itens.map((i, k) => `## ${i} achado ${k + 1}\nArquivo \`exemplo-classificacao/textos-neutros-longos/caso-${k}.mjs\`, linha ${10 + k}.\n\`\`\`js\nconst frase${k} = "ação nº ${k} — não é pedido";  // “aspas”, emoji 🧪\n\`\`\`\nFrases que têm de passar:\n${Array.from({ length: Math.ceil(enche / 60) }, (_, n) => `- frase ${i}/${n}: pode me mostrar o relatório de ontem, por favor?`).join("\n")}\nCorreção pedida: ${i}-fim.\n`).join("\n");
  const j = alterar({ v: 1, ordem, commit, itens: itens.map((id) => ({ id, titulo: "achado " + id })), documentos, exige }); return corpo + (bloco ? `\n\`\`\`material\n${JSON.stringify(j, null, 1)}\n\`\`\`\n` : ""); }
export const conclusao = (aud, texto, v = "CORRIGIR", commit = COMMIT()) => `PARECER: ${v} ordem=${aud} commit=${commit} parecer=rf-sistemas/solutions-tests@${"e".repeat(40)}/pareceres/${aud}/PARECER.md sha256=${T.sha256(texto)}\n1. exemplo do B-1, ex.: "pode me mostrar"; ver exemplo-classificacao/textos-neutros-longos. Demais itens no parecer.`;
/** pedido do titular → D1 (ou D2) entrega → ordem do D3 acionada */
export async function ateAuditoria(b, { quem = "D1", texto, antes } = {}) {
  if (!COM_D2) { await H.jan(b, D1); const y = await Q.R.pedir(b, texto ?? Q.R.PEDIDO, { listar: false }); const x = { ...y }; await Q.d1(b, x.ord); x.aud = await esperarAud(b, x); return x; }
  const x = await L.pedir(b, quem, texto ? `Encaminhe ao ${quem}: ${texto}` : undefined); if (antes) await antes(x);
  if (quem === "D1") await Q.d1(b, x.ord); else await L.trabalhar2(b, x.ord, L.entrega(x.ord, "a")); x.aud = await esperarAud(b, x); return x; }
const minutos = async (b, n = 1, passo = 1) => { for (let k = 0; k < n; k++) { b.run(`set session_replication_role = replica; update joana_memoria.retorno_passos set em = em - interval '${passo} min'`); await (COM_D2 ? L.minuto(b, 1, passo) : Q.minuto(b, 1, passo)); } };   // a trilha do ciclo também envelhece
export const janelas = (b, ag) => Number(sql(b, `select count(*) from pts_hml.jd_janelas where agente = '${ag}'`)); export { minutos as minuto };
async function esperarAud(b, x) { await drenar(b); const a = () => ordens(b, x.tarefa).find((o) => o.para === D3 && o.fires); for (let k = 0; k < 10 && !a(); k++) await minutos(b, 1, k ? 8 : 1); assert.ok(a(), "o D3 não foi acionado: " + JSON.stringify([sit(b, x.ord), ret(b, x.ord)?.motivo])); return a().codigo; }
export const correcoes = (b, x, para = D1) => ordens(b, x.tarefa).filter((o) => o.para === para && o.codigo !== x.ord && o.tipo === "executar");
export async function ateCorrecao(b, x, para = D1, n = 8) { await drenar(b); for (let k = 0; k < n && !correcoes(b, x, para).some((o) => o.fires); k++) await minutos(b, 1, 11); return correcoes(b, x, para); }
export const fires = (b, ag) => Number(sql(b, `select count(*) from pts_hml.acionamentos_central where agente = '${ag}'`));
/** emissão pelo caminho do MCP da Joana (assina, confere, emitir_unico, acionar). O gatilho recusa com exceção */
export async function emitir(b, o) { try { return await A.emitir(b, { tipo: "executar", para: D1, ...o }); } catch (e) { return { recusada: String(e.message || e) }; } }
export const dump = (b) => sql(b, "select md5(string_agg(pg_get_functiondef(p.oid) || coalesce(p.proacl::text, ''), '' order by p.oid::regprocedure::text)) from pg_proc p where p.prokind = 'f' and p.pronamespace in (select oid from pg_namespace where nspname in ('joana_memoria', 'pts_hml', 'public'))") + "|" + sql(b, "select md5(string_agg(pg_get_triggerdef(oid), '' order by tgrelid::regclass::text, tgname)) from pg_trigger where not tgisinternal") + "|" + sql(b, "select md5(string_agg(chave || valor, '' order by chave)) from pts_hml.config where chave not like 'ancora%'");
