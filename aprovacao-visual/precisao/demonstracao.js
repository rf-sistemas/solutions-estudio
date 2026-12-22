/* D6 · SOL20-BOTAO-01 — dados da DEMONSTRAÇÃO (tudo fictício). Entra só no arquivo montado por gerar-demonstracao.mjs. */
(function () {
  "use strict";
  const X = window.CenasPrecisao, C = window.AprovacaoCore, D = window.DadosFicticios, V = "#e53935";
  function tela(faz, marcas) { const cv = document.createElement("canvas"); cv.width = 1280; cv.height = 720; const g = cv.getContext("2d"); g.textAlign = "left"; const t = faz(g); if (marcas) marcas(t).forEach((f) => C.desenharForma(g, f)); return { t, imagem: cv.toDataURL("image/png") }; }
  const contas = (op) => (g) => { X.pagina(g, 1280, 720, "Contas a pagar · fevereiro"); const t = X.tabela(g, { n: 8, h: 42, ...op }); t.salvar = X.botao(g, 60, 620, 190, 46, "Salvar", true); t.cancelar = X.botao(g, 270, 620, 190, 46, "Cancelar"); return t; };
  const a = tela(contas({})), p = tela(contas({ estilo: "zebra" }), (t) => [X.desta(t.x + 4, t.x + t.w - 4, t.L[1].ym, 34), X.seta([1120, 420], [t.xm(2) + 60, t.L[2].y0 + 6], 6), X.texto(1010, 455, "pago em dobro?", 24), X.caixaF("circulo", t.salvar.x0 - 24, t.salvar.y0 - 14, t.salvar.x1 + 24, t.salvar.y1 + 14, 5)]);
  const t = a.t;
  const marcas = [
    X.seta([1120, 160], [t.cols[4] - 40, t.L[0].ym], 5, V), X.texto(1030, 140, "conferir a data", 22, V),
    X.seta([1120, 400], [t.cols[4] - 40, t.L[2].y1 + 1], 5, V),
    X.desta(t.x + 10, t.cols[3], t.L[4].ym, 28),
    X.caixaF("retangulo", t.x + 4, t.L[6].y0 + 4, t.cols[1] - 30, t.L[6].y1 - 4, 4, "#2f6bff"), X.texto(t.cols[1] - 22, t.L[6].ym + 7, "remover", 20, "#2f6bff"),
    X.seta([1120, 500], [t.cols[4] - 40, t.L[6].ym], 5, V), X.texto(1130, 508, "manter", 22, V),
  ];
  D.revisoes.unshift(
    { id: "REV-2001", titulo: "Contas a pagar · marcações com dúvidas", projeto: "Mercado Bom Preço (fictício)", versoes: [{ papel: "proposta", rotulo: "Tela atual", imagem: a.imagem }], comentario: "Marque o que precisa mudar nesta tela." },
    { id: "REV-2002", titulo: "Contas a pagar · print que já veio marcado", projeto: "Mercado Bom Preço (fictício)", versoes: [{ papel: "proposta", rotulo: "Print recebido", imagem: p.imagem }], comentario: "Este print já chegou com destaque, seta, círculo e escrita. Toque em “Ler marcas do print”." });
  (function semear() {
    const S = window.SolD6; if (!S || !S.pronto || !window.SolPrecisao) return setTimeout(semear, 50);
    const r = S.T.revs["REV-2001"], vid = r && r.estado.proposta;
    if (r && !r.marcas(vid).length && !r.estado.registro.some((e) => e.tipo === "marcou")) { r.estado.relogio = new Date().toISOString(); marcas.forEach((f) => r.marcar("ana", vid, f)); S.depois(); }
    window.DEMO_PRONTA = true;
  })();
})();
