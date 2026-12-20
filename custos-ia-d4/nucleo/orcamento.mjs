// Limites financeiros, alertas e bloqueios automáticos (itens 3 e 7 da Demanda 20).
//
// Modelo (o mesmo princípio da reserva atômica da IAP, migrations 0004/0009 — M-03): ANTES de cada chamada paga,
// reserva-se o CUSTO MÁXIMO (pior caso). A reserva só nasce se couber em TODAS as regras aplicáveis:
//     gasto real do período + reservas ativas + esta reserva ≤ limite.
// Depois da chamada a reserva é liquidada (vira lançamento no livro com o custo real) ou liberada (comprovadamente
// nada foi cobrado). Retorno incerto (rede, 5xx, 2xx sem "usage") conta pelo pior caso até ser conciliado (B-04 da IAP).
//
// Regra: { id, dimensao, valor, periodo, limite_brl, alertas_pct, base }
//   dimensao: global | ia | provedor | rota | funcionario | projeto | cliente | demanda | ordem | autorizacao
//   valor:    "*" = cada valor da dimensão tem o seu próprio limite (ex.: cada funcionário R$ 20/dia); ou um valor exato
//   periodo:  dia | mes | total          base: "api" (só o que sai para fornecedor, padrão) | "total" (inclui energia/infra)
//   alertas_pct: limiares de aviso, padrão [50, 80, 100]
// Bloqueio automático: (a) reserva recusada quando não cabe; (b) se o gasto REAL passar do limite (fornecedor cobrou
// mais que o previsto), a regra fica TRAVADA para aquela chave até decisão humana (destravar), mesmo que o período vire.

import { Livro, diaBahia } from "./livro.mjs";
import { micro, reais } from "./dinheiro.mjs";

export const DIMENSOES_REGRA = ["global", "ia", "provedor", "rota", "funcionario", "projeto", "cliente", "demanda", "ordem", "autorizacao"];
const PERIODOS = ["dia", "mes", "total"];

export function validarRegra(r) {
  const e = [];
  if (!r?.id) e.push("regra sem id");
  if (!DIMENSOES_REGRA.includes(r?.dimensao)) e.push(`dimensão inválida: ${r?.dimensao}`);
  if (r?.dimensao !== "global" && !r?.valor) e.push("regra sem valor (use \"*\" para cada valor da dimensão)");
  if (!PERIODOS.includes(r?.periodo)) e.push(`período inválido: ${r?.periodo}`);
  if (!(Number(r?.limite_brl) >= 0)) e.push("limite_brl inválido");
  if (r?.base && !["api", "total"].includes(r.base)) e.push("base inválida");
  if (e.length) throw new Error(`regra ${r?.id ?? "?"}: ${e.join("; ")}`);
  return { valor: "*", base: "api", alertas_pct: [50, 80, 100], ...r, limite_micro: micro(r.limite_brl) };
}

export class Orcamento {
  /** regras: lista de regras; livro: Livro; agora: relógio injetável */
  constructor({ regras = [], livro = new Livro(), agora = () => new Date() } = {}) {
    this.regras = regras.map(validarRegra);
    this.livro = livro; this.agora = agora;
    this.reservas = new Map();      // id → {id, dims, valor_micro, situacao, criada_em}
    this.alertas = [];              // {em, regra, chave, periodo_ref, limiar, gasto_micro, limite_micro, tipo}
    this.emitidos = new Set();      // regra|chave|periodo_ref|limiar  (um aviso por limiar por período)
    this.travas = new Map();        // regra|chave → {desde, motivo}
    this.seq = 0;
  }

  /** chave da regra para um evento (null = regra não se aplica a este evento) */
  chaveDe(r, dims) {
    if (r.dimensao === "global") return "*";
    const v = dims[r.dimensao];
    if (v === undefined || v === null) return null;
    if (r.valor !== "*" && r.valor !== v) return null;
    return String(v);
  }
  periodoRef(r, em) { return r.periodo === "total" ? "total" : r.periodo === "dia" ? diaBahia(em) : diaBahia(em).slice(0, 7); }
  noPeriodo(r, ref, l) { return ref === "total" || (r.periodo === "dia" ? l.dia === ref : l.mes === ref); }
  custoLinha(r, l) { return r.base === "total" ? Livro.totalBrl(l) : l.brl_micro; }

  gasto(r, chave, ref) {
    let s = 0;
    for (const l of this.livro.linhas) if (this.noPeriodo(r, ref, l) && this.chaveDe(r, l) === chave) s += this.custoLinha(r, l);
    return s;
  }
  reservado(r, chave, ref) {
    let s = 0;
    for (const x of this.reservas.values()) if (x.situacao === "ativa" && this.noPeriodo(r, ref, x) && this.chaveDe(r, x.dims) === chave) s += x.valor_micro;
    return s;
  }

  /** regras que valem para o evento, com a situação atual de cada uma */
  situacao(dims, em = this.agora()) {
    return this.regras.map((r) => {
      const chave = this.chaveDe(r, dims); if (chave === null) return null;
      const ref = this.periodoRef(r, em);
      const gasto = this.gasto(r, chave, ref), reservado = this.reservado(r, chave, ref);
      return { regra: r.id, dimensao: r.dimensao, chave, periodo: r.periodo, periodo_ref: ref, limite_micro: r.limite_micro,
        gasto_micro: gasto, reservado_micro: reservado, saldo_micro: Math.max(0, r.limite_micro - gasto - reservado),
        travada: this.travas.has(`${r.id}|${chave}`) };
    }).filter(Boolean);
  }

