// Junta tela, estilo e código num HTML só, para o titular testar sem publicar (abre com dois cliques, sem servidor).
// Uso: node editor-video/gerar-arquivo-unico.mjs [--conferir]   (--conferir: falha se o arquivo gerado estiver velho)
import { readFileSync, writeFileSync } from "node:fs"; import { createHash } from "node:crypto"; import { dirname, join } from "node:path"; import { fileURLToPath } from "node:url";
const A = dirname(fileURLToPath(import.meta.url)), ler = (n) => readFileSync(join(A, n), "utf8"), DESTINO = join(A, "editor-video-teste.html");
const sha = (s) => "'sha256-" + createHash("sha256").update(s).digest("base64") + "'"; const js = ["editor-core.js", "editor.js"].map(ler);
if (js.some((s) => /<\/script/i.test(s))) throw new Error("código com </script");
const troca = (h, de, por) => { if (h.split(de).length !== 2) throw new Error("não achei uma vez só: " + de); return h.replace(de, () => por); };
let h = ler("index.html");
h = troca(h, "script-src 'self'", "script-src " + js.map(sha).join(" ")); h = troca(h, '<link rel="stylesheet" href="editor.css">', "<style>\n" + ler("editor.css") + "</style>");
h = troca(h, '<script src="editor-core.js"></script>', "<script>" + js[0] + "</script>"); h = troca(h, '<script src="editor.js"></script>', "<script>" + js[1] + "</script>");
if (process.argv.includes("--conferir")) { if (readFileSync(DESTINO, "utf8") !== h) { console.error("editor-video-teste.html está velho: rode o gerador"); process.exit(1); } console.log("em dia"); } else { writeFileSync(DESTINO, h); console.log("gerado", h.length, "bytes"); }
