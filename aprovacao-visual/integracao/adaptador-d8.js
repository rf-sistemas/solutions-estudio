/*
 * Adaptador D6 → D8 (fluxo de desenvolvimento). Demanda nº 20, etapa 2.
 * Traduz o pacote "sol.aprovacao-visual/1" em INTENÇÕES de chamada ao núcleo do D8 (fluxo-core.js).
 * Não altera nenhum arquivo do D8. Por padrão nada é executado (D8_LIGADO = false): só gera o plano.
 *
 * Regras fixas:
 *  - só duas ações do D8 podem sair daqui: pedirCorrecao e registrarTeste;
 *  - aprovar e publicar NUNCA saem daqui (aprovação visual é separada da publicação);
 *  - toda intenção leva a origem (revisão, versão, hash da imagem original e da marcada).
 */
(function (raiz) {
  "use strict";
  const D8_LIGADO = false;
  const ACOES_PERMITIDAS = ["pedirCorrecao", "registrarTeste"];

  function resumoEnvio(p, versao) {
    const e = (p.envios || []).filter((x) => x.versao === versao).at(-1);
    return e ? { envio: e.id, hash_marcada: e.hash_marcada, hash_original: e.hash_original } : null;
  }
  // Plano a partir da ÚLTIMA decisão do pacote. trabalho = id do trabalho no D8 (ex.: "DEM-0003").
  function planoD8(pacote, { trabalho, commit, usuario }) {
    if (!pacote || pacote.formato !== "sol.aprovacao-visual/1") throw new Error("pacote fora do formato sol.aprovacao-visual/1");
    if (!pacote.cadeia || !pacote.cadeia.ok) throw new Error("pacote com registro quebrado: não integra");
    if (!trabalho || !usuario) throw new Error("informe trabalho e usuário do D8");
    const d = (pacote.decisoes || []).at(-1);
    if (!d) return { trabalho, intencoes: [], motivo: "sem decisão visual", publicacao_autorizada: false };
    const v = (pacote.versoes || []).find((x) => x.id === d.versao) || {};
    const env = resumoEnvio(pacote, d.versao);
    const origem = { revisao: pacote.revisao, versao: d.versao, rotulo: v.rotulo || null, hash_versao: d.hash_versao, decisao: d.id, por: d.por, em: d.em, ...(env || {}) };
    const ref = `[D6 ${pacote.revisao} · ${v.rotulo || d.versao}${env ? " · imagem marcada " + env.hash_marcada.slice(0, 19) + "…" : ""}]`;
    let intencao;
    if (d.decisao === "solicitar_ajustes") intencao = { acao: "pedirCorrecao", args: [usuario, trabalho, `${ref} Ajustes: ${d.nota}`] };
    else if (d.decisao === "rejeitar") intencao = { acao: "pedirCorrecao", args: [usuario, trabalho, `${ref} Rejeitada: ${d.nota}`] };
    else if (d.decisao === "aprovar") {
      if (!commit) throw new Error("aprovação visual vira evidência de teste do commit entregue: informe o commit");
      intencao = { acao: "registrarTeste", args: [usuario, trabalho, { commit, itens: [{ criterio: `Aprovação visual ${ref}`, ok: true, obs: "aceite visual; não autoriza publicação" }] }] };
    } else throw new Error("decisão desconhecida: " + d.decisao);
    intencao.origem = origem;
    return { trabalho, intencoes: [intencao], publicacao_autorizada: false };
  }
  // Executa o plano num núcleo do D8 (só em teste ou depois de autorizado). Sem "ligado: true" só devolve o plano.
  function executarNoD8(estudio, plano, { ligado = D8_LIGADO } = {}) {
    for (const i of plano.intencoes) if (!ACOES_PERMITIDAS.includes(i.acao)) throw new Error("ação proibida para o D6: " + i.acao);
    if (!ligado) return { executado: false, plano };
    const feitas = [];
    for (const i of plano.intencoes) { estudio[i.acao](...i.args); feitas.push(i.acao); }
    return { executado: true, feitas, plano };
  }

  const api = { D8_LIGADO, ACOES_PERMITIDAS, planoD8, executarNoD8 };
  if (typeof module !== "undefined" && module.exports) module.exports = api; else raiz.AdaptadorD8 = api;
})(typeof globalThis !== "undefined" ? globalThis : this);
