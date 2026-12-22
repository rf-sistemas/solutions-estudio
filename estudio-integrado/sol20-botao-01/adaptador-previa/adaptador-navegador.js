/* D8 · adaptador para a tela do D7 (alteracoes-maestro @83f6ccd). Por padrão define window.MAESTRO_ADAPTADOR = { ler } — SEM enviar():
 * a tela fica "Somente leitura" e nenhuma decisão sai daqui. Só no LABORATÓRIO de decisão (?decidir=1, servidor com a Central do D4)
 * define enviar(): monta o envio DECISAO-MAESTRO/1 com o módulo do D4 (cliente/decisao-cliente.mjs @825bd24), sobre as telas QUE A
 * PÁGINA MOSTRA (o módulo confere o sha256 delas com o que a Central apresentou), assina com a passkey FICTÍCIA do laboratório e entrega
 * à rota do D8, que relê tudo e leva à Central do D4. A tela nunca marca "Aprovada" sozinha: espera a próxima leitura trazer o registro. A página é aberta para UMA demanda (?demanda=<código>); a leitura vem da rota
 * do laboratório (/maestro/leitura) e passa pela conferência do vínculo (vinculo-previa.js) antes de chegar à tela.
 * Recusa → a tela do D7 mostra "Leitura recusada: <motivo>" (mesma classe de recusa do D7, AlteracoesCore.Recusa). */
(function () {
  "use strict";
  const q = new URLSearchParams(location.search), demanda = q.get("demanda"), decidir = q.get("decidir") === "1";
  const Recusa = window.AlteracoesCore.Recusa;
  let ultima = null;
  const post = async (u, corpo) => { const r = await fetch(u, { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify(corpo), credentials: "same-origin" }); const j = await r.json().catch(() => ({})); return { st: r.status, ...j }; };
  async function enviar(d) {
    const l = ultima, p = l && l.propostas[l.propostas.length - 1];
    if (!l || !l.apresentacao) throw new Recusa((l && l.apresentacao_recusada) || "a Central não apresentou esta prévia para decisão: atualize");
    if (d.codigo !== l.demanda.codigo || d.commit !== p.commit || d.sha256 !== p.sha256) throw new Recusa("a decisão não é sobre a proposta mostrada: atualize");
    const C = await import("/d4/cliente/decisao-cliente.mjs");
    const a = Object.assign({}, l.apresentacao, { telas: { proposta: p.html, anterior: l.anterior ? l.anterior.html : null } });
    let corpo;
    try { corpo = await C.montarDecisao({ apresentacao: a, tipo: d.tipo, texto: d.texto || "", valores: d.valores, chave: d.chave, assinar: async (c) => { const r = await post("/lab/passkey", { corpo: c }); if (!r.assinatura) throw new Error(r.erro || "passkey"); return r.assinatura; } }); }
    catch (e) { throw new Recusa(e.message); }
    const r = await post("/maestro/decisoes", { demanda, corpo });
    if (!r.ok) { document.documentElement.dataset.d8Recusa = r.erro || "recusada"; throw new Recusa(r.erro || "a decisão não foi registrada"); }
    document.documentElement.dataset.d8Enviadas = String(+(document.documentElement.dataset.d8Enviadas || 0) + 1);   // marca para o laboratório: a tela do D7 só relê no Atualizar
    return r;
  }
  window.MAESTRO_ADAPTADOR = {
    async ler() {
      if (!demanda) throw new Recusa("a página não indicou a demanda (?demanda=)");
      const r = await fetch("/maestro/leitura?demanda=" + encodeURIComponent(demanda), { cache: "no-store", credentials: "same-origin" });
      const j = await r.json().catch(() => null);
      if (!r.ok || !j) throw new Recusa((j && j.erro) || "a leitura do Maestro não veio");
      try { ultima = await window.VinculoPrevia.conferir(j, { demanda }); return ultima; }
      catch (e) { throw new Recusa(e.message); }
    },
    ...(decidir ? { enviar } : {}),
  };
})();
