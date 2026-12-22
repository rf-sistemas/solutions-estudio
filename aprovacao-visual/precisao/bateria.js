/* D6 · SOL20-BOTAO-01 — roda a bateria fictícia no navegador e confere cada cena com o gabarito.
 * ERRO GRAVE = a leitura afirmou um alvo errado sem perguntar. Pergunta a mais é aceita só onde "cautela" for contada à parte. */
(function () {
  "use strict";
  const L = window.LeituraD6, C = window.AprovacaoCore, X = window.CenasPrecisao;
  function desenhar(c, comMarcas) {
    const cv = document.createElement("canvas"); cv.width = c.w; cv.height = c.h; const g = cv.getContext("2d", { willReadFrequently: true }); g.textAlign = "left"; const d = c.faz(g);
    if (comMarcas) d.formas.forEach((f) => C.desenharForma(g, f)); return { cv, g, d, px: g.getImageData(0, 0, c.w, c.h) };
  }
  function ler(px, formas, doPrint) {
    const p = L.lerPrint(px), E = L.estrutura(px, p);
    return { E, l: L.ler({ imagem: { largura: px.width, altura: px.height }, estrutura: E, formas: formas.map((f, i) => ({ id: "M" + (i + 1), ...f })), doPrint: doPrint ? p.marcas : [] }) };
  }
  const bate = (caixa, b) => { const w = Math.min(caixa.x1, b.x1) - Math.max(caixa.x0, b.x0), h = Math.min(caixa.y1, b.y1) - Math.max(caixa.y0, b.y0); return w > 0 && h > 0 && w * h >= 0.6 * (b.x1 - b.x0) * (b.y1 - b.y0); };
  /** posição real da ponta e das linhas vem do desenho da cena, nunca da leitura */
  function conferir(d, l, modo) {
    const pr = [], alvos = l.itens.filter((i) => i.tipo !== "texto" && i.tipo !== "escrita");
    let erroPonta = 0;
    d.esperado.forEach((e, k) => {
      if (["texto_dividido", "pedidos_opostos", "texto_diverge"].includes(e.conflito)) { if (!l.conflitos.some((c) => c.tipo === e.conflito)) pr.push(`faltou a pergunta ${e.conflito}`); return; }
      let i = alvos[k]; const fk = d.formas.filter((x) => x.tipo !== "texto")[k], f = fk && fk.tipo === "seta" ? fk : null;
      if (modo === "print" && f) i = alvos.filter((a) => a.ponta).sort((a, b) => Math.hypot(a.ponta.x - f.pontos[1][0], a.ponta.y - f.pontos[1][1]) - Math.hypot(b.ponta.x - f.pontos[1][0], b.ponta.y - f.pontos[1][1]))[0];
      else if (modo === "print" && e.tipo) i = alvos.find((a) => a.tipo === e.tipo) || i;
      if (!i) return pr.push(`marcação ${k + 1} não encontrada`);
      if (f && i.ponta) erroPonta = Math.max(erroPonta, Math.hypot(i.ponta.x - f.pontos[1][0], i.ponta.y - f.pontos[1][1]));
      if (e.tipo && i.tipo !== e.tipo) pr.push(`tipo ${i.tipo}, esperado ${e.tipo}`);
      const cf = l.conflitos.filter((c) => c.numeros.includes(i.n) && c.tipo !== "texto_dividido");
      if (e.conflito) {
        const c = cf.find((q) => q.tipo === e.conflito); if (!c) return pr.push(`${i.alvos.length ? "ERRO GRAVE: afirmou " + i.alvos.map((a) => a.id) + " " : ""}faltou perguntar ${e.conflito}${cf.length ? " (perguntou " + cf.map((q) => q.tipo) + ")" : ""}`);
        if (e.opcoes && !e.opcoes.every((o) => c.opcoes.some((q) => q.id.replace(/\.C\d+$/, "") === o))) pr.push(`opções ${c.opcoes.map((o) => o.id)}`);
        return;
      }
      if (cf.length) return pr.push(`perguntou sem precisar: ${cf.map((c) => c.tipo)}`);
      if (e.alvo.startsWith("bloco:")) { if (!(i.alvos.length === 1 && bate(i.alvos[0].caixa, d.alvos[e.alvo.slice(6)]))) pr.push(`ERRO GRAVE: alvo ${i.alvos.map((a) => a.descricao)}`); }
      else {
        const a = i.alvos.map((q) => q.id).join(","); if (a !== e.alvo) pr.push(`ERRO GRAVE: leu ${a || "nada"}, esperado ${e.alvo}`);
        if (e.coluna && i.alvos[0] && i.alvos[0].coluna !== e.coluna) pr.push(`coluna ${i.alvos[0].coluna}, esperada ${e.coluna}`);
      }
      if (e.textos && JSON.stringify(e.textos) !== JSON.stringify(i.textos)) pr.push(`textos ${JSON.stringify(i.textos)}`);
    });
    if (alvos.length > d.esperado.length && modo === "print") pr.push(`viu ${alvos.length} marcas, eram ${d.esperado.length}`);
    if (!d.formas.length && l.itens.length) pr.push("inventou marcação: " + l.itens.map((i) => i.tipo));
    if (d.escrita && !l.itens.some((i) => i.tipo === "escrita")) pr.push("não achou a escrita");
    const tol = modo === "print" ? 4 * Math.max(1, l.imagem.largura / 1280) : 0.01; if (erroPonta > tol) pr.push(`ponta a ${erroPonta.toFixed(1)} px`);
    return { ok: !pr.length, problemas: pr, erroPonta: +erroPonta.toFixed(2) };
  }
  function rodarCena(c) {
    const out = [];
    for (const modo of ["camada", "print"]) {
      if ((modo === "camada" && c.soPrint) || (modo === "print" && c.soCamada)) continue;
      const t0 = performance.now(), { cv, d, px } = desenhar(c, modo === "print"), r = ler(px, modo === "camada" ? d.formas : [], modo === "print");
      out.push({ id: c.id, nome: c.nome, modo, ms: Math.round(performance.now() - t0), ...conferir(d, r.l, modo), l: r.l, E: r.E, cv, d });
    }
    return out;
  }
  /** varredura: a ponta desce px a px por todas as linhas. Nunca pode afirmar a linha errada; no miolo não pode perguntar. */
  function varrer({ h = 40, estilo = "divisas", modo = "camada", passo = 1, esp = 5, n = 6, dy = 60 } = {}) {
    const W = 1280, H = 720, res = { h, estilo, modo, posicoes: 0, certas: 0, perguntas: 0, erradas: 0, perguntasNoMiolo: 0, naoAchou: 0, detalhes: [], maiorErroPonta: 0 };
    let base = null, t = null;
    const cena = { w: W, h: H, faz: (g) => { X.pagina(g, W, H, "Contas a pagar"); t = X.tabela(g, { h, estilo, n, px: Math.min(15, h * 0.5) }); return { formas: [] }; } };
    if (modo === "camada") { const { px } = desenhar(cena); base = L.estrutura(px); } else desenhar(cena);
    for (let y = t.L[0].y0 + 1; y < t.L.at(-1).y1; y += passo) {
      const f = X.seta([1130, y + dy], [t.cols[4] - 40, y], esp); let l;
      if (modo === "camada") l = L.ler({ imagem: { largura: W, altura: H }, estrutura: base, formas: [{ id: "M1", ...f }] });
      else { const cv = desenhar(cena); C.desenharForma(cv.g, f); l = ler(cv.g.getImageData(0, 0, W, H), [], true).l; }
      const real = t.L.find((q) => y >= q.y0 && y < q.y1), era = real.n + (estilo === "alinhada" ? 1 : 0) /* sem fundo próprio, o cabeçalho conta como 1ª linha */, dist = Math.min(y - real.y0, real.y1 - y) / h; res.posicoes++;
      const i = l.itens.find((k) => k.ponta), cf = l.conflitos.find((c) => !c.resposta);
      if (i) res.maiorErroPonta = Math.max(res.maiorErroPonta, +Math.hypot(i.ponta.x - f.pontos[1][0], i.ponta.y - y).toFixed(2));
      if (cf) { res.perguntas++; if (dist > 0.4) res.perguntasNoMiolo++; if (cf.tipo === "entre_linhas" && !cf.opcoes.some((o) => o.id.startsWith("T1.L" + era))) { res.erradas++; res.detalhes.push(`y=${y} opções sem a linha ${real.n}`); } }
      else if (!i || l.itens.length !== 1) { res.naoAchou++; res.detalhes.push(`y=${y} itens ${l.itens.map((k) => k.tipo)}`); }
      else if (i.alvos.length === 1 && i.alvos[0].linha === era) res.certas++; else { res.erradas++; res.detalhes.push(`y=${y} leu ${i.alvos.map((a) => a.id)} era L${era}`); }
    }
    return res;
  }
  window.BateriaPrecisao = { rodarCena, varrer, desenhar, ler, CENAS: X.CENAS };
})();
