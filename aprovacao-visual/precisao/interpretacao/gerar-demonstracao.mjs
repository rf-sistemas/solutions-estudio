// Monta a demonstração da interpretação de imagens num arquivo HTML só (abre com dois toques, sem internet e sem servidor; ~8 MB por causa do leitor de textos).
// Uso: node interpretacao/gerar-demonstracao.mjs <destino.html> [pasta das imagens; sem ela, usa exemplos/]
import { readFileSync, writeFileSync, existsSync } from "node:fs"; import { resolve, dirname } from "node:path"; import { fileURLToPath } from "node:url";
const A = resolve(dirname(fileURLToPath(import.meta.url)), "../.."), bin = (p) => readFileSync(resolve(A, p)).toString("base64"), ler = (p) => readFileSync(resolve(A, p), "utf8"), seguro = (s) => s.replace(/<\/script/gi, "<\\/script").replace(/<!--/g, "<\\!--");
const destino = process.argv[2], pasta = process.argv[3] || resolve(A, "precisao/interpretacao/exemplos"); if (!destino) throw new Error("uso: gerar-demonstracao.mjs <destino.html> [pasta das imagens]");
let h = ler("prototipo/index.html"); const troca = (a, b, n = 1) => { const q = h.split(a).length - 1; if (q !== n) throw new Error(`esperava ${n} de: ${a} (achei ${q})`); h = h.split(a).join(b); };
troca('"../../marca/simbolo.png"', `"data:image/png;base64,${bin("../marca/simbolo.png")}"`, 2);
const js = (p) => `<script>\n${seguro(ler(p))}\n</script>`, dado = (n, o) => `<script>window.${n}=${seguro(JSON.stringify(o))};</script>`;
troca('<script src="aprovacao-core.js"></script>', js("prototipo/aprovacao-core.js")); troca('<script src="../anexos/integridade-anexos.js"></script>', js("anexos/integridade-anexos.js"));
const N = "precisao/interpretacao/", mods = Object.fromEntries(["produtividade/produtividade-core.js", "produtividade/produtividade-marcacao.js", "precisao/leitura-core.js", "precisao/precisao-marcacao.js", ...["na-tela", "geometria", "textos", "tela-ou-marca", "interpretar", "motor-texto"].map((n) => N + n + ".js"), N + "terceiros/tesseract-core-simd-lstm.wasm.js"].map((p) => ["../" + p, ler(p)]));
mods["../" + N + "terceiros/por.traineddata.gz"] = bin(N + "terceiros/por.traineddata.gz");
const imgs = {}; for (const k of ["limpa", "inclinada", "foto", "baixa", "mao", "duvida", "tablet", "calendario", "botoes", "acoes", "escolha", "aviso"]) for (const [x, m] of [["jpg", "jpeg"], ["png", "png"]]) { const p = resolve(pasta, `${k}.${x}`); if (!imgs[k] && existsSync(p)) imgs[k] = `data:image/${m};base64,${readFileSync(p).toString("base64")}`; }
troca('<script src="dados-ficticios.js"></script>', js("prototipo/dados-ficticios.js") + dado("IMAGENS_DEMO", imgs) + js(N + "demonstracao.js") + dado("MODULOS_D6", mods));
troca('<script src="armazem-d6.js"></script>', js("prototipo/armazem-d6.js"));
h = h.split("e.src = src; e.onload = ok; e.onerror = erro; document.head.appendChild(e);").join("e.textContent = window.MODULOS_D6[src]; document.head.appendChild(e); ok();"); if (/e\.src = src/.test(h)) throw new Error("sobrou carregamento externo");
troca("const q = new URLSearchParams(location.search);", 'const q = new URLSearchParams("produtividade=1&precisao=2&ferramentas=1");');
troca('"sol-d6-aprovacao-visual-v1"', '"sol-d6-demo-interpretacao-v1"'); h = h.split('"sol-d6-rascunhos-v1"').join('"sol-d6-demo-interpretacao-rascunhos-v1"');
troca("<title>Solutions · Prévia e aprovação visual (protótipo)</title>", `<title>Demonstração · Interpretação de imagens (dados fictícios)</title>\n<meta name="claude:search" content="Demonstração de leitura de marcações em imagens de telas, com dados fictícios. A pessoa abre um exemplo ou uma foto, marca com setas e círculos e vê qual linha, coluna, campo ou texto foi apontado. Em caso de dúvida, a página pergunta. Tudo roda no aparelho.">`);
if (/supabase\.co|eyJhbGci|sb_publishable_/.test(h) || /<(script|link|img)[^>]+(src|href)="(?!data:|#)/.test(h.replace(/<script>[\s\S]*?<\/script>/g, ""))) throw new Error("a demonstração não pode ter endereço externo nem chave");
writeFileSync(resolve(destino), h); console.log(`${resolve(destino)} (${(h.length / 1048576).toFixed(1)} MB)`);
