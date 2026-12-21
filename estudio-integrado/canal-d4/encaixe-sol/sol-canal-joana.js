/* D8 · Demanda nº 20 · item 10 — ENCAIXE MÍNIMO do canal da Joana na SOL do D7 (v14 publicada @96ee6e3), DESLIGADO por padrão.
 * Script clássico, sem dependências próprias: carrega SÓ os módulos do D4 (@9835cf8) que já existem no repositório
 *   joana-estudio-d4/nucleo/cliente-estudio.mjs    (criarCliente, escolherCanal)
 *   joana-estudio-d4/adaptador/canal-joana-d4.mjs  (criarCanalJoanaD4)
 * e nada mais: não é outro canal, não copia o D4 nem o D6, não mexe nos painéis do D7.
 * Liga com <script … data-ligado="1">, decisão do Renato DEPOIS de aplicar o SQL v4 do D4 e publicar a rota estudio-joana.
 * Desligado (padrão), decidir() devolve null e a SOL faz exatamente o que faz hoje.
 *
 * API para a SOL (ver ENCAIXE-D7.md):
 *   SolCanalJoana.LIGADO                                   → boolean
 *   SolCanalJoana.decidir({ ia, projeto, token })          → null (desligado/sem login/carregando) | { canal, motivo }
 *        canal = "joana" (Automático e Joana) | "bloqueado" (Motor sem protocolo autorizado) | "motor" | "iap" | "pts_sol"
 *   SolCanalJoana.enviar({ projeto, pessoa, texto, arquivos, token, func, anon })
 *        → { ok:true, protocolo, recebida_em } | { ok:false, codigo, motivo, guardado }   (nunca "ok" sem protocolo DEM)
 *   SolCanalJoana.novidades({ projeto, pessoa, token, func, anon, desde }) → [{ id, de:"joana", texto, em, protocolo, tipo }]
 *   SolCanalJoana.pendentes(projeto)                       → envios guardados no aparelho que ainda não têm protocolo
 * C-7 (21/12/2026, integração D1×D4×D7): o que ficou guardado por queda de rede é REENVIADO sozinho quando a rede volta (evento
 *   "online" do navegador e uma nova tentativa a cada 15 s enquanto houver guardado), com a MESMA chave (o D4 não duplica). Só texto: os
 *   bytes dos anexos não ficam no aparelho. Resultado avisado à página pelo evento "sol-canal-joana:reenvio" ({ detail: [{ ok, protocolo, chave, texto }] }).
 */
