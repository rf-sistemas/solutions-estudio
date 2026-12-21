/* D1 · Joana ao vivo 1.0.0 (21/12/2026) — fonte em tempo real para o componente EstudioConversa 1.0.0 do D5 (3b51c02). PROPOSTA.
 *
 * Contrato com o D5: EstudioConversa.iniciar({ fontes: JoanaAoVivo.fontes() }) — o componente NÃO muda.
 *   fontes.assinar(protocolo, aoChegar)  Supabase Realtime (WebSocket, protocolo Phoenix 1.0.0, sem biblioteca) na tabela
 *                                         joana_memoria.rascunhos, filtrada pelo protocolo (a RLS só entrega ao dono do pedido).
 *                                         Cada mudança do rascunho vira um evento "trecho" (texto ACUMULADO); quando o rascunho
 *                                         fica final, lê a rota do D4 na hora e entrega a resposta definitiva (sem esperar os 3 s).
 *   fontes.eventos(protocolo, desde)     a MESMA rota do D4 que o componente já usa (GET /estudio-joana/estudio/v1/pedidos/{p}?desde=N),
 *                                         com o trecho corrente acrescentado. O trecho tem seq = seq da mensagem + n/1e6 (fica entre a
 *                                         mensagem e a próxima linha real); o cursor é arredondado para baixo antes de ir à rota.
 * Só leitura: não grava nada, não fala pela Joana. A resposta que vale continua sendo a resposta_joana da cadeia do D4.
 * Só liga nos projetos de JoanaAoVivo.PROJETOS (TST = "teste"); nos outros, devolve exatamente o comportamento padrão do D5.
 * Sem Realtime (rede bloqueada, Realtime fora), tudo continua pela leitura de 3 s do D5: só não há texto parcial.
 */
