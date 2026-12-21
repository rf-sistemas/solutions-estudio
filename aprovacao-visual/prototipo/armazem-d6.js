/*
 * D6 · Demanda nº 20 — correção E7-2 do parecer D5 4761702: a marcação não perde marcações nem anotações quando o
 * armazenamento do navegador enche.
 *
 * Antes: o estado inteiro (com imagens e áudios em data URL) ia para UMA chave do localStorage (~5 MB). Cheio, tudo o que
 * vinha depois deixava de ser guardado. Agora:
 *  - conteúdos grandes (data URL acima de 32 KB: prints, imagens marcadas, áudios) vão para o IndexedDB "sol-d6-armazem",
 *    com espaço de centenas de MB, e o localStorage guarda só o JSON leve com a referência "idb:<id>";
 *  - a gravação é feita em fila, na ordem: primeiro os conteúdos, depois o JSON que aponta para eles (nunca uma referência
 *    para algo que não foi gravado);
 *  - se ainda assim não couber, o aviso fica na tela e cada mudança seguinte tenta de novo (nada é descartado da aba);
 *  - conteúdo de quem saiu (o Estúdio apaga a chave da pessoa no Sair) é apagado na próxima abertura (privacidade).
 * Sem IndexedDB (navegador antigo ou bloqueado), funciona como antes.
 */
