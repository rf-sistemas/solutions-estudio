// Livro de consumo de IA: uma linha por chamada (paga ou local), SÓ ACRESCENTA, encadeada por SHA-256.
// É a "verdade do que foi gasto" (mesma regra da IAP v0.1.18: o uso real nunca é recusado por valor — o dinheiro já saiu).
// Todas as dimensões pedidas na Demanda 20 ficam em cada linha: IA, funcionário, projeto, cliente, demanda, ordem, dia, mês.

import { createHash } from "node:crypto";

export const DIMENSOES = ["ia", "provedor", "rota", "funcionario", "projeto", "cliente", "demanda", "ordem", "tipo", "autorizacao", "dia", "mes"];
const OBRIGATORIAS = ["ia", "provedor", "rota", "funcionario", "projeto", "cliente"];

/** dia e mês no fuso da Bahia (UTC−3, sem horário de verão), como o restante do Estúdio */
export function diaBahia(em) { return new Date(new Date(em).getTime() - 3 * 3600e3).toISOString().slice(0, 10); }
export const mesBahia = (em) => diaBahia(em).slice(0, 7);

const canon = (o) => JSON.stringify(Object.keys(o).sort().reduce((a, k) => (a[k] = o[k], a), {}));
const sha = (t) => createHash("sha256").update(t).digest("hex");

export class Livro {
  constructor() { this.linhas = []; }

  /** acrescenta um lançamento; devolve a linha gravada (com seq, dia, mês e hash) */
  lancar(l) {
    for (const d of OBRIGATORIAS) if (!l[d]) throw new Error(`lançamento sem ${d}`);
    for (const k of ["usd_micro", "brl_micro", "energia_brl_micro", "infra_brl_micro", "tokens_entrada", "tokens_saida"])
      if (l[k] !== undefined && !(Number.isInteger(l[k]) && l[k] >= 0)) throw new Error(`${k} deve ser inteiro ≥ 0`);
    const ant = this.linhas.at(-1);
    const linha = {
      seq: this.linhas.length + 1, em: new Date(l.em ?? Date.now()).toISOString(),
      demanda: null, ordem: null, tipo: null, reserva: null, autorizacao: null, resultado: "ok", simulado: false,
      tokens_entrada: 0, tokens_saida: 0, usd_micro: 0, brl_micro: 0, energia_brl_micro: 0, infra_brl_micro: 0, duracao_s: 0,
      ...l,
    };
    linha.dia = diaBahia(linha.em); linha.mes = linha.dia.slice(0, 7);
    linha.hash_ant = ant ? ant.hash : "0".repeat(64);
    linha.hash = sha(linha.hash_ant + canon({ ...linha, hash: undefined, hash_ant: undefined }));
    this.linhas.push(Object.freeze(linha));
    return linha;
  }

  /** confere a cadeia inteira; devolve {ok, quebra_em?} */
  conferir() {
    let ant = "0".repeat(64);
    for (const l of this.linhas) {
      const h = sha(ant + canon({ ...l, hash: undefined, hash_ant: undefined }));
      if (l.hash_ant !== ant || l.hash !== h) return { ok: false, quebra_em: l.seq };
      ant = l.hash;
    }
    return { ok: true, linhas: this.linhas.length };
  }

  /** custo total de uma linha em R$ (micro): API paga + energia + infraestrutura rateada */
  static totalBrl(l) { return l.brl_micro + l.energia_brl_micro + l.infra_brl_micro; }

  /** soma por dimensões. filtro: {dimensao: valor | (v)=>bool}. → [{chave:{...}, chamadas, tokens…, brl_micro…}] */
  agregar(por = [], filtro = {}) {
    for (const d of por) if (!DIMENSOES.includes(d)) throw new Error(`dimensão desconhecida: ${d}`);
    const grupos = new Map();
    for (const l of this.linhas) {
      if (!Object.entries(filtro).every(([k, v]) => typeof v === "function" ? v(l[k]) : l[k] === v)) continue;
      const chave = Object.fromEntries(por.map((d) => [d, l[d]]));
      const k = JSON.stringify(chave);
      const g = grupos.get(k) ?? { chave, chamadas: 0, tokens_entrada: 0, tokens_saida: 0, usd_micro: 0, brl_micro: 0, energia_brl_micro: 0, infra_brl_micro: 0, total_brl_micro: 0 };
      g.chamadas++; g.tokens_entrada += l.tokens_entrada; g.tokens_saida += l.tokens_saida; g.usd_micro += l.usd_micro;
      g.brl_micro += l.brl_micro; g.energia_brl_micro += l.energia_brl_micro; g.infra_brl_micro += l.infra_brl_micro; g.total_brl_micro += Livro.totalBrl(l);
      grupos.set(k, g);
    }
    return [...grupos.values()].sort((a, b) => b.total_brl_micro - a.total_brl_micro);
  }
}
