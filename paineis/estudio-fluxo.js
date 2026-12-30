/* Fluxo das mensagens na conversa (D4, 30/12/2026): quem enviou, quem recebeu, dia e hora. Pedido do Renato, 30/12, 09h07 e 09h09.
 *
 * Entre as mensagens da conversa com a Joana, uma linha discreta por passo:
 *     Enviada por Joana para D1 · 29/12 às 19:35      Recebida por D1 · 29/12 às 19:36
 * Só o fluxo: o conteúdo das mensagens NÃO aparece (decisão dele) e nenhum texto de ordem é posto na página.
 * Tocar numa linha abre os detalhes dela (Renato, 30/12, 09h29 e 09h30): ordem, tarefa, situação e horários. Fechada, a tela é a aprovada.
 *
 * Fonte: os registros que a Central já grava (pts_hml.ordem_atividade), pela rota que as telas da Central e do Acompanhamento já usam
 * (GET /pts/v1/painel/central, com o login da pessoa). A rota da conversa (D4) só diz quais tarefas são desta conversa. Nada é
 * deduzido nem escrito daqui: sem registro, sem linha. A hora é a do registro na Central, sempre no horário da Bahia.
 * HISTÓRICO: a Central só devolve as 200 ordens mais novas. As antigas desta conversa vêm em `fluxo`, na primeira leitura da própria conversa
 * (solutions-tests, homologacao/od016/fluxo-historico-20261230). Sem essa peça no banco, a tela funciona só com a Central.
 * RECADO de um desenvolvedor para outro (equipe, ainda não instalada): com a lista 'recados' na rota da conversa, sai o envio e quem recebeu;
 * "recebido" = abriu a ordem que leva o recado, não prova que leu. Sem a lista, sai só o envio, lido do registro da Central.
 *
 * Só leitura. Desligar: tirar a linha deste script do index.html, ou EstudioFluxo.desligar() na hora.
 */
