/*
 * D6 · Demanda nº 20 · ressalva R-01 do D5 (parecer 43d4556, mantida em 3619f49): compatibilidade de REVERSÃO para a SOL v14.
 *
 * Só entra no site quando a etapa 7 é revertida (paineis/reverter.sh v14 copia este arquivo e põe 2 linhas na v14).
 * Na SOL v15 ele não é carregado.
 *
 * O problema: a etapa 7 guarda as imagens grandes (prints, telas marcadas) e os áudios da marcação no IndexedDB
 * "sol-d6-armazem", e o localStorage fica só com a referência "idb:<id>". A v14 não conhece essas referências:
 *  - as imagens grandes aparecem quebradas e os áudios não tocam;
 *  - o Sair da v14 não apaga o "sol-d6-armazem" nem as aprovações "sol_aprovacao_v1:*".
 *
 * O que este arquivo faz, sem mudar nada do código da v14:
 *  - na janela do Estúdio (index.html), a cada abertura (o Sair da v14 recarrega a página):
 *      1. apaga as aprovações "sol_aprovacao_v1:*" (a v14 não as usa; voltando à v15, aprova-se de novo);
 *      2. apaga do "sol-d6-armazem" o que não é mais usado por nenhum estado guardado (quem saiu, conteúdo trocado);
 *         sem nada sobrando, apaga o banco inteiro;
 *      3. deixa pronto, na memória da janela, o estado de cada pessoa com as imagens e os áudios de volta.
 *  - no quadro da marcação (prototipo/index.html), antes do código da v14:
 *      a v14 lê o estado já com os conteúdos de volta; ao guardar, os conteúdos que vieram do banco voltam a ser
 *      "idb:<id>" (o localStorage não enche). Se o quadro abrir antes de a janela terminar o passo 3, ele não deixa a
 *      v14 regravar o estado e recarrega uma única vez quando o passo 3 termina.
 *  - conteúdo que não está mais no aparelho (referência perdida) fica como na v14, com aviso no console; nada é apagado.
 * Desfazer: tirar as 2 linhas (ou reverter o commit "compatibilidade de reversão" que o reverter.sh cria).
 */
