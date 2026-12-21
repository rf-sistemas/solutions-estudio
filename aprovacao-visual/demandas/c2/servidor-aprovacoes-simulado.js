/*
 * C-2 (parecer D5) · PROPOSTA de histórico persistente de aprovações VALIDADO PELO SERVIDOR — SIMULAÇÃO NO APARELHO.
 * Nada aqui fala com servidor real, banco ou Supabase. Este arquivo faz, em memória, o que a rota proposta em
 * CONTRATO-C2-APROVACOES.md faria no servidor do Estúdio (D4), para provar o contrato com testes:
 *   - quem aprova vem da SESSÃO (nunca do corpo); campo fora da lista = 422; sem cadastro = 403; só revisor decide (C-1 no servidor);
 *   - cada decisão vira um evento numa cadeia SÓ DE INSERÇÃO (SHA-256), ASSINADO pelo servidor (ECDSA P-256);
 *   - o aparelho guarda o recibo {evento, assinatura} e confere com a CHAVE PÚBLICA — sem segredo no aparelho;
 *   - o Maestro (D4) só encaminha se a última aprovação da demanda tiver o mesmo hash do conteúdo (guarda, como a do Motor).
 * Funciona no navegador e no Node 20+ (WebCrypto). A chave privada é gerada aqui só para a simulação e nunca sai deste objeto.
 */
