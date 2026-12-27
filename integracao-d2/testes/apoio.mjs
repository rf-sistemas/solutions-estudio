// Bancada real do D1 (Central, PTS, canal do D3, nativa, retorno e janelas) com o D2 ao lado. Simulados: modelo, /fire, GitHub, passkey, sessões dos agentes e relógio.
import assert from "node:assert/strict"; import { execFileSync } from "node:child_process";
export const Q = await import(process.env.JRT + "/apoio.mjs"); export const { R, H, N, A, D1, D3, sql, js, ordens, fins, sit, ret, parecer, d3, drenar } = Q, D2 = "desenvolvedor-2", TOKEN = "ab".repeat(32);
// segredos fictícios do canal do D2, com os nomes que a Central procura; o disparo simulado é o mesmo do D1. disparosD2 guarda o que saiu
const URL2 = "https://api.anthropic.com/v1/claude_code/routines/trigLABD2/fire", SEG2 = { CENTRAL_FIRE_URL_DESENVOLVEDOR_2: URL2, CENTRAL_FIRE_TOKEN_DESENVOLVEDOR_2: "token-d2" }, get0 = globalThis.Deno.env.get, fetch0 = globalThis.fetch;
export const disparosD2 = []; globalThis.Deno.env.get = (k) => (k in SEG2 ? SEG2[k] : get0(k));
globalThis.fetch = async (u, o) => { if (String(u) !== URL2) return fetch0(u, o); disparosD2.push({ corpo: JSON.parse(o.body), aut: o.headers.Authorization }); return new Response('{"type":"routine_fire"}', { status: 200 }); };
export const LIM = { [D1]: { janela: 6, dia: 24, horas: 12 }, [D2]: { janela: 6, dia: 12, horas: 12 }, [D3]: { janela: 6, dia: 24, horas: 12 } };
const [cmd, ...arg] = process.env.PSQL.split(" "); export const X = process.env.X;
export const rodar = (b, f, antes = []) => { try { return execFileSync(cmd, [...arg, "-d", b.db ?? b, "-qtA", "-v", "ON_ERROR_STOP=1", ...antes.flatMap((a) => ["-c", a]), "-f", `${X}/d2_${f}.sql`], { encoding: "utf8", stdio: "pipe" }); } catch (e) { return "ERRO " + (/ERROR:\s+(.*)/.exec(String(e.stderr)) || [, String(e.stderr)])[1]; } };
export const ligar = (b) => rodar(b, "ligar", [`set d2.token_sha256 = '${TOKEN}'`]);
export async function banco({ on = true, molde = process.env.MOLDE_D2 || "d2", agentes = on ? LIM : Q.LIM } = {}) {
  const b = await Q.banco({ molde, agentes: Q.LIM }); if (on) { const r = ligar(b); assert.ok(!r.startsWith("ERRO"), r); await H.medida(b, [D1, D2, D3]); const q = await H.delegar(b, { agentes }, { agora: Date.now() + 1500 }); assert.equal(q.status, 201, JSON.stringify(q)); } return b; }
export const PED = (a, t = "desenvolva um filtro por data na tela de demandas do Estúdio.") => `Encaminhe ao ${a}: ${t}`;
export const SES2 = "0b9831a8-e5f3-5635-ba6f-aa501789631f";
export const fase2 = (b, c, f, det = "x", o = {}) => b.central("fase", { emissor: o.emissor ?? "d2-hml", codigo: c, fase: f, detalhe: det, sessao: o.sessao ?? SES2 });
export const entrega = (o, c = "b", repo = "rf-sistemas/solutions-estudio") => `feito\nENTREGA: repo=${repo} ramo=entrega/${o.toLowerCase()} commit=${c.repeat(40)}`;
export async function trabalhar2(b, ord, det = entrega(ord), fim = "conclusao") { for (const f of ["recebida", "sessao_iniciada", "execucao"]) assert.equal((await fase2(b, ord, f)).status, 201, f); const r = await fase2(b, ord, fim, det); assert.equal(r.status, 201, JSON.stringify(r)); }
export async function minuto(b, n = 1, passo = 1) { for (let k = 0; k < n; k++) { Q.passar(b, passo); await H.medida(b, [D1, D2, D3]); await H.rodada(b); await A.ciclo(b); await R.agenda(b); } }
/** o pedido do titular ao agente, até a ordem acionada */
export async function pedir(b, quem = "D2", texto = PED(quem), p = N.pedido(b), { janela = true } = {}) { const ag = quem === "D1" ? D1 : D2;
  if (janela && !H.abertas(b).some((j) => ag in j.ag)) await H.jan(b, ag);   // na função real quem pede é o encaminhador (garantir), dentro da mesma delegação
  const c = await N.conversar(b, p, texto), i = N.intencao(b, p); return { p, ...c, i, ord: i?.ordem_id, tarefa: i?.tarefa }; }
export async function auditoria(b, x) { await drenar(b); for (let k = 0; k < 8 && !ordens(b, x.tarefa).some((o) => o.para === D3 && o.fires && o.estado === "acionada"); k++) await minuto(b, 1, k ? 8 : 1); const a = ordens(b, x.tarefa).filter((o) => o.para === D3).pop(); assert.ok(a?.fires, "o D3 não foi acionado: " + JSON.stringify([sit(b, x.ord), ret(b, x.ord)?.motivo])); return a.codigo; }
export const para = (b, t) => ordens(b, t).map((o) => `${o.para}:${o.tipo}:${o.fires}`);
export const falas = (b, p) => js(b, `select coalesce(jsonb_agg(texto order by seq), '[]') from estudio_joana.eventos where protocolo = '${p}' and fonte like 'retorno:%'`);
