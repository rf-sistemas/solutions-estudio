// D6 · supervisão autônoma da Joana nativa. LABORATÓRIO. Quem decide é o banco (public.joana_supervisao); aqui só se assina e aciona o que ele reservou.
// Não chama modelo, não lê o texto do agente e não responde à conversa. A chave de ordens fica no fechamento, como no emissor do ciclo.
export const VERSAO_SUPERVISAO = "JOANA-SUPERVISAO/1";
const erro = (e) => String(e?.message || e).slice(0, 200), iso = (d) => new Date(d).toISOString().replace(/\.\d+Z$/, "Z");
const INVESTIGADORES = ["dev1-claude", "desenvolvedor-2"], REPO = "rf-sistemas/solutions-estudio";
/** a mesma sequência do ciclo: assinar ORD/1 → conferir com a custódia → travas do D4 → acionar. Só duas formas: reabrir a ordem parada, ou investigar */
export function criarEmissorSupervisao({ K, contexto, acionar, centralComTravas, conferirRoteamento, central, centralD4, chave, chaveId = "j1", agora = () => Date.now() }) {
  const comPorta = (porta) => { const ct = centralComTravas(central, centralD4); return (op, p) => (op === "emitir" ? porta.emitir(p) : op === "acionar_checar" ? porta.acionar(p) : ct(op, p)); };
  const motivoDe = (ac) => (ac?.acionado ? {} : { motivo: ac?.motivo || "HTTP " + ac?.status });
  const emitir = async (o, porta) => {
    if (!porta?.emitir || !porta?.acionar) return { motivo: "a porta do item não foi informada; nada foi emitido" };
    if (!chave) return { motivo: "a chave de ordens da Joana não está configurada nesta função" };
    const reabrir = o?.classe === "reabrir" && !o.para && !o.tipo && /^ORD-/.test(o.referencia ?? ""), investigar = o?.classe === "hml_baixo_risco" && o.tipo === "executar" && !o.referencia && INVESTIGADORES.includes(o.para);
    if (!reabrir && !investigar) return { motivo: "ordem fora do que a supervisão pode emitir" };
    if (investigar) { const rota = conferirRoteamento(o.para, o.texto, REPO); if (!rota.ok) return { motivo: rota.motivo }; }
    const ord = { versao: "ORD/1", emissor: "joana", chave_id: chaveId, emitida_em: iso(agora()), ...o };
    const assinatura = await K.assinarEd25519(ord, chave), v = await K.conferirOrdem(ord, assinatura, await contexto());
    if (!v.ok) return { motivo: "ordem recusada na conferência: " + v.motivo };
    const ct = comPorta(porta), r = await ct("emitir", { ord, assinatura, conferida: true, origem: "joana_mcp", rotina: "joana-nativa-supervisao", humano: "joana" });
    if (r?.status !== 201) return { motivo: "recusada: " + (r?.erro || r?.status) };
    if (!r.acionar) return { motivo: r.sem_acionamento || "emitida sem acionamento" };
    return motivoDe(await acionar(ct, reabrir ? r.id_referida : r.id));   // reabrir aciona a ordem ANTIGA, nunca a de controle
  };
  emitir.acionar = async (a, porta) => motivoDe(await acionar(comPorta(porta), a.id));
  return emitir;
}
export function criarSupervisao({ rpc, segredo, emitir }) {
  const porta = (op, x = {}) => rpc("joana_supervisao", { op, p: { segredo, ...x } });
  async function tratar(item) {
    let s = await porta("reservar", { item });
    if (s?.abrir_janela) {   // as janelas delegadas decidem; se não abrirem, o item espera
      try { await rpc("joana_janelas", { op: "abrir", p: { agente: s.abrir_janela, origem: "rotina", motivo: "investigação de ordem parada" } }); } catch { /* quem decide é a releitura abaixo */ }
      s = await porta("reservar", { item, janela_tentada: true }); }
    if (!s?.reserva) return { item, status: s?.status ?? null, estado: s?.item?.estado ?? null, codigo: s?.item?.codigo ?? s?.codigo ?? null };
    const reserva = s.reserva, p = { emitir: (emissao) => porta("emitir_ordem", { item, reserva, emissao }), acionar: () => porta("acionar_ordem", { item, reserva }) }; let motivo = null;
    try { motivo = (s.acionar ? await emitir.acionar(s.acionar, p) : await emitir(s.ordem, p))?.motivo ?? null; } catch (e) { motivo = "falha na emissão: " + erro(e); }
    const f = () => porta("concluir", { item, reserva, motivo }); let c; try { c = await f(); } catch { c = await f(); }   // resposta perdida: a Central diz o que existe
    return { item, status: c?.status ?? null, estado: c?.item?.estado ?? null, codigo: c?.item?.codigo ?? null };
  }
  /** uma chamada do banco. Um item por vez: falha em um não segura os outros */
  return async function rodada() { const s = await porta("prontas"); if (s?.status !== 200) return { status: s?.status ?? null, codigo: s?.codigo ?? null, feitos: [] };
    const feitos = []; for (const item of s.itens || []) { try { feitos.push(await tratar(item)); } catch (e) { feitos.push({ item, erro: erro(e) }); } } return { status: 200, feitos }; };
}
