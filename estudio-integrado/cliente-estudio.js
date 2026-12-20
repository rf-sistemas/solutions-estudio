/* Cliente da versão integrada (Demanda nº 20, 2ª missão, D8): preserva o trabalho da pessoa em queda de internet e recarga.
 *  - FILA DE SAÍDA: toda ação vai primeiro para o armazenamento do aparelho, com uma chave de idempotência; depois é enviada.
 *    Se a internet cai ou a página recarrega, a fila continua lá e é reenviada; o servidor nunca executa a mesma chave duas vezes.
 *  - RASCUNHO: o texto e os anexos ainda não enviados ficam guardados por pessoa e por projeto a cada tecla.
 *  - ANEXOS E PRINTS: o conteúdo fica no IndexedDB do aparelho, endereçado pelo SHA-256 (no servidor real: Storage do projeto).
 */
(function (raiz) {
  "use strict";
  function criarCliente({ servidor, armazenamento, online = () => true, aoMudar = () => {}, gerarChave }) {
    const A = armazenamento;
    const k = (u, nome) => `sol_integrado_${nome}:${u}`;
    const lerJ = (key, d) => { try { const v = A.getItem(key); return v == null ? d : JSON.parse(v); } catch (_) { return d; } };
    const porJ = (key, v) => A.setItem(key, JSON.stringify(v));
    const chaveNova = gerarChave || (() => "c" + Date.now().toString(36) + Math.random().toString(36).slice(2, 10));
    let enviando = false;

    const fila = (u) => lerJ(k(u, "saida"), []);
    const respostas = (u) => lerJ(k(u, "respostas"), []);
    function enfileirar(u, acao, args) {
      const item = { chave: chaveNova(), acao, args, criado_em: new Date().toISOString(), tentativas: 0 };
      porJ(k(u, "saida"), [...fila(u), item]);      // grava ANTES de tentar enviar: sobrevive a queda e recarga
      aoMudar("fila");
      return item;
    }
    async function esvaziar(u) {
      if (enviando) return { parado: "ocupado" };
      enviando = true;
      try {
        for (;;) {
          const l = fila(u); if (!l.length) return { parado: "vazia" };
          if (!online()) return { parado: "sem_rede", pendentes: l.length };
          const item = l[0];
          let r;
          try { r = await servidor.aplicar(u, item.chave, item.acao, item.args); }
          catch (e) {
            if (e && e.codigo === 401) return { parado: "sem_sessao", pendentes: l.length };
            if (e && e.offline) return { parado: "sem_rede", pendentes: l.length };
            item.tentativas += 1; porJ(k(u, "saida"), l); return { parado: "erro", erro: e.message };
          }
          // só tira da fila depois da resposta do servidor (se a página cair aqui, a mesma chave é reenviada e devolve o mesmo resultado)
          porJ(k(u, "saida"), fila(u).filter((x) => x.chave !== item.chave));
          porJ(k(u, "respostas"), [...respostas(u), { chave: item.chave, acao: item.acao, resposta: r, em: new Date().toISOString() }].slice(-50));
          aoMudar("resposta", { item, resposta: r });
        }
      } finally { enviando = false; }
    }
    function enviar(u, acao, args) { const item = enfileirar(u, acao, args); return esvaziar(u).then(() => item); }

    // rascunho por pessoa e projeto
    const lerRascunho = (u, p) => lerJ(k(u, "rascunho:" + p), { texto: "", anexos: [] });
    const guardarRascunho = (u, p, r) => porJ(k(u, "rascunho:" + p), r);
    const limparRascunho = (u, p) => A.removeItem(k(u, "rascunho:" + p));

    return { enfileirar, esvaziar, enviar, fila, respostas, lerRascunho, guardarRascunho, limparRascunho };
  }

  // ---------- anexos no IndexedDB (navegador) ----------
  const Anexos = {
    _db: null,
    abrir() {
      if (this._db) return this._db;
      this._db = new Promise((ok, falha) => { const r = indexedDB.open("sol_integrado_anexos", 1); r.onupgradeneeded = () => r.result.createObjectStore("blobs"); r.onsuccess = () => ok(r.result); r.onerror = () => falha(r.error); });
      return this._db;
    },
    async sha256(buf) { const h = await crypto.subtle.digest("SHA-256", buf); return [...new Uint8Array(h)].map((b) => b.toString(16).padStart(2, "0")).join(""); },
    async guardar(arquivo, print = false) {
      const buf = await arquivo.arrayBuffer();
      const sha256 = await this.sha256(buf);
      const meta = { sha256, nome: arquivo.name || (print ? "print-" + sha256.slice(0, 8) + ".png" : "anexo"), tipo: arquivo.type || "application/octet-stream", tamanho: buf.byteLength, print };
      const db = await this.abrir();
      await new Promise((ok, falha) => { const tx = db.transaction("blobs", "readwrite"); tx.objectStore("blobs").put({ meta, blob: new Blob([buf], { type: meta.tipo }) }, sha256); tx.oncomplete = ok; tx.onerror = () => falha(tx.error); });
      return meta;
    },
    async ler(sha256) {
      const db = await this.abrir();
      return new Promise((ok) => { const r = db.transaction("blobs").objectStore("blobs").get(sha256); r.onsuccess = () => ok(r.result || null); r.onerror = () => ok(null); });
    },
  };
  const API = { criarCliente, Anexos };
  if (typeof module !== "undefined" && module.exports) module.exports = API; else raiz.ClienteEstudio = API;
})(typeof globalThis !== "undefined" ? globalThis : this);
