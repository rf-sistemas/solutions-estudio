// D7 · desenho da tela. Recebe o fluxo pronto (real em central.html, simulado em index.html).
import { linhas, partida, faixa, pendencias, total24h, estadoJanela, evento, dataCompleta, deCampo, paraCampo, porNome, falta, CAMPOS, montarTexto } from "./nucleo.mjs";
const esc = (s) => String(s ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]);
const lista = (x) => (x.length < 2 ? x.join("") : x.slice(0, -1).join(", ") + " e " + x.at(-1));
export function montarTela(raiz, { fluxo, agora = () => Date.now(), intervalo = 20000 }) {
  let d = null, e = null, modo = null, ocupado = false, pendente = null, visto = null;
  raiz.innerHTML = `<div class="cab"><h1>Janelas delegadas à Joana</h1><p id="sub">Lendo a Central…</p></div><div id="aviso" role="status" aria-live="polite"></div><div id="corpo"></div>
    <dialog id="folha" aria-labelledby="fT"><h2 id="fT">Revogar a delegação?</h2><ul id="fL"></ul><p class="falha" id="fE" role="alert"></p><div class="dois"><button type="button" class="bt l" id="fN">Voltar</button><button type="button" class="bt p" id="fS">Revogar agora</button></div></dialog>`;
  const $ = (i) => raiz.querySelector("#" + i), vig = () => d.situacao?.delegacao || null, ls = () => linhas(d.situacao, d.central);
  const avisar = (texto, tom = "ok", botao = null) => { const a = $("aviso"); a.innerHTML = texto ? `<div class="${tom}"><p>${esc(texto)}</p>${botao ? `<button type="button" class="bt l">${esc(botao[0])}</button>` : ""}</div>` : ""; if (botao) a.querySelector("button").onclick = botao[1]; if (texto) a.scrollIntoView({ block: "nearest" }); };

  // ---------- situação
  const revogarBt = `<button type="button" class="bt p" data-ato="revogar">Revogar agora</button>`;
  function desenharSituacao() {
    const v = vig(), L = ls(), t = agora(), ligado = !!d.situacao.ligado, vence = v && !v.permanente && new Date(v.ate) - t < 72 * 3600e3;
    const dentro = L.filter((l) => l.assinado || l.janela), abertas = dentro.filter((l) => l.janela);
    $("sub").textContent = `Em vigor para ${lista(L.filter((l) => l.assinado).map((l) => l.nome))}.`;
    $("corpo").className = "sit"; $("corpo").innerHTML = `<section class="card vigor" aria-label="Delegação em vigor">
        <dl><div><dt>Validade</dt><dd>${v.permanente ? "Permanente, até você revogar" : "Até " + esc(dataCompleta(v.ate))}</dd></div><div><dt>Projetos</dt><dd>${v.projetos ? esc(v.projetos.join(", ")) : "Todos"}</dd></div><div><dt>Assinada em</dt><dd>${esc(dataCompleta(v.registrada_em))}</dd></div></dl>
        <div class="atos"><button type="button" class="bt l" data-ato="trocar">Mudar delegação</button>${revogarBt}</div>
        ${ligado ? "" : `<p class="nota am">As janelas delegadas estão desligadas na Central. A assinatura está guardada e nenhuma janela abre até ligar.</p>`}
        ${vence ? `<p class="nota am">A validade está no fim. Para continuar, assine outra em “Mudar delegação”.</p>` : ""}</section>
      <section class="card"><h2>Situação das janelas <small>${abertas.length ? abertas.length + (abertas.length > 1 ? " abertas" : " aberta") : "nenhuma aberta"}</small></h2>
        <ul class="janelas">${dentro.map((l) => { const s = estadoJanela(l, { ligado, vigente: true }, t); return `<li data-agente="${l.id}"><b class="dev">${l.nome}</b><div><strong class="${s.tom}">${esc(s.titulo)}</strong><span>${esc(s.detalhe)}</span>${s.quantidade ? `<i class="barra"><i style="width:${Math.min(100, (100 * s.usados) / s.quantidade)}%"></i></i>` : ""}</div>
          <div class="cap">${l.assinado ? `<span>${l.limites ? `<b>${l.limites.usados_24h}</b> de ${l.limites.dia}` : `Até ${l.assinado.dia}`} em 24 h</span><span>Até ${l.limites?.janela ?? l.assinado.janela} por janela, de até ${l.limites?.horas ?? l.assinado.horas} h</span>` : "<span>Fora da delegação</span>"}</div></li>`; }).join("")}</ul></section>
      <details class="card" id="hist"><summary>Últimos acontecimentos</summary><ol>${(d.situacao.eventos || []).map((x) => evento(x, t)).map((x) => `<li><time>${esc(x.quando)}</time><div><b>${esc(x.titulo)}</b><span>${esc(x.detalhe)}</span></div></li>`).join("") || "<li>Nada registrado ainda.</li>"}</ol></details>`;
  }

  // ---------- formulário
  function abrirForm() {
    const v = vig(), L = ls(); modo = "form"; visto = v?.codigo ?? null;
    e = { agentes: Object.fromEntries(L.filter((l) => l.assinado && !l.trava).map((l) => [l.id, partida(l)])), projetos: v ? v.projetos ?? null : undefined, ate: v && !v.permanente ? new Date(v.ate) : null };
    $("sub").textContent = v ? "A nova assinatura substitui a atual inteira." : "Uma assinatura sua. Depois, a Joana abre, renova e encerra as janelas sozinha, dentro destes limites.";
    const projs = [...new Set([...(d.projetos || []), ...(v?.projetos || [])])];
    $("corpo").className = "form"; $("corpo").innerHTML = `<form class="card" id="fm" novalidate>
      <fieldset><legend>Desenvolvedores e capacidade</legend><ul class="devs">${L.map((l) => `<li data-agente="${l.id}" class="${l.trava ? "off" : ""}"></li>`).join("")}</ul></fieldset>
      <fieldset><legend>Em quais projetos</legend><label class="op"><input type="radio" name="pj" value="todos" ${e.projetos === null ? "checked" : ""}><span><b>Todos</b> <small>inclusive os que forem criados depois</small></span></label>
        <label class="op"><input type="radio" name="pj" value="alguns" ${e.projetos ? "checked" : ""}><span><b>Só estes</b></span></label>
        <div class="chips" id="pjs">${projs.length ? projs.map((p) => `<label><input type="checkbox" value="${esc(p)}" ${e.projetos?.includes(p) ? "checked" : ""}><span>${esc(p)}</span></label>`).join("") : `<input type="text" id="pjt" aria-label="Projetos, separados por vírgula" placeholder="Códigos separados por vírgula" autocapitalize="none" autocomplete="off">`}</div></fieldset>
      <fieldset><legend>Validade</legend><label class="op"><input type="radio" name="vl" value="permanente" ${e.ate ? "" : "checked"}><span><b>Permanente</b> <small>vale até você revogar ou trocar a passkey</small></span></label>
        <label class="op"><input type="radio" name="vl" value="data" ${e.ate ? "checked" : ""}><span><b>Até uma data</b></span></label><div id="dt"><input type="datetime-local" id="ate" aria-label="Data final, horário da Bahia" value="${paraCampo(e.ate || agora() + 30 * 864e5)}"> <small>horário da Bahia</small></div></fieldset></form>
      <aside class="card lado"><h2>O que você assina</h2><div id="res"></div><button type="button" class="bt a" data-ato="assinar">Assinar com a digital</button><p id="falta" aria-live="polite"></p>${v ? `<div class="dois"><button type="button" class="bt l" data-ato="voltar">Voltar</button>${revogarBt}</div>` : ""}</aside>`;
    for (const l of L) linhaDev(l); lerOpcoes();
  }
  function linhaDev(l) {
    const li = raiz.querySelector(`.devs li[data-agente="${l.id}"]`), v = e.agentes[l.id], c = l.capacidade; li.classList.toggle("sel", !!v);
    const info = l.trava || (l.faltas.length ? l.faltas.some((f) => f.codigo === "sem_canal") ? "Sem cadastro na Central: só começa depois dele" : `Só começa depois de resolver: ${lista(l.faltas.map(falta))}` : `Central permite ${c.janela} por janela e ${c.dia} em 24 h. Usados agora: ${l.usados ?? 0}`);
    const foco = li.contains(document.activeElement) ? document.activeElement.dataset : null, fk = foco && [foco.campo, foco.passo];
    li.innerHTML = `<label class="quem"><input type="checkbox" data-dev="${l.id}" ${v ? "checked" : ""} ${l.trava ? "disabled" : ""}><b class="dev">${l.nome}</b><span class="${l.trava || l.faltas.length ? "am" : ""}">${esc(info)}</span></label>
      ${v ? `<div class="passos">${CAMPOS.map(([k, r]) => { const f = faixa(k, v, c), b = (p, s, t) => `<button type="button" data-campo="${k}" data-passo="${p}" aria-label="${t} ${r.toLowerCase()} do ${l.nome}" ${p < 0 ? v[k] <= f.min && "disabled" : v[k] >= f.max && "disabled"}>${s}</button>`; return `<div role="group" aria-label="${r} do ${l.nome}"><small>${r}</small><div>${b(-1, "−", "Diminuir")}<output>${v[k]}</output>${b(1, "+", "Aumentar")}</div></div>`; }).join("")}</div>` : ""}`;
    if (fk) (fk[0] ? li.querySelector(`[data-campo="${fk[0]}"][data-passo="${fk[1]}"]:enabled`) || li.querySelector(`[data-campo="${fk[0]}"]:enabled`) : li.querySelector("[data-dev]"))?.focus();
  }
  function lerOpcoes() {
    const f = $("fm"), pj = f.querySelector("[name=pj]:checked")?.value, vl = f.querySelector("[name=vl]:checked").value, tx = $("pjt");
    e.projetos = pj === "todos" ? null : pj === "alguns" ? (tx ? tx.value.split(/[\s,;]+/).filter(Boolean) : [...f.querySelectorAll("#pjs :checked")].map((x) => x.value)) : undefined;
    $("pjs").hidden = pj !== "alguns"; $("dt").hidden = vl !== "data"; e.ate = vl === "data" ? deCampo($("ate").value) ?? undefined : null; resumo();
  }
  function resumo() {
    const ids = porNome(Object.keys(e.agentes)), L = ls(), resta = pendencias(e, L, agora()), antes = L.filter((l) => l.assinado && !e.agentes[l.id]).map((l) => l.nome);
    $("res").innerHTML = `<dl><div><dt>Desenvolvedores</dt><dd>${ids.length ? esc(lista(ids)) : "nenhum"}</dd></div><div><dt>Total em 24 h</dt><dd>${ids.length ? "até " + total24h(e) + " acionamentos" : "0"}</dd></div>
      <div><dt>Projetos</dt><dd>${e.projetos === null ? "todos" : e.projetos?.length ? esc(e.projetos.join(", ")) : "a escolher"}</dd></div><div><dt>Validade</dt><dd>${e.ate ? "até " + esc(dataCompleta(e.ate)) : e.ate === null ? "permanente" : "a preencher"}</dd></div></dl>
      ${antes.length ? `<p class="nota am">${esc(lista(antes))} ${antes.length > 1 ? "saem" : "sai"} da delegação e a janela fecha.</p>` : ""}
      <h3>A Joana pode</h3><ul><li>Abrir, renovar e encerrar as janelas deles</li><li>Liberar a próxima ordem já assinada</li>${e.agentes["desenvolvedor-3"] ? "<li>Usar no D3 as tarefas das ordens assinadas, sem nova assinatura sua para cada uma</li>" : ""}</ul>
      <h3>A Joana não pode</h3><ul><li>Passar destes limites nem incluir alguém</li><li>Gastar: custo zero por acionamento</li><li>Mexer em janela que você mesmo assinou</li></ul>
      <details id="txt"><summary>Texto exato da assinatura</summary><code>${resta.length ? "Aparece quando tudo estiver preenchido." : esc(montarTexto(e))}</code></details>`;
    raiz.querySelector("[data-ato=assinar]").disabled = ocupado || resta.length > 0; $("falta").textContent = resta.length ? "Falta " + resta.join("; ") + "." : "";
  }

  // ---------- atos
  async function carregar(forcar) {
    const n = await fluxo.ler(); if (ocupado && !forcar) return; const antes = d; d = n;
    if (n.situacao?.status !== 200) { if (antes?.situacao?.status === 200 && !forcar) { d = antes; $("sub").textContent = "Sem resposta da Central. O que está abaixo pode estar desatualizado."; return; }
      modo = "erro"; $("sub").textContent = "Situação desconhecida."; $("corpo").className = "sit"; $("corpo").innerHTML = `<section class="card"><p>${n.situacao ? esc(fluxoMsg(n.situacao)) : "A Central não respondeu. Não sei se há delegação em vigor."}</p><div class="atos"><button type="button" class="bt l" data-ato="ler">Tentar de novo</button>${revogarBt}</div></section>`; return; }
    if (modo === "form" && !forcar) { if ((vig()?.codigo ?? null) !== visto) avisar("A delegação mudou na Central enquanto você preenchia.", "am", ["Ver a situação", () => { avisar(""); carregar(true); }]); d = antes; return; }
    if (vig()) { const aberto = $("hist")?.open; modo = "sit"; desenharSituacao(); if (aberto) $("hist").open = true; }
    else if (n.central?.status !== 200) { modo = "erro"; $("sub").textContent = "Nenhuma delegação em vigor."; $("corpo").className = "sit"; $("corpo").innerHTML = `<section class="card"><p>Não consegui ler a capacidade dos desenvolvedores. Sem ela, a tela não pede a sua assinatura.</p><div class="atos"><button type="button" class="bt l" data-ato="ler">Tentar de novo</button></div></section>`; }
    else abrirForm();
  }
  const fluxoMsg = (r) => (r.status === 404 ? "A Central ainda não tem as janelas delegadas instaladas." : r.status === 401 ? "Sua entrada venceu. Entre de novo pelo Painel de Homologação." : r.status === 403 ? "Este login não pode ver esta tela." : "A Central respondeu com erro " + r.status + ".");
  async function travar(f) { if (ocupado) return; ocupado = true; raiz.setAttribute("aria-busy", "true"); for (const b of raiz.querySelectorAll("#corpo button")) b.disabled = true; try { return await f(); } finally { ocupado = false; raiz.removeAttribute("aria-busy"); } }
  async function fimAssinatura(r) {
    if (r.ok) { pendente = null; await carregar(true); const parados = ls().filter((l) => l.assinado && (l.faltas.length || l.trava)).map((l) => l.nome); avisar(`Delegação registrada.${parados.length ? ` ${lista(parados)} ainda não ${parados.length > 1 ? "abrem" : "abre"} janela: veja o que falta abaixo.` : ""}`); return; }
    if (r.incerto) { pendente = r.pendente; avisar(r.texto, "am", ["Enviar de novo", reenviar]); }
    else if (r.mudou) { avisar(r.texto, "am", ["Atualizar a tela", () => { avisar(""); carregar(true); }]); } else avisar(r.texto, r.cancelada ? "am" : "ve");
    for (const b of raiz.querySelectorAll("#corpo button")) b.disabled = false; if (modo === "form") { for (const l of ls()) linhaDev(l); resumo(); }
  }
  const reenviar = async () => { const p = pendente; if (!p) return; const r = await travar(() => fluxo.enviar(p)); if (r) await fimAssinatura(r); };
  function pedirRevogacao() {
    const L = d?.situacao?.status === 200 ? ls() : [], ab = L.filter((l) => l.janela?.delegada).map((l) => l.nome), suas = L.filter((l) => l.janela && !l.janela.delegada).map((l) => l.nome);
    $("fL").innerHTML = `<li>${ab.length ? `Fecha agora ${ab.length > 1 ? "as janelas" : "a janela"} de ${esc(lista(ab))}.` : "Nenhuma janela delegada volta a abrir."}</li><li>Quem já está trabalhando termina a ordem em curso. Nenhuma ordem nova sai por elas.</li>${suas.length ? `<li>A janela que você assinou para ${esc(lista(suas))} continua aberta.</li>` : ""}<li>Para voltar, você assina outra.</li>`;
    $("fE").textContent = ""; $("fS").disabled = $("fN").disabled = false; $("fS").textContent = "Revogar agora"; $("folha").showModal();
  }
  $("fN").onclick = () => $("folha").close();
  $("folha").addEventListener("cancel", (x) => { if ($("fS").disabled) x.preventDefault(); });
  $("fS").onclick = async () => {
    $("fS").disabled = $("fN").disabled = true; $("fS").textContent = "Revogando…"; $("fE").textContent = "";
    const era = ocupado; ocupado = true; const r = await fluxo.revogar(); ocupado = era;
    if (!r.ok) { $("fE").textContent = r.texto; $("fS").disabled = $("fN").disabled = false; $("fS").textContent = "Tentar de novo"; return; }
    pendente = null; $("folha").close(); await carregar(true); avisar(r.ja ? "Não havia delegação em vigor." : "Delegação revogada. As janelas delegadas foram fechadas.");
  };
  raiz.addEventListener("click", async (x) => {
    const b = x.target.closest("button"); if (!b) return;
    if (b.dataset.campo) { const id = b.closest("li").dataset.agente, l = ls().find((y) => y.id === id), v = e.agentes[id], f = faixa(b.dataset.campo, v, l.capacidade); v[b.dataset.campo] = Math.max(f.min, Math.min(f.max, v[b.dataset.campo] + Number(b.dataset.passo))); linhaDev(l); resumo(); return; }
    const ato = b.dataset.ato; if (!ato || ocupado) return;
    if (ato === "revogar") pedirRevogacao();
    else if (ato === "ler") carregar(true);
    else if (ato === "voltar") { avisar(""); carregar(true); }
    else if (ato === "trocar") { if (d.central?.status !== 200) return avisar("Não consegui ler a capacidade dos desenvolvedores. Tente de novo em instantes.", "am"); avisar(""); abrirForm(); }
    else if (ato === "assinar") { avisar(""); const r = await travar(() => fluxo.delegar(structuredClone(e), visto)); if (r) await fimAssinatura(r); }
  });
  raiz.addEventListener("change", (x) => { const id = x.target.dataset?.dev; if (id) { const l = ls().find((y) => y.id === id); if (x.target.checked) e.agentes[id] = partida(l); else delete e.agentes[id]; linhaDev(l); resumo(); } else if (x.target.closest("#fm")) lerOpcoes(); });
  raiz.addEventListener("input", (x) => { if (["ate", "pjt"].includes(x.target.id)) lerOpcoes(); });
  raiz.addEventListener("submit", (x) => x.preventDefault());
  const t = intervalo ? setInterval(() => { if (!document.hidden && !ocupado && !$("folha").open && d) carregar(false); }, intervalo) : null;
  const pronto = carregar(true); return { pronto, atualizar: () => carregar(false), parar: () => clearInterval(t) };
}
