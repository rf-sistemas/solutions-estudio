/*
 * Solutions Estúdio · Etapa 8 (D6, Demanda nº 20) — marcação + orientação (voz ou texto) → DEMANDA ESTRUTURADA.
 * PROTÓTIPO E SIMULAÇÃO. Núcleo sem tela; funciona no navegador (script clássico) e no Node.
 *
 * Fluxo (um estado por passo, nada pula etapa):
 *   1 marcar          → a demanda nasce de observações numeradas da marcação (etapa 7), presa à versão analisada (hash)
 *   2 orientar        → texto e/ou áudio (o áudio passa pelo contrato da etapa 6: bytes, estrutura, SHA-256)
 *   3 transcrever     → só com consentimento de quem falou; a transcrição guarda o hash do áudio de origem
 *   4 organizar       → a Joana devolve título, descrição, critérios de aceite, prioridade e destino sugerido
 *   5 aprovar         → só quem é revisor; a aprovação fica presa ao hash do conteúdo (editou depois = aprovação cai)
 *   6 encaminhar      → o Maestro só encaminha demanda aprovada, com o mesmo hash (protocolo DEM-… do D4)
 *   7 retornar        → a entrega (commit) volta para a MESMA marcação, como nova versão da revisão
 *   8 comparar        → antes × depois na região de cada marcação; o revisor aceita ou pede correção (volta ao 6)
 *
 * Reaproveita: Recusa e papéis da marcação (etapas 1–3), SHA-256 e contrato de áudio da etapa 6, observações da etapa 7,
 * comparação da etapa 5, canal do D4 (sol.canal-joana/1). REGRA: nada aqui autoriza publicação (publicacao_autorizada: false).
 */
