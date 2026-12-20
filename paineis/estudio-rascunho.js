// Solutions Estúdio · F-1 (SOL v13, parecer do D5 80c063d): o que vem das ferramentas do D6 vira RASCUNHO, não "pedido enviado".
// Antes (v12) a mensagem do D6 e o pedido da captura apareciam na conversa como PEDIDO, sem serem gravados nem enviados.
// Agora o texto vai para a caixa de texto do Estúdio e as imagens e áudios entram como anexos pendentes. Quem envia é o
// botão "Enviar" do próprio Estúdio, pelo canal que já existe (nenhum canal novo; o do D4/D8 não é duplicado).
// O rascunho fica guardado no aparelho (por usuário e projeto) até o Motor confirmar o recebimento do pedido; se o envio
// falhar ou a página recarregar, ele volta para a caixa de texto. Sair apaga (I-1).
// Precisa ser carregado ANTES das pontes do D6 (ele atende a mensagem primeiro e ela não chega a virar bolha).
(function () {
  "use strict";
  const PREFIXO = "sol_rascunho_v1:";
  const ler = (f, d) => { try { return f(); } catch (_) { return d; } };
  const vis = () => window.SOL_VISUAL || {};
  const dono = () => ler(() => (vis().modo === "estudio" ? (vis().pessoa && vis().pessoa.id) || null : vis().modo === "demonstracao" ? "demonstracao" : null), null);
  const projeto = () => ler(() => vis().projeto, null);
  const chave = (u, p) => PREFIXO + u + ":" + p;
  const lerR = (k) => ler(() => JSON.parse(localStorage.getItem(k) || "null"), null);
  const aviso = (t, ms) => { if (typeof window.aviso === "function") window.aviso(t, ms || 7000); };
  const quadros = () => [window.D6NoEstudio && window.D6NoEstudio.quadro, window.CapturaNoEstudio && window.CapturaNoEstudio.quadro].filter(Boolean);
  const daFerramenta = (e) => quadros().some((f) => ler(() => f.contentWindow === e.source, false)) && e.origin === location.origin;

  // ---- 1) mensagem do D6 / pedido da captura → rascunho (a ponte do D6 não chega a mostrar "PEDIDO") ----
  window.addEventListener("message", (e) => {
    const m = e.data || {};
    const doD6 = m.origem === "sol-d6" && m.tipo === "mensagem", daCap = m.origem === "sol-d6-captura" && m.tipo === "pedido";
    if (!(doD6 || daCap) || !daFerramenta(e)) return;
    e.stopImmediatePropagation();
    const d = m.dados || {}, anexos = [];
    if (doD6) {
      if (d.imagem) anexos.push({ nome: "imagem-marcada" + (d.rotulo ? "-" + String(d.rotulo).replace(/[^\w.-]+/g, "_") : "") + ".png", dados: d.imagem });
      if (d.audio) anexos.push({ nome: "audio-marcacao.webm", dados: d.audio });
    } else for (const a of d.anexos || []) if (a && a.dados) anexos.push({ nome: a.nome || (a.tipo === "audio" ? "audio.webm" : "captura.png"), dados: a.dados });
    const origem = doD6 ? "Marcar alterações" : "Navegar e capturar";
    const texto = (d.texto || "").trim();
    novoRascunho({ texto, anexos, origem });
    document.dispatchEvent(new CustomEvent(doD6 ? "d6:rascunho" : "captura:rascunho", { detail: d }));   // aviso para quem quiser ouvir (sem enviar nada)
  }, true);

  // ---- 1b) etapa 6 do D6 (SOL v14): logo depois da mensagem/pedido chega o pacote "anexos" (sol.anexos-d6/1) com a
  // original, o recorte, a marcada, o áudio e o texto inteiro, com SHA-256 dos bytes. O rascunho troca os anexos que
  // tinha (só marcada e áudio) pelos do pacote, depois de conferir cada byte. Não para o evento: as pontes do D6 seguem
  // entregando "d6:anexos" / "captura:anexos" a quem ouvir (encaixe do D8), sem nada duplicado aqui.
  window.addEventListener("message", (e) => {
    const m = e.data || {};
    if (!(m.tipo === "anexos" && (m.origem === "sol-d6" || m.origem === "sol-d6-captura")) || !daFerramenta(e)) return;
    receberPacote(m.origem === "sol-d6" ? "Marcar alterações" : "Navegar e capturar", m.dados);
  }, true);
  async function receberPacote(origem, pk) {
    const I = window.IntegridadeAnexosD6, u = dono(), p = projeto(); if (!I || !pk || !u || !p) return;
    const k = chave(u, p), r = lerR(k); if (!r || !r.itens) return;
    const item = [...r.itens].reverse().find((i) => i.origem === origem && !i.pacote && Date.now() - Date.parse(i.em) < 60000);
    if (!item) return;
    const c = await I.conferirPacote(pk).catch(() => ({ ok: false }));
    if (!c.ok) return aviso("Os anexos da ferramenta não conferiram (SHA-256). O rascunho ficou com os que já tinha; confira antes de enviar.", 10000);
    const antigos = (item.anexos || []).map((a) => a.nome);
    const novos = (pk.anexos || []).map((a) => ({ nome: a.nome, dados: a.dados, tipo: a.tipo, sha256: a.sha256 }));
    item.anexos = novos; item.pacote = { formato: pk.formato, completo: pk.completo !== false, preservados: (pk.preservados || []).length };
    ler(() => { E.pendentes = E.pendentes.filter((x) => !(x.origem === "d6" && antigos.includes(x.f.name))); if (typeof desenharPendentes === "function") desenharPendentes(); }, null);
    gravar(k, r); colocar(item);
    if (pk.completo === false) aviso("Alguns arquivos não puderam seguir e ficaram guardados na ferramenta: " + I.resumoAvisos(pk), 12000);
  }

  function novoRascunho(r) {
    const u = dono(), p = projeto();
    if (!u || !p) return aviso("Abra um projeto para levar a marcação para a conversa.");
    const k = chave(u, p), atual = lerR(k) || { itens: [] };
    const item = { id: Date.now().toString(36), em: new Date().toISOString(), origem: r.origem, texto: r.texto, anexos: r.anexos, noCompositor: true };
    atual.itens.push(item);
    gravar(k, atual);
    colocar(item);
    aviso(`Rascunho de "${r.origem}" na caixa de texto, com ${r.anexos.length} anexo(s). Ainda NÃO foi enviado: confira e toque em Enviar.`, 9000);
  }
  function gravar(k, v) {
    try { localStorage.setItem(k, JSON.stringify(v)); return true; }
    catch (_) {   // imagem ou áudio grande demais para o aparelho: guarda só o texto (os anexos continuam na caixa até sair da página)
      try { localStorage.setItem(k, JSON.stringify({ itens: v.itens.map((i) => ({ ...i, anexos: [], anexosNaoGuardados: (i.anexos || []).length })) })); aviso("Os anexos do rascunho são grandes demais para guardar no aparelho: só o texto fica guardado.", 8000); } catch (__) {}
      return false;
    }
  }
  function paraArquivo(a) {
    const m = /^data:([^;,]+)?(;base64)?,(.*)$/s.exec(a.dados || ""); if (!m) return null;
    const tipo = a.tipo || m[1] || "application/octet-stream", bin = m[2] ? atob(m[3]) : decodeURIComponent(m[3]);
    const u8 = new Uint8Array(bin.length); for (let i = 0; i < bin.length; i++) u8[i] = bin.charCodeAt(i);
    return new File([u8], a.nome, { type: tipo });
  }
  function colocar(item) {
    const t = document.getElementById("txt");
    if (t && item.texto && !t.value.includes(item.texto)) { t.value = t.value.trim() ? t.value.replace(/\s+$/, "") + "\n\n" + item.texto : item.texto; if (typeof t.oninput === "function") t.oninput(); }
    const ja = ler(() => E.pendentes.map((x) => x.f.name), []);   // não repete anexo que já está na caixa
    const fs = (item.anexos || []).filter((a) => !ja.includes(a.nome)).map(paraArquivo).filter(Boolean);
    if (fs.length && typeof window.anexar === "function") window.anexar(fs, "d6");
  }

  // ---- 2) confirmação efetiva: só quando o Motor aceita o pedido (resposta OK do estudio-motor, acao "pedido") ----
  const fetchOriginal = window.fetch.bind(window);
  let emEnvio = 0;   // pedidos ao Motor em andamento
  window.fetch = function (url, opc) {
    const ehPedido = ler(() => /\/functions\/v1\/estudio-motor/.test(String(url && url.url ? url.url : url)) && /"acao"\s*:\s*"pedido"/.test(String((opc && opc.body) || "")), false);
    const pr = fetchOriginal(url, opc);
    if (ehPedido) {
      const u = dono(), p = projeto(), k = u && p ? chave(u, p) : null;
      emEnvio++;
      const fim = () => { emEnvio = Math.max(0, emEnvio - 1); };
      pr.then((r) => { fim(); if (k && r.ok) confirmar(k); else if (k) falhou(k); }, () => { fim(); if (k) falhou(k); });
    }
    return pr;
  };
  function confirmar(k) {
    const r = lerR(k); if (!r) return;
    const resto = r.itens.filter((i) => !i.noCompositor);
    if (resto.length) gravar(k, { itens: resto }); else localStorage.removeItem(k);
  }
  function falhou(k) {
    // o Estúdio já esvaziou a caixa de texto ao tentar; o rascunho volta para ela
    setTimeout(() => { const r = lerR(k); if (r) { r.itens.filter((i) => i.noCompositor).forEach(colocar); aviso("O pedido não foi enviado. O rascunho voltou para a caixa de texto.", 9000); } }, 300);
  }
  // modo demonstração: não há Motor; "Enviar" mostra a demonstração e o rascunho deixa de ser pendente
  document.addEventListener("click", (e) => {
    if (vis().modo !== "demonstracao" || !e.target.closest || !e.target.closest("#btEnv")) return;
    const u = dono(), p = projeto(); if (u && p) localStorage.removeItem(chave(u, p));
  }, true);

  // ---- 3) rascunho pendente volta para a caixa de texto (recarregar, entrar de novo, voltar ao projeto) ----
  // D-3 (SOL v14): a conversa redesenhada (por exemplo, tocar de novo no mesmo projeto) cria outra caixa de texto;
  // o rascunho volta para ela também, sem repetir o aviso. Durante um envio ao Motor não volta (a caixa foi esvaziada de propósito).
  let ultimo = "", ultimaCaixa = null;
  function restaurar() {
    const u = dono(), p = projeto(); if (!u || !p) { ultimo = ""; return; }
    const t = document.getElementById("txt"); if (!t) return;
    const k = chave(u, p), mesmaChave = k === ultimo;
    if (mesmaChave && t === ultimaCaixa) return;
    if (emEnvio) return;
    ultimo = k; ultimaCaixa = t;
    const r = lerR(k); if (!r || !r.itens || !r.itens.length) return;
    r.itens.forEach((i) => { i.noCompositor = true; colocar(i); }); gravar(k, r);
    if (mesmaChave) return;
    aviso(`Rascunho pendente de ${r.itens.length === 1 ? r.itens[0].origem : r.itens.length + " envios das ferramentas"} de volta na caixa de texto. Ainda não foi enviado.`, 9000);
  }
  let ag = 0;
  const vigiar = () => { if (!ag) ag = requestAnimationFrame(() => { ag = 0; restaurar(); }); };
  const ligar = () => new MutationObserver(vigiar).observe(document.body, { childList: true, subtree: true });
  if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", ligar); else ligar();

  // Sair: se houver rascunho que não foi enviado, o primeiro toque em Sair avisa (o segundo sai e apaga, I-1)
  let avisouEm = 0;
  function segurarSaida() {
    const u = dono(), p = projeto(); if (!u || !p) return false;
    const r = lerR(chave(u, p)); if (!r || !r.itens || !r.itens.length) return false;
    if (Date.now() - avisouEm < 15000) return false;
    avisouEm = Date.now();
    aviso("Há um rascunho que ainda não foi enviado. Envie-o, ou toque em Sair de novo: ao sair ele é apagado deste aparelho.", 12000);
    return true;
  }
  window.EstudioRascunho = { segurarSaida, restaurar, chave, pendentes: () => { const u = dono(), p = projeto(); return u && p ? lerR(chave(u, p)) : null; } };
})();
