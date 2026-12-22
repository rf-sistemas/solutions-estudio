/* D8 · VINCULO-PREVIA-D8/1 — conferência do vínculo e da integridade de uma leitura ALTERACAO-MAESTRO/1 (contrato do D7 @83f6ccd).
 * A mesma função roda no laboratório (Node) e no navegador, antes de a tela do D7 receber a leitura. Falha fechada: qualquer
 * divergência → erro com o motivo (a tela do D7 mostra "Leitura recusada: <motivo>").
 * Confere: (1) a leitura é da demanda que a página abriu; (2) o vínculo aponta para a mesma demanda, para a ÚLTIMA proposta e para o
 * commit dela; (3) os sha256 das telas batem com os do vínculo; (4) o parecer citado é o do mesmo commit e da mesma ordem de auditoria;
 * (5) versões conhecidas (contrato, tela do D7, Maestro do D1, adaptador); (6) o SELO (sha256 da leitura inteira, em forma canônica) confere.
 * Limite: no navegador isto detecta prévia alterada, corrompida ou trocada de demanda; quem forjar a leitura INTEIRA de novo (com selo)
 * só é barrado no servidor, que refaz as telas a partir do git (adaptador-maestro.mjs) — e, no uso real, pela rota autenticada.
 */
(function (raiz, f) { const api = f(); if (typeof module !== "undefined" && module.exports) module.exports = api; else raiz.VinculoPrevia = api; })(typeof globalThis !== "undefined" ? globalThis : this, function () {
  "use strict";
  const FORMATO = "VINCULO-PREVIA-D8/1", CONTRATO = "ALTERACAO-MAESTRO/1", TELAS_D7 = ["83f6ccd"], MAESTROS_D1 = ["040253f"], ADAPTADORES = ["D8-ADAPTADOR-PREVIA/1"];
  const canonico = (v) => v === null || typeof v !== "object" ? JSON.stringify(v) : Array.isArray(v) ? "[" + v.map(canonico).join(",") + "]"
    : "{" + Object.keys(v).sort().filter((k) => v[k] !== undefined).map((k) => JSON.stringify(k) + ":" + canonico(v[k])).join(",") + "}";
  async function sha256(t) { const h = new Uint8Array(await crypto.subtle.digest("SHA-256", new TextEncoder().encode(t))); return [...h].map((b) => b.toString(16).padStart(2, "0")).join(""); }
  /** selo = sha256 da leitura canônica, sem o próprio selo */
  async function selar(l) { const c = JSON.parse(JSON.stringify(l)); if (c.vinculo?.integridade) delete c.vinculo.integridade.selo; return sha256(canonico(c)); }
  async function conferir(l, { demanda = null } = {}) {
    const falha = (m) => { throw Object.assign(new Error(m), { recusa: true }); };
    const v = l?.vinculo, p = l?.propostas?.[l.propostas.length - 1];
    if (!v || v.formato !== FORMATO) falha("leitura sem vínculo da prévia (" + FORMATO + ")");
    if (l.formato !== CONTRATO || v.versao?.contrato !== CONTRATO) falha("contrato diferente de " + CONTRATO);
    if (demanda && l.demanda?.codigo !== demanda) falha(`a prévia pertence a outra demanda (${l.demanda?.codigo}), não a ${demanda}`);
    if (v.demanda !== l.demanda?.codigo) falha(`vínculo de outra demanda (${v.demanda})`);
    if (!TELAS_D7.includes(v.versao?.tela_d7) || !MAESTROS_D1.includes(v.versao?.maestro_d1) || !ADAPTADORES.includes(v.versao?.adaptador)) falha("versão desconhecida no vínculo");
    if (!p) {   // ainda sem proposta (Maestro executando): só demanda, versões e selo
      if (v.commit !== null || l.parecer || l.decisao) falha("vínculo aponta para proposta que a leitura não traz");
      if (await selar(l) !== v.integridade?.selo) falha("prévia alterada: o selo da leitura não confere");
      return l;
    }
    if (v.commit !== p.commit || v.versao.proposta !== p.n) falha("o vínculo não aponta para a última proposta");
    const i = v.integridade || {};
    if (i.anterior_sha256 !== l.anterior.sha256 || i.proposta_sha256 !== p.sha256 || JSON.stringify(i.propostas) !== JSON.stringify(l.propostas.map((x) => x.sha256))) falha("prévia alterada: sha256 das telas diferente do vínculo");
    for (const x of [l.anterior, ...l.propostas]) if (await sha256(x.html) !== x.sha256) falha("prévia alterada: o conteúdo de uma tela não confere com o sha256");
    if (l.parecer) {
      if (!v.auditoria || l.parecer.commit !== v.auditoria.commit || l.parecer.ordem !== v.auditoria.ordem || l.parecer.resultado !== v.auditoria.resultado) falha("parecer sem vínculo com a auditoria registrada");
      if (l.parecer.commit !== p.commit && l.parecer.resultado === "APROVADO") falha("parecer APROVADO de outro commit");
    }
    if (l.decisao && l.decisao.commit !== p.commit) falha("decisão de outro commit");
    if (await selar(l) !== i.selo) falha("prévia alterada: o selo da leitura não confere");
    return l;
  }
  return { FORMATO, CONTRATO, canonico, sha256, selar, conferir };
});
