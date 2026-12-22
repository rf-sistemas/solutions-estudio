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
 * C-7 (21/12/2026, integração D1×D4×D7) + continuidade com ANEXOS (21/12/2026 21:52Z): o que ficou guardado por queda de rede é
 *   REENVIADO sozinho quando a rede volta (evento "online", nova tentativa a cada 15 s, e logo que a página volta a ler a conversa),
 *   em ordem, com a MESMA chave (o D4 não duplica). Anexos: os bytes ficam SÓ na memória da página (30 min); a mensagem com anexo só
 *   é reenviada com TODOS os anexos conferidos pelo sha256 — fechada/atualizada a página, ela fica "precisa anexar de novo" (nada vai
 *   ao servidor) e um aviso fixo diz qual arquivo anexar. Envios guardados são por pessoa: outra pessoa no aparelho não vê nem reenvia.
 *   Página: evento "sol-canal-joana:reenvio" ({ detail: [{ ok, protocolo, chave, texto, precisa_anexar?, faltam? }] });
 *   SolCanalJoana.pendentes() traz precisa_anexar/faltam; SolCanalJoana.descartar(chave).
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

  // ---------- envios guardados no aparelho (C-7 com anexos, 21/12/2026) ----------
  // localStorage "sol_joana:envios": SÓ texto e os METADADOS dos anexos (nome, tipo, tamanho, sha256) — nunca os bytes.
  // Os bytes ficam só na MEMÓRIA desta página (bytesMem), no máximo 30 min, apagados ao enviar, ao trocar de pessoa ou ao fechar/atualizar.
  // Regra: um envio com anexo SÓ é reenviado se TODOS os bytes ainda estão na memória e conferem com o sha256; senão ele vira
  // "precisa anexar de novo" (nada vai ao servidor) e a pessoa é avisada com o nome do arquivo. Nunca uma mensagem sai sem o anexo dela.
  const VALIDADE_BYTES_MS = 30 * 60e3, VALIDADE_ENVIO_MS = 24 * 3600e3;
  const bytesMem = new Map();   // sha256 → { b64, pessoa, ate }
  let atual = null;             // { token, func, anon, pessoa } da sessão em uso nesta página (só memória)
  const todos = () => (guarda.ler("envios") || []).filter((x) => x && x.chave && Date.now() - Date.parse(x.em || 0) < VALIDADE_ENVIO_MS);
  const gravarTodos = (l) => guarda.pôr("envios", l.length ? l : null);
  // só os da pessoa desta página: outra pessoa no mesmo aparelho não vê nem reenvia o que não é dela
  const pendentes = (projeto) => (atual ? todos().filter((x) => x.pessoa === atual.pessoa && (!projeto || x.projeto === projeto)) : []).map(publico);
  const publico = (x) => ({ chave: x.chave, projeto: x.projeto, pessoa: x.pessoa, texto: x.texto, em: x.em,
    anexos: (x.anexos || []).map(({ nome, tipo, tamanho, sha256 }) => ({ nome, tipo, tamanho, sha256 })), ...(faltam(x).length ? { precisa_anexar: true, faltam: faltam(x).map((a) => a.nome) } : {}) });
  const faltam = (x) => (x.anexos || []).filter((a) => { const m = bytesMem.get(a.sha256); return !m || m.pessoa !== x.pessoa || Date.now() > m.ate; });
  const guardarEnvio = (x) => gravarTodos(todos().filter((y) => y.chave !== x.chave).concat([{ chave: x.chave, projeto: x.projeto, pessoa: x.pessoa, texto: x.texto, em: x.em,
    anexos: (x.anexos || []).map(({ nome, tipo, tamanho, sha256 }) => ({ nome, tipo, tamanho, sha256 })) }]));
  const tirarEnvio = (chave) => { const x = todos().find((y) => y.chave === chave); gravarTodos(todos().filter((y) => y.chave !== chave)); if (x) for (const a of x.anexos || []) if (!todos().some((y) => (y.anexos || []).some((b) => b.sha256 === a.sha256))) bytesMem.delete(a.sha256); };
  function limparBytes() { const t = Date.now(); for (const [k, m] of bytesMem) if (t > m.ate || (atual && m.pessoa !== atual.pessoa)) bytesMem.delete(k); }
  function sessao({ token, func, anon, pessoa }) {
    if (!token) return atual;
    const quem = pessoa ? String(pessoa) : atual && atual.token === token ? atual.pessoa : pessoaDe(null, token);
    if (atual && atual.pessoa !== quem) bytesMem.clear();   // troca de pessoa no aparelho: os bytes da anterior saem da memória
    atual = { token, func: func || (atual && atual.func), anon: anon || (atual && atual.anon), pessoa: quem };
    limparBytes(); avisarAnexos(); return atual;
  }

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

  const entregues = new Map();    // chave → { envio, resultado, ate } entregue nesta página (só em memória, 10 min): o 2º toque não duplica
  const emCurso = new Map();      // chave → promessa: o reenvio automático e o toque da pessoa ao mesmo tempo viram UM envio
  async function enviar({ projeto, pessoa, texto, arquivos = [], token, func, anon, chave }) {
    if (!LIGADO) return { ok: false, codigo: 0, motivo: "canal da Joana desligado", guardado: false };
    await pronto; if (!D4) return { ok: false, codigo: 0, motivo: "canal da Joana indisponível", guardado: false };
    const s = sessao({ token, func, anon, pessoa }), quem = s.pessoa; let segura = false;
    const anexos = [];
    for (const f of arquivos) {
      const u8 = new Uint8Array(await f.arrayBuffer()), sha256 = hex(new Uint8Array(await crypto.subtle.digest("SHA-256", u8)));
      bytesMem.set(sha256, { b64: b64(u8), pessoa: quem, ate: Date.now() + VALIDADE_BYTES_MS });
      anexos.push({ nome: f.name, tipo: f.type || "application/octet-stream", tamanho: u8.length, sha256 });
    }
    // reenvio de um guardado (mesma chave): os anexos são os METADADOS guardados — nunca "sem anexo" por falta dos arquivos
    for (const [k, v] of entregues) if (Date.now() - v.ate > 10 * 60e3) entregues.delete(k);
    if (chave && entregues.has(chave)) return entregues.get(chave).resultado;   // já entregue: devolve o mesmo protocolo, nada sai
    const salvo = chave ? todos().find((y) => y.chave === chave && y.pessoa === quem) : null;
    // chave explícita sem envio guardado (outra via já entregou ou descartou): NÃO manda nada — nunca "sem o anexo" por engano
    if (chave && !salvo && !arquivos.length) return { ok: false, codigo: 410, motivo: "envio não está mais guardado neste aparelho", guardado: false };
    if (salvo && !anexos.length) anexos.push(...(salvo.anexos || []));
    // D5 · RC2: o que ficou guardado ANTES deste projeto vai primeiro. A 1ª mensagem que não chegou abre a conversa e esta entra nela; a ordem
    // escrita se mantém. Se a rede ainda não voltou, esta também fica guardada (nunca passa na frente). O que espera anexo não segura a fila.
    if (!chave && projeto) {
      const antes = todos().filter((y) => y.pessoa === quem && y.projeto === projeto && !faltam(y).length && !emCurso.has(y.chave));
      if (antes.length) { const res = await retomar({ projeto, ...s }); segura = res.some((y) => !y.ok && y.guardado && !y.precisa_anexar);
        if (res.length) try { raiz.dispatchEvent(new CustomEvent("sol-canal-joana:reenvio", { detail: res })); } catch (_) {} }
    }
    const txt = String(texto || ""), shas = anexos.map((a) => a.sha256).sort().join(",");
    // a mesma mensagem guardada (mesmo texto e os MESMOS anexos, pelo sha256) reaproveita a chave: chega UMA vez. Vale também para o
    // envio que precisava do anexo de novo: a pessoa anexou o mesmo arquivo e tocou Enviar.
    const mesma = (y) => y.pessoa === quem && y.projeto === projeto && y.texto === txt && (y.anexos || []).map((a) => a.sha256).sort().join(",") === shas;
    const ja = !chave && [...entregues.values()].find((y) => mesma(y.envio));
    if (ja) return ja.resultado;   // a mesma mensagem (texto + anexos) acabou de ser entregue por aqui: o toque repetido não duplica
    const igual = !chave && todos().find(mesma);
    // mesmo texto, anexo diferente, sobre um envio que esperava o anexo: o novo envio SUBSTITUI o antigo (não ficam dois)
    if (!chave && !igual) for (const y of todos()) if (y.pessoa === quem && y.projeto === projeto && y.texto === txt && faltam(y).length) tirarEnvio(y.chave);
    const x = { chave: chave || (igual && igual.chave) || "sol-" + hex(aleatorio(12)), projeto, pessoa: quem, texto: txt, anexos, em: (salvo && salvo.em) || (igual && igual.em) || new Date().toISOString() };
    if (emCurso.has(x.chave)) return emCurso.get(x.chave);
    if (segura) { guardarEnvio(x); agendarReenvio(); return { ok: false, codigo: 0, motivo: "há mensagem anterior aguardando a rede; esta vai depois dela", guardado: true }; }
    const p = enviarGuardado(x, s).finally(() => emCurso.delete(x.chave));
    emCurso.set(x.chave, p); return p;
  }
  async function enviarGuardado(x, s) {
    // a chave é gravada ANTES de enviar: recarregar ou repetir o toque reenvia a MESMA chave (o D4 não duplica)
    guardarEnvio(x);
    const falta = faltam(x);
    if (falta.length) { avisarAnexos(); return semAnexo(x, falta); }
    const c = canalDe(s);
    for (const a of x.anexos) c.arquivos.set(a.sha256, bytesMem.get(a.sha256).b64);   // o adaptador do D4 lê daqui e confere o sha256
    try {
      const r = await c.canal.enviar({ projeto: x.projeto, pessoa: x.pessoa, texto: x.texto, anexos: x.anexos, chave: x.chave });
      if (!r || !D4.RE_PROTOCOLO.test(String(r.protocolo || ""))) throw Object.assign(new Error("resposta sem protocolo"), { codigo: 502 });
      const resultado = { ok: true, protocolo: r.protocolo, recebida_em: r.recebida_em };
      entregues.set(x.chave, { envio: { chave: x.chave, projeto: x.projeto, pessoa: x.pessoa, texto: x.texto, anexos: x.anexos }, resultado, ate: Date.now() });
      tirarEnvio(x.chave); confirmarRascunhoD7(); avisarAnexos(); return resultado;
    } catch (e) {
      const codigo = Number(e.codigo) || 0, rede = codigo === 0 || codigo >= 500;
      if (!rede) { tirarEnvio(x.chave); avisarAnexos(); }                         // recusa definitiva (4xx): nada fica "enviado"; o texto volta à pessoa
      else agendarReenvio();
      const aviso = rede && x.anexos.length ? ` ${x.anexos.length === 1 ? "O anexo" : "Os anexos"} (${x.anexos.map((a) => a.nome).join(", ")}) só ${x.anexos.length === 1 ? "fica" : "ficam"} nesta página: se ela for fechada ou atualizada antes de a rede voltar, será preciso anexar de novo.` : "";
      return { ok: false, codigo, motivo: String(e.message || e) + aviso, guardado: rede };
    } finally { for (const a of x.anexos) c.arquivos.delete(a.sha256); }
  }
  const semAnexo = (x, falta) => ({ ok: false, codigo: 428, guardado: true, precisa_anexar: true, faltam: falta.map((a) => a.nome),
    motivo: `Não enviada: falta anexar de novo ${falta.map((a) => "“" + a.nome + "”").join(", ")}. Por privacidade a imagem não fica guardada no aparelho; anexe o mesmo arquivo e toque em Enviar com o mesmo texto.` });
  /** reenvia o que ficou guardado sem protocolo, em ordem; o que precisa do anexo de novo NÃO vai (volta com precisa_anexar) */
  async function retomar({ projeto, token, func, anon }) {
    const s = sessao({ token, func, anon }); const out = [];
    if (!s) return out;
    for (const x of todos().filter((y) => y.pessoa === s.pessoa && (!projeto || y.projeto === projeto)).sort((a, b) => Date.parse(a.em) - Date.parse(b.em))) {
      if (!todos().some((y) => y.chave === x.chave)) continue;   // entregue ou descartado enquanto a lista andava
      const r = await enviar({ projeto: x.projeto, pessoa: x.pessoa, texto: x.texto, token: s.token, func: s.func, anon: s.anon, chave: x.chave });
      out.push({ chave: x.chave, texto: x.texto, projeto: x.projeto, ...r });
      if (!r.ok && !r.precisa_anexar && r.guardado) break;   // a rede caiu de novo: para aqui (a ordem se mantém)
    }
    return out;
  }
  // reenvio automático do que ficou guardado (uma vez por vez; para quando não sobra nada que dê para enviar)
  let reenviando = false, relogio = null;
  const enviaveis = () => atual ? todos().filter((x) => x.pessoa === atual.pessoa && !faltam(x).length) : [];
  async function reenviarGuardados() {
    clearTimeout(relogio); relogio = null;
    if (reenviando || !atual || !enviaveis().length) return;
    if (typeof navigator !== "undefined" && navigator.onLine === false) return agendarReenvio();
    reenviando = true; let res = [];
    try {
      res = await retomar({ ...atual });
    } catch (_) { /* tenta de novo no próximo aviso */ } finally { reenviando = false; }
    if (res.length) try { raiz.dispatchEvent(new CustomEvent("sol-canal-joana:reenvio", { detail: res })); } catch (_) {}
    if (enviaveis().length) agendarReenvio();
  }
  function agendarReenvio(ms = 15000) { if (!relogio) relogio = setTimeout(reenviarGuardados, ms); }
  if (LIGADO && typeof raiz.addEventListener === "function") raiz.addEventListener("online", () => { reenviarGuardados(); });

  // aviso CLARO e persistente (não some em 4 s) do que precisa do anexo de novo; só da pessoa desta página; botão para descartar
  function avisarAnexos() {
    if (typeof document === "undefined" || !document.body) return;
    const lista = atual ? todos().filter((x) => x.pessoa === atual.pessoa && faltam(x).length) : [];
    let el = document.getElementById("solJoanaReanexar");
    if (!lista.length) { if (el) el.remove(); return; }
    if (!el) { el = document.createElement("div"); el.id = "solJoanaReanexar"; el.setAttribute("role", "alert");
      el.style.cssText = "position:fixed;left:50%;bottom:16px;transform:translateX(-50%);z-index:9999;max-width:min(640px,92vw);background:#fff7ed;color:#7c2d12;border:1px solid #fdba74;border-radius:10px;padding:10px 14px;font:14px/1.4 system-ui,sans-serif;box-shadow:0 4px 18px rgba(0,0,0,.15)";
      document.body.appendChild(el); }
    const esc = (t) => String(t).replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
    el.innerHTML = lista.map((x) => `<div data-chave="${esc(x.chave)}" style="margin:4px 0"><b>Mensagem não enviada: falta anexar de novo</b> ${faltam(x).map((a) => "“" + esc(a.nome) + "”").join(", ")}.`
      + ` Texto: “${esc(x.texto.slice(0, 120))}”. Por privacidade a imagem não fica guardada no aparelho: anexe o mesmo arquivo e toque em Enviar com o mesmo texto.`
      + ` <button type="button" data-descartar="${esc(x.chave)}" style="margin-left:6px">Descartar</button></div>`).join("");
    el.querySelectorAll("[data-descartar]").forEach((b) => (b.onclick = () => { tirarEnvio(b.dataset.descartar); avisarAnexos(); }));
  }
  if (LIGADO && typeof document !== "undefined") document.addEventListener("DOMContentLoaded", () => setTimeout(avisarAnexos, 0));
  function descartar(chave) { if (atual && todos().some((x) => x.chave === chave && x.pessoa === atual.pessoa)) { tirarEnvio(chave); avisarAnexos(); return true; } return false; }

  async function novidades({ projeto, pessoa, token, func, anon, desde }) {
    if (!LIGADO) return []; await pronto; if (!D4) return [];
    sessao({ token, func, anon, pessoa }); if (enviaveis().length && !relogio && !reenviando) agendarReenvio(1000);
    return canalDe({ token, func, anon }).canal.novidades({ projeto, pessoa: pessoaDe(pessoa, token), desde });
  }

  // C-11 (consolidação D1, proposta ao D8/D7): "+ Nova" esquece as mensagens JÁ ENTREGUES desta pessoa e projeto nesta página. Sem isso, o
  // mesmo texto com o mesmo anexo numa conversa nova era tratado como "toque repetido" (10 min) e devolvia o protocolo ANTIGO sem enviar nada.
  // Não toca nos envios guardados (C-7): esses continuam bloqueando o "+ Nova" pela própria tela.
  // RC3 · R-1 do D8: sem a pessoa não faz nada (antes limpava as mensagens entregues de TODAS as pessoas do projeto e não gravava a hora)
  function novaConversa(projeto, pessoa) { if (!projeto || !pessoa) return;
    for (const [k, v] of entregues) if (v.envio.projeto === projeto && v.envio.pessoa === pessoa) entregues.delete(k);
    guarda.pôr("joana_nova:" + pessoa + ":" + projeto, new Date().toISOString()); }   // RC2 · item 5: o adaptador não reabre a conversa encerrada
  raiz.SolCanalJoana = { LIGADO, pronto, decidir, enviar, retomar, novidades, pendentes, descartar, novaConversa,
    nota: () => (LIGADO ? "Vai à Joana (coordenação), sem custo: o pedido ganha protocolo DEM e ela responde por aqui. O Motor pago só recebe pedido com protocolo autorizado pelo Renato." : null) };
})(typeof globalThis !== "undefined" ? globalThis : this);
