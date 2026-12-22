/* D1 · Joana integral v1.7 · "Memória da Joana" no Estúdio (22/12/2026). PROPOSTA, NÃO IMPLANTADA.
 * A memória ÚNICA da Joana (joana_memoria), a mesma nas duas pontas: a Joana do Estúdio a recebe a cada resposta e a Joana do ChatGPT a lê
 * pelo MCP (memoria_joana). Aqui o Renato:
 *   - vê o que espera a aprovação dele (proposto no Estúdio, no ChatGPT ou pela sincronização das decisões) e aprova ou recusa item por item;
 *   - vê o que está valendo e revoga;
 *   - cola um lote "[escopo] tipo: texto" (ex.: o que a Joana do ChatGPT listou) — tudo entra pendente.
 * Porta: public.joana_memoria_renato (só o login do Renato; o banco confere). Nada é aprovado em lote sem ele marcar item por item.
 * Desliga: tirar a linha <script src="paineis/estudio-memoria.js"> do index. Não mexe em nenhuma outra tela.
 */
(function () {
  "use strict";
  if (window.EstudioMemoria) return;
  const VERSAO = "1.0.0";
  const g = (f, p) => { try { return f(); } catch (_) { return p; } };
  const escH = (s) => String(s ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
  const ORIGEM = { conversa: "conversa", transferencia: "lote", manual: "ditado", decisao_pts: "decisão registrada" };
  const QUEM = { joana: "Joana do Estúdio", "joana-chatgpt": "Joana do ChatGPT", sincronizacao: "sincronização", transferencia: "lote colado", renato: "Renato" };

  async function porta(op, p = {}, dep = {}) {
    const cfg = dep.config || g(() => CONFIG, null), tok = dep.token || g(() => sessao.access_token, "");
    const f = dep.fetch || fetch;
    const r = await f(cfg.url + "/rest/v1/rpc/joana_memoria_renato", { method: "POST",
      headers: { apikey: cfg.anon, Authorization: "Bearer " + tok, "Content-Type": "application/json" }, body: JSON.stringify({ op, p }) });
    if (!r.ok) throw new Error("a memória respondeu " + r.status);
    const j = await r.json();
    if ((j.status ?? 200) >= 400) throw new Error(j.erro || "recusado");
    return j;
  }
  const linha = (it, acoes) => `<div class="ver mem" data-id="${it.id}"><span><small style="color:var(--cinza)">[${escH(it.escopo)}] ${escH(it.tipo)} · ${escH(ORIGEM[it.origem] || it.origem)} · ${escH(QUEM[it.proposto_por] || it.proposto_por || "")}</small><br>${escH(it.texto)}</span><span class="acoes">${acoes}</span></div>`;

  async function vista(v, dep = {}) {
    const [pend, todos] = await Promise.all([porta("pendentes", {}, dep), porta("memoria", {}, dep)]);
    const ativos = (todos.itens || []).filter((i) => i.situacao === "ativa");
    v.innerHTML = `<h1>Memória da Joana</h1>
      <div class="sub">Uma memória só para as duas pontas: a Joana do Estúdio e a Joana do ChatGPT leem a mesma. Só vale o que você aprovar. Nada é apagado: recusar e revogar ficam registrados.</div>
      <div class="card" style="margin-bottom:12px"><h3>Esperando você (${(pend.itens || []).length})</h3>
        ${(pend.itens || []).map((i) => linha(i, `<button class="bt v" data-ac="aprovar" data-i="${i.id}">Aprovar</button><button class="bt r" data-ac="recusar" data-i="${i.id}">Recusar</button>`)).join("") || `<div class="vazio">Nada pendente.</div>`}</div>
      <div class="card" style="margin-bottom:12px"><h3>Valendo agora (${ativos.length})</h3>
        ${ativos.map((i) => linha(i, `<button class="bt c" data-ac="revogar" data-i="${i.id}">Revogar</button>`)).join("") || `<div class="vazio">A memória está vazia: a Joana só sabe o que está no painel e na conversa.</div>`}</div>
      <div class="card"><h3>Trazer um lote</h3>
        <div style="font-size:12.5px;color:var(--cinza);margin-bottom:8px">Uma linha por item: <code>[global] regra: texto</code>, <code>[projeto:mr] contexto: texto</code>. Tipos: regra, decisao, contexto, preferencia, fato. Tudo entra pendente.</div>
        <textarea id="memLote" rows="6" style="width:100%"></textarea><div class="acoes" style="margin-top:8px"><button class="bt v" id="memEnviar">Enviar para aprovação</button></div></div>`;
    v.querySelectorAll("[data-ac]").forEach((b) => (b.onclick = async () => {
      b.disabled = true;
      try { await porta("decidir", { acao: b.dataset.ac, itens: [Number(b.dataset.i)] }, dep); g(() => aviso(b.dataset.ac === "aprovar" ? "Aprovado: passa a valer nas duas pontas." : b.dataset.ac === "recusar" ? "Recusado e registrado." : "Revogado e registrado.")); }
      catch (e) { g(() => aviso("Não registrado: " + e.message)); }
      await vista(v, dep);
    }));
    const env = v.querySelector("#memEnviar");
    if (env) env.onclick = async () => {
      const texto = v.querySelector("#memLote").value; env.disabled = true;
      try { const r = await porta("transferir", { texto, origem: "chatgpt" }, dep); g(() => aviso(`${(r.itens_pendentes || []).length} itens pendentes; ${(r.linhas_ignoradas || []).length} linhas fora do formato.`, 6000)); }
      catch (e) { g(() => aviso("Lote não registrado: " + e.message)); }
      await vista(v, dep);
    };
    return { pendentes: (pend.itens || []).length, ativos: ativos.length };
  }
  function ligar() {
    const ok = g(() => typeof VISTAS === "object" && Array.isArray(MENU) && typeof I === "object", false);
    if (!ok) return false;
    if (!MENU.some((m) => m[0] === "memoria")) { const i = MENU.findIndex((m) => m[0] === "aprovacoes"); MENU.splice(i < 0 ? MENU.length : i + 1, 0, ["memoria", "Memória da Joana"]); }
    I.memoria = I.memoria || '<path d="M9 3a4 4 0 0 0-4 4v1a3 3 0 0 0 0 6v1a4 4 0 0 0 7 2.6V3.5A4 4 0 0 0 9 3zM15 3a4 4 0 0 1 4 4v1a3 3 0 0 1 0 6v1a4 4 0 0 1-7 2.6"/>';
    VISTAS.memoria = (v) => vista(v);
    return true;
  }
  const api = { VERSAO, porta, vista, ligar };
  window.EstudioMemoria = api;
  if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", () => ligar()); else setTimeout(ligar, 0);
})();
