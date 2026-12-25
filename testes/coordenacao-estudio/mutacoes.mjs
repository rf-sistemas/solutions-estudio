// D8 · defeitos plantados na tela e na porta, um de cada vez, numa cópia temporária: a suíte tem de reprovar cada um. Rodar: MUTACOES=1 bash testes/coordenacao-estudio/rodar.sh
import { readFileSync, writeFileSync, mkdtempSync, cpSync, symlinkSync, readdirSync, mkdirSync, rmSync } from "node:fs"; import { join } from "node:path"; import { tmpdir } from "node:os"; import { spawn } from "node:child_process";
const RAIZ = new URL("../../", import.meta.url).pathname, N = "coordenacao-estudio/nucleo.mjs", C = "coordenacao-estudio/coordenacao.mjs", P = "estudio-integrado/coordenacao/porta-coordenacao.js", d4 = "d4-coordenacao", d8 = "d8-porta";
const M = [
  ["controle, sem defeito: tudo passa", N, "", "", "nucleo", "N-0[2-7]"],
  ["parecer sem assinatura do D3 conta como aprovado", N, "v?.valido === true ?", "v ?", "nucleo", "N-06"],
  ["complemento assinado deixa o texto ilegível", N, "const mais = complementada(p);", "const mais = false;", "nucleo", "N-07"],
  ["logo depois de complementar, pede outro", N, "- new Date(a.em) < 180000", "- new Date(a.em) < 0", d4, "T-08"],
  ["Suspender some da faixa", C, 'roda.length === 1 ? bt("suspender"', 'roda.length === 9 ? bt("suspender"', d4, "T-12 galaxy"],
  ["tentar de novo pede outra assinatura", C, "const r = pendente ?", "const r = false ?", d4, "T-02"],
  ["coordenação desligada ainda oferece assinatura", C, "podeDecidir() && c.ligado !== false &&", "podeDecidir() &&", d4, "T-11"],
  ["texto com caractere escondido pode ser assinado", C, "&& !oculto &&", "&&", d4, "T-11"],
  ["relógio errado fecha a porta para tentar de novo", C, "/relógio|hora do aparelho/.test", "/nunca/.test", d4, "T-09"],
  ["número do ato some da folha", C, "lado: `<h3>Ato nº ${esc(p.ato)}</h3><dl>", "lado: `<dl>", d4, "T-02"],
  ["o resumo do complemento mostra outros números", C, "(await montarComplemento(p, ler(f))).resumo", "(await montarComplemento(p, { ...ler(f), ordens: ler(f).ordens + 1 })).resumo", d4, "T-08"],
  ["o aviso da suspensão não aparece", C, 'texto: r.aviso ?? "Nenhuma ordem nova sai."', 'texto: "Nenhuma ordem nova sai."', d4, "T-04"],
  ["o texto da folha vira HTML", C, '<pre tabindex="0">${esc(p.texto)}</pre>', '<pre tabindex="0">${p.texto}</pre>', d4, "T-06"],
  ["uma falha do servidor apaga o cartão e o Suspender", C, "&& !c.propostas.length) c.fora = Date.now();", ") { c.propostas = []; c.fora = Date.now(); }", d4, "T-13"],
  ["dados velhos sem aviso no cartão", C, "${c.falha ? nota(", "${false ? nota(", d4, "T-13"],
  ["dados velhos sem aviso na faixa", C, ".filter(({ c }) => c.falha)", ".filter(() => false)", d4, "T-13"],
  ["servidor que volta não é relido", C, "c.fora ? Date.now() - c.fora >= FORA_MS :", "c.fora ? false :", d4, "T-14"],
  ["validade da folha vem do campo solto", C, '${t ? t.horas + " h depois da assinatura" : "veja o texto"}', "${esc(p.validade_h)} h depois da assinatura", d4, "T-15"],
  ["decisão confirmada não aparece se a leitura seguinte falhar (T-4)", C, "c.vez++; Object.assign(x, muda);", "return;", d4, "T-16"],
  ["leitura antiga desfaz a decisão confirmada", C, "if (c.vez !== vez) falha", "if (false) falha", d4, "T-16"],
  ["interromper aparece em ordem que o servidor não deixa", N, "o.pode_interromper === true", "true", "nucleo", "N-08"],
  ["a folha de interromper mostra outro texto", C, 'querySelector("#coTexto").textContent = t;', 'querySelector("#coTexto").textContent = t.replace("D6", "D5");', d4, "T-17"],
  ["o motivo vira HTML", C, 'querySelector("#coTexto").textContent = t;', 'querySelector("#coTexto").innerHTML = t;', d4, "T-17"],
  ["a passkey assina só o texto, não a ordem", C, "porta().assinar(m.corpo, null)", "porta().assinar(m.texto, null)", d4, "T-17"],
  ["interromper some com a proposta suspensa", C, "x.interrompivel && podeDecidir()", 'x.interrompivel && p.estado === "autorizada" && podeDecidir()', d4, "T-18"],
  ["quem não decide vê o botão de interromper", C, "x.interrompivel && podeDecidir()", "x.interrompivel", d4, "T-19"],
  ["a faixa leva só ao começo do cartão (A1)", C, "const li = codigo && passoNaTela(prp, codigo), alvo", "const li = null, alvo", d4, "T-20 tablet-navegador"],
  ["a folha não diz quando o agente para (A2)", C, "para no próximo contato com a Central, não no instante da assinatura.", "para.", d4, "T-21"],
  ["a tela pula para o fim depois de interromper (A3)", C, 'let visto = ""; fixarNaOrdem(p.proposta, codigo);', 'let visto = "";', d4, "T-20 tablet-navegador"],
  ["a pessoa não consegue mais rolar depois de interromper", C, 'if (e.isTrusted && !e.target.closest?.("#coFolha")) soltarOrdem();', "", d4, "T-20 tablet-navegador"],
  ["a porta não deixa complementar", P, "autorizar|complementar|recusar", "autorizar|recusar", d8, "D-06"],
  ["a porta não deixa interromper", P, "|suspender|interromper", "|suspender", d8, "D-07"],
  ["a porta liga sozinha", P, 'S.dataset.ligado !== "1"', "false", d8, "D-02"],
  ["qualquer pessoa pode decidir na tela", P, "return !!q && PESSOAS.includes(q);", "return true;", d8, "D-03"],
  ["a porta assina outro texto", P, "encode(texto)", 'encode(texto + " ")', d8, "D-01"],
  ["a porta aceita qualquer rota", P, "if (!ROTAS[via].test(caminho))", "if (false)", d8, "D-05"],
  ["a digital deixa de ser exigida", P, 'userVerification: "required"', 'userVerification: "discouraged"', d8, "D-03"],
];
const COPIA = ["coordenacao-estudio", "estudio-integrado", "testes/coordenacao-estudio"];
async function um([nome, arq, de, para, suite, filtro]) {
  const t = mkdtempSync(join(tmpdir(), "mut-")); mkdirSync(join(t, "testes")); for (const x of readdirSync(RAIZ)) if (![".git", "testes", ...COPIA].includes(x)) symlinkSync(join(RAIZ, x), join(t, x)); for (const x of COPIA) cpSync(join(RAIZ, x), join(t, x), { recursive: true });
  if (de) { const s = readFileSync(join(t, arq), "utf8"); if (s.split(de).length !== 2) throw new Error("defeito não encaixa: " + nome); writeFileSync(join(t, arq), s.replace(de, () => para)); }
  const r = await new Promise((ok) => { let s = ""; const { NODE_TEST_CONTEXT, ...env } = process.env, c = spawn("node", ["--test", "--experimental-strip-types", "--no-warnings", "--test-reporter=spec", "--test-force-exit", "--test-timeout=90000", "--test-name-pattern=" + filtro, join(t, "testes/coordenacao-estudio", suite + ".test.mjs")], { env, cwd: process.cwd() }); c.stdout.on("data", (x) => (s += x)); c.stderr.on("data", (x) => (s += x)); c.on("close", (k) => ok({ k, s })); });
  rmSync(t, { recursive: true, force: true }); const m = /Error[^\n]*: ([^\n]{0,110})/.exec(r.s), certo = de ? r.k !== 0 && new RegExp("✖ " + filtro).test(r.s) : r.k === 0; console.log(`${certo ? "✔" : "✖"} ${nome}${de ? (certo ? " → reprovado por " + filtro + (m ? ` (${m[1].trim()})` : "") : " → ESCAPOU de " + filtro) : ""}`); return certo;
}
const so = process.env.SO ? M.filter((m) => m[0].includes(process.env.SO)) : M; let i = 0, bons = 0; await Promise.all(Array.from({ length: 3 }, async () => { while (i < so.length) { const certo = await um(so[i++]); if (certo) bons++; } }));
console.log(`${bons} de ${so.length} como esperado`); process.exit(bons === so.length ? 0 : 1);
