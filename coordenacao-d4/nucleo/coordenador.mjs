// D4 · coordenação pela Joana — uma rodada: confere assinaturas → liga o que o Renato autorizou → roda o despachante que já existe
// (acionamento-d4) → anota por que cada item espera → a Joana avisa na conversa. Não guarda nada em memória e não chama IA.
// Portas injetadas: rpc (banco), assinar (chave da Joana, delegação vigente), disparar (canal do agente), conferirPasskey (chave fixada do Renato).
import { rodada } from "../../acionamento-d4/nucleo/despachante.mjs";
import { ESPECIALIDADES } from "../../acionamento-d4/nucleo/pecas.mjs";
import { conferirProposta, conferirOrdem, commitAuditado } from "./conferencia.mjs";
const RE_DEM = /^(PRP-\d{8}-[0-9A-F]{8})-\d(?:-(?:AUD|COR)\d)?$/, D3 = "desenvolvedor-3";
const D4D8 = /^desenvolvedor-[4-8]$/, SO_PROPOSTA = "D1 a D3 só recebem ordem de proposta autorizada pelo Renato";
/** cada agente ganha uma área só dele: o item vai para quem a proposta assinada diz, não para outro com a mesma especialidade. D1 e D2 ficam só com ela:
 *  demanda comum da especialidade deles vai para quem pode recebê-la (D4 a D8). O D3 mantém a auditoria, que é a área das auditorias de proposta. */
export const especialidades = Object.fromEntries(Object.entries(ESPECIALIDADES).map(([id, e]) => [id, { areas: [...(D4D8.test(id) || id === D3 ? e.areas : []), "so:" + id] }]));
/** demanda comum que, pelo Registro e pela especialidade, só D1 a D3 atenderiam: não vira ordem sem proposta assinada. null = segue na distribuição */
export function semAutorizacao(registro, d) {
  if (RE_DEM.test(d.id) || d.para) return null;
  const papeis = d.tipo === "executar" ? ["executor", "infraestrutura"] : ["auditor", "revisor"];
  const aptos = registro.filter((a) => ESPECIALIDADES[a.id]?.areas.includes(d.area) && a.ordens?.tipos?.includes(d.tipo) && papeis.includes(a.papel)).map((a) => a.id);
  return aptos.length && !aptos.some((id) => D4D8.test(id)) ? { motivo: SO_PROPOSTA, para: aptos[0] } : null;
}

/** @param {{ rpc:Function, assinar:Function, disparar:Function, conferirPasskey:(corpo:string, assinatura:any)=>Promise<string|null> }} portas
 *  @param {{ registro:any[], agora?:()=>Date, validadeH?:number, dono?:string }} opc */
