// Medida das alterações (D7): o que a simulação e os dados reais usam em comum. Sem rede e sem estado.
window.AlteracoesMedida = (function () {
  "use strict";
  const PROPS = { backgroundColor: "Cor de fundo", color: "Cor do texto", height: "Altura", width: "Largura", fontSize: "Tamanho da letra", fontWeight: "Peso da letra", borderRadius: "Cantos", borderColor: "Borda" };
  const esc = (t) => String(t).replace(/[&<>"']/g, (c) => "&#" + c.charCodeAt(0) + ";");
  const hex = (v) => { const m = /^rgb\((\d+), (\d+), (\d+)\)$/.exec(v); return m ? "#" + m.slice(1).map((n) => (+n).toString(16).padStart(2, "0")).join("").toUpperCase() : v; };
  const ehHex = (v) => /^#[0-9A-F]{6}$/.test(v);
  return { PROPS, esc, hex, ehHex };
})();
