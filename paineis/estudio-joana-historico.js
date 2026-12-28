/* Histórico da conversa com a Joana (D7, 22/12/2026): as mensagens da PESSOA voltam ao fio, na ordem, com o nome dela.
 *
 * Defeito: ao abrir o projeto ou recarregar a página, só as respostas da Joana reapareciam. As mensagens da pessoa eram desenhadas só no
 * toque em Enviar; o adaptador do D4 (novidades) e o componente do D5 leem a cadeia, mas não desenham o que é da própria pessoa.
 * Além disso, as respostas de vários protocolos entravam no fio fora de ordem.
 *
 * O que faz:
 *  - lê a rota do D4 (só GET): os pedidos do projeto e os eventos de cada um, e desenha os de autor "solicitante";
 *  - nome: o "por" gravado pelo servidor no evento. A rota só entrega o pedido a quem o abriu; nada é deduzido de quem está lendo;
 *  - ordem: `seq` da cadeia do D4 (única para todos os protocolos). A bolha enviada nesta tela entra na ordem quando o servidor confirma o seq dela, com o recibo junto (JNA-001, 28/12);
 *  - a mensagem enviada nesta tela é reconhecida (protocolo e texto) e não aparece duas vezes;
 *  - "+ Nova": a conversa anterior não volta a ser desenhada até abrir o projeto de novo.
 * As mensagens antigas do Motor (public.mensagens) não têm autor gravado: continuam "Autor não identificado" (dependência do servidor).
 * Só leitura. Desligar: tirar a linha deste script.
 */
