/* Telas fictícias em HTML de verdade (o navegador desenha; o gabarito sai das posições do próprio HTML).
 * ESTAS são as telas usadas para DESENVOLVER a leitura. As de medição ficam em paginas-ineditas.js, escritas depois do código congelado. */
(function (raiz) {
  "use strict";
  const NOMES = ["Mercado Aurora", "Transportes Gama", "Padaria Sol Nascente", "Oficina Três Rios", "Papelaria Central", "Gráfica Horizonte", "Clínica Bem Viver", "Elétrica Faísca", "Auto Peças Trevo", "Livraria Ponto Final", "Farmácia São Bento", "Hotel Beira Rio"];
  const SIT = ["Pago", "Aberto", "Vencido", "Em análise", "Cancelado"], din = (s) => "R$ " + s.int(12, 9800).toLocaleString("pt-BR") + "," + String(s.int(0, 99)).padStart(2, "0"), data = (s) => `${String(s.int(1, 28)).padStart(2, "0")}/${String(s.int(1, 12)).padStart(2, "0")}/2027`;
  const TEMAS = [
    { f: "Inter", bg: "#f2f5fb", p: "#fff", t: "#1c2333", cab: "#e7edf9", b: "#d5dcea", az: "#2f6bff", z: 0, r: 8 },
    { f: "Liberation Sans", bg: "#fff", p: "#fff", t: "#222", cab: "#f0f0f0", b: "#ccc", az: "#0b7a4b", z: 1, r: 2 },
    { f: "DejaVu Sans", bg: "#eceff1", p: "#fff", t: "#263238", cab: "#cfd8dc", b: "#b0bec5", az: "#00695c", z: 1, r: 4 },
    { f: "Carlito", bg: "#141a26", p: "#1d2636", t: "#e6ebf5", cab: "#2a3550", b: "#34415f", az: "#3d7bff", z: 0, r: 8 },
  ];
  function tabela(s) {
    const T = s.um(TEMAS), n = s.int(5, 11), fs = s.um([13, 14, 15, 16]), h = s.int(28, 44), W = s.um([1100, 1280, 1366]);
    const cols = s.varios([["Fornecedor", (k) => NOMES[k]], ["Vencimento", () => data(s)], ["Valor", () => din(s)], ["Situação", () => s.um(SIT)], ["Documento", () => String(s.int(1000, 99999))], ["Parcela", () => s.int(1, 6) + "/6"]], s.int(4, 5)); cols.sort((a) => (a[0] === "Fornecedor" ? -1 : 0));
    const L = s.varios([...NOMES.keys()], n), sem = s.n() < 0.25;
    return { W, H: 220 + (n + 1) * h + 120, html: `<style>body{margin:0;background:${T.bg};color:${T.t};font:${fs}px '${T.f}'}header{background:#0a2a6b;color:#fff;padding:14px 24px;font-weight:700}main{padding:22px ${s.int(24, 60)}px}h1{font-size:${fs + 7}px;margin:0 0 14px}table{border-collapse:collapse;width:${s.int(76, 100)}%;background:${T.p}}td,th{height:${h}px;padding:0 14px;text-align:left;${sem ? "" : `border-bottom:1px solid ${T.b}`}}th{background:${T.cab}}${T.z ? `tbody tr:nth-child(even){background:${T.cab}66}` : ""}button{margin:22px 12px 0 0;padding:11px 26px;border-radius:${T.r}px;border:1px solid ${T.b};background:${T.p};color:${T.t};font:inherit}button.p{background:${T.az};color:#fff}</style>
      <header>EMPRESA FICTÍCIA</header><main><h1>${s.um(["Contas a pagar", "Títulos em aberto", "Lançamentos do mês", "Pedidos de compra"])}</h1><table><thead><tr>${cols.map((c) => `<th data-g="cab">${c[0]}</th>`).join("")}</tr></thead><tbody>${L.map((k) => `<tr>${cols.map((c) => `<td data-g="cel"><span>${c[1](k)}</span></td>`).join("")}</tr>`).join("")}</tbody></table><button class="p" data-g="bot">Salvar</button><button data-g="bot">${s.um(["Cancelar", "Exportar", "Imprimir"])}</button></main>` };
  }
  function formulario(s) {
    const T = s.um(TEMAS), fs = s.um([13, 14, 15, 16]), lado = s.n() < 0.4, C = s.varios([["Nome do cliente", s.um(NOMES)], ["CNPJ", "12.345.678/0001-9" + s.int(0, 9)], ["Data de emissão", data(s)], ["Valor total", din(s)], ["Forma de pagamento", s.um(["Boleto", "Cartão", "Transferência"])], ["Telefone", `(11) 5555-0${s.int(100, 199)}`], ["Cidade", s.um(["Campinas", "Santos", "Sorocaba"])], ["Observação", "Entregar pela manhã"]], s.int(5, 8));
    return { W: s.um([1100, 1280]), H: lado ? 200 + C.length * 58 + 100 : 220 + Math.ceil(C.length / 2) * 92 + 100, html: `<style>body{margin:0;background:${T.bg};color:${T.t};font:${fs}px '${T.f}'}header{background:#0a2a6b;color:#fff;padding:14px 24px;font-weight:700}main{padding:24px 48px}h1{font-size:${fs + 7}px;margin:0 0 18px}.g{display:grid;grid-template-columns:${lado ? "1fr" : "1fr 1fr"};gap:16px 28px}.c{display:${lado ? "flex" : "block"};align-items:center;gap:14px}.c label{display:block;${lado ? "width:190px" : "margin-bottom:6px"};font-weight:600}.c div{border:1px solid ${T.b};border-radius:${T.r}px;background:${T.p};padding:11px 14px;${lado ? "width:420px" : ""}}button{margin:24px 12px 0 0;padding:11px 26px;border-radius:${T.r}px;border:1px solid ${T.b};background:${T.p};color:${T.t};font:inherit}button.p{background:${T.az};color:#fff}</style>
      <header>EMPRESA FICTÍCIA</header><main><h1>${s.um(["Cadastro de cliente", "Novo pedido", "Dados da nota"])}</h1><div class="g">${C.map(([r, v]) => `<div class="c"><label>${r}</label><div data-g="campo" data-r="${r}"><span>${v}</span></div></div>`).join("")}</div><button class="p" data-g="bot">Salvar</button><button data-g="bot">Cancelar</button></main>` };
  }
  const api = { tabela, formulario };
  if (typeof module !== "undefined" && module.exports) module.exports = api; else raiz.PaginasDev = api;
})(typeof globalThis !== "undefined" ? globalThis : this);
