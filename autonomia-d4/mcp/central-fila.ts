// D4 · DEV102 — PROPOSTA para o D1 (não ligada): ferramenta "central_fila" e trava de duplicidade para o MCP da Joana.
// Compatível com mcp-estudio-v21 no commit 41522391: usa a mesma assinatura de reg(nome, desc, schema, fn, escrita) e a mesma
// porta central(op, p) de index.ts. Para ligar (decisão do D1), bastam duas linhas em index.ts, dentro de montar():
//   import { registrarCentralFila, registrarProximoPasso, travaDuplicidade } from "../../../autonomia-d4/mcp/central-fila.ts";
//   registrarCentralFila(reg, central, z); registrarProximoPasso(reg, central, z);   // e, em emitirAssinada, antes de assinar:
//   await travaDuplicidade(central, campos);          // lança erro "NÃO EMITIR: …" se já houver ordem viva com a mesma chave
// Só leitura: nada aqui escreve no banco.
// deno-lint-ignore-file no-explicit-any
import { classificarFila, conferirDuplicidade } from "../fila/classificar.mjs";
import { proximoPasso } from "../coordenacao/proximo-passo.mjs";

type Reg = (nome: string, desc: string, schema: Record<string, any>, fn: (a: any) => Promise<unknown>, escrita?: boolean) => void;
type Central = (op: string, p: Record<string, unknown>) => Promise<any>;
export const DIAS_FILA = 3;   // validade máxima 48 h: 3 dias cobrem toda ordem que ainda pode estar viva

export function registrarCentralFila(reg: Reg, central: Central, z: any, janela?: () => Promise<any>) {
  reg("central_fila", "Central do Estúdio (só leitura): a fila REAL de ordens, separando pendentes válidas, vencidas, impedidas, duplicadas (mesmo agente + tarefa + finalidade) e superadas por entrega posterior, e dizendo o que cada pendente válida aguarda. Use antes de emitir e para saber o que cobrar. Não altera nenhuma ordem.", {
    agente: z.string().regex(/^[a-z0-9-]{3,40}$/).optional(),
    tarefa: z.string().regex(/^TSK-\d{8}-[0-9A-Z]{6}$/).optional(),
    todas: z.boolean().optional().describe("true = inclui encerradas e controle"),
  }, async (a: any) => {
    const painel = await central("painel", { dias: DIAS_FILA });
    const jn = janela ? await janela().catch(() => null) : null;
    const r = classificarFila(painel, new Date(), { janela: jn?.aberta ?? null });
    const itens = r.itens.filter((i: any) => (!a.agente || i.para === a.agente) && (!a.tarefa || i.tarefa === a.tarefa) && (a.todas || !["encerrada", "controle"].includes(i.categoria)));
    return { ...r, itens };
  });
}

/** lança erro se a ordem nova colidir com ordem viva da mesma chave (vencidas, superadas e encerradas não contam) */
export async function travaDuplicidade(central: Central, campos: Record<string, string | undefined>) {
  if (!campos.para || campos.classe === "reabrir" || campos.classe === "cancelar") return null;
  const d = conferirDuplicidade(await central("painel", { dias: DIAS_FILA }), { para: campos.para, tarefa: campos.tarefa, tipo: campos.tipo, texto: campos.texto });
  if (d.duplicaria) throw new Error(d.recomendacao);
  return d;
}

/** "central_proximo_passo": o que a Joana deve fazer agora numa tarefa (Joana → D1 → D3 → D1), calculado só do histórico das ordens.
 *  Uma Joana nova, sem memória da conversa anterior, chega ao mesmo passo; repetir a consulta nunca sugere ordem duplicada. */
