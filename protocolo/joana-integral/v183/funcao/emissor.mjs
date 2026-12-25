// v1.8.3: emissão da ordem pela MESMA sequência do ordem_emitir do MCP (assinar ORD/1 → conferir com a custódia → trava do D4 → acionar).
// Nada novo de permissão: as funções vêm do código que o MCP já importa (916b55f). A chave fica no fechamento: nunca vai ao modelo, ao banco ou ao log.
const iso = (d) => new Date(d).toISOString().replace(/\.\d+Z$/, "Z");
export function criarEmissor({ K, contexto, acionar, centralComTravas, conferirRoteamento, central, centralD4, chave, chaveId = "j1", agora = () => Date.now(), repositorio = "rf-sistemas/solutions-estudio" }) {
  /** o = ordem reservada pelo banco (joana_encaminhar 'reservar_ordem'). Erro ou incerteza: devolve o motivo; quem decide o estado é a Central */
  return async (o) => {
    if (!chave) return { motivo: "a chave de ordens da Joana não está configurada nesta função" };
    if (o.para !== "dev1-claude" || o.tipo !== "executar" || o.classe !== "hml_baixo_risco") return { motivo: "ordem fora do que a Joana nativa pode emitir" };
    const rota = conferirRoteamento(o.para, o.texto, repositorio); if (!rota.ok) return { motivo: rota.motivo };
    const ord = { versao: "ORD/1", ordem_id: o.ordem_id, emissor: "joana", chave_id: chaveId, emitida_em: iso(agora()), expira_em: o.expira_em, classe: o.classe, para: o.para, tipo: o.tipo, tarefa: o.tarefa, texto: o.texto };
    const assinatura = await K.assinarEd25519(ord, chave), v = await K.conferirOrdem(ord, assinatura, await contexto());
    if (!v.ok) return { motivo: "ordem recusada na conferência: " + v.motivo };
    // origem: a Central só conhece painel, joana_mcp e agente, e a guarda não muda; a marca "rotina" impede a exceção humana de ordens conhecidas (G-5 do D4)
    const ct = centralComTravas(central, centralD4), r = await ct("emitir", { ord, assinatura, conferida: true, origem: "joana_mcp", rotina: "joana-nativa", humano: "joana" });
    if (r?.status !== 201) return { motivo: "recusada pela Central: " + (r?.erro || r?.status) };
    if (!r.acionar) return { motivo: r.sem_acionamento || "emitida sem acionamento" };
    const ac = await acionar(ct, r.id); return ac?.acionado ? {} : { motivo: "o D1 não foi acionado: " + (ac?.motivo || "HTTP " + ac?.status) };
  };
}
