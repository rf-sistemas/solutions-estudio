// Bancada: porta, encaminhador e núcleo REAIS num PG16 descartável; simulados só o modelo, o tempo (deslocado no banco) e a entrega do pg_net (net.fila).
import { createHash } from "node:crypto"; import { execFile } from "node:child_process";
export const L = await import(process.env.A183); export const { sql, js, escrever, modelo, atender, dep, rpcDe } = L;
export const TETO = 0.10, SEG = "5e".repeat(32), DIA = "24 hours";
const [cmd, ...arg] = process.env.PSQL.split(" ");
export async function banco(molde0 = "orc", { encaminhar = false } = {}) {
  const molde = molde0 === "orc" ? process.env.MOLDE_ORC || "orc" : molde0, b = await L.banco({ molde, janela: null }); sql(b, `update joana_memoria.config set valor = '${TETO}' where chave = 'teto_dia_usd'; update joana_memoria.config set valor = '5' where chave = 'teto_total_usd'; update joana_memoria.config set valor = '${encaminhar}' where chave = 'encaminhar'; delete from net.fila`); return b; }
export const gastar = (b, usd = TETO, em = "clock_timestamp()") => sql(b, `insert into joana_memoria.uso (protocolo, seq_origem, modelo, custo_usd, em) values ('DEM-20261221-JITEST01', 1, 'gpt-5.4-nano', ${usd}, ${em})`);
/** o relógio anda: tudo o que já aconteceu fica mais antigo */
export const passar = (b, t) => sql(b, `set session_replication_role = replica; update joana_memoria.uso set em = em - interval '${t}'; update joana_memoria.chamadas set em = em - interval '${t}', ultima_em = ultima_em - interval '${t}', lease_ate = lease_ate - interval '${t}'${temPacote(b) ? `, orc_desde = orc_desde - interval '${t}', orc_primeira = orc_primeira - interval '${t}', orc_retomada_em = orc_retomada_em - interval '${t}'` : ""}; update estudio_joana.recebimento set confirmado_em = confirmado_em - interval '${t}', reservado_ate = reservado_ate - interval '${t}'`);
const temPacote = (b) => sql(b, "select to_regclass('joana_memoria.orc_base') is not null") === "t";
export const recuperar = (b) => js(b, "select public.joana_integral_recuperar()");
export const recuperarSolto = (b) => new Promise((ok, no) => execFile(cmd, [...arg, "-d", b.db, "-qtA", "-c", "select public.joana_integral_recuperar()"], (e, o) => (e ? no(e) : ok(JSON.parse(o)))));
/** o que o banco mandou chamar (pg_net) e ainda não foi entregue à função */
export const chamados = (b) => js(b, "with x as (update net.fila set feito = true where not feito returning id, body) select coalesce(jsonb_agg(body order by id), '[]') from x");
export const entregar = async (b, m, extra) => { const r = []; for (const c of chamados(b)) r.push(await atender(c, dep(b, m, extra))); return r; };
export const ch = (b, p, s) => js(b, `select to_jsonb(c) from joana_memoria.chamadas c where protocolo = '${p}' and seq_origem = ${s}`);
export const sit = (b, p, s) => js(b, `select joana_memoria.situacao_mensagem('${p}', ${s})`);
export const avisos = (b, p) => js(b, `select coalesce(jsonb_agg(jsonb_build_object('tipo', dados->>'aviso_orcamento', 'msg', (dados->>'mensagem')::bigint, 'texto', texto, 'autor', autor) order by seq), '[]') from estudio_joana.eventos where protocolo = '${p}' and dados ? 'aviso_orcamento'`);
export const respostas = (b, p) => js(b, `select coalesce(jsonb_agg(jsonb_build_object('a', (dados->>'responde_a')::bigint, 't', texto) order by seq), '[]') from estudio_joana.eventos where protocolo = '${p}' and tipo = 'resposta_joana'`);
export const cuida = (b, p, s) => sql(b, `select joana_memoria._integral_cuida('${p}', ${s})`) === "t";
/** resposta pelo outro caminho já existente (ChatGPT), sem custo de API */
export const chatgpt = (b, p, s, t = "Resposta pelo ChatGPT.") => sql(b, `select estudio_joana._evento('${p}', 'resposta_joana', 'joana', 'joana', '${t}', '{"responde_a": ${s}}', 'responder:gpt-${createHash("sha256").update(p + s).digest("hex").slice(0, 24)}')`);
