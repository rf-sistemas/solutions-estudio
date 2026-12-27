// Código real: função publicada (v21) + continuidade.mjs, canal, memória, busca, painel e Central reais no PG16 descartável. Simulado: o texto do modelo (roteiro) e o /fire.
import { execFile, execFileSync } from "node:child_process"; import { promisify } from "node:util"; import { createHash } from "node:crypto"; import { pathToFileURL } from "node:url";
export const N = await import(pathToFileURL(process.env.BASEV + "/testes/apoio183.mjs").href), { sql, js, TITULAR, BRUNO } = N; const F = process.env.FUNCAO;
export const { comContinuidade, frasesDuraveis, separador, lerAnotacao, MARCA } = await import(F + "continuidade.mjs");
const [cmd, ...arg] = process.env.PSQL.split(" "), exec = promisify(execFile), lit = (v) => (v !== null && typeof v === "object" ? `$j$${JSON.stringify(v)}$j$::jsonb` : `$j$${v}$j$`);
export const JOANA_MCP = "00000000-0000-4000-a000-00000000d0a1";
const chamar = async (b, claims, papel, fn, a) => { try { return JSON.parse((await exec(cmd, [...arg, "-d", b.db, "-qtA", "-v", "ON_ERROR_STOP=1", "-c", `set role ${papel}; set request.jwt.claims = '${JSON.stringify(claims)}'; set request.jwt.claim.sub = '${claims.sub || ""}'; select public.${fn}(${Object.entries(a).map(([k, v]) => `${k} => ${lit(v)}`).join(", ")})`], { maxBuffer: 1e8 })).stdout.trim()); } catch (e) { throw new Error((/ERROR:\s+(.*)/.exec(e.stderr) || [, e.message])[1]); } };
export const rpc = (b) => (fn, a = {}) => chamar(b, { role: "service_role" }, "service_role", fn, a);              // tudo real, inclusive busca e painel
export const renato = (b, op, p = {}) => chamar(b, { role: "authenticated", sub: TITULAR }, "authenticated", "joana_memoria_renato", { op, p });   // a tela "Memória da Joana"
export const chatgpt = (b, op, p = {}) => rpc(b)("joana_memoria_mcp", { op, p: { ...p, login_mcp: JOANA_MCP } });   // o que o conector do ChatGPT chama
export const papel = (b, p, fn, a) => chamar(b, { role: p, sub: TITULAR }, p, fn, a);
export const banco = (molde = process.env.MOLDE_CJ || "cj", o = {}) => N.banco({ molde, janela: null, ligado: false, ...o });
/** modelo de roteiro que também guarda os pedidos; um passo pode ser função do pedido (responde com o que achou no contexto) */
export const modelo = (...passos) => { const vistos = []; let i = 0; const f = async function* (p) { vistos.push(p); let s = passos[Math.min(i++, passos.length - 1)]; if (typeof s === "function") s = s(p);
  if (s && typeof s === "object") yield { type: "response.output_item.done", item: { type: "function_call", call_id: "c" + i, name: s.chama || "encaminhar_desenvolvimento", arguments: JSON.stringify(s.args) } };
  else for (let k = 0; k < s.length; k += 7) yield { type: "response.output_text.delta", delta: s.slice(k, k + 7) };
  yield { type: "response.completed", response: { usage: { input_tokens: 10, output_tokens: 5 } } }; }; f.vistos = vistos; return f; };
export const anota = (texto, ...itens) => `${texto}\n${MARCA} ${JSON.stringify({ itens })}`;
/** o titular fala; a Joana responde. sem = a função publicada como está hoje, sem a peça */
export async function falar(b, prot, texto, m = modelo("Certo."), { sem = false, porta = rpc(b), seq = null, rasc = [] } = {}) {
  const s = seq ?? N.escrever(b, prot, texto), espia = async (fn, a) => { if (fn === "joana_integral" && a.op === "rascunho") rasc.push(a.p.texto); return porta(fn, a); };
  const d = { ...N.dep(b, m, { rpc: espia }), sha256hex: async (t) => createHash("sha256").update(t).digest("hex") }, msg = { protocolo: prot, seq: s };
  const r = await N.atender(msg, sem ? d : comContinuidade(msg, d)); return { r, seq: s, m, rasc, prompt: m.vistos[0]?.instructions || "", resposta: N.resposta(b, prot, s) }; }
export const itens = (b, onde = "true") => js(b, `select coalesce(jsonb_agg(to_jsonb(s) order by id), '[]') from joana_memoria.estado s where ${onde}`);
export const arquivo = (b, f) => execFileSync(cmd, [...arg, "-1", "-d", b.db, "-q", "-v", "ON_ERROR_STOP=1", "-f", f === "isolamento.sql" && process.env.ISO?.endsWith(".sql") ? process.env.ISO : `${process.env.X}/cont/${f}`], { stdio: "pipe", encoding: "utf8" });
export const retrato = (b) => sql(b, `select md5(string_agg(x, '|' order by x)) from (select p.oid::regprocedure::text || md5(pg_get_functiondef(p.oid)) || coalesce(p.proacl::text, '') x from pg_proc p join pg_namespace n on n.oid = p.pronamespace where n.nspname in ('public', 'joana_memoria', 'estudio_joana', 'pts_hml') and p.prokind = 'f'
  union all select c.oid::regclass::text || c.relkind::text || coalesce(c.relacl::text, '') from pg_class c join pg_namespace n on n.oid = c.relnamespace where n.nspname in ('public', 'joana_memoria', 'estudio_joana', 'pts_hml') union all select 'cfg' || chave || valor::text from joana_memoria.config where chave <> 'indice_marca') z`);
export const recuperado = (t) => { const i = t.lastIndexOf("RECUPERADO DA MEMÓRIA DE LONGO PRAZO"), f = t.indexOf("CONTINUIDADE (o Renato", i); return t.slice(i, f < 0 ? undefined : f); };
export const como = (b, sub, fn, a) => chamar(b, { role: "authenticated", sub }, "authenticated", fn, a);
