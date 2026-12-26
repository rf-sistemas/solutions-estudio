// D5 · apoio: o laboratório do D8 (sem alteração de regra) + delegação assinada com a passkey FICTÍCIA e a rodada real do D4
import { novo as n0, psql, D1, D3, T, EV } from "./.lab.mjs";
const DL = await import(process.env.D5_CLIENTE);
const PK = await import(process.env.D5_ASSINAR);
export { D1, D3, T, EV, psql };
const J = JSON.stringify, lit = (o) => `$d5l$${J(o)}$d5l$::jsonb`;
let k = 0;
export const cod = () => "ORD-20261226-D5" + String(++k).padStart(6, "0");
export async function novo(o) { const l = await n0(o); l.jj = (op, p = {}) => l.json(`select public.joana_janelas('${op}', ${lit(p)})`); l.lit = lit; return l; }
export const AG = { [D1]: { janela: 6, dia: 24, horas: 12 }, [D3]: { janela: 4, dia: 6, horas: 12 } };
export async function delegada({ agentes = AG, projetos = null, ...o } = {}) {
  const l = await novo(o); l.agentes = Object.keys(agentes);
  l.medir = (x = {}) => l.jj("verificar", { itens: l.agentes.flatMap((agente) => ["rotina", "ponte", "ordens_joana", "conector"].map((item) => ({ agente, item, ok: x[agente] !== item, motivo: x[agente] === item ? "sem_token" : "certo" }))) });
  await l.medir();
  const ord = DL.montarOrdem({ agentes, projetos, ate: null }, { ordem_id: cod() });
  const r = await l.jj("delegar", { origem: "painel", humano: "renato.couto", ord, assinatura: PK.assinarPasskey(DL.canonico(ord)) });
  if (r.status !== 201) throw new Error(J(r));
  const passar0 = l.passar; l.falta = {};
  l.passar = async (m) => {
    const i = `- interval '${m} minutes'`; await passar0(m);
    await l.cru(`update pts_hml.jd_janelas set em = em ${i}; update pts_hml.janelas set encerrada_em = encerrada_em ${i}; update pts_hml.jd_agentes set pausado_em = pausado_em ${i}, retomado_em = retomado_em ${i}; update pts_hml.jd_eventos set em = em ${i}`);
    await l.medir(l.falta);
  };
  // o ciclo da função: dispara o que a rodada soltou
  l.fogos = [];
  l.fogo = async () => {
    const ids = (await l.run("select id from pts_hml.ordens where estado = 'pendente' and reacionar")).split("\n").filter(Boolean);
    for (const id of ids) l.fogos.push(await l.json(`select public.pts_central_d4('acionar_seguro', '{"id": ${id}}')`).catch((e) => ({ erro: e.message })));
  };
  l.correr = async (m, antes) => { for (let i = 0; i < m; i++) { await l.passar(1); await antes?.(i); l.rod = await l.jj("rodada"); await l.fogo(); await l.minuto(); } };
  return l;
}
export const ver = async (l) => ({
  sit: await l.json("select coalesce(jsonb_agg(to_jsonb(s)), '[]') from retomada_d8.situacao() s"),
  eventos: l.ok().map((e) => [e.data.porque, e.data.lembrete, ...e.data.desenvolvedores.map((d) => `${d.agente}:${d.ordens}/${d.tarefas}/saldo${d.saldo}`)]),
  ciclo: await l.ciclo(),
  jan: await l.json("select coalesce(jsonb_agg(jsonb_build_object('id',id,'ag',agentes,'esc',escopo,'fim',motivo_fim) order by id),'[]') from pts_hml.janelas"),
});
export const p = async (n, f) => { try { console.log("##", n, "\n", J(await f(), null, 1).replace(/\n\s+/g, " ")); } catch (e) { console.log("##", n, "ERRO", e.message); } };
