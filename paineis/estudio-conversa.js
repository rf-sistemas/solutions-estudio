/* D5 · Conversa com a Joana dentro do Solutions Estúdio (proposta, 21/12/2026). Componente "EstudioConversa" 1.0.0 — NÃO faz parte da SOL.
 *
 * Pedido da Joana (21/12 18:13Z): conversar com o Renato, coordenar os desenvolvedores e apresentar resultados na mesma interface,
 * com os estados Mensagem enviada · Recebimento confirmado · Joana analisando · Resposta em andamento · Resposta concluída ·
 * Falha de comunicação e recuperação, resposta progressiva (streaming) e tempo de espera REAL. Meta de experiência: 10 a 15 s.
 *
 * Como funciona (sem recriar nada do Estúdio, do D7 ou do D8):
 *  - Quando o encaixe do D8 registra um envio ("Registrado para a Joana com o protocolo DEM-…"), um cartão de estado aparece logo
 *    abaixo, na conversa. Ao abrir um projeto, os pedidos recentes dele também ganham o cartão.
 *  - O estado sai SÓ dos registros da rota do D4 (GET /estudio/v1/pedidos/{protocolo}?desde=N). Nada é inventado:
 *      enviada      = existe a sua mensagem (pedido / mensagem_solicitante) com hora do servidor
 *      recebida     = evento `recebimento_confirmado` (D4 v5.3, entrega técnica 2xx) ou resposta da Joana marcada natureza "recebimento"
 *      analisando   = evento de AUTORIA da Joana que não é a resposta (encaminhado, andamento dela, resposta parcial "estou analisando")
 *      escrevendo   = trechos da resposta: resposta_joana com natureza "trecho" (PROPOSTA ao D4/D1; texto acumulado + sequencia)
 *      concluida    = resposta_joana definitiva (sem natureza recebimento/trecho/analise e sem parcial) — a mesma regra da Central 2.3.0
 *      falha        = impedimento / motor_recusado / vinculo_recusado sem progresso depois, ou a rota sem responder (com nova tentativa)
 *  - Tempo de espera: relógio a partir da hora do servidor da SUA mensagem até a resposta definitiva (ou até agora). Meta 10–15 s:
 *    até 15 s "dentro da meta"; depois, "acima da meta" — sem esconder o tempo real.
 *  - Leitura rápida enquanto há mensagem esperando (3 s, `desde` incremental, só com a aba visível; volta a 20 s depois de 5 min).
 *    Fonte em tempo real opcional: fontes.assinar(protocolo, aoChegar) (Realtime/SSE do D1/D4, quando existir) substitui a sondagem.
 *  - Resposta progressiva: os trechos aparecem numa bolha "JOANA · escrevendo…" que cresce; a definitiva fecha a bolha.
 *    A bolha leva data-joana-id = "<protocolo>#<seq>" (o mesmo id do D7), para o módulo do D7 não desenhar a resposta de novo.
 *  - Falha: rota fora do ar → "Sem conexão com a Joana · nova tentativa em N s" (3, 6, 12, 24, 30 s) e "Tentar agora";
 *    ao voltar, "Conexão recuperada". Envio guardado no aparelho (SolCanalJoana.pendentes) → "Não enviada · Reenviar agora".
 *
 * Reaproveita a Central Hoje 2.3.0 (window.EstudioDia): mesma regra de resposta definitiva (EstudioDia.parcial) e o mesmo texto de
 * espera (EstudioDia.espera). Sem a Central, usa uma cópia local das duas regras.
 * Só leitura: não grava no banco, não chama o Motor, não escreve na caixa de texto e não fala pela Joana.
 * Reversão na hora: EstudioConversa.desligar().
 *
 * 1.0.2 (D5, 21/12 21:02Z — teste do PR 19 em tablet e notebook):
 *  - P19-1: CADA resposta definitiva da Joana ganha a própria bolha (antes só a 1ª depois da sua mensagem; as outras eram marcadas
 *    como "já desenhadas" e o módulo do D7 não as mostrava — na rajada a 2ª resposta sumia). Só trechos e recebimentos ficam com
 *    marcador oculto (no cartão), para o D7 não desenhá-los.
 *  - P19-2: rolagem só acompanha quem está no fim da conversa. Quem está lendo mais acima não é puxado: aparece "Nova resposta da
 *    Joana ↓". No fim, a tela segue colada mesmo quando algo cresce depois (linha de medição do D7, cartão).
 *  - P19-3: depois da resposta, a leitura segue rápida por mais 30 s (a Joana costuma mandar a 2ª mensagem logo) e então para.
 *
 * 1.0.3 (D4, 30/12 — E-1 do D8, D8-40): ao trocar de projeto, a leitura da conversa anterior ainda valia por até 1 s (até o relógio
 *  notar a troca) e desenhava a resposta dela no projeto novo; a lista de um projeto que demorava também chegava depois da troca.
 *  Agora nada é desenhado enquanto a troca não foi tratada, e a lista atrasada do outro projeto é descartada.
 * 1.0.4 (D4, 30/12): a resposta definitiva leva a hora do registro (data-em, para o rodapé); "Reenviar agora" só acompanha no projeto dela (T-B do D3).
 */
