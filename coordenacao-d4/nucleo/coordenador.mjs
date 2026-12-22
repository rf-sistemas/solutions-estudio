// D4 · coordenação pela Joana — uma rodada: confere assinaturas → liga o que o Renato autorizou → roda o despachante que já existe
// (acionamento-d4) → anota por que cada item espera → a Joana avisa na conversa. Não guarda nada em memória e não chama IA.
// Portas injetadas: rpc (banco), assinar (chave da Joana, delegação vigente), disparar (canal do agente), conferirPasskey (chave fixada do Renato).
import { rodada } from "../../acionamento-d4/nucleo/despachante.mjs";
import { ESPECIALIDADES } from "../../acionamento-d4/nucleo/pecas.mjs";
const RE_DEM = /^(PRP-\d{8}-[0-9A-F]{8})-\d(?:-(?:AUD|COR)\d)?$/;
/** cada agente ganha uma área só dele: o item vai para quem a proposta assinada diz, não para outro com a mesma especialidade */
export const especialidades = Object.fromEntries(Object.entries(ESPECIALIDADES).map(([id, e]) => [id, { areas: [...e.areas, "so:" + id] }]));

/** @param {{ rpc:Function, assinar:Function, disparar:Function, conferirPasskey:(corpo:string, assinatura:any)=>Promise<string|null> }} portas
 *  @param {{ registro:any[], agora?:()=>Date, validadeH?:number, dono?:string }} opc */
export async function coordenar(portas, opc) {
  const co = (op, p = {}) => portas.rpc("pts_d4_coordenacao", op, p), agora = opc.agora ?? (() => new Date());
  if ((await co("ligado")).ligado !== true) return { executou: false, motivo: "coordenação desligada ou ausente" };
  // 1. a assinatura é conferida AQUI de novo, contra a chave fixada: linha gravada por fora da rota não vira ordem
  const validas = new Map(), recusas = [], ligadas = [];
  for (const a of await co("autorizadas")) {
    const m = !a.corpo?.includes(` ${a.proposta} `) || !a.corpo.includes(` sha256:${a.texto_sha256} `) ? "assinatura de outro conteúdo" : await portas.conferirPasskey(a.corpo, a.assinatura);
    if (m) { recusas.push({ proposta: a.proposta, motivo: m }); continue; }
    validas.set(a.proposta, a);
    if (a.ligada || !a.vigente) continue;
    let r; try { r = await co("ligar", { proposta: a.proposta }); } catch (e) { r = { erro: String(e.message).slice(0, 300) }; }   // recusa do banco desfaz tudo
    if (r.status === 201) ligadas.push({ proposta: a.proposta, itens: r.itens }); else recusas.push({ proposta: a.proposta, motivo: r.erro });
  }
  // 2. a mesma rodada do despachante, com D1–D3 e o texto calculado pelo banco
  const motivos = {};
  const fluxo = {
    especialidades, livres: () => co("livres"), conclusoes: () => co("conclusoes"), acionaveis: () => co("acionaveis"), acionar: (id) => co("acionar", { id }),
    async preparar(d, ordem) {
      const prp = d.id.match(RE_DEM)?.[1];
      if (!prp) return /^desenvolvedor-[4-8]$/.test(ordem.para) ? ordem : { erro: "D1 a D3 só recebem ordem de proposta autorizada pelo Renato" };
      const a = validas.get(prp); if (!a) return { erro: "proposta sem assinatura válida do Renato" };
      const h = (Date.parse(a.autorizada_ate) - agora().getTime()) / 36e5; if (h < 0.5) return { erro: "a autorização vence em menos de 30 min: o Renato precisa assinar de novo" };
      const e = await co("esperada", { demanda: d.id }); if (e.erro) return e;
      return e.para === ordem.para && e.tipo === ordem.tipo && e.tarefa === ordem.tarefa ? { ...e, validadeH: h - 0.02 } : { erro: "a distribuição divergiu do que o Renato autorizou" };
    },
    emitir: (p) => RE_DEM.test(p.demanda.id) ? co("emitir", p) : portas.rpc("pts_d4_acionamento", "emitir", p),
  };
  const r = await rodada(portas, { ...opc, fluxo });
  // 3. motivo de cada espera, para a tela e para a Joana
  if (r.executou) {
    for (const x of [...r.plano.aguardando, ...r.plano.impedimentos.filter((i) => i.demanda), ...r.recusadas]) if (RE_DEM.test(x.demanda)) motivos[x.demanda] = x.motivo;
    const dem = await portas.rpc("pts_d4_acionamento", "demandas"), porCodigo = new Map(dem.map((d) => [d.codigo, d.dados.id]));
    for (const x of r.esperando) if (RE_DEM.test(porCodigo.get(x.codigo) ?? "")) motivos[porCodigo.get(x.codigo)] = x.motivo;
    await co("anotar", { motivos });
  }
  // 4. avisos da Joana na conversa
  const av = await co("comunicar");
  return { ...r, ligadas, recusas, motivos, avisos: av.avisos ?? [] };
}

/** texto JANELA/2 que cobre as tarefas em aberto, para o Renato assinar na tela da janela que já existe. Só sugere; não abre nada.
 *  politica = config central_politica; null = não há tarefa ou algum agente está bloqueado (a decisão é do Renato). */
export function sugerirJanela(itens, politica) {
  const ag = [...new Set([...itens.map((i) => i.para), "desenvolvedor-3"])], tarefas = [...new Set(itens.map((i) => i.tarefa).filter(Boolean))];
  const bloqueados = ag.filter((a) => politica?.[a]?.bloqueado !== false);
  if (!tarefas.length || tarefas.length > 10 || bloqueados.length) return { texto: null, bloqueados };
  const q = (a) => Math.min(politica[a].max_janela, a === "desenvolvedor-3" ? 2 * tarefas.length : 2 * itens.filter((i) => i.para === a).length);
  return { bloqueados, texto: `JANELA/2 ${ag.map((a) => `${a}=${q(a)}`).join(" ")} | teto24 ${ag.map((a) => `${a}=${politica[a].teto_24h}`).join(" ")} | escopo ${tarefas.join(",")}` };
}
