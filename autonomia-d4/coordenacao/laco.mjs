// D4 · DEV102 (terceira missão) — o LAÇO da coordenação: um "tique" que, para cada tarefa do escopo, calcula o próximo passo e executa
// só o que é seguro fazer sem gente (emitir pela porta com travas, retomar pela retomada segura). Não guarda estado nenhum entre tiques:
// reiniciar a coordenação a qualquer momento (queda da Joana, do processo, da função) só faz o próximo tique recomeçar do banco.
// As portas são injetadas: no real, o MCP da Joana (emitirAssinada com centralComTravas, ordem_retomar_pendente); nos testes, o PG descartável.
// deno-lint-ignore-file no-explicit-any
import { proximoPasso, textoDaOrdem } from "./proximo-passo.mjs";

/**
 * @param {{ painel: () => Promise<any>|any, situacao: () => Promise<any>|any, retomaveis: () => Promise<any[]>|any[],
 *           emitir: (ordem: any) => Promise<any>|any, retomar: (id: number, codigo: string) => Promise<any>|any }} portas
 * @param {string[]} tarefas
 * @param {{ corpo?: (passo: any) => string, agora?: () => Date, maxRodadas?: number }} [opc]
 */
export async function tique(portas, tarefas, opc = {}) {
  const feitos = [], paraHumano = [];
  for (const tarefa of tarefas) {
    const [painel, sit, ret] = await Promise.all([portas.painel(), portas.situacao(), portas.retomaveis()]);
    const p = proximoPasso(painel, tarefa, opc.agora ? opc.agora() : new Date(), { saldos: sit?.saldos, retomaveis: ret, maxRodadas: opc.maxRodadas });
    if (p.acao === "emitir") {
      const r = await portas.emitir({ ...p.ordem, texto: textoDaOrdem(p, opc.corpo ? opc.corpo(p) : "conforme a tarefa") });
      feitos.push({ tarefa, acao: "emitir", etapa: p.etapa, resultado: r });
    } else if (p.acao === "retomar") {
      feitos.push({ tarefa, acao: "retomar", etapa: p.etapa, resultado: await portas.retomar(p.id, p.referencia) });
    } else if (["pedir_decisao", "levar_ao_renato", "resolver_impedimento"].includes(p.acao)) {
      paraHumano.push({ tarefa, acao: p.acao, etapa: p.etapa, motivo: p.motivo, referencia: p.referencia ?? null });
    } else feitos.push({ tarefa, acao: p.acao, etapa: p.etapa });
  }
  return { feitos, paraHumano };
}
