// Emissão das ordens do ciclo de retorno (D1, ORD-20261226-20J7DD0T): a MESMA sequência de emissor.mjs da v1.8.3 (assinar ORD/1 → conferir com a custódia → travas do D4 → acionar),
// com dois destinos possíveis em vez de um: D3 auditar e D1 executar. A chave fica no fechamento. "emitir" e a cancela do disparo só passam pela porta do evento.
const iso = (d) => new Date(d).toISOString().replace(/\.\d+Z$/, "Z");
const DESTINO = { "desenvolvedor-3": { tipo: "auditar", repositorio: "rf-sistemas/solutions-tests" }, "dev1-claude": { tipo: "executar", repositorio: "rf-sistemas/solutions-estudio" }, "desenvolvedor-2": { tipo: "executar", repositorio: "rf-sistemas/solutions-estudio" } };
export function criarEmissorCiclo({ K, contexto, acionar, centralComTravas, conferirRoteamento, central, centralD4, chave, chaveId = "j1", agora = () => Date.now() }) {
  const comPorta = (porta) => { const ct = centralComTravas(central, centralD4); return (op, p) => (op === "emitir" ? porta.emitir(p) : op === "acionar_checar" ? porta.acionar(p) : ct(op, p)); };
  const motivoDe = (ac) => (ac?.acionado ? {} : { motivo: "o agente não foi acionado: " + (ac?.motivo || "HTTP " + ac?.status) });
  const emitir = async (o, porta) => {
    if (!porta?.emitir || !porta?.acionar) return { motivo: "a porta do evento não foi informada; nada foi emitido" };
    if (!chave) return { motivo: "a chave de ordens da Joana não está configurada nesta função" };
    const d = DESTINO[o.para]; if (!d || o.tipo !== d.tipo || o.classe !== "hml_baixo_risco") return { motivo: "ordem fora do que o ciclo pode emitir" };
    const rota = conferirRoteamento(o.para, o.texto, d.repositorio); if (!rota.ok) return { motivo: rota.motivo };
    const ord = { versao: "ORD/1", ordem_id: o.ordem_id, emissor: "joana", chave_id: chaveId, emitida_em: iso(agora()), expira_em: o.expira_em, classe: o.classe, para: o.para, tipo: o.tipo, tarefa: o.tarefa, texto: o.texto };
    const assinatura = await K.assinarEd25519(ord, chave), v = await K.conferirOrdem(ord, assinatura, await contexto());
    if (!v.ok) return { motivo: "ordem recusada na conferência: " + v.motivo };
    const ct = comPorta(porta), r = await ct("emitir", { ord, assinatura, conferida: true, origem: "joana_mcp", rotina: "joana-nativa-retorno", humano: "joana" });   // "rotina": a exceção humana de ordens conhecidas (G-5) nunca vale aqui
    if (r?.status !== 201) return { motivo: "recusada: " + (r?.erro || r?.status) };
    if (!r.acionar) return { motivo: r.sem_acionamento || "emitida sem acionamento" };
    return motivoDe(await acionar(ct, r.id));
  };
  emitir.retomar = async (a, porta) => motivoDe(await acionar(comPorta(porta), a.id));   // a MESMA ordem, já na Central e nunca acionada
  return emitir;
}