export function registrarProximoPasso(reg: Reg, central: Central, z: any, extras: { situacao?: () => Promise<any>; retomaveis?: () => Promise<any[]>;
  historico?: (tarefa: string) => Promise<any>; autenticidade?: (codigo: string) => Promise<any>; autoria?: (entrega: any) => Promise<any>;
  // V-1b (FS-6): padrão ENTREGA do D1 (conferirConclusao de protocolo/maestro/ciclo/entrega.mjs) com o escopo do Registro; pontas = evidência git (E-7)
  padraoEntrega?: { conferirConclusao: (...a: any[]) => any; escopo: () => Promise<any> | any; pontas?: () => Promise<any> | any } } = {}) {
  reg("central_proximo_passo", "Central do Estúdio (só leitura): para uma tarefa, diz em que etapa do ciclo Joana → D1 → D3 → D1 ela está e o próximo passo da Joana (emitir ao D1, encaminhar ao D3, devolver correção, aguardar, resolver impedimento, levar ao Renato), com a ordem sugerida já com a marca [finalidade: …]. Não emite nada.", {
    tarefa: z.string().regex(/^TSK-\d{8}-[0-9A-Z]{6}$/),
  }, async (a: any) => {
    // H-2 (4ª missão): o ciclo é lido INTEIRO por tarefa (historico_tarefa), nunca do painel de 3 dias; sem a porta, proximoPasso falha fechado
    const [painel, sit, ret] = await Promise.all([extras.historico ? extras.historico(a.tarefa) : central("painel", { dias: DIAS_FILA }),
      extras.situacao?.().catch(() => null), extras.retomaveis?.().catch(() => null)]);
    const opc: any = { saldos: sit?.saldos, retomaveis: ret ?? undefined, autenticidade: {}, autoria: {} };
    if (extras.padraoEntrega) Object.assign(opc, { conferirConclusao: extras.padraoEntrega.conferirConclusao, escopo: await extras.padraoEntrega.escopo(),
      pontas: extras.padraoEntrega.pontas ? await extras.padraoEntrega.pontas() : undefined });
    let p: any = proximoPasso(painel, a.tarefa, new Date(), opc);
    // V-5 (autenticidade no canal direto) e V-6 (autoria pela API do GitHub, v16 final): consulta a porta e recalcula, no máximo 2 vezes;
    // sem a porta, o passo fica "conferir" (a Joana não encaminha ao D3 sem a conferência). A porta falha fechado → pedir_decisao.
    for (let i = 0; i < 2 && p.acao === "conferir"; i++) {
      const c = p.conferir;
      if (c?.tipo === "autenticidade" && extras.autenticidade) opc.autenticidade[c.codigo] = await extras.autenticidade(c.codigo);
      else if (c?.tipo === "autoria" && extras.autoria) opc.autoria[c.entrega.commit] = await extras.autoria(c.entrega).catch((e: any) => ({ verificado: false, d3: null, motivo: String(e?.message ?? e) }));
      else break;
      p = proximoPasso(painel, a.tarefa, new Date(), opc);
    }
    return p;
  });
}

// ---- complemento 20/12 (depende de sql/d4_central_seguro.sql aplicado no HML; sem ele, não ligar) ----
/** porta da Central com as travas no banco: "emitir" passa a ser emitir_unico (duplicidade concorrente, agente bloqueado não vira
 *  impedimento, simultânea fica adiada). Uso em montar(): const centralT = centralComTravas(central, centralD4); e emitirAssinada usa centralT. */
export function centralComTravas(central: Central, centralD4: Central): Central {
  // H-3/H-1 (4ª missão): TODA emissão do MCP (inclusive controle, que emitir_unico repassa à regra oficial) e todo acionamento logo após
  // emitir passam pelas travas do D4 (chave + agente); nenhuma outra op muda
  return (op, p) => (op === "emitir" ? centralD4("emitir_unico", p) : op === "acionar_checar" ? centralD4("acionar_seguro", p) : central(op, p));
}
/** "ordem_retomar_pendente": retomada SEGURA de ordem pendente da Joana emitida antes da janela (ou adiada). Usa acionar() de
 *  central.ts com a cancela trocada por acionar_retomada (lock da linha + categoria + dono + janela + validade + intervalo). */
export function registrarRetomada(reg: Reg, central: Central, centralD4: Central, z: any,
  acionar: (rpc: Central, id: number, extra?: Record<string, unknown>) => Promise<any>) {
  reg("central_retomaveis", "Central (só leitura): ordens pendentes que podem ser retomadas agora (emitidas antes da janela ou adiadas) e, para as outras, o motivo.", {},
    async () => centralD4("candidatos_retomada", {}));
  reg("ordem_retomar_pendente", "Central: retoma com segurança uma ordem PENDENTE da Joana (emitida antes da janela ou adiada). Não retoma vencida, duplicada, superada, de agente bloqueado ou com validade curta; a recusa não vira impedimento.", {
    codigo: z.string().regex(/^ORD-\d{8}-[0-9A-Z]{8}$/),
  }, async (a: any) => {
    const c = (await centralD4("candidatos_retomada", {}))?.candidatos?.find((x: any) => x.codigo === a.codigo);
    if (!c) throw new Error("ordem não é candidata à retomada (não está pendente válida): veja central_fila");
    if (!c.pode_retomar) throw new Error("ainda não: " + c.motivo);
    return acionar((op, p) => (op === "acionar_checar" ? centralD4("acionar_retomada", { ...p, quem: "joana" }) : central(op, p)), c.id);
  }, true);
}
