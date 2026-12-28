// v1.8.3: emissão da ordem pela MESMA sequência do ordem_emitir do MCP (assinar ORD/1 → conferir com a custódia → trava do D4 → acionar).
// r2 (ORD-20261225-V4HTV0Q6): "emitir" e a cancela do disparo passam pela porta da intenção (porta.emitir/porta.acionar), que chama as mesmas
//   funções do D4 (emitir_unico, acionar_seguro, acionar_retomada) sob a trava da linha. Sem a porta, nada é emitido.
// Nada novo de permissão: as funções vêm do código que o MCP já importa (916b55f). A chave fica no fechamento: nunca vai ao modelo, ao banco ou ao log.
const iso = (d) => new Date(d).toISOString().replace(/\.\d+Z$/, "Z");
export function criarEmissor({ K, contexto, acionar, centralComTravas, conferirRoteamento, central, centralD4, chave, chaveId = "j1", agora = () => Date.now(), repositorio = "rf-sistemas/solutions-estudio" }) {
  const comPorta = (porta) => { const ct = centralComTravas(central, centralD4); return (op, p) => (op === "emitir" ? porta.emitir(p) : op === "acionar_checar" ? porta.acionar(p) : ct(op, p)); };
  const motivoDe = (ac, quem = "D1") => (ac?.acionado ? {} : { motivo: "o " + quem + " não foi acionado: " + (ac?.motivo || "HTTP " + ac?.status) });
  /** o = ordem reservada pelo banco (joana_encaminhar 'reservar_ordem'). Erro ou incerteza: devolve o motivo; quem decide o estado é a Central */
  const emitir = async (o, porta) => {
    if (!porta?.emitir || !porta?.acionar) return { motivo: "a porta da intenção não foi informada; nada foi emitido" };
    if (!chave) return { motivo: "a chave de ordens da Joana não está configurada nesta função" };
    if (!["dev1-claude", "desenvolvedor-2"].includes(o.para) || o.tipo !== "executar" || o.classe !== "hml_baixo_risco") return { motivo: "ordem fora do que a Joana nativa pode emitir" };
    const rota = conferirRoteamento(o.para, o.texto, repositorio); if (!rota.ok) return { motivo: rota.motivo };
    const ord = { versao: "ORD/1", ordem_id: o.ordem_id, emissor: "joana", chave_id: chaveId, emitida_em: iso(agora()), expira_em: o.expira_em, classe: o.classe, para: o.para, tipo: o.tipo, tarefa: o.tarefa, texto: o.texto };
    const assinatura = await K.assinarEd25519(ord, chave), v = await K.conferirOrdem(ord, assinatura, await contexto());
    if (!v.ok) return { motivo: "ordem recusada na conferência: " + v.motivo };
    // origem: a Central só conhece painel, joana_mcp e agente, e a guarda não muda; a marca "rotina" impede a exceção humana de ordens conhecidas (G-5 do D4)
    const ct = comPorta(porta), r = await ct("emitir", { ord, assinatura, conferida: true, origem: "joana_mcp", rotina: "joana-nativa", humano: "joana" });
    if (r?.status !== 201) return { motivo: "recusada pela Central: " + (r?.erro || r?.status) };
    if (!r.acionar) return { motivo: r.sem_acionamento || "emitida sem acionamento" };
    return motivoDe(await acionar(ct, r.id), o.para === "desenvolvedor-2" ? "D2" : "D1");
  };
  /** M-5: aciona a ordem que JÁ está na Central e nunca foi acionada (a = {id, codigo}); não assina nem emite nada */
  emitir.retomar = async (a, porta) => motivoDe(await acionar(comPorta(porta), a.id));
  return emitir;
}