(function () {
  "use strict";
  if (window.EstudioConversa) return;
  const VERSAO = "1.0.4", CONTINUA_MS = 30000, META_MIN_S = 10, META_S = 15, RAPIDO_MS = 3000, LENTO_MS = 20000, RAPIDO_POR_MS = 5 * 60e3, ESPERAS = [3, 6, 12, 24, 30];
  const g = (f, p) => { try { return f(); } catch (_) { return p; } };
  const $ = (id) => document.getElementById(id);
  const esc = (s) => String(s ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
  const ROTULO = { enviada: "Mensagem enviada", recebida: "Recebimento confirmado", analisando: "Joana analisando", escrevendo: "Resposta em andamento",
    concluida: "Resposta concluída", falha: "Falha de comunicação", recuperada: "Conexão recuperada", naoenviada: "Não enviada" };
  const ORDEM = ["enviada", "recebida", "analisando", "escrevendo", "concluida"];
  const FALHAS = ["impedimento", "motor_recusado", "vinculo_recusado"];
  const PROGRESSO = ["encaminhado", "andamento", "entrega", "resposta_joana", "revisao", "aprovado", "aprovacao_visual"];
  const nat = (e) => (e && (e.natureza || (e.dados && e.dados.natureza))) || "";
  const parcialCentral = (e) => (window.EstudioDia && EstudioDia.parcial ? EstudioDia.parcial(e)
    : !!e && (e.parcial === true || e.natureza === "recebimento" || !!(e.dados && (e.dados.parcial === true || e.dados.natureza === "recebimento"))));
  const definitiva = (e) => e.tipo === "resposta_joana" && e.autor === "joana" && !parcialCentral(e) && !["trecho", "analise"].includes(nat(e));
  const textoDe = (e) => e.fala || e.texto || "";   // D4, 02/01: a fala curta que o banco manda só para a tela; sem ela, o texto de sempre
  const segundos = (ms) => Math.max(0, Math.round(ms / 1000));
  function duracao(s) { if (s < 60) return `${s} s`; const m = Math.floor(s / 60), r = s % 60; if (m < 60) return `${m} min${r ? ` ${r} s` : ""}`; const h = Math.floor(m / 60); return `${h} h${m % 60 ? ` ${m % 60} min` : ""}`; }
  const hora = (t) => g(() => new Date(t).toLocaleTimeString("pt-BR", { hour: "2-digit", minute: "2-digit", second: "2-digit" }), "");

  /** estado de UMA mensagem sua, só pelos eventos do protocolo (puro; testado em C-01). `ate` = hora de referência para o relógio. */
  function estadoDe(eventos, ate = Date.now()) {
    const ev = (eventos || []).filter((e) => e && Number.isFinite(Date.parse(e.em))).slice().sort((a, b) => (a.seq ?? 0) - (b.seq ?? 0) || Date.parse(a.em) - Date.parse(b.em));
    const minhas = ev.filter((e) => e.tipo === "pedido" || e.tipo === "mensagem_solicitante");
    const m = minhas[minhas.length - 1];
    if (!m) return { estado: "desconhecido", passos: {}, segundos: null, coordenacao: [], ids: [], ocultos: [], trecho: null, final: null, finais: [], falha: null, recebimento_tecnico: false };
    const depois = ev.filter((e) => (e.seq ?? 0) > (m.seq ?? 0) && Date.parse(e.em) >= Date.parse(m.em) - 1000);
    const finais = depois.filter(definitiva), final = finais[0] || null;
    const recib = depois.find((e) => e.tipo === "recebimento_confirmado" || (e.tipo === "resposta_joana" && nat(e) === "recebimento")) || null;
    const trechos = depois.filter((e) => e.tipo === "resposta_joana" && nat(e) === "trecho");
    const analise = depois.find((e) => e.autor === "joana" && !definitiva(e) && !(e.tipo === "resposta_joana" && ["recebimento", "trecho"].includes(nat(e)))) || null;
    const marcos = depois.filter((e) => FALHAS.includes(e.tipo) || PROGRESSO.includes(e.tipo)), ult = marcos[marcos.length - 1];
    const falha = !final && ult && FALHAS.includes(ult.tipo) ? { tipo: ult.tipo, em: ult.em, texto: String(textoDe(ult)).slice(0, 200) } : null;
    const trecho = trechos.length ? trechos.reduce((a, b) => ((b.sequencia ?? b.seq ?? 0) >= (a.sequencia ?? a.seq ?? 0) ? b : a)) : null;
    const coord = depois.filter((e) => ["encaminhado", "andamento", "entrega"].includes(e.tipo)).map((e) => ({ tipo: e.tipo, autor: e.autor, em: e.em, texto: String(e.texto || "").slice(0, 140) }));
    const estado = final ? "concluida" : falha ? "falha" : trecho ? "escrevendo" : analise ? "analisando" : recib ? "recebida" : "enviada";
    const fim = final ? Date.parse(final.em) : ate;
    return { estado, mensagem: { seq: m.seq, em: m.em, texto: m.texto || "" }, segundos: segundos(fim - Date.parse(m.em)),
      passos: { enviada: m.em, recebida: recib && recib.em, analisando: analise && analise.em, escrevendo: trecho && (trechos[0].em), concluida: final && final.em },
      recebimento_tecnico: !!(recib && recib.tipo === "recebimento_confirmado"),
      trecho: trecho ? { texto: trecho.texto || "", seq: trecho.seq, n: trechos.length } : null,
      final: final ? { texto: textoDe(final), seq: final.seq, em: final.em } : null, falha, coordenacao: coord,
      finais: finais.map((e) => ({ texto: textoDe(e), seq: e.seq, em: e.em })),
      ids: depois.filter((e) => e.tipo === "resposta_joana").map((e) => e.seq),
      ocultos: depois.filter((e) => e.tipo === "resposta_joana" && !definitiva(e)).map((e) => e.seq) };
  }
  /** meta de experiência: tempo até a resposta definitiva (ou até agora) */
  function meta(s, concluida) {
    if (s == null) return { nivel: "sem", texto: "" };
    if (s <= META_S) return { nivel: "ok", texto: concluida ? `Respondida em ${duracao(s)} · dentro da meta de ${META_MIN_S}–${META_S} s` : `${duracao(s)} · meta ${META_MIN_S}–${META_S} s` };
    return { nivel: s > 120 ? "atraso" : "acima", texto: concluida ? `Respondida em ${duracao(s)} · acima da meta de ${META_MIN_S}–${META_S} s` : `Esperando há ${duracao(s)} · acima da meta de ${META_MIN_S}–${META_S} s` };
  }

  /* ---------- fontes (reais por padrão; o protótipo troca por um simulador da rota) ---------- */
  const base = () => { const rota = (document.querySelector("script[data-rota]") || {}).dataset?.rota || "estudio-joana"; return g(() => FUNC.replace(/\/$/, ""), "") + "/" + rota + "/estudio/v1/pedidos"; };
  const cab = () => ({ apikey: g(() => CONFIG.anon, ""), Authorization: "Bearer " + g(() => sessao.access_token, "") });
  const REAIS = {
    ligado: () => g(() => typeof joanaAqui === "function" && joanaAqui(), false),
    projeto: () => g(() => E.projeto && E.projeto.id, null),
    lista: async (projeto) => { const r = await fetch(base() + "?projeto=" + encodeURIComponent(projeto), { headers: cab() }); if (!r.ok) throw new Error("a rota da Joana respondeu " + r.status); return (await r.json()).pedidos || []; },
    eventos: async (prot, desde) => { const r = await fetch(base() + "/" + encodeURIComponent(prot) + "?desde=" + (desde || 0), { headers: cab() }); if (!r.ok) throw new Error("a rota da Joana respondeu " + r.status); return r.json(); },
    assinar: null,   // (protocolo, aoChegar(eventos)) => desligar — Realtime/SSE, quando o D1/D4 oferecerem
    pendentes: (p) => g(() => (window.SolCanalJoana && SolCanalJoana.LIGADO ? SolCanalJoana.pendentes(p) : []), []),
    reenviar: (p) => g(() => SolCanalJoana.retomar({ projeto: p, token: sessao.access_token, func: FUNC, anon: CONFIG.anon }), Promise.reject(new Error("canal da Joana indisponível"))),
  };
  let F = REAIS, ligado = false, obs = null, relogio = null, projAtual = null;
  const rastros = new Map();   // protocolo → { eventos, seq, erro, tentativas, proxima, recuperadaEm, desde, card, bolha, parar }

  /* ---------- leitura por protocolo ---------- */
  async function ler(prot) {
    const r = rastros.get(prot); if (!r || !ligado) return;
    if (document.visibilityState !== "visible" && r.eventos.length) return agendar(prot, RAPIDO_MS);
    try {
      const d = await F.eventos(prot, r.seq);
      const novos = (d && d.eventos) || [];
      for (const e of novos) if (!r.eventos.some((x) => x.seq === e.seq)) r.eventos.push(e);
      r.seq = Math.max(r.seq, ...r.eventos.map((e) => e.seq || 0));
      if (r.erro) { r.recuperadaEm = Date.now(); }
      r.erro = null; r.tentativas = 0;
    } catch (e) {
      r.erro = e instanceof TypeError ? "A rede caiu ou a rota da Joana não respondeu." : String((e && e.message) || e).slice(0, 120); r.tentativas++;
    }
    desenhar(prot);
    const st = estadoDe(r.eventos);
    if (st.estado === "concluida" && !r.erro) {   // respondeu: segue rápida por CONTINUA_MS (2ª mensagem da Joana) e para
      const ult = Math.max(...st.finais.map((f) => Date.parse(f.em) || 0)); r.fimEm = r.fimEm && r.fimSeq === st.finais.length ? r.fimEm : Date.now(); r.fimSeq = st.finais.length;
      if (Date.now() - r.fimEm >= CONTINUA_MS || !Number.isFinite(ult)) return;
      return agendar(prot, RAPIDO_MS);
    }
    const espera = r.erro ? ESPERAS[Math.min(r.tentativas - 1, ESPERAS.length - 1)] * 1000 : (Date.now() - r.desde < RAPIDO_POR_MS ? RAPIDO_MS : LENTO_MS);
    agendar(prot, espera);
  }
  function agendar(prot, ms) { const r = rastros.get(prot); if (!r) return; clearTimeout(r.t); r.proxima = Date.now() + ms; r.t = setTimeout(() => ler(prot), ms); }
  function acompanhar(prot, depoisDe) {
    if (!prot) return undefined;
    // D7 (21/12, teste real DEM-20261221-FPQS6ZSW): NOVA mensagem num protocolo já acompanhado. Antes voltava aqui sem fazer nada:
    // a leitura seguia lenta (20 s) ou parada (protocolo já concluído) e o cartão ficava preso à mensagem anterior.
    // Agora o cartão vai para depois do novo registro, a resposta anterior fica como está e a leitura volta a ser imediata e rápida.
    if (rastros.has(prot)) { const r = rastros.get(prot); if (depoisDe) rearmar(prot, r, depoisDe); return r; }
    const r = { eventos: [], seq: 0, erro: null, tentativas: 0, proxima: 0, recuperadaEm: 0, desde: Date.now(), card: null, bolha: null, bolhas: new Map(), bolhaTrecho: null, fimEm: 0, fimSeq: 0, ancora: depoisDe || null, t: null, parar: null };
    rastros.set(prot, r);
    if (typeof F.assinar === "function") {
      r.parar = F.assinar(prot, (eventos) => { for (const e of eventos || []) if (!r.eventos.some((x) => x.seq === e.seq)) r.eventos.push(e); r.seq = Math.max(r.seq, ...r.eventos.map((e) => e.seq || 0)); desenhar(prot); });
    }
    ler(prot);
    return r;
  }

  function rearmar(prot, r, depoisDe) {
    r.ancora = depoisDe; r.desde = Date.now(); r.erro = null; r.tentativas = 0; r.recuperadaEm = 0;
    if (r.card && r.card.isConnected) depoisDe.after(r.card);
    r.bolha = null; r.bolhaTrecho = null; r.fimEm = 0; r.fimSeq = 0;   // as respostas anteriores ficam onde estão (r.bolhas); as desta mensagem ganham bolhas próprias
    if (typeof F.assinar === "function") {
      r.parar && r.parar();
      r.parar = F.assinar(prot, (eventos) => { for (const e of eventos || []) if (!r.eventos.some((x) => x.seq === e.seq)) r.eventos.push(e); r.seq = Math.max(r.seq, ...r.eventos.map((e) => e.seq || 0)); desenhar(prot); });
    }
    clearTimeout(r.t); ler(prot);
  }

  /* ---------- desenho ---------- */
  function cartao(prot) {
    const r = rastros.get(prot); if (r.card && r.card.isConnected) return r.card;
    const fio = $("fio"); if (!fio) return null;
    const c = document.createElement("div"); c.className = "ec-cartao"; c.dataset.protocolo = prot; c.setAttribute("role", "status"); c.setAttribute("aria-live", "polite");
    if (r.ancora && r.ancora.isConnected) r.ancora.after(c); else fio.appendChild(c);
    r.card = c; return c;
  }
  /** a tela ainda é a do projeto acompanhado? Se não, o relógio (tique) refaz o acompanhamento, mesmo que a pessoa já tenha voltado */
  function mesmoProjeto(p = projAtual) { if (F.projeto() === p && projAtual === p) return true; if (projAtual === p) projAtual = NaN; return false; }
  function desenhar(prot) {
    const r = rastros.get(prot); if (!r || !ligado || !mesmoProjeto()) return;
    const c = cartao(prot); if (!c) return;
    const st = estadoDe(r.eventos), agora = Date.now();
    const vivo = r.erro ? "falha" : r.recuperadaEm && agora - r.recuperadaEm < 5000 ? "recuperada" : st.estado;
    const mt = meta(st.segundos, st.estado === "concluida");
    const idx = ORDEM.indexOf(st.estado);
    const passos = ORDEM.map((k, i) => {
      const atual = k === st.estado && st.estado !== "concluida", pulado = !st.passos[k] && i < idx;   // etapa sem registro: fica vazia, não é inventada
      return `<li class="ec-p ${st.passos[k] ? "ok" : ""} ${atual ? "agora" : ""} ${pulado ? "sem" : ""}" data-passo="${k}"><i></i><span>${ROTULO[k]}</span>${st.passos[k] ? `<small>${esc(hora(st.passos[k]))}</small>` : pulado ? "<small>sem registro</small>" : ""}</li>`;
    }).join("");
    const falhaTxt = r.erro ? `<div class="ec-falha" data-falha="rede"><b>Sem conexão com a Joana.</b> ${esc(r.erro)} · nova tentativa em <span data-conta>${Math.max(0, Math.ceil((r.proxima - agora) / 1000))}</span> s <button type="button" class="bt l" data-ec="tentar">Tentar agora</button></div>`
      : st.falha ? `<div class="ec-falha" data-falha="registro"><b>${esc({ impedimento: "Impedimento registrado", motor_recusado: "Motor recusado", vinculo_recusado: "Vínculo recusado" }[st.falha.tipo])}</b> ${esc(st.falha.texto)} · ${esc(hora(st.falha.em))}</div>` : "";
    const coord = st.coordenacao.length ? `<div class="ec-coord">${st.coordenacao.slice(-3).map((x) => `<span>${esc({ encaminhado: "Encaminhado aos desenvolvedores", andamento: "Em andamento", entrega: "Entrega pronta" }[x.tipo])} · ${esc(hora(x.em))}</span>`).join("")}</div>` : "";
    c.className = `ec-cartao ec-${vivo}`;
    c.innerHTML = `<div class="ec-topo"><b class="ec-rot" data-estado="${vivo}">${ROTULO[vivo] || "Estado desconhecido"}</b><span class="ec-prot">${esc(prot)}</span>`
      + `<span class="ec-tempo ec-${mt.nivel}" data-segundos="${st.segundos ?? ""}">${esc(mt.texto)}</span></div>`
      + `<ol class="ec-passos">${passos}</ol>` + (st.estado === "recebida" && st.recebimento_tecnico ? `<small class="ec-nota">Recebimento técnico (entrega do aviso). Ainda não é a resposta da Joana.</small>` : "")
      + falhaTxt + coord;
    c.querySelector('[data-ec="tentar"]')?.addEventListener("click", () => { clearTimeout(r.t); ler(prot); });
    bolhaResposta(prot, st);
  }
  /** bolha da Joana que cresce com os trechos e fecha com a definitiva (texto SEMPRE vindo do registro) */
  function bolhaResposta(prot, st) {
    const r = rastros.get(prot), fio = $("fio"); if (!fio) return;
    // marcadores ocultos (no cartão) só para o que NÃO é resposta: trechos e recebimentos — o D7 não os desenha (CJ-4)
    if (r.card) { r.card.querySelectorAll("i[data-joana-id]").forEach((x) => x.remove()); for (const s of st.ocultos || []) { const i = document.createElement("i"); i.hidden = true; i.dataset.joanaId = `${prot}#${s}`; r.card.appendChild(i); } }
    const jaNaTela = (seq) => { const x = fio.querySelector(`[data-joana-id="${CSS.escape(prot + "#" + seq)}"]`); return x && !(r.card && r.card.contains(x)) ? x : null; };
    let ultimo = [...r.bolhas.values()].filter((x) => x.isConnected && r.card && (r.card.compareDocumentPosition(x) & Node.DOCUMENT_POSITION_FOLLOWING)).pop() || r.card;
    // P19-1: cada resposta definitiva tem a própria bolha, em ordem; a que já está na tela (D7 ou turno anterior) não é repetida
    // pedido aberto pela lista (sem envio nesta tela): a conversa inteira da Joana, em ordem; depois de um envio: as respostas desse envio
    const lista = r.ancora ? (st.finais || []) : r.eventos.filter((e) => e && definitiva(e)).sort((a, b) => (a.seq ?? 0) - (b.seq ?? 0)).map((e) => ({ texto: textoDe(e), seq: e.seq, em: e.em }));
    for (const f of lista) {
      if (r.bolhas.has(f.seq) && r.bolhas.get(f.seq).isConnected) { ultimo = r.bolhas.get(f.seq); continue; }
      const ja = jaNaTela(f.seq); if (ja) { if (f.em && !ja.dataset.em) ja.dataset.em = f.em; r.bolhas.set(f.seq, ja); ultimo = ja; continue; }
      let b = r.bolhaTrecho && r.bolhaTrecho.isConnected ? r.bolhaTrecho : null; r.bolhaTrecho = null;
      if (!b) { b = nova(prot); if (!b) return; }
      ultimo && ultimo.after(b); ultimo = b; r.bolhas.set(f.seq, b); r.bolha = b;
      if (f.em) b.dataset.em = f.em;
      preencher(b, prot, f.seq, f.texto, true);
    }
    // trecho em andamento (depois da última definitiva): bolha "escrevendo…"
    const ultFinal = Math.max(0, ...lista.map((f) => f.seq || 0));
    if (st.trecho && (st.trecho.seq || 0) > ultFinal) {
      let b = r.bolhaTrecho && r.bolhaTrecho.isConnected ? r.bolhaTrecho : null;
      if (!b) { b = nova(prot); if (!b) return; r.bolhaTrecho = b; }
      ultimo && ultimo.after(b);
      preencher(b, prot, st.trecho.seq, st.trecho.texto, false);
    }
  }
  /** cria a bolha da Joana sem puxar a tela de quem está lendo mais acima (a bolha() do Estúdio rola para o fim) */
  function nova(prot) {
    const m = $("msgs"), antes = m ? m.scrollTop : 0, colado = rolagem.colado;
    const b = g(() => bolha("joana", "", { cls: "joana ec-bolha", rota: prot }), null);
    if (m && !colado) { m.scrollTop = antes; avisarNova(b); }
    return b;
  }
  function preencher(b, prot, seq, texto, fim) {
    const corpo = b.querySelector(".corpo");
    b.classList.toggle("ec-escrevendo", !fim);
    b.dataset.joanaId = `${prot}#${seq}`; b.dataset.origem = "joana";   // id do D7 ("<protocolo>#<seq>")
    if (corpo.dataset.alvo === texto) return;
    corpo.dataset.alvo = texto;
    if (!rolagem.colado) avisarNova(b);
    progressivo(corpo, texto, fim);
  }
  /* ---------- P19-2: rolagem que respeita quem está lendo ---------- */
  const rolagem = { colado: true, el: null, ro: null, fio: null, intencao: 0 };
  const noFim = (m) => m.scrollHeight - m.scrollTop - m.clientHeight < 80;
  function colarNoFim() { const m = $("msgs"); if (m && rolagem.colado) m.scrollTop = m.scrollHeight; }
  function vigiarRolagem() {
    const m = $("msgs"), f = $("fio");
    if (m && rolagem.el !== m) {
      rolagem.el = m; rolagem.colado = true;
      // só a PESSOA descola a tela (roda do mouse, dedo, teclado, barra); mudanças de layout e a bolha() do Estúdio não contam
      for (const ev of ["wheel", "touchstart", "touchmove", "keydown", "pointerdown"]) m.addEventListener(ev, () => { rolagem.intencao = Date.now(); }, { passive: true });
      m.addEventListener("scroll", () => { if (noFim(m)) { rolagem.colado = true; tirarAviso(); } else if (Date.now() - rolagem.intencao < 1500) rolagem.colado = false; }, { passive: true });
    }
    if (f && rolagem.fio !== f && typeof ResizeObserver === "function") { rolagem.ro && rolagem.ro.disconnect(); rolagem.fio = f; rolagem.ro = new ResizeObserver(colarNoFim); rolagem.ro.observe(f); }
  }
  function avisarNova(b) {
    const m = $("msgs"); if (!m || !b) return;
    let x = m.querySelector(".ec-nova");
    if (!x) { x = document.createElement("button"); x.type = "button"; x.className = "ec-nova"; x.textContent = "Nova resposta da Joana ↓"; m.appendChild(x); }
    x.onclick = () => { tirarAviso(); rolagem.colado = true; b.scrollIntoView({ block: "end" }); colarNoFim(); };
  }
  function tirarAviso() { document.querySelectorAll(".ec-nova").forEach((x) => x.remove()); }
  /** mostra o texto recebido de forma progressiva (só o que já chegou; nunca completa nada) */
  function progressivo(el, alvo, fim) {
    clearInterval(el._t);
    let atual = el.textContent || "";
    if (!alvo.startsWith(atual)) atual = "";
    const passo = Math.max(2, Math.ceil((alvo.length - atual.length) / (fim ? 25 : 40)));
    el._t = setInterval(() => {
      atual = alvo.slice(0, Math.min(alvo.length, atual.length + passo)); el.textContent = atual;
      if (rolagem.colado) colarNoFim();
      if (atual.length >= alvo.length) clearInterval(el._t);
    }, 30);
  }
  /** envios guardados no aparelho (sem protocolo) do projeto aberto: linha "Não enviada · Reenviar agora" */
  function desenharPendentes() {
    const fio = $("fio"); if (!fio) return;
    fio.querySelectorAll(".ec-pendente").forEach((x) => x.remove());
    const p = F.projeto(); if (!p) return;
    for (const x of F.pendentes(p) || []) {
      const d = document.createElement("div"); d.className = "ec-cartao ec-naoenviada ec-pendente";
      d.innerHTML = `<div class="ec-topo"><b class="ec-rot" data-estado="naoenviada">${ROTULO.naoenviada}</b><span class="ec-prot">guardada no aparelho ${esc(g(() => new Date(x.em).toLocaleTimeString("pt-BR", { hour: "2-digit", minute: "2-digit" }), ""))}</span></div>`
        + `<div class="ec-falha"><span>“${esc(String(x.texto || "").slice(0, 120))}”</span> <button type="button" class="bt l" data-ec="reenviar">Reenviar agora</button></div>`;
      d.querySelector('[data-ec="reenviar"]').onclick = async (ev) => { ev.target.disabled = true; try { const res = await F.reenviar(p); if (mesmoProjeto(p)) for (const y of res || []) if (y.ok && y.protocolo) acompanhar(y.protocolo); } catch (_) {} desenharPendentes(); };
      fio.appendChild(d);
    }
  }

  /* ---------- ligação com a conversa ---------- */
  const RE_REG = /Registrado para a Joana com o protocolo (DEM-\d{8}-[0-9A-Z]{8})/;
  function aoMudarFio(muts) {
    for (const m of muts) for (const n of m.addedNodes) {
      if (!(n instanceof HTMLElement) || !n.classList.contains("m") || !(n.parentElement && n.parentElement.id === "fio")) continue;
      const t = (n.querySelector(".corpo") || n).textContent || "", k = t.match(RE_REG);
      if (k) { if (F.projeto() !== projAtual) aoAbrirProjeto(); acompanhar(k[1], n); }   // troca de projeto recente: limpa ANTES de acompanhar
    }
  }
  async function aoAbrirProjeto() {
    const p = F.projeto(); if (p === projAtual) return; projAtual = p;
    for (const [prot, r] of rastros) { clearTimeout(r.t); r.parar && r.parar(); r.card && r.card.remove(); r.bolhas && r.bolhas.forEach((b) => b.classList.contains("ec-bolha") && b.remove()); r.bolhaTrecho && r.bolhaTrecho.remove(); r.bolha && r.bolha.remove(); rastros.delete(prot); }
    if (!p || !F.ligado()) return;
    desenharPendentes();
    try { const lista = (await F.lista(p)).sort((a, b) => String(b.criado_em).localeCompare(String(a.criado_em))).slice(0, 3); if (!ligado || !mesmoProjeto(p)) return; for (const x of lista.reverse()) acompanhar(x.protocolo); } catch (_) { /* o cartão aparece no próximo envio */ }
  }
  function tique() {   // relógio de 1 s: tempo de espera e contagem da nova tentativa, sem ler a rede
    if (!ligado) return;
    if (F.projeto() !== projAtual) aoAbrirProjeto();
    vigiarRolagem();
    for (const [prot, r] of rastros) {
      const c = r.card; if (!c || !c.isConnected) continue;
      const st = estadoDe(r.eventos), t = c.querySelector(".ec-tempo"), conta = c.querySelector("[data-conta]");
      if (t && st.estado !== "concluida") { const mt = meta(st.segundos, false); t.textContent = mt.texto; t.className = `ec-tempo ec-${mt.nivel}`; t.dataset.segundos = st.segundos ?? ""; }
      if (conta) conta.textContent = String(Math.max(0, Math.ceil((r.proxima - Date.now()) / 1000)));
      if (r.recuperadaEm && Date.now() - r.recuperadaEm >= 5000 && c.classList.contains("ec-recuperada")) { r.recuperadaEm = 0; desenhar(prot); }
    }
  }
  function iniciar(opts = {}) {
    if (ligado) return api;
    F = { ...REAIS, ...(opts.fontes || {}) }; ligado = true; projAtual = undefined;
    document.body.classList.add("ec-ativo");
    // o Estúdio (e os modos do D7) podem recriar #fio: o vigia olha a página e só aceita bolhas que entram em #fio
    obs = new MutationObserver(aoMudarFio); obs.observe(document.body, { childList: true, subtree: true });
    relogio = setInterval(tique, 1000); tique();
    return api;
  }
  function desligar() {
    ligado = false; obs && obs.disconnect(); obs = null; clearInterval(relogio);
    for (const [, r] of rastros) { clearTimeout(r.t); r.parar && r.parar(); r.card && r.card.remove(); r.bolhas && r.bolhas.forEach((b) => b.classList.contains("ec-bolha") && b.remove()); r.bolhaTrecho && r.bolhaTrecho.remove(); r.bolha && r.bolha.remove(); }
    rastros.clear(); tirarAviso(); rolagem.ro && rolagem.ro.disconnect(); rolagem.ro = null; rolagem.fio = null; rolagem.el = null; rolagem.colado = true; document.querySelectorAll(".ec-pendente").forEach((x) => x.remove()); document.body.classList.remove("ec-ativo"); projAtual = null;
  }
  const api = { VERSAO, ROTULO, META_S, META_MIN_S, estadoDe, meta, duracao, iniciar, desligar, acompanhar, rastros: () => [...rastros.keys()], rolagem: () => ({ colado: rolagem.colado, intencao: rolagem.intencao }) };
  window.EstudioConversa = api;
})();
