/* D4 (30/12/2026) — dia e hora no rodapé de cada mensagem da conversa, as da pessoa e as da Joana (pedido do Renato depois dos testes no tablet).
 * A hora é a do REGISTRO (data-em da mensagem que já tem número no servidor, em horário da Bahia); mensagem que ainda não foi registrada fica sem hora até ser. Nada é inventado.
 * Só aparência: o rodapé é desenhado pelo CSS (::after), então copiar, selecionar, o histórico e o menu continuam vendo o mesmo texto.
 * Tirar a linha do index.html desfaz. */
(function () {
  "use strict";
  if (window.EstudioHorario) return;
  const VERSAO = "1.0.0", formato = new Intl.DateTimeFormat("pt-BR", { timeZone: "America/Bahia", day: "2-digit", month: "2-digit", year: "numeric", hour: "2-digit", minute: "2-digit", hourCycle: "h23" });
  const partes = (t) => Object.fromEntries(formato.formatToParts(t).map((x) => [x.type, x.value]));
  /** "30/12 às 11:31"; de outro ano, com o ano. Hora inválida = "" */
  function texto(em, agora = Date.now()) {
    const t = em ? Date.parse(em) : NaN; if (!Number.isFinite(t)) return "";
    const p = partes(new Date(t)), ano = p.year === partes(new Date(agora)).year ? "" : "/" + p.year;
    return `${p.day}/${p.month}${ano} às ${p.hour}:${p.minute}`;
  }
  function marcar(m) { const t = m.dataset.minhaId || m.dataset.joanaId ? texto(m.dataset.em) : ""; if (t === (m.dataset.quando || "")) return false; if (t) m.dataset.quando = t; else delete m.dataset.quando; return true; }
  function marcarTodas() {
    const f = document.getElementById("fio"), c = document.getElementById("msgs"); if (!f) return;
    const fim = c && c.scrollHeight - c.scrollTop - c.clientHeight < 80; let mudou = false;
    for (const m of f.querySelectorAll(":scope > .m")) if (marcar(m)) mudou = true;
    if (mudou && fim) c.scrollTop = c.scrollHeight;
  }
  function ligar() {
    const st = document.createElement("style");
    st.textContent = `#fio>.m[data-quando]::after{content:attr(data-quando);display:block;margin-top:6px;text-align:right;font-size:12px;line-height:1.3;color:var(--cinza);font-variant-numeric:tabular-nums;white-space:nowrap}
#fio>.m.c[data-quando]::after{color:#cfe0ff}#fio>.m.ec-escrevendo::after{content:none}body.apr #fio>.m[data-quando]::after{font-size:14px}`;
    document.head.appendChild(st);
    new MutationObserver((ms) => { if (ms.some((x) => x.target.id === "fio" || x.target.parentElement?.id === "fio")) marcarTodas(); })
      .observe(document.body, { childList: true, subtree: true, attributes: true, attributeFilter: ["data-em", "data-minha-id", "data-joana-id"] });
    marcarTodas();
  }
  if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", ligar); else ligar();
  window.EstudioHorario = { VERSAO, texto };
})();
