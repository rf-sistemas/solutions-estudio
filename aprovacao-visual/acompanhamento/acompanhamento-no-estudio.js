/*
 * "Acompanhamento D1–D8" no Solutions Estúdio (D6, 21/12/2026) — ponte de 1 linha, aplicada pelo D7.
 *
 *  - Acrescenta o item "Acompanhamento D1–D8" no menu de gestão (logo depois de "Desenvolvimento") e a vista
 *    correspondente. Não altera nenhuma vista existente: "Agentes", "Inteligências artificiais", "Desenvolvimento"
 *    e a Central (atividade.html) continuam como estão; o painel só LÊ as mesmas rotas que elas já usam.
 *  - Dados reais, com a sessão do operador: pts("/pts/v1/painel/central?dias=N") (Central), pts("/pts/v1/painel/resumo")
 *    (registro do PTS), rest("aprovacoes_classe"), rest("demandas") e, sem credencial, a atividade pública dos ramos
 *    claude/dN-* do GitHub (data-repos). Modo demonstração do Estúdio: nenhum dado fictício; o painel avisa.
 *  - O quadro (index.html) roda num iframe da mesma origem e nunca recebe token: só a entrada já lida.
 *  - Atualiza sozinho a cada data-intervalo segundos (padrão 60; 0 desliga) enquanto a vista estiver aberta e a aba visível.
 *    O operador muda no próprio quadro (desligada, 1, 2, 5 ou 15 min; fica no aparelho). data-antigo (minutos, padrão 10)
 *    é o limite para o quadro avisar "dados antigos"; com atualização ligada, vale o maior entre ele e 2 intervalos.
 *  - Registro de Agentes do D7: data-registro="<url de um JSON>" — lista de cadastros REGISTRO-AGENTES/2 (inteiros ou
 *    resumidos {id,apelido,papel,situacao}) ou objeto {agentes:[...]}. Só leitura.
 *  - Sugestões do Maestro do D1: data-maestro="<url de um JSON>" com a saída de distribuir() (MAESTRO-DISTRIBUICAO/1).
 *    data-maestro-cenario="A" escolhe um cenário de um arquivo de simulação ({A:{...},B1:{...}}); data-maestro-simulado="1"
 *    (ou campo "simulado": true no JSON) marca a leitura como SIMULAÇÃO no painel. O painel só mostra; nada é distribuído.
 *
 *  - Sessões manuais (monitoramento, 21/12): data-sessoes="/pts/v1/painel/sessoes?horas=48" (rota que o D1 publica na Central,
 *    lida com pts(); resposta {formato:"SESSAO-MANUAL/1", eventos:[…]}). Sem o atributo, o painel mostra a fonte como "pendente".
 *    data-sessoes-registrar="/pts/v1/sessoes" liga o botão "Sessão manual" para GRAVAR (POST pela Central, com a sessão do operador);
 *    sem ele, o botão fica indisponível no Estúdio (na prévia é só simulação). data-alerta-min (padrão 60) = minutos sem atualização
 *    de uma atividade aberta até o alerta ⚠ (a sessão pode combinar outro valor em proximo_sinal_min).
 *  - Resumo para a Joana: o quadro manda {tipo:"acompanhamento:resumo", resumo} quando é aberto; fica em AcompanhamentoNoEstudio.resumo().
 *
 *  - estado_operacional (D1, e8b99c1; 25/12): data-operacional="/pts/v1/painel/operacional" (rota que o D1 publica na Central e devolve o
 *    documento JOANA-OPERACIONAL/2; aceita ?cursor= e &tarefas=TSK-…,TSK-…). Com ela, cada atualização automática faz UMA leitura à Central (só o que mudou) em vez
 *    das quatro completas; as completas voltam a cada data-base-min (30), no "Atualizar agora" ou quando o documento não basta.
 *    Sem o atributo, tudo continua como antes, sem nenhuma consulta nova. Rota ausente ou recusada: volta sozinho às leituras completas.
 *
 * Uso: <script src="aprovacao-visual/acompanhamento/acompanhamento-no-estudio.js" data-acompanhamento="aprovacao-visual/acompanhamento/index.html"></script>
 * Reversão: tirar a linha. Só grava se data-sessoes-registrar estiver presente (e então só pela rota da Central); sem ele, não grava nada.
 */
