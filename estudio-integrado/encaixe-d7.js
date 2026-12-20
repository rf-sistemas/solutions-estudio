/* Encaixe dos painéis móveis do D7 (57d6a35, publicados sem mudança na SOL v11 @418354e: paineis/estudio-paineis.js/.css).
 * NÃO é uma cópia do componente: carrega os arquivos do próprio D7 em ../paineis/.
 * Esta tela usa a mesma estrutura da SOL v10/v11 que o componente espera (.app, #lado, .chatcol, #devp, #btDev e as
 * classes semdev/recolhido do <body>). Como na SOL v11, o componente fica LIGADO por padrão; ?paineis=0 volta ao
 * leiaute sem painéis (o da v10). Se os arquivos não existirem em ../paineis/, nada muda.
 */
(function (raiz) {
  "use strict";
  const D7 = { commit: "57d6a35", publicado: "SOL v11 @418354e", ramo: "claude/d7-paineis-estudio", js: "../paineis/estudio-paineis.js", css: "../paineis/estudio-paineis.css" };
  const ESTRUTURA = [".app", "#lado", ".chatcol", "#devp", "#btDev"];   // o que o componente do D7 procura na tela
  const situacao = { pedido: false, carregado: false, versao: null, erro: null };
  function conferirEstrutura(doc) { return ESTRUTURA.map((sel) => ({ sel, ok: !!doc.querySelector(sel) })); }
  function carregar(usuario) {
    const doc = raiz.document;
    situacao.pedido = new URLSearchParams(raiz.location.search).get("paineis") !== "0";   // como na SOL v11: ligado por padrão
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
