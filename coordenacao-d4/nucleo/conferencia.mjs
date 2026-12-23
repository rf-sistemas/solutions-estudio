// D4 · coordenação pela Joana — a conferência feita FORA do banco (C-1 e C-2 do parecer D3 2d45925). Só cálculo: não lê banco, não assina.
// O coordenador refaz, a partir dos itens e limites que VAI USAR, o texto que o Renato leu; o SHA-256 dele tem de ser o do corpo que a
// passkey assinou. Teto, custo e validade saem do corpo assinado. E o texto de cada ordem é refeito do item assinado antes de assinar e
// de acionar. Tem de produzir, byte a byte, o mesmo que d4_co_texto e d4_co_esperada (sql/d4_coordenacao.sql); o teste compara os dois.
const hexa = (b) => [...new Uint8Array(b)].map((x) => x.toString(16).padStart(2, "0")).join("");
export const sha256 = async (t) => hexa(await crypto.subtle.digest("SHA-256", new TextEncoder().encode(t)));

const INVISIVEL = /(?![\t\n])[\p{Cf}\p{Cc}\p{Co}\p{Cs}\p{Zl}\p{Zp}\p{Default_Ignorable_Code_Point}\p{Noncharacter_Code_Point}\u2800]/u;
/** null = nada escondido; senão o motivo. A mesma regra de pts_hml.d4_co_invisivel */
export function invisivel(t) {
  const m = String(t).match(INVISIVEL);
  if (m) return "caractere invisível U+" + m[0].codePointAt(0).toString(16).toUpperCase().padStart(4, "0");
  return /(\n[ \t]*){5}/.test(t) ? "mais de 3 linhas vazias seguidas (esconde o que vem depois)" : /[ \t]{41}/.test(t) ? "mais de 40 espaços seguidos (esconde o que vem depois)" : null;
}

/** o texto COORDENACAO/1, refeito dos dados. l = { ordens, custo, horas } como estão no corpo assinado */
export function textoProposta(p, l) {
  return `COORDENACAO/1 ${p.proposta}\nConversa ${p.protocolo}, mensagem ${p.seq_origem}, projeto ${p.projeto}` + (p.hash_conteudo ? `\nConteúdo visual aprovado ${p.hash_conteudo}` : "")
    + `\nResumo: ${p.resumo}\nLimites: até ${l.ordens} ordens (execução, auditoria e correção), custo máximo dos acionamentos R$ ${l.custo} (não inclui o consumo de IA de cada agente), válida por ${l.horas} h depois da assinatura`
    + [...p.itens].sort((a, b) => a.n - b.n).map((i) => `\nItem ${i.n}: ${i.para}, ${i.tipo}, prioridade ${i.prioridade}\n  Título: ${i.titulo}\n  | ${i.instrucao.replaceAll("\n", "\n  | ")}`).join("");
}

const RE_AUT = /^COORDENA\/1 autorizar (PRP-\d{8}-[0-9A-F]{8}) (DEM-\d{8}-[0-9A-Z]{8}) ([a-z0-9-]{1,40}) sha256:([0-9a-f]{64}) ordens=(\d{1,2}) custo_brl=(\d{1,6}\.\d\d) horas=(\d{1,2}) ato=(\d{1,3}) em=(\S+)$/;
const RE_COM = /^COORDENA\/1 complementar (PRP-\d{8}-[0-9A-F]{8}) (DEM-\d{8}-[0-9A-Z]{8}) ([a-z0-9-]{1,40}) sha256:([0-9a-f]{64}) mais_ordens=(\d{1,2}) mais_custo_brl=(\d{1,6}\.\d\d) horas=(\d{1,2}) ato=(\d{1,3}) em=(\S+)$/;
/** um corpo COORDENA/1 lido, ou null */
export function lerCorpo(corpo) {
  const t = String(corpo ?? ""), a = t.match(RE_AUT), m = a ?? t.match(RE_COM);
  if (!m || !Number.isFinite(Date.parse(m[9]))) return null;
  return { tipo: a ? "autorizar" : "complementar", proposta: m[1], protocolo: m[2], projeto: m[3], sha256: m[4], ordens: +m[5], custo: m[6], horas: +m[7], ato: +m[8], em: Date.parse(m[9]) };
}

/** confere TODAS as assinaturas vigentes de uma proposta contra os dados gravados.
 *  → { erro } ou { ordens, custo_max_brl, ate } somados do que a passkey assinou */