(function (raiz) {
  "use strict";
  const NODE = typeof module === "object" && module.exports;
  const IA = NODE ? require("../../anexos/integridade-anexos.js") : raiz.IntegridadeAnexosD6;
  const DC = NODE ? require("../demandas-core.js") : raiz.DemandasCore;
  const sub = () => (raiz.crypto && raiz.crypto.subtle) || require("crypto").webcrypto.subtle;
  const { canonico } = DC;
  const sha = (t) => IA.sha256Js(new TextEncoder().encode(t));
  const b64 = (u8) => { let s = ""; for (const x of new Uint8Array(u8)) s += String.fromCharCode(x); return typeof btoa === "function" ? btoa(s) : Buffer.from(s, "binary").toString("base64"); };
  const deB64 = (t) => Uint8Array.from(typeof atob === "function" ? atob(t) : Buffer.from(t, "base64").toString("binary"), (c) => c.charCodeAt(0));
  const ALG = { name: "ECDSA", namedCurve: "P-256" }, ASS = { name: "ECDSA", hash: "SHA-256" };

  const CONTRATO = "sol.aprovacoes-visuais/1";
  const TIPOS = { aprovacao: "aprovou a demanda", pedido_correcao: "pediu correção da entrega", aceite_entrega: "aceitou a entrega", revogacao: "revogou a aprovação" };
  const CAMPOS = ["idem", "tipo", "projeto", "revisao", "demanda", "protocolo", "hash_conteudo", "versao", "nota"];
  const PAPEIS_DECIDEM = ["dono", "coordenacao"];   // papéis do cadastro do D4 (estudio_joana.acessos) que podem decidir
  const RE_IDEM = /^apv-[0-9a-f]{24}$/, RE_HASH = /^sha256:[0-9a-f]{64}$/, RE_PROT = /^DEM-\d{8}-[A-Z0-9]{8}$/;
  const resp = (status, corpo) => ({ status, ok: status < 300, ...corpo });

  /**
   * acessos  = { pessoa: papel } — o cadastro individual do D4 (dono|coordenacao|desenvolvimento|teste|leitura)
   * revisores = lista de logins que decidem (a mesma de data-revisores; no servidor ela é a fonte, não a página)
   */
  async function criarServidorAprovacoes({ acessos = {}, revisores = [], relogio = null } = {}) {
    const par = await sub().generateKey(ALG, false, ["sign", "verify"]);   // privada NÃO exportável
    const publica = await sub().exportKey("jwk", par.publicKey);
    const kid = "c2-" + sha(canonico({ x: publica.x, y: publica.y })).slice(0, 16);
    const eventos = [], porIdem = new Map();
    let rel = relogio ? Date.parse(relogio) : null;
    const agora = () => { if (rel == null) return new Date().toISOString(); rel += 1000; return new Date(rel).toISOString(); };

    /** POST /estudio/v1/aprovacoes — sessao = { pessoa } vem do login (JWT), nunca do corpo */
    async function registrar(sessao, corpo) {
      if (!sessao || !sessao.pessoa) return resp(401, { erro: "sem sessão" });
      if (!corpo || typeof corpo !== "object") return resp(422, { erro: "corpo ilegível" });
      const fora = Object.keys(corpo).filter((k) => !CAMPOS.includes(k));
      if (fora.length) return resp(422, { erro: "campo fora do contrato: " + fora.join(", ") });
      const { idem, tipo, projeto, revisao, demanda, protocolo = null, hash_conteudo, versao = {}, nota = "" } = corpo;
      if (!RE_IDEM.test(String(idem || ""))) return resp(422, { erro: "idem inválido" });
      if (!TIPOS[tipo]) return resp(422, { erro: "tipo inválido" });
      if (!projeto || !revisao || !/^DV-\d{3}$/.test(String(demanda || ""))) return resp(422, { erro: "projeto, revisão e demanda obrigatórios" });
      if (!RE_HASH.test(String(hash_conteudo || ""))) return resp(422, { erro: "hash do conteúdo inválido" });
      if (protocolo !== null && !RE_PROT.test(String(protocolo))) return resp(422, { erro: "protocolo inválido" });
      if (!versao || typeof versao !== "object" || !RE_HASH.test(String(versao.marcada || "")) || (versao.entregue != null && !RE_HASH.test(String(versao.entregue)))) return resp(422, { erro: "versão analisada inválida" });
      if (String(nota).length > 2000) return resp(422, { erro: "nota longa demais" });
      if (tipo === "pedido_correcao" && !String(nota).trim()) return resp(422, { erro: "diga o que falta corrigir" });
      if ((tipo === "pedido_correcao" || tipo === "aceite_entrega") && !versao.entregue) return resp(422, { erro: "decisão sobre entrega precisa da versão entregue" });
      const papel = acessos[sessao.pessoa];
      if (!papel) return resp(403, { erro: "sem cadastro neste projeto" });
      if (!PAPEIS_DECIDEM.includes(papel) || !revisores.includes(sessao.pessoa)) return resp(403, { erro: `${sessao.pessoa} (${papel}) não decide: só quem é revisor` });
      const pedido = canonico({ tipo, projeto, revisao, demanda, protocolo, hash_conteudo, versao, nota: String(nota).trim(), por: sessao.pessoa });
      const ja = porIdem.get(idem);
      if (ja) return ja.pedido === pedido ? resp(200, { ja_existia: true, recibo: ja.recibo }) : resp(409, { erro: "idem já usado com outro conteúdo" });
      const anterior = eventos.length ? eventos[eventos.length - 1].hash : "0".repeat(64);
      const ev = { contrato: CONTRATO, seq: eventos.length + 1, tipo, por: sessao.pessoa, papel, projeto, revisao, demanda, protocolo, hash_conteudo,
        versao: { marcada: versao.marcada, entregue: versao.entregue || null }, nota: String(nota).trim() || null, em: agora(), anterior, publicacao_autorizada: false };
      ev.hash = "sha256:" + sha(canonico(ev));
      const assinatura = b64(await sub().sign(ASS, par.privateKey, new TextEncoder().encode(ev.hash)));
      const recibo = Object.freeze({ evento: Object.freeze(ev), assinatura, kid });
      eventos.push(recibo.evento); porIdem.set(idem, { pedido, recibo });
      return resp(201, { recibo });
    }
    /** GET /estudio/v1/aprovacoes?projeto=&revisao= — histórico persistente (quem é membro lê) */
    function historico(sessao, { projeto, revisao }) {
      if (!sessao || !acessos[sessao.pessoa]) return resp(403, { erro: "sem cadastro neste projeto" });
      const lista = eventos.filter((e) => e.projeto === projeto && (!revisao || e.revisao === revisao));
      return resp(200, { eventos: lista.map((e) => ({ ...e })), cadeia: conferirCadeia() });
    }
    function conferirCadeia() {
      let ant = "0".repeat(64);
      for (const e of eventos) { const { hash, ...resto } = e; if (e.anterior !== ant || hash !== "sha256:" + sha(canonico(resto))) return { ok: false, quebra: e.seq }; ant = hash; }
      return { ok: true, eventos: eventos.length };
    }
    /** Guarda do Maestro no D4: encaminha só demanda cuja ÚLTIMA decisão é aprovação deste mesmo conteúdo (ou correção pedida da entrega) */
    // D4 v5: a revisão entra na chave (o D6 numera DV-001… por revisão; sem ela, a aprovação de uma revisão liberaria a mesma DV de outra)
    function guardaMaestro({ projeto, revisao, demanda, hash_conteudo }) {
      const ult = eventos.filter((e) => e.projeto === projeto && (revisao === undefined || e.revisao === revisao) && e.demanda === demanda && e.tipo !== "aceite_entrega").pop();
      if (!ult) return { ok: false, status: 428, erro: "sem aprovação registrada no servidor" };
      if (ult.tipo === "revogacao") return { ok: false, status: 409, erro: "aprovação revogada" };
      if (ult.hash_conteudo !== hash_conteudo) return { ok: false, status: 409, erro: "a aprovação registrada é de outro conteúdo" };
      return { ok: true, evento: ult.hash, tipo: ult.tipo };
    }
    return { contrato: CONTRATO, chavePublica: publica, kid, registrar, historico, conferirCadeia, guardaMaestro, get total() { return eventos.length; } };
  }

  /** No aparelho: o recibo é legítimo? (assinatura do servidor + hash do evento) — usa só a chave pública */
  async function conferirRecibo(recibo, chavePublica) {
    try {
      if (!recibo || !recibo.evento || !recibo.assinatura) return { ok: false, motivo: "recibo incompleto" };
      const { hash, ...resto } = recibo.evento;
      if (hash !== "sha256:" + sha(canonico(resto))) return { ok: false, motivo: "evento alterado depois de assinado" };
      const k = await sub().importKey("jwk", chavePublica, ALG, false, ["verify"]);
      const ok = await sub().verify(ASS, k, deB64(recibo.assinatura), new TextEncoder().encode(hash));
      return ok ? { ok: true } : { ok: false, motivo: "assinatura não confere com a chave do servidor" };
    } catch (e) { return { ok: false, motivo: "recibo ilegível: " + e.message }; }
  }
  /**
   * Confere o histórico LOCAL (fluxo da etapa 8) contra os recibos do servidor: cada aprovação e cada conclusão guardada no aparelho
   * precisa de um recibo válido, da mesma pessoa e do mesmo conteúdo. É o que fecha o limite do C-3 (cadeia local refeita do zero).
   */
  async function conferirHistoricoLocal(estadoFluxo, chavePublica) {
    const problemas = [];
    for (const d of estadoFluxo.demandas || []) {
      for (const [campo, tipos] of [["aprovacao", ["aprovacao"]], ["conclusao", ["aceite_entrega", "pedido_correcao"]]]) {
        const x = d[campo]; if (!x) continue;
        if (!x.recibo) { problemas.push({ demanda: d.id, campo, motivo: "sem recibo do servidor" }); continue; }
        const c = await conferirRecibo(x.recibo, chavePublica);
        if (!c.ok) { problemas.push({ demanda: d.id, campo, motivo: c.motivo }); continue; }
        const e = x.recibo.evento;
        if (!tipos.includes(e.tipo) || e.demanda !== d.id || e.por !== x.por) problemas.push({ demanda: d.id, campo, motivo: "recibo de outra decisão" });
        else if (campo === "aprovacao" && e.hash_conteudo !== x.hash_conteudo) problemas.push({ demanda: d.id, campo, motivo: "recibo de outro conteúdo" });
        else if (campo === "conclusao" && (e.tipo === "aceite_entrega") !== (x.decisao === "aceitar")) problemas.push({ demanda: d.id, campo, motivo: "decisão local diferente da registrada" });
      }
    }
    return { ok: !problemas.length, problemas };
  }
  /** idem determinístico (como o canal do D4): a mesma decisão repetida nunca vira duas */
  const idemDe = (pessoa, tipo, demanda, hash) => "apv-" + sha(`${CONTRATO}\n${pessoa}\n${tipo}\n${demanda}\n${hash}`).slice(0, 24);

  const api = { CONTRATO, TIPOS, CAMPOS, PAPEIS_DECIDEM, criarServidorAprovacoes, conferirRecibo, conferirHistoricoLocal, idemDe };
  if (NODE) module.exports = api; else raiz.C2Aprovacoes = api;
})(typeof globalThis !== "undefined" ? globalThis : this);
