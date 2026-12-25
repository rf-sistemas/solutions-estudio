/* D8 · alertas da vigia do D7 no Estúdio do Renato (LABORATÓRIO, DESLIGADO até a linha do index.html ter data-ligado="1").
 *  - Um bloco na Central "Hoje", pelo EstudioDia.anexar() do D7. Nada flutua e nenhum arquivo do D7 ou do D1 muda.
 *  - Com o Estúdio fechado, o tablet é avisado por notificação (sw.js desta pasta), depois que o Renato toca em "Avisar neste aparelho".
 *  - Quem não é o Renato não vê nada: a leitura responde 403 e o bloco nem aparece.
 *  - Se a leitura falhar ou a vigia parar, o bloco diz isso. Silêncio não é tratado como "tudo certo".
 * Só leitura da operação. "Ciente" registra que ele viu; não resolve, não assina e não emite ordem. */
(function () {
  "use strict";
  if (window.EstudioAvisosVigia) return;
  const TAG = document.currentScript, LIGADO = !!TAG && TAG.dataset.ligado === "1", BASE = TAG ? new URL("./", TAG.src).href : "";
  const FORMATO = "AVISO-VIGIA/1", TEMPOS = { ler: 30000, raro: 300000, velho: 180000, limite: 8000 };
  let S = null;
  const el = (t, c, x) => { const e = document.createElement(t); if (c) e.className = c; if (x != null) e.textContent = x; return e; };
  const hora = (t) => new Date(t).toLocaleString("pt-BR", { timeZone: "America/Bahia", day: "2-digit", month: "2-digit", hour: "2-digit", minute: "2-digit" });
  const valido = (a) => !!a && Number.isSafeInteger(a.id) && a.id > 0 && Number.isInteger(a.etapa) && typeof a.titulo === "string" && typeof a.texto === "string" && Number.isFinite(Date.parse(a.etapa_em));
  const podePush = () => "serviceWorker" in navigator && "PushManager" in window && "Notification" in window && window.isSecureContext && window.top === window;

  function iniciar({ pessoa, url, anon, token, aoVencer, tempos } = {}) {
    parar(); if (!LIGADO || !pessoa || !url || typeof token !== "function" || !window.EstudioDia?.anexar) return false;
    const s = S = { T: { ...TEMPOS, ...tempos }, url, anon, token, aoVencer, r: null, lidoEm: 0, falhou: false, lendo: null, de_novo: false, timer: null, no: el("div", "avv"), secao: null, reg: null, push: "", ocupado: false, erroPush: "" };
    s.volta = () => { if (document.visibilityState !== "hidden") ler(s); };
    s.recado = (e) => { const d = e.data; if (!d || d.de !== "avisos-vigia" || S !== s) return;
      if (d.abrir) { ler(s); window.EstudioDia.abrir(); }
      else if (d.aviso) ler(s).then((ok) => e.ports[0]?.postMessage(ok && S === s && s.r.avisos.some((a) => a.id === d.aviso.id && a.etapa === d.aviso.etapa) && document.visibilityState === "visible" ? anunciar(s, d.aviso) : "nao")); };
    addEventListener("online", s.volta); document.addEventListener("visibilitychange", s.volta); navigator.serviceWorker?.addEventListener("message", s.recado);
    ler(s).then(() => { if (S === s && s.secao && new URLSearchParams(location.search).get("avisos") === "vigia") window.EstudioDia.abrir(); });
    return true;
  }
  function parar() {
    const s = S; if (!s) return; S = null; clearTimeout(s.timer); clearTimeout(s.tFaixa); removeEventListener("online", s.volta); document.removeEventListener("visibilitychange", s.volta); navigator.serviceWorker?.removeEventListener("message", s.recado);
    s.secao?.soltar(); s.faixa?.remove();
  }
  async function rpc(s, op, p = {}) {
    const usado = s.token(), pedir = (t) => fetch(s.url + "/rest/v1/rpc/avisos_vigia", { method: "POST", headers: { apikey: s.anon, Authorization: "Bearer " + t, "Content-Type": "application/json" }, body: JSON.stringify({ op, p }), signal: AbortSignal.timeout(s.T.limite) });
    let r = await pedir(usado); if (r.status === 401 && s.token() && s.token() !== usado) r = await pedir(s.token());   // o login foi renovado no caminho
    if (!r.ok) throw Object.assign(new Error("HTTP " + r.status), { status: r.status }); return r.json();
  }
  /** uma leitura por vez; quem pede durante uma leitura recebe a seguinte (a que já estava em curso pode ser anterior ao aviso) */
  function ler(s) {
    if (s.lendo) return s.proxima ??= s.lendo.then(() => { s.proxima = null; return S === s ? ler(s) : false; });
    clearTimeout(s.timer); let espera = s.T.ler;
    return s.lendo = (async () => {
      try {
        const r = await rpc(s, "ler"); if (S !== s) return false;
        if (r?.formato !== FORMATO || !Array.isArray(r.avisos)) throw new Error("fora do contrato");
        s.r = { ...r, avisos: r.avisos.filter(valido) }; s.falhou = false; s.lidoEm = Date.now();
        if (!s.secao) { s.secao = window.EstudioDia.anexar({ id: "vigia", titulo: "Alertas da operação", vazio: "Nenhum alerta aberto na última leitura.", no: s.no, contar: () => abertos(s).length, sub: (n) => `${n} ${n === 1 ? "alerta" : "alertas"}`, aoDesligar: parar }); conferirPush(s); }
        limparNotificacoes(s); return true;
      } catch (e) {
        if (S !== s) return false;
        if (e.status === 401) { const f = s.aoVencer; parar(); f?.(); return false; }
        if (e.status === 403 || e.status === 404) { s.r = null; s.secao?.soltar(); s.secao = null; espera = s.T.raro; }   // não é o Renato, ou o banco ainda não tem a leitura
        else s.falhou = true;
        return false;
      } finally { s.lendo = null; if (S === s) { desenhar(s); s.timer = setTimeout(() => ler(s), espera); } }
    })();
  }
  const abertos = (s) => (s.r ? s.r.avisos.filter((a) => !a.ciente) : []);

  /* ---------- tela ---------- */
  const CSS = `.avv{display:flex;flex-direction:column;gap:8px;font-size:14px;color:#0f1b33}.avv *{box-sizing:border-box}.avv-c{background:#fff;border:1px solid #dbe3f2;border-left:4px solid #b77900;border-radius:12px;padding:12px 14px}.avv-c[data-grave]{border-left-color:#b3201f}
.avv-c[data-ciente]{opacity:.75}.avv-t{font-size:15px;font-weight:700}.avv-c[data-grave] .avv-t{color:#b3201f}.avv-l{margin-top:2px;line-height:1.45;color:#3d4d6d;overflow-wrap:anywhere}.avv-p{display:flex;flex-wrap:wrap;align-items:center;justify-content:space-between;gap:8px;margin-top:6px;font-size:13px;color:#5a6b8c}
.avv button{font:inherit;font-weight:600;min-height:44px;padding:0 16px;border-radius:10px;border:1px solid #dbe3f2;background:#fff;color:#0a2a6b;cursor:pointer}.avv button:focus-visible{outline:3px solid #2f6bff;outline-offset:1px}.avv-s{background:#fff3dd;color:#7a4900;border-radius:10px;padding:8px 12px;font-size:13px;line-height:1.45}
.avv-faixa{position:absolute;width:1px;height:1px;overflow:hidden;clip-path:inset(50%)}`;
  function problemas(s) {
    const r = s.r, l = []; if (s.falhou) l.push(s.lidoEm ? `Sem leitura desde ${hora(s.lidoEm)}. Os alertas abaixo podem estar velhos.` : "Não consegui ler os alertas.");
    if (!r) return l; if (!r.ligado) l.push("Os avisos da vigia estão desligados."); else { if (!r.vigia_ligada) l.push("A vigia está desligada: nada novo vai aparecer aqui."); if (r.atrasado) l.push("O envio de avisos está parado há mais de 5 minutos."); else if (r.com_erro) l.push("Parte dos avisos falhou no último ciclo. O envio tenta de novo a cada minuto.");
      if (!r.joana_assinada) l.push("A Joana não está recebendo estes alertas: falta a assinatura do evento no ChatGPT."); } return l; }
  function desenhar(s) {
    if (!s.secao) return; if (!document.getElementById("avv-css")) { const c = el("style"); c.id = "avv-css"; c.textContent = CSS; document.head.appendChild(c); }
    const foco = s.no.contains(document.activeElement) ? document.activeElement.dataset.k : null, novo = [...problemas(s).map((t) => el("div", "avv-s", t))];
    for (const a of s.r?.avisos || []) {
      const c = el("div", "avv-c"); c.dataset.id = a.id; if (a.grave) c.dataset.grave = ""; if (a.ciente) c.dataset.ciente = "";
      const p = el("div", "avv-p"); p.append(el("span", "", hora(a.etapa_em) + (a.joana_ciente ? " · a Joana já viu" : "") + (a.ciente ? " · você já viu" : "")));
      if (!a.ciente) { const b = el("button", "", "Ciente"); b.type = "button"; b.dataset.k = "c" + a.id; b.setAttribute("aria-label", "Ciente: " + a.titulo); b.onclick = () => ciente(s, a, b); p.append(b); }
      c.append(el("div", "avv-t", a.titulo), el("div", "avv-l", a.texto), p); novo.push(c); }
    novo.push(...linhaPush(s)); s.no.replaceChildren(...novo); if (foco) s.no.querySelector(`[data-k="${foco}"]`)?.focus(); s.secao.mudou();
  }
  async function ciente(s, a, b) { b.disabled = true; b.textContent = "Registrando…"; try { await rpc(s, "ciente", { id: a.id, etapa: a.etapa }); } catch (_) { if (S === s) { b.disabled = false; b.textContent = "Não registrou. Tentar de novo"; } return; } if (S === s) await ler(s); }
  /** o Estúdio está à vista: o aviso entra na lista e é lido em voz pelo leitor de tela; o número do "Hoje" muda. Assim o tablet não toca também */
  function anunciar(s, a) { s.faixa ??= document.body.appendChild(Object.assign(el("div", "avv-faixa"), { role: "status" })); s.faixa.textContent = a.titulo; return document.getElementById("edHojeN")?.offsetParent || document.getElementById("edBarraN")?.offsetParent ? "mostrado" : "nao"; }

  /* ---------- notificação com o Estúdio fechado ---------- */
  function linhaPush(s) {
    if (!s.r?.chave_push || !s.push) return []; const p = el("div", "avv-p");
    if (s.push === "sem") return [el("div", "avv-l", "Este navegador não recebe avisos com o Estúdio fechado.")];
    if (s.push === "negado") return [el("div", "avv-s", "As notificações estão bloqueadas neste aparelho. Libere nas configurações do site, no Chrome, e recarregue.")];
    const lig = s.push === "ligado", b = el("button", "", lig ? "Parar de avisar neste aparelho" : "Avisar neste aparelho"); b.type = "button"; b.dataset.k = "push"; b.disabled = s.ocupado; b.onclick = () => trocarPush(s, !lig);
    p.append(el("span", "", s.erroPush || (lig ? "Este aparelho avisa mesmo com o Estúdio fechado." : "Com o Estúdio fechado, este aparelho não avisa.")), b); return [p]; }
  const bytes = (t) => Uint8Array.from(atob(t.replace(/-/g, "+").replace(/_/g, "/")), (c) => c.charCodeAt(0));
  const resumo = async (t) => [...new Uint8Array(await crypto.subtle.digest("SHA-256", new TextEncoder().encode(t)))].map((x) => x.toString(16).padStart(2, "0")).join("");
  const mandar = (s, i) => { const j = i.toJSON(); return rpc(s, "aparelho_ligar", { endpoint: j.endpoint, p256dh: j.keys.p256dh, auth: j.keys.auth, nome: /Android/.test(navigator.userAgent) ? "Android" : "Computador" }); };
  async function conferirPush(s) {
    if (!podePush()) s.push = "sem"; else if (Notification.permission === "denied") s.push = "negado";
    else try {
      s.reg = await navigator.serviceWorker.getRegistration(BASE); if (s.reg && s.reg.scope !== BASE) s.reg = null; const i = s.reg && Notification.permission === "granted" ? await s.reg.pushManager.getSubscription() : null; s.push = i ? "ligado" : "desligado";
      if (i && S === s && s.r && !s.r.aparelhos.includes(await resumo(i.endpoint))) await mandar(s, i);   // o navegador trocou o endereço, ou o banco tinha desligado este
    } catch (_) { s.push = s.push || "desligado"; }
    if (S === s) desenhar(s);
  }
  async function trocarPush(s, ligar) {
    s.ocupado = true; s.erroPush = ""; desenhar(s);
    try {
      if (ligar) {
        if (await Notification.requestPermission() !== "granted") { s.push = Notification.permission === "denied" ? "negado" : "desligado"; return; }
        s.reg = await navigator.serviceWorker.register(BASE + "sw.js", { scope: BASE }); await ativo(s.reg);
        const antes = await s.reg.pushManager.getSubscription(); if (antes) await antes.unsubscribe();   // a chave pode ter mudado
        await mandar(s, await s.reg.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: bytes(s.r.chave_push) })); s.push = "ligado";
      } else { const i = await s.reg?.pushManager.getSubscription(); if (i) { await rpc(s, "aparelho_desligar", { endpoint: i.endpoint }); await i.unsubscribe(); } await s.reg?.unregister(); s.reg = null; s.push = "desligado"; }
    } catch (_) { s.erroPush = ligar ? "Não consegui ligar. Tente de novo." : "Não consegui desligar. Tente de novo."; }
    finally { s.ocupado = false; if (S === s) desenhar(s); }
  }
  const ativo = (r) => new Promise((ok) => { if (r.active) return ok(); const w = r.installing || r.waiting; w.addEventListener("statechange", () => { if (w.state === "activated") ok(); }); });
  /** alerta resolvido ou já visto sai da barra de notificações do aparelho */
  async function limparNotificacoes(s) { try { const vivos = new Set(abertos(s).map((a) => "vigia-" + a.id)); for (const n of (await s.reg?.getNotifications()) || []) if (!vivos.has(n.tag)) n.close(); } catch (_) { /* só arrumação */ } }

  window.EstudioAvisosVigia = { LIGADO, iniciar, parar, estado: () => (S ? { visivel: !!S.secao, abertos: abertos(S).length, falhou: S.falhou, push: S.push } : null) };
})();
