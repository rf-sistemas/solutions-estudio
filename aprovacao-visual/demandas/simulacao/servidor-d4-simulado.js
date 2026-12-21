/*
 * SIMULAÇÃO (etapa 8, D6) do lado SERVIDOR do canal do D4, em memória: a mesma forma de `criarCliente` do
 * joana-estudio-d4/nucleo/cliente-estudio.mjs (be0b5be), para que o ADAPTADOR REAL do D4 (d4/canal-joana-d4.mjs, cópia
 * sem mudança) rode por cima sem rede. Mais os atores que no D4 são pessoas/agentes: Joana (responde), Maestro
 * (encaminha, só com aprovação válida no C-2) e equipe (andamento, impedimento, entrega com commit).
 * Textos ao solicitante: os padronizados do contrato do D4 (M-2). Nada sai do aparelho; nada chama o Motor.
 */
(function (raiz) {
  "use strict";
  const NODE = typeof module === "object" && module.exports;
  const IA = NODE ? require("../../anexos/integridade-anexos.js") : raiz.IntegridadeAnexosD6;
  const sha = (t) => IA.sha256Js(new TextEncoder().encode(t));
  const TEXTO = {
    encaminhado: "Pedido encaminhado à equipe.", emitida: "A ordem de trabalho foi emitida.", em_execucao: "A equipe está trabalhando no pedido.",
    impedimento: "A equipe registrou um impedimento. A Joana vai avaliar e falar com você.",
    entrega: (c) => `Entrega registrada (versão ${c.slice(0, 7)}). Confira e, se precisar, peça correção.`,
  };
  const TIPOS_ANEXO = ["image/png", "image/jpeg", "image/webp", "image/gif", "application/pdf", "text/plain", "audio/webm", "audio/ogg", "audio/mp4", "audio/mpeg", "audio/wav"];

  /** guarda = servidor de aprovações do C-2 (guardaMaestro); pessoa = login da sessão simulada; acessos = cadastro {pessoa: papel} */
  function criarServidorD4Simulado({ pessoa, acessos = {}, guarda = null, relogio = "2026-12-21T09:00:00-03:00" } = {}) {
    let rel = Date.parse(relogio), nTrab = 0;
    const agora = () => { rel += 60000; return new Date(rel).toISOString(); };
    const pedidos = new Map(), anexos = new Map(), log = [];
    const membro = (projeto) => { const p = acessos[pessoa]; return p && p !== "leitura" ? p : null; };
    const evento = (p, tipo, autor, texto, extra = {}) => { const e = { seq: p.eventos.length + 1, tipo, autor, por: autor === "renato" || autor === "solicitante" ? pessoa : "equipe", texto, em: agora(), ...extra }; p.eventos.push(e); p.situacao = SIT[tipo] || p.situacao; log.push([p.protocolo, tipo]); return e; };
    const SIT = { pedido: "recebido", resposta_joana: "em_conversa", encaminhado: "encaminhado", andamento: "em_execucao", impedimento: "impedido", entrega: "entregue", correcao_solicitada: "correcao_solicitada", aprovacao_visual: "aprovado_visualmente" };

    // ---- a API que o adaptador do D4 usa (mesmos nomes e respostas de cliente-estudio.mjs) ----
    const cliente = {
      async meusPedidos(projeto) {
        if (!acessos[pessoa]) return { ok: false, status: 403, erro: "sem cadastro" };
        return { ok: true, status: 200, pedidos: [...pedidos.values()].filter((p) => !projeto || p.projeto === projeto).map((p) => ({ protocolo: p.protocolo, projeto: p.projeto, demanda: p.demanda, trabalho: p.trabalho, criado_em: p.criado_em, situacao: p.situacao, ...(p.demanda_visual ? { demanda_visual: p.demanda_visual, revisao_visual: p.revisao_visual } : {}) })) };
      },
      async enviarAnexo({ projeto, nome, tipo, dados, origem, duracao_s, transcricao, hash_original }) {
        if (!membro(projeto)) return { ok: false, status: 403, erro: "não é membro" };
        if (!TIPOS_ANEXO.includes(tipo)) return { ok: false, status: 415, erro: "tipo não aceito" };
        let b; try { b = IA.deBase64(dados); } catch (_) { return { ok: false, status: 422, erro: "base64 inválido" }; }
        const real = IA.farejar(b); if (real !== tipo) return { ok: false, status: 415, erro: `conteúdo (${real}) ≠ tipo declarado (${tipo})` };
        const h = IA.sha256Js(b), a = { sha256: h, nome, tipo, tamanho: b.length, origem: origem || "anexo", ...(duracao_s ? { duracao_s } : {}), ...(transcricao ? { transcricao } : {}), ...(hash_original ? { hash_original } : {}) };
        anexos.set(h, { ...a, dados }); return { ok: true, status: 201, anexo: a };
      },
      // D4 v5 (4040970): demanda_visual + revisao_visual = uma conversa por demanda visual (a mesma demanda da mesma revisão cai no mesmo pedido)
      async enviarPedido({ projeto, texto, pedido_id, trabalho, anexos: ax, demanda_visual, revisao_visual }) {
        if (!membro(projeto)) return { ok: false, status: 403, erro: "não é membro" };
        if (String(texto || "").trim().length < 10) return { ok: false, status: 422, erro: "texto curto" };
        if (demanda_visual !== undefined && !/^DV-\d{3}$/.test(String(demanda_visual))) return { ok: false, status: 422, erro: "demanda_visual inválida" };
        if ((demanda_visual === undefined) !== (revisao_visual === undefined)) return { ok: false, status: 422, erro: "demanda_visual vai sempre com revisao_visual" };
        for (const p of pedidos.values()) if (p.pedido_id === pedido_id || (demanda_visual && p.projeto === projeto && p.demanda_visual === demanda_visual && p.revisao_visual === revisao_visual)) return { ok: true, status: 200, protocolo: p.protocolo, ja_existia: true, situacao: p.situacao };
        const d = new Date(rel), protocolo = "DEM-" + d.toISOString().slice(0, 10).replace(/-/g, "") + "-" + sha(pedido_id).slice(0, 8).toUpperCase();
        const p = { protocolo, pedido_id, projeto, demanda: pedidos.size + 1, trabalho: trabalho || null, criado_em: agora(), situacao: "recebido", eventos: [], anexos: (ax || []).map((a) => a.sha256), texto, ...(demanda_visual ? { demanda_visual, revisao_visual } : {}) };
        pedidos.set(protocolo, p); evento(p, "pedido", "solicitante", texto, { anexos: p.anexos });
        return { ok: true, status: 201, protocolo, demanda: p.demanda, situacao: p.situacao };
      },
      async enviarMensagem(protocolo, texto, { idem, anexos: ax } = {}) {
        const p = pedidos.get(protocolo); if (!p) return { ok: false, status: 404, erro: "protocolo não encontrado" };
        if (p.eventos.some((e) => e.idem === idem)) return { ok: true, status: 200, ja_existia: true, situacao: p.situacao };
        evento(p, "mensagem_solicitante", "solicitante", texto, { idem, anexos: (ax || []).map((a) => a.sha256) }); return { ok: true, status: 201, situacao: p.situacao };
      },
      async pedirCorrecao(protocolo, texto, { idem } = {}) {
        const p = pedidos.get(protocolo); if (!p) return { ok: false, status: 404, erro: "protocolo não encontrado" };
        evento(p, "correcao_solicitada", "solicitante", texto, { idem }); return { ok: true, status: 201, situacao: p.situacao };
      },
      async acompanhar(protocolo) {
        const p = pedidos.get(protocolo); if (!p) return { ok: false, status: 404, erro: "protocolo não encontrado" };
        return { ok: true, status: 200, protocolo, projeto: p.projeto, demanda: p.demanda, trabalho: p.trabalho, situacao: p.situacao, eventos: p.eventos.map((e) => ({ ...e })) };
      },
      async ligarTrabalho(protocolo, trabalho) {
        const p = pedidos.get(protocolo); if (!p) return { ok: false, status: 404, erro: "protocolo não encontrado" };
        if (p.trabalho && p.trabalho !== trabalho) return { ok: false, status: 409, erro: "já ligado a outro trabalho" };
        p.trabalho = trabalho; return { ok: true, status: p.trabalho === trabalho ? 201 : 200 };
      },
    };

    // ---- atores simulados ----
    const exigir = (protocolo) => { const p = pedidos.get(protocolo); if (!p) throw Object.assign(new Error("protocolo não encontrado"), { codigo: 404 }); return p; };
    const atores = {
      /** Joana responde ao pedido com a solicitação organizada (no D4 real: estudio_responder, pelo MCP) */
      joanaResponder(protocolo, organizada) {
        const p = exigir(protocolo);
        // como no D4 real (estudio_responder): só TEXTO, no formato combinado; a página tira a solicitação do texto (organizadaDoTexto)
        const texto = `Organizei a sua solicitação:\nTítulo: ${organizada.titulo}\nDescrição: ${String(organizada.descricao).replace(/\s*\n\s*/g, " ")}\nCritérios de aceite:\n${organizada.criterios.map((c, i) => `${i + 1}. ${c}`).join("\n")}\nPrioridade: ${organizada.prioridade} · destino sugerido: ${organizada.destino}\nConfira e aprove na marcação.`;
        return evento(p, "resposta_joana", "joana", texto);
      },
      /** O registro do C-2 chega ao pedido como evento visível (proposta: tipo aprovacao_visual) */
      registrarAprovacao(protocolo, recibo) { const p = exigir(protocolo); return evento(p, "aprovacao_visual", "renato", `Aprovação visual registrada (${recibo.evento.hash.slice(7, 19)}). Não autoriza publicação.`, { recibo: recibo.evento.hash }); },
      /** Maestro encaminha (no D4 real: estudio_encaminhar + ordem_emitir) — só com aprovação válida no servidor de aprovações */
      maestroEncaminhar(protocolo, { demanda, hash_conteudo, destino }) {
        const p = exigir(protocolo);
        if (guarda) { const g = guarda.guardaMaestro({ projeto: p.projeto, revisao: p.revisao_visual, demanda, hash_conteudo }); if (!g.ok) throw Object.assign(new Error("Maestro recusou: " + g.erro), { codigo: g.status }); }
        const trabalho = "AGD-" + new Date(rel).toISOString().slice(0, 10).replace(/-/g, "") + "-" + String(++nTrab).padStart(4, "0");
        if (!p.trabalho) p.trabalho = trabalho;
        evento(p, "encaminhado", "maestro", TEXTO.encaminhado, { destino, tarefa: p.trabalho });
        evento(p, "andamento", "maestro", TEXTO.emitida, { fase: "emitida" });
        return { protocolo, trabalho: p.trabalho, destino };
      },
      equipeAndamento(protocolo) { return evento(exigir(protocolo), "andamento", "equipe", TEXTO.em_execucao, { fase: "em_execucao" }); },
      equipeImpedimento(protocolo) { return evento(exigir(protocolo), "impedimento", "equipe", TEXTO.impedimento); },
      /** Entrega no formato do D4 (M-1): só vale com a linha ENTREGA: repo= ramo= commit=<40> */
      equipeEntregar(protocolo, { repo, ramo, commit }) {
        if (!/^[0-9a-f]{40}$/.test(String(commit))) throw Object.assign(new Error("entrega sem commit de 40 dígitos"), { codigo: 422 });
        const linha = `ENTREGA: repo=${repo} ramo=${ramo} commit=${commit}`;
        return evento(exigir(protocolo), "entrega", "equipe", TEXTO.entrega(commit), { commit, linha });
      },
    };
    return { cliente, atores, pedidos, anexos, log, lerAnexo: async (h) => (anexos.get(h) || {}).dados || null };
  }
  /** guarda {ler, pôr} em memória (no Estúdio é o localStorage; aqui não grava nada no aparelho) */
  function guardaMemoria() { const m = new Map(); return { ler: (k) => (m.has(k) ? JSON.parse(m.get(k)) : null), pôr: (k, v) => m.set(k, JSON.stringify(v)) }; }

  const api = { criarServidorD4Simulado, guardaMemoria };
  if (NODE) module.exports = api; else raiz.ServidorD4Simulado = api;
})(typeof globalThis !== "undefined" ? globalThis : this);
