// Autorização individual do Renato para serviço pago (item 6 da Demanda 20).
//
// Regra: NENHUMA chamada paga acontece sem uma autorização AUTORIZA-IA/1 vigente, assinada pelo Renato, que cubra
// AO MESMO TEMPO o funcionário, o projeto e a IA pedidos. Sem curinga: cada funcionário e cada IA são listados por nome.
// A autorização tem teto próprio em R$ (vira uma regra de orçamento "autorizacao") e validade de no máximo 30 dias.
// Texto não autoriza: só a assinatura conferida. No protótipo a assinatura é Ed25519 com chave gerada no teste;
// na integração, o verificador é o mesmo da custódia do Estúdio (custodia/ordens-core.mjs → conferirPasskey, WebAuthn
// com a chave pública fixada de custodia/renato-passkey.json). Este módulo recebe o verificador; não tem chave nenhuma.

import { createPublicKey, verify } from "node:crypto";
import { validarRegra } from "./orcamento.mjs";

export const FORMATO = "AUTORIZA-IA/1";
export const VALIDADE_MAX_DIAS = 30;

/** texto canônico assinado: chaves em ordem, listas ordenadas, sem espaços */
export function canonico(a) {
  const campos = {
    formato: FORMATO, id: a.id, emissor: a.emissor, emitida_em: a.emitida_em, valida_ate: a.valida_ate,
    funcionarios: [...(a.funcionarios || [])].sort(), projetos: [...(a.projetos || [])].sort(), modelos: [...(a.modelos || [])].sort(),
    demandas: a.demandas ? [...a.demandas].sort() : null, teto_brl: a.teto_brl, max_por_chamada_brl: a.max_por_chamada_brl ?? null,
    finalidade: a.finalidade,
  };
  return JSON.stringify(campos);
}

/** verificador Ed25519 para o protótipo e os testes */
export function verificadorEd25519(chavePublicaPem) {
  const k = createPublicKey(chavePublicaPem);
  return (texto, assinaturaB64) => { try { return verify(null, Buffer.from(texto), k, Buffer.from(String(assinaturaB64), "base64")); } catch { return false; } };
}

export function validarForma(a) {
  const e = [];
  if (!/^AUT-\d{8}-[A-Z0-9]{4,12}$/.test(a?.id ?? "")) e.push("id fora do formato AUT-AAAAMMDD-XXXX");
  if (a?.emissor !== "renato") e.push("só o Renato autoriza serviço pago");
  for (const k of ["funcionarios", "projetos", "modelos"]) {
    if (!Array.isArray(a?.[k]) || !a[k].length) e.push(`${k}: lista obrigatória`);
    else if (a[k].some((x) => typeof x !== "string" || !x || x.includes("*"))) e.push(`${k}: sem curinga, um nome por item`);
  }
  if (!(Number(a?.teto_brl) > 0)) e.push("teto_brl obrigatório e > 0");
  if (a?.max_por_chamada_brl != null && !(Number(a.max_por_chamada_brl) > 0 && Number(a.max_por_chamada_brl) <= Number(a.teto_brl))) e.push("max_por_chamada_brl inválido");
  if (!a?.finalidade || String(a.finalidade).trim().length < 5) e.push("finalidade obrigatória");
  const ini = Date.parse(a?.emitida_em), fim = Date.parse(a?.valida_ate);
  if (!Number.isFinite(ini) || !Number.isFinite(fim) || fim <= ini) e.push("período inválido");
  else if (fim - ini > VALIDADE_MAX_DIAS * 864e5) e.push(`validade acima de ${VALIDADE_MAX_DIAS} dias`);
  return e;
}

export class Autorizacoes {
  /** verificar(texto, assinatura) → boolean; orcamento: para registrar o teto de cada autorização como regra */
  constructor({ verificar, orcamento, agora = () => new Date() }) {
    if (typeof verificar !== "function") throw new Error("sem verificador de assinatura não há autorização");
    Object.assign(this, { verificar, orcamento, agora });
    this.lista = new Map();   // id → {aut, revogada, registrada_em}
  }

  registrar(aut, assinatura) {
    const e = validarForma(aut);
    if (e.length) return { ok: false, codigo: "forma", motivo: e.join("; ") };
    if (this.lista.has(aut.id)) return { ok: false, codigo: "repetida", motivo: `autorização ${aut.id} já registrada (reapresentação)` };
    if (!this.verificar(canonico(aut), assinatura)) return { ok: false, codigo: "assinatura", motivo: "assinatura do Renato não confere" };
    if (Date.parse(aut.valida_ate) <= this.agora().getTime()) return { ok: false, codigo: "vencida", motivo: "autorização já vencida" };
    this.lista.set(aut.id, { aut: structuredClone(aut), revogada: null, registrada_em: this.agora().toISOString() });
    this.orcamento?.regras.push(validarRegra({ id: `AUT:${aut.id}`, dimensao: "autorizacao", valor: aut.id, periodo: "total", limite_brl: aut.teto_brl }));
    return { ok: true };
  }

  /** revogação também é assinada (texto "REVOGA <id>") */
  revogar(id, assinatura, motivo = "") {
    const x = this.lista.get(id);
    if (!x) return { ok: false, motivo: "autorização inexistente" };
    if (!this.verificar(`REVOGA ${id}`, assinatura)) return { ok: false, motivo: "assinatura da revogação não confere" };
    x.revogada = { em: this.agora().toISOString(), motivo };
    return { ok: true };
  }

  /** autorização vigente que cobre funcionário + projeto + IA (+ demanda, se a autorização restringir) */
  cobre({ funcionario, projeto, ia, demanda }, custoMaxBrl = 0) {
    const agora = this.agora().getTime(), recusas = [];
    for (const { aut, revogada } of this.lista.values()) {
      if (revogada) { recusas.push(`${aut.id}: revogada`); continue; }
      if (Date.parse(aut.emitida_em) > agora || Date.parse(aut.valida_ate) <= agora) { recusas.push(`${aut.id}: fora da validade`); continue; }
      if (!aut.funcionarios.includes(funcionario)) continue;
      if (!aut.projetos.includes(projeto)) continue;
      if (!aut.modelos.includes(ia)) continue;
      if (aut.demandas && !aut.demandas.includes(demanda)) continue;
      if (aut.max_por_chamada_brl != null && custoMaxBrl > aut.max_por_chamada_brl) { recusas.push(`${aut.id}: chamada acima do máximo por chamada`); continue; }
      return { ok: true, id: aut.id };
    }
    return { ok: false, motivo: `sem autorização do Renato para ${funcionario} usar ${ia} no projeto ${projeto}` + (recusas.length ? ` (${recusas.join("; ")})` : "") };
  }
}
