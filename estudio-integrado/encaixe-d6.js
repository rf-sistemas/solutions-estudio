/* Encaixe da marcação e prévia do D6 (ramo claude/d6-aprovacao-visual, código definitivo @1922bd5, guia a8471a0; adaptador e ponte iguais aos da
 * etapa 3 @e94c52e). NÃO é uma cópia das ferramentas do D6.
 * Até a etapa anterior este arquivo trazia uma tradução própria dos eventos do D6. O D6 publicou o adaptador dele
 * (aprovacao-visual/integracao/adaptador-d8.js, testado 8/8 contra o núcleo do D8), então a tradução daqui foi RETIRADA
 * para não repetir componente: o plano de ações vem sempre do AdaptadorD8 do D6.
 * O que fica aqui é só a cola do lado do D8:
 *   1) carregar o adaptador, a ponte da marcação (d6-no-estudio.js) e, da etapa 4, a ponte "Navegar e capturar"
 *      (captura/captura-no-estudio.js), só com ?d6=1 e se os arquivos existirem;
 *   2) converter as intenções do plano do D6 (chamadas diretas ao núcleo) em ações da fila de saída do D8 (com chave);
 *   3) LIGADO = false: o plano é mostrado e nunca executado. Ligar depende da aprovação do Renato.
 */
(function (raiz) {
  "use strict";
  const LIGADO = false;
  const D6 = { commit: "a5df514", ramo: "claude/d6-integridade-anexos", formato: "sol.aprovacao-visual/1",
    ponte: "../aprovacao-visual/integracao/d6-no-estudio.js", adaptador: "../aprovacao-visual/integracao/adaptador-d8.js",
    pagina: "../aprovacao-visual/prototipo/index.html",
    captura: "../aprovacao-visual/captura/captura-no-estudio.js", paginaCaptura: "../aprovacao-visual/captura/index.html",
    sistemaExemplo: "../aprovacao-visual/captura/sistema-exemplo/index.html" };   // sistema FICTÍCIO do D6, só para a prévia
  const situacao = { pedido: false, carregado: false, captura: false, erro: null };

  // intenção do AdaptadorD8 ({acao, args:[usuario, trabalho, ...]}) -> ação da fila de saída do D8 ({acao, args:{...}})
  function paraFila(intencao) {
    const [, id, x] = intencao.args || [];
    if (intencao.acao === "pedirCorrecao") return { acao: "pedirCorrecao", args: { id, texto: String(x || ""), anexos: [] } };
    if (intencao.acao === "registrarTeste") return { acao: "registrarTeste", args: { id, commit: x && x.commit, itens: (x && x.itens) || [] } };
    throw new Error("ação fora das permitidas ao D6: " + intencao.acao);   // aprovar e publicar nunca passam por aqui
  }
  function planoNaFila(plano) {
    if (!plano || plano.publicacao_autorizada !== false) throw new Error("plano do D6 sem publicacao_autorizada:false");
    return plano.intencoes.map(paraFila);
  }

  function script(src, attrs) {
    return new Promise((ok, falhou) => {
      const s = raiz.document.createElement("script"); s.src = src; Object.entries(attrs || {}).forEach(([k, v]) => s.setAttribute(k, v));
      s.onload = ok; s.onerror = () => falhou(new Error("não encontrado: " + src)); raiz.document.head.appendChild(s);
    });
  }
  async function carregar() {
    situacao.pedido = new URLSearchParams(raiz.location.search).get("d6") === "1";
    if (!situacao.pedido || situacao.carregado) return situacao;
    try {
      await script(D6.adaptador);
      await script(D6.ponte, { "data-d6": D6.pagina });
      situacao.carregado = true;
      await script(D6.captura, { "data-captura": D6.paginaCaptura }).then(() => (situacao.captura = true), () => {});   // etapa 4 (opcional)
    } catch (e) { situacao.erro = "ferramentas do D6 não encontradas em ../aprovacao-visual/ (ainda não integradas)"; }
    return situacao;
  }

  const API = { LIGADO, D6, situacao, paraFila, planoNaFila, carregar };
  if (typeof module !== "undefined" && module.exports) module.exports = API; else raiz.EncaixeD6 = API;
})(typeof globalThis !== "undefined" ? globalThis : this);