(function (raiz) {
  "use strict";
  const LIMIAR = 32 * 1024, BANCO = "sol-d6-armazem", LOJA = "blobs", REF = "idb:";
  let bd = null;
  function abrir() {
    if (bd) return bd;
    bd = new Promise((ok) => {
      try {
        const r = indexedDB.open(BANCO, 1);
        r.onupgradeneeded = () => { const s = r.result.createObjectStore(LOJA, { keyPath: "id" }); s.createIndex("dono", "dono"); };
        r.onsuccess = () => ok(r.result); r.onerror = () => ok(null); r.onblocked = () => ok(null);
      } catch (_) { ok(null); }
    });
    return bd;
  }
  const tx = (d, modo, f) => new Promise((ok, erro) => { const t = d.transaction(LOJA, modo); const s = t.objectStore(LOJA); const v = f(s); t.oncomplete = () => ok(v && v.result !== undefined ? v.result : undefined); t.onerror = () => erro(t.error); t.onabort = () => erro(t.error || new Error("gravação abortada")); });
  const novoId = () => (raiz.crypto && crypto.randomUUID ? crypto.randomUUID() : Date.now().toString(36) + Math.random().toString(36).slice(2));

  /** Um armazém por chave do estado (pessoa + projeto no Estúdio; a demonstração tem a dela). */
  function criar(chave, { aviso = () => {} } = {}) {
    const porConteudo = new Map(), porId = new Map();   // memória da aba: o mesmo conteúdo usa sempre o mesmo id
    let fila = Promise.resolve(), falhou = false, semBanco = false, emFila = 0;
    // troca cada data URL grande por "idb:<id>"; devolve o objeto leve e os conteúdos novos (ainda não gravados)
    function separar(obj) {   // não mexe na memória: um conteúdo só passa a ser "conhecido" depois de gravado
      const novos = new Map(), refs = new Set();
      const leve = JSON.parse(JSON.stringify(obj, (k, v) => {
        if (typeof v !== "string" || v.length < LIMIAR || !v.startsWith("data:")) return v;
        let id = porConteudo.get(v) || novos.get(v); if (!id) { id = novoId(); novos.set(v, id); }
        refs.add(id); return REF + id;
      }));
      return { leve, novos: [...novos].map(([dados, id]) => ({ id, dados })), refs };
    }
    async function gravar(obj) {
      const d = await abrir();
      if (!d) { semBanco = true; localStorage.setItem(chave, JSON.stringify(obj)); return; }
      const { leve, novos, refs } = separar(obj);
      if (novos.length) {
        await tx(d, "readwrite", (s) => { for (const n of novos) s.put({ id: n.id, dono: chave, dados: n.dados, em: new Date().toISOString() }); });
        for (const n of novos) { porConteudo.set(n.dados, n.id); porId.set(n.id, n.dados); }
      }
      localStorage.setItem(chave, JSON.stringify(leve));   // só depois que os conteúdos estão gravados
      // conteúdos desta chave que nada mais usa saem do banco
      const meus = await tx(d, "readonly", (s) => s.index("dono").getAllKeys(chave));
      const sobra = (meus || []).filter((id) => !refs.has(id));
      if (sobra.length) { await tx(d, "readwrite", (s) => sobra.forEach((id) => s.delete(id))); for (const id of sobra) { const v = porId.get(id); porId.delete(id); if (v !== undefined) porConteudo.delete(v); } }
    }
    /** Guarda o estado. Sem conteúdo grande novo, grava na hora (síncrono, como antes); com conteúdo novo, em fila e na ordem certa.
     *  Devolve uma promessa que resolve true/false. */
    function salvar(obj) {
      if (!falhou && !semBanco && !emFila) {   // nada na fila: uma gravação síncrona não passa na frente de outra mais velha
        const { leve, novos } = separar(obj);
        if (!novos.length) { try { localStorage.setItem(chave, JSON.stringify(leve)); return Promise.resolve(true); } catch (_) { /* segue para a fila, que avisa */ } }
      }
      const copia = JSON.parse(JSON.stringify(obj)); emFila++;
      fila = fila.then(() => gravar(copia)).finally(() => emFila--).then(() => { if (falhou) aviso("Guardado de novo neste aparelho.", false); falhou = false; return true; },
        (e) => { falhou = true; aviso(`Não deu para guardar neste aparelho (${(e && e.name) || "espaço cheio"}). Nada foi apagado: o trabalho continua nesta aba e cada mudança tenta guardar de novo.`, true); return false; });
      return fila;
    }
    /** Lê o estado guardado e devolve o objeto com os conteúdos de volta (ou null). Referência perdida vira erro claro. */
    async function carregar() {
      const txt = localStorage.getItem(chave); if (!txt) return null;
      const o = JSON.parse(txt), ids = new Set();
      JSON.stringify(o, (k, v) => { if (typeof v === "string" && v.startsWith(REF)) ids.add(v.slice(REF.length)); return v; });
      if (!ids.size) return o;
      const d = await abrir(); if (!d) throw new Error("conteúdos guardados no IndexedDB, mas ele não abriu neste navegador");
      const achados = await Promise.all([...ids].map((id) => tx(d, "readonly", (s) => s.get(id))));
      const faltam = [];
      achados.forEach((r, i) => { const id = [...ids][i]; if (r && r.dono === chave) { porId.set(id, r.dados); porConteudo.set(r.dados, id); } else faltam.push(id); });
      if (faltam.length) throw new Error(`${faltam.length} conteúdo(s) guardado(s) não foram encontrados neste aparelho`);
      return JSON.parse(txt, (k, v) => (typeof v === "string" && v.startsWith(REF) ? porId.get(v.slice(REF.length)) : v));
    }
    return { salvar, carregar, get pendente() { return falhou; }, get semBanco() { return semBanco; }, esperar: () => fila };
  }
  /** Apaga do banco o que é de chaves que já não têm estado (quem saiu do Estúdio) — privacidade entre pessoas no mesmo aparelho. */
  async function limparDeQuemSaiu() {
    const d = await abrir(); if (!d) return 0;
    const todos = await tx(d, "readonly", (s) => s.getAll());
    const fora = (todos || []).filter((r) => { try { return localStorage.getItem(r.dono) === null; } catch (_) { return false; } }).map((r) => r.id);
    if (fora.length) await tx(d, "readwrite", (s) => fora.forEach((id) => s.delete(id)));
    return fora.length;
  }
  raiz.ArmazemD6 = { criar, limparDeQuemSaiu, LIMIAR, BANCO };
})(typeof globalThis !== "undefined" ? globalThis : this);