export async function conferirProposta(p, conferirPasskey) {
  const as = p.assinaturas ?? [], um = as.length ? lerCorpo(as[0].corpo) : null;
  if (!um || um.tipo !== "autorizar") return { erro: "assinatura de outro conteúdo" };
  // N-2: os atos (assinaturas e suspensões) são 1, 2, 3… sem falta, e a autorização em vigor tem de ser posterior a toda suspensão
  const atos = p.atos ?? [];
  if (!atos.length || atos.some((x, k) => x.ato !== k + 1)) return { erro: "falta um ato no registro da proposta (assinatura ou suspensão apagada)" };
  if (atos.some((x) => x.tipo === "suspender" && x.ato > um.ato)) return { erro: "proposta suspensa: a autorização é anterior à suspensão" };
  if (atos.length !== um.ato + as.length - 1) return { erro: "as assinaturas não correspondem ao registro da proposta" };
  const texto = textoProposta(p, { ordens: um.ordens, custo: um.custo, horas: um.horas }), sha = await sha256(texto), oculto = invisivel(texto);
  if (oculto) return { erro: "o texto assinado traz " + oculto };
  let ordens = 0, centavos = 0, ate = 0;
  for (const [k, a] of as.entries()) {
    const c = lerCorpo(a.corpo);
    if (!c || c.tipo !== (k ? "complementar" : "autorizar") || c.proposta !== p.proposta || c.protocolo !== p.protocolo || c.projeto !== p.projeto) return { erro: "assinatura de outro conteúdo" };
    if (c.ato !== um.ato + k) return { erro: "assinatura de outro momento da proposta" };
    if (c.sha256 !== sha) return { erro: "os itens ou limites gravados não são os que o Renato assinou" };
    const m = await conferirPasskey(a.corpo, a.assinatura); if (m) return { erro: m };
    ordens += c.ordens; centavos += Math.round(Number(c.custo) * 100); ate = Math.max(ate, c.em + c.horas * 36e5);
  }
  return { ordens, custo_max_brl: centavos / 100, ate, sha256: sha };
}

const RE_DEM = /^(PRP-\d{8}-[0-9A-F]{8})-([1-5])(?:-(AUD|COR)([1-9]))?$/;
const RE_AUDITAR = /^AUDITAR ENTREGA: repo=([\w.-]+\/[\w.-]+) ramo=(\S+) commit=([0-9a-f]{40}) execucao=(ORD-\d{8}-[0-9A-Z]{8})$/m;
const RE_CORRIGIR = /^Corrija o que o D3 apontou no parecer ([\w.-]+\/[\w.-]+@[0-9a-f]{40}\/\S+) \(sha256 ([0-9a-f]{64})\), ordem (ORD-\d{8}-[0-9A-Z]{8}), sobre o commit ([0-9a-f]{40})$/m;
/** a ordem é a que decorre do item assinado? Só o que vem da entrega ou do parecer pode variar, e tem forma fixa. null = é; senão o motivo */
export function conferirOrdem(p, sha, demanda, o) {
  const m = demanda.match(RE_DEM), i = m && m[1] === p.proposta ? p.itens.find((x) => x.n === +m[2]) : null, n = +(m?.[4] ?? 0), fora = "a ordem não é a que o Renato autorizou";
  if (!i) return "demanda fora da proposta";
  const oculto = invisivel(o.texto); if (oculto) return "a ordem traz " + oculto;
  const rodape = `\n\nProposta ${p.proposta} (item ${i.n}), autorizada pelo Renato por passkey`;
  if (!m[3]) { const f = i.tipo === "revisar" ? "revisao" : "execucao"; return o.para === i.para && o.tipo === i.tipo && o.texto === `[finalidade: ${f}] ${i.titulo}\n${i.instrucao}${rodape}, texto sha256 ${sha}.` ? null : fora; }
  if (m[3] === "AUD") {
    const v = o.texto.match(RE_AUDITAR); if (!v) return fora;
    return o.para === "desenvolvedor-3" && o.tipo === "auditar" && o.texto === `[finalidade: auditoria-${n}] Auditoria ${n} de ${i.titulo}\n${v[0]}\nO que foi pedido:\n${i.instrucao}`
      + `\n\nConclua com a linha: PARECER: APROVADO|CORRIGIR ordem=<esta ordem> commit=${v[3]} parecer=<dono/nome>@<commit>/<caminho> sha256=<do parecer>` ? null : fora;
  }
  const v = o.texto.match(RE_CORRIGIR); if (!v) return fora;
  return o.para === i.para && o.tipo === "executar" && o.texto === `[finalidade: correcao-${n}] Correção ${n} de ${i.titulo}\n${v[0]}\nPedido original:\n${i.instrucao}${rodape}.` ? null : fora;
}
/** o commit que uma ordem de auditoria manda auditar */
export const commitAuditado = (texto) => texto.match(RE_AUDITAR)?.[3] ?? null;