(function (raiz) {
  "use strict";
  const NODE = typeof module === "object" && module.exports;
  const AC = NODE ? require("../prototipo/aprovacao-core.js") : raiz.AprovacaoCore;
  const IA = NODE ? require("../anexos/integridade-anexos.js") : raiz.IntegridadeAnexosD6;
  if (!AC || !IA) throw new Error("demandas precisa de prototipo/aprovacao-core.js e anexos/integridade-anexos.js");
  const { Recusa } = AC;

  const FORMATO = "sol.fluxo-demandas/1", FORMATO_DEMANDA = "sol.demanda-visual/1";
  const ESTADOS = ["rascunho", "transcrita", "organizada", "aprovada", "encaminhada", "em_execucao", "impedida", "entregue", "em_comparacao", "aceita", "correcao_pedida", "descartada"];
  const ROTULO_ESTADO = { rascunho: "Rascunho", transcrita: "Transcrita", organizada: "Organizada pela Joana", aprovada: "Aprovada pelo revisor",
    encaminhada: "Encaminhada pelo Maestro", em_execucao: "Em execução", impedida: "Impedida", entregue: "Entregue: conferir", em_comparacao: "Antes × depois",
    aceita: "Aceita", correcao_pedida: "Correção pedida", descartada: "Descartada" };
  const PASSO = { rascunho: 2, transcrita: 3, organizada: 4, aprovada: 5, encaminhada: 6, em_execucao: 6, impedida: 6, entregue: 7, em_comparacao: 8, aceita: 8, correcao_pedida: 6, descartada: 0 };
  const PRIORIDADES = ["baixa", "normal", "alta", "urgente"];
  const DESTINOS = { D4: "Canal, Joana e IA", D6: "Interface e aprovação visual", D7: "Estúdio (painéis e navegação)", D8: "Estúdio integral (fluxo e fila)" };
  // quem faz o quê: pessoas pelo papel da marcação; Joana, IA e Maestro são atores do sistema (simulados nesta etapa)
  const PODE = {
    criar: ["revisor", "desenvolvedor"], orientar: ["revisor", "desenvolvedor"], consentir: ["revisor", "desenvolvedor", "leitura"],
    editar: ["revisor"], aprovar: ["revisor"], descartar: ["revisor"], concluir: ["revisor"], comparar: ["revisor", "desenvolvedor"],
  };
  const SISTEMA = { iap: "transcrever", joana: "organizar", maestro: "encaminhar", equipe: "retornar" };
  const RE_PROTOCOLO = /^DEM-\d{8}-[A-Z0-9]{8}$/, RE_TRABALHO = /^AGD-\d{8}-\d{4}$/, RE_COMMIT = /^[0-9a-f]{40}$/, RE_HASH = /^sha256:[0-9a-f]{64}$/;
  const LIM = { titulo: [5, 120], descricao: 4000, criterio: 300, criterios: 10, orientacao: 2000, transcricao: 8000, nota: 2000 };

  const copia = (o) => JSON.parse(JSON.stringify(o));
  const utf8 = (t) => new TextEncoder().encode(String(t));
  const sha = (t) => IA.sha256Js(utf8(t));
  // JSON canônico (chaves em ordem): o mesmo conteúdo dá sempre o mesmo hash, aqui e no servidor
  function canonico(v) {
    if (v === null || typeof v !== "object") return JSON.stringify(v);
    if (Array.isArray(v)) return "[" + v.map(canonico).join(",") + "]";
    return "{" + Object.keys(v).sort().filter((k) => v[k] !== undefined).map((k) => JSON.stringify(k) + ":" + canonico(v[k])).join(",") + "}";
  }
  const salAleatorio = () => { const b = new Uint8Array(16), c = raiz.crypto || (NODE ? require("crypto").webcrypto : null); c.getRandomValues(b); return [...b].map((x) => x.toString(16).padStart(2, "0")).join(""); };
  const texto = (t, max, nome) => { const s = String(t == null ? "" : t).trim(); if (s.length > max) throw new Recusa(400, `${nome} com ${s.length} caracteres: o limite é ${max}. Nada foi cortado.`); return s; };

  /** O que o revisor aprova: só o conteúdo da demanda (não o estado, não quem aprovou). Mudou uma vírgula = outro hash. */
  function conteudoAprovavel(d) {
    return { formato: FORMATO_DEMANDA, id: d.id, projeto: d.projeto, revisao: d.revisao, versao: d.versao, hash_versao: d.hash_versao,
      observacoes: d.observacoes.map((o) => ({ n: o.n, marcacao: o.marcacao, caixa: o.caixa })),
      orientacao: { texto: d.orientacao.texto || null, audio: d.orientacao.audio ? d.orientacao.audio.hash : null },
      transcricao: d.transcricao ? d.transcricao.hash : null, organizada: d.organizada ? { titulo: d.organizada.titulo, descricao: d.organizada.descricao,
        criterios: d.organizada.criterios, prioridade: d.organizada.prioridade, destino: d.organizada.destino } : null };
  }
  const hashConteudo = (d) => "sha256:" + sha(canonico(conteudoAprovavel(d)));

  function criarFluxo(semente) {
    const s = copia(semente || {});
    if (!s.id || !s.projeto || !s.revisao) throw new Recusa(400, "fluxo sem id, projeto ou revisão");
    s.formato = FORMATO; s.publicacao_autorizada = false;
    s.participantes = s.participantes || {}; s.consentimentos = s.consentimentos || {}; s.demandas = s.demandas || []; s.registro = s.registro || [];
    if (!s.registro.length && !s.sal) s.sal = salAleatorio();
    let relogio = s.relogio ? Date.parse(s.relogio) : null;
    const agora = () => { if (relogio == null) return new Date().toISOString(); relogio += 1000; return new Date(relogio).toISOString(); };

    // ---- registro encadeado (SHA-256 com sal, como a comparação depois do C-3) ----
    const ZERO = "0".repeat(64);
    const elo = (ant, ev) => sha(ant + canonico([ev.n, ev.por, ev.tipo, ev.dados, ev.em]));
    function registrar(por, tipo, dados) {
      const ant = s.registro.length ? s.registro[s.registro.length - 1].hash : ZERO;
      const ev = { n: s.registro.length + 1, por, tipo, dados, em: agora(), anterior: ant }; ev.hash = elo(ant, ev);
      s.registro.push(ev); return ev;
    }
    function conferirCadeia() {
      let ant = ZERO;
      for (const ev of s.registro) { if (!ev || ev.anterior !== ant || ev.hash !== elo(ant, ev)) return { ok: false, quebra: ev ? ev.n : "?" }; ant = ev.hash; }
      if (s.registro.length && (s.registro[0].tipo !== "fluxo_criado" || s.registro[0].dados.sal !== s.sal || s.registro[0].dados.id !== s.id)) return { ok: false, quebra: 1, motivo: "o 1º evento não é a criação deste fluxo" };
      // o estado de cada demanda tem de ser o do último evento dela; a aprovação, a do último "aprovou"
      for (const d of s.demandas) {
        const evs = s.registro.filter((e) => e.dados && e.dados.demanda === d.id && e.dados.estado);
        const ult = evs[evs.length - 1];
        if (!ult || ult.dados.estado !== d.estado) return { ok: false, quebra: d.id, motivo: "estado de " + d.id + " diferente do registro" };
        const ap = s.registro.filter((e) => e.tipo === "aprovou" && e.dados.demanda === d.id).pop();
        if (d.aprovacao && (!ap || ap.dados.hash_conteudo !== d.aprovacao.hash_conteudo || ap.por !== d.aprovacao.por)) return { ok: false, quebra: d.id, motivo: "aprovação de " + d.id + " sem evento correspondente" };
      }
      return { ok: true, eventos: s.registro.length };
    }

    // ---- quem pode ----
    function exigir(u, acao) {
      const papel = s.participantes[u];
      if (!papel || !(PODE[acao] || []).includes(papel)) {
        registrar(u || "desconhecido", "recusa", { acao, papel: papel || null });
        throw new Recusa(403, `${u || "?"} (${papel || "sem papel"}) não pode ${acao}`);
      }
    }
    function exigirSistema(ator, acao) { if (SISTEMA[ator] !== acao) throw new Recusa(403, `${ator || "?"} não pode ${acao} (só ${Object.keys(SISTEMA).find((k) => SISTEMA[k] === acao)})`); }
    const dem = (id) => { const d = s.demandas.find((x) => x.id === id); if (!d) throw new Recusa(404, "demanda inexistente: " + id); return d; };
    function mudar(d, por, tipo, estado, dados = {}) { d.estado = estado; d.atualizada_em = agora(); return registrar(por, tipo, { demanda: d.id, estado, ...dados }); }
    function exigirEstado(d, ...ok) { if (!ok.includes(d.estado)) throw new Recusa(409, `${d.id} está “${ROTULO_ESTADO[d.estado]}”: não dá para fazer isto agora`); }

    // ---- 1 e 2: marcar e orientar ----
    // observacoes: itens de AprovacaoCore.observacoes(vid) (n, marcacao, tipo, caixa); a versão é a analisada (hash da etapa 6)
    function criarDemanda(u, { versao, hash_versao, observacoes, orientacao = {} }) {
      exigir(u, "criar");
      if (!versao || !RE_HASH.test(String(hash_versao || ""))) throw new Recusa(400, "demanda sem a versão analisada (id e hash SHA-256)");
      if (!Array.isArray(observacoes) || !observacoes.length) throw new Recusa(400, "marque pelo menos uma região da tela (passo 1)");
      const obs = observacoes.map((o) => {
        if (!o || !Number.isInteger(o.n) || !o.marcacao || !o.caixa) throw new Recusa(400, "observação inválida");
        return { n: o.n, marcacao: String(o.marcacao), tipo: o.tipo || null, caixa: copia(o.caixa) };
      });
      const usadas = new Set(s.demandas.filter((d) => d.estado !== "descartada" && d.versao === versao).flatMap((d) => d.observacoes.map((o) => o.marcacao)));
      const rep = obs.find((o) => usadas.has(o.marcacao)); if (rep) throw new Recusa(409, `a observação nº ${rep.n} já está em outra demanda`);
      const d = { formato: FORMATO_DEMANDA, id: "DV-" + String(s.demandas.length + 1).padStart(3, "0"), projeto: s.projeto, revisao: s.revisao, versao, hash_versao,
        observacoes: obs, orientacao: { texto: null, audio: null, por: u }, transcricao: null, organizada: null, aprovacao: null, encaminhamento: null,
        retornos: [], entrega: null, comparacao: null, conclusao: null, criada_por: u, criada_em: agora(), estado: "rascunho", publicacao_autorizada: false };
      s.demandas.push(d);
      mudar(d, u, "criou", "rascunho", { observacoes: obs.map((o) => o.n), versao, hash_versao });
      if (orientacao.texto || orientacao.audio) orientar(u, d.id, orientacao);
      return d;
    }
    function orientar(u, id, { texto: t, audio } = {}) {
      exigir(u, "orientar"); const d = dem(id); exigirEstado(d, "rascunho", "transcrita");
      const tx = texto(t, LIM.orientacao, "orientação");
      let a = null;
      if (audio) {   // mesmo contrato do áudio da anotação (E7-3): conteúdo de áudio, inteiro, SHA-256 dos bytes = informado
        if (typeof audio.dados !== "string" || !/^data:audio\/[a-z0-9.+-]+(;[a-z0-9.+-]+=[a-z0-9.+-]+)*;base64,[A-Za-z0-9+/]*={0,2}$/i.test(audio.dados)) throw new Recusa(400, "áudio fora do formato (data URL base64)");
        const b = IA.lerDataUrl(audio.dados).bytes, real = IA.farejar(b);
        if (!real || !real.startsWith("audio/")) throw new Recusa(415, "o conteúdo não é áudio");
        if (typeof IA.cortado === "function" && IA.cortado(real, b)) throw new Recusa(422, "áudio cortado ou corrompido");   // SOL v14 sem a candidata fc5bddd: o D4 confere os bytes (G-10)
        const h = IA.sha256Js(b); if (String(audio.hash || "").replace(/^sha256:/, "") !== h) throw new Recusa(409, "o SHA-256 informado não confere com os bytes do áudio");
        if (!(audio.duracao > 0 && audio.duracao <= 300)) throw new Recusa(400, "áudio deve ter de 1 s a 5 min");
        a = { dados: audio.dados, hash: "sha256:" + h, tipo: real, duracao: Math.round(audio.duracao * 10) / 10, tamanho: b.length };
      }
      if (!tx && !a) throw new Recusa(400, "grave ou escreva a orientação (passo 2)");
      const mudouAudio = (d.orientacao.audio && d.orientacao.audio.hash) !== (a && a.hash);
      d.orientacao = { texto: tx || null, audio: a, por: u };
      if (mudouAudio) d.transcricao = null;   // transcrição velha não serve para o áudio novo
      mudar(d, u, "orientou", d.transcricao ? "transcrita" : "rascunho", { texto: !!tx, audio: a ? a.hash : null });
      return d;
    }

    // ---- 3: transcrever (IA própria) com consentimento ----
    function consentir(u, { modo, escopo }) {
      exigir(u, "consentir");
      if (!["sessao", "sempre"].includes(modo)) throw new Recusa(400, "consentimento: modo sessao ou sempre");
      if (!["aparelho", "servidor"].includes(escopo)) throw new Recusa(400, "consentimento: escopo aparelho ou servidor");
      const c = { modo, escopo, em: agora(), versao_aviso: 1 }; s.consentimentos[u] = c;
      registrar(u, "consentiu", { modo, escopo }); return c;
    }
    function revogarConsentimento(u) { delete s.consentimentos[u]; registrar(u, "revogou_consentimento", {}); }
    // resultado vem da IA (simulada aqui): { texto, de_audio: "sha256:…", local: true|false, motor }
    function transcrever(ator, id, r) {
      exigirSistema(ator, "transcrever"); const d = dem(id); exigirEstado(d, "rascunho", "transcrita");
      const a = d.orientacao.audio; if (!a) throw new Recusa(409, "não há áudio para transcrever (orientação escrita segue sem IA)");
      const falou = d.orientacao.por, c = s.consentimentos[falou];
      if (!c) { registrar(ator, "recusa", { acao: "transcrever", demanda: id, motivo: "sem consentimento" }); throw new Recusa(403, `${falou} não consentiu a transcrição: nada foi enviado à IA`); }
      if (!r || !r.local && c.escopo !== "servidor") { registrar(ator, "recusa", { acao: "transcrever", demanda: id, motivo: "fora do escopo" }); throw new Recusa(403, "o consentimento só vale no aparelho: a transcrição no servidor foi recusada"); }
      if (r.de_audio !== a.hash) throw new Recusa(409, "a transcrição é de outro áudio");
      const t = texto(r.texto, LIM.transcricao, "transcrição"); if (!t) throw new Recusa(422, "a IA não entendeu o áudio: escreva a orientação");
      d.transcricao = { texto: t, hash: "sha256:" + sha(t), de_audio: a.hash, local: !!r.local, motor: String(r.motor || "iap"), consentimento: { modo: c.modo, escopo: c.escopo, em: c.em } };
      if (c.modo === "sessao") delete s.consentimentos[falou];   // "só desta vez" vale para uma transcrição
      mudar(d, ator, "transcreveu", "transcrita", { hash: d.transcricao.hash, de_audio: a.hash, local: !!r.local });
      return d.transcricao;
    }

    // ---- 4: organizar (Joana) ----
    function validarOrganizada(o) {
      const titulo = texto(o.titulo, LIM.titulo[1], "título"); if (titulo.length < LIM.titulo[0]) throw new Recusa(400, "título curto demais");
      const descricao = texto(o.descricao, LIM.descricao, "descrição"); if (!descricao) throw new Recusa(400, "descrição vazia");
      if (!Array.isArray(o.criterios) || !o.criterios.length || o.criterios.length > LIM.criterios) throw new Recusa(400, `de 1 a ${LIM.criterios} critérios de aceite`);
      const criterios = o.criterios.map((c) => texto(c, LIM.criterio, "critério")).filter(Boolean); if (!criterios.length) throw new Recusa(400, "critério de aceite vazio");
      if (!PRIORIDADES.includes(o.prioridade)) throw new Recusa(400, "prioridade inválida");
      if (!DESTINOS[o.destino]) throw new Recusa(400, "destino inválido");
      return { titulo, descricao, criterios, prioridade: o.prioridade, destino: o.destino, motivo_destino: texto(o.motivo_destino || "", 300, "motivo") || null };
    }
    function organizar(ator, id, o, { protocolo } = {}) {
      exigirSistema(ator, "organizar"); const d = dem(id); exigirEstado(d, "rascunho", "transcrita", "organizada");
      if (d.orientacao.audio && !d.transcricao && !d.orientacao.texto) throw new Recusa(409, "falta transcrever o áudio ou escrever a orientação");
      d.organizada = { ...validarOrganizada(o), por: ator, em: agora() };
      if (protocolo) { if (!RE_PROTOCOLO.test(protocolo)) throw new Recusa(400, "protocolo inválido"); d.protocolo = protocolo; }
      d.aprovacao = null;
      mudar(d, ator, "organizou", "organizada", { hash_conteudo: hashConteudo(d), protocolo: d.protocolo || null });
      return d;
    }

    // ---- 5: revisar e aprovar ----
    function editar(u, id, campos) {
      exigir(u, "editar"); const d = dem(id); exigirEstado(d, "organizada", "aprovada");
      d.organizada = { ...validarOrganizada({ ...d.organizada, ...campos }), por: d.organizada.por, editada_por: u, em: agora() };
      const caiu = !!d.aprovacao; d.aprovacao = null;
      mudar(d, u, "editou", "organizada", { hash_conteudo: hashConteudo(d), aprovacao_caiu: caiu });
      return d;
    }
    // hash_conteudo = o que a pessoa estava vendo; recibo = comprovante do servidor de aprovações (C-2), quando existir
    function aprovar(u, id, { hash_conteudo, recibo = null } = {}) {
      exigir(u, "aprovar"); const d = dem(id); exigirEstado(d, "organizada");
      const h = hashConteudo(d);
      if (hash_conteudo !== h) throw new Recusa(409, "a demanda mudou depois que você abriu: confira de novo antes de aprovar");
      d.aprovacao = { por: u, em: agora(), hash_conteudo: h, recibo: recibo ? copia(recibo) : null, publicacao_autorizada: false };
      mudar(d, u, "aprovou", "aprovada", { hash_conteudo: h, recibo: recibo ? recibo.evento.hash : null });
      return d.aprovacao;
    }
    function descartar(u, id, nota) {
      exigir(u, "descartar"); const d = dem(id); exigirEstado(d, "rascunho", "transcrita", "organizada", "aprovada");
      mudar(d, u, "descartou", "descartada", { nota: texto(nota, LIM.nota, "nota") || null });
    }

    // ---- 6: encaminhar (Maestro) ----
    function encaminhar(ator, id, { protocolo, trabalho = null, destino, recibo_conferido = null }) {
      exigirSistema(ator, "encaminhar"); const d = dem(id); exigirEstado(d, "aprovada", "correcao_pedida");
      if (!d.aprovacao || d.aprovacao.hash_conteudo !== hashConteudo(d)) throw new Recusa(409, "sem aprovação válida para este conteúdo: o Maestro não encaminha");
      if (!RE_PROTOCOLO.test(String(protocolo || ""))) throw new Recusa(400, "protocolo DEM-… inválido");
      if (d.protocolo && d.protocolo !== protocolo) throw new Recusa(409, "protocolo diferente do pedido desta demanda");
      if (trabalho && !RE_TRABALHO.test(trabalho)) throw new Recusa(400, "trabalho AGD-… inválido");
      if (!DESTINOS[destino]) throw new Recusa(400, "destino inválido");
      d.protocolo = protocolo;
      d.encaminhamento = { protocolo, trabalho, destino, em: agora(), recibo_conferido: recibo_conferido || null, rodada: (d.encaminhamento ? d.encaminhamento.rodada : 0) + 1 };
      mudar(d, ator, "encaminhou", "encaminhada", { protocolo, trabalho, destino, rodada: d.encaminhamento.rodada });
      return d.encaminhamento;
    }

    // ---- 7: retornar à marcação original ----
    // tipo: andamento | impedimento | entrega. Entrega = commit (40 hex) + a nova tela (hash SHA-256) da mesma versão/marcação.
    function retornar(ator, id, { tipo, texto: t, commit, versao_entregue }) {
      exigirSistema(ator, "retornar"); const d = dem(id); exigirEstado(d, "encaminhada", "em_execucao", "impedida");
      const nota = texto(t, LIM.nota, "texto do retorno");
      if (tipo === "andamento" || tipo === "impedimento") {
        d.retornos.push({ tipo, texto: nota, em: agora() });
        return mudar(d, ator, tipo, tipo === "andamento" ? "em_execucao" : "impedida", { texto: nota });
      }
      if (tipo !== "entrega") throw new Recusa(400, "retorno inválido: " + tipo);
      if (!RE_COMMIT.test(String(commit || ""))) throw new Recusa(400, "entrega sem commit (40 dígitos hexadecimais)");
      if (!versao_entregue || !RE_HASH.test(String(versao_entregue.hash || ""))) throw new Recusa(400, "entrega sem a nova tela (hash SHA-256)");
      if (versao_entregue.hash === d.hash_versao) throw new Recusa(409, "a tela entregue é a mesma que foi marcada");
      d.entrega = { commit, versao_entregue: { id: versao_entregue.id || null, rotulo: versao_entregue.rotulo || "Entrega", hash: versao_entregue.hash }, em: agora(), rodada: d.encaminhamento.rodada };
      d.retornos.push({ tipo, texto: nota, em: d.entrega.em, commit });
      mudar(d, ator, "entregou", "entregue", { commit, hash: versao_entregue.hash, rodada: d.entrega.rodada });
      return d.entrega;
    }
    /** O que a marcação precisa para mostrar a correção NO LUGAR CERTO: mesma revisão, versão marcada, marcações e a nova tela. */
    function retornoParaMarcacao(id) {
      const d = dem(id); if (!d.entrega) throw new Recusa(409, "ainda não há entrega");
      return { revisao: d.revisao, versao_marcada: d.versao, hash_marcada: d.hash_versao, observacoes: copia(d.observacoes), protocolo: d.protocolo,
        commit: d.entrega.commit, nova_versao: copia(d.entrega.versao_entregue), rotulo: `Entrega ${d.protocolo} · ${d.entrega.commit.slice(0, 7)}` };
    }

    // ---- 8: comparar antes × depois e concluir ----
    // comparacao = ComparacaoCore.compararImagens(antes, depois) (etapa 5): cada marcação foi atendida se alguma alteração cai na sua região
    function comparar(u, id, { comparacao, antes, depois }) {
      exigir(u, "comparar"); const d = dem(id); exigirEstado(d, "entregue", "em_comparacao");
      if (antes !== d.hash_versao || depois !== d.entrega.versao_entregue.hash) throw new Recusa(409, "a comparação não é entre a tela marcada e a entregue");
      if (!comparacao || !Array.isArray(comparacao.alteracoes)) throw new Recusa(400, "comparação ausente");
      const cobre = (o, a) => { const c = o.caixa, b = a.caixa; const x = Math.max(0, Math.min(c.x1, b.x + b.w) - Math.max(c.x0, b.x)), y = Math.max(0, Math.min(c.y1, b.y + b.h) - Math.max(c.y0, b.y)); return x * y > 0; };
      const porObs = d.observacoes.map((o) => { const al = comparacao.alteracoes.filter((a) => cobre(o, a)); return { n: o.n, marcacao: o.marcacao, mudou: al.length > 0, alteracoes: al.map((a) => a.id + ":" + a.tipo) }; });
      const fora = comparacao.alteracoes.filter((a) => !d.observacoes.some((o) => cobre(o, a))).map((a) => a.id + ":" + a.tipo);
      d.comparacao = { antes, depois, por_observacao: porObs, fora_das_marcacoes: fora, alteradoPct: comparacao.alteradoPct, em: agora() };
      mudar(d, u, "comparou", "em_comparacao", { mudaram: porObs.filter((x) => x.mudou).map((x) => x.n), sem_mudanca: porObs.filter((x) => !x.mudou).map((x) => x.n), fora: fora.length });
      return d.comparacao;
    }
    function concluir(u, id, decisao, { nota = "", recibo = null } = {}) {
      exigir(u, "concluir"); const d = dem(id); exigirEstado(d, "em_comparacao");
      if (!["aceitar", "pedir_correcao"].includes(decisao)) throw new Recusa(400, "decisão inválida");
      const n = texto(nota, LIM.nota, "nota"); if (decisao === "pedir_correcao" && !n) throw new Recusa(400, "diga o que ainda falta corrigir");
      d.conclusao = { decisao, nota: n || null, por: u, em: agora(), recibo: recibo ? copia(recibo) : null, publicacao_autorizada: false };
      mudar(d, u, decisao === "aceitar" ? "aceitou" : "pediu_correcao", decisao === "aceitar" ? "aceita" : "correcao_pedida", { nota: n || null, recibo: recibo ? recibo.evento.hash : null });
      return d.conclusao;
    }

    function publicar() { throw new Recusa(423, "demanda aprovada não autoriza publicação, implantação nem merge"); }
    function resumo() {
      const t = { total: s.demandas.length }; for (const e of ESTADOS) t[e] = s.demandas.filter((d) => d.estado === e).length; return t;
    }
    if (!s.registro.length) registrar(s.criado_por || "sistema", "fluxo_criado", { id: s.id, projeto: s.projeto, revisao: s.revisao, sal: s.sal });
    return {
      get estado() { return s; }, demanda: (id) => dem(id), demandas: () => s.demandas.slice(), resumo, conferirCadeia, hashConteudo: (id) => hashConteudo(dem(id)),
      criarDemanda, orientar, consentir, revogarConsentimento, transcrever, organizar, editar, aprovar, descartar, encaminhar, retornar, retornoParaMarcacao,
      comparar, concluir, publicar, pode: (u, acao) => !!s.participantes[u] && (PODE[acao] || []).includes(s.participantes[u]), exportar: () => copia(s),
    };
  }
  function abrirFluxo(salvo) {
    const f = criarFluxo(salvo), k = f.conferirCadeia();
    if (!k.ok) throw new Recusa(422, "registro do fluxo adulterado em " + k.quebra + (k.motivo ? ": " + k.motivo : ""));
    return f;
  }

  /**
   * Pedido no formato da CAPTURA do D6 (`sol.captura/1`), que o canal do D4 já lê (`dePedidoCapturaD6`): texto estruturado +
   * imagem marcada + áudio. Usado no passo 4 (vai para a Joana) — nada do formato do D4 muda.
   */
  function paraPedidoCanal(d, { imagemMarcada, hashOriginal, hashMarcada } = {}) {
    const o = d.organizada, linhas = [`[DEMANDA VISUAL ${d.id}] ${o ? o.titulo : "(a organizar)"}`];
    linhas.push(`Revisão ${d.revisao} · versão ${d.versao} · observações nº ${d.observacoes.map((x) => x.n).join(", ")}`);
    if (d.orientacao.texto) linhas.push("Orientação escrita: " + d.orientacao.texto);
    if (d.transcricao) linhas.push("Transcrição (IA própria, com consentimento): " + d.transcricao.texto);
    if (o) { linhas.push("Descrição: " + o.descricao); linhas.push("Critérios de aceite:"); o.criterios.forEach((c, i) => linhas.push(`${i + 1}. ${c}`)); linhas.push(`Prioridade: ${o.prioridade} · destino sugerido: ${o.destino}`); }
    linhas.push(`Conteúdo: ${hashConteudo(d)} · não autoriza publicação`);
    const anexos = [];
    // D4 v5 (INT-1): o campo "hash" é o SHA-256 dos BYTES (o critério do D6 desde a etapa 6) e o canal o confere contra os bytes antes de
    // subir; não confere = 409, nada é enviado. O canal também exige do servidor o mesmo SHA-256 que calculou no aparelho (G-10).
    if (imagemMarcada) anexos.push({ tipo: "marcada", nome: `marcada-${d.id}`, dados: imagemMarcada, ...(hashMarcada ? { hash: hashMarcada } : {}), origem: hashOriginal ? { hash_original: hashOriginal } : undefined });
    if (d.orientacao.audio) anexos.push({ tipo: "audio", nome: `orientacao-${d.id}`, dados: d.orientacao.audio.dados, ...(d.orientacao.audio.hash ? { hash: d.orientacao.audio.hash } : {}), duracao: d.orientacao.audio.duracao });
    return { texto: linhas.join("\n"), projeto: d.projeto, versao: d.versao, anexos };
  }

  const api = { FORMATO, FORMATO_DEMANDA, ESTADOS, ROTULO_ESTADO, PASSO, PRIORIDADES, DESTINOS, PODE, SISTEMA, LIM, RE_PROTOCOLO, RE_COMMIT,
    PUBLICACAO_LIGADA: false, Recusa, canonico, conteudoAprovavel, criarFluxo, abrirFluxo, paraPedidoCanal };
  if (NODE) module.exports = api; else raiz.DemandasCore = api;
})(typeof globalThis !== "undefined" ? globalThis : this);
