// mcp-estudio v23 (D1, 22/12/2026) · PONTE pela visao_geral. PROPOSTA, NÃO IMPLANTADA.
// Motivo: o plugin da Joana no ChatGPT guardou a lista de ferramentas da v17 (39) e não oferece "Refresh" no Galaxy Tab S9;
// as 5 ferramentas da v22 existem no servidor mas o ChatGPT não as vê. A visao_geral já está na lista guardada e funciona.
// O que muda: SÓ a RESPOSTA da visao_geral ganha o bloco "continuidade_joana" (memória aprovada + painel atualizado).
// O que NÃO muda: nome, descrição e parâmetros da visao_geral (a lista guardada no ChatGPT continua válida), os campos que ela
// já devolvia, as outras 43 ferramentas, as portas do banco e as permissões. Nada é escrito: só leitura.
// Permissão: a memória só vem para o login de papel 'joana' (o banco confere de novo em joana_memoria_mcp); o painel segue a
// mesma regra da painel_solutions (qualquer login ativo do MCP). Falha em qualquer parte não derruba a visao_geral.
type Porta = (op: string, p: Record<string, unknown>) => Promise<any>;

export const LIMITE_ITENS = 200;          // itens de memória devolvidos de uma vez
export const LIMITE_TEXTO = 40000;        // caracteres somados dos textos da memória

export async function blocoContinuidade(papel: string | null, memoria: Porta, painel: Porta): Promise<Record<string, unknown>> {
  const bloco: Record<string, unknown> = {
    como_usar: "Memória ÚNICA da Joana (a mesma da Joana do Estúdio), aprovada pelo Renato, e o painel atualizado do Solutions. " +
      "Considere estes itens como regras/decisões/contexto válidos. Para PROPOR item novo: as ferramentas memoria_propor e " +
      "memoria_transferir ainda não aparecem neste plugin; até lá, diga ao Renato o texto e ele registra em Estúdio → Memória da Joana.",
  };
  const [m, p] = await Promise.allSettled([
    papel === "joana" ? memoria("ler", {}) : Promise.resolve(null),
    painel("painel", {}),
  ]);
  if (papel !== "joana") {
    bloco.memoria = { disponivel: false, motivo: "a memória só é entregue ao login de papel joana" };
  } else if (m.status === "rejected" || !m.value || (m.value.status ?? 200) >= 400) {
    bloco.memoria = { disponivel: false, motivo: m.status === "rejected" ? "falha ao ler a memória" : (m.value?.erro || "recusado") };
  } else {
    const todos: any[] = Array.isArray(m.value.itens) ? m.value.itens : [];
    const itens: any[] = []; let soma = 0;
    for (const it of todos) {
      const t = String(it?.texto ?? ""); if (itens.length >= LIMITE_ITENS || soma + t.length > LIMITE_TEXTO) break;
      itens.push({ escopo: it.escopo, tipo: it.tipo, texto: t }); soma += t.length;
    }
    bloco.memoria = { disponivel: true, ativos: todos.length, entregues: itens.length, cortado: itens.length < todos.length,
      pendentes_de_aprovacao: m.value.pendentes ?? 0, regra: m.value.regra, itens };
  }
  if (p.status === "rejected" || !p.value || (p.value.status ?? 200) >= 400) {
    bloco.painel = { disponivel: false, motivo: p.status === "rejected" ? "falha ao ler o painel" : (p.value?.erro || "recusado") };
  } else {
    const { status: _s, ...resto } = p.value; bloco.painel = { disponivel: true, ...resto };
  }
  return bloco;
}
