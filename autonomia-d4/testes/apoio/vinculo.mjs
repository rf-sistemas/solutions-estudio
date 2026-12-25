// D4 · 4ª missão — textos com o vínculo verificável V-1/V-3 do parecer D3 (0316ba8), para os testes. SHAs fictícios e determinísticos.
import { createHash } from "node:crypto";
import { lerAuditar } from "../../coordenacao/proximo-passo.mjs";
export const sha40 = (s) => createHash("sha1").update(String(s)).digest("hex");
export const sha64 = (s) => createHash("sha256").update(String(s)).digest("hex");
export const REPO = "rf-sistemas/solutions-estudio", RAMO = "claude/d1-entrega-teste";
/** V-1: conclusão do D1 */
export const entrega = (marca, resumo = "entrega") => `${resumo}\nENTREGA: repo=${REPO} ramo=${RAMO} commit=${sha40(marca)}`;
/** V-3: parecer do D3 sobre a ordem auditar (copia o commit que a própria ordem manda auditar, salvo se 'commit' vier dado) */
export const parecer = (veredito, ordem, textoOrdem, { commit, resto = "achados no arquivo" } = {}) => {
  const c = commit ?? lerAuditar(textoOrdem)?.commit ?? sha40("sem-vinculo");
  return `PARECER: ${veredito} ordem=${ordem} commit=${c} parecer=rf-sistemas/solutions-tests@${sha40("p" + ordem)}/homologacao/parecer-${ordem}.md sha256=${sha64(ordem)} — ${resto}`;
};
/** V-6: porta de autoria de teste (todas as entregas verificadas e sem commit do D3) */
export const AUTORIA_OK = new Proxy({}, { get: () => ({ verificado: true, d3: false, commits: [] }) });
