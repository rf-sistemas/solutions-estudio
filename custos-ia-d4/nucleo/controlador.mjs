// Controlador: junta seleção, autorização do Renato, orçamento e livro num só caminho por tarefa.
//   solicitar(tarefa, quem) → decisão (com reserva, se paga) ou impedimento explicado
//   concluir(decisao, real) → lançamento no livro (custo real, energia e infraestrutura)
// O protótipo não chama IA nenhuma: quem usa (Motor, IAP, Maestro) chama e devolve os números reais aqui.

import { candidatos, referenciaPaga } from "./seletor.mjs";
import { usdParaBrl, custoTokensUsdMicro, micro } from "./dinheiro.mjs";

export const CUSTOS_LOCAIS_PADRAO = Object.freeze({
  tarifa_kwh_brl: 0.95,            // tarifa residencial/comercial com impostos, Bahia (referência; conferir na conta de energia)
  // por IA própria: infraestrutura mensal (depreciação + link + nobreak) e horas por mês em que a máquina fica disponível
  infra: { "iap-qwen2.5-1.5b": { infra_mensal_brl: 120, horas_mes: 176 }, "iap-qwen3.8-27b": { infra_mensal_brl: 1150, horas_mes: 720 } },
});

/** energia + infraestrutura rateada de uma execução local, em micro-R$ */
export function custoLocal(modelo, duracaoS, custos = CUSTOS_LOCAIS_PADRAO) {
  const kwh = (modelo.potencia_w || 0) * duracaoS / 3600 / 1000;
  const inf = custos.infra?.[modelo.id];
  return {
    energia_brl_micro: Math.ceil(micro(kwh * custos.tarifa_kwh_brl)),
    infra_brl_micro: inf ? Math.ceil(micro(inf.infra_mensal_brl * (duracaoS / 3600) / inf.horas_mes)) : 0,
  };
}

export class Controlador {
  constructor({ catalogo, orcamento, autorizacoes, cambio, custosLocais = CUSTOS_LOCAIS_PADRAO, agora = () => new Date() }) {
    Object.assign(this, { catalogo, orcamento, autorizacoes, cambio, custosLocais, agora });
    this.ocupacao = new Map();   // id da IA própria → execuções em andamento
  }

  /**
   * tarefa: {tipo, tokens_entrada_estimados, max_tokens_saida?, requer_codigo?, requer_ferramentas?, voltas_max?, sensivel?, criticidade?,
   *          espera_max_s?}
   * quem:   {funcionario, projeto, cliente, demanda?, ordem?}
   */
  solicitar(tarefa, quem) {
    const sel = candidatos(tarefa, this.catalogo, this.agora());
    const tentativas = [...sel.descartes.map((d) => ({ ...d, etapa: "seleção" }))];
    for (const c of sel.candidatos) {
      const m = c.modelo;
      const dims = { ia: m.id, provedor: m.provedor, rota: m.rota, tipo: tarefa.tipo, ...quem };
      if (c.tipo === "propria") {
        const uso = this.ocupacao.get(m.id) || 0;
        if (uso >= m.vagas) {
          const espera = this.esperaEstimadaS(m, tarefa);
          if (!(tarefa.espera_max_s >= espera)) { tentativas.push({ id: m.id, etapa: "fila", motivo: `IA própria ocupada (${uso}/${m.vagas}); espera ≈ ${espera}s acima do aceito` }); continue; }
        }
        this.ocupacao.set(m.id, uso + 1);
        return { ok: true, modelo: m, tipo: "propria", dims, complexidade: sel.complexidade, motivos: sel.motivos_complexidade,
          evidencia_homologacao: c.evidencia, tentativas, referencia: referenciaPaga(tarefa, this.catalogo, this.agora()), tarefa };
      }
      const custoBrl = usdParaBrl(c.custo_max_usd_micro, this.cambio);
      const aut = this.autorizacoes.cobre({ ...quem, ia: m.id }, custoBrl / 1e6);
      if (!aut.ok) { tentativas.push({ id: m.id, etapa: "autorização", motivo: aut.motivo }); continue; }
      const r = this.orcamento.reservar({ ...dims, autorizacao: aut.id }, custoBrl, this.agora());
      if (!r.ok) { tentativas.push({ id: m.id, etapa: "limite", motivo: r.motivo, codigo: r.codigo }); continue; }
      return { ok: true, modelo: m, tipo: "paga", dims: { ...dims, autorizacao: aut.id }, reserva: r.reserva.id, custo_max_brl_micro: custoBrl,
        complexidade: sel.complexidade, motivos: sel.motivos_complexidade, tentativas, tarefa };
    }
    return { ok: false, codigo: "impedimento", complexidade: sel.complexidade, motivos: sel.motivos_complexidade, tentativas,
      motivo: "nenhuma IA disponível dentro das regras: " + tentativas.map((t) => `${t.id} (${t.etapa}): ${t.motivo}`).join(" | ") };
  }

