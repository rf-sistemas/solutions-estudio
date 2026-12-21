/*
 * Conexões da etapa 8 (D6, Demanda nº 20) — o ÚNICO ponto que muda quando a simulação der lugar ao D4 real.
 *
 *   conexao = await DemandasConexoes.simuladas({...})   // hoje: C-2, canal do D4, IAP, Joana, Maestro e equipe em memória
 *   conexao = await DemandasConexoes.reais({...})       // depois: rotas do C-2 e cliente do canal do D4 (cliente-estudio.mjs)
 *
 * As duas devolvem a mesma forma:
 *   { tipo, c2: { registrar(corpo), historico(q), chavePublica }, cliente, lerAnexo, iap|null, simular|null }
 *   - c2.registrar recebe o corpo do contrato sol.aprovacoes-visuais/1 (sem "por": quem decide vem da sessão).
 *   - cliente = a API de cliente-estudio.mjs do D4 (meusPedidos, enviarAnexo, enviarPedido, enviarMensagem, pedirCorrecao,
 *     acompanhar, ligarTrabalho); o adaptador do canal (d4/canal-joana-d4.mjs) roda por cima dela nos dois casos.
 *   - simular = só na simulação: os atores que no D4 real são pessoas/agentes (Joana responde, Maestro encaminha, equipe entrega).
 *
 * aplicarEventos(): lê os eventos do pedido no D4 e leva cada um ao fluxo da demanda (organizada, encaminhada, andamento,
 * impedimento, entrega). É o MESMO caminho na simulação e no real: a página nunca muda o estado “por fora” do canal.
 */
