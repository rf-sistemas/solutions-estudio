// Laboratório da v1.8.3: Joana nativa (código real) sobre a Central, o PTS e o canal do Estúdio reais num PG16 descartável. Simulados: modelo, /fire, painel e busca.
import assert from "node:assert/strict"; import { execFile, execFileSync } from "node:child_process"; import { promisify } from "node:util"; import { createHash, randomBytes } from "node:crypto";
const { X, PSQL, FONTE } = process.env, [cmd, ...arg] = PSQL.split(" "), exec = promisify(execFile);
export const A = await import(X + "/apoio.mjs");
const F = process.env.FUNCAO || new URL("../funcao/", import.meta.url).href;
export const { atender } = await import(F + "atender.mjs"), { criarEncaminhador } = await import(F + "encaminhar.mjs"), { criarEmissor } = await import(F + "emissor.mjs");
const { conferirRoteamento } = await import(FONTE + "/supabase/functions/mcp-estudio-v21/roteamento.ts");
export const D1 = "dev1-claude", TITULAR = "00000000-0000-4000-a000-00000000a001", BRUNO = "00000000-0000-4000-a000-00000000b002", SESSAO = "5791cc39-e21a-54d8-a213-77ab49cf0b4d";
export const PEDIDO = "Encaminhe ao D1: desenvolva um filtro por data na tela de demandas do Estúdio.";
const lit = (v) => (v !== null && typeof v === "object" ? `$j$${JSON.stringify(v)}$j$::jsonb` : `$j$${v}$j$`);
export const sql = (b, q) => execFileSync(cmd, [...arg, "-d", b.db, "-qtA", "-v", "ON_ERROR_STOP=1", "-c", q], { encoding: "utf8" }).trim();
export const js = (b, q) => JSON.parse(sql(b, q) || "null");
/** RPC como o supabase-js faz: papel service_role e argumentos com nome */
export const rpcDe = (b) => async (fn, a = {}) => {
  if (fn === "joana_integral_painel") return { status: 500 }; if (fn === "joana_memoria_busca") return { status: 200, total: 0, itens: [] };
  try { return JSON.parse((await exec(cmd, [...arg, "-d", b.db, "-qtA", "-v", "ON_ERROR_STOP=1", "-c", `set role service_role; set request.jwt.claims = '{"role":"service_role"}'; select public.${fn}(${Object.entries(a).map(([k, v]) => `${k} => ${lit(v)}`).join(", ")})`])).stdout.trim()); }
  catch (e) { throw new Error((/ERROR:\s+(.*)/.exec(e.stderr) || [, e.message])[1]); } };
let nd = 0;
export async function banco({ ligado = true, janela = { [D1]: 6 }, escopo = null, molde = "jn183" } = {}) {
  A.prep(); const b = await A.novo({ molde, janela: null, ligado: false }); b.escopo = escopo;
  if (molde === "jn183" && ligado) b.run("update joana_memoria.config set valor = 'true' where chave = 'encaminhar'");
  if (janela) await abrir(b, janela, escopo); return b;
}
export const abrir = async (b, ag, escopo = null) => { const r = await A.abrir(b, ag, escopo); assert.equal(r.status, 201, JSON.stringify(r)); return r; };
export function pedido(b, { quem = TITULAR, projeto = "teste", visual = null } = {}) {
  const prot = "DEM-20261225-LAB" + String(++nd).padStart(5, "0");
  b.run(`with d as (insert into public.demandas (projeto, titulo) values ('${projeto}', 'pedido fictício') returning id) insert into estudio_joana.pedidos (protocolo, pedido_id, demanda, projeto, solicitante, solicitante_nome, texto_sha256, demanda_visual, revisao_visual)
    select '${prot}', 'ped-${randomBytes(12).toString("hex")}', d.id, '${projeto}', '${quem}', 'Fictício', '${"0".repeat(64)}', ${visual ? `'${visual}', 'R1'` : "null, null"} from d`); return prot;
}
export const escrever = (b, prot, texto, tipo = "mensagem_solicitante") => Number(sql(b, `select estudio_joana._evento('${prot}', '${tipo}', 'solicitante', 'x', $t$${texto}$t$, '{}', 'lab:${randomBytes(8).toString("hex")}')->>'seq'`));
export const emissor = (b, extra = {}) => { A.C.ligarJanela(b.jan); return criarEmissor({ K: A.K, contexto: A.C.contexto, acionar: A.C.acionar, centralComTravas: A.centralComTravas, conferirRoteamento, central: b.central, centralD4: b.d4, chave: A.joPem, ...extra }); };
/** r6: o contrato que a função manda, montado do texto GRAVADO. autorizada = seq da mensagem que autoriza (a própria, se for o comando) */
export const aut = (b, seq, por = "comando", autorizada = seq) => { const h = (s) => sql(b, `select encode(sha256(convert_to(texto, 'UTF8')), 'hex') from estudio_joana.eventos where seq = ${s}`); return { por, seq: autorizada, sha256: h(autorizada), pedido_sha256: h(seq) }; };
// ---- modelo simulado: roteiro de passos; "texto" ou { chama: nome, args }. Guarda tudo o que recebeu
export const modelo = (...passos) => { const vistos = []; let i = 0; const f = async function* (p) { vistos.push(p); const s = passos[Math.min(i++, passos.length - 1)];
  if (typeof s === "string") yield { type: "response.output_text.delta", delta: s }; else if (s.cai) throw new Error("modelo caiu");
  else yield { type: "response.output_item.done", item: { type: "function_call", call_id: "c" + i, name: s.chama || "encaminhar_desenvolvimento", arguments: JSON.stringify(s.args) } };
  yield { type: "response.completed", response: { usage: { input_tokens: 10, output_tokens: 5 } } }; }; f.vistos = vistos; return f; };
