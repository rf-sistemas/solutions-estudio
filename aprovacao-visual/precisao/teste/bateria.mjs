// Bateria com imagens fictícias no Chrome (3 navegadores em paralelo). Uso: node precisao/teste/bateria.mjs [--fotos]
import { writeFileSync, mkdirSync } from "node:fs"; import { join } from "node:path";
import { abrirNavegador, RAIZ } from "./navegador.mjs";
const D = join(RAIZ, "aprovacao-visual/precisao"), linhas = [], erros = []; let ruim = 0; const diz = (t) => { linhas.push(t); console.log(t); };
const V = [{ h: 40 }, { h: 26, n: 10 }, { h: 34, estilo: "zebra", n: 8 }, { h: 56, estilo: "grade" }, { h: 40, dy: -60 }, { h: 40, estilo: "alinhada" },
  { h: 40, modo: "print", passo: 3 }, { h: 26, n: 10, modo: "print", passo: 3, esp: 4 }, { h: 34, estilo: "zebra", n: 8, modo: "print", passo: 3, dy: -50 },
  { h: 40, modo: "print", passo: 3, dy: 4 }, { h: 34, estilo: "zebra", n: 8, modo: "print", passo: 3, dy: -8 }, { h: 38, estilo: "alinhada", modo: "print", passo: 3, dy: 30 }];
async function pagina(url, faz) { const n = await abrirNavegador(); try { await n.tela(1440, 1000); await n.ir("/aprovacao-visual/precisao/bateria.html" + url); await n.aguardar("!!window.RESULTADO", 90000); return await faz(n); } finally { erros.push(...n.erros); await n.fechar(); } }
const varrer = (ks) => pagina("?so=N01", async (n) => { const o = []; for (const k of ks) o.push([k, await n.js(`(()=>{const r=BateriaPrecisao.varrer(${JSON.stringify(V[k])});return {...r,detalhes:r.detalhes.slice(0,6)}})()`)]); return o; });
const telas = (p) => pagina("?so=N01", (n) => n.js(`BateriaPrecisao.layouts(${p}, 2)`));
const pares = V.map((_, k) => k), [R, a, b, la, lb] = await Promise.all([
  pagina("", async (n) => { const r = await n.js("RESULTADO"); if (process.argv.includes("--fotos")) { await n.tela(1440, await n.js("document.documentElement.scrollHeight")); await n.foto(join(D, "imagens/80-bateria.png")); } return r; }),
  varrer(pares.filter((k) => k % 2 === 0)), varrer(pares.filter((k) => k % 2)), telas(0), telas(1)]);
for (const r of R) { if (!r.ok) ruim++; diz(`${r.ok ? "PASS " : "FALHA"} ${r.id} ${r.modo.padEnd(6)} ${r.nome}${r.modo === "print" && r.erroPonta ? ` · ponta a ${r.erroPonta} px` : ""}${r.ok ? "" : " → " + r.problemas.join(" · ")}`); }
diz(`\n${R.length - R.filter((r) => !r.ok).length}/${R.length} leituras conferem com o gabarito\n\nVarredura: a ponta da seta desce por todas as linhas da tabela`);
const s = { posicoes: 0, erradas: 0, naoAchou: 0, perguntasNoMiolo: 0 };
for (const [k, r] of [...a, ...b].sort((x, y) => x[0] - y[0])) { const mal = r.erradas || r.naoAchou || r.perguntasNoMiolo; if (mal) ruim++; for (const q in s) s[q] += r[q];
  diz(`${mal ? "FALHA" : "PASS "} ${r.estilo} ${r.h} px, ${r.modo}, seta com ${V[k].dy ?? 60} px de inclinação: ${r.posicoes} posições · ${r.certas} certas · ${r.perguntas} perguntas · ${r.erradas} erradas · ponta a até ${r.maiorErroPonta} px${r.detalhes.length ? " → " + r.detalhes.join(" | ") : ""}`); }
diz(`\n${s.posicoes} posições · ${s.erradas} linhas erradas afirmadas · ${s.naoAchou} setas não achadas · ${s.perguntasNoMiolo} perguntas com a ponta no miolo da linha`);
const lt = [la, lb], tot = (k) => lt.reduce((x, r) => x + r[k], 0); if (tot("erradas") || tot("naoAchou")) ruim++;
diz(`\nTelas variadas em volta da tabela (título, filtros, totais, botões): ${tot("telas")} · ${tot("certas")} com as linhas exatas · ${tot("erradas")} erradas · ${tot("naoAchou")} tabela não achada${lt.flatMap((r) => r.detalhes).slice(0, 25).map((d) => "\n  " + d).join("")}`);
if (erros.length) { ruim++; diz("ERROS DE JAVASCRIPT: " + erros.join(" | ")); }
diz(ruim ? `${ruim} FALHA(S)` : "BATERIA OK"); mkdirSync(join(D, "saidas"), { recursive: true }); writeFileSync(join(D, "saidas/bateria.txt"), linhas.join("\n") + "\n"); process.exit(ruim ? 1 : 0);
