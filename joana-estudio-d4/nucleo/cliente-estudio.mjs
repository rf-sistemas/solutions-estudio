// D4 · Demanda nº 20 · 2ª missão — cliente do canal Joana no Estúdio (para o D8 ligar na tela; não é tela). Sem dependências; navegador e Node.
// Garante, do lado do navegador, o que o banco garante do lado do servidor:
//   - um pedido = um pedido_id, gravado ANTES de enviar: recarregar a página, tocar duas vezes ou perder a conexão reenvia o MESMO id;
//   - A-8: FILA de pendentes por projeto — se a rede cai no pedido A e a pessoa escreve o B, o A continua guardado e é reenviado
//     (retomar), e a tela pode mostrar `pendentes(projeto)`; nada é descartado em silêncio;
//   - dois toques no mesmo instante viram UMA chamada (a segunda recebe a mesma promessa);
//   - A-9: mensagem igual em menos de 2 min volta com `confirmar: true` e o aviso; a tela pergunta e reenvia com { repetir: true };
//   - item 7: anexos, imagens marcadas (D6) e áudio sobem antes por /estudio/v1/anexos; o pedido/mensagem leva só o descritor (SHA-256);
//   - o canal Joana NUNCA chama o Motor pago: este módulo só conhece as rotas do Estúdio (`chamar`), nunca a função estudio-motor.
// Dependências injetadas: chamar(metodo, caminho, corpo) → {status, j}; guarda {ler(k), pôr(k, v)} (localStorage no navegador);
// aleatorio(n) → Uint8Array (crypto.getRandomValues no navegador).

const hex = (b) => [...b].map((x) => x.toString(16).padStart(2, "0")).join("");
export const ROTA = "/estudio/v1/pedidos";
export const ROTA_ANEXOS = "/estudio/v1/anexos";
export const ROTA_APROVACOES = "/estudio/v1/aprovacoes";
export const RE_PROTOCOLO = /^DEM-\d{8}-[0-9A-Z]{8}$/;
const norm = (t) => String(t || "").trim().replace(/\s+/g, " ");

