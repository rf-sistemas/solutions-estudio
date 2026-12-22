// Monta a demonstração funcional num arquivo HTML só (abre com dois toques, sem internet e sem servidor). Uso: node precisao/gerar-demonstracao.mjs [destino.html]
import { readFileSync, writeFileSync } from "node:fs"; import { resolve, dirname } from "node:path"; import { fileURLToPath } from "node:url";
const A = resolve(dirname(fileURLToPath(import.meta.url)), ".."), ler = (p) => readFileSync(resolve(A, p), "utf8"), seguro = (s) => s.replace(/<\/script/gi, "<\\/script").replace(/<!--/g, "<\\!--");
let h = ler("prototipo/index.html"); const troca = (a, b, n = 1) => { const q = h.split(a).length - 1; if (q !== n) throw new Error(`esperava ${n} de: ${a} (achei ${q})`); h = h.split(a).join(b); };
troca('"../../marca/simbolo.png"', `"data:image/png;base64,${readFileSync(resolve(A, "../marca/simbolo.png")).toString("base64")}"`, 2);
const js = (p) => `<script>\n${seguro(ler(p))}\n</script>`;
troca('<script src="aprovacao-core.js"></script>', js("prototipo/aprovacao-core.js")); troca('<script src="../anexos/integridade-anexos.js"></script>', js("anexos/integridade-anexos.js"));
const mods = Object.fromEntries(["produtividade/produtividade-core.js", "produtividade/produtividade-marcacao.js", "precisao/leitura-core.js", "precisao/precisao-marcacao.js"].map((p) => ["../" + p, ler(p)]));
troca('<script src="dados-ficticios.js"></script>', js("prototipo/dados-ficticios.js") + js("precisao/cenas.js") + js("precisao/demonstracao.js") + `<script>window.MODULOS_D6=${seguro(JSON.stringify(mods))};</script>`);
troca('<script src="armazem-d6.js"></script>', js("prototipo/armazem-d6.js"));
troca("e.src = src; e.onload = ok; e.onerror = erro; document.head.appendChild(e);", "e.textContent = window.MODULOS_D6[src]; document.head.appendChild(e); ok();", 2);
troca("const q = new URLSearchParams(location.search);", 'const q = new URLSearchParams("produtividade=1&precisao=1&ferramentas=1");');
troca('"sol-d6-aprovacao-visual-v1"', '"sol-d6-demo-precisao-v1"'); troca('"sol-d6-rascunhos-v1"', '"sol-d6-demo-precisao-rascunhos-v1"', 2);
troca("<title>Solutions · Prévia e aprovação visual (protótipo)</title>", "<title>Demonstração · Precisão das marcações (dados fictícios)</title>");
if (/supabase\.co|eyJhbGci|sb_publishable_/.test(h) || /<(script|link|img)[^>]+(src|href)="(?!data:|#)/.test(h.replace(/<script>[\s\S]*?<\/script>/g, ""))) throw new Error("a demonstração não pode ter endereço externo nem chave");
const d = resolve(process.argv[2] || resolve(A, "precisao/demonstracao.html")); writeFileSync(d, h); console.log(`${d} (${Math.round(h.length / 1024)} KB)`);
