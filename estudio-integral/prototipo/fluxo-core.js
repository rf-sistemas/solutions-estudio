/* Solutions Estúdio · Desenvolvimento integral (Demanda nº 20) · núcleo do protótipo
 * D8 · 20/12/2026 · SOMENTE PROTÓTIPO, dados fictícios, sem rede, sem banco, sem credenciais.
 *
 * Modela o fluxo inteiro de um trabalho feito pelo Estúdio:
 *   projeto → conversa com a Joana → demanda → ordem (assinada pelo Renato) → execução (agente)
 *   → entrega → parecer do D3 → teste humano → correção (novo ciclo) ou aprovação do Renato.
 * Publicar continua BLOQUEADO (PUBLICACAO_LIGADA = false), igual à SOL v10 (ec0bc55).
 *
 * Regras herdadas, sem reinventar:
 *  - K4K2A3/ec0bc55: pedido_id idempotente; aprovação presa ao commit; parecer do D3 do MESMO commit; publicar travado.
 *  - SEW4K2EM: fila por agente (uma sessão por vez), recusa nunca silenciosa, eventos com cadeia de hash.
 *  - VJFB9R (piloto SOL): agente nunca publica, ramo só entrega/ord-*, aprovação só humana.
 *  - DEV102: limites por janela (acionamentos) e revisor como gargalo (revisões contadas à parte).
 * Funciona no navegador (script clássico, abre por file://) e no Node (module.exports).
 */