// R-2 (D4): sem resposta neste prazo = sem conexão (status 0): o envio fica guardado e repete com o MESMO id. Anexo tem prazo maior.
export const PRAZO_MS = 45_000, PRAZO_ANEXO_MS = 180_000;
export function criarCliente({ chamar, guarda, aleatorio, prazo = PRAZO_MS, prazoAnexo = PRAZO_ANEXO_MS }) {
  const voando = new Map();   // chave → promessa (segundo toque no mesmo instante)
  const novo = (pref) => pref + "-" + hex(aleatorio(12));
  const chaveFila = (projeto) => "joana_pendentes:" + projeto;
  const umaVez = (chave, fn) => {
    if (voando.has(chave)) return voando.get(chave);
    const pr = (async () => { try { return await fn(); } finally { voando.delete(chave); } })();
    voando.set(chave, pr); return pr;
  };
  const rede = async (metodo, caminho, corpo) => {
    let t; const limite = new Promise((_, no) => { t = setTimeout(() => no(new Error("sem resposta do servidor")), caminho === ROTA_ANEXOS ? prazoAnexo : prazo); });
    try { return await Promise.race([chamar(metodo, caminho, corpo), limite]); }
    catch (e) { return { status: 0, j: { erro: "sem conexão: " + String(e?.message || e) } }; }
    finally { clearTimeout(t); }
  };
  const fila = (projeto) => {
    const f = guarda.ler(chaveFila(projeto));
    const antigo = guarda.ler("joana_pendente:" + projeto);   // formato de c047563 (um só pendente): migra para a fila
    const L = Array.isArray(f) ? f : [];
    if (antigo && antigo.pedido_id && !L.some((x) => x.pedido_id === antigo.pedido_id)) L.unshift(antigo);
    if (antigo) guarda.pôr("joana_pendente:" + projeto, null);
    return L;
  };
  const gravarFila = (projeto, L) => guarda.pôr(chaveFila(projeto), L.length ? L : null);
  const tirar = (projeto, pedido_id) => gravarFila(projeto, fila(projeto).filter((x) => x.pedido_id !== pedido_id));

  const enviarItem = (projeto, item) => umaVez("ped:" + item.pedido_id, async () => {
    const corpo = { pedido_id: item.pedido_id, projeto, texto: item.texto, ...(item.trabalho ? { trabalho: item.trabalho } : {}), ...(item.anexos?.length ? { anexos: item.anexos } : {}),
      ...(item.demanda_visual ? { demanda_visual: item.demanda_visual, revisao_visual: item.revisao_visual } : {}), ...(item.nova_conversa ? { nova_conversa: true } : {}) };
    const r = await rede("POST", ROTA, corpo);
    if (r.status === 201 || r.status === 200) {
      tirar(projeto, item.pedido_id);
      guarda.pôr("joana_ultimo:" + projeto, r.j.protocolo);
      return { ok: true, status: r.status, protocolo: r.j.protocolo, ja_existia: !!r.j.ja_existia, aviso: r.j.aviso || null, situacao: r.j.situacao, pendentes: fila(projeto).length };
    }
    // 0 = sem conexão / 5xx: o pendente FICA na fila. 4xx: recusa definitiva deste pedido — sai da fila e a tela mostra o erro.
    if (r.status >= 400 && r.status < 500) tirar(projeto, item.pedido_id);
    return { ok: false, status: r.status, erro: r.j?.erro || "erro " + r.status, pendente: r.status === 0 || r.status >= 500, pendentes: fila(projeto).length };
  });

  /** registra o pedido como demanda com protocolo. projeto = id do projeto aberto; trabalho = id do D8 (AGD-…), se houver. */
  //  pedido_id (opcional) = id derivado da chave de quem chama (adaptador do D8): a mesma chave → o mesmo pedido_id, mesmo sem memória local
  //  demanda_visual + revisao_visual (etapa 8, opcionais, sempre juntos) = DV-001… da revisão do D6: o pedido é a conversa DESSA demanda
  //  visual (uma por demanda) e liga a guarda do Maestro
  // C-8 (consolidação D1): nova_conversa = true → conversa nova de propósito ("+ Nova" da SOL): o servidor não junta ao pedido de mesmo texto
  async function enviarPedido({ projeto, texto, trabalho, anexos, pedido_id, demanda_visual, revisao_visual, nova_conversa }) {
    const t = String(texto || "").trim();
    if (!projeto || t.length < 10) return { ok: false, status: 422, erro: "escreva o pedido (mínimo 10 caracteres)" };
    if (pedido_id !== undefined && !/^ped-[0-9a-f]{24}$/.test(String(pedido_id))) return { ok: false, status: 422, erro: "pedido_id inválido" };
    if (demanda_visual !== undefined && !/^DV-\d{3}$/.test(String(demanda_visual))) return { ok: false, status: 422, erro: "demanda_visual inválida" };
    if ((demanda_visual === undefined) !== (revisao_visual === undefined) || (revisao_visual !== undefined && !(String(revisao_visual).length >= 1 && String(revisao_visual).length <= 120)))
      return { ok: false, status: 422, erro: "demanda_visual vai sempre com revisao_visual" };
    return umaVez("novo:" + projeto + ":" + (pedido_id || norm(t)), async () => {
      const L = fila(projeto);
      let item = pedido_id ? L.find((x) => x.pedido_id === pedido_id) : L.find((x) => norm(x.texto) === norm(t));
      if (!item) {   // grava ANTES de enviar
        item = { pedido_id: pedido_id || novo("ped"), texto: t, desde: new Date().toISOString(), ...(trabalho ? { trabalho } : {}), ...(anexos?.length ? { anexos } : {}),
          ...(demanda_visual ? { demanda_visual, revisao_visual: String(revisao_visual) } : {}), ...(nova_conversa === true ? { nova_conversa: true } : {}) };
        L.push(item); gravarFila(projeto, L);
      }
      return enviarItem(projeto, item);
    });
  }

  /** depois de recarregar a página ou de a rede voltar: reenvia TODOS os pendentes do projeto, na ordem, cada um com o seu pedido_id */
  async function retomar(projeto) {
    const L = fila(projeto);
    if (!L.length) return { ok: true, nada: true, resultados: [] };
    const resultados = [];
    for (const item of L) resultados.push(await enviarItem(projeto, item));
    return { ok: resultados.every((r) => r.ok), resultados, protocolo: resultados.at(-1)?.protocolo, status: resultados.at(-1)?.status };
  }

  /** para a tela avisar "há N pedido(s) aguardando conexão" */
  const pendentes = (projeto) => fila(projeto).map((x) => ({ texto: x.texto, desde: x.desde }));

  const escrever = (tipo, sufixo) => async (protocolo, texto, { anexos, repetir, idem: idemDado } = {}) => {
    if (!RE_PROTOCOLO.test(String(protocolo))) return { ok: false, status: 422, erro: "protocolo inválido" };
    const t = String(texto || "").trim(); if (t.length < 3) return { ok: false, status: 422, erro: "texto curto" };
    const k = `joana_${tipo}:${protocolo}`;
    if (idemDado !== undefined && !/^[a-z]{3}-[0-9a-f]{24}$/.test(String(idemDado))) return { ok: false, status: 422, erro: "idem inválido" };
    return umaVez(k + ":" + (idemDado || norm(t)), async () => {
      const pend = guarda.ler(k);
      const idem = idemDado || (pend && norm(pend.texto) === norm(t) && !repetir ? pend.idem : novo(tipo === "correcao" ? "cor" : "msg"));
      guarda.pôr(k, { idem, texto: t });
      const r = await rede("POST", `${ROTA}/${protocolo}/${sufixo}`, { idem, texto: t, ...(anexos?.length ? { anexos } : {}), ...(repetir ? { repetir: true } : {}) });
      if (r.status === 201 || r.status === 200) {
        guarda.pôr(k, null);
        return { ok: true, status: r.status, ja_existia: !!r.j.ja_existia, situacao: r.j.situacao,
          ...(r.j.provavel_duplicata ? { confirmar: true, aviso: r.j.aviso } : {}) };   // A-9: a tela pergunta "enviar de novo?" → repetir
      }
      if (r.status >= 400 && r.status < 500) guarda.pôr(k, null);
      return { ok: false, status: r.status, erro: r.j?.erro || "erro " + r.status, pendente: r.status === 0 || r.status >= 500 };
    });
  };

  /** sobe um anexo (bytes em base64) e devolve o descritor para pôr em `anexos` do pedido ou da mensagem */
  async function enviarAnexo({ projeto, nome, tipo, dados, origem, duracao_s, transcricao, hash_original }) {
    if (!projeto || typeof dados !== "string" || !dados) return { ok: false, status: 422, erro: "anexo vazio" };
    const corpo = { projeto, nome, tipo, dados, ...(origem ? { origem } : {}), ...(duracao_s ? { duracao_s } : {}), ...(transcricao ? { transcricao } : {}), ...(hash_original ? { hash_original } : {}) };
    const r = await rede("POST", ROTA_ANEXOS, corpo);
    return r.status === 201 ? { ok: true, anexo: r.j.anexo } : { ok: false, status: r.status, erro: r.j?.erro || "erro " + r.status };
  }

  async function ligarTrabalho(protocolo, trabalho) {
    if (!RE_PROTOCOLO.test(String(protocolo))) return { ok: false, status: 422, erro: "protocolo inválido" };
    const r = await rede("POST", `${ROTA}/${protocolo}/trabalho`, { trabalho });
    return r.status === 201 || r.status === 200 ? { ok: true, status: r.status } : { ok: false, status: r.status, erro: r.j?.erro || "erro " + r.status };
  }

  async function acompanhar(protocolo, desde = 0) {
    if (!RE_PROTOCOLO.test(String(protocolo))) return { ok: false, status: 422, erro: "protocolo inválido" };
    const r = await rede("GET", `${ROTA}/${protocolo}?desde=${Number.isSafeInteger(Number(desde)) && Number(desde) > 0 ? Number(desde) : 0}`);
    return r.status === 200 ? { ok: true, ...r.j } : { ok: false, status: r.status, erro: r.j?.erro || "erro " + r.status };
  }

  async function meusPedidos(projeto) {
    const r = await rede("GET", ROTA + (projeto ? "?projeto=" + encodeURIComponent(projeto) : ""));
    return r.status === 200 ? { ok: true, ...r.j } : { ok: false, status: r.status, erro: r.j?.erro || "erro " + r.status };
  }

  // ---- etapa 8 · C-2: histórico de aprovações validado pelo servidor (contrato sol.aprovacoes-visuais/1 do D6 39ef4ca) ----
  // Quem decide vem do login (a rota); o corpo leva só os campos do contrato. O recibo volta assinado pelo servidor; o aparelho confere
  // com a chave pública de chaveAprovacoes() (D6: C2Aprovacoes.conferirRecibo). Repetir o mesmo idem com o mesmo corpo = o mesmo recibo.
  async function registrarAprovacao(corpo) {
    const r = await rede("POST", ROTA_APROVACOES, corpo);
    return r.status === 201 || r.status === 200 ? { ok: true, status: r.status, ja_existia: !!r.j.ja_existia, recibo: r.j.recibo }
      : { ok: false, status: r.status, erro: r.j?.erro || "erro " + r.status };
  }
  async function historicoAprovacoes(projeto, revisao) {
    const q = "?projeto=" + encodeURIComponent(String(projeto || "")) + (revisao ? "&revisao=" + encodeURIComponent(String(revisao)) : "");
    const r = await rede("GET", ROTA_APROVACOES + q);
    return r.status === 200 ? { ok: true, ...r.j } : { ok: false, status: r.status, erro: r.j?.erro || "erro " + r.status };
  }
  async function chaveAprovacoes() {
    const r = await rede("GET", ROTA_APROVACOES + "/chave");
    return r.status === 200 ? { ok: true, ...r.j } : { ok: false, status: r.status, erro: r.j?.erro || "erro " + r.status };
  }

  return { enviarPedido, retomar, pendentes, enviarMensagem: escrever("mensagem", "mensagens"), pedirCorrecao: escrever("correcao", "correcoes"),
    enviarAnexo, ligarTrabalho, acompanhar, meusPedidos, registrarAprovacao, historicoAprovacoes, chaveAprovacoes };
}

/**
 * Para o D8: qual caminho um envio da caixa de conversa toma. Na SOL v11 (main 418354e) e em ec0bc55, "Automático" vai ao Motor pago.
 * Proposta: Automático e Joana → canal Joana (sem custo). Motor só com escolha explícita da pessoa E um protocolo do canal Joana
 * (o servidor confere a autorização do Renato para aquele texto; sem ela, recusa). SOL nunca vai ao Motor (K4K2A3).
 */
export function escolherCanal({ ia, projeto, protocolo }) {
  if (projeto === "sol") return { canal: "pts_sol", motivo: "projeto SOL vai pelo registro PTS" };
  if (ia === "motor") return RE_PROTOCOLO.test(String(protocolo || ""))
    ? { canal: "motor", motivo: "Motor escolhido; o servidor confere a autorização do Renato para este protocolo e texto" }
    : { canal: "bloqueado", motivo: "o Motor pago só recebe pedido com protocolo autorizado pelo Renato" };
  if (ia === "iap") return { canal: "iap", motivo: "IA Própria (sem custo de Motor)" };
  return { canal: "joana", motivo: "pedido registrado como demanda; a Joana responde pelo conector (assíncrono)" };
}
