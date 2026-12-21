/*
 * Ciclo automático do acompanhamento (D6, 21/12/2026): ler → montar → detectar → registrar. Puro: quem roda injeta as portas.
 * Feito para o D1 chamar a cada 5 min (pg_cron → Edge da Central, como o v0.2) ou para o MCP chamar na consulta da Joana.
 *   portas.ler()            → entrada do núcleo (central, resumo, classes, demandas, repositorio, sessoes, fontes) — SÓ dados reais
 *   portas.cursor()         → ISO do último instante processado (ou null)
 *   portas.registrar(linhas)→ grava em pts_hml.alertas pela função proposta (chave única: repetir não duplica); devolve {gravados, repetidos}
 *   portas.salvarCursor(iso)
 * Nada aqui emite ordem. Se a leitura falhar ou estiver velha, não grava nada e o cursor não anda.
 */
(function (raiz, fabrica) {
  if (typeof module === "object" && module.exports) module.exports = fabrica(require("../acompanhamento-core.js"), require("./mudancas.js"));
  else raiz.AcompanhamentoCiclo = fabrica(raiz.AcompanhamentoCore, raiz.AcompanhamentoMudancas);
})(typeof self !== "undefined" ? self : this, function (C, M) {
  "use strict";
  async function rodar(portas, opc) {
    const o = opc || {};
    const agora = o.agora || new Date().toISOString();
    let entrada;
    try { entrada = await portas.ler(); } catch (e) { return { estado: "falha_leitura", motivo: String((e && e.message) || e).slice(0, 160), gravados: 0 }; }
    const painel = C.montar(Object.assign({}, entrada, { agora: entrada && entrada.agora }));
    const cursor = portas.cursor ? await portas.cursor() : null;
    const r = M.detectar(painel, { agora, cursor, origem: o.origem || "real", janelaMin: o.janelaMin, maxLeituraMin: o.maxLeituraMin });
    if (r.estado !== "ok") return { estado: r.estado, motivo: r.motivo, gravados: 0, cursor };
    let g = { gravados: 0, repetidos: 0 };
    if (r.eventos.length) g = await portas.registrar(r.eventos.map(M.paraAlerta));
    if (portas.salvarCursor && r.cursor) await portas.salvarCursor(r.cursor);
    return { estado: "ok", eventos: r.eventos.length, conclusoes: r.eventos.filter((e) => e.alertar).length, historico: r.historico.length, gravados: g.gravados, repetidos: g.repetidos, cursor: r.cursor };
  }
  return { rodar };
});
