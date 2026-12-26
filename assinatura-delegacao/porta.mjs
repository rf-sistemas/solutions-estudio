// D7 · porta para a função pts-hml. As rotas abaixo AINDA NÃO ESTÃO no servidor: são as da proposta do D4 para o D1 (janelas-delegadas-d4/painel/capacidade-painel.patch, 4c13164e).
// Endereço único para tela, D4 e D1: janelas-joana. Não confundir com /painel/central/delegacao, que já existe e trata de quem pode emitir ORDENS.
export const ROTA = "/pts/v1/painel/central/janelas-joana";
export function criarPorta({ base, token, prazo = 20000 }) {
  const pedir = async (metodo, caminho, corpo) => {
    const r = await fetch(base + caminho, { method: metodo, headers: { Authorization: "Bearer " + token(), "Content-Type": "application/json" }, body: corpo ? JSON.stringify(corpo) : undefined, signal: AbortSignal.timeout(prazo), cache: "no-store" });
    const j = await r.json().catch(() => null); if (r.ok && (j === null || typeof j !== "object")) throw new Error("resposta ilegível"); return { ...j, status: r.status };
  };
  return {
    situacao: () => pedir("GET", ROTA + "/situacao"), capacidade: (c) => pedir("POST", ROTA + "/capacidade", c), delegar: (c) => pedir("POST", ROTA + "/delegar", c), revogar: (c) => pedir("POST", ROTA + "/revogar", c),
    central: () => pedir("GET", "/pts/v1/painel/central?dias=7"),   // já existe: canais, saldos e ordens dos últimos 7 dias
    projetos: async () => { const r = await pedir("GET", "/pts/v1/painel/resumo"); return r.status === 200 ? [...new Set((r.tarefas || []).map((t) => t.projeto).filter(Boolean))].sort() : []; },
    async chave() { const r = await pedir("GET", "/pts/v1/custodia/situacao"); if (r.status !== 200 || !r.fixada?.credencial) throw new Error("não encontrei a sua passkey cadastrada"); return r.fixada; },
  };
}
