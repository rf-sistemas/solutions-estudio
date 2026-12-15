// Central do Estúdio · núcleo da COMUNICAÇÃO BIDIRECIONAL com confirmação e resposta PTS (proposta ORD-20261214-SEW4K2EM, homologação).
// Puro: sem rede, sem banco. Modela o protocolo; o transporte real continua sendo a ponte v2 (git) + o registro pts-hml.
//
//  C1 toda mensagem tem id determinístico (sha256 do canônico de de/para/ordem/tipo/texto/ref) → reenviar a mesma mensagem não duplica.
//  C2 confirmação (ack): só o destinatário confirma; confirmar de novo é idempotente; mensagem sem confirmação no prazo é reenviada
//     até `maxReenvios` vezes e depois vira `sem_confirmacao` (o chamador registra impedimento — nada silencioso).
//  C3 resposta: só depois de confirmada, só pelo destinatário, e SEMPRE com a referência do evento no PTS (tarefa TSK-…, seq ≥ 1,
//     tipo do evento). A resposta nasce como mensagem nova no sentido oposto (bidirecional), com `em_resposta_a`.
//  C4 sentidos: central→agente (ordem/pergunta) e agente→central (pergunta/aviso). Mensagem para si mesmo é recusada.
//  C5 histórico append-only (mesma cadeia de hash da fila).
//  A8 (D3 nota 108): a deduplicação vale só enquanto a mensagem igual está ABERTA (enviada/confirmada). Depois de respondida ou
//     sem_confirmacao, a mesma pergunta pode ser feita de novo (nova mensagem, `vez` + 1). Com `chave` explícita, a chave manda:
//     mesma chave + mesmo conteúdo = mesma mensagem; mesma chave + outro conteúdo = 422.
//  (A6 referência PTS verificada no registro e A7 `por` autenticado ficam na SQL v5.11 — o núcleo recebe `conferirPts` opcional.)
import { createHash } from "node:crypto";
import { canon } from "./fila-core.mjs";

const sha = (s) => createHash("sha256").update(s).digest("hex");
const TIPOS = new Set(["ordem", "pergunta", "aviso", "resposta"]);
const PARTES = /^(central|joana|renato|dev1-claude|desenvolvedor-2|desenvolvedor-3)$/;

