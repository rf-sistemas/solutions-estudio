/* Reserva da integração da marcação e prévia do D6 (ramo claude/d6-aprovacao-visual, 4820b1a). NÃO é uma cópia das ferramentas.
 * O que existe aqui: (1) o lugar na tela (aba Prévia, botão "Marcar e comparar"), (2) a tradução PROPOSTA dos eventos do D6
 * (formato sol.aprovacao-visual/1, INTEGRACAO.md §3 do D6) em ações do fluxo, que hoje só é MOSTRADA e nunca executada.
 * LIGADO = false: nenhuma decisão do D6 move a demanda. Ligar depende da aprovação do Renato e da integração do D6.
 */
(function (raiz) {
  "use strict";
  const LIGADO = false;
  const D6 = { commit: "4820b1a", ramo: "claude/d6-aprovacao-visual", pagina: "../aprovacao-visual/prototipo/index.html?embutido=1", formato: "sol.aprovacao-visual/1" };
  // Tradução do evento do D6 para a ação do fluxo (proposta). Aprovação visual NUNCA vira aprovação do commit nem publicação.
  function traduzir(ev, trabalho) {
    if (!ev || ev.origem !== "sol-d6" || ev.formato !== D6.formato) return { ignorar: true, motivo: "mensagem fora do formato do D6" };
    const d = ev.dados || {};
    if (d.publicacao_autorizada === true) return { ignorar: true, motivo: "o D6 nunca autoriza publicação; mensagem recusada" };
    if (ev.tipo === "decisao" && d.decisao === "solicitar_ajustes") return { acao: "pedirCorrecao", args: { id: trabalho, texto: "Ajustes pedidos na aprovação visual (D6): " + (d.nota || "ver imagem marcada") } };
    if (ev.tipo === "decisao" && d.decisao === "rejeitar") return { acao: "pedirCorrecao", args: { id: trabalho, texto: "Rejeitada na aprovação visual (D6): " + (d.nota || "") } };
    if (ev.tipo === "decisao" && d.decisao === "aprovar") return { acao: "evidencia_teste", args: { id: trabalho, nota: "aprovação visual do D6 como evidência do teste humano" }, nunca: ["aprovar", "publicar"] };
    if (ev.tipo === "envio") return { acao: "anexar", args: { id: trabalho, hash_marcada: d.hash_marcada }, observacao: "anexar a imagem marcada (PNG) ao trabalho" };
    return { ignorar: true, motivo: "evento sem ação no fluxo: " + ev.tipo };
  }
  const API = { LIGADO, D6, traduzir };
  if (typeof module !== "undefined" && module.exports) module.exports = API; else raiz.EncaixeD6 = API;
})(typeof globalThis !== "undefined" ? globalThis : this);
