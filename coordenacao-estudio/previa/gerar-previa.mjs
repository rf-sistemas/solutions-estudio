// D7 e D8 · monta a prévia navegável: o Estúdio deste ramo, sem mudança, com a simulação no lugar do servidor. Uso: node coordenacao-estudio/previa/gerar-previa.mjs <pasta nova>
import { readFileSync, writeFileSync, mkdirSync, cpSync, existsSync, readdirSync } from "node:fs"; import { join, dirname } from "node:path";
const RAIZ = new URL("../../", import.meta.url).pathname, s = process.argv[2]; if (!s || existsSync(s)) { console.error("informe uma pasta que ainda não existe"); process.exit(2); }
const cp = (rel) => { mkdirSync(dirname(join(s, rel)), { recursive: true }); cpSync(join(RAIZ, rel), join(s, rel), { recursive: true, filter: (f) => !/\/(saidas|node_modules|previa|testes|evidencias)(\/|$)/.test(f.slice(RAIZ.length)) }); };
let h = readFileSync(join(RAIZ, "index.html"), "utf8").replace(/<link rel="manifest"[^>]*>\n?/, "").replace(' data-sw="sw.js"', "").replace(/<title>[^<]*<\/title>/, "<title>Coordenação pela Joana · prévia</title>");
for (const [, rel] of h.matchAll(/(?:src|href)="([\w./-]+\.(?:js|mjs|css|png))"/g)) if (existsSync(join(RAIZ, rel))) cp(rel);
for (const d of ["marca", "coordenacao-estudio", "joana-estudio-d4/nucleo", "joana-estudio-d4/adaptador"]) cp(d);
mkdirSync(join(s, "coordenacao-estudio/previa"), { recursive: true }); cpSync(join(RAIZ, "coordenacao-estudio/previa/simulacao.js"), join(s, "coordenacao-estudio/previa/simulacao.js"));
// a página privada não serve .mjs
const andar = (d) => readdirSync(d, { withFileTypes: true }).flatMap((e) => (e.isDirectory() ? andar(join(d, e.name)) : [join(d, e.name)]));
for (const f of andar(join(s, "coordenacao-estudio")).filter((f) => f.endsWith(".mjs"))) writeFileSync(f.replace(/\.mjs$/, ".js"), readFileSync(f, "utf8").replace(/(from "\.{1,2}\/[\w./-]+)\.mjs"/g, '$1.js"'));
h = h.replace("coordenacao-estudio/coordenacao.mjs", "coordenacao-estudio/coordenacao.js").replace(/<script src="estudio-integrado\/coordenacao\/porta[^\n]*\n/, "").replace("<style>", '<script src="coordenacao-estudio/previa/simulacao.js"></script>\n<style>');
writeFileSync(join(s, "index.html"), h); console.log(s + ": " + andar(s).length + " arquivos");
