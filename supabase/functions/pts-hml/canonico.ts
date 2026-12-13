// Canônico do selo PTS (contrato comum IAP ↔ Estúdio, v0.1.4 · OD 009 · achado E-N5 da OD 008).
// O texto assinado é o JSON canônico do corpo sem "integridade":
//   • objeto: chaves ordenadas por ponto de código (chaves ASCII no PTS), sem espaços; chave com valor ausente é omitida;
//   • lista: na ordem recebida; texto: como JSON.stringify; true/false/null literais;
//   • NÚMERO: decimal exato normalizado — sem expoente, sem zeros à direita na fração, sem zeros à esquerda, sem "+",
//     "-0" vira "0". Ex.: 4e-7 → 0.0000004 · 1.50 → 1.5 · 1e21 → 1000000000000000000000 · 12345678901234567890 → igual.
//     É o mesmo que o Postgres devolve com trim_scale(numeric)::text, e o que o JS devolve para todo número sem expoente.
// O verificador lê o TEXTO recebido preservando o literal de cada número (nenhum arredondamento de ponto flutuante).
// Transição (até o D1 adotar o número normalizado no _canon do banco): também aceita o literal como veio (forma do
// _canon atual) e a forma JSON.stringify (emissores JS antigos). As três formas exigem a mesma chave secreta: nenhuma
// delas enfraquece o selo.

export class Numero { readonly literal: string; constructor(literal: string) { this.literal = literal; } }
const NUM = /^(-?)(\d+)(?:\.(\d+))?(?:[eE]([+-]?\d+))?$/;
const EXP_MAX = 400;

/** decimal exato normalizado a partir do literal JSON (lança se o literal for inválido ou absurdo) */
export function numeroCanonico(literal: string): string {
  const m = NUM.exec(literal);
  if (!m) throw new Error(`número inválido: ${literal.slice(0, 40)}`);
  const exp = Number(m[4] || 0);
  if (!Number.isSafeInteger(exp) || Math.abs(exp) > EXP_MAX) throw new Error("expoente fora do limite");
  let digitos = m[2] + (m[3] || ""), pos = m[2].length + exp;     // vírgula depois de "pos" dígitos
  while (digitos.length && digitos[0] === "0") { digitos = digitos.slice(1); pos--; }
  digitos = digitos.replace(/0+$/, "");
  if (!digitos) return "0";
  let s: string;
  if (pos <= 0) s = "0." + "0".repeat(-pos) + digitos;
  else if (pos >= digitos.length) s = digitos + "0".repeat(pos - digitos.length);
  else s = digitos.slice(0, pos) + "." + digitos.slice(pos);
  return (m[1] ? "-" : "") + s;
}

/** JSON → árvore com cada número guardado como Numero(literal). Mesma gramática do JSON.parse; chave repetida: vale a última. */
export function lerPreservando(txt: string): unknown {
  let i = 0;
  const ws = () => { while (i < txt.length && " \t\n\r".includes(txt[i])) i++; };
  const erro = (m: string): never => { throw new SyntaxError(`${m} na posição ${i}`); };
  const valor = (prof: number): unknown => {
    if (prof > 200) erro("profundidade");
    ws();
    const c = txt[i];
    if (c === "{") {
      i++; const o: Record<string, unknown> = Object.create(null); ws();
      if (txt[i] === "}") { i++; return o; }
      for (;;) {
        ws(); if (txt[i] !== '"') erro("chave");
        const k = texto(); ws(); if (txt[i] !== ":") erro("':'"); i++;
        o[k] = valor(prof + 1); ws();
        if (txt[i] === ",") { i++; continue; }
        if (txt[i] === "}") { i++; return o; }
        erro("',' ou '}'");
      }
    }
    if (c === "[") {
      i++; const a: unknown[] = []; ws();
      if (txt[i] === "]") { i++; return a; }
      for (;;) {
        a.push(valor(prof + 1)); ws();
        if (txt[i] === ",") { i++; continue; }
        if (txt[i] === "]") { i++; return a; }
        erro("',' ou ']'");
      }
    }
    if (c === '"') return texto();
    if (txt.startsWith("true", i)) { i += 4; return true; }
    if (txt.startsWith("false", i)) { i += 5; return false; }
    if (txt.startsWith("null", i)) { i += 4; return null; }
    const m = /^-?(0|[1-9]\d*)(\.\d+)?([eE][+-]?\d+)?/.exec(txt.slice(i, i + 4000));
    if (!m) erro("valor");
    i += m![0].length;
    return new Numero(m![0]);
  };
  const texto = (): string => {
    const ini = i; i++;
    while (i < txt.length && txt[i] !== '"') { if (txt[i] === "\\") i++; else if (txt.charCodeAt(i) < 0x20) erro("caractere de controle"); i++; }
    if (txt[i] !== '"') erro("texto sem fim");
    i++;
    return JSON.parse(txt.slice(ini, i));
  };
  const v = valor(0); ws();
  if (i !== txt.length) erro("sobra depois do JSON");
  return v;
}

export type Forma = "normalizado" | "literal" | "js";
/** canônico de uma árvore (lerPreservando) ou de um objeto JS comum, na forma pedida */
export function canonicoForma(v: unknown, forma: Forma = "normalizado"): string {
  if (v instanceof Numero) return forma === "normalizado" ? numeroCanonico(v.literal) : forma === "literal" ? v.literal : JSON.stringify(Number(v.literal));
  if (typeof v === "number") return Number.isFinite(v) ? (forma === "js" ? JSON.stringify(v) : numeroCanonico(String(v))) : "null";
  if (v === null || typeof v !== "object") return JSON.stringify(v);
  if (Array.isArray(v)) return "[" + v.map((x) => canonicoForma(x, forma)).join(",") + "]";
  const o = v as Record<string, unknown>;
  return "{" + Object.keys(o).filter((k) => o[k] !== undefined).sort().map((k) => JSON.stringify(k) + ":" + canonicoForma(o[k], forma)).join(",") + "}";
}
/** a árvore preservada convertida em objeto JS comum (para o resto do código) */
export function paraJs(v: unknown): unknown {
  if (v instanceof Numero) return Number(v.literal);
  if (Array.isArray(v)) return v.map(paraJs);
  if (v && typeof v === "object") { const o: Record<string, unknown> = {}; for (const k of Object.keys(v)) o[k] = paraJs((v as any)[k]); return o; }
  return v;
}
