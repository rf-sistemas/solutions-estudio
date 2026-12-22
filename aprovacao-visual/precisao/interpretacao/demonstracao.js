/* D6 · interpretação de imagens — dados da DEMONSTRAÇÃO (tudo fictício). Entra só no arquivo montado por interpretacao/gerar-demonstracao.mjs,
 * que põe em window.IMAGENS_DEMO as imagens geradas pelo medidor (telas fictícias, fotos SIMULADAS). */
(function () {
  "use strict";
  const D = window.DadosFicticios, I = window.IMAGENS_DEMO, P = "Mercado Bom Preço (fictício)";
  const L = [["limpa", "1 · Print nítido, já marcado", "Print que chegou com marcas. Toque em “Ler marcas do print”."],
    ["inclinada", "2 · Tela inclinada", "Marque uma linha ou um campo: a leitura endireita a imagem antes de localizar."],
    ["foto", "3 · Foto de monitor (simulada)", "Foto com perspectiva, reflexo e trama da tela. O que não estiver nítido vira pergunta."],
    ["baixa", "4 · Baixa resolução", "Letra miúda: o texto lido só vale depois da sua confirmação."],
    ["mao", "5 · Marcas feitas à mão", "Setas, círculos e destaque tortos, já desenhados na imagem. Toque em “Ler marcas do print”."],
    ["duvida", "6 · Seta entre duas linhas", "A ponta cai na divisa: a leitura pergunta qual linha vale."]];
  D.revisoes.unshift(...L.filter(([k]) => I[k]).map(([k, titulo, comentario], n) => ({ id: "REV-30" + (n + 1 + "").padStart(2, "0"), titulo, projeto: P, versoes: [{ papel: "proposta", rotulo: "Imagem recebida", imagem: I[k] }], comentario })));
  (function espera() { window.SolD6 && window.SolD6.pronto && window.SolPrecisao ? (window.DEMO_PRONTA = true) : setTimeout(espera, 50); })();
})();
