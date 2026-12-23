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
 * @param {{ corpo?: (passo: any) => string, agora?: () => Date, maxRodadas?: number, aceitarSemEd25519?: boolean,
 *           conferirConclusao?: Function, escopo?: any, pontas?: any }} [opc]  (V-1b: conferirConclusao + escopo do Registro)
 */
export async function tique(portas, tarefas, opc = {}) {
  const feitos = [], paraHumano = [];
  for (const tarefa of tarefas) {
    // H-2: o histórico INTEIRO da tarefa (pts_central_d4 historico_tarefa); portas.painel só é usado se não houver historico (e aí falha fechado)
    const [painel, sit, ret] = await Promise.all([portas.historico ? portas.historico(tarefa) : portas.painel(), portas.situacao(), portas.retomaveis()]);
    const autoria = {}, autenticidade = {};
    const calc = () => proximoPasso(painel, tarefa, opc.agora ? opc.agora() : new Date(), { saldos: sit?.saldos, retomaveis: ret, maxRodadas: opc.maxRodadas,
      autoria, autenticidade, aceitarSemEd25519: opc.aceitarSemEd25519,
      // V-1b (FS-6): com o padrão ENTREGA do D1 injetado (protocolo/maestro/ciclo/entrega.mjs → conferirConclusao) e o escopo do Registro,
      // a entrega fora do padrão vai ao humano em vez de seguir para o D3. Sem a injeção, nada muda.
      conferirConclusao: opc.conferirConclusao, escopo: opc.escopo, pontas: opc.pontas });
    let p = calc();
    // V-5/V-6: conferências externas — consulta a porta e recalcula (no máximo 2 vezes); sem porta, vai ao humano
    for (let i = 0; i < 2 && p.acao === "conferir"; i++) {
      const c = p.conferir;
      if (c.tipo === "autoria" && portas.autoria) autoria[c.entrega.commit] = await portas.autoria(c.entrega);
      else if (c.tipo === "autenticidade" && portas.autenticidade) autenticidade[c.codigo] = await portas.autenticidade(c.codigo);
      else break;
      p = calc();
    }
    if (p.acao === "conferir") { paraHumano.push({ tarefa, acao: "pedir_decisao", etapa: p.etapa, motivo: p.motivo + " — sem porta para conferir", referencia: p.referencia ?? null }); continue; }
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
