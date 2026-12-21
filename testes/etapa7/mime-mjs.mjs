// D7 · só para os testes do D6 rodados aqui (sem alterar os arquivos do D6): com o canal da Joana ligado, a página carrega
// módulos .mjs do D4. O GitHub Pages os serve como text/javascript; os servidores de teste do D6 não conhecem .mjs.
import http from "node:http";
const original = http.ServerResponse.prototype.writeHead;
http.ServerResponse.prototype.writeHead = function (status, ...resto) {
  const url = String(this.req && this.req.url || "").split("?")[0];
  const h = resto.find((x) => x && typeof x === "object");
  if (url.endsWith(".mjs") && h && /octet-stream/.test(String(h["Content-Type"] || ""))) h["Content-Type"] = "text/javascript";
  return original.call(this, status, ...resto);
};
