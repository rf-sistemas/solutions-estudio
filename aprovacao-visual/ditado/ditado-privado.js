/*
 * Ditado com privacidade · D6, Demanda nº 20 (apontamento do D4, commit 49e7e84, seção 4)
 *
 * O ditado (voz → texto na caixa da conversa) usa o reconhecimento de voz do navegador (Web Speech API).
 * No Chrome e no Edge, sem pedido de reconhecimento local, a voz é enviada ao serviço do fabricante
 * (Google / Microsoft). Por isso, aqui:
 *   1. O ditado fica DESLIGADO por padrão. Ligar é uma escolha da pessoa, guardada só neste aparelho.
 *   2. Reconhecimento LOCAL primeiro: processLocally = true quando o navegador oferece (SpeechRecognition.available).
 *      Se o pacote de voz pt-BR pode ser baixado, pergunta antes de baixar (o download é do navegador, a voz não sai).
 *   3. Se só houver reconhecimento EXTERNO (ou o navegador não disser), avisa ANTES e só dita com consentimento
 *      ("só desta vez" ou "sempre neste aparelho", revogável). Sem consentimento, não dita.
 *   4. O ditado nunca preenche transcrição de áudio gravado. A gravação de áudio é outra função e não depende disto.
 *
 * Núcleo (decidir, preferências) funciona no Node para testes; a parte de tela só no navegador.
 * Sem rede própria, sem servidor, sem custo, sem banco.
 */