(function (raiz) {
  "use strict";
  const S = document.currentScript;
  const LIGADO = !!S && S.dataset.ligado === "1";
  const BASE_D4 = new URL((S && S.dataset.d4) || "joana-estudio-d4/", S ? S.src : location.href).href;
  const ROTA = (S && S.dataset.rota) || "estudio-joana";                       // nome da função do Estúdio que hospeda a rota do D4
  const PREF = "sol_joana:";                                                    // localStorage: só lembretes do canal (nunca o token)
  const guarda = { ler: (k) => { try { const v = localStorage.getItem(PREF + k); return v == null ? null : JSON.parse(v); } catch (_) { return null; } },
    pôr: (k, v) => { try { v === null ? localStorage.removeItem(PREF + k) : localStorage.setItem(PREF + k, JSON.stringify(v)); } catch (_) {} } };
  const aleatorio = (n) => crypto.getRandomValues(new Uint8Array(n));
  const hex = (b) => [...b].map((x) => x.toString(16).padStart(2, "0")).join("");
  let D4 = null;
  const pronto = !LIGADO ? Promise.resolve(null) : Promise.all([import(BASE_D4 + "nucleo/cliente-estudio.mjs"), import(BASE_D4 + "adaptador/canal-joana-d4.mjs")])
    .then(([c, a]) => (D4 = { ...c, ...a })).catch((e) => { console.warn("canal da Joana: módulos do D4 não carregaram", e); return null; });

  // pessoa: o id do login (sub do token do Supabase); só serve para separar conversas e chaves neste aparelho
  const pessoaDe = (pessoa, token) => { if (pessoa) return String(pessoa);
    try { return JSON.parse(atob(String(token).split(".")[1].replace(/-/g, "+").replace(/_/g, "/"))).sub || "sessao"; } catch (_) { return "sessao"; } };

  // um canal por sessão: o mesmo cliente do D4 (dois toques = uma chamada), a mesma guarda do aparelho
  const canais = new Map();
  function canalDe({ token, func, anon }) {
    const k = token + "|" + func;
    if (canais.has(k)) return canais.get(k);
    const arquivos = new Map();   // sha256 → base64 (só durante o envio; os bytes não ficam guardados)
    async function chamar(metodo, caminho, corpo) {
      const r = await fetch(func.replace(/\/$/, "") + "/" + ROTA + caminho, { method: metodo,
        headers: { ...(anon ? { apikey: anon } : {}), Authorization: "Bearer " + token, ...(corpo === undefined ? {} : { "Content-Type": "application/json" }) },
        body: corpo === undefined ? undefined : JSON.stringify(corpo) });
      return { status: r.status, j: await r.json().catch(() => ({})) };
    }
    const cliente = D4.criarCliente({ chamar, guarda, aleatorio });
    const canal = D4.criarCanalJoanaD4({ cliente, guarda, lerAnexo: async (sha) => arquivos.get(sha) || null });
    const c = { cliente, canal, arquivos }; canais.set(k, c); return c;
  }
  const b64 = (u8) => { let s = ""; for (let i = 0; i < u8.length; i += 0x8000) s += String.fromCharCode(...u8.subarray(i, i + 0x8000)); return btoa(s); };

  function decidir({ ia, projeto, token }) {
    if (!LIGADO || !D4 || !token || !projeto) return null;
    return D4.escolherCanal({ ia: ia === "joana" ? "auto" : ia, projeto });     // Automático e Joana → Joana; Motor só com protocolo
  }

  const pendentes = (projeto) => (guarda.ler("envios") || []).filter((x) => !projeto || x.projeto === projeto);
  const guardarEnvio = (x) => guarda.pôr("envios", pendentes().filter((y) => y.chave !== x.chave).concat(x ? [x] : []));
  const tirarEnvio = (chave) => guarda.pôr("envios", pendentes().filter((y) => y.chave !== chave));

  // SOL v14 (D7, paineis/estudio-rascunho.js): o que veio do D6 fica como rascunho até o Motor aceitar. Pelo canal da Joana o aceite é o
  // protocolo DEM: aqui o rascunho do D7 é confirmado do MESMO jeito (sai o que estava na caixa de texto; o resto fica). Só pela API pública dele.
  function confirmarRascunhoD7() {
    try {
      const R = raiz.EstudioRascunho, V = raiz.SOL_VISUAL || {};
      if (!R || typeof R.chave !== "function" || V.modo !== "estudio" || !V.pessoa || !V.pessoa.id || !V.projeto) return;
      const k = R.chave(V.pessoa.id, V.projeto), r = R.pendentes(); if (!r || !Array.isArray(r.itens)) return;
      const resto = r.itens.filter((i) => !i.noCompositor);
      if (resto.length) localStorage.setItem(k, JSON.stringify({ ...r, itens: resto })); else localStorage.removeItem(k);
    } catch (_) { /* sem o componente do D7: nada a confirmar */ }
  }

  const reenviados = new Map();   // C-7: chave → envio entregue pelo reenvio automático (só em memória, 10 min)
  let sessaoEnvio = null;   // C-7: token/func/anon do último envio, SÓ em memória (nunca no aparelho), para o reenvio automático
  async function enviar({ projeto, pessoa, texto, arquivos = [], token, func, anon, chave }) {
    if (!LIGADO) return { ok: false, codigo: 0, motivo: "canal da Joana desligado", guardado: false };
    await pronto; if (!D4) return { ok: false, codigo: 0, motivo: "canal da Joana indisponível", guardado: false };
    sessaoEnvio = { token, func, anon };
    const c = canalDe({ token, func, anon }), quem = pessoaDe(pessoa, token);
    const anexos = [];
    for (const f of arquivos) {
      const u8 = new Uint8Array(await f.arrayBuffer()), sha256 = hex(new Uint8Array(await crypto.subtle.digest("SHA-256", u8)));
      c.arquivos.set(sha256, b64(u8)); anexos.push({ nome: f.name, tipo: f.type || "application/octet-stream", tamanho: u8.length, sha256 });
    }
    // a chave é gravada ANTES de enviar: recarregar ou repetir o toque reenvia a MESMA chave (o D4 não duplica)
    // o mesmo texto guardado sem protocolo (rede caiu e a pessoa tocou de novo) reaproveita a chave: chega UMA vez
    // C-7: o mesmo texto que o reenvio automático acabou de entregar (a caixa da página ainda o mostra) também reaproveita a chave
    const igual = !chave && !anexos.length && (pendentes(projeto).find((y) => y.pessoa === quem && y.texto === String(texto || ""))
      || [...reenviados.values()].find((y) => y.projeto === projeto && y.pessoa === quem && y.texto === String(texto || "") && Date.now() - y.ate < 10 * 60e3));
    const x = { chave: chave || (igual && igual.chave) || "sol-" + hex(aleatorio(12)), projeto, pessoa: quem, texto: String(texto || ""), anexos, em: new Date().toISOString() };
    guardarEnvio(x);
    try {
      const r = await c.canal.enviar({ projeto, pessoa: quem, texto: x.texto, anexos, chave: x.chave });
      if (!r || !D4.RE_PROTOCOLO.test(String(r.protocolo || ""))) throw Object.assign(new Error("resposta sem protocolo"), { codigo: 502 });
      tirarEnvio(x.chave); confirmarRascunhoD7(); return { ok: true, protocolo: r.protocolo, recebida_em: r.recebida_em };
    } catch (e) {
      const codigo = Number(e.codigo) || 0, rede = codigo === 0 || codigo >= 500;
      if (!rede) tirarEnvio(x.chave);                                            // recusa definitiva (4xx): nada fica "enviado"; o texto volta à pessoa
      if (rede) agendarReenvio();
      return { ok: false, codigo, motivo: String(e.message || e), guardado: rede };
    } finally { for (const a of anexos) c.arquivos.delete(a.sha256); }
  }
  /** reenvia o que ficou guardado sem protocolo (queda de rede ou recarga); anexos não voltam (os bytes não ficam no aparelho) */
  async function retomar({ projeto, token, func, anon }) {
    const out = [];
    for (const x of pendentes(projeto)) out.push({ chave: x.chave, ...(await enviar({ projeto: x.projeto, pessoa: x.pessoa, texto: x.texto, token, func, anon, chave: x.chave })) });
    return out;
  }
  // C-7: reenvio automático do que ficou guardado (uma vez por vez; para quando não sobra nada ou a sessão acabou)
  let reenviando = false, relogio = null;
  async function reenviarGuardados() {
    clearTimeout(relogio); relogio = null;
    if (reenviando || !sessaoEnvio || !pendentes().length) return;
    if (typeof navigator !== "undefined" && navigator.onLine === false) return agendarReenvio();
    reenviando = true; const res = [];
    try {
      for (const p of [...new Set(pendentes().map((x) => x.projeto))]) {
        const guardados = new Map(pendentes(p).map((x) => [x.chave, x]));
        for (const r of await retomar({ projeto: p, ...sessaoEnvio })) {
          const x = guardados.get(r.chave); res.push({ ...r, texto: x && x.texto });
          if (r.ok && x) reenviados.set(r.chave, { ...x, ate: Date.now() });
        }
      }
    } catch (_) { /* tenta de novo no próximo aviso */ } finally { reenviando = false; }
    if (res.length) try { raiz.dispatchEvent(new CustomEvent("sol-canal-joana:reenvio", { detail: res })); } catch (_) {}
    if (pendentes().length) agendarReenvio();
  }
  function agendarReenvio() { if (!relogio) relogio = setTimeout(reenviarGuardados, 15000); }
  if (LIGADO && typeof raiz.addEventListener === "function") raiz.addEventListener("online", () => { reenviarGuardados(); });

  async function novidades({ projeto, pessoa, token, func, anon, desde }) {
    if (!LIGADO) return []; await pronto; if (!D4) return [];
    return canalDe({ token, func, anon }).canal.novidades({ projeto, pessoa: pessoaDe(pessoa, token), desde });
  }

  raiz.SolCanalJoana = { LIGADO, pronto, decidir, enviar, retomar, novidades, pendentes,
    nota: () => (LIGADO ? "Vai à Joana (coordenação), sem custo: o pedido ganha protocolo DEM e ela responde por aqui. O Motor pago só recebe pedido com protocolo autorizado pelo Renato." : null) };
})(typeof globalThis !== "undefined" ? globalThis : this);
