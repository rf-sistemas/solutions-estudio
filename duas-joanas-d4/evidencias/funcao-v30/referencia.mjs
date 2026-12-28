// D2 · a referência (TSK/ORD a aproveitar) atravessa o plano de "entrega única" (ORD-20261228-GHK3QC9Y, C2). Quem valida o código é o banco; aqui ele só não pode sumir nem mudar de etapa.
const norma = (v) => String(v ?? "").trim().toUpperCase() || null, lista = (x) => (Array.isArray(x) ? x : Array.isArray(x?.etapas) ? x.etapas : null), etapas = (x) => { const l = lista(x); return l?.length && l.every((e) => e && typeof e === "object" && "titulo" in e) ? l : null; };
/** devolve as etapas de saída com a referência da entrada. Sem como saber de qual etapa é o código, manda "AMBIGUA …", que o banco recusa inteiro: nunca vira tarefa nova calada */
export function levar(entrada, saida) {
  const refs = entrada.map((e) => norma(e.referencia)), cods = [...new Set(refs.filter(Boolean))];
  if (saida.every((e) => e && "referencia" in e)) return saida;
  if (!cods.length) return saida.map((e) => ({ ...e, referencia: null }));
  if (saida.length === entrada.length) return saida.map((e, k) => ({ ...e, referencia: refs[k] }));
  if (saida.length === 1 && cods.length === 1 && refs.every(Boolean)) return [{ ...saida[0], referencia: cods[0] }];
  return saida.map((e, k) => ({ ...e, referencia: k ? null : "AMBIGUA " + cods.join(" ") }));
}
/** embrulha planoEntregaUnica sem depender do corpo dela: acha as etapas nos argumentos e devolve o mesmo resultado, só com a referência em cada etapa */
export const comReferencia = (plano) => (...a) => {
  const fim = (r) => { const s = etapas(r), e = a.map(etapas).find(Boolean); if (!s || !e) return r; const n = levar(e, s); return Array.isArray(r) ? n : { ...r, etapas: n }; };
  const r = plano(...a); return typeof r?.then === "function" ? r.then(fim) : fim(r); };
