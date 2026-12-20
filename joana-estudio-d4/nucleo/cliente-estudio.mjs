// D4 · Demanda nº 20 — cliente do canal Joana no Estúdio (para o D8 ligar na tela; não é tela). Sem dependências; navegador e Node.
// Garante, do lado do navegador, o que o banco garante do lado do servidor:
//   - um pedido = um pedido_id, gravado ANTES de enviar: recarregar a página, tocar duas vezes ou perder a conexão reenvia o MESMO id;
//   - dois toques no mesmo instante viram UMA chamada (a segunda recebe a mesma promessa);
//   - o canal Joana NUNCA chama o Motor pago: este módulo só conhece a rota do Estúdio (`chamar`), nunca a função estudio-motor.
// Dependências injetadas: chamar(metodo, caminho, corpo) → {status, j}; guarda {ler(k), pôr(k, v)} (localStorage no navegador);
// aleatorio(n) → Uint8Array (crypto.getRandomValues no navegador).

const hex = (b) => [...b].map((x) => x.toString(16).padStart(2, "0")).join("");
export const ROTA = "/estudio/v1/pedidos";
export const RE_PROTOCOLO = /^DEM-\d{8}-[0-9A-Z]{8}$/;

export function criarCliente({ chamar, guarda, aleatorio }) {
  const voando = new Map();   // chave → promessa (segundo toque no mesmo instante)
  const novo = (pref) => pref + "-" + hex(aleatorio(12));
  const chavePedido = (projeto) => "joana_pendente:" + projeto;
  const umaVez = (chave, fn) => {
    if (voando.has(chave)) return voando.get(chave);
    const pr = (async () => { try { return await fn(); } finally { voando.delete(chave); } })();
    voando.set(chave, pr); return pr;
  };
  const rede = async (metodo, caminho, corpo) => {
    try { return await chamar(metodo, caminho, corpo); }
    catch (e) { return { status: 0, j: { erro: "sem conexão: " + String(e?.message || e) } }; }
  };

  /** registra o pedido como demanda com protocolo. O texto é o que a pessoa escreveu; projeto = id do projeto aberto. */
  async function enviarPedido({ projeto, texto }) {
    const t = String(texto || "").trim();
    if (!projeto || t.length < 10) return { ok: false, status: 422, erro: "escreva o pedido (mínimo 10 caracteres)" };
    const k = chavePedido(projeto);
    return umaVez(k, async () => {
      const pend = guarda.ler(k);
      const pedido_id = pend && pend.texto === t ? pend.pedido_id : novo("ped");
      guarda.pôr(k, { pedido_id, texto: t, desde: pend?.desde || new Date().toISOString() });   // grava ANTES de enviar
      const r = await rede("POST", ROTA, { pedido_id, projeto, texto: t });
      if (r.status === 201 || r.status === 200) {
        guarda.pôr(k, null);
        guarda.pôr("joana_ultimo:" + projeto, r.j.protocolo);
        return { ok: true, status: r.status, protocolo: r.j.protocolo, ja_existia: !!r.j.ja_existia, aviso: r.j.aviso || null, situacao: r.j.situacao };
      }
      // 0 = sem conexão / 5xx: o pendente FICA (o próximo envio ou retomar() usa o mesmo pedido_id). 4xx: recusa definitiva, limpa.
      if (r.status >= 400 && r.status < 500) guarda.pôr(k, null);
      return { ok: false, status: r.status, erro: r.j?.erro || "erro " + r.status, pendente: r.status === 0 || r.status >= 500 };
    });
  }

  /** depois de recarregar a página: reenvia o pedido que ficou pendente, com o MESMO pedido_id */
  async function retomar(projeto) {
    const pend = guarda.ler(chavePedido(projeto));
    return pend ? enviarPedido({ projeto, texto: pend.texto }) : { ok: true, nada: true };
  }

  const escrever = (tipo, sufixo) => async (protocolo, texto) => {
    if (!RE_PROTOCOLO.test(String(protocolo))) return { ok: false, status: 422, erro: "protocolo inválido" };
    const t = String(texto || "").trim(); if (t.length < 3) return { ok: false, status: 422, erro: "texto curto" };
    const k = `joana_${tipo}:${protocolo}`;
    return umaVez(k, async () => {
      const pend = guarda.ler(k);
      const idem = pend && pend.texto === t ? pend.idem : novo(tipo === "correcao" ? "cor" : "msg");
      guarda.pôr(k, { idem, texto: t });
      const r = await rede("POST", `${ROTA}/${protocolo}/${sufixo}`, { idem, texto: t });
      if (r.status === 201 || r.status === 200) { guarda.pôr(k, null); return { ok: true, status: r.status, ja_existia: !!r.j.ja_existia, situacao: r.j.situacao }; }
      if (r.status >= 400 && r.status < 500) guarda.pôr(k, null);
      return { ok: false, status: r.status, erro: r.j?.erro || "erro " + r.status, pendente: r.status === 0 || r.status >= 500 };
    });
  };

  async function acompanhar(protocolo, desde = 0) {
    if (!RE_PROTOCOLO.test(String(protocolo))) return { ok: false, status: 422, erro: "protocolo inválido" };
    const r = await rede("GET", `${ROTA}/${protocolo}?desde=${Number(desde) || 0}`);
    return r.status === 200 ? { ok: true, ...r.j } : { ok: false, status: r.status, erro: r.j?.erro || "erro " + r.status };
  }

  return { enviarPedido, retomar, enviarMensagem: escrever("mensagem", "mensagens"), pedirCorrecao: escrever("correcao", "correcoes"), acompanhar };
}

/**
 * Para o D8: qual caminho um envio da caixa de conversa toma. Hoje (ec0bc55) "Automático" vai ao Motor pago.
 * Proposta: Automático e Joana → canal Joana (sem custo). Motor só com escolha explícita da pessoa E protocolo autorizado pelo Renato.
 * SOL nunca vai ao Motor (K4K2A3).
 */
export function escolherCanal({ ia, projeto, motorAutorizado = false }) {
  if (projeto === "sol") return { canal: "pts_sol", motivo: "projeto SOL vai pelo registro PTS (ec0bc55)" };
  if (ia === "motor") return motorAutorizado === true
    ? { canal: "motor", motivo: "Motor escolhido e autorizado pelo Renato" }
    : { canal: "bloqueado", motivo: "o Motor pago precisa de autorização explícita do Renato para este pedido" };
  if (ia === "iap") return { canal: "iap", motivo: "IA Própria (sem custo de Motor)" };
  return { canal: "joana", motivo: "pedido registrado como demanda; a Joana responde pelo conector (assíncrono)" };
}
