// Mutações da leitura: desliga uma regra por vez numa cópia e exige que algum teste de regra falhe. Uso: node precisao/teste/mutacoes.mjs
import { cpSync, mkdtempSync, readFileSync, writeFileSync, rmSync } from "node:fs"; import { join } from "node:path"; import { tmpdir } from "node:os"; import { spawn } from "node:child_process"; import { RAIZ } from "./navegador.mjs";
const AV = join(RAIZ, "aprovacao-visual"), LE = "precisao/leitura-core.js", NU = "prototipo/aprovacao-core.js", IN = "precisao/interpretacao/interpretar.js", TX = "precisao/interpretacao/textos.js", GE = "precisao/interpretacao/geometria.js", TM = "precisao/interpretacao/tela-ou-marca.js";
const M = [
  [LE, "ponta na divisa deixa de perguntar", "if (viz) { const [a, b]", "if (false) { const [a, b]"],
  [LE, "faixa de dúvida quase some", "TOL_FRACAO: 0.2, TOL_MIN: 3,", "TOL_FRACAO: 0.01, TOL_MIN: 1,"],
  [LE, "faixa de dúvida toma a linha toda", "Math.min((l.y1 - l.y0) * 0.4,", "Math.max((l.y1 - l.y0) * 0.6,"],
  [LE, "fica pronta com dúvida aberta", "pronto: !abertos.length", "pronto: true"],
  [LE, "resposta que não é opção vale", "op = opcoes.find((o) => o.id === r) || (livre", "op = opcoes.find((o) => o.id === r) || (r && opcoes[0]) || (livre"],
  [LE, "resposta sobrevive a mexer na marca", "const chave = [tipo, geo,", "const chave = [tipo,"],
  [LE, "ponta trocada pela cauda", "cauda: p[0].slice(0, 2), ponta: p.at(-1).slice(0, 2)", "cauda: p.at(-1).slice(0, 2), ponta: p[0].slice(0, 2)"],
  [LE, "seta fora da imagem é aceita", 'if (x < 0 || y < 0 || x > E.largura || y > E.altura) return { alvos: [], motivo: "fora" };', ""],
  [LE, "botões vizinhos: escolhe um sozinho", "if (perto.length > 1 && perto[1].d - perto[0].d < Math.max(4, perto[1].d * 0.25))", "if (false)"],
  [LE, "seta ao lado da tabela ignora o desacordo", "return a === b ? nivel :", "return true ? nivel :"],
  [LE, "linha coberta pela metade conta como inteira", "FAIXA_SIM: 0.75", "FAIXA_SIM: 0.3"],
  [LE, "seta que segue para outra marca não pergunta", "else if (rumo.d > 0 && rumo.d <= 30 * s", "else if (false && rumo.d <= 30 * s"],
  [LE, "texto entre duas marcas vai para a primeira", "if (emp.length === 1)", "if (true)"],
  [LE, "texto longe é ligado à força", "k.d <= LIM.TEXTO_PERTO * s", "true"],
  [LE, "pedidos opostos passam", "|| !seOpoem(p.tx, q.tx)) continue;", "|| true) continue;"],
  [LE, "pedidos opostos em linhas diferentes perguntam", "(p.m !== q.m && !comum) ||", ""],
  [LE, "“não” deixa de inverter o pedido", "/\\b(nao|nunca|sem)\\s+(\\w+\\s+)?$/.test(x.slice(0, m.index)) ?", "false ?"],
  [LE, "destino (“para a linha 2”) vira linha citada", ".test(x.slice(0, m.index))) continue;", ".test(\"\")) continue;"],
  [LE, "texto que cita outra linha não pergunta", "|| cit.every((n) => ls.some((a) => a.linha === n))) continue;", "|| true) continue;"],
  [LE, "reta sem ponta vira seta sozinha", 'if (i.tipo === "linha") {', "if (false) {"],
  [LE, "dúvida some do texto enviado", "for (const c of l.conflitos) if (!c.resposta) L.push(", "for (const c of []) L.push("],
  [LE, "texto cortado sem avisar", "if (k < L.length) t +=", "if (false) t +="],
  [LE, "cabeçalho contado como linha 1", "n: cab ? i : i + 1", "n: i + 1"],
  [LE, "texto em cima da tabela vira linha", "if (mesmaColuna(g, ys[0] - m, ys[0], ys[0], ys[1]))", "if (temLinha(g, ys[0] - m, ys[0]))"],
  [LE, "marca do print atrapalha achar a divisa", "if (ign && (ign[i] || ign[i - atras]))", "if (false)"],
  [LE, "contorno fino de campo vira marca", "if (w < 2.6 * s &&", "if (false &&"],
  [NU, "ajuste fino não desfaz", "const para = sentido === 1 ? cmd.depois : cmd.antes", "const para = cmd.depois"],
  [NU, "só leitura responde a dúvida", 'function esclarecer(u, vid, { chave, tipo, pergunta, resposta, rotulo } = {}) {\n      exigir(u, "comentar");', "function esclarecer(u, vid, { chave, tipo, pergunta, resposta, rotulo } = {}) {"],
  [NU, "resposta não fica no registro", 'registrar(u, "esclareceu",', '(() => {})(u, "esclareceu",'],
  [TX, "afirma o texto mesmo quando as leituras discordam", "alta = a.f !== \"ruim\" && a.q === ls.length && a.c >=", "alta = a.f !== \"ruim\" && a.q >= 1 && a.c >="],
  [TX, "formato impossível é afirmado", 'alta = a.f !== "ruim" &&', "alta = true &&"],
  [TX, "palavra a uma letra de outra passa sem perguntar", "if (e && !plural && (e.trocada", "if (false && (e.trocada"],
  [IN, "fica pronta com dúvida de texto aberta", "l.pronto = l.abertos === 0;", "l.pronto = true;"],
  [IN, "marca maior que o elemento não pergunta", 'if (!varios && ((x > a.caixa.x0', 'if (true || ((x > a.caixa.x0'],
  [IN, "cantos dados pela pessoa são ignorados", "G.endireitar(", "((i, o) => G.endireitar(i, { ...o, cantos: null }))("],
  [IN, "alvo volta em coordenadas da imagem endireitada", "[c.x0, c.y1]].map(([x, y]) => G.aplicar(T.H, x, y)", "[c.x0, c.y1]].map(([x, y]) => [x, y]"],
  [GE, "inclinação não é corrigida", 'if (a.tipo === "reta" || a.tipo === "indefinida" || op.cantos)', "if (true)"],
  // achados do teste no tablet e da validação do D5
  [TX, "o sinal de menos é limpo como sujeira", 'return (m ? "-" : "") + r', 'return "" + r'],
  [TX, "o menos no fim (318,00-) some", '(fim && !m ? "-" : "")', '""'],
  [TX, "código com sinais que se confundem é afirmado", 'if (d.certeza === "alta" && codigoAmbiguo(d.texto)) d.certeza = "media";', ""],
  [TX, "resto de borda vira opção", "return !BORDA.test(e.t) &&", "return true &&"],
  [IN, "o traço da imagem não é conferido", "if (!partes && tracoAntes(T, x0, y0, y1, lim) == null) return v;", "if (!partes) return v;"],
  [IN, "acha traço onde não há", "if (!partes && tracoAntes(T, x0, y0, y1, lim) == null) return v;", ""],
  [IN, "menu ao lado conta como coluna", "function menuAoLado(blocos, ys, xs, k, alt, riscos, empe) {", "function menuAoLado(blocos, ys, xs, k, alt, riscos, empe) { return false;"],
  [IN, "borda colorida de campo vira marca", "pr = semContorno(L.lerPrint(foto ? clara : semBordas(clara), { foto }), R, z)", "pr = L.lerPrint(clara, { foto })"],
  [IN, "botão colorido de letra branca vira destacador", 'w < 16 * alt && !naTab(m.caixa) && letraLimpa(m)', "false"],
  [IN, "qualquer destacador é tomado por botão", 'w < 16 * alt && !naTab(m.caixa) && letraLimpa(m)', "true"],
  [IN, "letra pequena demais é afirmada sem confirmar o lugar", "if (T.altura_letra < 5.2) for", "if (false) for"],
  [IN, "imagem de 12 MP não é reduzida", "if (n <= GRANDE || op.inteira)", "if (true)"],
  [IN, "imagem reduzida devolve pontos da cópia pequena", "T.H = G.mul([1 / kx, 0, 0, 0, 1 / ky, 0, 0, 0, 1], T.H);", ""],
  [TM, "ícone de uma fileira volta a ser marca", "if (icones.some(", "if ([].some("],
  [TM, "barra de outra cor no pé da tela esconde os ícones", "return m.n > 0.42 * n ?", "return false ?"],
  [TM, "faixas iguais da agenda voltam a ser marca", "<= 5 * s).length >= 3) tela.add(m);", "<= 5 * s).length >= 99) tela.add(m);"],
  [TM, "destacador largo da pessoa some", "if (maior >= 0.4 * alt)", "if (true)"],
  [TM, "anel sem texto volta a gerar leitura", 'if (m.tipo === "circulo" && Math.abs(w - h)', 'if (false && Math.abs(w - h)'],
  [TM, "círculo em volta de um número deixa de ser marca", "&& !textos.some((t) => meioX(t) > c.x0", "&& ![].some((t) => meioX(t) > c.x0"],
  [IN, "botão na ponta da seta não tem prioridade", "naPonta: (p, dir) => botaoNaPonta(T, p, dir)", "naPonta: null"],
  [IN, "seta que sai de um botão para o vizinho não pergunta", "return sai ? [bloco(r), bloco(sai)] : [bloco(r)];", "return [bloco(r)];"],
  [IN, "possível marca entra sem a pessoa aceitar", "T.possiveis.filter((m) => aceitas.includes(m.id))", "T.possiveis"],
  [IN, "“Não é marca” não tira a marca desenhada", ", ignoradas: descartadas });", " });"],
  [TX, "opção sem relação volta a ser oferecida", "if (boas.length) return [a, ...boas];", "return ops;"],
  [LE, "“Nenhuma das opções” deixa a dúvida aberta", '(livre && r === "nenhuma" ? NENHUMA : null)', "null"],
];
for (const [arq, nome, de] of M) if (readFileSync(join(AV, arq), "utf8").split(de).length !== 2) throw new Error("trecho não é único: " + nome);
const T = mkdtempSync(join(tmpdir(), "d6mut-")); let pega = 0, k = 0; const linhas = [];
const uma = async (j) => {
  const [arq, nome, de, para] = M[j], dir = join(T, "m" + j); for (const p of ["precisao/leitura-core.js", "precisao/teste/leitura.test.cjs", "precisao/teste/interpretacao.test.cjs", ...["interpretar", "textos", "geometria", "tela-ou-marca", "medicao/comparar"].map((k) => `precisao/interpretacao/${k}.js`), "prototipo"]) cpSync(join(AV, p), join(dir, p), { recursive: true });
  const f = join(dir, arq), t = readFileSync(f, "utf8"); if (t.split(de).length !== 2) throw new Error("trecho não é único: " + nome); writeFileSync(f, t.replace(de, () => para));
  const cod = await new Promise((r) => spawn("node", ["--test", join(dir, `precisao/teste/${arq.includes("interpretacao") ? "interpretacao" : "leitura"}.test.cjs`)], { stdio: "ignore" }).on("close", r)); if (cod) pega++; linhas[j] = `${cod ? "PEGA   " : "ESCAPOU"} ${nome}`;
};
await Promise.all(Array.from({ length: 3 }, async () => { while (k < M.length) await uma(k++); }));
rmSync(T, { recursive: true, force: true }); const txt = linhas.join("\n") + `\n${pega}/${M.length} mutações pegas\n`; process.stdout.write(txt); writeFileSync(join(AV, "precisao/saidas/mutacoes.txt"), txt); process.exit(pega === M.length ? 0 : 1);