(function (raiz) {
  "use strict";

  const PUBLICACAO_LIGADA = false;          // nenhuma opção liga: publicar é do Renato, fora do protótipo
  const MAX_USUARIOS_ATIVOS = 11;           // meta da demanda: até 10 funcionários simultâneos + o Renato

  // Papéis por projeto (o mesmo usuário pode ter papéis diferentes em projetos diferentes).
  const PAPEIS = ["dono", "coordenacao", "desenvolvimento", "teste", "leitura"];
  const PODE = {
    ver:              ["dono", "coordenacao", "desenvolvimento", "teste", "leitura"],
    conversar:        ["dono", "coordenacao", "desenvolvimento", "teste"],
    criar_demanda:    ["dono", "coordenacao", "desenvolvimento"],
    enviar_demanda:   ["dono", "coordenacao", "desenvolvimento"],
    preparar_ordem:   ["dono", "coordenacao"],
    emitir_ordem:     ["dono"],                // assinatura (passkey) só do Renato
    pedir_correcao:   ["dono", "coordenacao", "desenvolvimento", "teste"],
    testar:           ["dono", "coordenacao", "desenvolvimento", "teste"],
    aprovar:          ["dono"],                // passkey presa ao commit
    cancelar:         ["dono", "coordenacao"],
    ver_custos:       ["dono", "coordenacao"],
  };

  // Estados do trabalho e transições permitidas.
  const ESTADOS = {
    rascunho:           ["enviada", "cancelada"],
    enviada:            ["em_analise", "cancelada"],
    em_analise:         ["pronta_para_ordem", "rascunho", "cancelada"],
    pronta_para_ordem:  ["ordem_emitida", "cancelada"],
    ordem_emitida:      ["em_execucao", "impedida", "cancelada"],
    em_execucao:        ["entregue", "impedida"],
    entregue:           ["em_revisao"],
    em_revisao:         ["aguardando_teste", "correcao_solicitada"],
    aguardando_teste:   ["testada", "correcao_solicitada"],
    correcao_solicitada:["pronta_para_ordem", "cancelada"],
    testada:            ["aprovada", "correcao_solicitada"],
    aprovada:           [],                     // publicar fica fora (bloqueado)
    impedida:           ["pronta_para_ordem", "cancelada"],
    cancelada:          [],
  };
  const ROTULO = {
    rascunho: "Rascunho", enviada: "Enviada à Joana", em_analise: "Joana analisando", pronta_para_ordem: "Pronta para ordem",
    ordem_emitida: "Ordem emitida", em_execucao: "Em execução", entregue: "Entregue", em_revisao: "Revisão do D3",
    aguardando_teste: "Aguardando seu teste", correcao_solicitada: "Correção pedida", testada: "Testada",
    aprovada: "Aprovada (publicação bloqueada)", impedida: "Impedida", cancelada: "Cancelada",
  };
  const ETAPAS = [ // linha do tempo mostrada na tela (9 passos da demanda)
    ["projeto", "Projeto"], ["conversa", "Joana"], ["demanda", "Demanda"], ["ordem", "Ordem"], ["acompanhar", "Execução"],
    ["entrega", "Entrega"], ["correcao", "Correção"], ["teste", "Teste"], ["aprovacao", "Aprovação"],
  ];

  class Recusa extends Error {
    constructor(codigo, motivo) { super(motivo); this.codigo = codigo; this.motivo = motivo; }
  }

  // Hash pequeno e determinístico (FNV-1a 32 bits) só para a cadeia do protótipo.
  // Na versão real a cadeia é SHA-256, como no pts_hml e no fila-core.mjs do SEW4K2EM.
  function fnv(txt) {
    let h = 0x811c9dc5;
    for (let i = 0; i < txt.length; i++) { h ^= txt.charCodeAt(i); h = Math.imul(h, 0x01000193) >>> 0; }
    return h.toString(16).padStart(8, "0");
  }
  const canon = (o) => JSON.stringify(o, Object.keys(o).sort());

  function criarEstudio(semente) {
    const s = JSON.parse(JSON.stringify(semente));
    s.eventos = s.eventos || [];
    s.trabalhos = s.trabalhos || [];
    s.conversas = s.conversas || [];
    s.filas = s.filas || {};            // agente -> [ordem]
    s.sessoes = s.sessoes || {};        // usuario -> true (logado)
    s.relogio = s.relogio || "2026-12-21T09:00:00-03:00";
    s.seq = s.seq || 0;

    const agora = () => s.relogio;
    const usuario = (id) => s.usuarios.find((u) => u.id === id);
    const projeto = (id) => s.projetos.find((p) => p.id === id);
    const trabalho = (id) => s.trabalhos.find((t) => t.id === id);
    const papel = (u, p) => (s.permissoes.find((x) => x.usuario === u && x.projeto === p) || {}).papel || null;

    function registrar(por, tipo, dados) {
      const ant = s.eventos.length ? s.eventos[s.eventos.length - 1].hash : "0".repeat(8);
      const ev = { n: s.eventos.length + 1, em: agora(), por, tipo, dados };
      ev.hash = fnv(ant + canon({ n: ev.n, em: ev.em, por, tipo, d: JSON.stringify(dados) }));
      ev.anterior = ant;
      s.eventos.push(ev);
      return ev;
    }
    function conferirCadeia() {
      let ant = "0".repeat(8);
      for (const ev of s.eventos) {
        const h = fnv(ant + canon({ n: ev.n, em: ev.em, por: ev.por, tipo: ev.tipo, d: JSON.stringify(ev.dados) }));
        if (ev.anterior !== ant || ev.hash !== h) return { ok: false, quebra: ev.n };
        ant = ev.hash;
      }
      return { ok: true, eventos: s.eventos.length };
    }

    // Toda ação passa por aqui: sessão, isolamento por projeto e papel. Recusa nunca é silenciosa.
    function exigir(u, p, acao) {
      if (!usuario(u)) throw new Recusa(401, "usuário desconhecido");
      if (!s.sessoes[u]) throw new Recusa(401, "sem sessão: faça login");
      if (!usuario(u).ativo) throw new Recusa(403, "usuário desativado");
      const pp = papel(u, p);
      if (!pp) { registrar(u, "recusa", { projeto: p, acao, motivo: "sem acesso ao projeto" }); throw new Recusa(403, "sem acesso ao projeto " + p); }
      if (!(PODE[acao] || []).includes(pp)) { registrar(u, "recusa", { projeto: p, acao, motivo: "papel " + pp }); throw new Recusa(403, `o papel ${pp} não pode ${acao.replace(/_/g, " ")}`); }
      return pp;
    }
    function mover(t, para, por, dados = {}) {
      if (!(ESTADOS[t.estado] || []).includes(para)) throw new Recusa(409, `não dá para ir de ${ROTULO[t.estado]} para ${ROTULO[para]}`);
      const de = t.estado; t.estado = para; t.atualizado_em = agora();
      t.historico.push({ em: agora(), por, de, para, ...dados });
      registrar(por, "estado", { trabalho: t.id, de, para, ...dados });
    }

    // ---------- login ----------
    function entrar(u) {
      const x = usuario(u);
      if (!x) throw new Recusa(401, "usuário desconhecido");
      if (!x.ativo) throw new Recusa(403, "usuário desativado");
      if (!s.sessoes[u] && Object.keys(s.sessoes).length >= MAX_USUARIOS_ATIVOS) throw new Recusa(429, `limite de ${MAX_USUARIOS_ATIVOS} pessoas conectadas`);
      s.sessoes[u] = true; registrar(u, "login", {});
      return x;
    }
    function sair(u) { delete s.sessoes[u]; registrar(u, "logout", {}); }
    const projetosDe = (u) => s.projetos.filter((p) => papel(u, p.id));

    // ---------- conversa com a Joana (por projeto e por usuário: isolada) ----------
    // Anexos e prints: só metadados no estado (o conteúdo fica no armazenamento do projeto, endereçado pelo SHA-256).
    const TIPOS_ANEXO = /^(image\/(png|jpeg|webp|gif)|application\/pdf|text\/plain)$/;
    const MAX_ANEXO = 25 * 1024 * 1024;
    function validarAnexos(anexos) {
      if (!Array.isArray(anexos)) throw new Recusa(422, "anexos inválidos");
      if (anexos.length > 10) throw new Recusa(422, "no máximo 10 anexos por vez");
      return anexos.map((a) => {
        if (!a || !/^[0-9a-f]{64}$/.test(a.sha256 || "")) throw new Recusa(422, "anexo sem SHA-256");
        if (!TIPOS_ANEXO.test(a.tipo || "")) throw new Recusa(415, "tipo de anexo não aceito: " + (a.tipo || "?"));
        if (!(a.tamanho > 0 && a.tamanho <= MAX_ANEXO)) throw new Recusa(413, "anexo vazio ou acima de 25 MB");
        return { sha256: a.sha256, nome: String(a.nome || "anexo").slice(0, 120), tipo: a.tipo, tamanho: a.tamanho, print: !!a.print };
      });
    }
    function conversar(u, p, texto, anexos = []) {
      exigir(u, p, "conversar");
      const ax = validarAnexos(anexos);
      if (!String(texto || "").trim() && !ax.length) throw new Recusa(422, "mensagem vazia");
      const c = { id: "c" + (++s.seq), projeto: p, usuario: u, de: u, texto: String(texto || "").slice(0, 4000), anexos: ax, em: agora() };
      s.conversas.push(c); registrar(u, "conversa", { projeto: p, id: c.id });
      return c;
    }
    function respostaJoana(u, p, texto) { // no protótipo a Joana é simulada; na versão real vem pela ponte (ver ARQUITETURA)
      const c = { id: "c" + (++s.seq), projeto: p, usuario: u, de: "joana", texto, em: agora() };
      s.conversas.push(c); registrar("joana", "conversa", { projeto: p, id: c.id });
      return c;
    }
    const conversaDe = (u, p) => { exigir(u, p, "ver"); return s.conversas.filter((c) => c.projeto === p && c.usuario === u); };

    // ---------- demanda ----------
    function criarDemanda(u, p, { pedido_id, titulo, descricao, criterios = [], prioridade = "media", anexos = [] }) {
      exigir(u, p, "criar_demanda");
      const ax = validarAnexos(anexos);
      if (!/^ped-[a-z0-9]{6,40}$/.test(pedido_id || "")) throw new Recusa(422, "pedido_id inválido");
      if (!String(titulo || "").trim() || !String(descricao || "").trim()) throw new Recusa(422, "título e descrição são obrigatórios");
      if (!["baixa", "media", "alta", "critica"].includes(prioridade)) throw new Recusa(422, "prioridade inválida");
      const ja = s.trabalhos.find((t) => t.pedido_id === pedido_id);
      if (ja) { // idempotência (K4K2A3 F2): mesmo pedido = mesma demanda; texto diferente = 409
        if (ja.titulo !== titulo || ja.descricao !== descricao || ja.projeto !== p) throw new Recusa(409, "mesmo pedido_id com conteúdo diferente");
        return { trabalho: ja, ja_existia: true };
      }
      const t = { id: "DEM-" + String(s.trabalhos.length + 1).padStart(4, "0"), pedido_id, projeto: p, autor: u, titulo, descricao,
        criterios: criterios.filter(Boolean).slice(0, 20), prioridade, estado: "rascunho", ciclo: 0, ordens: [], entregas: [],
        pareceres: [], testes: [], correcoes: [], aprovacao: null, anexos: ax.map((a) => ({ ...a, por: u, em: agora() })),
        protocolo: `${(projeto(p).codigo || p).toUpperCase()}-${s.relogio.slice(0, 10).replace(/-/g, "")}-${String(s.trabalhos.length + 1).padStart(4, "0")}`, custo: { acionamentos: 0, revisoes: 0, reais: 0 },
        criado_em: agora(), atualizado_em: agora(), historico: [] };
      s.trabalhos.push(t); registrar(u, "demanda_criada", { trabalho: t.id, projeto: p });
      return { trabalho: t, ja_existia: false };
    }
    function enviarDemanda(u, id) { const t = trabalho(id); exigir(u, t.projeto, "enviar_demanda"); mover(t, "enviada", u); return t; }
    function joanaAnalisa(id) { const t = trabalho(id); mover(t, "em_analise", "joana"); return t; }
    function joanaConclui(id, { ok, nota }) {
      const t = trabalho(id);
      if (ok) mover(t, "pronta_para_ordem", "joana", { nota }); else mover(t, "rascunho", "joana", { nota: nota || "precisa de mais detalhes" });
      return t;
    }

    // ---------- ordem (só o Renato assina) ----------
    function emitirOrdem(u, id, { agente, acionamentos = 1, assinatura }) {
      const t = trabalho(id); exigir(u, t.projeto, "emitir_ordem");
      if (assinatura !== "passkey-ok") throw new Recusa(403, "ordem exige a passkey do Renato");
      const ag = s.agentes.find((a) => a.id === agente);
      if (!ag || !ag.executor) throw new Recusa(422, "agente executor desconhecido");
      if (!ag.projetos.includes(t.projeto)) throw new Recusa(403, `${agente} não tem escopo no projeto ${t.projeto}`);
      if (!Number.isInteger(acionamentos) || acionamentos < 1 || acionamentos > 6) throw new Recusa(422, "acionamentos entre 1 e 6");
      const pj = projeto(t.projeto);
      const gasto = s.trabalhos.filter((x) => x.projeto === t.projeto).reduce((a, x) => a + x.custo.acionamentos, 0);
      if (gasto + acionamentos > pj.teto_acionamentos) throw new Recusa(402, `teto do projeto: ${gasto}/${pj.teto_acionamentos} acionamentos`);
      t.ciclo += 1;
      const o = { id: `ORD-${t.id}-C${t.ciclo}`, trabalho: t.id, agente, ciclo: t.ciclo, ramo: `entrega/ord-${t.id.toLowerCase()}-c${t.ciclo}`,
        acionamentos, emitida_por: u, em: agora(), estado: "na_fila" };
      t.ordens.push(o); mover(t, "ordem_emitida", u, { ordem: o.id });
      (s.filas[agente] = s.filas[agente] || []).push(o.id);
      return o;
    }
    const ordem = (oid) => s.trabalhos.flatMap((t) => t.ordens).find((o) => o.id === oid);
    // Fila por agente (SEW4K2EM F1): uma sessão por vez; a próxima só começa quando a anterior termina.
    function agenteInicia(agente) {
      const fila = s.filas[agente] || [];
      if (fila.some((oid) => ordem(oid).estado === "em_execucao")) return null;
      const oid = fila.find((x) => ordem(x).estado === "na_fila"); if (!oid) return null;
      const o = ordem(oid), t = trabalho(o.trabalho);
      o.estado = "em_execucao"; t.custo.acionamentos += 1; t.custo.reais += 0; // teto financeiro US$ 0 (sem provedor pago)
      mover(t, "em_execucao", agente, { ordem: oid });
      return o;
    }
    function agenteEntrega(agente, oid, { commit, arquivos = [], testes }) {
      const o = ordem(oid); const t = trabalho(o.trabalho);
      if (o.agente !== agente) throw new Recusa(403, "só o executor da ordem entrega");
      if (o.estado !== "em_execucao") throw new Recusa(409, "ordem não está em execução");
      if (!/^[0-9a-f]{40}$/.test(commit || "")) throw new Recusa(422, "commit precisa de 40 hex");
      if (!testes || !(testes.total >= 1)) throw new Recusa(422, "entrega sem testes não é aceita");
      if (arquivos.some((a) => a.startsWith("/") || a.includes(".."))) throw new Recusa(422, "caminho inválido");
      const sensivel = arquivos.filter((a) => /^(\.github|supabase\/functions|supabase\/procedimentos|protocolo|ponte|custodia)\//.test(a));
      const e = { ordem: oid, ciclo: o.ciclo, ramo: o.ramo, commit, arquivos, testes, auditoria_seguranca: sensivel.length > 0, sensiveis: sensivel, em: agora() };
      t.entregas.push(e); o.estado = "concluida";
      mover(t, "entregue", agente, { commit }); mover(t, "em_revisao", "central", { commit });
      return e;
    }
    function agenteImpede(agente, oid, motivo) {
      const o = ordem(oid); const t = trabalho(o.trabalho);
      if (o.agente !== agente) throw new Recusa(403, "só o executor da ordem impede");
      o.estado = "impedida"; mover(t, "impedida", agente, { motivo });
    }
    // Parecer do D3: só vale do auditor e do MESMO commit da última entrega (ec0bc55 C4-1).
    function parecerD3(por, id, { resultado, commit, nota }) {
      const t = trabalho(id);
      if (por !== "desenvolvedor-3") throw new Recusa(403, "parecer só do D3");
      const ult = t.entregas[t.entregas.length - 1];
      if (!ult || ult.commit !== commit) throw new Recusa(409, "parecer de outro commit");
      if (!["aprovado", "reprovado"].includes(resultado)) throw new Recusa(422, "resultado inválido");
      t.pareceres.push({ resultado, commit, nota, em: agora() }); t.custo.revisoes += 1;
      if (resultado === "aprovado") mover(t, "aguardando_teste", por, { commit });
      else { t.correcoes.push({ por, texto: nota || "reprovado pelo D3", ciclo: t.ciclo, em: agora() }); mover(t, "correcao_solicitada", por, { commit }); }
    }
    // ---------- teste humano e correção ----------
    function registrarTeste(u, id, { commit, itens }) {
      const t = trabalho(id); exigir(u, t.projeto, "testar");
      if (t.estado !== "aguardando_teste") throw new Recusa(409, "não há entrega aguardando teste");
      const ult = t.entregas[t.entregas.length - 1];
      if (ult.commit !== commit) throw new Recusa(409, "teste de outro commit");
      if (!Array.isArray(itens) || !itens.length) throw new Recusa(422, "marque os critérios testados");
      const passou = itens.every((i) => i.ok === true);
      t.testes.push({ por: u, commit, itens, passou, em: agora() });
      if (passou) mover(t, "testada", u, { commit });
      else { t.correcoes.push({ por: u, texto: itens.filter((i) => !i.ok).map((i) => i.criterio + ": " + (i.obs || "falhou")).join("; "), ciclo: t.ciclo, em: agora() }); mover(t, "correcao_solicitada", u, { commit }); }
    }
    function pedirCorrecao(u, id, texto, anexos = []) {
      const t = trabalho(id); exigir(u, t.projeto, "pedir_correcao");
      const ax = validarAnexos(anexos);
      if (!String(texto || "").trim()) throw new Recusa(422, "descreva a correção");
      if (!["aguardando_teste", "testada", "em_revisao"].includes(t.estado)) throw new Recusa(409, "não há entrega para corrigir");
      t.correcoes.push({ por: u, texto, ciclo: t.ciclo, em: agora(), anexos: ax }); mover(t, "correcao_solicitada", u, { texto });
    }
    function prepararNovoCiclo(u, id) { const t = trabalho(id); exigir(u, t.projeto, "preparar_ordem"); mover(t, "pronta_para_ordem", u, { ciclo_seguinte: t.ciclo + 1 }); }
    // ---------- aprovação (passkey presa ao commit; publicar continua travado) ----------
    function podeAprovar(t) {
      const ult = t.entregas[t.entregas.length - 1], par = t.pareceres[t.pareceres.length - 1], tes = t.testes[t.testes.length - 1];
      const faltas = [];
      if (!ult) faltas.push("entrega conferida");
      if (!par || par.resultado !== "aprovado" || par.commit !== ult?.commit) faltas.push("parecer aprovado do D3 do mesmo commit");
      if (!tes || !tes.passou || tes.commit !== ult?.commit) faltas.push("teste humano aprovado do mesmo commit");
      if (t.estado !== "testada") faltas.push("estado Testada");
      return { pode: faltas.length === 0, faltas };
    }
    function aprovar(u, id, { commit, assinatura }) {
      const t = trabalho(id); exigir(u, t.projeto, "aprovar");
      const r = podeAprovar(t); if (!r.pode) throw new Recusa(409, "falta: " + r.faltas.join(", "));
      const ult = t.entregas[t.entregas.length - 1];
      if (commit !== ult.commit) throw new Recusa(409, "aprovação de outro commit");
      if (assinatura !== "passkey-ok") throw new Recusa(403, "aprovação exige a passkey do Renato");
      t.aprovacao = { por: u, commit, em: agora() }; mover(t, "aprovada", u, { commit });
    }
    function publicar(u, id) { const t = trabalho(id); exigir(u, t.projeto, "aprovar"); throw new Recusa(423, "publicação bloqueada nesta fase (PUBLICACAO_LIGADA = false)"); }
    function cancelar(u, id, motivo) { const t = trabalho(id); exigir(u, t.projeto, "cancelar"); mover(t, "cancelada", u, { motivo }); }

    function anexar(u, id, anexos) {
      const t = trabalho(id); if (!t) throw new Recusa(404, "demanda inexistente");
      exigir(u, t.projeto, "conversar");
      const ax = validarAnexos(anexos);
      ax.forEach((a) => { if (!t.anexos.some((x) => x.sha256 === a.sha256)) t.anexos.push({ ...a, por: u, em: agora() }); });
      registrar(u, "anexo", { trabalho: t.id, projeto: t.projeto, n: ax.length });
      return t.anexos;
    }

    // ---------- entrada única com chave de idempotência (fila de saída do cliente) ----------
    // O cliente guarda a ação com uma chave e reenvia depois de queda ou recarga; a mesma chave devolve o mesmo resultado
    // e nunca executa duas vezes. Recusas também ficam guardadas: reenviar não muda a resposta.
    const ACOES = { conversar: (u, a) => conversar(u, a.projeto, a.texto, a.anexos || []),
      criarDemanda: (u, a) => criarDemanda(u, a.projeto, a),
      enviarDemanda: (u, a) => enviarDemanda(u, a.id),
      criarEEnviar: (u, a) => { const r = criarDemanda(u, a.projeto, a); if (r.trabalho.estado === "rascunho") enviarDemanda(u, r.trabalho.id); return r; },
      anexar: (u, a) => anexar(u, a.id, a.anexos),
      emitirOrdem: (u, a) => emitirOrdem(u, a.id, a),
      registrarTeste: (u, a) => registrarTeste(u, a.id, a),
      pedirCorrecao: (u, a) => pedirCorrecao(u, a.id, a.texto, a.anexos || []),
      prepararNovoCiclo: (u, a) => prepararNovoCiclo(u, a.id),
      aprovar: (u, a) => aprovar(u, a.id, a),
      cancelar: (u, a) => cancelar(u, a.id, a.motivo) };
    s.processadas = s.processadas || {};
    function aplicar(u, chave, acao, args = {}) {
      if (!/^[A-Za-z0-9_-]{8,80}$/.test(chave || "")) throw new Recusa(422, "chave de idempotência inválida");
      const ja = s.processadas[chave];
      if (ja) {
        if (ja.u !== u || ja.acao !== acao) throw new Recusa(409, "chave já usada por outra ação");
        return { ...ja.resposta, repetida: true };
      }
      if (!ACOES[acao]) throw new Recusa(400, "ação desconhecida: " + acao);
      let resposta;
      try {
        const r = ACOES[acao](u, args) || {};
        const t = r.trabalho || (r.estado && r.id ? r : null);
        resposta = { ok: true, id: (r.trabalho && r.trabalho.id) || r.id || null, estado: t ? t.estado : null, ja_existia: !!r.ja_existia };
      } catch (e) {
        if (!(e instanceof Recusa)) throw e;
        if (e.codigo === 401) throw e;                    // sem sessão: não consome a chave, o cliente reenvia depois do login
        resposta = { ok: false, codigo: e.codigo, motivo: e.motivo };
      }
      s.processadas[chave] = { u, acao, em: agora(), resposta };
      return { ...resposta, repetida: false };
    }

    // ---------- leitura isolada ----------
    function trabalhosDe(u, filtro = {}) {
      const meus = new Set(projetosDe(u).map((p) => p.id));
      return s.trabalhos.filter((t) => meus.has(t.projeto) && (!filtro.projeto || t.projeto === filtro.projeto));
    }
    function custos(u) {
      const vis = projetosDe(u).filter((p) => PODE.ver_custos.includes(papel(u, p.id)));
      return vis.map((p) => {
        const ts = s.trabalhos.filter((t) => t.projeto === p.id);
        const porPessoa = {}; ts.forEach((t) => { porPessoa[t.autor] = (porPessoa[t.autor] || 0) + t.custo.acionamentos; });
        return { projeto: p.id, teto: p.teto_acionamentos, acionamentos: ts.reduce((a, t) => a + t.custo.acionamentos, 0),
          revisoes: ts.reduce((a, t) => a + t.custo.revisoes, 0), reais: ts.reduce((a, t) => a + t.custo.reais, 0), porPessoa };
      });
    }
    function etapaAtual(t) {
      const m = { rascunho: "demanda", enviada: "conversa", em_analise: "conversa", pronta_para_ordem: "ordem", ordem_emitida: "ordem",
        em_execucao: "acompanhar", entregue: "entrega", em_revisao: "entrega", aguardando_teste: "teste", correcao_solicitada: "correcao",
        testada: "aprovacao", aprovada: "aprovacao", impedida: "acompanhar", cancelada: "demanda" };
      return m[t.estado];
    }
    function avancarRelogio(min) { const d = new Date(s.relogio); d.setMinutes(d.getMinutes() + min); s.relogio = d.toISOString(); }

    return { estado: s, entrar, sair, projetosDe, papel, conversar, respostaJoana, conversaDe, criarDemanda, enviarDemanda, joanaAnalisa,
      joanaConclui, emitirOrdem, agenteInicia, agenteEntrega, agenteImpede, parecerD3, registrarTeste, pedirCorrecao, prepararNovoCiclo,
      podeAprovar, aprovar, publicar, cancelar, trabalhosDe, custos, etapaAtual, conferirCadeia, avancarRelogio, trabalho, ordem, exigir,
      anexar, aplicar, ACOES: Object.keys(ACOES) };
  }

  const API = { criarEstudio, Recusa, PAPEIS, PODE, ESTADOS, ROTULO, ETAPAS, PUBLICACAO_LIGADA, MAX_USUARIOS_ATIVOS };
  if (typeof module !== "undefined" && module.exports) module.exports = API; else raiz.FluxoEstudio = API;
})(typeof globalThis !== "undefined" ? globalThis : this);