(function (raiz) {
  "use strict";
  const NODE = typeof module === "object" && module.exports;
  const C2 = NODE ? require("./c2/servidor-aprovacoes-simulado.js") : raiz.C2Aprovacoes;
  const SD4 = NODE ? require("./simulacao/servidor-d4-simulado.js") : raiz.ServidorD4Simulado;
  const SIM = NODE ? require("./simulacao/ia-joana-simuladas.js") : raiz.SimulacaoIAJoana;
  const RE_COMMIT = /commit=([0-9a-f]{40})\b/, RE_TELA = /tela=(sha256:[0-9a-f]{64})\b/;
  const falha = (status, erro) => Object.assign(new Error(erro), { codigo: status, status });

  /** papel no cadastro do D4 a partir de data-revisores: revisor decide (dono); os outros desenvolvem */
  const acessosDe = (pessoas, revisores) => Object.fromEntries(pessoas.filter(Boolean).map((p) => [p, revisores.includes(p) ? "dono" : "desenvolvimento"]));

  /**
   * SIMULADA. pessoa = função que devolve quem está usando agora (o login no Estúdio; o seletor no protótipo).
   * acessos = cadastro {pessoa: papel}; revisores = quem decide (C-1). Nada sai do aparelho; a chave do C-2 nasce aqui e some ao fechar.
   */
  async function simuladas({ pessoa, acessos = {}, revisores = [], transcricoes = {}, relogio } = {}) {
    const quem = typeof pessoa === "function" ? pessoa : () => pessoa;
    const servidorC2 = await C2.criarServidorAprovacoes({ acessos, revisores, ...(relogio ? { relogio } : {}) });
    const d4 = SD4.criarServidorD4Simulado({ pessoa: quem(), acessos, guarda: servidorC2, ...(relogio ? { relogio } : {}) });
    const iap = SIM.criarIAPSimulada({ transcricoes });
    return {
      tipo: "simulada", servidorC2, d4,
      c2: { registrar: (corpo) => servidorC2.registrar({ pessoa: quem() }, corpo), historico: (q) => servidorC2.historico({ pessoa: quem() }, q), get chavePublica() { return servidorC2.chavePublica; } },
      cliente: d4.cliente, lerAnexo: d4.lerAnexo, iap,
      simular: {
        joana(protocolo, d) {   // a Joana real responde pelo MCP do D4; aqui organiza pelas regras simples e responde no pedido
          const org = SIM.organizarSimulada({ orientacao: d.orientacao.texto, transcricao: d.transcricao && d.transcricao.texto, observacoes: d.observacoes, rotear: iap.rotear });
          if (!org) throw falha(422, "A Joana precisa de uma orientação escrita ou transcrita.");
          return d4.atores.joanaResponder(protocolo, org);
        },
        aprovacaoNoPedido: (protocolo, recibo) => d4.atores.registrarAprovacao(protocolo, recibo),
        maestro: (protocolo, args) => d4.atores.maestroEncaminhar(protocolo, args),
        andamento: (protocolo) => d4.atores.equipeAndamento(protocolo),
        impedimento: (protocolo) => d4.atores.equipeImpedimento(protocolo),
        /** entrega com a linha ENTREGA do D4 + tela=<hash da nova tela> (proposta: a equipe importa a tela na marcação) */
        entregar(protocolo, { repo, ramo, commit, tela }) {
          const e = d4.atores.equipeEntregar(protocolo, { repo, ramo, commit });
          if (tela) { e.tela = tela; e.linha += " tela=" + tela; }
          return e;
        },
      },
    };
  }

  /** Cliente HTTP do C-2 (rotas propostas em c2/CONTRATO-C2-APROVACOES.md). token() = JWT da sessão do Estúdio. */
  function clienteC2Http({ base = "", token, fetch: f = raiz.fetch && raiz.fetch.bind(raiz) } = {}) {
    if (typeof token !== "function") throw falha(400, "C-2 real sem token da sessão");
    if (typeof f !== "function") throw falha(400, "C-2 real sem fetch");
    async function chamar(metodo, caminho, corpo) {
      let r;
      try {
        const t = await token(); if (!t) return { ok: false, status: 401, erro: "sem sessão" };
        r = await f(base + caminho, { method: metodo, headers: { "content-type": "application/json", authorization: "Bearer " + t }, ...(corpo ? { body: JSON.stringify(corpo) } : {}) });
      } catch (e) { return { ok: false, status: 0, erro: "sem conexão com o servidor de aprovações (" + (e && e.message) + ")" }; }
      let j = {}; try { j = await r.json(); } catch (_) { /* corpo vazio */ }
      return { ...j, ok: r.status >= 200 && r.status < 300, status: r.status, ...(r.status >= 300 && !j.erro ? { erro: "servidor de aprovações respondeu " + r.status } : {}) };
    }
    const c = {
      chavePublica: null,
      registrar: (corpo) => chamar("POST", "/estudio/v1/aprovacoes", corpo),
      historico: ({ projeto, revisao } = {}) => chamar("GET", "/estudio/v1/aprovacoes?" + new URLSearchParams({ projeto: projeto || "", ...(revisao ? { revisao } : {}) })),
      async carregarChave() {
        const r = await chamar("GET", "/estudio/v1/aprovacoes/chave");
        const chave = r.chave || r.chave_publica;   // D4 v5 (rota/aprovacoes.ts) devolve {kid, chave}
        if (!r.ok || !chave) throw falha(r.status || 503, r.erro || "chave pública do servidor de aprovações indisponível");
        c.chavePublica = chave; c.kid = r.kid; return r;
      },
    };
    return c;
  }

  /**
   * REAL (pronto, desligado até o D4 publicar as rotas). cliente = criarCliente(...) de joana-estudio-d4/nucleo/cliente-estudio.mjs.
   * iap = cliente da IA própria (ia/cliente-ia-solutions.js) ou null: sem IAP a orientação escrita segue sozinha.
   */
  async function reais({ base = "", token, fetch: f, cliente, lerAnexo = null, iap = null, idLogin = null } = {}) {
    for (const k of ["meusPedidos", "enviarAnexo", "enviarPedido", "pedirCorrecao", "acompanhar"]) if (!cliente || typeof cliente[k] !== "function") throw falha(503, "conexão real do D4 não configurada (falta o cliente do canal: " + k + ")");
    // D4 v5 (4040970): o próprio cliente do canal fala com o C-2 (mesma sessão, mesmo endereço) — preferido; sem ele, o cliente HTTP daqui
    const c2 = typeof cliente.registrarAprovacao === "function" ? c2DoCliente(cliente) : clienteC2Http({ base, token, fetch: f });
    await c2.carregarChave();
    return { tipo: "real", c2, cliente, lerAnexo, idLogin: typeof idLogin === "function" ? idLogin : () => idLogin, iap: iap && typeof iap.transcrever === "function" ? iap : null, simular: null };
  }

  /** C-2 pelo cliente do D4 v5 (registrarAprovacao, historicoAprovacoes, chaveAprovacoes) na forma de c2 desta página */
  function c2DoCliente(cliente) {
    const c = {
      chavePublica: null,
      registrar: (corpo) => cliente.registrarAprovacao(corpo),
      historico: ({ projeto, revisao } = {}) => cliente.historicoAprovacoes(projeto, revisao),
      async carregarChave() {
        const r = await cliente.chaveAprovacoes(); const chave = r && (r.chave || r.chave_publica);
        if (!r || !r.ok || !chave) throw falha((r && r.status) || 503, (r && r.erro) || "chave pública do servidor de aprovações indisponível");
        c.chavePublica = chave; c.kid = r.kid; return r;
      },
    };
    return c;
  }

  /**
   * A Joana real responde em TEXTO (estudio_responder do D4). Uma resposta é a solicitação organizada quando traz o bloco combinado:
   *   Título: …            (obrigatório)
   *   Descrição: …         (opcional; sem ela, a descrição é a própria orientação)
   *   Critérios de aceite: (obrigatório) e depois "1. …", "2. …"
   *   Prioridade: baixa|normal|alta|urgente · destino sugerido: D4|D6|D7|D8   (opcional: normal e o destino da demanda)
   * Qualquer outra resposta (uma pergunta, um aviso) é conversa: aparece no painel e a demanda continua esperando. Devolve null nesse caso.
   */
  function organizadaDoTexto(texto, { destinoPadrao = "D6", descricaoPadrao = "" } = {}) {
    const t = String(texto || "").replace(/\r/g, ""), L = t.split("\n").map((x) => x.trim());
    const campo = (re) => { const l = L.find((x) => re.test(x)); return l ? l.replace(re, "").trim() : ""; };
    const titulo = campo(/^t[ií]tulo\s*:\s*/i);
    const i = L.findIndex((x) => /^crit[ée]rios( de aceite)?\s*:?\s*$/i.test(x));
    if (!titulo || i < 0) return null;
    const criterios = [];
    for (const x of L.slice(i + 1)) { const m = x.match(/^\d+[.)-]\s*(.+)$/); if (m) criterios.push(m[1].trim()); else if (criterios.length && x) break; }
    if (!criterios.length) return null;
    const pr = (t.match(/prioridade\s*:\s*(baixa|normal|alta|urgente)/i) || [])[1], de = (t.match(/destino[^:\n]*:\s*(D[4678])\b/i) || [])[1];
    return { titulo: titulo.slice(0, 120), descricao: (campo(/^descri[çc][ãa]o\s*:\s*/i) || descricaoPadrao || titulo).slice(0, 4000), criterios: criterios.slice(0, 10).map((c) => c.slice(0, 300)),
      prioridade: pr ? pr.toLowerCase() : "normal", destino: de ? de.toUpperCase() : destinoPadrao };
  }
  const INFORMATIVOS = ["pedido", "mensagem_solicitante", "aprovacao_visual", "correcao_solicitada", "revisao", "aprovado"];
  const RE_TRAB = /^AGD-\d{8}-\d{4}$/;

  /**
   * Leva os eventos do pedido (cliente.acompanhar) ao fluxo. protocolo = o DEM-… do pedido (antes da Joana a demanda ainda não o tem). ja = Set de "protocolo#seq" já aplicados (a página guarda).
   * telaEntregue(d, evento) → {hash, rotulo} da nova tela, ou null se ela ainda não chegou à marcação (a entrega espera).
   * Devolve { aplicados:[tipo], esperando:[motivo], recusados:[motivo] }.
   */
  async function aplicarEventos(fluxo, d, eventos, { protocolo = null, ja = new Set(), telaEntregue = async () => null } = {}) {
    const r = { aplicados: [], esperando: [], recusados: [] }, prot = protocolo || d.protocolo;
    if (!prot) return r;
    for (const e of eventos || []) {
      const k = prot + "#" + e.seq; if (ja.has(k)) continue;
      const est = () => fluxo.demanda(d.id).estado;
      try {
        if (INFORMATIVOS.includes(e.tipo)) { /* já está no fluxo (foi esta página que fez) ou é só conversa */ }
        else if (e.tipo === "resposta_joana" && ["rascunho", "transcrita"].includes(est())) {
          const org = e.organizada || organizadaDoTexto(e.texto, { destinoPadrao: (d.organizada && d.organizada.destino) || "D6", descricaoPadrao: [d.orientacao && d.orientacao.texto, d.transcricao && d.transcricao.texto].filter(Boolean).join(" ") });
          if (org) { fluxo.organizar("joana", d.id, org, { protocolo: prot }); r.aplicados.push("organizada"); } else r.aplicados.push("conversa");
        }
        else if (e.tipo === "encaminhado" && ["aprovada", "correcao_pedida"].includes(est())) {
          const trab = [e.trabalho, e.tarefa].find((x) => RE_TRAB.test(String(x || ""))) || null;   // a tarefa do PTS (D4) não é um AGD-… do D8
          fluxo.encaminhar("maestro", d.id, { protocolo: prot, trabalho: trab, destino: e.destino || (d.organizada && d.organizada.destino) || "D6", recibo_conferido: e.recibo || null }); r.aplicados.push("encaminhada");
        }
        else if (e.tipo === "andamento" && (e.fase === "em_execucao" || e.fase === "execucao" || e.fase === "sessao_iniciada" || e.fase === "retomada") && ["encaminhada", "impedida"].includes(est())) { fluxo.retornar("equipe", d.id, { tipo: "andamento", texto: e.texto || "A equipe está trabalhando no pedido." }); r.aplicados.push("andamento"); }
        else if (e.tipo === "impedimento" && ["encaminhada", "em_execucao"].includes(est())) { fluxo.retornar("equipe", d.id, { tipo: "impedimento", texto: e.texto || "A equipe registrou um impedimento." }); r.aplicados.push("impedimento"); }
        else if (e.tipo === "entrega" && ["encaminhada", "em_execucao", "impedida"].includes(est())) {
          const commit = e.commit || ((String(e.linha || e.texto || "").match(RE_COMMIT) || [])[1]);
          const hashTela = e.tela || ((String(e.linha || "").match(RE_TELA) || [])[1]) || null;
          const tela = await telaEntregue(d, { ...e, commit, tela: hashTela });
          if (!tela) { r.esperando.push("entrega " + String(commit || "").slice(0, 7) + " sem a nova tela na marcação"); continue; }   // não marca: tenta de novo depois
          fluxo.retornar("equipe", d.id, { tipo: "entrega", texto: e.texto || "Entrega registrada.", commit, versao_entregue: tela });
          r.aplicados.push("entregue");
        }
      } catch (x) { r.recusados.push(e.tipo + ": " + (x.message || x)); }
      ja.add(k);
    }
    return r;
  }

  const api = { simuladas, reais, clienteC2Http, c2DoCliente, aplicarEventos, acessosDe, organizadaDoTexto };
  if (NODE) module.exports = api; else raiz.DemandasConexoes = api;
})(typeof globalThis !== "undefined" ? globalThis : this);
