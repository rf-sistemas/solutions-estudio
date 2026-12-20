// Solutions Estúdio · contexto para as ferramentas visuais do D6 (SOL v12, Demanda 20, D7).
// As telas do D6 (marcação e captura) leem window.SOL_VISUAL do Estúdio (mesma origem):
//   modo "estudio"       → login real: sem revisões nem pessoas fictícias; a pessoa é o usuário logado;
//   modo "demonstracao"  → modo demonstração do Estúdio: o D6 mostra os exemplos dele, marcados como fictícios.
// Os valores são lidos na hora (getters), porque demo, sessao e E são do script principal do Estúdio.
(function () {
  "use strict";
  const ler = (f, d) => { try { return f(); } catch (_) { return d; } };
  window.SOL_VISUAL = Object.freeze({
    get modo() { return ler(() => (demo ? "demonstracao" : sessao ? "estudio" : "fora"), "fora"); },
    get pessoa() {
      return ler(() => {
        if (demo || !sessao) return null;
        const u = sessao.user || {}, id = window.SolConta ? SolConta.usuarioDe(u.email, u.user_metadata) : String(u.email || "").split("@")[0];
        return id ? { id, nome: (u.user_metadata && u.user_metadata.nome) || id } : null;
      }, null);
    },
    get projeto() { return ler(() => (E.projeto ? E.projeto.codigo : null), null); },
    get versao() { return ler(() => (E.projeto && E.projeto.versao != null ? E.projeto.versao : null), null); },   // SOL v13 F-2
    get site() { return ler(() => (E.projeto && /^https?:\/\//i.test(E.projeto.site || "") ? E.projeto.site : null), null); },
  });

  // ---- I-1 (SOL v13, parecer do D5): Sair apaga do aparelho o que as ferramentas do D6 guardaram ----
  // As telas do D6 voltam a uma página em branco (nada fica na memória) e, no próximo login, recarregam
  // para a pessoa que entrou. Não chama servidor.
  const quadros = () => [window.D6NoEstudio && window.D6NoEstudio.quadro, window.CapturaNoEstudio && window.CapturaNoEstudio.quadro].filter(Boolean);
  const PADROES = [/^sol-d6-/, /^sol-comparacao-/, /^sol_rascunho_v1:/];   // sol-comparacao-: etapa 5 do D6; o ditado é tratado à parte (D-1)
  // ---- D-1 (SOL v14, parecer do D5 36fc512): o ditado é de cada pessoa ----
  // O módulo do D6 guarda a preferência em "sol-ditado-v1" (do aparelho). O Estúdio troca o conteúdo dessa chave
  // conforme quem entra: ao sair, guarda só "ligado" em nome da pessoa e APAGA a autorização externa; ao entrar,
  // carrega a da pessoa (ou nada). Sem alterar o arquivo do D6.
  const DIT = "sol-ditado-v1", DIT_DONO = "sol-ditado-dono-v1", ditDe = (u) => DIT + "@" + u;
  const eu = () => ler(() => (SOL_VISUAL.modo === "estudio" ? (SOL_VISUAL.pessoa || {}).id || null : SOL_VISUAL.modo === "demonstracao" ? "demonstracao" : null), null);
  function ditadoGuardar(u) {
    ler(() => {
      const g = JSON.parse(localStorage.getItem(DIT) || "null");
      if (u && g) localStorage.setItem(ditDe(u), JSON.stringify({ ligado: g.ligado === true, consentimento: null }));
      localStorage.removeItem(DIT); localStorage.removeItem(DIT_DONO);
    }, null);
  }
  function ditadoCarregar(u) {
    ler(() => {
      const dono = localStorage.getItem(DIT_DONO);
      if (dono === u && u) return;
      ditadoGuardar(dono);                       // de outra pessoa (aba fechada sem Sair) ou de dono desconhecido: sai da chave do aparelho
      const meu = u && localStorage.getItem(ditDe(u));
      if (meu) localStorage.setItem(DIT, meu);
      if (u) localStorage.setItem(DIT_DONO, u);
    }, null);
  }

  function limparAparelho() {
    try { Object.keys(localStorage).filter((k) => PADROES.some((r) => r.test(k))).forEach((k) => localStorage.removeItem(k)); } catch (_) {}
    try { sessionStorage.removeItem("sol_compartilhado_pendente"); sessionStorage.removeItem("sol_anexos_subidos_v1"); } catch (_) {}
    try { if (window.caches) caches.delete("sol-compartilhado-v1").catch(() => {}); } catch (_) {}
  }
  // Sair: apaga, guarda o ditado em nome da pessoa e RECARREGA a página (nada da sessão fica na memória:
  // autorização "só desta vez" do ditado, telas do D6, anexos). Na página nova a limpeza roda de novo,
  // depois que as telas do D6 já descarregaram.
  function aoSair(opc) {
    const u = eu();
    quadros().forEach((f) => { if (f.src && f.src !== "about:blank") { f.dataset.solSrc = f.src; f.src = "about:blank"; } });
    ler(() => { E.pendentes = []; if (typeof desenharPendentes === "function") desenharPendentes(); const t = document.getElementById("txt"); if (t) t.value = ""; }, null);
    ditadoGuardar(u);
    limparAparelho();
    ler(() => { sessionStorage.setItem(LIMPAR, "1"); if (opc && opc.msg) sessionStorage.setItem(AVISO_LOGIN, opc.msg); }, null);
    if (!(opc && opc.semRecarregar)) setTimeout(() => location.reload(), 0);
  }
  const LIMPAR = "sol_limpar_ao_abrir", AVISO_LOGIN = "sol_aviso_login";
  // página aberta depois de Sair: limpa de novo e mostra o motivo na tela de entrada
  ler(() => {
    if (sessionStorage.getItem(LIMPAR)) { sessionStorage.removeItem(LIMPAR); limparAparelho(); }
    const m = sessionStorage.getItem(AVISO_LOGIN);
    if (m) { sessionStorage.removeItem(AVISO_LOGIN); const mostrar = () => { const e = document.getElementById("lErro"); if (e) e.textContent = m; }; if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", mostrar); else mostrar(); }
  }, null);
  function aoEntrar() {
    const u = eu();
    quadros().forEach((f) => { if (f.src === "about:blank" && f.dataset.solSrc) { f.src = f.dataset.solSrc; delete f.dataset.solSrc; } });
    ditadoCarregar(u);
  }
  // ---- I-2 (SOL v13): ao trocar de projeto, as telas do D6 recarregam e passam a usar o armazenamento do projeto novo ----
  let projAtual;
  function conferirProjeto() {
    const p = window.SOL_VISUAL.projeto;
    if (projAtual === undefined) { projAtual = p; return; }
    if (p === projAtual) return;
    projAtual = p;
    quadros().forEach((f) => { if (f.src && f.src !== "about:blank") f.src = f.src; });
  }
  let agendado = 0;
  const vigiar = () => { if (!agendado) agendado = requestAnimationFrame(() => { agendado = 0; conferirProjeto(); }); };
  if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", () => new MutationObserver(vigiar).observe(document.body, { childList: true, subtree: true }));
  else new MutationObserver(vigiar).observe(document.body, { childList: true, subtree: true });
  window.EstudioVisual = { aoSair, aoEntrar, limparAparelho, conferirProjeto };
})();