export async function coordenar(portas, opc) {
  const co = (op, p = {}) => portas.rpc("pts_d4_coordenacao", op, p), agora = opc.agora ?? (() => new Date());
  let ligada; try { ligada = (await co("ligado")).ligado === true; } catch { return { ...await rodada(portas, opc), coordenacao: "ausente" }; }   // não instalada: só o acionamento que já existe
  // 1. C-1: a cada rodada, o texto é refeito dos dados que serão usados e tem de ser o que a passkey assinou; limites, só os assinados.
  // Linha gravada ou mudada por fora da rota não vira ordem nem acionamento.
  const validas = new Map(), recusas = [], ligadas = [];
  for (const a of await co("autorizadas")) {
    let c; try { c = await conferirProposta(a, portas.conferirPasskey); } catch (e) { c = { erro: "proposta ilegível: " + String(e.message).slice(0, 100) }; }
    if (!c.erro && a.saldo?.erro) c = { erro: a.saldo.erro };
    if (!c.erro && (a.saldo.ordens > c.ordens || Number(a.saldo.custo_max_brl) > c.custo_max_brl)) c = { erro: "o banco usa limites maiores que os assinados" };
    if (c.erro) { recusas.push({ proposta: a.proposta, motivo: c.erro }); continue; }
    validas.set(a.proposta, { ...a, assinado: c });
    if (!ligada || a.ligada || Math.min(c.ate, Date.parse(a.autorizada_ate)) <= agora().getTime()) continue;
    let r; try { r = await co("ligar", { proposta: a.proposta }); } catch (e) { r = { erro: String(e.message).slice(0, 300) }; }   // recusa do banco desfaz tudo
    if (r.status === 201) ligadas.push({ proposta: a.proposta, itens: r.itens }); else recusas.push({ proposta: a.proposta, motivo: r.erro });
  }
  const recusada = new Map(recusas.map((x) => [x.proposta, x.motivo])), semProva = (prp) => "proposta sem assinatura válida do Renato" + (recusada.has(prp) ? ": " + recusada.get(prp) : "");
  const canal = await co("canal_d3"); let fila = null;
  /** a ordem que esta demanda pode gerar agora, ou por que não pode. Serve ao exame, antes de a sugestão ocupar a vez, e à emissão */
  const conferida = async (d, ordem) => {
    const prp = d.id.match(RE_DEM)?.[1];
    if (!prp) return D4D8.test(ordem.para) ? ordem : { erro: SO_PROPOSTA };
    if (!ligada) return { erro: "coordenação desligada" };
    const a = validas.get(prp); if (!a) return { erro: semProva(prp) };
    const h = (Math.min(a.assinado.ate, Date.parse(a.autorizada_ate)) - agora().getTime()) / 36e5; if (h < 0.5) return { erro: "a autorização vence em menos de 30 min: o Renato precisa assinar de novo" };
    if (a.saldo.usadas >= a.assinado.ordens) return { erro: `teto de ${a.assinado.ordens} ordens da autorização atingido: o Renato pode assinar um complemento` };
    const e = await co("esperada", { demanda: d.id }); if (e.erro) return e;
    const m = conferirOrdem(a, a.assinado.sha256, d.id, e); if (m) return { erro: m };
    if (d.commit_auditado && commitAuditado(e.texto) !== d.commit_auditado) return { erro: "a auditoria esperada é de outro commit" };
    if (e.para !== ordem.para || e.tipo !== ordem.tipo || e.tarefa !== ordem.tarefa) return { erro: "a distribuição divergiu do que o Renato autorizou" };
    return { ...e, validadeH: h - 0.02 };
  };
  // 2. a mesma rodada do despachante, com D1–D3 e o texto calculado pelo banco e refeito aqui. C-6: desligada, a rodada continua (vigia,
  // retomada e demandas comuns de D4 a D8); só as propostas ficam paradas.
  const fluxo = {
    especialidades, livres: () => co("livres"), conclusoes: () => co("conclusoes"), acionaveis: () => co("acionaveis"), acionar: (id) => co("acionar", { id }),
    async presas(ids) {
      const prp = ids.filter((id) => RE_DEM.test(id)); if (!prp.length) return {};
      const m = await co("presas", { ids: prp });
      for (const id of prp) { const p = id.match(RE_DEM)[1]; if (recusada.has(p)) m[id] = semProva(p); }
      return m;
    },
    /** D3 bloqueado na Central: a auditoria é emitida para a rotina dele buscar pelo canal segregado. Não depende de janela e não aciona. */
    async extras(plano, presas) {
      const d3 = opc.registro.find((a) => a.id === D3);
      if (!ligada || canal.canal !== "segregado" || d3?.situacao !== "ativo" || !d3.ordens?.tipos?.includes("auditar")) return [];
      const vivas = new Set(Object.values(await co("a_conferir")).map((o) => o.demanda)), saem = new Set(plano.sugestoes.map((s) => s.demanda));
      return plano.demandas.filter((d) => /-AUD\d$/.test(d.id) && RE_DEM.test(d.id) && d.situacao === "pendente" && !(d.id in presas) && !vivas.has(d.id) && !saem.has(d.id) && !d.autor_entrega?.includes(D3))
        .map((d) => ({ agente: D3, demanda: d.id, motivo: ["auditoria pelo canal segregado do D3 (Ed25519), sem acionamento"], ordem_proposta: { para: D3, tarefa: d.tarefa, tipo: "auditar", texto: "" } }));
    },
    semAutorizacao: (d) => semAutorizacao(opc.registro, d),
    async examinar(d, ordem) { const { erro } = await conferida(d, ordem); return erro ? { motivo: erro, solta: !RE_DEM.test(d.id) } : null; },
    async preparar(d, ordem) { const o = await conferida(d, ordem), prp = d.id.match(RE_DEM)?.[1]; if (prp && !o.erro) validas.get(prp).saldo.usadas++; return o; },
    emitir: (p) => RE_DEM.test(p.demanda.id) ? co("emitir", p) : portas.rpc("pts_d4_acionamento", "emitir", p),
    /** antes de acionar: ordem de proposta só com a proposta conferida NESTA rodada e com o texto que decorre dela */
    async conferir(o) {
      fila ??= await co("a_conferir"); const f = fila[o.codigo]; if (!f) return null;
      const a = validas.get(f.proposta); if (!a) return `acionamento recusado: ${f.estado === "autorizada" ? semProva(f.proposta) : "proposta " + f.estado}`;
      return conferirOrdem(a, a.assinado.sha256, f.demanda, f);
    },
  };
  const r = await rodada(portas, { ...opc, fluxo });
  // 3. motivo de cada espera, para a tela e para a Joana
  const motivos = {};
  if (r.executou) {
    for (const x of [...r.plano.aguardando, ...r.plano.impedimentos.filter((i) => i.demanda), ...r.recusadas]) if (RE_DEM.test(x.demanda)) motivos[x.demanda] = x.motivo;
    Object.assign(motivos, r.presas);
    for (const x of r.emitidas) delete motivos[x.demanda];
    const dem = await portas.rpc("pts_d4_acionamento", "demandas"), porCodigo = new Map(dem.map((d) => [d.codigo, d.dados.id]));
    for (const x of r.esperando) if (RE_DEM.test(porCodigo.get(x.codigo) ?? "")) motivos[porCodigo.get(x.codigo)] = x.motivo;
    await co("anotar", { motivos });
  }
  // 4. C-8: a Central registra no PTS os estados que os fatos dela provam. Só age se o D1 tiver aplicado a proposta C-8
  const estados = [];
  if (ligada && r.executou) for (const tarefa of (await co("estados")).tarefas ?? []) {
    let e; try { e = await co("estados", { tarefa }); } catch (x) { e = { falta: String(x.message).slice(0, 200) }; }
    if (e.gravados?.length || e.falta || e.erro) estados.push({ tarefa, gravados: e.gravados ?? [], falta: e.falta ?? e.erro ?? null });
  }
  // 5. avisos da Joana na conversa
  const av = ligada ? await co("comunicar") : {};
  return { ...r, coordenacao: ligada ? "ligada" : "desligada", ligadas, recusas, motivos, estados, avisos: av.avisos ?? [] };
}

/** texto JANELA/2 que cobre as tarefas em aberto, para o Renato assinar na tela da janela que já existe. Só sugere; não abre nada.
 *  politica = config central_politica; null = não há tarefa ou algum agente está bloqueado (a decisão é do Renato).
 *  canalD3 "segregado": o D3 não é acionado pela Central e fica fora da janela. */
export function sugerirJanela(itens, politica, canalD3 = "central") {
  const ag = [...new Set([...itens.map((i) => i.para), ...(canalD3 === "segregado" ? [] : [D3])])], tarefas = [...new Set(itens.map((i) => i.tarefa).filter(Boolean))];
  const bloqueados = ag.filter((a) => politica?.[a]?.bloqueado !== false);
  if (!tarefas.length || tarefas.length > 10 || bloqueados.length) return { texto: null, bloqueados };
  const q = (a) => Math.min(politica[a].max_janela, a === D3 ? 2 * tarefas.length : 2 * itens.filter((i) => i.para === a).length);
  return { bloqueados, texto: `JANELA/2 ${ag.map((a) => `${a}=${q(a)}`).join(" ")} | teto24 ${ag.map((a) => `${a}=${politica[a].teto_24h}`).join(" ")} | escopo ${tarefas.join(",")}` };
}
