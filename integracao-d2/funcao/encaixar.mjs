// Gera a função completa da Joana nativa com o D2, sobre a função EM USO no HML (Edge v23: v24 do D1 + entrega única), com ou sem a classificação 7N61AYDE:
// node encaixar.mjs <pasta da função em uso> <pasta nova>. Cada troca tem de casar o número exato de vezes; versão diferente = PARA, sem gravar nada.
import fs from "node:fs"; import path from "node:path"; import crypto from "node:crypto";
const [de, para] = process.argv.slice(2); if (!de || !para) { console.error("uso: node encaixar.mjs <de> <para>"); process.exit(2); }
// a base tem de ser UM dos conjuntos conferidos, inteiro, arquivo por arquivo (base.SHA256SUMS): nova versão do D1 ou do D4 = parar e refazer a conferência, nunca sobrescrever o trabalho deles.
// Conjuntos não se misturam: um arquivo de um e outro de outro = PARA.
const conjuntos = []; for (const l of fs.readFileSync(path.join(import.meta.dirname, "base.SHA256SUMS"), "utf8").trim().split("\n")) { const c = /^# conjunto: (\S+)/.exec(l); if (c) conjuntos.push({ nome: c[1], h: {} }); else if (l.trim() && conjuntos.length) { const [x, f] = l.split(/\s+/); conjuntos.at(-1).h[f] = x; } }
const tem = fs.readdirSync(de).filter((f) => fs.statSync(path.join(de, f)).isFile()), hs = Object.fromEntries(tem.map((f) => [f, crypto.createHash("sha256").update(fs.readFileSync(path.join(de, f))).digest("hex")]));
const difere = (c) => [...new Set([...tem, ...Object.keys(c.h)])].filter((f) => c.h[f] !== hs[f]), achado = conjuntos.find((c) => !difere(c).length);
if (!achado) { console.error("PARAR: a função não é nenhum dos conjuntos conferidos; diferem: " + conjuntos.map((c) => c.nome + " → " + difere(c).join(", ")).join(" · ")); process.exit(1); }
if (path.resolve(de) === path.resolve(para)) { console.error("PARAR: a saída não pode ser a pasta de origem"); process.exit(2); }
const T = {
  "encaminhar.mjs": [
    ['import { bahia } from "./nucleo.mjs";', 'import { bahia } from "./nucleo.mjs"; import { aoD2, lido, citado, doD2, nomeDe, agenteDe } from "./destino.mjs";   // D2: pedido por comando explícito', 1],
    ['async function continuar(id) { if (janelas) await janelas.garantir("dev1-claude", "pedido do titular");', 'async function continuar(id, quem) { if (janelas) await janelas.garantir(agenteDe({ executor: quem }), "pedido do titular");', 1],
    ["await continuar(r.item.id)", "await continuar(r.item.id, r.item.executor)", 2], ["await continuar(i.id)", "await continuar(i.id, i.executor)", 3],
    // a mensagem é lida com o D2 no lugar do D1; o texto que a autorização assina (sha256) continua o original
    ["async preparar(msg, texto, conversa = []) {\n", "async preparar(msg, original, conversa = []) {\n      const d2 = aoD2(original); let texto = lido(original); conversa = (conversa || []).map((h) => (h.autor === \"solicitante\" && aoD2(h.texto) ? { ...h, texto: lido(h.texto) } : h));\n", 1],
    ["      const e = { classe, ligado: s.ligado,", "      if (!d2 && (s.itens || []).some(doD2) && citado(texto) !== texto) { texto = citado(texto); ({ classe, veto, pedia, pediaAcao } = analisar(texto, { pendentes: (s.itens || []).filter(parada).map((i) => i.titulo) })); }   // fala do pedido que é do D2\n      const e = { classe, ligado: s.ligado,", 1],
    ['"confirmacao", msg.seq, texto, conf.integral)', '"confirmacao", msg.seq, original, conf.integral)', 1], ["sha256: await sha(texto) }", "sha256: await sha(original) }", 2],
    // v24: a missão é do D1. Comando explícito ao D2 numa mensagem que também parece missão nunca vira etapa do D1: ou sai como pedido único ao D2, ou é recusado com o motivo
    ["const ehMissao = !conf && !falta &&", "const ehMissao = !d2 && !conf && !falta &&", 1],
    ['      if (ehMissao) {   //', '      if (d2 && classe !== "acao" && pareceMissao(texto)) { e.classe = "acao"; dizer({ recusa: { codigo: "d2_so_comando", motivo: \'a missão em etapas é só do D1; para o D2, envie um pedido começando com "Encaminhe ao D2:"\' } }); return e; }\n      if (ehMissao) {   //', 1],
    ['e.oferecer = true; e.autorizacao = await autorizacao("comando", msg.seq, texto); }', 'e.oferecer = true; e.destino = d2 ? "D2" : "D1"; e.autorizacao = await autorizacao("comando", msg.seq, original); }', 1],
    // ao D2 não há "Encaminho ao D1?": sem comando limpo, nada sai e a resposta diz como pedir
    ["const dizer = (x) => { ", 'const dizer = (x) => { if (d2 && x.confirmar) x = { recusa: { codigo: "d2_so_comando", motivo: `o pedido ao D2 precisa sair limpo${x.confirmar.condicao ? ` e traz uma condição («${x.confirmar.condicao}»)` : x.confirmar.motivo ? " e " + x.confirmar.motivo : ""}; envie de novo começando com "Encaminhe ao D2:", só com o que desenvolver` } }; ', 1],
    ["comando explícito de encaminhar ao D1, já", 'comando explícito de encaminhar ao " + (e.destino || "D1") + ", já', 1],
    ["cancelado nem que o D1 parou.`", "cancelado nem que o ${nomeDe(e.itens?.[0])} parou.`", 1], ["cancelada nem que o D1 parou.`", "cancelada nem que o ${nomeDe(e.itens?.[0])} parou.`", 1],
    ['", D1 acionado em "', '`, ${nomeDe(i)} acionado em `', 1], ['" (D1 acionado em "', '` (${nomeDe(i)} acionado em `', 1],
    ["emitida e D1 acionado em", "emitida e ${nomeDe(i)} acionado em", 1], ["O retorno do D1 e do D3", "O retorno do ${nomeDe(i)} e do D3", 1], ["mas o D1 ainda NÃO", "mas o ${nomeDe(i)} ainda NÃO", 1],
    ["emite a ordem ao D1. Use só", "emite a ordem ao D1 (ou ao D2, se o comando for ao D2). Use só", 1],
  ],
  "emissor.mjs": [
    ['if (o.para !== "dev1-claude" ||', 'if (!["dev1-claude", "desenvolvedor-2"].includes(o.para) ||', 1],
    ["const motivoDe = (ac) =>", 'const motivoDe = (ac, quem = "D1") =>', 1], ['motivo: "o D1 não foi acionado: "', 'motivo: "o " + quem + " não foi acionado: "', 1],
    ["return motivoDe(await acionar(ct, r.id));", 'return motivoDe(await acionar(ct, r.id), o.para === "desenvolvedor-2" ? "D2" : "D1");', 1],
  ],
  "emissor-ciclo.mjs": [['"dev1-claude": { tipo: "executar", repositorio: "rf-sistemas/solutions-estudio" } };', '"dev1-claude": { tipo: "executar", repositorio: "rf-sistemas/solutions-estudio" }, "desenvolvedor-2": { tipo: "executar", repositorio: "rf-sistemas/solutions-estudio" } };', 1]],
  "nucleo.mjs": [
    ['import { promessas, cortarPromessas,', 'import { citado } from "./destino.mjs"; import { promessas, cortarPromessas,', 1],
    // afirmação sobre o D2 ("o D2 já está trabalhando") passa pela mesma prova exigida para o D1
    ["promessas(texto, fatos()).length", "promessas(citado(texto), fatosD2()).length", 1],
    ["const antes = texto; texto = cortarPromessas(texto, fatos());", 'const antes = texto; { const c = citado(texto); if (c === texto) texto = cortarPromessas(texto, fatosD2()); else { const k = cortarPromessas(c, fatosD2()); if (k !== c) texto = k; } }', 1],
    ['  let texto = "", ultimo = 0,', '  const fatosD2 = () => { const f = fatos(), t = (l) => (l || []).map((o) => (o?.para === "desenvolvedor-2" ? { ...o, para: "dev1-claude" } : o)); f.leitura = { ...f.leitura, texto: citado(f.leitura.texto), ordens: t(f.leitura.ordens) }; return f; };\n  let texto = "", ultimo = 0,', 1],
  ],
};
const novo = {}; for (const [f, l] of Object.entries(T)) { let s = fs.readFileSync(path.join(de, f), "utf8");
  for (const [a, b, n] of l) { const k = s.split(a).length - 1; if (k !== n) { console.error(`PARAR: ${f}: "${a.slice(0, 70)}" casou ${k}, esperado ${n}`); process.exit(1); } s = s.split(a).join(b); } novo[f] = s; }
fs.mkdirSync(para, { recursive: true }); for (const f of fs.readdirSync(de)) if (fs.statSync(path.join(de, f)).isFile()) fs.copyFileSync(path.join(de, f), path.join(para, f));
for (const [f, s] of Object.entries(novo)) fs.writeFileSync(path.join(para, f), s); fs.copyFileSync(path.join(import.meta.dirname, "destino.mjs"), path.join(para, "destino.mjs")); console.log("encaixado em " + para + " (base " + achado.nome + ")");
