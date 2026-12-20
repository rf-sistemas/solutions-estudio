/* Encaixe dos painéis móveis do D7 (commit 57d6a35, ramo claude/d7-paineis-estudio). NÃO é uma cópia do componente.
 * Esta tela usa a mesma estrutura da SOL v10 que o componente do D7 espera (.app, #lado, .chatcol, #devp, #btDev e as
 * classes semdev/recolhido do <body>). O componente só é carregado quando:
 *   1) a página é aberta com ?paineis=d7  (prévia para a aprovação visual do Renato), e
 *   2) os arquivos do D7 existem em ../paineis/ (depois da integração do D7, ou na prévia montada por bin/montar-previa.mjs).
 * Sem isso, nada muda: a tela segue o layout da SOL v10. Integração definitiva só depois da aprovação visual do Renato.
 */
(function (raiz) {
  "use strict";
  const D7 = { commit: "57d6a35", ramo: "claude/d7-paineis-estudio", js: "../paineis/estudio-paineis.js", css: "../paineis/estudio-paineis.css" };
  const ESTRUTURA = [".app", "#lado", ".chatcol", "#devp", "#btDev"];   // o que o componente do D7 procura na tela
  const situacao = { pedido: false, carregado: false, versao: null, erro: null };
  function conferirEstrutura(doc) { return ESTRUTURA.map((sel) => ({ sel, ok: !!doc.querySelector(sel) })); }
  function carregar(usuario) {
    const doc = raiz.document;
    situacao.pedido = new URLSearchParams(raiz.location.search).get("paineis") === "d7";
    if (!situacao.pedido) return Promise.resolve(situacao);
    if (raiz.EstudioPaineis) return Promise.resolve(ligar(usuario));
    return new Promise((ok) => {
      const css = doc.createElement("link"); css.rel = "stylesheet"; css.href = D7.css; doc.head.appendChild(css);
      const s = doc.createElement("script"); s.src = D7.js;
      s.onload = () => ok(ligar(usuario));
      s.onerror = () => { situacao.erro = "componente do D7 não encontrado em ../paineis/ (ainda não integrado)"; css.remove(); ok(situacao); };
      doc.head.appendChild(s);
    });
  }
  function ligar(usuario) {
    try { raiz.EstudioPaineis.iniciar({ usuario: usuario || "anonimo" }); situacao.carregado = true; situacao.versao = raiz.EstudioPaineis.VERSAO || "?"; }
    catch (e) { situacao.erro = e.message; }
    return situacao;
  }
  function trocarUsuario(u) { if (situacao.carregado && raiz.EstudioPaineis.definirUsuario) raiz.EstudioPaineis.definirUsuario(u); }
  raiz.EncaixeD7 = { D7, ESTRUTURA, situacao, conferirEstrutura, carregar, trocarUsuario };
})(typeof globalThis !== "undefined" ? globalThis : this);
