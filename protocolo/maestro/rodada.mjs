// DEV102 · MAESTRO/1 × CENTRAL-IAP/1.2.0 — entrega por ORDEM e RODADA (D1, 20/12/2026). Módulo NOVO: o maestro-core.mjs fica intacto
// (pino do D2: a cópia da IAP v0.1.29 é byte a byte a de 35b0c0e). Lado do Maestro/revisor do que a IAP já faz no executor:
//   • a rodada vem da CHAVE ASSINADA: chave_idempotencia = <ord>:r<N>:<tipo>:<seq> (entra no conteúdo assinado e no id MEV);
//   • a nota terminal sai no formato da Central 1.2.0: "[MAESTRO/1 <tipo>] <ORD> r<N> <MEV-id> …" (escritaPts do núcleo não traz r<N>,
//     e a Central recusa terminal sem r<N> em ordem reaberta — rodada_ausente);
//   • a entrega fica no RAMO DA ORDEM (M8 do núcleo: entrega/<ordem>) com UM ARQUIVO POR RODADA (resultados/<ORD>-rN.md quando N > 0);
//   • conferirTerminal é o conferidor EXTERNO (revisor/Maestro): tipo e ordem do TEXTO e da CHAVE contra o evento (correção que o
//     D3 pediu ao D2 no O-1b de a39837f: comparar o tipo do texto e a ordem da chave, não só o tipo da chave).
// Só JS puro (Node e Deno). Não assina, não grava, não aciona.
import { escritaPts } from "./maestro-core.mjs";

export const RE_CHAVE = /^(ord-[0-9]{8}-[0-9a-z]{8}):r(0|[1-9][0-9]{0,2}):(entrega|impedimento|correcao):([0-9]+)$/;
export const RE_TERMINAL = /^\[MAESTRO\/1 (entrega|impedimento)\] (ORD-[0-9]{8}-[0-9A-Z]{8})( r(0|[1-9][0-9]{0,2}))? (MEV-[0-9a-f]{24})(\s|$)/;   // o mesmo da Central rev. 2–4
export const TERMINAIS = ["entrega", "impedimento"];

/** rodada declarada na chave assinada do evento, conferida contra o próprio evento (ordem e tipo); null se fora do formato */
export function rodadaDaChave(ev) {
  const m = RE_CHAVE.exec(String(ev?.chave_idempotencia ?? ""));
  if (!m || m[1] !== String(ev?.ordem ?? "").toLowerCase() || m[3] !== ev?.tipo) return null;
  return Number(m[2]);
}
/** nome do arquivo de resultado da rodada dentro do ramo da ordem (r0 = o arquivo da ordem; rN = um arquivo próprio) */
export const arquivoDaRodada = (ordem, n) => `resultados/${ordem}${n > 0 ? "-r" + n : ""}.md`;
export const ramoDaOrdem = (ordem) => "entrega/" + String(ordem).toLowerCase();

/** texto da nota terminal no formato CENTRAL-IAP/1.2.0 (só entrega/impedimento, só com rodada na chave assinada) */
export function textoTerminal(ev) {
  if (!TERMINAIS.includes(ev?.tipo)) throw new Error("só entrega e impedimento são terminais");
  const n = rodadaDaChave(ev); if (n === null) throw new Error("chave_idempotencia sem rodada válida para esta ordem e tipo (<ord>:r<N>:<tipo>:<seq>)");
  const base = escritaPts(ev).find((x) => x.acao === "nota").texto;   // o detalhe do núcleo, sem reescrever
  const cab = `[MAESTRO/1 ${ev.tipo}] ${ev.ordem} ${ev.id}`;
  if (!base.startsWith(cab)) throw new Error("núcleo mudou o formato do terminal");
  return (`[MAESTRO/1 ${ev.tipo}] ${ev.ordem} r${n} ${ev.id}` + base.slice(cab.length)).slice(0, 4000);
}
/** escritaPts com a rodada: mesma estrutura do núcleo (impedimento = fase + nota; demais = nota), texto da nota no formato 1.2.0 */
export function escritaPtsRodada(ev) {
  const r = escritaPts(ev);
  return TERMINAIS.includes(ev.tipo) ? r.map((x) => (x.acao === "nota" ? { ...x, texto: textoTerminal(ev) } : x)) : r;
}
/** conferidor externo: a nota lida na Central corresponde EXATAMENTE ao evento assinado (tipo, ordem, MEV e rodada do texto e da chave) */
export function conferirTerminal(ev, texto, { rodadaEsperada } = {}) {
  const t = RE_TERMINAL.exec(String(texto ?? ""));
  if (!t) return { ok: false, motivo: "texto não é terminal no formato exato" };
  const n = rodadaDaChave(ev); if (n === null) return { ok: false, motivo: "chave sem rodada, ou de outra ordem/tipo" };
  const nt = t[4] === undefined ? 0 : Number(t[4]);
  if (t[1] !== ev.tipo) return { ok: false, motivo: `tipo do texto (${t[1]}) diferente do evento (${ev.tipo})` };
  if (t[2] !== ev.ordem) return { ok: false, motivo: "ordem do texto diferente do evento" };
  if (t[5] !== ev.id) return { ok: false, motivo: "MEV do texto diferente do id do evento" };
  if (nt !== n) return { ok: false, motivo: `rodada do texto (r${nt}) diferente da chave assinada (r${n})` };
  if (rodadaEsperada !== undefined && n !== rodadaEsperada) return { ok: false, motivo: `rodada r${n} não é a rodada atual r${rodadaEsperada}` };
  if (ev.tipo === "entrega" && ev.corpo?.alvo?.ramo !== ramoDaOrdem(ev.ordem)) return { ok: false, motivo: "entrega fora do ramo da ordem" };
  return { ok: true, rodada: n };
}