export const CHAMA = { args: { titulo: "Filtro por data na tela de demandas", objetivo: "Filtro por data inicial e final na tela de demandas, com teste do filtro vazio e do intervalo invertido." } };
export const OK = "Pedido recebido: filtro por data na tela de demandas.";
export const dep = (b, m, { rpc = rpcDe(b), emitir = emissor(b) } = {}) => ({ rpc, modelo: m, segredo: "segredo-de-teste", baixar: async () => null, agora: () => Date.now(), sha256hex: async (t) => createHash("sha256").update(t).digest("hex"), encaminhar: criarEncaminhador({ rpc, emitir }) });
/** a mensagem do titular atendida pela Joana nativa; devolve o resultado, a resposta gravada na conversa e o modelo */
export async function conversar(b, prot, texto, m = modelo(CHAMA, OK), extra = {}) { const seq = escrever(b, prot, texto), r = await atender({ protocolo: prot, seq }, dep(b, m, extra)); return { r, seq, m, resposta: resposta(b, prot, seq) }; }
export const resposta = (b, prot, seq) => sql(b, `select texto from estudio_joana.eventos where protocolo = '${prot}' and tipo = 'resposta_joana' and dados->>'responde_a' = '${seq}'`);
export const conta = (b, prot) => js(b, `select jsonb_build_object('tsk', (select count(*) from pts_hml.tarefas where envelope #>> '{tarefa,demanda}' = (select demanda::text from estudio_joana.pedidos where protocolo = '${prot}')), 'vinculos', (select count(*) from estudio_joana.encaminhamentos where protocolo = '${prot}'),
  'ord', (select count(*) from pts_hml.ordens o join estudio_joana.encaminhamentos e on e.tarefa = o.tarefa where e.protocolo = '${prot}'), 'respostas', (select count(*) from estudio_joana.eventos where protocolo = '${prot}' and tipo = 'resposta_joana'),
  'intencoes', (select count(*) from joana_memoria.intencoes where protocolo = '${prot}'), 'fire', (select count(*) from pts_hml.acionamentos_central a join pts_hml.ordens o on o.id = a.ordem join estudio_joana.encaminhamentos e on e.tarefa = o.tarefa where e.protocolo = '${prot}'))`);
export const intencao = (b, prot) => js(b, `select to_jsonb(i) from joana_memoria.intencoes i where protocolo = '${prot}' order by seq desc limit 1`);
export const UM = { tsk: 1, vinculos: 1, ord: 1, respostas: 1, intencoes: 1, fire: 1 }, NADA = { tsk: 0, vinculos: 0, ord: 0, respostas: 1, intencoes: 0, fire: 0 };
export const fase = (b, c, f, det = "x") => b.central("fase", { emissor: D1, codigo: c, fase: f, detalhe: det, sessao: SESSAO });
/** solta a trava de 90 s da mensagem, como o tempo faria */
export const soltar = (b) => b.run("update joana_memoria.chamadas set lease_ate = null, tentativas = 1; alter table joana_memoria.intencoes disable trigger intencoes_protegidas; update joana_memoria.intencoes set reserva_ate = now() - interval '1 second' where reserva_ate is not null; alter table joana_memoria.intencoes enable trigger intencoes_protegidas");
