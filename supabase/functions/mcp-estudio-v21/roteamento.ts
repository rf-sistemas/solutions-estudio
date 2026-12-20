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
  // R-1 (parecer D3 63dff03): maiúsculas, "_" e espaço não escondem o nome ("Solutions-Tests", "solutions_tests", "solutions tests")
  const t = String(texto || "").toLowerCase().replace(/\bsolutions[\s_]+(tests|estudio)\b/g, "solutions-$1");
  // R-2: com dono, só conta o dono certo ("outro-dono/solutions-tests" não é o repositório do Estúdio)
  return REPOSITORIOS.filter((r) => { const [dono, nome] = r.split("/");
    return new RegExp("(^|[^a-z0-9._/-])(" + dono + "/)?" + nome.replace(/[.]/g, "\\.") + "($|[^a-z0-9_-])").test(t); });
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

/**
 * M-4 (parecer D3 63dff03; ordem de 20/12 11h35, item 4): duplicata ANTES de assinar. `abertas` = pts_central_leitura('abertas', {para, tarefa}).
 * Sem ordem aberta: segue. Com ordem aberta: só segue se `conhecidas` for EXATAMENTE o conjunto dos códigos abertos (decisão explícita de quem
 * emite; nenhuma ordem existente é cancelada nem alterada). Leitura ilegível ou incompleta (mais de 100 abertas) = recusa.
 */
/**
 * Finalidade da ordem (DEV102 20/12 12h41, item 4) — o MESMO cálculo de pts_hml.d4_finalidade do D4 (1e0fdff, d4_fila_classificada.sql):
 * "[finalidade: nome]" no INÍCIO do texto, em minúsculas (letras, números, _ e -, até 40); sem a marca, vale o TIPO da ordem.
 * A chave da duplicidade passa a ser agente + tarefa + finalidade, como a trava definitiva do banco (emitir_unico do D4).
 */
export const RE_FINALIDADE = /^[ \t\n\r\f\v]*\[finalidade:[ \t\n\r\f\v]*([a-z0-9][a-z0-9_-]{0,39})[ \t\n\r\f\v]*\]/;
export const RE_NOME_FINALIDADE = /^[a-z0-9][a-z0-9_-]{0,39}$/;
export function finalidadeDe(texto: unknown, tipo: unknown): string {
  const m = RE_FINALIDADE.exec(String(texto ?? "").toLowerCase()); return m ? m[1] : typeof tipo === "string" && tipo ? tipo : "?";
}
/** marca de finalidade mal escrita ou fora do início: recusa ANTES de assinar (senão o banco cairia no tipo e a chave mudaria sem aviso) */
export function conferirFinalidade(texto: unknown): string | null {
  const t = String(texto ?? "").toLowerCase();
  if (RE_FINALIDADE.test(t)) return null;
  return /\[\s*finalidade\b/.test(t) ? "finalidade fora do formato: use \"[finalidade: nome]\" no INÍCIO do texto (letras, números, _ e -, até 40). Nada foi emitido e nenhum acionamento foi gasto." : null;
}
export function conferirDuplicata(abertas: any, conhecidas: string[] | undefined, para: string, tarefa: string, finalidade?: string): { ok: boolean; motivo?: string; conhecidas: string[] } {
  if (!abertas || typeof abertas.total !== "number" || !Array.isArray(abertas.ordens)) return { ok: false, motivo: "duplicata: não foi possível ler as ordens abertas; nada foi emitido", conhecidas: [] };
  // com finalidade: só conta a MESMA finalidade. Se a leitura não traz a finalidade de cada ordem, ou veio cortada, conta tudo (falha fechada)
  if (finalidade && abertas.ordens.length === abertas.total && abertas.ordens.every((o: any) => typeof o?.finalidade === "string")) {
    const mesmas = abertas.ordens.filter((o: any) => o.finalidade === finalidade); abertas = { ...abertas, total: mesmas.length, ordens: mesmas };
  }
  const nome = finalidade ? ` com a finalidade ${finalidade}` : "";
  if (abertas.total === 0) return { ok: true, conhecidas: [] };
  const cods = abertas.ordens.map((o: any) => String(o?.codigo)).sort(), dadas = [...new Set((conhecidas || []).map(String))].sort();
  if (abertas.total === cods.length && dadas.join(",") === cods.join(",")) return { ok: true, conhecidas: cods };
  return { ok: false, conhecidas: [], motivo: `duplicata: já existe${abertas.total > 1 ? "m " + abertas.total + " ordens abertas" : " ordem aberta"} para ${para} na tarefa ${tarefa}${nome} (${cods.join(", ")}). ` +
    "Nada foi emitido e nenhum acionamento foi gasto. Trate a antiga (ordem_retomar ou ordem_cancelar)" +
    (finalidade ? ", use outra finalidade se for outro trabalho (\"[finalidade: nome]\" no início do texto)" : "") +
    " ou, para emitir mesmo assim, informe ordens_abertas_conhecidas com exatamente estes códigos." };
}
