// Catálogo de IAs do controle de custos. Mesma divisão de rotas da IAP (ia-propria-solutions, _shared/roteador.ts e
// estacao/nucleo/catalogo.mjs): local = máquina da Solutions (único destino de dado sensível); remoto_autorizado = GPU
// contratada de terceiro; externo = API paga. Este módulo NÃO chama modelo nenhum: só descreve capacidade e preço.
//
// capacidade: 1 (tarefa curta e padronizada) … 5 (desenvolvimento complexo com ferramentas).
// homologacao (só IA própria): por tipo de tarefa, até que nível de complexidade a IA foi APROVADA, com a evidência.
//   Sem linha de homologação para o tipo, a IA própria não é escolhida para ele (item 5 da Demanda 20).
// Preços de REFERÊNCIA (US$ por milhão de tokens), conferidos em 20/12/2026; conferir de novo antes de qualquer contrato.

export const ROTAS = ["local", "remoto_autorizado", "externo"];
export const TIPOS = ["resumo", "classificacao", "analise", "conteudo", "ficha_triagem", "revisao", "teste", "desenvolvimento", "auditoria", "outro"];

export const CATALOGO_REFERENCIA = Object.freeze([
  {
    id: "iap-qwen2.5-1.5b", nome: "IA Própria · Qwen 2.5 1.5B (Inspiron/Dell, Ollama)", provedor: "solutions", rota: "local", pago: false,
    capacidade: 1, contexto_max: 8000, tipos: ["resumo", "classificacao", "ficha_triagem"],
    vazao_tokens_s: 15, vagas: 1,                      // pior caso do docs/estrategia-cpu-inspiron.md (15–30 tok/s), 1 pedido por vez
    potencia_w: 65,                                    // notebook em carga (estimativa; medir com o diagnóstico do Dell)
    homologacao: {},                                   // HOJE: nenhuma tarefa aprovada (ia_participacao = 0 em 20/12/2026)
    ativo: true,
  },
  {
    id: "iap-qwen3.8-27b", nome: "IA Própria · Qwen 3.8 27B (servidor próprio — não existe)", provedor: "solutions", rota: "local", pago: false,
    capacidade: 3, contexto_max: 32000, tipos: ["resumo", "classificacao", "ficha_triagem", "analise", "conteudo", "revisao", "teste"],
    vazao_tokens_s: 40, vagas: 2, potencia_w: 650, homologacao: {}, ativo: false,
  },
  {
    id: "gpt-5.4-mini", nome: "GPT-5.4 mini (API OpenAI)", provedor: "openai", rota: "externo", pago: true,
    capacidade: 3, contexto_max: 128000, tipos: ["resumo", "classificacao", "analise", "conteudo", "ficha_triagem", "revisao", "teste", "outro"],
    preco: { entrada_usd_mtok: 0.75, saida_usd_mtok: 4.5, cache_ler_usd_mtok: 0.075 },   // developers.openai.com, 20/12/2026
    ativo: true,
  },
  {
    id: "claude-sonnet-5-5", nome: "Claude Sonnet 5.5 (API Anthropic — Motor do Estúdio)", provedor: "anthropic", rota: "externo", pago: true,
    capacidade: 5, contexto_max: 200000, tipos: TIPOS,
    preco: { entrada_usd_mtok: 2.0, saida_usd_mtok: 10.0, cache_ler_usd_mtok: 0.2 },      // referência pública 19/12/2026; conferir na Anthropic
    ativo: true,
  },
]);

/** valida um catálogo; devolve cópia normalizada ou lança com a lista de problemas */
export function validarCatalogo(lista) {
  if (!Array.isArray(lista) || !lista.length) throw new Error("catálogo vazio");
  const erros = [], ids = new Set();
  const out = lista.map((m, i) => {
    const p = `modelo[${i}]`;
    if (!m?.id || ids.has(m.id)) erros.push(`${p}: id ausente ou repetido`); ids.add(m?.id);
    if (!ROTAS.includes(m?.rota)) erros.push(`${p}: rota inválida`);
    if (!(Number.isInteger(m?.capacidade) && m.capacidade >= 1 && m.capacidade <= 5)) erros.push(`${p}: capacidade 1..5`);
    if (m?.pago && !(m.preco && m.preco.entrada_usd_mtok >= 0 && m.preco.saida_usd_mtok >= 0)) erros.push(`${p}: IA paga sem preço (gasto sem limite)`);
    if (m?.rota !== "local" && !m?.pago) erros.push(`${p}: rota ${m?.rota} é sempre paga`);
    if (m?.rota === "local" && m?.pago) erros.push(`${p}: rota local não é cobrada por chamada (custo vai para energia/infra)`);
    for (const [tipo, h] of Object.entries(m?.homologacao || {})) {
      if (m.rota !== "local") erros.push(`${p}: homologação só se aplica à IA própria`);
      if (!TIPOS.includes(tipo)) erros.push(`${p}: homologação de tipo desconhecido ${tipo}`);
      if (!(Number.isInteger(h?.nivel_max) && h.nivel_max >= 1 && h.nivel_max <= m.capacidade)) erros.push(`${p}: homologação ${tipo} com nivel_max inválido`);
      if (!h?.evidencia) erros.push(`${p}: homologação ${tipo} sem evidência`);
    }
    return { vagas: 1, tipos: [], homologacao: {}, ...m };
  });
  if (erros.length) throw new Error("catálogo inválido: " + erros.join("; "));
  return out;
}

/** a IA própria está homologada para este tipo e complexidade, na data informada? */
export function homologada(modelo, tipo, complexidade, agora = new Date()) {
  const h = modelo.homologacao?.[tipo];
  if (!h) return { ok: false, motivo: `IA própria não homologada para "${tipo}"` };
  if (h.valida_ate && new Date(h.valida_ate) < agora) return { ok: false, motivo: `homologação de "${tipo}" venceu em ${h.valida_ate}` };
  if (complexidade > h.nivel_max) return { ok: false, motivo: `homologada para "${tipo}" só até complexidade ${h.nivel_max} (pedido: ${complexidade})` };
  return { ok: true, evidencia: h.evidencia };
}
