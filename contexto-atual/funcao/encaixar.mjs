// D1 · encaixe do contexto atual na função joana-integral-tst EM USO (Edge v29). LABORATÓRIO: só gera arquivos; não implanta.
// node encaixar.mjs <pasta da função em uso> <pasta nova>. A v29 não está neste repositório: cada âncora casa UMA vez, senão PARA sem gravar nada. O sha256 da base e do resultado sai no fim.
import fs from "node:fs"; import path from "node:path"; import crypto from "node:crypto"; import { spawnSync } from "node:child_process";
const [de, para] = process.argv.slice(2), parar = (m, c = 1) => { console.error("PARAR: " + m); process.exit(c); };
if (!de || !para) parar("uso: node encaixar.mjs <de> <para>", 2); if (fs.existsSync(para)) parar("a pasta de saída tem de ser nova", 2); if (fs.existsSync(path.join(de, "contexto.mjs"))) parar("já encaixado");
const T = {
  "intencao.mjs": [
    [/^(?=import \{ vetoDe \} from "\.\/veto\.mjs";)/gm, 'import { neutra } from "./contexto.mjs";\n'],
    // causa 1: "Teste de comunicação 01" era lido como dúvida, suspendia o pedido parado e pedia "prossiga"
    ["confirmacao(texto) || RE_CORTESIA.test(t) ||", "confirmacao(texto) || RE_CORTESIA.test(t) || neutra(texto) ||"],
  ],
  "encaminhar.mjs": [
    [/^(?=import \{ bahia \} from "\.\/nucleo\.mjs";)/gm, 'import { neutra } from "./contexto.mjs";\n'],
    // causa 2: a suspensão ANTIGA era anunciada de novo a cada mensagem. A leitura continua gravada; só se anuncia o que ESTA mensagem suspendeu
    ['if (d.suspensas?.length || (efeito === "veto" && d.ativas?.length)) tambem = { suspensas: d.suspensas,', 'const novas = efeito === "duvida" || neutra(texto, true) ? (d.suspensas || []).filter((x) => !parados.some((i) => i.id === x.id && i.suspensa)) : d.suspensas; if (novas?.length || (efeito === "veto" && d.ativas?.length)) tambem = { suspensas: novas,'],
    // ordem já autorizada que só esperava esta leitura continua saindo, como já ocorria com "Bom dia"; a resposta tem de dizer
    ['x.motivo_codigo === "mensagem_nova" && !x.suspensa && x.seq < msg.seq)) { try {', 'x.motivo_codigo === "mensagem_nova" && !x.suspensa && x.seq < msg.seq)) { e.seguiu = true; try {'],
    ['if (efeito === "veto" && !pediaAcao && s.ligado && !parados.length) {', 'if (efeito === "veto" && !pediaAcao && s.ligado && !parados.length && !neutra(texto, true)) {'],
  ],
  "nucleo.mjs": [
    [/^export const VERSAO = "([^"]+)";/gm, 'import { neutra, confirmar, sobreEstado, soDaMensagem, conferirEstado, porEstado, FORA } from "./contexto.mjs";\nexport const VERSAO = "$1+contexto1";'],
    ["tEnc = textoEncaminhamentos(en);", "tEnc = en?.fora ? FORA : textoEncaminhamentos(en);"],
    ["  const pedido = montarPedido(ctx,", '  const soRecebida = neutra(pedidoTexto, true) && !enc?.resultado && !enc?.oferecer && !enc?.seguiu;   // só confirmar: sem modelo, sem histórico, sem custo\n  if (enc?.classe === "consulta" && !enc.resultado && !enc.oferecer && !enc.seguiu && !enc.janelas && !enc.indisponivel && !sobreEstado(pedidoTexto, enc.itens)) enc.fora = true;\n  const pedido = montarPedido(ctx,'],
    ["    const direto = (", "    const direto = soRecebida || ("],
    ["    texto = texto.trim();\n    if (enc) {", "    texto = soRecebida ? confirmar(pedidoTexto) : enc?.fora ? soDaMensagem(texto) : texto.trim();\n    const conferido = direto ? null : await conferirEstado(texto, { estado, registros, itens: enc?.itens || [], ler: lerRegistros }); if (conferido) texto = conferido.texto;\n    if (enc && !soRecebida) {"],
    // causa 3: toda consulta levava o registro do pedido parado, com o veto, mesmo sem ninguém perguntar
    ["&& (enc.itens?.length || RE_FALA_ENC", "&& ((enc.itens?.length && !enc.fora) || RE_FALA_ENC"],
    // causa 4: "ORD-… em execução" copiado da conversa passava quando a ordem não estava na leitura
    ['    if (texto.length < 3) throw new Error("o modelo não produziu texto");', '    if (conferido) texto = porEstado(texto, conferido.linhas, MAX_TEXTO);\n    if (texto.length < 3) throw new Error("o modelo não produziu texto");'],
  ],
};
const sha = (s) => crypto.createHash("sha256").update(s).digest("hex"), novo = {}, base = {}, saida = {};
for (const [f, l] of Object.entries(T)) { const a = path.join(de, f); if (!fs.existsSync(a)) parar("falta " + f); let s = fs.readFileSync(a, "utf8"); base[f] = sha(s);
  for (const [x, y] of l) { const re = x instanceof RegExp, k = re ? [...s.matchAll(x)].length : s.split(x).length - 1; if (k !== 1) parar(`${f}: "${String(x).slice(0, 70)}" casou ${k}, esperado 1`); s = re ? s.replace(x, y) : s.split(x).join(y); }
  novo[f] = s; saida[f] = sha(s); }
fs.cpSync(de, para, { recursive: true }); for (const [f, s] of Object.entries(novo)) fs.writeFileSync(path.join(para, f), s); fs.copyFileSync(path.join(import.meta.dirname, "contexto.mjs"), path.join(para, "contexto.mjs"));
for (const f of [...Object.keys(T), "contexto.mjs"]) { const v = spawnSync(process.execPath, ["--check", path.join(para, f)], { encoding: "utf8" }); if (v.status) { fs.rmSync(para, { recursive: true, force: true }); parar(f + " não compila: " + v.stderr.slice(0, 300)); } }
console.log("encaixado em " + para + "\nbase: " + JSON.stringify(base) + "\nresultado: " + JSON.stringify(saida));
