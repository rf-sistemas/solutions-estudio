/* Aviso imediato no Solutions (PIL-03, ORD-20261223-GMC1VRVS, D1, 23/12/2026) — protótipo isolado, DESLIGADO até alguém chamar iniciar().
 *
 * Mostra na hora, a quem tem acesso ao projeto, que um desenvolvedor concluiu uma ordem ou ficou impedido. Não espera o ChatGPT nem usa modelo.
 *  - O sinal (Realtime da fila v0.3) só diz "leia a atividade N". O aviso sempre sai da leitura da Central (public.avisos_imediatos).
 *  - Um aviso por atividade, qualquer que seja o caminho: sinal, sinal repetido, reconexão, leitura periódica ou página recarregada.
 *  - Conclusão da ORDEM nunca vira conclusão da TAREFA: o estado do PTS aparece separado, como está no registro.
 *  - Fechar um aviso vale para a pessoa neste aparelho (localStorage: só números de atividade). Trocar de pessoa ou sair limpa a tela.
 * Só leitura. Não usa #aviso, não altera a Central "Hoje", o Acompanhamento nem a conversa. Contrato: CONTRATO.md.
 */
(function () {
  "use strict";
  if (window.EstudioAvisoImediato) return;
  const VERSAO = "0.2.1", FORMATO = "AVISO-IMEDIATO/1", PREF = "sol_avisoimediato_v1:";
  // saudavel 30 s (V-4, D3): se a conexão do Realtime morre sem fechar (troca de Wi-Fi, cabo solto), a leitura periódica traz o aviso em até 30 s.
  // raro (V-3): sem acesso (403/404), a leitura volta só a cada 5 min, sem faixa de erro e sem cartões.
  const TEMPOS = { saudavel: 30000, semSinal: 10000, limite: 4000, esperas: [1000, 2000, 4000, 8000, 15000, 30000], raro: 300000, visiveis: 3 };   // ms
  let T = TEMPOS;
  const RE_ORD = /^ORD-\d{8}-[0-9A-Z]{4,12}$/, RE_TSK = /^TSK-\d{8}-[0-9A-Z]{6}$/;
  const g = (f, p) => { try { return f(); } catch (_) { return p; } };
  const el = (tag, cls, texto) => { const e = document.createElement(tag); if (cls) e.className = cls; if (texto != null) e.textContent = texto; return e; };
  const agenteNome = (a) => (a === "dev1-claude" ? "Desenvolvedor 1" : /^desenvolvedor-([2-8])$/.test(a) ? "Desenvolvedor " + a.slice(-1) : a);
  const hora = (t) => new Date(t).toLocaleString("pt-BR", { timeZone: "America/Bahia", day: "2-digit", month: "2-digit", hour: "2-digit", minute: "2-digit", second: "2-digit" });
  const PTS = { criada: "criada", atribuida: "atribuída", em_execucao: "em execução", executada: "executada", em_teste: "em teste", aguardando_aprovacao: "aguardando aprovação", aprovada: "aprovada", publicada: "publicada", rejeitada: "rejeitada", cancelada: "cancelada", erro: "com erro" };
  const ORDEM = { pendente: "pendente", acionada: "acionada", recebida: "recebida", em_execucao: "em execução", impedida: "impedida", concluida: "concluída", cancelada: "cancelada", recusada: "recusada" };

  /** só entra na tela o que tem a forma do contrato; o resto é ignorado (nada é inventado) */
  function valido(a) {
    return !!a && Number.isSafeInteger(a.atividade) && a.atividade > 0 && (a.fase === "conclusao" || a.fase === "impedimento") && typeof a.agente === "string" && a.agente.length <= 60
      && Number.isFinite(Date.parse(a.em)) && !!a.ordem && RE_ORD.test(a.ordem.codigo) && !!a.tarefa && RE_TSK.test(a.tarefa.id) && !!a.projeto && !!a.projeto.id;
  }

  let S = null;   // a sessão de avisos atual; resposta que chega para outra sessão é descartada

  /** V-2/V-3 (D3): o que a recusa quer dizer. "sessao" = login vencido (401); "sem_acesso" = sem permissão ou sem a leitura no banco (403/404);
   *  o resto (rede, 5xx, tempo esgotado, resposta fora do contrato) é falha passageira. Uma fonte própria pode marcar e.tipo direto. */
  function tipoDoErro(e) {
    if (!e) return "falha"; if (e.tipo === "sessao" || e.tipo === "sem_acesso" || e.tipo === "falha") return e.tipo;
    if (e.status === 401 || /^PGRST30[1-3]$/.test(e.code || "")) return "sessao";
    if (e.status === 403 || e.status === 404 || e.code === "42501" || e.code === "PGRST202") return "sem_acesso";
    return "falha";
  }

  /** aoSessaoVencida: o Estúdio encerra a sessão (no index.html, sair("Sessão vencida. Entre de novo.")). Sem ela, o próprio aviso pede para entrar de novo. */
  function iniciar({ pessoa, fonte, destino, tempos, aoSessaoVencida } = {}) {
    parar(); T = { ...TEMPOS, ...tempos };   // tempos: só para teste e demonstração
    if (!pessoa || !fonte || typeof fonte.ler !== "function") throw new Error("aviso imediato: faltam pessoa ou fonte");
    const s = S = { pessoa: String(pessoa), fonte, aoSessaoVencida, sessaoVencida: false, semAcesso: false, avisos: new Map(), pend: new Map(), medidas: [], vistos: new Set(), completa: true, lendo: false, falhas: 0, ligado: false, aberto: false, timer: null, desligar: null };
    s.vistos = lerVistos(s);
    s.no = desenharBase(destino || document.body);
    s.aoVoltar = () => { if (document.visibilityState !== "hidden") pedirTudo(s); };
    s.aoGuardar = (e) => { if (e.key === PREF + s.pessoa) { s.vistos = lerVistos(s); desenhar(s); } };   // fechado em outra aba
    addEventListener("online", s.aoVoltar); document.addEventListener("visibilitychange", s.aoVoltar); addEventListener("storage", s.aoGuardar);
    if (typeof fonte.assinar === "function") {
      s.desligar = fonte.assinar((id) => sinal(s, id), (ligado) => { if (S !== s) return; s.ligado = !!ligado; if (ligado) pedirTudo(s); else agendar(s); });
    }
    bombear(s);
  }
  function parar() {
    const s = S; if (!s) return; S = null;
    clearTimeout(s.timer); removeEventListener("online", s.aoVoltar); document.removeEventListener("visibilitychange", s.aoVoltar); removeEventListener("storage", s.aoGuardar);
    g(() => s.desligar && s.desligar()); s.no.raiz.remove();
  }

  /* ---------- leitura ---------- */
  function sinal(s, id) {
    id = Number(id); if (S !== s || !Number.isSafeInteger(id) || id <= 0 || s.avisos.has(id)) return;
    if (!s.pend.has(id)) s.pend.set(id, performance.now());
    bombear(s);
  }
  function pedirTudo(s) { if (S !== s || s.sessaoVencida) return; s.completa = true; bombear(s); }
  function agendar(s, ms) { clearTimeout(s.timer); if (S === s && !s.sessaoVencida) s.timer = setTimeout(() => pedirTudo(s), ms ?? (s.semAcesso ? T.raro : s.ligado ? T.saudavel : T.semSinal)); }
  function comLimite(p) { let t; return Promise.race([p, new Promise((_, falha) => { t = setTimeout(() => falha(new Error("tempo esgotado")), T.limite); })]).finally(() => clearTimeout(t)); }
  /** uma leitura por vez; o que chega durante a leitura entra na próxima volta */
  async function bombear(s) {
    if (s.lendo || S !== s || s.sessaoVencida) return;
    s.lendo = true;
    try {
      while (S === s && (s.completa || s.pend.size)) {
        const tudo = s.completa, ids = [...s.pend.keys()].slice(0, 100), pedidoEm = performance.now();
        s.completa = false;
        const r = await comLimite(Promise.resolve(s.fonte.ler(tudo ? {} : { atividades: ids })));
        if (S !== s) return;   // saiu ou trocou de pessoa enquanto lia
        if (!r || r.formato !== FORMATO || !Array.isArray(r.avisos)) throw new Error("resposta fora do contrato");
        receber(s, r, tudo, pedidoEm);
        // o sinal foi atendido mesmo sem linha: a pessoa não pode ver ou não é aviso. Numa leitura completa, só os que ela trouxe.
        for (const id of ids) if (!tudo || s.avisos.has(id)) s.pend.delete(id);
        s.falhas = 0; s.semAcesso = false;
      }
      agendar(s);
    } catch (e) {
      if (S !== s) return;
      const tipo = tipoDoErro(e);
      if (tipo === "sessao") {   // V-2: para de ler, limpa os cartões e avisa; o Estúdio encerra a sessão (como o rest() faz no 401)
        s.sessaoVencida = true; s.avisos.clear(); s.pend.clear(); clearTimeout(s.timer);
        s.lendo = false; desenhar(s); if (typeof s.aoSessaoVencida === "function") g(() => s.aoSessaoVencida()); return;
      }
      if (tipo === "sem_acesso") {   // V-3: não é queda de rede. Sem faixa de erro, sem cartões (perdeu o acesso), e tenta raramente
        s.semAcesso = true; s.falhas = 0; s.avisos.clear(); s.pend.clear(); agendar(s, T.raro);
      } else {
        s.falhas++;   // os sinais pendentes ficam; a próxima tentativa lê tudo
        agendar(s, T.esperas[Math.min(s.falhas, T.esperas.length) - 1]);
      }
    } finally { s.lendo = false; if (S === s) desenhar(s); }
  }
  function receber(s, r, tudo, pedidoEm) {
    const chegou = performance.now(), novos = [];
    let lista = r.avisos.filter(valido); const ids = new Set(lista.map((a) => a.atividade));
    // V-5 (D3): a Central aceita repetir impedimento na mesma ordem. Um cartão por ordem e fase: fica o mais novo.
    const chave = (a) => a.ordem.codigo + "|" + a.fase, novo = new Map();
    for (const a of [...s.avisos.values(), ...lista]) { const k = chave(a); if (!novo.has(k) || novo.get(k) < a.atividade) novo.set(k, a.atividade); }
    for (const [id, a] of s.avisos) if (novo.get(chave(a)) !== id) s.avisos.delete(id);
    lista = lista.filter((a) => novo.get(chave(a)) === a.atividade);
    // leitura completa é a verdade: o que sumiu dela (permissão retirada, mais de 24 h) sai da tela; o que chegou depois do pedido fica
    if (tudo) for (const [id, a] of s.avisos) if (!ids.has(id) && a.recebido < pedidoEm && !(r.mais && lista.length && id < Math.min(...ids))) s.avisos.delete(id);
    for (const a of lista) {
      const antes = s.avisos.get(a.atividade);
      s.avisos.set(a.atividade, { ...a, recebido: antes ? antes.recebido : chegou });
      if (!antes && !s.vistos.has(a.atividade)) novos.push(a);
    }
    desenhar(s);
    if (novos.length) anunciar(s, novos);
    // medida sem depender do relógio do aparelho: idade do fato no servidor + tempo aqui. O trajeto da resposta fica entre as duas pontas.
    const idade = Date.parse(r.lido_em) - Math.max(...novos.map((a) => Date.parse(a.em)));
    if (novos.length && Number.isFinite(idade)) requestAnimationFrame(() => setTimeout(() => {
      if (S !== s) return; const agora = performance.now();
      s.medidas.push({ atividades: novos.map((a) => a.atividade), via: tudo ? "leitura" : "sinal", min_ms: Math.round(idade + agora - chegou), max_ms: Math.round(idade + agora - pedidoEm) });
      if (s.medidas.length > 200) s.medidas.shift();
    }, 0));
  }

  /* ---------- fechados neste aparelho ---------- */
  function lerVistos(s) { const l = g(() => JSON.parse(localStorage.getItem(PREF + s.pessoa) || "[]"), []); return new Set([...(Array.isArray(l) ? l : []), ...s.vistos]); }
  function fechar(s, ids) {
    ids.forEach((i) => s.vistos.add(i));
    g(() => localStorage.setItem(PREF + s.pessoa, JSON.stringify([...lerVistos(s)].sort((a, b) => a - b).slice(-500))));
    desenhar(s);
  }

  /* ---------- tela ---------- */
  const CSS = `.avim{position:fixed;top:70px;right:16px;width:min(380px,calc(100vw - 24px));max-height:calc(100dvh - 90px);display:flex;flex-direction:column;gap:8px;z-index:65;pointer-events:none;font-family:"Segoe UI",Inter,Arial,sans-serif;color:#0f1b33}
.avim[data-embutido]{position:static;width:100%;max-height:none}.avim *{box-sizing:border-box}
.avim-lista{display:flex;flex-direction:column;gap:8px}.avim-lista[data-aberta]{overflow:auto;border-radius:12px}.avim-c{pointer-events:auto;flex:none;background:#fff;border:1px solid #dbe3f2;border-radius:12px;padding:12px 48px 12px 14px;position:relative;box-shadow:0 2px 8px rgba(6,20,51,.14)}
.avim-t{font-size:15px;font-weight:700;line-height:1.3}.avim-c[data-fase=conclusao] .avim-t{color:#0c6b3a}.avim-c[data-fase=impedimento] .avim-t{color:#b3201f}
.avim-l{font-size:13px;line-height:1.45;color:#3d4d6d;overflow-wrap:anywhere}.avim-l b{color:#0f1b33;font-weight:600}
.avim button{font:inherit;cursor:pointer;border:0;background:none;pointer-events:auto}.avim-x{position:absolute;top:2px;right:2px;width:44px;height:44px;font-size:20px;line-height:1;color:#5a6b8c}
.avim-p{display:flex;gap:8px;justify-content:flex-end}.avim-p button{background:#fff;border:1px solid #dbe3f2;border-radius:10px;min-height:44px;padding:0 14px;font-size:13px;font-weight:600;color:#0a2a6b}
.avim button:focus-visible{outline:3px solid #2f6bff;outline-offset:-3px}.avim-s,.avim-v{pointer-events:auto;background:#fff3dd;color:#7a4900;border-radius:10px;padding:8px 12px;font-size:13px}
.avim-fala{position:absolute;width:1px;height:1px;overflow:hidden;clip-path:inset(50%)}.avim [hidden]{display:none}`;
  function desenharBase(destino) {
    if (!document.getElementById("avim-css")) { const st = el("style"); st.id = "avim-css"; st.textContent = CSS; document.head.appendChild(st); }
    const raiz = el("section", "avim"); raiz.setAttribute("aria-label", "Avisos dos desenvolvedores"); if (destino !== document.body) raiz.dataset.embutido = "1";
    const n = { raiz, falha: el("div", "avim-s", "Avisos imediatos sem conexão. Tentando de novo."), sessao: el("div", "avim-v", "Sua sessão venceu. Entre de novo para voltar a receber os avisos."), lista: el("div", "avim-lista"), pe: el("div", "avim-p"), mais: el("button"), todos: el("button", null, "Fechar todos"), fala: el("div", "avim-fala") };
    n.fala.setAttribute("role", "status"); n.mais.type = n.todos.type = "button"; n.falha.hidden = true; n.sessao.hidden = true; n.sessao.setAttribute("role", "alert"); n.pe.hidden = true;
    n.mais.onclick = () => { if (S) { S.aberto = !S.aberto; desenhar(S); } };
    n.todos.onclick = () => { if (S) fechar(S, [...S.avisos.keys()]); };
    n.pe.append(n.mais, n.todos); raiz.append(n.sessao, n.falha, n.lista, n.pe, n.fala); destino.appendChild(raiz); return n;
  }
  const titulo = (a) => (a.fase === "conclusao" ? "Ordem concluída" : "Impedimento na ordem");
  function cartao(s, a) {
    const c = el("article", "avim-c"); c.dataset.atividade = a.atividade; c.dataset.fase = a.fase;
    const linha = (rot, v) => { const p = el("div", "avim-l"); if (rot) p.append(el("b", null, rot + " ")); p.append(v); return p; };
    const x = el("button", "avim-x", "×"); x.type = "button"; x.setAttribute("aria-label", "Fechar aviso: " + titulo(a) + ", " + a.ordem.codigo); x.onclick = () => fechar(s, [a.atividade]);
    c.append(el("div", "avim-t", titulo(a)), linha(null, agenteNome(a.agente) + " · " + hora(a.em)), linha("Projeto", String(a.projeto.nome || a.projeto.id)), linha("Ordem", a.ordem.codigo));
    // o aviso é do momento do fato; se a ordem já andou depois (retomada, cancelada…), isso aparece
    if (a.ordem.estado !== (a.fase === "conclusao" ? "concluida" : "impedida")) c.append(linha("Ordem agora:", ORDEM[a.ordem.estado] || String(a.ordem.estado)));
    c.append(linha("Tarefa no PTS:", (PTS[a.tarefa.estado_pts] || String(a.tarefa.estado_pts)) + " (" + a.tarefa.id + ")"), x);
    return c;
  }
  function desenhar(s) {
    if (S !== s) return;
    const n = s.no, abertos = [...s.avisos.values()].filter((a) => !s.vistos.has(a.atividade)).sort((a, b) => b.atividade - a.atividade), cabem = matchMedia("(max-width:700px)").matches ? 1 : T.visiveis, mostrar = s.aberto ? abertos : abertos.slice(0, cabem);   // no celular, um por vez: não cobre a tela
    const atuais = new Map([...n.lista.children].map((c) => [Number(c.dataset.atividade), c]));
    const nos = mostrar.map((a) => { const v = JSON.stringify([a.ordem, a.tarefa, a.projeto]), c = atuais.get(a.atividade); if (c && c.avimV === v) return c; const m = cartao(s, a); m.avimV = v; return m; });
    if (nos.length !== n.lista.children.length || nos.some((c, i) => c !== n.lista.children[i])) {   // só mexe no que mudou: não rouba o foco nem repisca
      const foco = n.lista.contains(document.activeElement); n.lista.replaceChildren(...nos); if (foco && !n.lista.contains(document.activeElement)) { const b = n.lista.querySelector("button"); if (b) b.focus({ preventScroll: true }); }
    }
    const resto = abertos.length - cabem;
    if (resto <= 0) s.aberto = false;
    n.lista.toggleAttribute("data-aberta", s.aberto);
    n.pe.hidden = abertos.length < 2; n.mais.hidden = resto <= 0; n.mais.textContent = s.aberto ? "Ver menos" : "Ver mais " + resto; n.mais.setAttribute("aria-expanded", String(s.aberto));
    n.falha.hidden = s.falhas < 2 || s.semAcesso || s.sessaoVencida; n.sessao.hidden = !s.sessaoVencida || typeof s.aoSessaoVencida === "function";
  }
  function anunciar(s, novos) {
    s.no.fala.textContent = novos.length === 1 ? `${titulo(novos[0])}. ${agenteNome(novos[0].agente)}, ${novos[0].ordem.codigo}.` : `${novos.length} avisos novos dos desenvolvedores.`;
  }

  /* ---------- fonte real: Supabase (o SDK e o login que o Estúdio já usa) ---------- */
  const SDK = { src: "https://cdn.jsdelivr.net/npm/@supabase/supabase-js@2.120.0/dist/umd/supabase.js",
    integrity: "sha384-52qrr4g2otI6DO3GY9aVkrMvpcIQmZsUFXzMF3SqV/x7cWDxfdXmNBaNj1lio1MV" };   // o mesmo do conta.js e do estudio-joana-rapida.js
  function carregarSdk() {
    if (window.supabase && window.supabase.createClient) return Promise.resolve(window.supabase);
    return new Promise((ok, falha) => {
      const e = el("script"); e.src = SDK.src; e.integrity = SDK.integrity; e.crossOrigin = "anonymous";
      e.onload = () => (window.supabase && window.supabase.createClient ? ok(window.supabase) : falha(new Error("SDK"))); e.onerror = () => { e.remove(); falha(new Error("SDK")); };
      document.head.appendChild(e);
    });
  }
  /** token: () => access_token da pessoa, lido a cada uso (acompanha a renovação do login) */
  function fonteSupabase({ url, anon, token, sdk = carregarSdk }) {
    let cliente = null, n = 0, leitura = 0, negado = false, religar = null;   // negado (R-1): a última leitura deu 403/404
    const obter = async () => cliente || (cliente = (await sdk()).createClient(url, anon, { accessToken: async () => token() || null }));
    return {
      async ler(pedido) {
        const vez = ++leitura, c = await obter();
        for (let i = 0; ; i++) {
          const usado = token(), { data, error, status } = await c.rpc("avisos_imediatos", { p: pedido });
          if (!error) { if (vez === leitura && negado) { negado = false; if (religar) religar(); } return data; }
          const e = new Error(error.message || "falha"); e.status = status; e.code = error.code;   // o status decide (V-2/V-3)
          const tipo = tipoDoErro(e), agora = token();
          // R-2 (D3): o 401 é do login com que a leitura SAIU. Se o login foi renovado no caminho, lê de novo com o novo; a sessão nova não cai.
          if (tipo === "sessao" && agora && agora !== usado) { if (i < 2) continue; e.tipo = "falha"; }
          if (vez === leitura) negado = tipo === "sem_acesso";
          throw e;
        }
      },
      assinar(aoSinal, aoEstado) {
        let parado = false, canal = null, falhas = 0, timer = null;
        const cair = (c) => {
          if (parado || c !== canal) return;
          canal = null; aoEstado(false); g(() => cliente.removeChannel(c));
          tentarDepois();
        };
        // R-1 (D3): sem a leitura no banco (ou sem acesso), o Realtime também recusa. Tenta no mesmo ritmo raro da leitura; quando ela volta, religa na hora.
        const tentarDepois = () => { timer = setTimeout(conectar, negado ? T.raro : T.esperas[Math.min(falhas++, T.esperas.length - 1)]); };
        religar = () => { if (parado || !timer) return; clearTimeout(timer); falhas = 0; conectar(); };
        const conectar = async () => {
          timer = null; if (parado) return;
          try {
            const c = await obter(); if (parado) return;
            const ch = canal = c.channel("aviso-imediato-" + (++n));   // nome novo: nunca reaproveita canal inscrito
            const pronto = (ouvindo) => { if (!parado && ch === canal) { if (ouvindo) falhas = 0; aoEstado(true); } };   // R-1: só o "system" ok zera a espera; SUBSCRIBED também vem antes da recusa
            ch.on("postgres_changes", { event: "INSERT", schema: "prova_eventos", table: "dev_fila" }, ({ new: r }) => { if (!parado && ch === canal && r) aoSinal(r.atividade); })
              // SUBSCRIBED chega antes de o banco estar mesmo sendo ouvido; o "system" confirma. Em cada um, lê tudo de novo: o intervalo não perde nada.
              .on("system", {}, (m) => { if (!m || m.extension !== "postgres_changes") return; if (m.status === "ok") pronto(true); else cair(ch); })
              .subscribe((estado) => { if (estado === "SUBSCRIBED") pronto(); else if (estado === "CHANNEL_ERROR" || estado === "TIMED_OUT" || estado === "CLOSED") cair(ch); });
          } catch (_) { if (!parado) { aoEstado(false); tentarDepois(); } }
        };
        conectar();
        return () => { parado = true; religar = null; clearTimeout(timer); const c = canal; canal = null; if (c && cliente) g(() => cliente.removeChannel(c)); };
      },
    };
  }

  window.EstudioAvisoImediato = { VERSAO, FORMATO, iniciar, parar, fonteSupabase, medidas: () => (S ? S.medidas.map((m) => ({ ...m })) : []), estado: () => (S ? { ligado: S.ligado, falhas: S.falhas, avisos: S.avisos.size, sessaoVencida: S.sessaoVencida, semAcesso: S.semAcesso } : null) };
})();
