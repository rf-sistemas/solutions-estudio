// Alterações do Maestro (D7): desenha a comparação e liga os botões às regras de alteracoes-core.js.
// "O que mudou" é MEDIDO nas duas telas desenhadas (estilo calculado e posição), não copiado do pedido.
// Sem rede. Guarda só neste navegador (CHAVE). Cada decisão sai também no evento "maestro:decisao", para o encaixe futuro.
(async function () {
  "use strict";
  const C = window.AlteracoesCore, P = window.PILOTO_MAESTRO, CHAVE = "sol_alteracoes_maestro_v1:" + P.codigo, EU = "Renato";
  const $ = (id) => document.getElementById(id);
  const esc = (t) => String(t).replace(/[&<>"']/g, (c) => "&#" + c.charCodeAt(0) + ";");
  const ler = () => { try { return JSON.parse(localStorage.getItem(CHAVE)) || {}; } catch (_) { return {}; } };
  const guardar = () => { try { localStorage.setItem(CHAVE, JSON.stringify({ e, ui })); } catch (_) { /* sem armazenamento: segue só na memória */ } };
  const novo = async () => { const n = await C.criar(P); C.auditar(n, "favoravel"); return n; };   // a demonstração abre pronta para decidir

  const salvo = ler();
  let e = await C.reabrir(salvo.e, P) || await novo();
  const ui = Object.assign({ modo: "lado", ver: "depois", destacar: true, x: null, ajuste: false, rasc: {} }, salvo.ui);
  let vendo = C.atual(e).n;

  // ---------- telas ----------
  function tela(alvo, estilo) {
    alvo.innerHTML = `<h3 data-el="Título">Consulta de pedidos</h3><span class="rot" data-el="Rótulo do campo">Número do pedido</span>
      <div class="linha-busca"><div class="campo" data-el="Campo de busca">PED-10</div>
      <div class="botao" data-el="Botão Consultar" style="background:${estilo.fundo};height:${estilo.altura}px">Consultar<span class="dq aro"></span><span class="dq cota"><b>${estilo.altura} px</b></span><span class="dq cor">${estilo.fundo}</span></div></div>
      <div class="lista" data-el="Lista de pedidos">${P.linhas.map((l) => `<div data-el="Linha ${esc(l[0])}">${l.map((c) => `<span>${esc(c)}</span>`).join("")}</div>`).join("")}</div>`;
  }
  const PROPS = { backgroundColor: "Cor de fundo", color: "Cor do texto", height: "Altura", width: "Largura", fontSize: "Tamanho da letra", fontWeight: "Peso da letra", borderRadius: "Cantos", borderColor: "Borda" };
  const hex = (v) => { const m = /^rgb\((\d+), (\d+), (\d+)\)$/.exec(v); return m ? "#" + m.slice(1).map((n) => (+n).toString(16).padStart(2, "0")).join("").toUpperCase() : v; };
  // As duas telas são medidas em cópias fora da vista, com a mesma largura, para o modo de comparação não interferir.
  function medir(antes, depois) {
    const caixas = [antes, depois].map((s) => { const d = document.createElement("div"); d.className = "tela"; d.style.cssText = "position:absolute;left:-9999px;top:0;width:520px"; tela(d, s); document.body.appendChild(d); return d; });
    const [a, b] = caixas.map((d) => [...d.querySelectorAll("[data-el]")]), mudou = [], desceu = [];
    a.forEach((x, i) => {
      const y = b[i], sx = getComputedStyle(x), sy = getComputedStyle(y);
      for (const p in PROPS) if (sx[p] !== sy[p]) mudou.push({ el: x.dataset.el, prop: p, nome: PROPS[p], antes: hex(sx[p]), depois: hex(sy[p]) });
      const dy = Math.round(y.getBoundingClientRect().top - x.getBoundingClientRect().top);
      if (dy && x.dataset.el !== "Botão Consultar" && !x.dataset.el.startsWith("Linha ")) desceu.push({ el: x.dataset.el, dy });
    });
    caixas.forEach((d) => d.remove());
    return { mudou, desceu, total: a.length };
  }

  function desenharComparacao() {
    const p = e.propostas.find((q) => q.n === vendo), q = $("quadro");
    tela($("tAntes"), P.anterior); tela($("tDepois"), p.estilo);
    $("legDepois").textContent = "Proposta " + p.n;
    const m = medir(P.anterior, p.estilo), px = (v) => v.replace(/^(\d+)px$/, "$1 px");
    const pedido = (d) => d.el === "Botão Consultar" && (d.prop === "backgroundColor" || d.prop === "height");
    $("mudancas").innerHTML = m.mudou.map((d) => {
      const cor = d.prop === "backgroundColor", v = (x) => `<span class="val">${cor ? `<i class="am" style="background:${x}"></i>` : ""}${esc(px(x))}</span>`;
      const nota = cor ? `Contraste com o texto: ${C.contraste(d.antes, "#FFFFFF").toFixed(1).replace(".", ",")} → ${C.contraste(d.depois, "#FFFFFF").toFixed(1).replace(".", ",")}` : "";
      return `<div class="mud"><div><b>${d.nome}</b><small>${esc(d.el)}</small></div>${v(d.antes)}${v(d.depois)}<div><span class="selo ${pedido(d) ? "ok" : "no"}">${pedido(d) ? "Pedida" : "Não pedida"}</span></div>${nota ? `<small style="grid-column:1/-1">${nota}</small>` : ""}</div>`;
    }).join("") || "<p>Nenhuma diferença entre as duas versões.</p>";
    const fora = m.mudou.filter((d) => !pedido(d)).length;
    $("efeito").textContent = (m.desceu.length ? "Efeito na tela: " + m.desceu.map((d) => `${d.el.toLowerCase()} ${d.dy > 0 ? "desce" : "sobe"} ${Math.abs(d.dy)} px`).join(" e ") + ". " : "Nada mudou de lugar. ")
      + `${m.total} elementos medidos, ${fora ? fora + " com alteração não pedida" : "nenhuma alteração não pedida"}.`;
    q.dataset.modo = ui.modo; q.dataset.ver = ui.ver; q.classList.toggle("destacado", ui.destacar);
    $("destacar").checked = ui.destacar;
    document.querySelectorAll("[data-modo]").forEach((b) => b.tagName === "BUTTON" && b.setAttribute("aria-pressed", b.dataset.modo === ui.modo));
    $("trocar").hidden = ui.modo !== "alternar"; $("trocar").textContent = ui.ver === "depois" ? "Ver versão anterior" : "Ver proposta";
    posicionar();
  }
  function posicionar() {
    if (ui.modo !== "divisoria") return;
    const q = $("quadro").getBoundingClientRect();
    let x = ui.x;
    if (x == null) { const b = $("tDepois").querySelector(".botao").getBoundingClientRect(); x = (b.left + b.width / 2 - q.left) / q.width * 100; }   // começa no meio do botão
    $("quadro").style.setProperty("--x", x + "%");
    $("linha").setAttribute("aria-valuenow", Math.round(x));
  }
  const mover = (x) => { ui.x = Math.min(100, Math.max(0, x)); posicionar(); guardar(); };

  // ---------- situação e decisão ----------
  const AUD = { aguardando: ["Aguardando", "ag"], em_auditoria: ["Em andamento", "ag"], favoravel: ["Favorável", "ok"], com_ressalvas: ["Com ressalvas", "no"] };
  function desenharDecisao() {
    const s = C.situacao(e), n = C.atual(e).n, velha = vendo !== n;
    const passos = [["Auditoria", ...AUD[s.auditoria]],
      ["Sua aprovação", ...(s.ajusteAberto ? ["Ajuste pedido", "ag"] : s.aprovada ? ["Aprovada", "ok"] : ["Pendente", ""])],
      ["Autorização para publicar", ...(s.autorizada ? ["Autorizada", "ok"] : ["Pendente", ""])],
      ["Publicação", ...(s.publicada ? ["Simulada", "ok"] : s.autorizada ? ["Liberada", "ok"] : ["Bloqueada", "no"])]];
    $("passos").innerHTML = passos.map(([a, b, c]) => `<li>${a}<span class="selo ${c}">${b}</span></li>`).join("");
    $("resumo").textContent = velha ? `Você está vendo a Proposta ${vendo}. As decisões valem para a Proposta ${n}.`
      : s.publicada ? "Fluxo concluído na simulação. Nenhum sistema foi alterado."
      : s.ajusteAberto ? `Ajuste enviado: “${s.ajusteAberto.texto}”`
      : s.autorizada ? "Tudo pronto. A publicação está liberada."
      : s.aprovada ? "Aprovada. Nada foi publicado ainda."
      : s.podeAprovar ? "Compare as versões e decida." : s.auditoria === "com_ressalvas" ? "A auditoria tem ressalvas. Peça um ajuste." : "Você pode comparar agora e aprovar depois da auditoria.";
    $("btAprovar").disabled = velha || !s.podeAprovar; $("btAprovar").textContent = s.aprovada ? "Aprovada" : "Aprovar";
    $("btAjuste").disabled = velha || !s.podeAjustar;
    const aj = ui.ajuste && !$("btAjuste").disabled;
    $("fAjuste").hidden = !aj; $("btAjuste").setAttribute("aria-expanded", aj);
    $("fAutorizar").hidden = velha || aj || !s.podeAutorizar;
    $("btPublicar").disabled = velha || !s.podePublicar;
    $("btPublicar").textContent = s.publicada ? "Publicação simulada" : s.podePublicar ? "Publicar (simulação)" : "Publicar: bloqueado";
    $("trava").textContent = s.publicada ? "" : s.trava || "Nesta prévia, publicar não altera nenhum sistema.";
    $("simAud").value = s.auditoria; $("simAud").disabled = s.publicada; $("simNova").disabled = !s.ajusteAberto;
    $("versao").innerHTML = e.propostas.map((p) => `<option value="${p.n}">Proposta ${p.n}</option>`).join(""); $("versao").value = vendo;
    const f = new Intl.DateTimeFormat("pt-BR", { day: "2-digit", month: "2-digit", hour: "2-digit", minute: "2-digit" });
    $("historico").innerHTML = e.historico.slice().reverse().map((h) => `<li><time>${f.format(new Date(h.em))}</time><b>${esc(h.quem)}</b><span>${esc(h.texto)}</span></li>`).join("");
  }
  const desenhar = () => { desenharComparacao(); desenharDecisao(); guardar(); };

  async function fazer(acao, detalhe) {
    $("erro").textContent = "";
    try { await detalhe(); } catch (x) { if (!(x instanceof C.Recusa)) throw x; $("erro").textContent = x.message; return false; }
    desenhar();
    document.dispatchEvent(new CustomEvent("maestro:decisao", { detail: { acao, codigo: P.codigo, proposta: C.atual(e).n, sha256: C.atual(e).sha, simulado: true } }));
    return true;
  }
  const naTela = () => e.propostas.find((p) => p.n === vendo).sha;

  $("titulo").textContent = P.titulo; $("codigo").textContent = P.codigo;
  document.querySelectorAll("button[data-modo]").forEach((b) => b.onclick = () => { ui.modo = b.dataset.modo; desenharComparacao(); guardar(); });
  $("trocar").onclick = () => { ui.ver = ui.ver === "depois" ? "antes" : "depois"; desenharComparacao(); guardar(); };
  $("destacar").onchange = (ev) => { ui.destacar = ev.target.checked; desenharComparacao(); guardar(); };
  $("versao").onchange = (ev) => { vendo = +ev.target.value; $("erro").textContent = ""; desenhar(); };
  $("btAprovar").onclick = () => fazer("aprovar", () => C.aprovar(e, { sha: naTela(), por: EU }));
  $("btPublicar").onclick = () => fazer("publicar", () => C.publicarSimulado(e, { sha: naTela(), por: EU }));
  $("fAutorizar").onsubmit = async (ev) => { ev.preventDefault(); if (await fazer("autorizar", () => C.autorizar(e, { sha: naTela(), por: EU, confirmado: $("auConf").checked }))) $("auConf").checked = false; };

  const CAMPOS = ["ajTexto", "ajAltura", "ajCor"];
  CAMPOS.forEach((id) => { $(id).value = ui.rasc[id] || ""; $(id).oninput = () => { ui.rasc[id] = $(id).value; guardar(); }; });
  $("btAjuste").onclick = () => { ui.ajuste = !ui.ajuste; $("erro").textContent = ""; desenharDecisao(); guardar(); if (ui.ajuste) $("ajTexto").focus(); };
  $("ajCancelar").onclick = () => { ui.ajuste = false; $("erro").textContent = ""; desenharDecisao(); guardar(); $("btAjuste").focus(); };
  $("fAjuste").onsubmit = async (ev) => {
    ev.preventDefault();
    const valores = {}, alt = $("ajAltura").value.trim(), cor = $("ajCor").value.trim();
    if (alt) valores.altura = Number(alt.replace(/\s*px$/i, ""));
    if (cor) valores.fundo = (cor[0] === "#" ? cor : "#" + cor).toUpperCase();
    if (await fazer("pedir_ajuste", () => C.pedirAjuste(e, { sha: naTela(), por: EU, texto: $("ajTexto").value, valores }))) { limparRascunho(); desenhar(); }
  };
  const limparRascunho = () => { CAMPOS.forEach((id) => { $(id).value = ""; }); ui.rasc = {}; ui.ajuste = false; };
  $("simAud").onchange = async (ev) => { $("auConf").checked = false; await fazer("auditoria", () => C.auditar(e, ev.target.value)); };
  $("simNova").onclick = () => fazer("nova_proposta", async () => { await C.novaProposta(e); vendo = C.atual(e).n; $("auConf").checked = false; });
  $("simZerar").onclick = async () => { e = await novo(); vendo = 1; $("auConf").checked = false; $("erro").textContent = ""; limparRascunho(); desenhar(); };

  let arrasta = false;
  const xDe = (ev) => { const r = $("quadro").getBoundingClientRect(); return (ev.clientX - r.left) / r.width * 100; };
  $("quadro").onpointerdown = (ev) => { if (ui.modo !== "divisoria") return; arrasta = true; $("quadro").setPointerCapture(ev.pointerId); mover(xDe(ev)); };
  $("quadro").onpointermove = (ev) => { if (arrasta) mover(xDe(ev)); };
  $("quadro").onpointerup = $("quadro").onpointercancel = () => { arrasta = false; };
  $("linha").onkeydown = (ev) => { const d = { ArrowLeft: -1, ArrowRight: 1 }[ev.key]; if (!d) return; ev.preventDefault(); mover(+$("linha").getAttribute("aria-valuenow") + d * (ev.shiftKey ? 10 : 2)); };
  addEventListener("keydown", (ev) => {
    if (ev.ctrlKey || ev.altKey || ev.metaKey || ev.target.closest("input:not([type=checkbox]),textarea,select")) return;
    const modo = { 1: "lado", 2: "divisoria", 3: "alternar" }[ev.key];
    if (modo) ui.modo = modo; else if (ev.key.toLowerCase() === "d") ui.destacar = !ui.destacar; else return;
    desenharComparacao(); guardar();
  });
  addEventListener("resize", posicionar);
  desenhar();
  document.documentElement.dataset.pronto = "1";
})();