(function () {
  "use strict";
  const BANCO = "sol-d6-armazem", LOJA = "blobs", REF = "idb:";
  const ESTADO = /^sol-d6-estudio-v1:/, APROVACAO = /^sol_aprovacao_v1:/;
  const ler = (f, d) => { try { return f(); } catch (_) { return d; } };
  const chaves = () => ler(() => Object.keys(localStorage), []);
  const temRef = (txt) => typeof txt === "string" && txt.includes('"' + REF);

  // ---------- quadro da marcação (dentro do Estúdio) ----------
  let topo = null;
  try { if (window.parent !== window && /\/prototipo\/[^/]*$/.test(location.pathname)) topo = window.parent.SolReversaoV14 || null; } catch (_) { topo = null; }
  if (topo) { quadro(topo); return; }
  if (window.parent !== window) return;   // outro quadro: nada a fazer

  // ---------- janela do Estúdio ----------
  const textos = new Map(), ids = new Map();   // chave → estado com os conteúdos de volta; conteúdo → id no banco
  const api = { textos, ids, pronto: null, recarregou: false, relatorio: {} };
  window.SolReversaoV14 = api;
  api.pronto = iniciar().catch((e) => { api.relatorio.erro = String((e && e.message) || e); }).then(() => api.relatorio);

  function abrirExistente() {   // nunca cria o banco: sem ele, não há o que recuperar nem limpar
    return new Promise((ok) => {
      try {
        const r = indexedDB.open(BANCO);
        r.onupgradeneeded = () => { try { r.transaction.abort(); } catch (_) {} };
        r.onsuccess = () => { const d = r.result; if (!d.objectStoreNames.contains(LOJA)) { d.close(); return ok(null); } ok(d); };
        r.onerror = (e) => { if (e && e.preventDefault) e.preventDefault(); ok(null); }; r.onblocked = () => ok(null);
      } catch (_) { ok(null); }
    });
  }
  const pedir = (d, modo, f) => new Promise((ok, erro) => { const t = d.transaction(LOJA, modo), q = f(t.objectStore(LOJA)); t.oncomplete = () => ok(q && q.result); t.onerror = () => erro(t.error); t.onabort = () => erro(t.error); });

  async function iniciar() {
    const rel = api.relatorio;
    // 1. aprovações da etapa 7 (P-03): sem uso na v14
    const aprov = chaves().filter((k) => APROVACAO.test(k));
    aprov.forEach((k) => ler(() => localStorage.removeItem(k), null)); rel.aprovacoesApagadas = aprov.length;
    if (!window.indexedDB) return;
    const d = await abrirExistente(); if (!d) { rel.banco = "ausente"; return; }
    try {
      const todos = (await pedir(d, "readonly", (s) => s.getAll())) || [];
      // 2. só fica o que um estado guardado ainda aponta (o Sair da v14 apaga a chave da pessoa: o que era dela sai aqui)
      const usado = (r) => { const t = ler(() => localStorage.getItem(r.dono), null); return typeof t === "string" && t.includes('"' + REF + r.id + '"'); };
      const fora = todos.filter((r) => !usado(r)).map((r) => r.id);
      if (fora.length) await pedir(d, "readwrite", (s) => { fora.forEach((id) => s.delete(id)); });
      rel.registrosApagados = fora.length;
      const ficam = todos.filter((r) => !fora.includes(r.id));
      // 3. estado de cada chave com os conteúdos de volta
      const porId = new Map(ficam.map((r) => [r.id, r]));
      let perdidas = 0;
      for (const k of chaves().filter((k) => ESTADO.test(k))) {
        const txt = ler(() => localStorage.getItem(k), null); if (!temRef(txt)) continue;
        let falta = 0;
        const o = ler(() => JSON.parse(txt, (_, v) => {
          if (typeof v !== "string" || !v.startsWith(REF)) return v;
          const r = porId.get(v.slice(REF.length));
          if (!r || r.dono !== k) { falta++; return v; }
          ids.set(r.dados, r.id); return r.dados;
        }), null);
        if (!o) continue;
        if (falta) { perdidas += falta; console.warn(`[reversão v14] ${falta} conteúdo(s) de ${k} não estão mais neste aparelho; ficam como na v14.`); }
        textos.set(k, JSON.stringify(o));
      }
      rel.estadosRecuperados = textos.size; rel.referenciasPerdidas = perdidas;
      d.close();
      if (!ficam.length) { await new Promise((ok) => { const q = indexedDB.deleteDatabase(BANCO); q.onsuccess = q.onerror = q.onblocked = () => ok(); }); rel.banco = "apagado"; }
      else rel.banco = ficam.length + " registro(s) em uso";
    } finally { try { d.close(); } catch (_) {} }
  }

  // ---------- no quadro: a v14 lê e grava pelo localStorage ----------
  function quadro(t) {
    const S = Storage.prototype, getItem = S.getItem, setItem = S.setItem, removeItem = S.removeItem;
    const doLocal = (st) => { try { return st === window.localStorage; } catch (_) { return false; } };
    const comRef = () => chaves().filter((k) => ESTADO.test(k) && temRef(ler(() => getItem.call(localStorage, k), null)));
    let segurar = new Set();
    function desidratar(txt) {   // conteúdo que veio do banco volta a ser "idb:<id>"
      if (!t.ids.size) return txt;
      return ler(() => JSON.stringify(JSON.parse(txt, (_, v) => (typeof v === "string" && t.ids.has(v) ? REF + t.ids.get(v) : v))), txt);
    }
    S.getItem = function (k) { if (doLocal(this) && t.textos.has(k)) return t.textos.get(k); return getItem.call(this, k); };
    S.setItem = function (k, v) {
      if (!doLocal(this) || !ESTADO.test(k)) return setItem.call(this, k, v);
      if (segurar.has(k)) return;   // o quadro abriu antes da recuperação: a v14 não regrava o estado sem os conteúdos
      const txt = String(v); setItem.call(this, k, desidratar(txt));
      if (t.textos.has(k) || temRef(getItem.call(this, k))) t.textos.set(k, txt);
    };
    S.removeItem = function (k) { if (doLocal(this)) t.textos.delete(k); return removeItem.call(this, k); };
    const pendentes = comRef().filter((k) => !t.textos.has(k));
    if (!pendentes.length) return;
    segurar = new Set(pendentes);
    t.pronto.then(() => {
      const ainda = pendentes.filter((k) => !t.textos.has(k));
      if (ainda.length < pendentes.length && !t.recarregou) { t.recarregou = true; location.reload(); return; }
      segurar = new Set();   // nada a recuperar (conteúdo perdido): segue como na v14
    });
  }
})();
