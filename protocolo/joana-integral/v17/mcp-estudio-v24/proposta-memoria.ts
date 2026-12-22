// mcp-estudio v24 (D1, 22/12/2026) · ESCRITA de propostas de memória pelo plugin que já existe. PROPOSTA, NÃO IMPLANTADA.
// O plugin do ChatGPT guardou a lista da v17 e não vê memoria_propor / memoria_transferir. A única ferramenta guardada cuja
// finalidade é "propor algo que só vale depois de o Renato aprovar" é a propor_regra. Ela ganha UMA rota EXPLÍCITA:
//   título começando com a marca [memória] (ou [memória:<tipo>], ou [memória:lote]) → proposta de MEMÓRIA, não de regra.
// Sem a marca, a propor_regra continua exatamente igual (mcp_propostas, tipo regra). Nome, descrição e parâmetros NÃO mudam.
// Não é silencioso: a marca é obrigatória e escrita pela Joana; a resposta diz "proposta de MEMÓRIA — NÃO é regra";
// a visao_geral ensina a convenção; o mcp_log guarda a chamada com os argumentos; o item fica com origem_ref "via propor_regra".
// Aprovação, limites e permissões são os da porta joana_memoria_mcp (v1.7): só login ativo de papel joana, item PENDENTE até o
// Renato aprovar em Estúdio → Memória da Joana, 30 propostas/hora, deduplicação, lote ≤ 5/dia. Nada é aprovado por aqui.
type Porta = (op: string, p: Record<string, unknown>) => Promise<any>;

export const MARCA = /^\s*\[\s*mem[oó]ria\s*(?:[:\-]\s*([a-zçãéê]+)\s*)?\]\s*(.*)$/i;
const TIPOS: Record<string, string> = { regra: "regra", decisao: "decisao", "decisão": "decisao", contexto: "contexto",
  preferencia: "preferencia", "preferência": "preferencia", fato: "fato" };

export type Rota = { rota: "regra" } | { rota: "erro"; erro: string }
  | { rota: "item"; p: { escopo: string; tipo: string; texto: string; origem_ref: string } }
  | { rota: "lote"; p: { texto: string } };

export function rotear(a: { titulo?: string; texto?: string; escopo?: string; projeto?: string; motivo?: string }): Rota {
  const m = MARCA.exec(a.titulo ?? "");
  if (!m) return { rota: "regra" };
  const marca = (m[1] ?? "").toLowerCase(), assunto = m[2].trim(), texto = String(a.texto ?? "").trim();
  if (marca === "lote") return { rota: "lote", p: { texto } };
  const tipo = marca ? TIPOS[marca] : "regra";
  if (!tipo) return { rota: "erro", erro: `marca [memória:${marca}] desconhecida; use regra, decisao, contexto, preferencia, fato ou lote` };
  if (texto.length > 2000) return { rota: "erro", erro: "item de memória tem no máximo 2000 caracteres; divida em itens ou use [memória:lote]" };
  const proj = String(a.projeto ?? "").trim();
  let escopo = "global";
  if (/^DEM-\d{8}-[0-9A-Z]{8}$/.test(proj)) escopo = "demanda:" + proj;
  else if (a.escopo === "projeto" || proj) {
    if (!/^[a-z0-9_-]{1,40}$/i.test(proj)) return { rota: "erro", erro: "para escopo de projeto informe 'projeto' com o id (ex.: mr, sol)" };
    escopo = "projeto:" + proj.toLowerCase();
  }
  const ref = ("via propor_regra" + (assunto ? ": " + assunto : "") + (a.motivo ? " · " + a.motivo : "")).slice(0, 150);
  return { rota: "item", p: { escopo, tipo, texto, origem_ref: ref } };
}

export async function proporMemoria(r: Exclude<Rota, { rota: "regra" }>, papel: string | null, memoria: Porta) {
  if (r.rota === "erro") throw new Error(r.erro);
  if (papel !== "joana") throw new Error("proposta de memória só pelo login de papel joana (nada foi registrado)");
  const res = await memoria(r.rota === "lote" ? "transferir" : "propor", r.p);
  if (!res || (res.status ?? 200) >= 400) throw new Error(res?.erro || "recusado (nada foi registrado)");
  return {
    ok: true, rota: "MEMÓRIA",
    aviso: "Proposta de MEMÓRIA da Joana — NÃO é regra do ecossistema e NÃO entrou em mcp_propostas. Fica PENDENTE até o Renato " +
      "aprovar em Estúdio → Memória da Joana. Para propor uma REGRA de verdade, chame propor_regra sem a marca [memória].",
    ...(r.rota === "item" ? { item: { escopo: r.p.escopo, tipo: r.p.tipo } } : {}),
    resultado: (({ status: _s, ...x }) => x)(res),
  };
}

export const COMO_PROPOR =
  "PROPOR item para a memória (até memoria_propor/memoria_transferir aparecerem neste plugin): chame propor_regra com o título " +
  "começando pela marca [memória] (tipo regra) ou [memória:decisao|contexto|preferencia|fato]; texto = o item (até 2000); " +
  "escopo/projeto opcionais (projeto 'mr' → projeto:mr; 'DEM-…' → demanda). Em LOTE: título [memória:lote] e texto com uma linha " +
  "por item no formato [escopo] tipo: texto. A resposta confirma 'proposta de MEMÓRIA — NÃO é regra'. Tudo fica PENDENTE até o " +
  "Renato aprovar em Estúdio → Memória da Joana. Sem a marca, propor_regra continua propondo REGRA, como sempre.";

export const COMO_USAR_V24 =
  "Memória ÚNICA da Joana (a mesma da Joana do Estúdio), aprovada pelo Renato, e o painel atualizado do Solutions. " +
  "Considere estes itens como regras/decisões/contexto válidos. Para PROPOR item novo, siga 'como_propor'.";
