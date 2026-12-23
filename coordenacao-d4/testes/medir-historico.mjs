// D4 · F-4: tempo de uma rodada conforme o histórico cresce. Uso (raiz): source coordenacao-d4/testes/base.sh; CLONE=$PWD PEND=1 N=16 node --experimental-strip-types coordenacao-d4/testes/medir-historico.mjs
import path from "node:path"; const { novo } = await import(path.join(process.env.CLONE, "coordenacao-d4/testes/lab.mjs"));
const l = await novo({ base: "cobase_d1", d3: false }), N = Number(process.env.N ?? 24), alvo = [0, N / 2, N];
const ped = l.pedir; let np = 0; l.pedir = (t) => ped(t ?? "Preciso que o botão Consultar número " + ++np + " fique azul " + Math.random() + " na tela.");
let feitos = 0; const usoPor = {};
async function ciclo() { await l.passar(1500); const c = await l.pronto(); await l.rodar(); await l.janela(c.prp); await l.rodar(); await l.entrega(); await l.rodar(); const a = (await l.ordens(c.prp)).find((o) => /-AUD/.test(o.demanda)); await l.parecer("APROVADO", { codigo: a.codigo }); await l.rodar(); await l.rpc("pts_central_janela", "encerrar", { motivo: "próxima" });
  await l.run(`set session_replication_role=replica; update pts_hml.d4_co_propostas set autorizada_ate = now() - interval '30 days'; set session_replication_role=origin`); }
async function medir() { const m = {}; const rpc = async (f, op, p) => { const t = performance.now(); try { return await l.rpc(f, op, p); } finally { const k = f + "." + op; m[k] = (m[k] ?? 0) + performance.now() - t; } };
  const t = performance.now(); const r = await l.rodar({ portas: { rpc } }); const tot = performance.now() - t; console.log(`ciclos=${feitos} rodada=${Math.round(tot)} ms recusas=${r.recusas?.length} | ` + Object.entries(m).sort((a, b) => b[1] - a[1]).slice(0, 9).map(([k, v]) => k.replace("pts_", "") + " " + Math.round(v)).join(" · ")); }
for (const n of alvo) { while (feitos < n) { await ciclo(); feitos++; } await medir(); await medir(); }
if (process.env.PEND) { // propostas autorizadas, ligadas, sem janela, vencidas com a ordem por sair
  for (let k = 0; k < N / 2; k++) { await l.passar(1500); await l.pronto(); } await l.rodar(); await l.run(`set session_replication_role=replica; update pts_hml.d4_co_propostas set autorizada_ate = now() - interval '30 days'`); feitos += " +" + N / 2 + " vencidas sem execução"; await medir(); await medir(); }
const d = "31 days"; await l.run(`set session_replication_role=replica; update pts_hml.d4_co_propostas set ligada_em = ligada_em - interval '${d}'; update pts_hml.d4_co_assinaturas set em = em - interval '${d}'; update pts_hml.d4_co_ordens set em = em - interval '${d}'; update pts_hml.ordens set atualizada_em = atualizada_em - interval '${d}'; update pts_hml.ordem_atividade set em = em - interval '${d}'`); feitos += ", parados há 31 dias"; await medir(); await medir();
await l.rot.fechar(); process.exit(0);
