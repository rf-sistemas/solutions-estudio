// Gera a função da nativa com os registros reais: copia a base e encaixa trechos SÓ no nucleo.mjs. Serve para v183/funcao (r9, r9.1, r9.2, r9.3) e para a saída do encaixe do retorno nativo (que só mexe no index.ts).
//   node encaixar.mjs <pasta funcao da base> <destino novo>     âncora ausente ou repetida = PARAR, nada é gravado
import fs from "node:fs"; import path from "node:path"; import { fileURLToPath } from "node:url";
const [base, destino] = process.argv.slice(2), aqui = path.dirname(fileURLToPath(import.meta.url));
if (!base || !destino) { console.error("uso: node encaixar.mjs <funcao> <destino novo>"); process.exit(2); }
if (fs.existsSync(destino) && fs.readdirSync(destino).length) { console.error("PARAR: o destino já tem arquivos"); process.exit(3); }
const CONSULTA = '!resultado && !enc?.oferecer && (!enc || enc.classe === "consulta")';
const troca = [
  ['export const VERSAO = "JOANA-INTEGRAL/', (a) => 'import { textoRegistros, anotarPainel, ordensDe, foco, contradicoes, refazerRegistro, fechar, comRegistros } from "./registros.mjs";   // registros reais (ORD-20261226-SPK1M337)\n' + a],
  ["const [ctx, painel, estado] = await Promise.all([", () => "const lerRegistros = (tarefas) => dep.rpc(\"joana_integral_registros\", { p: { protocolo: msg.protocolo, seq: msg.seq, ...(tarefas ? { tarefas } : {}) } });\n  const [ctx, painel, estado, registros] = await Promise.all(["],
  ['dep.rpc("joana_integral_estado", { p: { protocolo: msg.protocolo, seq: msg.seq } }).catch((e) => ({ status: 500, erro: String(e?.message || e) }))', (a) => a + ",\n    lerRegistros().catch((e) => ({ status: 500, erro: String(e?.message || e) }))"],
  ['(te ? "\\n\\n" + te : "") + ', (a) => a + '((x) => (x ? "\\n\\n" + x : ""))(textoRegistros(opcoes.registros)) + '],
  ["const pedido = montarPedido(ctx, painel, recuperado, estado, { ", () => "const pedido = montarPedido(ctx, anotarPainel(painel, registros), recuperado, estado, { registros, "],
  ["const lidos = () => [painel, ", (a) => a + "registros, "],
  ['estado: o.estado || "concluida" })));', () => 'estado: o.estado || "concluida" }))).concat(ordensDe(registros));'],
  ["        if (enc?.oferecer && !resultado && !refezConf ", (a) => `        if (${CONSULTA} && !refezReg && contradicoes(texto, registros, foco(registros, pedidoTexto)).length) { refezReg = refezAcao = true; refazer(refazerRegistro(registros, foco(registros, pedidoTexto))); continue; }\n` + a],
  ["  let resultado = enc?.resultado ?? null, ", (a) => a + "refezReg = false, "],
  ['        } else if (c.name === "buscar_memoria") {', (a) => "          saida = await comRegistros(saida, lerRegistros);\n" + a],
  // L-1 (parecer D3 d9f3e1f): "retome"/"prossiga" que terminou com a ordem ACIONADA: responde só o registro do servidor; o modelo não é chamado (ele leu a Central antes de a ordem sair)
  ["    for (let rodada = 0; rodada <= MAX_RODADAS_FERRAMENTA; rodada++) {", () => '    const direto = enc?.classe === "retomar" && !!resultado?.item?.ordem?.acionada_em && !resultado.incerto;   // L-1\n    for (let rodada = direto ? MAX_RODADAS_FERRAMENTA + 1 : 0; rodada <= MAX_RODADAS_FERRAMENTA; rodada++) {'],
  ['    if (texto.length < 3) throw new Error("o modelo não produziu texto");', (a) => `    if (${CONSULTA}) texto = fechar(texto, registros, pedidoTexto, { itens: enc?.itens || [], max: MAX_TEXTO });\n` + a],
];
let t = fs.readFileSync(path.join(base, "nucleo.mjs"), "utf8"); if (t.includes("./registros.mjs")) { console.error("PARAR: a base já tem os registros reais"); process.exit(5); }
for (const [a, f] of troca) { if (t.split(a).length !== 2) { console.error("PARAR: âncora ausente ou repetida no nucleo.mjs: " + a.trim().slice(0, 70)); process.exit(4); } t = t.replace(a, () => f(a)); }
t = t.replace(/(export const VERSAO = "JOANA-INTEGRAL\/[^"]+)"/, '$1+registros2"');   // registros2: L-1 e L-2
fs.mkdirSync(destino, { recursive: true });
for (const n of fs.readdirSync(base)) if (n !== "nucleo.mjs") fs.copyFileSync(path.join(base, n), path.join(destino, n));
fs.copyFileSync(path.join(aqui, "registros.mjs"), path.join(destino, "registros.mjs")); fs.writeFileSync(path.join(destino, "nucleo.mjs"), t); console.log("encaixado em " + destino);
