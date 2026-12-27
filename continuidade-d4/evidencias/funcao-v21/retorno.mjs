// Consumidor nativo de UM evento de conclusão ou impedimento (D1, ORD-20261226-20J7DD0T). Quem analisa e decide é o banco (public.joana_retorno); aqui só se confere a autoria, assina e aciona.
// Não chama modelo, não responde à conversa (C-9) e não lê o texto do agente.
export const VERSAO_RETORNO = "JOANA-RETORNO/1";
const erro = (e) => String(e?.message || e).slice(0, 200);
export function criarRetorno({ rpc, segredo, emitir, autoria }) {
  return async function tratar(atividade) {
    const porta = (op, x = {}) => rpc("joana_retorno", { op, p: { atividade, segredo, ...x } });
    const s = await porta("reservar"); if (!s?.reserva) return { feito: s?.status === 200, status: s?.status ?? null, item: s?.item ?? null };
    const reserva = s.reserva; let motivo = null, codigo = null, conferencia = null;
    try {
      if (s.conferir) {   // V-6: quem audita não pode ser quem fez
        let a; try { a = await autoria(s.conferir); } catch (e) { a = { verificado: false, d3: null, motivo: erro(e) }; }
        conferencia = { commit: s.conferir.commit, verificado: a?.verificado === true, d3: typeof a?.d3 === "boolean" ? a.d3 : null };
        if (conferencia.d3) codigo = "conflito_de_interesse"; else if (!conferencia.verificado && s.autoria !== "registrar") { codigo = "autoria"; motivo = a?.motivo || "sem detalhe"; } }
      if (!codigo) { const p = { emitir: (emissao) => porta("emitir_ordem", { reserva, emissao, conferencia }), acionar: () => porta("acionar_ordem", { reserva }) };
        motivo = (s.acionar ? await emitir.retomar(s.acionar, p) : await emitir(s.ordem, p))?.motivo ?? null; }
    } catch (e) { motivo = "falha na emissão: " + erro(e); }
    const f = () => porta("concluir_ordem", { reserva, motivo, codigo }); let c; try { c = await f(); } catch { c = await f(); }   // resposta perdida: a Central diz o que existe
    return { feito: c?.status === 200, status: c?.status ?? null, item: c?.item ?? null };
  };
}