(function () {
  "use strict";
  if (window.AcompanhamentoNoEstudio) return;                  // linha duplicada: não liga duas vezes
  const eu = document.currentScript;
  const ds = (eu && eu.dataset) || {};
  const SRC = ds.acompanhamento || "aprovacao-visual/acompanhamento/index.html";
  const ROTULO = ds.rotulo || "Acompanhamento D1–D8";
  const DIAS = Math.min(90, Math.max(1, Number(ds.dias) || 30));
  const PERMITIDOS = [0, 60, 120, 300, 900];
  const INTERVALO_PADRAO = ds.intervalo === "0" ? 0 : Math.max(30, Number(ds.intervalo) || 60);   // segundos
  const ANTIGO = Math.max(1, Number(ds.antigo) || 10);                                              // minutos
  let intervaloS = INTERVALO_PADRAO;
  const REPOS = String(ds.repos == null ? "rf-sistemas/solutions-estudio" : ds.repos).split(",").map((s) => s.trim()).filter((s) => /^[\w.-]+\/[\w.-]+$/.test(s));
  const REGISTRO = ds.registro || "";
  const MAESTRO = ds.maestro || "";
  const MAESTRO_CENARIO = ds.maestroCenario || "";
  const MAESTRO_SIMULADO = ds.maestroSimulado === "1";
  const caminho = (v) => (/^\/pts\/v1\/[\w/?=&.-]+$/.test(String(v || "")) ? String(v) : "");   // só rotas da Central (pts), nada de URL externa
  const SESSOES = caminho(ds.sessoes);
  const SESSOES_REGISTRAR = caminho(ds.sessoesRegistrar);
  const ALERTA_MIN = Math.min(1440, Math.max(5, Number(ds.alertaMin) || 60));
  const OPERACIONAL = caminho(ds.operacional);
  const BASE_MIN = Math.min(240, Math.max(5, Number(ds.baseMin) || 30));
  const consultas = { central: 0, operacional: 0, github: 0 };   // contagem desta página, para conferência
  let base = null, opAnterior = null, proximo = null, opRecusada = null, emVoo = null, modulo = null;
  const PAGINAS = 4;   // teto por atualização: nunca mais leituras que as 4 completas que elas substituem
  const revistos = new Set();
  let ultimoResumo = null;
  const ICONE = '<circle cx="8" cy="8" r="3"/><circle cx="16" cy="8" r="3"/><path d="M3 20a5 5 0 0 1 10 0M11 20a5 5 0 0 1 10 0"/>';
  const ALVO = location.origin && location.origin !== "null" ? location.origin : "*";
  let quadro = null, relogio = null, repoCache = { em: 0, dados: null, situacao: null };
  const datasRamos = {};   // repo → { ramo: {sha, em} }: a data de um commit não muda, então só se pergunta uma vez

  /* global MENU, VISTAS, I, E, desenharMenu, demo, pts, rest, ir */   // declarados pelo script principal do Estúdio (opcionais)

  function ligar() {
    if (typeof MENU === "undefined" || typeof VISTAS === "undefined") return false;
    if (!MENU.some((m) => m[0] === "acompanhamento")) {
      const i = MENU.findIndex((m) => m[0] === "dev");
      MENU.splice(i < 0 ? MENU.length : i + 1, 0, ["acompanhamento", ROTULO]);
    }
    if (typeof I === "object" && I && !I.acompanhamento) I.acompanhamento = ICONE;
    VISTAS.acompanhamento = vista;
    try { if (typeof E === "object" && E && E.projetos && typeof desenharMenu === "function") desenharMenu(); } catch (_) {}
    return true;
  }

  async function vista(v) {
    pararRelogio();
    v.innerHTML = `<iframe title="${ROTULO}" src="${SRC}?modo=estudio" style="border:0;width:100%;height:calc(100dvh - 60px - 36px);min-height:520px;display:block;border-radius:14px;background:#eef2f8"></iframe>`;
    quadro = v.querySelector("iframe");
  }

  function ainda() { return quadro && quadro.isConnected; }
  function enviar(m) { if (ainda() && quadro.contentWindow) quadro.contentWindow.postMessage(m, ALVO); }
  function pararRelogio() { if (relogio) clearInterval(relogio); relogio = null; }

  /* Sinal dos ramos claude/dN-*. A lista geral de envios do repositório passou a ser tomada pelos envios automáticos da ponte (ponte-agentes),
     que escondiam o D4 ao D8. Agora: 1 leitura da lista de ramos; a data só é pedida para o ramo cujo commit mudou. */
  const github = async (r, cam) => {
    consultas.github++;
    const x = await fetch(`https://api.github.com/repos/${r}/${cam}`, { headers: { Accept: "application/vnd.github+json" }, credentials: "omit" });
    if (!x.ok) throw new Error(r + " " + x.status);
    return x.json();
  };
  const guardaRamos = (r, v) => { const k = "sol-d6-acomp-ramos-" + r; try { if (v) localStorage.setItem(k, JSON.stringify(v)); else return JSON.parse(localStorage.getItem(k) || "null"); } catch (_) {} return null; };
  async function lerRamos(r) {
    const refs = (await github(r, "git/matching-refs/heads/claude/d")).map((x) => ({ ramo: String(x.ref || "").replace(/^refs\/heads\//, ""), sha: x.object && x.object.sha }))
      .filter((x) => /^claude\/d[1-8]-/.test(x.ramo) && x.sha);
    let conhecidos = datasRamos[r] || guardaRamos(r);
    let procurar;
    if (conhecidos) procurar = refs.filter((x) => !conhecidos[x.ramo] || conhecidos[x.ramo].sha !== x.sha);
    else {   // primeira vez neste aparelho: a data de criação já responde pelos ramos com um só envio; dos demais, os 2 mais novos de cada um
      const criacoes = Object.fromEntries((await github(r, "activity?per_page=100&activity_type=branch_creation")).map((a) => [String(a.ref || "").replace(/^refs\/heads\//, ""), a]));
      conhecidos = {}; const porDev = {};
      for (const x of refs) {
        const c = criacoes[x.ramo];
        conhecidos[x.ramo] = { sha: x.sha, em: c && c.after === x.sha ? c.timestamp : null };
        if (c && c.after !== x.sha) (porDev[x.ramo.slice(7, 9)] = porDev[x.ramo.slice(7, 9)] || []).push({ ...x, criado: c.timestamp });
      }
      procurar = Object.values(porDev).flatMap((l) => l.sort((a, b) => Date.parse(b.criado) - Date.parse(a.criado)).slice(0, 2));
    }
    for (const x of procurar.slice(0, 16)) {
      let c; try { c = await github(r, "commits/" + x.sha); } catch (e) { break; }   // limite do GitHub: fica o que já se sabe; o resto na próxima
      conhecidos[x.ramo] = { sha: x.sha, em: (c.commit && c.commit.committer && c.commit.committer.date) || null, titulo: String((c.commit && c.commit.message) || "").split("\n")[0].slice(0, 140) };
    }
    const vivos = new Set(refs.map((x) => x.ramo));
    for (const k of Object.keys(conhecidos)) if (!vivos.has(k)) delete conhecidos[k];
    datasRamos[r] = conhecidos; guardaRamos(r, conhecidos);
    return Object.entries(conhecidos).filter(([, v]) => v.em).map(([ramo, v]) => ({ repo: r, ramo, sha: v.sha, em: v.em, titulo: v.titulo || "" }));
  }
  async function lerRepos() {
    if (!REPOS.length) return { dados: [], situacao: null };
    if (repoCache.dados && Date.now() - repoCache.em < 5 * 60000) return repoCache;   // GitHub sem credencial: 60 leituras/h
    const dados = [], falhas = [];
    for (const r of REPOS) { try { dados.push(...await lerRamos(r)); } catch (e) { falhas.push(/ \d+$/.test(e.message) ? e.message : r + " sem rede"); } }
    repoCache = { em: Date.now(), dados, situacao: falhas.length ? "falha: " + falhas.join(", ") : null };
    return repoCache;
  }

  /* ---- estado_operacional: o módulo de junção só é carregado quando a rota está ligada ---- */
  function carregarModulo() {
    if (window.EstadoOperacional) return Promise.resolve(window.EstadoOperacional);
    modulo = modulo || new Promise((ok, falha) => {
      const s = document.createElement("script"); s.src = SRC.replace(/[^/]*$/, "") + "operacional/estado-operacional.js";
      s.onload = () => ok(window.EstadoOperacional); s.onerror = () => { modulo = null; falha(new Error("módulo do estado_operacional não carregou")); }; document.head.appendChild(s);
    });
    return modulo;
  }
  async function lerOperacional(cursor, central) {
    const M = await carregarModulo();
    consultas.operacional++;
    const q = [cursor ? "cursor=" + encodeURIComponent(cursor) : "", M.tarefasImpedidas(central).length ? "tarefas=" + M.tarefasImpedidas(central).join(",") : ""].filter(Boolean).join("&");
    const r = await pts(OPERACIONAL + (q ? (OPERACIONAL.includes("?") ? "&" : "?") + q : ""));
    if (r.status !== 200) { if ([401, 403, 404, 501].includes(r.status)) opRecusada = r.status; if (r.status === 400 || r.status === 422) proximo = null;   // cursor recusado: recomeça sem ele
      throw new Error("respondeu " + r.status); }
    if (!M.valido(r.j)) throw new Error("formato não reconhecido (esperado " + M.FORMATO + ")");
    return r.j;
  }
  const hora = (t) => new Date(t).toLocaleTimeString("pt-BR", { hour: "2-digit", minute: "2-digit" });

  /** uma leitura por vez: pedidos simultâneos (relógio, abrir a vista, botão) esperam a mesma */
  function ler(completa) {
    if (emVoo) return emVoo;
    emVoo = lerAgora(completa === true).finally(() => { emVoo = null; });
    return emVoo;
  }

  async function lerAgora(completa) {
    if (!ainda()) return pararRelogio();
    if (typeof demo !== "undefined" && demo) { enviar({ tipo: "acompanhamento:aviso", texto: "Modo demonstração do Estúdio: o acompanhamento só mostra dados reais da Central. Entre com a sua conta para ver." }); return; }
    if (typeof pts !== "function" || typeof rest !== "function") { enviar({ tipo: "acompanhamento:aviso", texto: "Esta versão do Estúdio não tem as rotas da Central disponíveis para o painel." }); return; }
    const fontes = [];
    let n = 0;   // fontes na ordem fixa da lista, não na ordem em que respondem
    const tentar = async (nome, f) => { const i = n++; try { const r = await f(); fontes[i] = { nome, situacao: "ok", detalhe: r.detalhe }; return r.dados; } catch (e) { fontes[i] = { nome, situacao: "falha", detalhe: String((e && e.message) || e).slice(0, 120) }; return null; } };
    const ptsC = (u) => { consultas.central++; return pts(u); }, restC = (u) => { consultas.central++; return rest(u); };
    // com o estado_operacional ligado: primeiro só o que mudou; a leitura completa só se ela venceu, se foi pedida ou se o documento não basta
    if (completa) opRecusada = null;
    let op = null, falhaOp = null, porque = null;
    const usarOp = !!OPERACIONAL && !opRecusada;
    const baseVale = !!base && !completa && Date.now() - base.em < BASE_MIN * 60000;
    // sem nenhuma leitura completa ainda, ela vem primeiro: é dela que saem as tarefas com ordem impedida a perguntar
    const opDepois = usarOp && !base;
    if (usarOp && !opDepois) {
      try {
        for (let pag = 1; ; pag++) {
          const doc = await lerOperacional(proximo, base.central), enviado = proximo;
          if (baseVale) {
            const j = window.EstadoOperacional.juntar(base.central, doc, opAnterior, enviado);
            porque = j.rever.find((x) => !revistos.has(x)) || null;   // o mesmo motivo não refaz a leitura completa duas vezes
            for (const x of j.rever) if (/^a ordem /.test(x)) revistos.add(x);   // uma leitura completa responde por todas de uma vez
            if (!porque) { base.central = j.central; proximo = doc.cursor || null; opAnterior = doc; }   // o cursor só anda com a página já somada
          }
          op = doc;
          if (!baseVale || porque || doc.ha_mais !== true || pag >= PAGINAS) break;   // o que faltar segue na próxima atualização, do mesmo ponto
        }
      } catch (e) { op = null; falhaOp = String((e && e.message) || e).slice(0, 120); }   // resposta perdida: o cursor fica onde estava
    }
    const soNovidades = !!op && baseVale && !porque;
    const lerJson = async (url) => { const x = await fetch(url, { credentials: "same-origin", cache: "no-store" }); if (!x.ok) throw new Error("respondeu " + x.status); return x.json(); };
    const guardada = (nome, dados, detalhe) => { fontes[n++] = { nome, situacao: "ok", detalhe }; return Promise.resolve(dados); };
    const as = soNovidades ? "leitura completa às " + hora(base.em) : "";
    let [central, resumo, classes, demandas, repo, registro, maestro, sessoes] = await Promise.all([
      ...(soNovidades ? [
        guardada("Central (ordens, fases, alertas, canais)", base.central, (base.central.ordens || []).length + " ordens · " + as + " + novidades do estado_operacional"),
        guardada("Registro do PTS (agentes, tarefas, decisões)", base.resumo, as),
        guardada("Classificação das decisões", base.classes, as),
        guardada("Demandas da Joana", base.demandas, as),
      ] : [
      tentar("Central (ordens, fases, alertas, canais)", async () => {
        let r = await ptsC("/pts/v1/painel/central?dias=" + DIAS);
        if (r.status !== 200 && DIAS !== 7) r = await ptsC("/pts/v1/painel/central?dias=7");
        if (r.status !== 200) throw new Error("respondeu " + r.status);
        return { dados: r.j, detalhe: (r.j.ordens || []).length + " ordens" };
      }),
      tentar("Registro do PTS (agentes, tarefas, decisões)", async () => {
        const r = await ptsC("/pts/v1/painel/resumo"); if (r.status !== 200) throw new Error("respondeu " + r.status);
        return { dados: r.j, detalhe: (r.j.agentes || []).length + " agentes, " + (r.j.tarefas || []).length + " tarefas" };
      }),
      tentar("Classificação das decisões", async () => { const d = await restC("aprovacoes_classe?select=decisao,classe,id&order=id.desc"); return { dados: d, detalhe: d.length + " registros" }; }),
      tentar("Demandas da Joana", async () => { const d = await restC("demandas?select=id,projeto,titulo,tipo,prioridade,status,origem,criado_em,atualizado_em&order=id"); return { dados: d, detalhe: d.length + " demandas" }; }),
      ]),
      tentar("Repositórios (ramos claude/dN-*)", async () => { const r = await lerRepos(); if (r.situacao) throw new Error(r.situacao); return { dados: r.dados, detalhe: r.dados.length + " envios recentes em " + REPOS.join(", ") }; }),
      REGISTRO ? tentar("Registro de Agentes (D7)", async () => {
        const j = await lerJson(REGISTRO); const d = Array.isArray(j) ? j : j && Array.isArray(j.agentes) ? j.agentes : null;
        if (!d) throw new Error("formato não reconhecido"); return { dados: d, detalhe: d.length + " cadastros" };
      }) : Promise.resolve(null),
      MAESTRO ? tentar("Sugestões do Maestro (D1)", async () => {
        let j = await lerJson(MAESTRO); if (MAESTRO_CENARIO) j = j && j[MAESTRO_CENARIO];
        if (!j || !Array.isArray(j.agentes)) throw new Error("formato não reconhecido (esperado MAESTRO-DISTRIBUICAO/1)");
        const simulado = MAESTRO_SIMULADO || j.simulado === true;
        return { dados: Object.assign({}, j, { simulado }), detalhe: (simulado ? "SIMULAÇÃO · " : "") + (j.versao || "?") + " · " + (j.sugestoes || []).length + " sugestão(ões)" + (MAESTRO_CENARIO ? " · cenário " + MAESTRO_CENARIO : "") };
      }) : Promise.resolve(null),
      SESSOES ? tentar("Sessões manuais (D1/D4)", async () => {
        const r = await pts(SESSOES); if (r.status !== 200) throw new Error("respondeu " + r.status);
        const ev = r.j && Array.isArray(r.j.eventos) ? r.j.eventos : null;
        if (!ev || (r.j.formato && r.j.formato !== "SESSAO-MANUAL/1")) throw new Error("formato não reconhecido (esperado SESSAO-MANUAL/1)");
        return { dados: ev, detalhe: ev.length + " evento(s)" };
      }) : (fontes[n++] = { nome: "Sessões manuais (D1/D4)", situacao: "pendente", detalhe: "rota de leitura do D1 ainda não publicada (data-sessoes); trabalho fora do Maestro não aparece" }, Promise.resolve(null)),
    ]);
    if (opDepois && central) try { op = await lerOperacional(proximo, central); } catch (e) { falhaOp = String((e && e.message) || e).slice(0, 120); }
    if (!soNovidades) {
      // resposta perdida do estado_operacional: a completa de agora serve de base e a próxima leitura repete do mesmo cursor
      // só guarda uma leitura completa sem falhas; senão a próxima atualização lê tudo de novo, como sempre foi
      base = (op || proximo) && central && resumo && classes && demandas ? { em: Date.now(), central, resumo, classes, demandas } : null;
      if (op && central) { central = window.EstadoOperacional.juntar(central, op, null).central; if (base) base.central = central; }
    }
    if (op && !soNovidades) { opAnterior = op; proximo = op.cursor || null; }
    if (OPERACIONAL) fontes.push(op ? { nome: "estado_operacional (D1)", situacao: "ok", detalhe: (op.agentes || []).length + " agentes" + (op.ha_mais ? " · há mais novidades, seguem na próxima atualização" : "") + (porque ? " · leitura completa refeita: " + porque : "") }
      : { nome: "estado_operacional (D1)", situacao: "falha", detalhe: (falhaOp || (opRecusada ? "respondeu " + opRecusada : "não lido")) + "; usando as leituras completas" + (opRecusada ? ' (nova tentativa no "Atualizar agora")' : "") });
    if (!ainda()) return;
    enviar({ tipo: "acompanhamento:entrada", entrada: { agora: new Date().toISOString(), central, resumo, classes, demandas, repositorio: repo, registro, maestro, operacional: op, sessoes: sessoes || [], fontes: fontes.filter(Boolean),
      alertaSemAtualizacaoMin: ALERTA_MIN, config: { intervaloS, antigoMin: ANTIGO },
      registrar: SESSOES_REGISTRAR ? { modo: "real" } : { modo: "off", motivo: "a gravação pelo painel não está ligada (data-sessoes-registrar); registre pelo canal do D4 ou pelo MCP do D1." } } });
  }

  async function gravarSessao(evento) {
    if (!SESSOES_REGISTRAR || typeof pts !== "function" || (typeof demo !== "undefined" && demo)) return { ok: false, erro: "gravação desligada" };
    try {
      const r = await pts(SESSOES_REGISTRAR, { method: "POST", body: JSON.stringify(evento) });
      const ok = r.status >= 200 && r.status < 300 && r.j && r.j.ok !== false;
      enviar({ tipo: "acompanhamento:aviso", texto: ok ? "Sessão manual registrada (" + evento.dev + " · " + evento.tipo + ")." : "A Central recusou o registro: " + String((r.j && r.j.erro) || r.status).slice(0, 160) });
      if (ok) Promise.resolve(emVoo).then(() => ler());   // uma leitura já em curso pode ser anterior ao registro
      return { ok, status: r.status };
    } catch (e) { enviar({ tipo: "acompanhamento:aviso", texto: "Sem resposta da Central ao registrar a sessão." }); return { ok: false }; }
  }

  function armar() {   // (re)liga o relógio com o intervalo escolhido; 0 = só "Atualizar agora"
    pararRelogio();
    if (intervaloS > 0) relogio = setInterval(() => { if (!ainda()) return pararRelogio(); if (document.visibilityState === "visible") ler(); }, intervaloS * 1000);
  }
  window.addEventListener("message", (e) => {
    if (!ainda() || e.source !== quadro.contentWindow) return;
    const t = e.data && e.data.tipo;
    if (t === "acompanhamento:pronto") { const v = Number(e.data.segundos); if (e.data.segundos != null && PERMITIDOS.includes(v)) intervaloS = v; ler(); armar(); }
    if (t === "acompanhamento:intervalo") { const v = Number(e.data.segundos); if (PERMITIDOS.includes(v)) { intervaloS = v; armar(); } }
    if (t === "acompanhamento:atualizar") { repoCache.em = 0; ler(true); }
    if (t === "acompanhamento:sessao" && e.data.evento) gravarSessao(e.data.evento);
    if (t === "acompanhamento:resumo" && e.data.resumo) ultimoResumo = e.data.resumo;
  });

  if (!ligar()) document.addEventListener("DOMContentLoaded", () => { if (!ligar()) setTimeout(ligar, 0); });
  window.AcompanhamentoNoEstudio = { versao: "7", intervalo: () => intervaloS, armado: () => !!relogio, abrir: () => (typeof ir === "function" ? ir("acompanhamento") : null), ler,
    consultas: () => ({ ...consultas }), operacional: { leitura: OPERACIONAL || null, baseMin: BASE_MIN },
    resumo: () => ultimoResumo, sessoes: { leitura: SESSOES || null, gravacao: SESSOES_REGISTRAR || null, alertaMin: ALERTA_MIN } };
})();
