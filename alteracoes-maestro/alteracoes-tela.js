// Alterações do Maestro (D7): desenha a comparação e liga os botões a uma FONTE.
// A tela não sabe de onde vêm os dados: fonte-simulada.js (prévia) ou fonte-maestro.js (dados reais). As duas têm a mesma forma:
//   { tipo, selo, painel, chave, abrir(), codigo, titulo, local, propostas[{n,sha}], situacao(), historico(), rotulo(),
//     desenhar(alvo, "antes"|n), medir(n), acoes{}, ligar(tela) }
// Sem rede aqui. Cada decisão sai também no evento "maestro:decisao".
(function () {
  "use strict";
  const C = window.AlteracoesCore, $ = (id) => document.getElementById(id), { esc } = window.AlteracoesMedida;
  const CASCA = (f) => `<header class="top">
  <img src="../marca/simbolo.png" alt="">
  <div class="marca"><b>SOLUTIONS</b><span>Estúdio de Desenvolvimento</span></div>
  <span class="local">Alterações do Maestro</span>
  <span class="ficticio" id="selo">${esc(f.selo)}</span>
</header>
<main>
  <div class="cab">
    <div><h1 id="titulo"></h1><p><span id="codigo"></span><span id="local"></span></p></div>
    <label class="versao" data-com-proposta for="versao">Comparar a versão anterior com <select id="versao"></select></label>
  </div>
  <section class="card" id="vazio" hidden><h2>Nada para comparar</h2><p id="vazioTxt"></p></section>
  <section class="palco card" data-com-proposta aria-label="Comparação antes e depois">
    <div class="ferr">
      <div class="modos" role="group" aria-label="Modo de comparação">
        <button type="button" data-modo="lado" title="Tecla 1">Lado a lado</button>
        <button type="button" data-modo="divisoria" title="Tecla 2">Divisória</button>
        <button type="button" data-modo="alternar" title="Tecla 3">Alternar</button>
      </div>
      <button type="button" class="bt l" id="trocar" hidden></button>
      <label class="chave" title="Tecla D"><input type="checkbox" id="destacar"> Destacar alterações</label>
    </div>
    <div id="quadro">
      <figure class="lado-a"><figcaption>Versão anterior</figcaption><div class="tela" id="tAntes"></div></figure>
      <figure class="lado-d"><figcaption id="legDepois"></figcaption><div class="tela" id="tDepois"></div></figure>
      <div id="linha" role="slider" tabindex="0" aria-label="Divisória entre antes e depois" aria-valuemin="0" aria-valuemax="100"><i></i></div>
    </div>
  </section>
  <aside class="card decisao" data-com-proposta aria-label="Situação e decisão">
    <h2>Situação</h2>
    <ol id="passos"></ol>
    <p id="resumo" role="status"></p>
    <div class="acoes">
      <button type="button" class="bt l" id="btAjuste" aria-expanded="false" aria-controls="fAjuste">Pedir ajuste</button>
      <button type="button" class="bt v" id="btAprovar">Aprovar</button>
    </div>
    <form id="fAjuste" hidden novalidate>
      <label for="ajTexto">O que precisa mudar?</label>
      <textarea id="ajTexto" rows="3" placeholder="Ex.: deixar o botão um pouco mais baixo"></textarea>
      <div class="dois">
        <div><label for="ajAltura">Nova altura (px)</label><input id="ajAltura" inputmode="numeric" placeholder="opcional"></div>
        <div><label for="ajCor">Nova cor</label><input id="ajCor" placeholder="opcional" autocomplete="off"></div>
      </div>
      <div class="acoes"><button type="button" class="bt l" id="ajCancelar">Cancelar</button><button class="bt a">Enviar ajuste</button></div>
    </form>
    <form id="fAutorizar" hidden>
      <label class="conf"><input type="checkbox" id="auConf"> <span>Confirmo que esta proposta pode ser publicada.</span></label>
      <button class="bt a">Autorizar publicação</button>
    </form>
    <button type="button" class="bt pub" id="btPublicar" aria-describedby="trava"></button>
    <p id="trava"></p>
    <p id="erro" role="alert"></p>
    ${f.painel}
  </aside>
  <section class="card" data-com-proposta aria-label="O que mudou">
    <h2>O que mudou</h2>
    <div id="mudancas"></div>
    <p id="efeito"></p>
  </section>
  <section class="card" data-com-proposta aria-label="Histórico">
    <h2>Histórico</h2>
    <ol id="historico"></ol>
  </section>
</main>`;

  async function iniciar(f) {
  document.body.insertAdjacentHTML("afterbegin", CASCA(f));
  const ler = () => { try { return JSON.parse(localStorage.getItem(f.chave)) || {}; } catch (_) { return {}; } };
  const guardar = () => { try { localStorage.setItem(f.chave, JSON.stringify({ e: f.guardar(), ui })); } catch (_) { /* sem armazenamento: segue só na memória */ } };
  const salvo = ler();
  const ui = Object.assign({ modo: "lado", ver: "depois", destacar: true, x: null, ajuste: false, rasc: {} }, salvo.ui);
  await f.abrir(salvo.e);
  const ultima = () => f.propostas.length ? f.propostas[f.propostas.length - 1] : null;
  let vendo = ultima()?.n;

  function desenharComparacao() {
    const q = $("quadro"), p = f.propostas.find((x) => x.n === vendo);
    q.dataset.modo = ui.modo; q.dataset.ver = ui.ver;   // antes de desenhar: a largura disponível depende do modo
    f.desenhar($("tAntes"), "antes"); f.desenhar($("tDepois"), p.n);
    $("legDepois").textContent = "Proposta " + p.n;
    const m = f.medir(p.n), num = (v) => v.toFixed(1).replace(".", ",");
    $("mudancas").innerHTML = m.mudou.map((d) => {
      const v = (x) => `<span class="val">${/^#[0-9A-F]{6}$/.test(x) ? `<i class="am" style="background:${x}"></i>` : ""}${esc(String(x).replace(/^([\d.]+)px$/, "$1 px"))}</span>`;
      return `<div class="mud"><div><b>${esc(d.nome)}</b><small>${esc(d.el)}</small></div>${v(d.antes)}${v(d.depois)}<div><span class="selo ${d.falta || !d.pedida ? "no" : "ok"}">${d.falta ? "Pedida, não feita" : d.pedida ? "Pedida" : "Não pedida"}</span></div>${d.contraste ? `<small style="grid-column:1/-1">Contraste com o texto: ${num(d.contraste[0])} → ${num(d.contraste[1])}</small>` : ""}</div>`;
    }).join("") || "<p>Nenhuma diferença entre as duas versões.</p>";
    const fora = m.mudou.filter((d) => !d.pedida).length;
    $("efeito").textContent = `${m.efeito} ${m.total} elementos medidos, ${fora ? fora + " com alteração não pedida" : "nenhuma alteração não pedida"}.`;
    q.classList.toggle("destacado", ui.destacar);
    $("destacar").checked = ui.destacar;
    document.querySelectorAll("[data-modo]").forEach((b) => b.tagName === "BUTTON" && b.setAttribute("aria-pressed", b.dataset.modo === ui.modo));
    $("trocar").hidden = ui.modo !== "alternar"; $("trocar").textContent = ui.ver === "depois" ? "Ver versão anterior" : "Ver proposta";
    posicionar();
  }
  function posicionar() {
    if (ui.modo !== "divisoria") return;
    const q = $("quadro").getBoundingClientRect();
    let x = ui.x;
    if (x == null) { const b = ($("tDepois").querySelector("[data-foco]") || $("tDepois")).getBoundingClientRect(); x = (b.left + b.width / 2 - q.left) / q.width * 100; }   // começa no meio do botão
    $("quadro").style.setProperty("--x", x + "%");
    $("linha").setAttribute("aria-valuenow", Math.round(x));
  }
  const mover = (x) => { ui.x = Math.min(100, Math.max(0, x)); posicionar(); guardar(); };

  // ---------- situação e decisão ----------
  const AUD = { aguardando: ["Aguardando", "ag"], em_auditoria: ["Em andamento", "ag"], favoravel: ["Favorável", "ok"], com_ressalvas: ["Com ressalvas", "no"] };
  function desenharDecisao() {
    const s = f.situacao(), n = ultima().n, velha = vendo !== n;
    const passos = [["Auditoria", ...AUD[s.auditoria]],
      ["Sua aprovação", ...(s.ajusteAberto ? ["Ajuste pedido", "ag"] : s.aprovada ? ["Aprovada", "ok"] : ["Pendente", ""])],
      ["Autorização para publicar", ...(s.autorizada ? ["Autorizada", "ok"] : ["Pendente", ""])],
      ["Publicação", ...(s.publicada ? ["Simulada", "ok"] : s.autorizada ? ["Liberada", "ok"] : ["Bloqueada", "no"])]];
    $("passos").innerHTML = passos.map(([a, b, c]) => `<li>${a}<span class="selo ${c}">${b}</span></li>`).join("");
    $("resumo").textContent = s.aviso && !velha ? s.aviso : velha ? `Você está vendo a Proposta ${vendo}. As decisões valem para a Proposta ${n}.`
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
    f.atualizarPainel(s);
    $("versao").innerHTML = f.propostas.map((p) => `<option value="${p.n}">Proposta ${p.n}</option>`).join(""); $("versao").value = vendo;
    const dt = new Intl.DateTimeFormat("pt-BR", { day: "2-digit", month: "2-digit", hour: "2-digit", minute: "2-digit" });
    $("historico").innerHTML = f.historico().slice().reverse().map((h) => `<li><time>${dt.format(new Date(h.em))}</time><b>${esc(h.quem)}</b><span>${esc(h.texto)}</span></li>`).join("");
  }
  function desenhar() {
    const vazio = !f.propostas.length;
    document.querySelectorAll("[data-com-proposta]").forEach((x) => { x.hidden = vazio; }); $("vazio").hidden = !vazio;
    $("titulo").textContent = f.titulo; $("selo").textContent = f.selo; $("codigo").textContent = f.codigo; $("local").textContent = " · " + f.local;
    if (vazio) { $("vazioTxt").textContent = f.motivoVazio; return; }
    if (!f.propostas.some((p) => p.n === vendo)) vendo = ultima().n;
    desenharComparacao(); desenharDecisao(); guardar();
  }

  async function fazer(acao, detalhe) {
    $("erro").textContent = "";
    try { await detalhe(); } catch (x) { if (!(x instanceof C.Recusa)) throw x; desenhar(); $("erro").textContent = x.message; return false; }
    desenhar();
    document.dispatchEvent(new CustomEvent("maestro:decisao", { detail: { acao, codigo: f.codigo, proposta: ultima().n, sha256: ultima().sha, simulado: f.tipo === "simulada" } }));
    return true;
  }
  const naTela = () => f.propostas.find((p) => p.n === vendo).sha;

  document.querySelectorAll("button[data-modo]").forEach((b) => b.onclick = () => { ui.modo = b.dataset.modo; desenharComparacao(); guardar(); });
  $("trocar").onclick = () => { ui.ver = ui.ver === "depois" ? "antes" : "depois"; desenharComparacao(); guardar(); };
  $("destacar").onchange = (ev) => { ui.destacar = ev.target.checked; desenharComparacao(); guardar(); };
  $("versao").onchange = (ev) => { vendo = +ev.target.value; $("erro").textContent = ""; desenhar(); };
  $("btAprovar").onclick = () => fazer("aprovar", () => f.acoes.aprovar({ sha: naTela() }));
  $("btPublicar").onclick = () => fazer("publicar", () => f.acoes.publicar({ sha: naTela() }));
  $("fAutorizar").onsubmit = async (ev) => { ev.preventDefault(); if (await fazer("autorizar", () => f.acoes.autorizar({ sha: naTela(), confirmado: $("auConf").checked }))) $("auConf").checked = false; };

  const CAMPOS = ["ajTexto", "ajAltura", "ajCor"];
  CAMPOS.forEach((id) => { $(id).value = ui.rasc[id] || ""; $(id).oninput = () => { ui.rasc[id] = $(id).value; guardar(); }; });
  $("btAjuste").onclick = () => { ui.ajuste = !ui.ajuste; $("erro").textContent = ""; desenharDecisao(); guardar(); if (ui.ajuste) $("ajTexto").focus(); };
  $("ajCancelar").onclick = () => { ui.ajuste = false; $("erro").textContent = ""; desenharDecisao(); guardar(); $("btAjuste").focus(); };
  $("fAjuste").onsubmit = async (ev) => {
    ev.preventDefault();
    const valores = {}, alt = $("ajAltura").value.trim(), cor = $("ajCor").value.trim();
    if (alt) valores.altura = Number(alt.replace(/\s*px$/i, ""));
    if (cor) valores.fundo = (cor[0] === "#" ? cor : "#" + cor).toUpperCase();
    if (await fazer("pedir_ajuste", () => f.acoes.pedirAjuste({ sha: naTela(), texto: $("ajTexto").value, valores }))) { limparRascunho(); desenhar(); }
  };
  const limparRascunho = () => { CAMPOS.forEach((id) => { $(id).value = ""; }); ui.rasc = {}; ui.ajuste = false; };
  f.ligar({ fazer, desenhar, irParaUltima: () => { vendo = ultima()?.n; $("auConf").checked = false; }, zerar: () => { $("auConf").checked = false; $("erro").textContent = ""; limparRascunho(); } });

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
  addEventListener("resize", () => { if (f.tipo === "maestro" && f.propostas.length) desenharComparacao(); else posicionar(); });
  desenhar();
  document.documentElement.dataset.pronto = "1";
  }
  window.AlteracoesTela = { iniciar };
})();