(function () {
  "use strict";
  if (window.EstudioFluxo) return;
  const VERSAO = "1.2.0", INTERVALO_MS = 30000, DIAS = 30, MOSTRAR = 6, LOTE = 6, RELER = 3;
  const g = (f, p) => { try { return f(); } catch (_) { return p; } };
  const fio = () => document.getElementById("fio");
  const ligado = () => !parado && g(() => !demo && !!sessao.access_token && joanaAqui(), false);
  const projeto = () => g(() => E.projeto.id, null);
  const pessoa = () => g(() => sessao.user.id || sessao.user.email, "");
  const rota = () => FUNC.replace(/\/$/, "") + "/" + ((document.querySelector("script[data-rota]") || {}).dataset?.rota || "estudio-joana") + "/estudio/v1/pedidos";

  /* ---------- registros → linhas (puro) ---------- */
  /** nome curto de quem envia ou recebe; id desconhecido aparece como está, para não atribuir a outro */
  function nome(id) {
    const s = String(id || "").trim(), m = /^(?:desenvolvedor-|dev|d)([1-8])(?:-|$)/i.exec(s);
    if (m) return "D" + m[1];
    if (/^joana/i.test(s)) return "Joana";
    if (/^renato/i.test(s)) return "Renato";
    return s === "central" ? "Central" : s || "não informado";
  }
  /** cada passo: { id, em, partes: [texto, nome, texto, nome…], tom } */
  function passos(o, semRecado) {
    if (!o || o.tipo === "controle") return [];   // reabrir e cancelar já aparecem como passo da ordem a que se referem
    const para = nome(o.para), de = nome(o.emissor_ord), l = [];
    (o.atividade || []).forEach((a, i) => {
      if (!Number.isFinite(Date.parse(a.em))) return;
      const por = nome(a.por), põe = (partes, tom = "", x = "") => l.push({ id: o.codigo + "#" + i + x, em: a.em, tarefa: o.tarefa, ordem: o, passo: i, partes, tom });
      if (a.fase === "emitida") põe(["Enviada por ", de, " para ", para], "envio");
      else if (a.fase === "recebida") põe(["Recebida por ", para], "recebida");
      else if (a.fase === "retomada") põe(["Enviada de novo por ", por, " para ", para], "envio");
      else if (a.fase === "acionamento_falhou") põe(["Não chegou a ", para, ": o canal falhou"], "problema");
      else if (a.fase === "cancelada") põe(["Cancelada por ", por, " (era para ", para, ")"], "problema");
      else if (a.fase === "impedimento" && por === "Central") põe(["Parada na ", "Central", " (era para ", para, ")"], "problema");
      else if (a.fase === "impedimento") põe(["Enviada por ", para, " para ", de, ": não conseguiu seguir"], "problema");
      else if (a.fase === "conclusao") põe(["Enviada por ", para, " para ", de], "envio");
      if (!semRecado && (a.fase === "conclusao" || a.fase === "impedimento") && por !== "Central")
        (a.recados || [...String(a.detalhe || "").matchAll(/^[ \t*-]*RECADO:[ \t]*para=(D[1-8]|todos)\b/gim)].map((m) => m[1])).forEach((d, n) =>
          põe(["Recado enviado por ", para, " para ", /^todos$/i.test(d) ? "todos" : String(d).toUpperCase()], "envio", "r" + n));
    });
    return l;
  }
  /** a lista da rota: envio e recebimentos de cada recado; sem recebimento, sem linha */
  function passosDoRecado(x, prot, acha) {
    const id = x.ordem + "#rec" + x.atividade + "." + x.linha, para = /^todos$/i.test(x.para) ? "todos" : nome(x.para), l = [];
    const põe = (em, partes, tom, y, cod) => {   // os detalhes são os da ordem em que o recado saiu, ou em que chegou
      const o = acha(cod) || { codigo: cod || "não informada", tarefa: "não informada" }, t = Date.parse(em); if (!Number.isFinite(t)) return;
      l.push({ id: id + y, em, prot, partes, tom, ordem: o, passo: (o.atividade || []).findIndex((a) => Date.parse(a.em) === t) });
    };
    põe(x.enviado_em, ["Recado enviado por ", nome(x.de), " para ", para], "envio", "", x.ordem);
    (x.recebimentos || []).forEach((q, i) => põe(q.em, q.destinatario === false ? ["Recado de ", nome(x.de), " recebido por ", nome(q.por), ", só para juntar as partes"] : ["Recado de ", nome(x.de), " recebido por ", nome(q.por)], "recebida", "r" + i, q.ordem));
    return l;
  }
  const SITUACAO = { pendente: "Aguardando", acionada: "Acionada", recebida: "Recebida", em_execucao: "Em execução", impedida: "Parada: não conseguiu seguir", concluida: "Concluída", cancelada: "Cancelada" };
  const FASE = { emitida: "Enviada", acionamento: "Acionada", acionamento_falhou: "O canal falhou", recebida: "Recebida", sessao_iniciada: "Começou", execucao: "Em execução", impedimento: "Parou", retomada: "Enviada de novo", conclusao: "Concluída", cancelada: "Cancelada" };
  /** o que abre ao tocar: lista FECHADA de campos; o texto da ordem e o detalhe dos registros não entram */
  function detalhes(x) {
    const o = x.ordem;
    return { ordem: o.codigo, tarefa: o.tarefa, situacao: SITUACAO[o.estado] || o.estado || "não informada",
      horarios: (o.atividade || []).map((a, i) => ({ fase: FASE[a.fase] || a.fase, em: a.em, este: i === x.passo })).filter((h) => Number.isFinite(Date.parse(h.em))) };
  }
  const quando = (t) => {
    const p = Object.fromEntries(new Intl.DateTimeFormat("pt-BR", { timeZone: "America/Bahia", day: "2-digit", month: "2-digit", hour: "2-digit", minute: "2-digit", hourCycle: "h23" })
      .formatToParts(new Date(t)).map((x) => [x.type, x.value]));
    return `${p.day}/${p.month} às ${p.hour}:${p.minute}`;
  };

  /* ---------- leitura ---------- */
  let parado = false, dono = null, ocupado = false, denovo = false, linhas = [], falhas = 0, lidaEm = null, faltam = true;
  const cadeias = new Map(), tarefas = new Map(), alheias = new Map(), abertos = new Set(), abertas = new Set();
  const recados = new Map(); let vistos = "";   // protocolo → lista da rota (só existe com a equipe instalada); passos da Central na última leitura
  const historico = new Map(), vistas = new Map();   // ordens desta conversa: as do banco da conversa e as que a Central já mostrou (saem da lista dela, não daqui)
  function zerar(quem) { dono = quem; faltam = true; recados.clear(); vistos = ""; historico.clear(); vistas.clear(); abertas.clear(); cadeias.clear(); tarefas.clear(); alheias.clear(); abertos.clear(); linhas = []; falhas = 0; lidaEm = null; }

  /** quais tarefas são desta conversa: só os protocolos da própria pessoa, lidos do ponto em que a leitura parou */
  async function lerConversa(vale, so) {
    const get = async (c) => {
      const r = await fetch(rota() + c, { headers: { apikey: CONFIG.anon, Authorization: "Bearer " + sessao.access_token } });
      if (!r.ok) throw new Error("a rota da Joana respondeu " + r.status);
      return r.json();
    };
    const prots = so || ((await get("?projeto=" + encodeURIComponent(projeto()))).pedidos || []).map((x) => x.protocolo);
    let falta = false;
    for (let i = 0; i < prots.length && vale(); i += LOTE) await Promise.all(prots.slice(i, i + LOTE).map(async (p) => {
      const d = await get("/" + encodeURIComponent(p) + "?desde=" + (so ? 0 : cadeias.get(p) || 0)); if (!vale()) return;   // `so`: reler os recados, que só vêm na leitura desde o começo
      if (Array.isArray(d && d.recados)) recados.set(p, d.recados);
      const sem = !!d && d.fluxo === null && !cadeias.has(p); if (sem) falta = true;   // o banco não conseguiu montar o histórico desta: tenta de novo na próxima
      for (const o of (d && d.fluxo) || []) if (o && o.codigo && o.tarefa) { historico.set(o.codigo, o); tarefas.set(o.tarefa, p); }
      for (const e of (d && d.eventos) || []) { if (!sem) cadeias.set(p, Math.max(cadeias.get(p) || 0, Number(e.seq) || 0)); if (e.tarefa) tarefas.set(e.tarefa, p); }
    }));
    if (!so) faltam = falta;
  }
  function juntar() {
    const ordens = [...new Map([...historico, ...vistas]).values()].filter((o) => tarefas.has(o.tarefa));
    const daLista = new Set([...recados.values()].flat().map((x) => x.ordem)), acha = (c) => ordens.find((o) => o.codigo === c);   // ordem fora da lista: o envio segue lido do registro da Central
    linhas = [...ordens.flatMap((o) => passos(o, daLista.has(o.codigo))), ...[...recados].flatMap(([p, l]) => l.flatMap((x) => passosDoRecado(x, p, acha)))]
      .sort((a, b) => Date.parse(a.em) - Date.parse(b.em) || (a.ordem && a.ordem === b.ordem ? a.passo - b.passo : a.id < b.id ? -1 : 1));
  }
  async function atualizar() {
    const p = projeto(); if (!ligado() || !p) return;
    if (ocupado) { denovo = true; return; }
    const quem = pessoa() + "|" + p, vale = () => !parado && dono === quem && pessoa() + "|" + projeto() === quem;
    if (dono !== quem) zerar(quem);
    ocupado = true;
    try {
      if (faltam) { await lerConversa(vale); if (!vale()) return; juntar(); }   // primeira leitura: o histórico inteiro desta conversa
      const r = await pts("/pts/v1/painel/central?dias=" + DIAS);
      if (!vale()) return;
      if (r.status !== 200 || !Array.isArray(r.j && r.j.ordens)) throw new Error("a Central respondeu " + r.status);
      const ordens = r.j.ordens;
      // a conversa só é relida quando a Central mostra tarefa que ela ainda não conhece (no máximo RELER vezes por tarefa de outra conversa)
      const novas = [...new Set(ordens.map((o) => o.tarefa).filter((t) => t && !tarefas.has(t) && (alheias.get(t) || 0) < RELER))];
      if (novas.length) {
        await lerConversa(vale); if (!vale()) return;
        for (const t of novas) if (!tarefas.has(t)) alheias.set(t, (alheias.get(t) || 0) + 1);
      }
      for (const o of ordens) if (o.codigo && tarefas.has(o.tarefa)) vistas.set(o.codigo, o);
      // o recebimento de um recado nasce junto com um passo novo na Central: só então as conversas com recados são relidas
      const agora = [...vistas.values()].map((o) => o.codigo + (o.atividade || []).length).join();
      if (agora !== vistos && recados.size) { juntar(); await lerConversa(vale, [...recados.keys()]); if (!vale()) return; }
      vistos = agora;
      juntar(); if (faltam) throw new Error("o histórico desta conversa não veio inteiro");
      falhas = 0; lidaEm = new Date().toISOString();
    } catch (_) { if (vale()) falhas++; }
    finally {
      ocupado = false;
      if (vale()) desenhar();
      if (denovo) { denovo = false; atualizar(); }
    }
  }

  /* ---------- desenho ---------- */
  /** hora de cada mensagem da conversa: a da pessoa está na bolha; a da Joana, na lista do estudio-joana.js */
  function mensagens(f) {
    const dela = new Map((g(() => EstudioJoana.mensagens(), []) || []).map((m) => [m.id, m.em]));
    return [...f.children].map((el) => [el, Date.parse(el.dataset.em || dela.get(el.dataset.joanaId) || "")]).filter(([el, t]) => el.classList.contains("m") && Number.isFinite(t));
  }
  function bloco(chave, lista) {
    const d = document.createElement("div"); d.className = "ef-bloco"; d.dataset.ef = chave;
    const visiveis = abertos.has(chave) ? lista : lista.slice(-MOSTRAR), resto = lista.length - visiveis.length;
    if (resto > 0) {
      const b = document.createElement("button"); b.type = "button"; b.className = "ef-mais"; b.textContent = resto === 1 ? "Ver 1 passo anterior" : `Ver ${resto} passos anteriores`;
      b.onclick = () => { abertos.add(chave); desenhar(); }; d.append(b);
    }
    const ul = document.createElement("ul"), el = (tag, txt, cls) => { const e = document.createElement(tag); if (txt != null) e.textContent = txt; if (cls) e.className = cls; return e; };
    for (const x of visiveis) {
      const li = document.createElement("li"); li.className = "ef-linha" + (x.tom ? " ef-" + x.tom : ""); li.dataset.efId = x.id;
      const bt = el("button", null, "ef-abrir"), aberta = abertas.has(x.id); bt.type = "button"; bt.setAttribute("aria-expanded", aberta);
      bt.onclick = () => {
        const y = bt.getBoundingClientRect().top; if (!abertas.delete(x.id)) abertas.add(x.id); desenhar();
        const l = [...document.querySelectorAll("#fio .ef-linha")].find((z) => z.dataset.efId === x.id), b = l && l.querySelector(".ef-abrir"), m = document.getElementById("msgs"); if (!b) return;
        b.focus({ preventScroll: true }); if (m) m.scrollTop += b.getBoundingClientRect().top - y;   // a linha tocada fica onde estava
        l.scrollIntoView({ block: "nearest" });
      };
      const s = document.createElement("span");
      x.partes.forEach((t, i) => { if (i % 2) { const b = document.createElement("b"); b.textContent = t; s.append(b); } else s.append(t); });
      const h = document.createElement("time"); h.dateTime = x.em; h.textContent = quando(x.em);
      bt.append(s, h); li.append(bt); ul.append(li);
      if (aberta) {
        const d = detalhes(x), dl = el("dl", null, "ef-det"), hs = el("dd"), ol = el("ol");
        for (const [t, v] of [["Ordem", d.ordem], ["Tarefa", d.tarefa], ["Situação", d.situacao]]) dl.append(el("dt", t), el("dd", v));
        for (const z of d.horarios) { const i = el("li", null, z.este ? "ef-este" : ""), t = el("time", quando(z.em)); t.dateTime = z.em; if (z.este) i.setAttribute("aria-current", "step"); i.append(el("span", z.fase), t); ol.append(i); }
        hs.append(ol); dl.append(el("dt", "Horários"), hs); li.append(dl);
      }
    }
    d.append(ul); return d;
  }
  let desenhando = false;
  function desenhar() {
    const f = fio(); if (!f || desenhando) return;
    desenhando = true;
    try {
      const m = document.getElementById("msgs"), topo = m && m.getBoundingClientRect().top, fim = m && m.scrollHeight - m.scrollTop - m.clientHeight < 80;
      const ref = !m || fim ? null : [...f.children].find((x) => { const r = x.getBoundingClientRect(); return r.height && r.bottom > topo && !x.classList.contains("ef-bloco"); }), y = ref && ref.getBoundingClientRect().top;
      const fechadas = g(() => fechadasJoana, new Set());   // "+ Nova": a conversa deixada para trás leva o fluxo dela junto
      const ms = mensagens(f), grupos = new Map();
      if (ligado() && dono === pessoa() + "|" + projeto()) for (const x of linhas) {
        if (fechadas.has(x.prot || tarefas.get(x.tarefa))) continue;
        let a = null; const t = Date.parse(x.em); for (const [el, em] of ms) if (em <= t) a = el;
        if (!a) continue;   // a conversa ainda não foi desenhada (ou é anterior a tudo que está na tela)
        if (!grupos.has(a)) grupos.set(a, []);
        grupos.get(a).push(x);
      }
      const ficam = new Set(); let mudou = false;
      for (const [a, lista] of grupos) {
        const chave = a.dataset.minhaId || a.dataset.joanaId || a.dataset.protocolo || "inicio", marca = lista.map((x) => x.id + (abertas.has(x.id) ? JSON.stringify(detalhes(x)) : "")).join() + abertos.has(chave);
        const depois = a.nextElementSibling?.classList.contains("registro-joana") ? a.nextElementSibling : a;
        let b = [...f.children].find((x) => x.dataset.ef === chave && !ficam.has(x));
        if (b && b.marca !== marca) { const n = bloco(chave, lista); b.replaceWith(n); b = n; mudou = true; }
        else if (!b) { b = bloco(chave, lista); mudou = true; }
        b.marca = marca;
        if (depois.nextElementSibling !== b) { depois.after(b); mudou = true; }
        ficam.add(b);
      }
      for (const b of f.querySelectorAll(":scope > .ef-bloco")) if (!ficam.has(b)) { b.remove(); mudou = true; }
      avisar(f);
      if (mudou && m) { if (fim) m.scrollTop = m.scrollHeight; else if (ref) m.scrollTop += ref.getBoundingClientRect().top - y; }
    } finally { desenhando = false; }
  }
  /** duas leituras seguidas sem resposta: diz, em vez de parecer que nada aconteceu */
  function avisar(f) {
    let d = f.querySelector(":scope > .ef-falha");
    if (falhas < 2 || !ligado()) { d?.remove(); return; }
    const t = "Não consegui atualizar o fluxo das mensagens" + (lidaEm ? ". Última leitura: " + quando(lidaEm) + "." : ".");
    if (!d) { d = document.createElement("div"); d.className = "ef-falha"; d.setAttribute("role", "status"); f.append(d); }
    if (d.textContent !== t) d.textContent = t;
  }

  function ligar() {
    const st = document.createElement("style");
    st.textContent = `.ef-bloco{align-self:stretch;font-size:13px;line-height:1.45;color:var(--cinza)}.ef-bloco ul{list-style:none;margin:0;padding:0;display:flex;flex-direction:column;gap:5px}
.ef-linha{padding-left:15px;position:relative}.ef-abrir{display:flex;align-items:baseline;gap:4px 12px;flex-wrap:wrap;padding:0;margin:0;font:inherit;color:inherit;text-align:left;position:relative;max-width:100%}
.ef-abrir::after{content:"";position:absolute;inset:-3px -8px}.ef-abrir:hover span,.ef-abrir[aria-expanded=true] span{text-decoration:underline;text-underline-offset:3px}.ef-abrir:focus-visible{outline:2px solid var(--azul);outline-offset:3px;border-radius:4px}
.ef-det{display:grid;grid-template-columns:auto minmax(0,1fr);gap:4px 14px;margin:8px 0 8px;padding:10px 14px;width:fit-content;max-width:100%;box-sizing:border-box;border-radius:10px;background:#eef2f8;color:var(--texto)}.ef-det dt{color:var(--cinza)}.ef-det dd{margin:0;overflow-wrap:anywhere}
.ef-det ol{list-style:none;margin:0;padding:0;display:grid;gap:3px}.ef-det li{display:flex;gap:2px 14px;flex-wrap:wrap}.ef-det li span{min-width:8.5em}.ef-det .ef-este{font-weight:650}
.ef-linha::before{content:"";position:absolute;left:1px;top:.5em;width:6px;height:6px;border-radius:50%;background:var(--azul)}
.ef-linha b{color:var(--texto);font-weight:650}.ef-linha time{font-variant-numeric:tabular-nums;white-space:nowrap}
.ef-recebida::before{background:#14a05a}.ef-problema::before{background:#c62828}
.ef-mais{background:none;color:var(--azul2);font-size:13px;font-weight:600;padding:4px 0 6px 15px}.ef-falha{align-self:center;font-size:13px;color:var(--cinza)}
body.apr .ef-bloco{font-size:15px}@media (pointer:coarse){.ef-mais{min-height:44px}}`;
    document.head.appendChild(st);
    // a conversa mudou (mensagem nova, projeto aberto, reordenação): as linhas acompanham; projeto ou conta nova lê na hora
    let marcado = false;
    new MutationObserver((ms) => {
      if (marcado || !ms.some((x) => x.target === fio() || x.target.parentElement === fio())) return;
      marcado = true;
      requestAnimationFrame(() => { marcado = false; if (ligado() && dono !== pessoa() + "|" + projeto()) atualizar(); else desenhar(); });
    }).observe(document.body, { childList: true, subtree: true, attributes: true, attributeFilter: ["data-em", "data-minha-id"] });
    const visivel = () => document.visibilityState === "visible" && g(() => E.vista, null) === "conversa";
    setInterval(() => { if (visivel()) atualizar(); }, INTERVALO_MS);
    document.addEventListener("visibilitychange", () => { if (visivel()) atualizar(); });
    document.addEventListener("estudio:joana-mensagem", () => atualizar());
  }
  if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", ligar); else ligar();

  window.EstudioFluxo = { VERSAO, atualizar, passos, detalhes, nome, quando, desligar: () => { parado = true; desenhar(); } };
})();
