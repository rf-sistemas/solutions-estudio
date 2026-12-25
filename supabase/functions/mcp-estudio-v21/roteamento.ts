// Roteamento de repositórios (DEV102, nota 363): cada rotina de agente enxerga um conjunto FECHADO de repositórios. A Joana não deve gastar
// um acionamento para descobrir que a rotina não alcança o repositório da tarefa (foi o que aconteceu com a ORD-20261220-1D55H60E).
// Esta conferência roda ANTES de assinar e emitir: se a ordem pede um repositório que a rotina do agente comprovadamente não alcança,
// nada é emitido e nenhum acionamento é gasto. Não dá acesso a nada, não cria credencial e não muda o ambiente de nenhuma rotina:
// o isolamento continua sendo do ambiente de cada rotina; aqui só se evita mandar a ordem para a porta errada.
// A tabela é DADO VERIFICADO, não desejo: só entra "alcanca"/"nao_alcanca" o que tem evidência registrada. O resto é "não verificado" (avisa, não bloqueia).
export type Alcance = { alcanca: string[]; nao_alcanca: string[]; evidencia: string };
export const ALCANCE: Record<string, Alcance> = {
  "dev1-claude": { alcanca: ["rf-sistemas/solutions-estudio"], nao_alcanca: ["rf-sistemas/solutions-tests"],
    evidencia: "docs/acionamento/dev1-rotina.md (repositório: só solutions-estudio) e nota 363 da DEV102 (solutions-tests recusado, impedimento)" },
  "desenvolvedor-3": { alcanca: ["rf-sistemas/solutions-tests"], nao_alcanca: [],
    evidencia: "prova RA-13 de 20/12/2026 (notas 358 e 359 da DEV102: rotina v3 leu e gravou em solutions-tests)" },
  "desenvolvedor-2": { alcanca: [], nao_alcanca: [], evidencia: "canal desligado; nenhuma prova de alcance registrada" },
};
/** repositórios do Estúdio que uma ordem pode citar (só estes são reconhecidos no texto) */
export const REPOSITORIOS = ["rf-sistemas/solutions-estudio", "rf-sistemas/solutions-tests"];
const RE_REPO = /^[a-z0-9][a-z0-9-]{0,38}\/[A-Za-z0-9._-]{1,100}$/;
const curto = (r: string) => r.split("/")[1];
/** repositórios conhecidos citados no texto (por nome completo ou curto, sem pegar pedaço de outra palavra) */
export function citados(texto: string): string[] {
  const t = String(texto || "");
  return REPOSITORIOS.filter((r) => new RegExp("(^|[^A-Za-z0-9._-])" + curto(r).replace(/[.]/g, "\\.") + "($|[^A-Za-z0-9_-])").test(t));
}
export type Rota = { ok: boolean; motivo?: string; aviso?: string; alcance: { agente: string; alcanca: string[]; nao_alcanca: string[]; evidencia: string } };
/**
 * `repositorio` (opcional) = onde o trabalho da ordem acontece. Regras:
 *  1. informado e a rotina NÃO o alcança (comprovado)            → recusa (nada emitido);
 *  2. informado e alcançado                                      → segue (menções a outros repositórios no texto são só referência);
 *  3. informado e sem prova de alcance                           → segue com aviso;
 *  4. não informado e o texto cita repositório que NÃO alcança   → recusa, pedindo o campo `repositorio`;
 *  5. não informado e nada fora do alcance citado                → segue; avisa o alcance conhecido.
 */
export function conferirRoteamento(para: string, texto: string, repositorio?: string): Rota {
  const a = ALCANCE[para] || { alcanca: [], nao_alcanca: [], evidencia: "agente sem prova de alcance registrada" }, alcance = { agente: para, ...a };
  const fora = (r: string) => `roteamento: a rotina de ${para} não alcança ${r} (${a.evidencia}). Nenhuma ordem foi emitida e nenhum acionamento foi gasto. ` +
    `Encaminhe a uma sessão de ${para} que já tenha acesso a esse repositório (entrega pelo titular), ou a um agente cuja rotina o alcance.`;
  if (repositorio !== undefined && repositorio !== "") {
    if (!RE_REPO.test(repositorio)) return { ok: false, motivo: "roteamento: repositorio fora do formato dono/nome", alcance };
    if (a.nao_alcanca.includes(repositorio)) return { ok: false, motivo: fora(repositorio), alcance };
    if (a.alcanca.includes(repositorio)) return { ok: true, alcance };
    return { ok: true, aviso: `roteamento: não há prova de que a rotina de ${para} alcança ${repositorio}; se ela não alcançar, a ordem volta como impedimento`, alcance };
  }
  const ruins = citados(texto).filter((r) => a.nao_alcanca.includes(r));
  if (ruins.length) return { ok: false, motivo: fora(ruins.join(", ")) + " Se a menção for só referência, informe em `repositorio` onde o trabalho acontece.", alcance };
  return { ok: true, aviso: a.alcanca.length ? `roteamento: a rotina de ${para} alcança só ${a.alcanca.join(", ")}` : `roteamento: sem prova de alcance registrada para ${para}`, alcance };
}
