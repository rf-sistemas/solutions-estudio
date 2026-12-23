// Solutions Estúdio · Aprovar e Publicar separados (D7, preparação pedida pelo Renato em 20/12/2026).
// Antes: um botão "Aprovar e publicar" chamava o Motor (acao "aprovar"), que PUBLICA no sistema do cliente.
// Agora são dois passos, sem mudar o Motor:
//   1. "Aprovar": a pessoa aprova ESTA prévia (projeto, pedido, versão e SHA-256 do conteúdo da prévia). Não publica.
//   2. "Publicar": só depois da aprovação válida, com confirmação; chama o mesmo Motor de antes.
// A aprovação vale só para a versão e o conteúdo aprovados: prévia nova (outra versão ou outro SHA-256) pede nova aprovação.
// "Pedir ajuste" retira a aprovação. Decisões da comparação do D6 ("comparacao:decisao") entram como evidência:
// se houver ajuste pedido na comparação depois da última aprovação, o Estúdio avisa antes de aprovar.
// Onde fica: no aparelho (localStorage, por pessoa); Sair apaga (I-1). Registro central depende do backend (D4/D8): fora daqui.
(function () {
  "use strict";
  const PREFIXO = "sol_aprovacao_v1:";
  const ler = (f, d) => { try { return f(); } catch (_) { return d; } };
  const vis = () => window.SOL_VISUAL || {};
  const pessoa = () => ler(() => (vis().modo === "estudio" ? (vis().pessoa || {}).id || null : vis().modo === "demonstracao" ? "demonstracao" : null), null);
  const chave = (p) => PREFIXO + pessoa() + ":" + p.projeto + ":" + p.pedido;
  const comparacao = { aprovar: 0, ajustar: 0, desde: Date.now() };
  document.addEventListener("comparacao:decisao", (e) => { const d = e.detail || {}; if (d.decisao === "aprovar") comparacao.aprovar++; else comparacao.ajustar++; });

  // p = { projeto, codigo, pedido, versao, previa_sha256 }
  function estado(p) {
    if (!p || !p.pedido || !pessoa()) return { valida: false, motivo: "sem prévia" };
    const r = ler(() => JSON.parse(localStorage.getItem(chave(p)) || "null"), null);
    if (!r) return { valida: false, motivo: "ainda não aprovada" };
    if (String(r.versao) !== String(p.versao)) return { valida: false, motivo: "a prévia mudou de versão depois da aprovação", r };
    if (r.previa_sha256 && p.previa_sha256 && r.previa_sha256 !== p.previa_sha256) return { valida: false, motivo: "o conteúdo da prévia mudou depois da aprovação", r };
    // P-04 (D5 43d4556): aprovação com SHA-256 e prévia ainda não conferida de novo (carregando, sem rede ou erro do servidor) não vale
    if (r.previa_sha256 && !p.previa_sha256) return { valida: false, motivo: "a prévia ainda não foi conferida de novo; se ela não abrir, verifique a conexão", r };
    return { valida: true, r };
  }
  function aprovar(p) {
    if (!p || !p.pedido || !pessoa()) return null;
    const r = { projeto: p.projeto, codigo: p.codigo, pedido: p.pedido, versao: p.versao, previa_sha256: p.previa_sha256 || null, por: pessoa(), em: new Date().toISOString(),
      comparacao: { aprovadas: comparacao.aprovar, ajustes: comparacao.ajustar }, publicacao_autorizada: false };
    try { localStorage.setItem(chave(p), JSON.stringify(r)); } catch (_) { return null; }
    comparacao.aprovar = 0; comparacao.ajustar = 0; comparacao.desde = Date.now();
    document.dispatchEvent(new CustomEvent("estudio:aprovacao", { detail: r }));   // encaixe futuro (D8/registro), sem enviar nada
    return r;
  }
  function retirar(p) { ler(() => localStorage.removeItem(chave(p)), null); }
  const ajustesPendentes = () => comparacao.ajustar;
  async function sha256Texto(t) { try { const h = new Uint8Array(await crypto.subtle.digest("SHA-256", new TextEncoder().encode(t))); return [...h].map((b) => b.toString(16).padStart(2, "0")).join(""); } catch (_) { return null; } }
  window.EstudioAprovacao = { estado, aprovar, retirar, ajustesPendentes, sha256Texto, PREFIXO };
})();
