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
  });
})();
