// As duas bancadas reais juntas: R = retorno nativo (f47eb85), H = janelas delegadas (ecd1db1). Simulados: modelo, /fire, GitHub, passkey, sessões dos agentes e relógio.
import assert from "node:assert/strict";
export const R = await import(process.env.RNT + "/apoio.mjs"), H = await import(process.env.JDP + "/testes/apoio.mjs");
export const { N, A, D1, D3, sql, js, ordens, fins, sit, ret, parecer, entrega, d1, d3, drenar, agenda } = R;
export const LIM = { [D1]: { janela: 6, dia: 24, horas: 12 }, [D3]: { janela: 4, dia: 24, horas: 12 } };
/** a delegação assinada em vigor, retorno nativo ligado, nenhuma janela do Renato */
export async function banco({ molde = process.env.MOLDE_JR || "jr", agentes = LIM, projetos } = {}) {
  const b = await R.nova(molde); b.jj = (op, p = {}) => R.rpcDe(b)("joana_janelas", { op, p });
  b.run("update pts_hml.config set valor = valor #- '{desenvolvedor-3,motivo}' || jsonb_build_object('desenvolvedor-3', (valor->'desenvolvedor-3') || '{\"bloqueado\": false}') where chave = 'central_politica'; update joana_memoria.config set valor = 'true' where chave = 'encaminhar'");
  R.arquivo(b, "ligar.sql"); Object.assign(R.gh, { msg: "Claude-Session: session_D1", status: 200, chamadas: 0 });
  await H.medida(b, [D1, D3]); const r = await H.delegar(b, { agentes, ...(projetos ? { projetos } : {}) }); assert.equal(r.status, 201, JSON.stringify(r)); return b; }
export const passar = (b, min) => { H.passar(b, min); const i = `- interval '${min} min'`; b.run(`set session_replication_role = replica; update joana_memoria.retornos set em = em ${i}, entrou_em = entrou_em ${i}, atualizado_em = atualizado_em ${i}, fila_em = fila_em ${i}, proxima_em = proxima_em ${i}, reserva_ate = reserva_ate ${i}; update joana_memoria.retorno_ordens set em = em ${i}; update pts_hml.ordem_atividade set em = em ${i}`); };
/** um minuto do que roda sozinho: a rodada das janelas, o ciclo da função pts-hml e a agenda da nativa. passo = quantos minutos de relógio */
export async function minuto(b, n = 1, passo = 1) { for (let k = 0; k < n; k++) { passar(b, passo); await H.medida(b, [D1, D3]); await H.rodada(b); await A.ciclo(b); await agenda(b); } }
export const abertas = (b, ag) => H.abertas(b).filter((j) => ag in j.ag).length;
export const janelas = (b, ag) => js(b, `select coalesce(jsonb_agg(jsonb_build_object('motivo', z.motivo, 'fim', j.motivo_fim) order by j.id), '[]') from pts_hml.janelas j join pts_hml.jd_janelas z on z.janela = j.id where z.agente = '${ag}'`);
export const precisa = (b, ag) => sql(b, `select coalesce(pts_hml._jd_precisa('${ag}'), '-')`);
/** até o parecer: pedido do titular → D1 entrega → D3 audita. semD1: a janela do D1 fecha por falta de trabalho enquanto o D3 audita */
export async function ateParecer(b, { semD1 = true, veredito = "CORRIGIR" } = {}) {
  await H.jan(b, D1); const x = await R.pedir(b, R.PEDIDO, { listar: false }); await d1(b, x.ord); await drenar(b); 
  for (let k = 0; k < 6 && !ordens(b, x.tarefa).some((o) => o.para === D3 && o.fires); k++) await minuto(b);
  x.aud = ordens(b, x.tarefa).find((o) => o.para === D3 && o.fires)?.codigo; assert.ok(x.aud, "o D3 não foi acionado: " + JSON.stringify([sit(b, x.ord), ret(b, x.ord)?.motivo, janelas(b, D3)]));
  if (semD1) { for (let k = 0; k < 8; k++) { passar(b, 10); await H.medida(b, [D1, D3]); await H.rodada(b); await agenda(b); }   // o D3 auditando por 80 min: a sessão dele é simulada de uma vez no fim, por isso o ciclo que cobra abertura de sessão não roda aqui
    assert.equal(abertas(b, D1), 0, "a janela do D1 devia ter fechado: " + JSON.stringify(janelas(b, D1))); }
  if (veredito) { await d3(b, x.aud, parecer(veredito, x.aud)); await drenar(b); } return x; }
export const corr = (b, x) => ordens(b, x.tarefa).filter((o) => o.para === D1 && o.codigo !== x.ord);
