// D1 · ORD-20261224-A8VZH7ZB (parecer D3, E-1 e E-2). Só cálculo: não lê banco, não assina, não grava.
// deno-lint-ignore-file no-explicit-any
const D3 = "desenvolvedor-3", TETOS = ["teto_24h", "max_janela", "custo_brl_acionamento", "orcamento_brl_24h"];
export const PARADA = "parada: d4_acionamento desligado";

/** operações que gravam ou acionam: cada uma confere o interruptor logo antes (E-2). Ler, devolver evento e soltar a vez continuam livres */
const GRAVA: Record<string, string[]> = { pts_d4_coordenacao: ["ligar", "emitir", "acionar", "anotar", "comunicar"], pts_d4_acionamento: ["vigiar", "estado_gravar", "emitir", "acionar"] };
export const grava = (fn: string, op: string, p: any) => !!GRAVA[fn]?.includes(op) || (fn === "pts_d4_coordenacao" && op === "estados" && !!p?.tarefa);

/**
 * E-1: o Registro fixado diz que o D3 está bloqueado; quem manda no bloqueio é a política da Central (decisão do Renato), lida a cada chamada.
 * Só o D3, só o campo limites.bloqueado, e só se a política couber nos tetos do Registro. Qualquer outra coisa: vale o Registro, bloqueado.
 * Isto não libera ninguém: janela assinada, cotas, canal, proposta e guardas do banco continuam decidindo.
 */
export function registroVigente(registro: any[], politica: any): { registro: any[]; d3: "igual" | "liberado pela Central" | string } {
  const a = registro.find((x) => x.id === D3);
  if (politica?.bloqueado !== false || a?.limites?.bloqueado !== true) return { registro, d3: "igual" };
  if (a.situacao !== "ativo" || a.papel !== "auditor") return { registro, d3: "recusado: o Registro não tem o D3 como auditor ativo" };
  const fora = TETOS.filter((k) => !(typeof politica[k] === "number" && typeof a.limites[k] === "number" && politica[k] >= 0 && politica[k] <= a.limites[k]));
  if (fora.length) return { registro, d3: "recusado: a política da Central passa do teto do Registro em " + fora.join(", ") };
  return { registro: registro.map((x) => x === a ? { ...a, limites: { ...a.limites, bloqueado: false, motivo: "desbloqueado na política da Central" } } : x), d3: "liberado pela Central" };
}