(function () {
  "use strict";
  if (window.JoanaAoVivo) return;
  const VERSAO = "1.0.0", PROJETOS = ["teste"], BATIDA_MS = 25000, ESPERAS = [1000, 2000, 5000, 10000, 30000];
  const g = (f, p) => { try { return f(); } catch (_) { return p; } };
  const projeto = () => g(() => E.projeto && E.projeto.id, null);
  const ativo = () => PROJETOS.includes(projeto());
  const rota = () => (document.querySelector("script[data-rota]") || {}).dataset?.rota || "estudio-joana";
  const base = () => g(() => FUNC.replace(/\/$/, ""), "") + "/" + rota() + "/estudio/v1/pedidos";
  const cab = () => ({ apikey: g(() => CONFIG.anon, ""), Authorization: "Bearer " + g(() => sessao.access_token, "") });
  const rasc = new Map();       // protocolo → { seq_origem, texto, final, erro, n, em }
  const canais = new Map();     // protocolo → { topico, aoChegar, ref }
  let ws = null, aberto = false, batida = null, tentativas = 0, ref = 0, religar = null, ultimoToken = null;

  function trecho(prot) {
    const r = rasc.get(prot); if (!r || !r.texto) return null;
    const texto = String(r.texto).slice(0, 4000);
    return { tipo: "resposta_joana", autor: "joana", seq: Number(r.seq_origem) + r.n / 1e6, em: r.em, texto, natureza: "trecho", sequencia: r.n, efemero: true,
      dados: { natureza: "trecho", sequencia: r.n, texto } };
  }
  async function lerRota(prot, desde) {
    const d = Math.max(0, Math.floor(Number(desde) || 0));
    const r = await fetch(base() + "/" + encodeURIComponent(prot) + "?desde=" + d, { headers: cab() });
    if (!r.ok) throw new Error("a rota da Joana respondeu " + r.status);
    return r.json();
  }
  async function eventos(prot, desde) {
    const j = await lerRota(prot, desde);
    const t = ativo() ? trecho(prot) : null;
    if (t) j.eventos = [...(j.eventos || []), t];
    return j;
  }

  /* ---------- Realtime (Phoenix 1.0.0) ---------- */
  const url = () => g(() => CONFIG.url.replace(/^http/, "ws").replace(/\/$/, "") + "/realtime/v1/websocket?apikey=" + encodeURIComponent(CONFIG.anon) + "&vsn=1.0.0", null);
  const enviar = (m) => { if (ws && aberto) ws.send(JSON.stringify(m)); };
  function entrar(prot) {
    const c = canais.get(prot); if (!c || !aberto) return;
    c.ref = String(++ref);
    enviar({ topic: c.topico, event: "phx_join", ref: c.ref, join_ref: c.ref, payload: {
      config: { broadcast: { ack: false, self: false }, presence: { key: "", enabled: false }, private: false,
        postgres_changes: [{ event: "*", schema: "joana_memoria", table: "rascunhos", filter: "protocolo=eq." + prot }] },
      access_token: g(() => sessao.access_token, null) } });
  }
  function conectar() {
    if (ws || !url() || typeof WebSocket !== "function") return;
    try { ws = new WebSocket(url()); } catch (_) { ws = null; return agendarReligar(); }
    ws.onopen = () => {
      aberto = true; tentativas = 0; ultimoToken = g(() => sessao.access_token, null);
      for (const p of canais.keys()) entrar(p);
      batida = setInterval(() => {
        enviar({ topic: "phoenix", event: "heartbeat", payload: {}, ref: String(++ref) });
        const t = g(() => sessao.access_token, null);   // sessão renovada: o Realtime recebe o token novo
        if (t && t !== ultimoToken) { ultimoToken = t; for (const c of canais.values()) enviar({ topic: c.topico, event: "access_token", payload: { access_token: t }, ref: String(++ref) }); }
      }, BATIDA_MS);
    };
    ws.onmessage = (ev) => {
      let m; try { m = JSON.parse(ev.data); } catch (_) { return; }
      if (m.event !== "postgres_changes") return;
      const rec = g(() => m.payload.data.record, null); if (!rec || !rec.protocolo) return;
      const c = canais.get(rec.protocolo); if (!c) return;
      const ant = rasc.get(rec.protocolo);
      const r = { seq_origem: rec.seq_origem, texto: rec.texto || "", final: !!rec.final, erro: rec.erro || null, em: rec.atualizado_em || new Date().toISOString(),
        n: ant && ant.seq_origem === rec.seq_origem ? ant.n + 1 : 1 };
      rasc.set(rec.protocolo, r);
      if (r.final) {   // terminou: entrega a definitiva na hora (a rota já tem a resposta_joana — o rascunho final só é gravado depois dela)
        lerRota(rec.protocolo, Math.floor(Number(rec.seq_origem))).then((j) => c.aoChegar((j && j.eventos) || [])).catch(() => {});
        return;
      }
      const t = trecho(rec.protocolo); if (t) c.aoChegar([t]);
    };
    ws.onclose = () => { aberto = false; ws = null; clearInterval(batida); if (canais.size) agendarReligar(); };
    ws.onerror = () => { try { ws && ws.close(); } catch (_) {} };
  }
  function agendarReligar() { clearTimeout(religar); religar = setTimeout(conectar, ESPERAS[Math.min(tentativas++, ESPERAS.length - 1)]); }

  function assinar(prot, aoChegar) {
    if (!ativo() || !prot) return () => {};
    canais.set(prot, { topico: "realtime:joana-" + prot, aoChegar, ref: null });
    if (aberto) entrar(prot); else conectar();
    return () => {
      const c = canais.get(prot); canais.delete(prot); rasc.delete(prot);
      if (c && aberto) enviar({ topic: c.topico, event: "phx_leave", payload: {}, ref: String(++ref) });
      if (!canais.size && ws) { clearTimeout(religar); try { ws.close(); } catch (_) {} }
    };
  }
  window.JoanaAoVivo = { VERSAO, PROJETOS, fontes: () => ({ assinar, eventos }),
    estado: () => ({ conectado: aberto, canais: [...canais.keys()], rascunhos: [...rasc.entries()].map(([p, r]) => ({ protocolo: p, n: r.n, final: r.final, erro: r.erro })) }) };
})();
