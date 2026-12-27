// Bancada real (Central, PTS, canal do D3, janelas, retorno, missão, D2) com a supervisão encaixada na função. Simulados: modelo, /fire, GitHub, passkey, sessões dos agentes e relógio.
import assert from "node:assert/strict"; import { execFileSync } from "node:child_process";
export const L = await import(process.env.AD2 + "/apoio.mjs"); export const { Q, R, H, N, D1, D2, D3, sql, js, ordens, sit, ret, drenar, PED } = L;
const [cmd, ...arg] = process.env.PSQL.split(" "), X = process.env.X, SEG = "5e".repeat(32), COM_D2 = "s_d2", SEM_D2 = "s_v24";
export const psql = (b, f, antes = []) => { try { return execFileSync(cmd, [...arg, "-d", b.db ?? b, "-qtA", "-v", "ON_ERROR_STOP=1", ...antes.flatMap((a) => ["-c", a]), "-f", `${X}/sup_${f}.sql`], { encoding: "utf8", stdio: "pipe" }); } catch (e) { return "ERRO " + (/ERROR:\s+(.*)/.exec(String(e.stderr)) || [, String(e.stderr)])[1]; } };
/** banco com a supervisão ligada. d2 = o D2 habilitado para receber trabalho */
export async function banco({ d2 = !process.env.SO_V24, modo = "agir", regras = {} } = {}) {
  const molde = process.env.MOLDE_S || COM_D2, b = await L.banco({ on: d2, molde: !d2 && !process.env.MOLDE_S ? SEM_D2 : molde });
  b.run(`update joana_memoria.config set valor = valor || '${JSON.stringify(regras)}' where chave = 'supervisao_regras'`);
  if (modo) { const r = psql(b, "ligar", [`set supervisao.modo = '${modo}'`]); assert.ok(!r.startsWith("ERRO"), r); } return b; }
export const itens = (b) => js(b, "select coalesce(jsonb_agg(to_jsonb(s) order by id), '[]') from joana_memoria.supervisao s"), item = (b) => itens(b).at(-1);
export const passos = (b, id) => js(b, `select coalesce(jsonb_agg(passo order by id), '[]') from joana_memoria.supervisao_passos where item = ${id}`);
export const falas = (b, p) => js(b, `select coalesce(jsonb_agg(texto order by seq), '[]') from estudio_joana.eventos where protocolo = '${p}' and fonte like 'supervisao:%'`);
export const ordem = (b, c) => js(b, `select to_jsonb(o) || jsonb_build_object('fires', (select count(*) from pts_hml.acionamentos_central a where a.ordem = o.id and a.resultado = 'aceito'), 'fases', (select jsonb_agg(a.fase order by a.id) from pts_hml.ordem_atividade a where a.ordem = o.id)) from pts_hml.ordens o where ordem_id = '${c}'`);
export const vivas = (b) => js(b, "select coalesce(jsonb_agg(ordem_id || ':' || para || ':' || estado order by id), '[]') from pts_hml.ordens where tipo <> 'controle'"), controles = (b, c) => Number(sql(b, `select count(*) from pts_hml.ordens where classe = 'reabrir' and referencia = '${c}'`));
/** anda o relógio de tudo, inclusive o da supervisão. val: anda também a validade assinada, para simular vencimento */
export const passar = (b, min) => { Q.passar(b, min); const i = `- interval '${min} min'`; b.run(`set session_replication_role = replica; update joana_memoria.supervisao set em = em ${i}, atualizado_em = atualizado_em ${i}, proxima_em = proxima_em ${i}, reserva_ate = reserva_ate ${i}; update joana_memoria.supervisao_passos set em = em ${i}; update joana_memoria.config set em = em ${i} where chave = 'supervisao'`); };
export const vencerEm = (b, c, min) => b.run(`set session_replication_role = replica; update pts_hml.ordens set expira_em = now() + interval '${min} min', ord = jsonb_set(ord, '{expira_em}', to_jsonb(to_char((now() + interval '${min} min') at time zone 'UTC', 'YYYY-MM-DD"T"HH24:MI:SS"Z"'))) where ordem_id = '${c}'`);
/** a rotina de 2 min e a entrega do pg_net à função real */
export const rodada = (b) => js(b, "select joana_memoria.supervisao_rodada()");
export async function entregar(b, { juntas = 1 } = {}) { const l = js(b, "with u as (update net.fila set feito = true where not feito and body->>'rodada' = 'supervisao' returning id) select coalesce(jsonb_agg(id), '[]') from u"); for (const _ of l) { const rs = await Promise.all(Array.from({ length: juntas }, () => R.http(b, { rodada: "supervisao" }, SEG))); for (const r of rs) assert.equal(r.status, 202); } return l.length; }
/** um passo da supervisão: retorno nativo termina, rodada, função */
export async function vigiar(b, o = {}) { await drenar(b); const r = rodada(b); await entregar(b, o); return r; }
/** n minutos do que roda sozinho, de verdade: janelas, ciclo da Central, agenda da nativa e supervisão */
export async function minutos(b, n = 1, passo = 2) { for (let k = 0; k < n; k++) { passar(b, passo); await H.medida(b, [D1, D2, D3]); await H.rodada(b); await L.A.ciclo(b); await R.agenda(b); await vigiar(b); } }
export const fase = (b, ag, c, f, det) => (ag === D2 ? L.fase2(b, c, f, det) : N.fase(b, c, f, det));
/** a sessão do agente recebe, abre e registra o fim. só: até a fase dita */
export async function sessao(b, ag, c, fim, det) { for (const f of ["recebida", "sessao_iniciada", "execucao"]) { const r = await fase(b, ag, c, f, "x"); assert.equal(r.status, 201, f + " " + JSON.stringify(r)); if (f === fim) return; } const r = await fase(b, ag, c, fim, det); assert.equal(r.status, 201, JSON.stringify(r)); }
export const TEC = "O arquivo de referência do filtro não foi encontrado no ramo; o teste base falha antes da mudança.";
export const diag = (o, res = "recuperavel", causa = "arquivo-em-outra-pasta") => `Li o ramo e a tarefa; o arquivo existe em outra pasta.\nDIAGNOSTICO: ordem=${o} resultado=${res} causa=${causa}`;
export const investigacao = (b) => js(b, "select to_jsonb(o) from pts_hml.ordens o where texto like '[finalidade: investigacao-%' order by id desc limit 1");
/** a Central impede por conta própria (o texto é o que a Central real escreve) */
export const centralImpede = (b, c, motivo, det) => sql(b, `select pts_hml._central_impedir(o, '${motivo}', $t$${det}$t$) from pts_hml.ordens o where ordem_id = '${c}'`);
export const MISSAO = "Sua missão é entregar duas prévias em laboratório: um relógio digital e um cronômetro, sem implantação e sem despesas.";
export const PLANO = { chama: "planejar_missao", args: { objetivo: "Entregar duas prévias em laboratório: relógio digital e cronômetro.", etapas: [{ titulo: "Prévia HTML do relógio digital", objetivo: "Arquivo index.html com relógio digital que atualiza a cada segundo, com teste do formato." }, { titulo: "Prévia HTML do cronômetro", objetivo: "Arquivo index.html com cronômetro iniciar/pausar/zerar, com teste do zerar." }] } };
export const missao = (b) => js(b, "select joana_memoria._missao_json(m) from joana_memoria.missoes m order by id desc limit 1");
