// D7 · adaptador da ponte v2 para D4 a D8 (PROPOSTA). Roda no GitHub Actions, com o código do main, depois que o executar.mjs já conferiu
// a assinatura e abriu a cifra do pedido. Diferença para a ação "fase": a sessão é a do AGENTE (vem no pedido assinado), não a da execução do Actions.
export const ACOES = ["receber", "sinal", "concluir", "impedir"];
/** o que uma identidade de D4 a D8 pode pedir à ponte; "entregar" e "relatorio" ocupam a fila por minutos e "fase" não conhece a sessão */
export const LIBERADAS = ["chave_pedido", "caixa", "tarefa", "ordens", ...ACOES];
export const ehD4aD8 = (agente) => /^desenvolvedor-[4-8]$/.test(String(agente));
const CODIGO = /^ORD-\d{8}-[0-9A-Z]{8}$/, SESSAO = /^[A-Za-z0-9_-]{8,200}$/;
const ENTREGA = /^ENTREGA: repo=([\w.-]+\/[\w.-]+) ramo=(\S+) commit=([0-9a-f]{40})$/;

/**
 * Última linha da conclusão de uma ordem "executar", no padrão do Maestro, com o ramo da PRÓPRIA ordem e do próprio agente.
 * regra = campo "entrega" da identidade publicada: { ramo: "claude/d6-", repositorios: [...] } | null (quem não entrega código)
 */
export function conferirEntrega(detalhe, codigo, regra) {
  const linhas = String(detalhe ?? "").trimEnd().split("\n"), m = linhas.at(-1).match(ENTREGA);
  if (!regra) return m ? "este agente não entrega ramo de código" : null;
  if (!m) return "a última linha tem de ser: ENTREGA: repo=<dono/nome> ramo=<ramo> commit=<40 hexadecimais>";
  if (linhas.filter((l) => /^\s*ENTREGA:/.test(l)).length !== 1) return "só pode haver uma linha ENTREGA";
  if (!regra.repositorios.includes(m[1])) return "repositório fora do alcance deste agente";
  return m[2] === regra.ramo + codigo.toLowerCase() ? null : `o ramo da entrega tem de ser ${regra.ramo}${codigo.toLowerCase()}`;
}

/** api.chamar(metodo, rota, corpo) → { status, d }; conferir(ord, assinatura) → { ok, motivo } com as chaves do main; c = identidade publicada */
export async function executarAcao(api, p, c, conferir) {
  if (!ehD4aD8(c.agente)) throw new Error("ação só para D4 a D8");
  if (!CODIGO.test(String(p.codigo ?? ""))) throw new Error("código de ordem inválido");
  if (!SESSAO.test(String(p.sessao ?? ""))) throw new Error("sessão do agente ausente ou inválida");
  let o = null;
  if (p.acao === "receber" || p.acao === "concluir") {
    const l = await api.chamar("GET", "/pts/v1/ordens"); if (l.status !== 200) return l;
    o = (l.d?.ordens ?? []).find((x) => x.codigo === p.codigo) ?? null;
  }
  if (p.acao === "receber") {
    // nada é recebido antes da conferência: ordem fabricada no banco não abre execução
    if (!o) return { status: 404, d: { erro: "a ordem não está aberta para este agente" } };
    const v = await conferir(o.ord, o.assinatura);
    if (!v.ok) return { status: 403, d: { erro: "ordem não confere: " + v.motivo, continuar: false } };
    if (o.ord.para !== c.agente || o.ord.ordem_id !== p.codigo) return { status: 403, d: { erro: "a ordem assinada é de outro agente ou de outro código", continuar: false } };
  }
  // ordem já encerrada não aparece na lista: a conclusão repetida segue, e o banco responde se é a mesma
  if (p.acao === "concluir" && o?.ord?.tipo === "executar") {
    const m = conferirEntrega(p.detalhe, p.codigo, c.entrega ?? null);
    if (m || !c.entrega) return { status: 422, d: { erro: "conclusão recusada antes de gravar: " + (m ?? "este agente não executa código") } };
  }
  const corpo = { op: p.acao, codigo: p.codigo, sessao: p.sessao };
  if (p.acao !== "receber") corpo.geracao = p.geracao;
  if (p.acao === "sinal") { corpo.progresso = p.progresso; if (p.ponto !== undefined) corpo.ponto = p.ponto; }
  if (p.acao === "concluir" || p.acao === "impedir") corpo.detalhe = p.detalhe;
  const r = await api.chamar("POST", `/pts/v1/ordens/${p.codigo}/${p.acao}`, corpo);
  return p.acao === "receber" && r.status < 300 ? { ...r, ordem: { ord: o.ord, assinatura: o.assinatura } } : r;
}