  /**
   * Reserva o pior caso. dims = {ia, provedor, rota, funcionario, projeto, cliente, demanda, ordem, autorizacao}.
   * → {ok:true, reserva} | {ok:false, codigo:"bloqueio_limite"|"trava", regra, motivo}
   * É síncrono de propósito: em JavaScript nada intercala dentro desta função, então conferir+gravar é atômico.
   * No banco, o mesmo papel é do pg_advisory_xact_lock (sql/custos_ia_proposta.sql).
   */
  reservar(dims, valorMicro, em = this.agora()) {
    if (!(Number.isInteger(valorMicro) && valorMicro >= 0)) throw new Error("valor da reserva deve ser inteiro ≥ 0 (micro-R$)");
    const emIso = new Date(em).toISOString(), dia = diaBahia(emIso);
    for (const s of this.situacao(dims, em)) {
      if (s.travada) {
        const t = this.travas.get(`${s.regra}|${s.chave}`);
        return { ok: false, codigo: "trava", regra: s.regra, chave: s.chave, motivo: `regra ${s.regra} (${s.chave}) travada desde ${t.desde}: ${t.motivo}. Só o Renato destrava.` };
      }
      if (s.gasto_micro + s.reservado_micro + valorMicro > s.limite_micro) {
        this.avisar({ tipo: "bloqueio", regra: s.regra, chave: s.chave, periodo_ref: s.periodo_ref, limiar: null, gasto_micro: s.gasto_micro, limite_micro: s.limite_micro, em: emIso });
        return { ok: false, codigo: "bloqueio_limite", regra: s.regra, chave: s.chave,
          motivo: `limite ${s.regra} (${s.dimensao} ${s.chave}, ${s.periodo}): ${reais(s.gasto_micro)} gastos + ${reais(s.reservado_micro)} reservados + até ${reais(valorMicro)} passaria de ${reais(s.limite_micro)}` };
      }
    }
    const id = `RES-${++this.seq}`;
    const reserva = { id, dims: { ...dims }, valor_micro: valorMicro, situacao: "ativa", criada_em: emIso, dia, mes: dia.slice(0, 7) };
    this.reservas.set(id, reserva);
    return { ok: true, reserva };
  }

  /** a chamada aconteceu: grava o custo REAL no livro (nunca recusado) e encerra a reserva */
  liquidar(id, real) {
    const r = this.reservas.get(id);
    if (!r) throw new Error(`reserva ${id} inexistente`);
    if (r.situacao !== "ativa") throw new Error(`reserva ${id} já ${r.situacao}`);
    const linha = this.livro.lancar({ ...r.dims, ...real, reserva: id, em: real.em ?? r.criada_em });
    r.situacao = "liquidada"; r.real_micro = linha.brl_micro; r.excedeu = linha.brl_micro > r.valor_micro;
    this.conferirLimiares(r.dims, linha.em);
    return { linha, excedeu_reserva: r.excedeu };
  }

  /** a chamada comprovadamente não foi cobrada (recusa 4xx ≠ 408, ou nem saiu): devolve o espaço */
  liberar(id) {
    const r = this.reservas.get(id);
    if (!r || r.situacao !== "ativa") throw new Error(`reserva ${id} não está ativa`);
    r.situacao = "liberada";
  }

  /** depois de cada lançamento: alertas de 50/80/100% e trava se o real passou do limite */
  conferirLimiares(dims, em) {
    for (const s of this.situacao(dims, em)) {
      const r = this.regras.find((x) => x.id === s.regra);
      const pct = s.limite_micro === 0 ? (s.gasto_micro > 0 ? Infinity : 0) : (s.gasto_micro * 100) / s.limite_micro;
      for (const lim of r.alertas_pct) if (pct >= lim)
        this.avisar({ tipo: lim >= 100 ? "limite_atingido" : "aviso", regra: s.regra, chave: s.chave, periodo_ref: s.periodo_ref, limiar: lim, gasto_micro: s.gasto_micro, limite_micro: s.limite_micro, em });
      if (s.gasto_micro > s.limite_micro && !s.travada) {
        this.travas.set(`${s.regra}|${s.chave}`, { desde: em, motivo: `gasto real ${reais(s.gasto_micro)} passou do limite ${reais(s.limite_micro)}` });
        this.avisar({ tipo: "estouro_trava", regra: s.regra, chave: s.chave, periodo_ref: s.periodo_ref, limiar: null, gasto_micro: s.gasto_micro, limite_micro: s.limite_micro, em });
      }
    }
  }

  avisar(a) {
    const k = `${a.regra}|${a.chave}|${a.periodo_ref}|${a.tipo}|${a.limiar}`;
    if (a.tipo !== "bloqueio" && this.emitidos.has(k)) return;
    this.emitidos.add(k);
    this.alertas.push(a);
  }

  /** decisão humana (Renato): tira a trava de uma regra/chave. Fica registrada como alerta do tipo "destravada". */
  destravar(regra, chave, por, motivo) {
    if (!this.travas.delete(`${regra}|${chave}`)) throw new Error("não há trava nessa regra/chave");
    this.alertas.push({ tipo: "destravada", regra, chave, por, motivo, em: this.agora().toISOString() });
  }
}
