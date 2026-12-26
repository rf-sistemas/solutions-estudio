// D1 (F-2): node texto-assinado.mjs <cliente da tela> <cliente em uso>. Sai com 0 só se tudo o que forma ou mostra o texto assinado for igual nos dois; rotaDelegacao (transporte) pode mudar.
import path from "node:path"; import { pathToFileURL } from "node:url";
const [a, b] = await Promise.all(process.argv.slice(2, 4).map((f) => import(pathToFileURL(path.resolve(f)).href))), J = JSON.stringify, nomes = (m) => Object.keys(m).sort(), difere = [];
if (J(nomes(a)) !== J(nomes(b))) difere.push("exportações");
for (const n of nomes(a)) if (n !== "rotaDelegacao" && (typeof a[n] === "function" ? String(a[n]) !== String(b[n]) : J(a[n]) !== J(b[n]))) difere.push(n);
const m = { agora: Date.parse("2026-12-26T12:00:00Z"), ordem_id: "ORD-20261226-AAAAAAAA" }, d = (x) => x.canonico(x.montarOrdem({ agentes: { "dev1-claude": { janela: 6, dia: 24, horas: 12 }, "desenvolvedor-3": { janela: 6, dia: 24, horas: 12 } }, ate: null }, m)), c = (x) => x.canonico(x.montarCapacidade({ nivel: 100, agentes: { "dev1-claude": { janela: 50, dia: 100 } } }, m));
if (d(a) !== d(b)) difere.push("texto da delegação"); if (c(a) !== c(b)) difere.push("texto da capacidade");
if (difere.length) { console.log("difere: " + difere.join(", ")); process.exit(1); }
console.log("texto assinado igual" + (String(a.rotaDelegacao) === String(b.rotaDelegacao) ? "" : " (só rotaDelegacao, que é transporte, mudou)"));