(function (raiz) {
  "use strict";

  const CHAVE = "sol-ditado-v1";
  const VERSAO_AVISO = 1;          // muda se o texto do aviso de processamento externo mudar (pede consentimento de novo)
  const LINGUA = "pt-BR";

  // ---------- núcleo: o que fazer ao tocar no microfone ----------
  // entrada: { ligado, temSR, local: "available"|"downloadable"|"downloading"|"unavailable"|"desconhecido", consentimento }
  // saída:   { acao, local } com acao em: indisponivel | perguntar_ligar | ditar | perguntar_baixar | aguardar_download | pedir_consentimento
  function decidir({ ligado = false, temSR = false, local = "desconhecido", consentimento = null } = {}) {
    if (!temSR) return { acao: "indisponivel" };
    if (!ligado) return { acao: "perguntar_ligar" };
    if (local === "available") return { acao: "ditar", local: true };
    if (local === "downloadable") return { acao: "perguntar_baixar" };
    if (local === "downloading") return { acao: "aguardar_download" };
    // "unavailable" ou navegador que não informa: pode haver processamento externo
    if (consentimentoValido(consentimento)) return { acao: "ditar", local: false };
    return { acao: "pedir_consentimento" };
  }
  function consentimentoValido(c) {
    return !!(c && c.externo === true && c.versao_aviso === VERSAO_AVISO && (c.modo === "sempre" || c.modo === "sessao"));
  }
  // preferências: só neste aparelho; padrão = desligado e sem consentimento
  function lerPreferencias(armazem) {
    try { const o = JSON.parse(armazem.getItem(CHAVE) || "null"); if (o && typeof o === "object") return { ligado: o.ligado === true, consentimento: o.consentimento && o.consentimento.modo === "sempre" ? o.consentimento : null }; }
    catch (_) { /* preferência ilegível: volta ao padrão seguro */ }
    return { ligado: false, consentimento: null };
  }
  function gravarPreferencias(armazem, p) {
    // consentimento "só desta vez" NUNCA é gravado
    const c = p.consentimento && p.consentimento.modo === "sempre" ? p.consentimento : null;
    try { armazem.setItem(CHAVE, JSON.stringify({ ligado: !!p.ligado, consentimento: c })); } catch (_) {}
  }
  function novoConsentimento(modo, agora = new Date().toISOString()) {
    if (!["sempre", "sessao"].includes(modo)) throw new Error("modo de consentimento inválido");
    return { externo: true, modo, versao_aviso: VERSAO_AVISO, em: agora };
  }
  // fabricante provável do serviço externo (só para o aviso ficar concreto)
  function servicoExterno(ua = "") {
    if (/Edg\//.test(ua)) return "Microsoft (Edge)";
    if (/SamsungBrowser/.test(ua)) return "Samsung/Google (Samsung Internet)";
    if (/Chrome\//.test(ua)) return "Google (Chrome)";
    if (/Safari\//.test(ua)) return "Apple (Safari)";
    return "o fabricante do navegador";
  }

  const nucleo = { CHAVE, VERSAO_AVISO, LINGUA, decidir, consentimentoValido, lerPreferencias, gravarPreferencias, novoConsentimento, servicoExterno };
  if (typeof module === "object" && module.exports) { module.exports = nucleo; return; }

  // ---------- navegador ----------
  const doc = raiz.document;
  const esc = (t) => String(t ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
  const SRc = () => raiz.SpeechRecognition || raiz.webkitSpeechRecognition || null;
  let prefs = lerPreferencias(raiz.localStorage), consentSessao = null, rec = null, botao = null, opcoes = null;
  const consentAtual = () => prefs.consentimento || consentSessao;

  async function statusLocal() {
    const SR = SRc();
    if (!SR || typeof SR.available !== "function") return "desconhecido";
    try { return await SR.available({ langs: [LINGUA], processLocally: true }); } catch (_) { return "desconhecido"; }
  }
  function estilo() {
    if (doc.getElementById("ditado-estilo")) return;
    const s = doc.createElement("style"); s.id = "ditado-estilo";
    s.textContent = `.dit-fundo{position:fixed;inset:0;background:rgba(6,20,51,.55);z-index:9000;display:flex;align-items:center;justify-content:center;padding:14px}
      .dit-jan{background:#fff;color:#0f1b33;border-radius:18px;max-width:480px;width:100%;padding:18px;font:14px/1.5 "Segoe UI",Inter,Arial,sans-serif;box-shadow:0 20px 50px rgba(6,20,51,.35)}
      .dit-jan h4{font-size:17px;margin:0 0 8px}.dit-jan p{margin:0 0 10px}.dit-jan .dit-alerta{background:#fff3dd;color:#6b4300;border-radius:12px;padding:10px 12px}
      .dit-jan .dit-acoes{display:flex;flex-wrap:wrap;gap:8px;margin-top:14px}.dit-jan button{flex:1 1 auto;min-height:44px;border-radius:12px;border:1px solid #dbe3f2;background:#fff;font:600 14px "Segoe UI",Inter,Arial,sans-serif;cursor:pointer;padding:0 12px;color:#0f1b33}
      .dit-jan button.pri{background:#2f6bff;border-color:#2f6bff;color:#fff}.dit-jan small{color:#5a6b8c;display:block;margin-top:8px}`;
    doc.head.appendChild(s);
  }
  // janela de decisão: devolve o "valor" do botão escolhido (ou null ao cancelar/Esc)
  function perguntar(titulo, html, botoes) {
    estilo();
    return new Promise((ok) => {
      const f = doc.createElement("div"); f.className = "dit-fundo"; f.id = "ditado-janela"; f.setAttribute("role", "dialog"); f.setAttribute("aria-modal", "true");
      f.innerHTML = `<div class="dit-jan"><h4>${esc(titulo)}</h4>${html}<div class="dit-acoes">${botoes.map((b, i) => `<button type="button" data-i="${i}" class="${b.pri ? "pri" : ""}">${esc(b.rotulo)}</button>`).join("")}</div></div>`;
      const fim = (v) => { doc.removeEventListener("keydown", tecla, true); f.remove(); ok(v); };
      const tecla = (e) => { if (e.key === "Escape") { e.stopPropagation(); fim(null); } };
      f.addEventListener("click", (e) => { const b = e.target.closest("button[data-i]"); if (b) fim(botoes[+b.dataset.i].valor); else if (e.target === f) fim(null); });
      doc.addEventListener("keydown", tecla, true);
      doc.body.appendChild(f); (f.querySelector("button.pri") || f.querySelector("button")).focus();
    });
  }
  const avisar = (t) => { if (opcoes && typeof opcoes.aviso === "function") opcoes.aviso(t); };
  function atualizarBotao() {
    if (!botao) return;
    botao.dataset.ditado = prefs.ligado ? "ligado" : "desligado";
    botao.title = !SRc() ? "Este navegador não oferece ditado. Para mandar voz, grave um áudio."
      : prefs.ligado ? "Ditado ligado: toque para falar. Toque e segure (ou botão direito) para as opções."
      : "Ditado desligado (privacidade). Toque para ver como ligar.";
    botao.setAttribute("aria-label", botao.title);
  }

  async function aoTocar() {
    if (rec) { rec.stop(); return; }
    if (doc.getElementById("ditado-janela")) return;
    let d = decidir({ ligado: prefs.ligado, temSR: !!SRc(), local: prefs.ligado ? await statusLocal() : "desconhecido", consentimento: consentAtual() });
    if (d.acao === "indisponivel") return avisar("Este navegador não oferece ditado. Para mandar voz, grave um áudio.");
    if (d.acao === "perguntar_ligar") {
      const v = await perguntar("Ligar o ditado?", `<p>O ditado transforma a sua fala em texto na caixa da conversa. Ele vem <b>desligado</b> para proteger a sua privacidade.</p>
        <p>Quando o aparelho reconhece a voz sozinho, nada sai dele. Se o navegador precisar mandar a voz para um serviço externo, você será avisado <b>antes</b> e poderá recusar.</p>
        <small>Para mandar a voz como está, sem virar texto, use “Gravar áudio”: é outra função e não muda.</small>`,
        [{ rotulo: "Agora não", valor: null }, { rotulo: "Ligar o ditado", valor: "ligar", pri: true }]);
      if (v !== "ligar") return;
      prefs.ligado = true; gravarPreferencias(raiz.localStorage, prefs); atualizarBotao();
      d = decidir({ ligado: true, temSR: true, local: await statusLocal(), consentimento: consentAtual() });
    }
    if (d.acao === "aguardar_download") return avisar("O pacote de voz em português está sendo baixado pelo navegador. Tente de novo em instantes.");
    if (d.acao === "perguntar_baixar") {
      const v = await perguntar("Ditado no próprio aparelho", `<p>Este navegador consegue reconhecer a voz <b>sem mandar nada para fora</b>, mas precisa baixar o pacote de português uma vez.</p>`,
        [{ rotulo: "Agora não", valor: null }, { rotulo: "Usar o serviço externo", valor: "externo" }, { rotulo: "Baixar e ditar no aparelho", valor: "baixar", pri: true }]);
      if (v === "baixar") {
        let okInst = false; try { okInst = await SRc().install({ langs: [LINGUA], processLocally: true }); } catch (_) {}
        if (okInst) return iniciar(true);
        avisar("Não deu para baixar o pacote de voz agora.");
        d = { acao: "pedir_consentimento" };
      } else if (v === "externo") d = consentimentoValido(consentAtual()) ? { acao: "ditar", local: false } : { acao: "pedir_consentimento" };
      else return;
    }
    if (d.acao === "pedir_consentimento") {
      const ok = await pedirConsentimento(); if (!ok) return;
      return iniciar(false);
    }
    if (d.acao === "ditar") return iniciar(d.local);
  }
  async function pedirConsentimento() {
    const serv = servicoExterno(raiz.navigator.userAgent);
    const v = await perguntar("Atenção: a sua voz pode sair do aparelho", `<p class="dit-alerta">Neste navegador o ditado pode enviar a sua voz para o serviço de <b>${esc(serv)}</b> para virar texto. O Solutions não recebe nem guarda esse áudio.</p>
      <p>Não dite dados sensíveis (senhas, CPF, dados de saúde ou de clientes). Você pode retirar a autorização nas opções do microfone.</p>`,
      [{ rotulo: "Não usar", valor: null }, { rotulo: "Só desta vez", valor: "sessao" }, { rotulo: "Sempre neste aparelho", valor: "sempre", pri: true }]);
    if (!v) { avisar("Ditado não usado. Nada foi enviado."); return false; }
    const c = novoConsentimento(v);
    if (v === "sempre") { prefs.consentimento = c; gravarPreferencias(raiz.localStorage, prefs); } else consentSessao = c;
    return true;
  }
  function iniciar(local) {
    const SR = SRc(), campo = opcoes.campo(); if (!SR || !campo) return;
    const r = new SR(); r.lang = LINGUA; r.interimResults = true; r.continuous = true;
    r.processLocally = !!local;                       // local: nada sai do aparelho; externo: só com consentimento (acima)
    const base = campo.value ? campo.value + " " : "";
    r.onresult = (e) => { let t = ""; for (const x of e.results) t += x[0].transcript; campo.value = base + t; if (typeof campo.oninput === "function") campo.oninput(); };
    r.onerror = async (e) => {
      if (local && (e.error === "service-not-allowed" || e.error === "language-not-supported")) {
        // o local falhou: não cai para o externo sozinho; pergunta
        rec = null; botao.classList.remove("grav");
        if (consentimentoValido(consentAtual()) || await pedirConsentimento()) iniciar(false);
        return;
      }
      avisar("Microfone: " + (e.error === "not-allowed" ? "permita o uso do microfone no navegador." : e.error));
    };
    r.onend = () => { if (rec === r) { botao.classList.remove("grav"); rec = null; } };
    rec = r; r.start(); botao.classList.add("grav"); botao.dataset.processamento = local ? "local" : "externo";
    avisar(local ? "Pode falar (ditado no próprio aparelho). Toque de novo para parar." : "Pode falar (ditado pelo serviço do navegador, autorizado por você). Toque de novo para parar.");
  }
  async function configurar() {
    if (doc.getElementById("ditado-janela")) return;   // já há uma janela do ditado aberta
    const c = prefs.consentimento;
    const v = await perguntar("Opções do ditado", `<p>Ditado: <b>${prefs.ligado ? "ligado" : "desligado"}</b>. Processamento externo: <b>${c ? "autorizado sempre neste aparelho" : consentSessao ? "autorizado só nesta sessão" : "não autorizado"}</b>.</p>
      <small>A gravação de áudio não depende do ditado.</small>`,
      [{ rotulo: "Fechar", valor: null }, ...(c || consentSessao ? [{ rotulo: "Retirar autorização externa", valor: "revogar" }] : []), prefs.ligado ? { rotulo: "Desligar o ditado", valor: "desligar", pri: true } : { rotulo: "Ligar o ditado", valor: "ligar", pri: true }]);
    if (v === "revogar") { prefs.consentimento = null; consentSessao = null; }
    if (v === "desligar") { prefs.ligado = false; prefs.consentimento = null; consentSessao = null; if (rec) rec.stop(); }
    if (v === "ligar") prefs.ligado = true;
    if (v) { gravarPreferencias(raiz.localStorage, prefs); atualizarBotao(); avisar(v === "revogar" ? "Autorização externa retirada." : v === "desligar" ? "Ditado desligado." : "Ditado ligado."); }
  }
  // liga o botão de microfone do Estúdio a este ditado
  function ligar(b, o) {
    botao = b; opcoes = o || {}; if (!botao) return;
    prefs = lerPreferencias(raiz.localStorage); atualizarBotao();
    botao.disabled = !SRc();
    // toque e segure (tablet, tela touch do Dell): as opções abrem DEPOIS do clique que o navegador gera ao soltar
    // (senão esse clique cai na janela recém-aberta e a fecha); se o navegador não gerar clique, abrem logo em seguida.
    let inicioToque = 0, opcoesPendentes = null;
    const abrirOpcoes = () => { clearTimeout(opcoesPendentes); opcoesPendentes = null; configurar(); };
    botao.onclick = (e) => { e.preventDefault(); if (opcoesPendentes) return abrirOpcoes(); aoTocar(); };
    botao.oncontextmenu = (e) => { e.preventDefault(); if (inicioToque) return; if (SRc()) configurar(); };
    botao.addEventListener("pointerdown", (e) => { inicioToque = e.pointerType !== "mouse" ? Date.now() : 0; });
    botao.addEventListener("pointerup", () => {
      if (inicioToque && Date.now() - inicioToque >= 650 && SRc()) { clearTimeout(opcoesPendentes); opcoesPendentes = setTimeout(abrirOpcoes, 350); }
      inicioToque = 0;
    });
    botao.addEventListener("pointercancel", () => { inicioToque = 0; });
  }

  raiz.DitadoPrivado = { ...nucleo, ligar, configurar, get estado() { return { ...prefs, sessao: !!consentSessao, gravando: !!rec, processamento: botao && botao.dataset.processamento || null }; } };
})(typeof window !== "undefined" ? window : globalThis);