(function () {
  "use strict";
  if (window.EstudioJoanaHistorico) return;
  const VERSAO = "1.1.1", LOTE = 6, ESPERAS = [2000, 6000, 15000];
  const g = (f, p) => { try { return f(); } catch (_) { return p; } };
  const fio = () => document.getElementById("fio"), msgs = () => document.getElementById("msgs");
  const norm = (t) => String(t || "").trim().replace(/\s+/g, " ");
  const previa = () => g(() => demo === true && window.SOL_PREVIA_JOANA_RAPIDA === true, false);   // só com o simulador da prévia na página; com login, nunca
  const ligado = () => previa() || g(() => !demo && !!sessao.access_token && joanaAqui(), false);
  const pessoa = () => g(() => pessoaJoana() || sessao.user.email, "");
  const projeto = () => g(() => E.projeto.id, null);
  const rota = () => FUNC.replace(/\/$/, "") + "/" + ((document.querySelector("script[data-rota]") || {}).dataset?.rota || "estudio-joana") + "/estudio/v1/pedidos";
  async function get(caminho) {
    const r = await fetch(rota() + caminho, { headers: { apikey: CONFIG.anon, Authorization: "Bearer " + g(() => sessao.access_token, "") } });
    if (!r.ok) throw new Error("a rota da Joana respondeu " + r.status);
    return r.json();
  }

  let geracao = 0, dono = null;           // cada abertura da conversa é uma geração: leitura atrasada de outra não desenha nada
  const cadeias = new Map();              // protocolo → { seq, eventos: Map(seq → evento) }
  const tentados = new Set();             // respostas que já pediram a releitura do protocolo
  const leituras = new Map();             // uma leitura em curso por conta/projeto/protocolo
  const enviosEmLeitura = new WeakSet();  // não consulta repetidamente a cada mutação do DOM

  async function ler(prot) {
    const de = dono, chave = de + "|" + prot;
    if (leituras.has(chave)) return leituras.get(chave);
    const c = cadeias.get(prot) || { seq: 0, eventos: new Map() };
    const tarefa = (async () => {
      const d = await get("/" + encodeURIComponent(prot) + "?desde=" + c.seq), novos = [];
      if (de !== dono) return novos;
      for (const e of (d && d.eventos) || []) {
        const s = Number(e.seq); if (!Number.isInteger(s) || c.eventos.has(s)) continue;
        c.eventos.set(s, e); c.seq = Math.max(c.seq, s); novos.push(e);
      }
      cadeias.set(prot, c);
      return novos;
    })();
    leituras.set(chave, tarefa);
    try { return await tarefa; } finally { if (leituras.get(chave) === tarefa) leituras.delete(chave); }
  }
  const minhas = (prot, eventos) => [...eventos].filter((e) => e.autor === "solicitante" && (norm(e.texto) || (e.anexos || []).length)).map((e) => ({ prot, e }));

  /** abre a conversa: lê tudo e desenha; falhou, tenta de novo e, por fim, avisa no próprio fio */
  async function carregar(tentativa = 0) {
    const ger = geracao, p = projeto(); if (!ligado() || !p) return;
    const quem = pessoa() + "|" + p, dessa = () => ger === geracao && pessoa() + "|" + projeto() === quem;   // trocou de projeto ou de conta no meio: descarta
    if (quem !== dono) { cadeias.clear(); tentados.clear(); dono = quem; }
    try {
      const prots = ((await get("?projeto=" + encodeURIComponent(p))).pedidos || []).map((x) => x.protocolo);
      if (!dessa()) return;
      for (let i = 0; i < prots.length; i += LOTE) { await Promise.all(prots.slice(i, i + LOTE).map(ler)); if (!dessa()) return; }
      avisarFalha(false);
      desenhar(prots.flatMap((x) => minhas(x, cadeias.get(x)?.eventos.values() || [])));
    } catch (_) {
      if (!dessa()) return;
      if (tentativa < ESPERAS.length) setTimeout(() => { if (dessa()) carregar(tentativa + 1); }, ESPERAS[tentativa]); else avisarFalha(true);
    }
  }
  /** chegou resposta que ainda não está na leitura (outra aba ou aparelho, ou envio desta tela): lê só o que é novo daquele protocolo */
  async function completar(prot) {
    const ger = geracao, dela = () => ger === geracao && pessoa() + "|" + projeto() === dono; if (!dela()) return;   // só a conta e o projeto que foram lidos
    try { const novos = await ler(prot); if (dela()) desenhar(minhas(prot, novos)); } catch (_) { /* a próxima resposta ou abertura lê de novo */ }
  }
  /** Assim que o servidor confirma o envio, buscar o seq oficial, sem esperar a Joana responder.
   *  A mesma bolha é reconciliada, não se reenvia a mensagem nem se dispara uma ordem. */
  function conferirEnvios() {
    const f = fio();
    if (!f || !carregou || !ligado() || pessoa() + "|" + projeto() !== dono) return;
    for (const b of f.querySelectorAll(":scope > .m.c[data-protocolo]:not([data-minha-id])")) {
      if (b.textoEnviado == null || enviosEmLeitura.has(b) || (b.dataset.entrega && b.dataset.entrega !== "entregue")) continue;
      const prot = b.dataset.protocolo, ger = geracao, conta = dono;
      if (!prot) continue;
      enviosEmLeitura.add(b);
      const mesma = () => ger === geracao && conta === dono && pessoa() + "|" + projeto() === conta && b.isConnected;
      const lerEnvio = async (tentativa = 0) => {
        if (!mesma() || b.dataset.minhaId) return;
        await completar(prot);
        if (!mesma() || b.dataset.minhaId) return;
        // Confirmação e projeção podem chegar em instantes diferentes. Não inventar seq.
        if (tentativa < ESPERAS.length) setTimeout(() => lerEnvio(tentativa + 1), ESPERAS[tentativa]);
        else avisarFalha(true);
      };
      lerEnvio();
    }
  }
  /** esta mensagem chegou? Protocolo, null (não está no servidor) ou erro (não deu para saber). Só leitura; usada pelo estudio-envios.js */
  async function procurar(p, texto, desde, nomes = []) {
    const prots = ((await get("?projeto=" + encodeURIComponent(p))).pedidos || []).map((x) => x.protocolo); let achou = null;
    const igual = (e) => e.autor === "solicitante" && Date.parse(e.em) >= desde && (norm(texto) ? norm(e.texto) === norm(texto) : (e.anexos || []).length > 0) && nomes.every((n) => (e.anexos || []).some((a) => a.nome === n));
    for (let i = 0; i < prots.length && !achou; i += LOTE) await Promise.all(prots.slice(i, i + LOTE).map(async (x) => { const d = await get("/" + encodeURIComponent(x) + "?desde=0"); if (((d && d.eventos) || []).some(igual)) achou = x; }));
    return achou;
  }
  function avisarFalha(sim) {
    const f = fio(); if (!f) return;
    f.querySelector(".ejh-falha")?.remove(); if (!sim) return;
    const d = document.createElement("div"); d.className = "ejh-falha"; d.setAttribute("role", "status");
    d.append("Não consegui carregar as suas mensagens anteriores. ");
    const b = document.createElement("button"); b.type = "button"; b.className = "bt l"; b.textContent = "Tentar de novo";
    b.onclick = () => { avisarFalha(false); carregar(); }; d.append(b); f.prepend(d);
  }

  /* ---------- desenho ---------- */
  /** mantém o ponto de leitura: no fim continua no fim; mais acima, a mensagem que a pessoa lê não sai do lugar */
  function semPular(fazer) {
    const m = msgs(); if (!m) return fazer();
    const topo = m.getBoundingClientRect().top, fim = m.scrollHeight - m.scrollTop - m.clientHeight < 80, antes = m.scrollTop;
    const ref = fim ? null : [...fio().children].find((x) => { const r = x.getBoundingClientRect(); return r.height && r.bottom > topo; }), y = ref && ref.getBoundingClientRect().top;
    fazer();
    if (fim) m.scrollTop = m.scrollHeight; else { m.scrollTop = antes; if (ref) m.scrollTop += ref.getBoundingClientRect().top - y; }
  }
  function desenhar(lista) {
    const f = fio(); if (!f || !lista.length) return;
    semPular(() => {
      // do mais novo para o mais antigo: com textos repetidos, o envio desta tela é a mensagem mais recente
      for (const { prot, e } of lista.sort((a, b) => b.e.seq - a.e.seq)) {
        const id = prot + "#" + e.seq; if (f.querySelector(`[data-minha-id="${CSS.escape(id)}"]`)) continue;
        const vivo = [...f.children].reverse().find((x) => x.textoEnviado != null && !x.dataset.minhaId && (!x.dataset.protocolo || x.dataset.protocolo === prot) && (norm(x.textoEnviado) === norm(e.texto)
          || (!norm(x.textoEnviado) && x.dataset.protocolo === prot && (e.anexos || []).length)));   // só anexo: o adaptador grava um texto fixo no lugar do vazio (C-10)
        const b = vivo || bolha("cliente", e.texto || "", { historico: true, autorNome: e.por, anexos: (e.anexos || []).map((a) => ({ nome: a.nome, tipo: a.tipo })) });
        b.dataset.minhaId = id; b.dataset.protocolo = prot; b.dataset.em = e.em || "";
        g(() => EstudioEnvios.marcar(b, "entregue"));   // aqui dentro para não mudar o ponto de leitura
      }
      ordenar();
    });
  }
  const seqDe = (el) => {
    const id = el.dataset.minhaId || (el.classList.contains("joana") && el.dataset.joanaId) || "";
    const m = /#([1-9][0-9]*)$/.exec(id), s = m ? Number(m[1]) : NaN;
    return Number.isSafeInteger(s) ? s : null;
  };
  const protDe = (el) => (el.dataset.minhaId || el.dataset.joanaId || "").split("#")[0];
  function ordenar() {
    const f = fio(); if (!f) return;
    const comSeq = () => [...f.children].filter((x) => seqDe(x) !== null);
    const proximo = (x) => { do x = x.nextElementSibling; while (x && seqDe(x) === null); return x; };
    const certa = comSeq().sort((a, b) => seqDe(a) - seqDe(b));
    const recibo = (el) => el.nextElementSibling?.classList.contains("registro-joana") ? el.nextElementSibling : null;
    certa.forEach((el, i) => {
      const r = recibo(el);   // preservar o recibo, mesmo que a bolha enviada precise mudar de lugar
      if (!i) { const p = comSeq()[0]; if (p !== el) { p.before(el); if (r) el.after(r); } }
      else if (proximo(certa[i - 1]) !== el) { (recibo(certa[i - 1]) || certa[i - 1]).after(el); if (r) el.after(r); }
    });
    // estado do D5 ("Joana está digitando…", falha): logo abaixo da mensagem do mesmo protocolo
    for (const c of f.querySelectorAll(":scope > .ec-cartao[data-protocolo]")) {
      const meu = c.dataset.protocolo; let a = c.previousElementSibling; while (a && seqDe(a) === null) a = a.previousElementSibling;
      if (a && protDe(a) === meu) continue;
      const u = [...f.querySelectorAll(":scope > [data-minha-id]")].filter((x) => protDe(x) === meu).pop(); if (!u) continue;
      (u.nextElementSibling?.classList.contains("registro-joana") ? u.nextElementSibling : u).after(c);
    }
  }
  function aoMudar(muts) {
    const f = fio();
    if (!f || !ligado() || !muts.some((m) =>
      (m.type === "childList" && m.target === f && m.addedNodes.length) ||
      (m.type === "attributes" && m.target.parentElement === f))) return;
    ordenar(); verificar(); conferirEnvios();
  }
  /** resposta na tela que a leitura ainda não conhece: lê o protocolo dela, uma vez */
  function verificar() {
    const f = fio(); if (!f || !carregou) return;   // a leitura da abertura ainda vai trazer
    for (const b of f.querySelectorAll(":scope > .m.joana[data-joana-id]")) {
      const s = seqDe(b), id = b.dataset.joanaId, prot = protDe(b); if (s === null || tentados.has(id)) continue;
      const c = cadeias.get(prot); if (c && c.eventos.has(s)) continue;
      tentados.add(id); completar(prot);
    }
  }
  let carregou = false;
  function abrir() { geracao++; const ger = geracao; carregou = false; carregar().finally(() => { if (ger === geracao) { carregou = true; verificar(); conferirEnvios(); } }); }

  // desenharMsgs só existe depois do script principal: iniciar() chama ligar(); o DOMContentLoaded é a garantia
  let ligada = false;
  function embrulhar() {
    const orig = window.desenharMsgs; if (ligada || typeof orig !== "function") return; ligada = true;
    window.desenharMsgs = function () { const r = orig.apply(this, arguments); g(abrir); return r; };
    Object.assign(window.desenharMsgs, orig);
    const st = document.createElement("style");
    st.textContent = ".ejh-falha{align-self:center;font-size:13px;color:var(--cinza);display:flex;align-items:center;gap:8px;flex-wrap:wrap}@media (pointer:coarse){.ejh-falha .bt{min-height:44px}}";
    document.head.appendChild(st);
    new MutationObserver(aoMudar).observe(document.body, {
      childList: true, subtree: true, attributes: true, attributeFilter: ["data-protocolo", "data-entrega"]
    });
  }
  if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", embrulhar); else embrulhar();

  window.EstudioJoanaHistorico = { VERSAO, ligar: embrulhar, carregar: abrir, procurar, protocolos: () => [...cadeias.keys()], novaConversa: () => { geracao++; carregou = true; },
    limpar: () => { geracao++; cadeias.clear(); tentados.clear(); dono = null; } };
})();
