/* D4 · "Esperando sua autorização" no Estúdio (30/12/2026). LABORATÓRIO, NÃO IMPLANTADA.
 * Mostra o que o Renato pediu e só ele autoriza (publicar, instalar, pagar, enviar...). Autorizar aqui só REGISTRA a decisão: nada é executado.
 * Porta: public.joana_atos_renato (só o login dele; o banco confere). Um item por vez, com segundo toque para autorizar.
 * Liga: <script src="paineis/estudio-atos.js"></script> depois do estudio-memoria.js. Desliga: tirar a linha. */
(function () {
  "use strict";
  if (window.EstudioAtos) return;
  const g = (f, p) => { try { return f(); } catch (_) { return p; } }, esc = (s) => String(s ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
  const quando = (t) => !t ? "data não registrada" : g(() => new Date(t).toLocaleString("pt-BR", { timeZone: "America/Bahia", day: "2-digit", month: "2-digit", hour: "2-digit", minute: "2-digit" }), "");
  const ANDA = { ativa: "O trabalho ainda está andando. Dá para autorizar quando ele for concluído e conferido.", concluida: "Trabalho concluído e conferido.", parada: "O trabalho está parado. Só dá para retirar.", cancelada: "O trabalho foi cancelado. Só dá para retirar." };
  async function porta(op, p = {}, dep = {}) {
    const cfg = dep.config || g(() => CONFIG, null), tok = dep.token || g(() => sessao.access_token, ""), r = await (dep.fetch || fetch)(cfg.url + "/rest/v1/rpc/joana_atos_renato", { method: "POST", headers: { apikey: cfg.anon, Authorization: "Bearer " + tok, "Content-Type": "application/json" }, body: JSON.stringify({ op, p }) });
    if (!r.ok) throw new Error("o Estúdio respondeu " + r.status); const j = await r.json(); if ((j.status ?? 200) >= 400) throw new Error(j.erro || "recusado"); return j; }
  const item = (i) => `<div class="ato" data-id="${Number(i.id)}" style="padding:14px 0;border-bottom:1px solid var(--borda)">
      <div style="font-weight:700;font-size:16px;overflow-wrap:anywhere">${esc(i.ato)}</div>
      <div style="font-size:14px;margin-top:4px;overflow-wrap:anywhere">Do trabalho: ${esc(i.trabalho || "sem descrição")}</div>
      <div style="font-size:13px;color:var(--cinza);margin-top:4px">Pedido em ${esc(quando(i.pedido_em))}${i.projeto ? " · projeto " + esc(i.projeto) : ""}. ${i.estado === "espera" ? esc(ANDA[i.andamento] || "O trabalho não começou.") : `${i.estado === "autorizado" ? "Autorizado" : "Retirado"} em ${esc(quando(i.decidido_em))}.`}</div>
      <div class="acoes" style="display:flex;flex-wrap:wrap;gap:10px;margin-top:10px">${i.estado === "espera" && i.andamento === "concluida" ? `<button class="bt" data-ac="autorizado" style="min-height:44px">Autorizar</button>` : ""}${i.estado !== "retirado" ? `<button class="bt l" data-ac="retirado" style="min-height:44px">${i.estado === "autorizado" ? "Desfazer autorização" : "Não quero mais"}</button>` : ""}</div></div>`;
  // opção, não obrigação: responder na conversa vale igual
  const perg = (q) => `<div class="perg" data-q="${Number(q.id)}" style="padding:14px 0;border-bottom:1px solid var(--borda)"><div style="font-size:15px;overflow-wrap:anywhere">${esc(q.texto)}</div><div class="acoes" style="display:flex;flex-wrap:wrap;gap:10px;margin-top:10px;align-items:center"><button class="bt" data-go style="min-height:44px">Começar</button><span style="font-size:13px;color:var(--cinza)">Para mudar algo, ou se preferir, responda na conversa.</span></div></div>`;
  async function vista(v, dep = {}) {
    const avisa = dep.aviso || ((t) => g(() => aviso(t, 6000))); let itens, qs; try { const l = await porta("listar", {}, dep); itens = l.itens || []; qs = window.EstudioToque ? [] : l.perguntas || []; /* um só Começar por plano: com os botões na conversa, ele fica lá */ } catch (e) { v.innerHTML = `<h1>Esperando sua autorização</h1><div class="card">Não consegui abrir a lista: ${esc(e.message)}. Nada mudou.</div>`; return null; }
    const esp = itens.filter((i) => i.estado === "espera"), dec = itens.filter((i) => i.estado !== "espera");
    v.innerHTML = `<h1>Esperando sua autorização</h1><div class="sub">Coisas que você pediu e que só você pode liberar. Autorizar aqui registra a sua decisão; nada é feito sozinho.</div>
      ${qs.length ? `<div class="card" style="margin-bottom:12px"><h3>Prontos para começar (${qs.length})</h3>${qs.map(perg).join("")}</div>` : ""}<div class="card" style="margin-bottom:12px"><h3>Para você decidir (${esp.length})</h3>${esp.map(item).join("") || `<div class="vazio">Nada esperando você.</div>`}</div>${dec.length ? `<div class="card"><h3>Já decididos (${dec.length})</h3>${dec.map(item).join("")}</div>` : ""}`;
    v.querySelectorAll("[data-go]").forEach((b) => (b.onclick = async () => { const q = qs.find((x) => x.id === Number(b.closest(".perg").dataset.q)); v.querySelectorAll("button").forEach((x) => (x.disabled = true));
      try { await porta("comecar", { id: q.id, visto: q.visto }, dep); avisa("Pedido enviado. A Joana confirma na conversa quando começar."); } catch (e) { avisa("Não enviado: " + e.message); } await vista(v, dep); }));
    v.querySelectorAll("[data-ac]").forEach((b) => (b.onclick = async () => { const i = itens.find((x) => x.id === Number(b.closest(".ato").dataset.id)), d = b.dataset.ac;
      if (d === "autorizado" && !b.dataset.certo) { b.dataset.certo = "1"; b.textContent = "Toque de novo para confirmar"; setTimeout(() => { if (b.isConnected && !b.disabled) { delete b.dataset.certo; b.textContent = "Autorizar"; } }, 6000); return; }
      v.querySelectorAll("button").forEach((x) => (x.disabled = true)); try { await porta("decidir", { id: i.id, decisao: d, visto: i.visto }, dep); avisa(d === "autorizado" ? "Autorização registrada. Nada foi feito ainda." : "Retirado e registrado."); } catch (e) { avisa("Não registrado: " + e.message); }
      await vista(v, dep); }));
    return { esperando: esp.length, decididos: dec.length, perguntas: qs.length }; }
  function ligar() { if (!g(() => typeof VISTAS === "object" && Array.isArray(MENU) && typeof I === "object", false)) return false;
    if (!MENU.some((m) => m[0] === "atos")) { const i = MENU.findIndex((m) => m[0] === "aprovacoes"); MENU.splice(i < 0 ? MENU.length : i + 1, 0, ["atos", "Esperando você"]); }
    I.atos = I.atos || '<path d="M12 3l8 3v6c0 4.5-3.2 8-8 9-4.800-1-8-4.500-8-9V6zM9 12l2 2 4-4"/>'; VISTAS.atos = (v) => vista(v); return true; }
  window.EstudioAtos = { VERSAO: "0.2.1", porta, vista, ligar };
  if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", ligar); else setTimeout(ligar, 0);
})();
