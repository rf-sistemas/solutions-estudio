/* D8 · adaptador de LEITURA para a tela do D7 (alteracoes-maestro @83f6ccd). Define window.MAESTRO_ADAPTADOR = { ler } — SEM enviar():
 * a tela fica "Somente leitura" e nenhuma decisão sai daqui. A página é aberta para UMA demanda (?demanda=<código>); a leitura vem da rota
 * do laboratório (/maestro/leitura) e passa pela conferência do vínculo (vinculo-previa.js) antes de chegar à tela.
 * Recusa → a tela do D7 mostra "Leitura recusada: <motivo>" (mesma classe de recusa do D7, AlteracoesCore.Recusa). */
(function () {
  "use strict";
  const demanda = new URLSearchParams(location.search).get("demanda");
  const Recusa = window.AlteracoesCore.Recusa;
  window.MAESTRO_ADAPTADOR = {
    async ler() {
      if (!demanda) throw new Recusa("a página não indicou a demanda (?demanda=)");
      const r = await fetch("/maestro/leitura?demanda=" + encodeURIComponent(demanda), { cache: "no-store", credentials: "same-origin" });
      const j = await r.json().catch(() => null);
      if (!r.ok || !j) throw new Recusa((j && j.erro) || "a leitura do Maestro não veio");
      try { return await window.VinculoPrevia.conferir(j, { demanda }); }
      catch (e) { throw new Recusa(e.message); }
    },
  };
})();
