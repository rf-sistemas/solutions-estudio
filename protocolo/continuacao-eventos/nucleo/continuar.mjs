// D1 · continuação por eventos (ORD-20261224-TT7KRC11) — liga prova_eventos.dev_fila ao coordenador do D4. Não é outro despachante:
// quem calcula, assina, emite e aciona é coordenar() (coordenacao-d4), na mesma vez exclusiva e com todas as travas dele.
// O evento só diz "houve um fato"; a autorização sai do plano COORDENA/1 e da JANELA/2 assinados, conferidos de novo em cada rodada.
// O laço da janela (autonomia-d4/coordenacao/laco.mjs) não roda junto: seria um segundo emissor. Dele vem só autorizacao().
import { randomUUID } from "node:crypto";
import { coordenar } from "../../../coordenacao-d4/nucleo/coordenador.mjs";
import { autorizacao } from "../../../autonomia-d4/coordenacao/disparador.mjs";
const MAX_RODADAS = 3, TENTATIVAS_VEZ = 5, VEZ = /na vez/, SEM_JANELA_S = 300;
const dormir = (ms) => new Promise((ok) => setTimeout(ok, ms));

/** O que a rodada fez pelo item da proposta a que o evento pertence. Só relata; nada aqui decide. */
export function desfecho(ev, r) {
  const item = r.plano.demandas.find((d) => d.tarefa === ev.tarefa && d.id.startsWith(ev.proposta + "-") && !/-(AUD|COR)\d$/.test(d.id)), id = item?.id ?? ev.proposta, da = (x) => x === id || x?.startsWith(id + "-");
  const emitidas = r.emitidas.filter((x) => da(x.demanda)).map((x) => ({ codigo: x.codigo, para: x.para })), cod = new Set(emitidas.map((x) => x.codigo));
  const acionadas = r.acionadas.filter((x) => cod.has(x.codigo)).map((x) => x.codigo), motivos = Object.fromEntries(Object.entries(r.motivos).filter(([d]) => da(d)));
  const recusa = r.recusas.find((x) => x.proposta === ev.proposta)?.motivo, situacao = item?.situacao ?? null;
  const tipo = recusa ? "parada" : emitidas.length ? "proxima_ordem" : ["aprovada_pelo_auditor", "em_decisao"].includes(situacao) ? "decisao_do_renato" : "espera";
  return { tipo, situacao, emitidas, acionadas, ...(recusa ? { recusa } : {}), ...(item?.motivo ? { motivo: item.motivo } : {}), ...(Object.keys(motivos).length ? { motivos } : {}) };
}

/**
 * Uma chamada = tratar os eventos novos. opc.agenda = true é a rodada periódica do D4 pela mesma porta: roda mesmo sem evento, é a recuperação.
 * @param {{ rpc:Function, assinar:Function, disparar:Function, conferirPasskey:Function }} portas  as mesmas do coordenador
 * @param {{ registro:any[], agenda?:boolean, agora?:()=>Date, esperaMs?:number }} opc
 */
export async function continuar(portas, opc) {
  const dono = "continuacao:" + randomUUID(), ce = (op, p = {}) => portas.rpc("pts_d1_continuacao", op, { dono, ...p });
  const voltar = (evs, motivo, espera_s) => evs.length ? ce("devolver", { atividades: evs.map((e) => e.atividade), motivo, ...(espera_s === undefined ? {} : { espera_s }) }) : null;
  const rodadas = [], tratados = [], devolvidos = []; let agenda = opc.agenda === true;
  for (let i = 0; i < MAX_RODADAS; i++) {   // o que chegou durante a rodada entra na seguinte
    const { ligado, eventos: todos } = await ce("pegar");
    if (!ligado && !agenda) return { executou: false, motivo: "continuação por eventos desligada ou ausente" };
    if (!todos.length && !agenda) break;
    let eventos = [], r = null;
    try {
      // janela aberta, com folga e escopo fechado que inclua a tarefa. Sem isso o evento espera; não vira ordem nem gasta tentativa
      const a = todos.length ? await autorizacao({ situacao: () => portas.rpc("pts_central_janela", "situacao") }, opc) : null;
      eventos = todos.filter((e) => a?.vigente && a.tarefas.includes(e.tarefa));
      const fora = todos.filter((e) => !eventos.includes(e)), motivo = a?.vigente ? "tarefa fora do escopo assinado da janela" : a?.motivo;
      if (fora.length) { await voltar(fora, motivo, SEM_JANELA_S); devolvidos.push(...fora.map((e) => ({ ordem: e.ordem, motivo }))); }
      if (!eventos.length && !agenda) continue;
      for (let t = 0; t < TENTATIVAS_VEZ; t++) {
        r = await coordenar(portas, opc);
        if (r.executou || !VEZ.test(r.motivo ?? "")) break;
        await dormir(opc.esperaMs ?? 2000);
      }
    } catch (e) {   // queda no meio: a próxima chamada recalcula do banco e retoma a mesma ordem
      const m = "falha na rodada: " + String(e.message).slice(0, 200); await voltar(eventos.length ? eventos : todos, m);
      return { executou: rodadas.length > 0, erro: m, rodadas, tratados, devolvidos };
    }
    agenda = false; rodadas.push(r);
    const parou = !r.executou ? r.motivo : r.coordenacao !== "ligada" ? "coordenação " + r.coordenacao : null;
    if (parou) { await voltar(eventos, parou, VEZ.test(parou) ? 0 : SEM_JANELA_S); devolvidos.push(...eventos.map((e) => ({ ordem: e.ordem, motivo: parou }))); break; }
    const res = Object.fromEntries(eventos.map((e) => [e.atividade, desfecho(e, r)]));
    if (eventos.length) await ce("concluir", { resultados: res });
    tratados.push(...eventos.map((e) => ({ ordem: e.ordem, fase: e.fase, ...res[e.atividade] })));
  }
  return { executou: rodadas.some((r) => r.executou), rodadas, tratados, devolvidos };
}

/** Quem atende a campainha do banco: só POST; o corpo não é lido. Chamar à toa custa uma leitura da fila e não produz ordem. */
export async function atender(req, portas, opc) {
  if (req.method !== "POST") return new Response(null, { status: 405 });
  const r = await continuar(portas, { ...opc, agenda: false });
  return Response.json({ executou: r.executou, tratados: r.tratados?.length ?? 0 }, { status: r.erro ? 500 : 200 });
}