export function criarCanal(opcoes = {}, relogio = () => Date.now()) {
  const cfg = { prazoConfirmacaoMs: 5 * 60_000, maxReenvios: 2, conferirPts: null, ...opcoes };
  const msgs = new Map(); const hist = []; const chaves = new Map();
  const ABERTA = new Set(["enviada", "confirmada"]);
  const reg = (tipo, d) => {
    const anterior = hist.length ? hist[hist.length - 1].hash : "0".repeat(64);
    const e = { seq: hist.length + 1, em: new Date(relogio()).toISOString(), tipo, ...d };
    e.hash = sha(anterior + canon({ ...e, hash: undefined })); hist.push(e); return e;
  };
  const r = (ok, x) => ({ ok, ...x });

  function enviar({ de, para, tipo, ordem = null, texto, em_resposta_a = null, pts = null, chave = null }) {
    if (!PARTES.test(String(de)) || !PARTES.test(String(para))) return r(false, { status: 422, motivo: "parte desconhecida" });
    if (de === para) return r(false, { status: 422, motivo: "mensagem para si mesmo" });
    if (!TIPOS.has(tipo)) return r(false, { status: 422, motivo: "tipo inválido" });
    if (typeof texto !== "string" || !texto.trim() || texto.length > 4000) return r(false, { status: 422, motivo: "texto vazio ou longo demais" });
    if (tipo === "resposta" && !em_resposta_a) return r(false, { status: 422, motivo: "resposta sem referência" });
    if (chave !== null && !/^[A-Za-z0-9._:-]{1,80}$/.test(String(chave))) return r(false, { status: 422, motivo: "chave inválida" });
    const conteudo = { de, para, tipo, ordem, texto, em_resposta_a };
    const impressao = sha(canon(conteudo));
    if (chave !== null) {   // chave explícita: idempotência pela chave do remetente
      const k = de + "|" + chave, ja = chaves.get(k);
      if (ja) return ja.impressao === impressao ? r(true, { status: 200, id: ja.id, repetida: true })
        : r(false, { status: 422, motivo: "chave já usada com outro conteúdo" });
    }
    // A8: sem chave, a mensagem igual só é "repetida" enquanto a anterior está aberta; encerrada, nasce outra (vez + 1)
    let vez = 1, id;
    for (;;) {
      id = "MSG-" + sha(canon({ ...conteudo, ...(chave !== null ? { chave } : {}), ...(vez > 1 ? { vez } : {}) })).slice(0, 24);
      const ja = msgs.get(id);
      if (!ja) break;
      if (ABERTA.has(ja.estado) || chave !== null) return r(true, { status: 200, id, repetida: true });
      vez += 1;
    }
    if (chave !== null) chaves.set(de + "|" + chave, { id, impressao });
    const m = { id, de, para, tipo, ordem, texto, em_resposta_a, pts, chave, vez, estado: "enviada", enviadaEm: relogio(), reenvios: 0, resposta: null };
    msgs.set(id, m); reg("enviada", { msg: id, de, para, tipo_msg: tipo, ordem, em_resposta_a });
    return r(true, { status: 201, id });
  }

  function confirmar(id, por) {
    const m = msgs.get(id);
    if (!m) return r(false, { status: 404, motivo: "mensagem desconhecida" });
    if (m.para !== por) return r(false, { status: 403, motivo: "só o destinatário confirma" });
    if (m.estado === "sem_confirmacao") return r(false, { status: 410, motivo: "prazo de confirmação esgotado; a central já registrou impedimento" });
    if (m.estado !== "enviada") return r(true, { status: 200, repetida: true });
    m.estado = "confirmada"; m.confirmadaEm = relogio(); reg("confirmada", { msg: id, por });
    return r(true, { status: 201 });
  }

  /** pts: { tarefa: "TSK-…", seq: n, evento: "nota"|"estado"|… } — a resposta prova que o trabalho foi gravado no registro */
  function responder(id, por, texto, pts) {
    const m = msgs.get(id);
    if (!m) return r(false, { status: 404, motivo: "mensagem desconhecida" });
    if (m.para !== por) return r(false, { status: 403, motivo: "só o destinatário responde" });
    if (m.estado === "enviada") return r(false, { status: 409, motivo: "confirme antes de responder" });
    if (m.estado === "sem_confirmacao") return r(false, { status: 410, motivo: "mensagem expirada" });
    if (!pts || !/^TSK-[0-9A-Z-]{6,30}$/.test(String(pts.tarefa || "")) || !Number.isInteger(pts.seq) || pts.seq < 1 || !String(pts.evento || ""))
      return r(false, { status: 422, motivo: "resposta sem referência PTS válida (tarefa, seq, evento)" });
    // A6: se houver verificador (na SQL v5.11 é obrigatório: o evento existe, é do mesmo emissor e é posterior à pergunta)
    if (cfg.conferirPts && !cfg.conferirPts(pts, { por, mensagem: { ...m } })) return r(false, { status: 422, motivo: "referência PTS não confere no registro" });
    if (m.resposta) return m.resposta.pts.tarefa === pts.tarefa && m.resposta.pts.seq === pts.seq
      ? r(true, { status: 200, id: m.resposta.id, repetida: true }) : r(false, { status: 409, motivo: "já respondida com outra referência" });
    const v = enviar({ de: por, para: m.de, tipo: "resposta", ordem: m.ordem, texto, em_resposta_a: id, pts });
    if (!v.ok) return v;
    m.estado = "respondida"; m.resposta = { id: v.id, pts: { ...pts } };
    reg("respondida", { msg: id, resposta: v.id, pts: { tarefa: pts.tarefa, seq: pts.seq, evento: pts.evento } });
    return r(true, { status: 201, id: v.id });
  }

  /** prazos: reenvio limitado; esgotado → sem_confirmacao (devolve a lista para o chamador registrar impedimento) */
  function ciclo() {
    const agora = relogio(); const reenviar = [], esgotadas = [];
    for (const m of msgs.values()) {
      if (m.estado !== "enviada") continue;
      if (agora - m.enviadaEm < cfg.prazoConfirmacaoMs) continue;
      if (m.reenvios < cfg.maxReenvios) { m.reenvios += 1; m.enviadaEm = agora; reg("reenviada", { msg: m.id, vez: m.reenvios }); reenviar.push(m.id); }
      else { m.estado = "sem_confirmacao"; reg("sem_confirmacao", { msg: m.id, para: m.para, ordem: m.ordem }); esgotadas.push(m.id); }
    }
    return { reenviar, esgotadas };
  }

  return {
    enviar, confirmar, responder, ciclo,
    caixa: (parte) => [...msgs.values()].filter((m) => m.para === parte && m.estado === "enviada").map((m) => ({ ...m })),
    mensagem: (id) => (msgs.has(id) ? { ...msgs.get(id) } : null),
    historico: () => hist.map((e) => ({ ...e })),
  };
}