  esperaEstimadaS(m, tarefa) {
    const tok = (tarefa.max_tokens_saida || 800) + (tarefa.tokens_entrada_estimados || 0) / 10;
    return Math.ceil(((this.ocupacao.get(m.id) || 0) / m.vagas) * tok / m.vazao_tokens_s);
  }

  /**
   * real: {tokens_entrada, tokens_saida, tokens_cache_ler?, duracao_s, situacao: "ok"|"falha_cobrada"|"recusada"|"incerta",
   *        aprovada_por_humano?, ancora_aprovacao?, prova_sha256?}
   *   recusada = o fornecedor comprovadamente não cobrou (4xx ≠ 408) → libera a reserva
   *   incerta  = rede/5xx/2xx sem usage → lança o PIOR CASO, para conciliar depois
   */
  concluir(d, real) {
    const em = this.agora().toISOString();
    if (d.tipo === "propria") {
      this.ocupacao.set(d.modelo.id, Math.max(0, (this.ocupacao.get(d.modelo.id) || 1) - 1));
      const loc = custoLocal(d.modelo, real.duracao_s || 0, this.custosLocais);
      // economia de referência: o que a IA paga mais barata e capaz teria custado com os MESMOS tokens
      let ref = null;
      if (d.referencia) {
        const usd = custoTokensUsdMicro(d.referencia.modelo.preco, real.tokens_entrada, real.tokens_saida);
        ref = { ia: d.referencia.modelo.id, usd_micro: usd, brl_micro: usdParaBrl(usd, this.cambio) };
      }
      return this.orcamento.livro.lancar({ ...d.dims, em, tokens_entrada: real.tokens_entrada || 0, tokens_saida: real.tokens_saida || 0,
        duracao_s: real.duracao_s || 0, ...loc, resultado: real.situacao === "ok" ? "ok" : "falha", simulado: !!real.simulado,
        aprovada_por_humano: !!real.aprovada_por_humano, ancora_aprovacao: real.ancora_aprovacao ?? null, prova_sha256: real.prova_sha256 ?? null,
        homologacao: d.evidencia_homologacao ?? null, referencia: ref, cambio: this.cambio });
    }
    if (real.situacao === "recusada") { this.orcamento.liberar(d.reserva); return null; }
    let usd, resultado;
    if (real.situacao === "incerta") { usd = Math.ceil(d.custo_max_brl_micro / this.cambio); resultado = "incerto"; }
    else { usd = custoTokensUsdMicro(d.modelo.preco, real.tokens_entrada, real.tokens_saida, real.tokens_cache_ler); resultado = real.situacao === "ok" ? "ok" : "falha"; }
    const brl = real.situacao === "incerta" ? d.custo_max_brl_micro : usdParaBrl(usd, this.cambio);
    const { linha } = this.orcamento.liquidar(d.reserva, { em, tokens_entrada: real.tokens_entrada || 0, tokens_saida: real.tokens_saida || 0,
      usd_micro: usd, brl_micro: brl, duracao_s: real.duracao_s || 0, resultado, cambio: this.cambio,
      aprovada_por_humano: !!real.aprovada_por_humano, ancora_aprovacao: real.ancora_aprovacao ?? null });
    return linha;
  }
}
