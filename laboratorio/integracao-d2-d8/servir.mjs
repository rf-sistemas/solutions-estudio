// Prévia local da integração D2–D8. Uso: node laboratorio/integracao-d2-d8/servir.mjs [porta]
// Só escuta em 127.0.0.1 e só lê. /previa-estudio.html = o index.html do Estúdio + a linha do laboratório, montado na hora (o arquivo não muda).
import { createServer } from "node:http";
import { readFile } from "node:fs/promises";
import { extname, join, sep } from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";

const RAIZ = fileURLToPath(new URL("../../", import.meta.url));
const TIPOS = { ".html": "text/html; charset=utf-8", ".js": "text/javascript; charset=utf-8", ".mjs": "text/javascript; charset=utf-8", ".css": "text/css; charset=utf-8", ".json": "application/json", ".png": "image/png", ".webmanifest": "application/manifest+json" };
export const LINHA = '<script src="laboratorio/integracao-d2-d8/integracao-no-estudio.js"></script>';
const ANCORA = '<script src="aprovacao-visual/acompanhamento/acompanhamento-no-estudio.js"';

export async function servir(porta = 0) {
  const srv = createServer(async (q, r) => {
    try {
      const cam = decodeURIComponent(new URL(q.url, "http://x").pathname), previa = cam === "/previa-estudio.html";
      const arq = join(RAIZ, previa ? "index.html" : cam);
      if (!arq.startsWith(RAIZ) || arq.slice(RAIZ.length).split(sep).some((p) => p.startsWith("."))) throw new Error("fora da raiz");
      let corpo = await readFile(arq);
      if (previa) {
        const html = corpo.toString("utf8");
        if (html.split(ANCORA).length !== 2) throw new Error("âncora do index.html mudou");
        corpo = html.replace(ANCORA, () => LINHA + "\n" + ANCORA);
      }
      r.writeHead(200, { "Content-Type": TIPOS[extname(arq)] || "application/octet-stream", "Cache-Control": "no-store" }); r.end(corpo);
    } catch { r.writeHead(404); r.end("não encontrado"); }
  });
  await new Promise((ok, falha) => srv.once("error", falha).listen(porta, "127.0.0.1", ok));
  return { base: `http://127.0.0.1:${srv.address().port}`, fechar: () => { srv.closeAllConnections(); srv.close(); } };
}
if (import.meta.url === pathToFileURL(process.argv[1] || "").href) {
  const { base } = await servir(Number(process.argv[2]) || 8128);
  console.log(`Laboratório:         ${base}/laboratorio/integracao-d2-d8/index.html\nDentro do Estúdio:   ${base}/previa-estudio.html?demo=1  (menu "Laboratório D2–D8")`);
}
