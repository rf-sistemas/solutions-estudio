// Entrada da tela do Maestro (D7). Nas telas atuais, "Aprovar" e "Publicar" usam o caminho antigo, que o passo 08 do D4 (d4_decisao_segura.sql) fecha.
// Ao tocar num deles, pergunta à Central se a decisão nova já está instalada: se estiver, abre assinatura-maestro/central.html; em qualquer outro caso, segue o de hoje.
// Quem muda o caminho é o banco: instalar ou voltar o passo 08 não pede outra publicação. Rejeitar e Cancelar não passam por aqui. data-ligado="0" desliga.
(function () {
  "use strict";
  const eu = document.currentScript; if (eu.dataset.ligado !== "1") return;
  const API = "https://lxotkjkthjviuectamtl.supabase.co/functions/v1/pts-hml", TELA = new URL("central.html", eu.src).href, TSK = /^TSK-\d{8}-[0-9A-Z]{6}$/; let liberado = null;
  const tarefaDe = (b) => [b.closest(".acoes")?.querySelector("[data-t]")?.dataset.t, b.closest("[data-t]")?.dataset.t, document.querySelector("#det .meta span")?.textContent].find((t) => TSK.test(t ?? "")) ?? null;
  async function instalada(tarefa) {
    try {
      const s = JSON.parse(sessionStorage.getItem("sol_sessao") || "null"); if (!s?.access_token) return false;
      const r = await fetch(API + "/pts/v1/maestro/situacao?tarefa=" + tarefa, { cache: "no-store", headers: { authorization: "Bearer " + s.access_token }, signal: AbortSignal.timeout(5000) }); return r.status === 200;
    } catch (_) { return false; }
  }
  document.addEventListener("click", async (ev) => {
    const b = ev.target.closest?.('button[data-d][data-r="aprovada"],button[data-d][data-r="publicada"]'); if (!b || b === liberado) return;
    const tarefa = tarefaDe(b); if (!tarefa) return;
    ev.preventDefault(); ev.stopImmediatePropagation(); if (b.disabled) return; b.disabled = true;
    const nova = await instalada(tarefa); b.disabled = false;
    if (nova) { location.href = TELA + "?tarefa=" + tarefa; return; }
    liberado = b; try { b.click(); } finally { liberado = null; }
  }, true);
})();
