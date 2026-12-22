// Contraprova com prints fictícios que o D6 NÃO desenhou: os 4 do gabarito do D1, lidos do ramo dele sem alterar nada (git show).
import { execFileSync } from "node:child_process"; import { writeFileSync } from "node:fs"; import { join } from "node:path";
import { abrirNavegador, RAIZ } from "./navegador.mjs";
const DE = "origin/claude/d1-joana-v15:protocolo/joana-integral/v15/testes/imagens/"; let ruim = 0; const out = [], diz = (t) => { out.push(t); console.log(t); };
const alvos = (l, t) => l.itens.filter((i) => i.tipo === t).flatMap((i) => i.alvos), sobre = (a, x, y) => a && x >= a.caixa.x0 && x <= a.caixa.x1 && y >= a.caixa.y0 && y <= a.caixa.y1;
const CASOS = {
  "p1.png": ["círculo e seta no botão Salvar fornecedor; o campo em foco e “Data inválida” não são marca", (l) => l.pronto && l.itens.length === 3 && alvos(l, "circulo").length === 1 && sobre(alvos(l, "circulo")[0], 281, 259) && sobre(alvos(l, "seta")[0], 281, 259) && l.itens.some((i) => i.tipo === "escrita" && i.ligado_a)],
  "p2.jpg": ["destacador na linha 2 (Transportes Gama); a seta parou logo abaixo da divisa com a 3: tem de perguntar qual das duas", (l) => alvos(l, "destacador")[0]?.linha === 2 && l.abertos === 1 && l.conflitos[0].opcoes.map((o) => o.id.replace(/\.C\d+/, "")).slice(0, 2).sort().join() === "T1.L2,T1.L3"],
  "p3.png": ["caixa de erro sem marcação nenhuma", (l) => l.itens.length === 0], "p4.png": ["círculo em “Aguardando o Renato”", (l) => l.pronto && l.itens.length === 1 && l.itens[0].tipo === "circulo" && sobre(l.itens[0].alvos[0], 718, 118)],
};
const n = await abrirNavegador();
try {
  await n.ir("/aprovacao-visual/precisao/bateria.html?so=N01"); await n.aguardar("!!window.RESULTADO");
  for (const [f, [t, ok]] of Object.entries(CASOS)) {
    let b; try { b = execFileSync("git", ["-C", RAIZ, "show", DE + f], { maxBuffer: 1e8, stdio: ["ignore", "pipe", "ignore"] }); } catch (_) { diz(`PULOU ${f}: ramo do D1 não está nesta cópia (git fetch origin claude/d1-joana-v15)`); continue; }
    const [l, txt, E] = await n.js(`(async()=>{const im=new Image();im.src="data:image/${f.endsWith("jpg") ? "jpeg" : "png"};base64,${b.toString("base64")}";await im.decode();const cv=document.createElement("canvas");cv.width=im.width;cv.height=im.height;const g=cv.getContext("2d");g.drawImage(im,0,0);const r=BateriaPrecisao.ler(g.getImageData(0,0,cv.width,cv.height),[],true);return [r.l,LeituraD6.paraTexto(r.l),r.E]})()`);
    const passou = ok(l); if (!passou) ruim++; diz(`${passou ? "PASS " : "FALHA"} ${f}: ${t}\n${txt.split("\n").slice(1).map((x) => "        " + x).join("\n")}`); if (!passou) diz(JSON.stringify(E.tabelas.map((q) => [q.origem, q.caixa, q.linhas.map((k) => k.y0)])));
  }
} finally { await n.fechar(); }
diz(ruim ? `${ruim} FALHA(S)` : "PRINTS DO D1 OK"); writeFileSync(join(RAIZ, "aprovacao-visual/precisao/saidas/prints-d1.txt"), out.join("\n") + "\n"); process.exit(ruim ? 1 : 0);
