// D4 · DEV102 (quarta missão) · item 7 — REFERÊNCIA do disparador periódico da Joana (a implementação de produção é do D1; ver
// DISPARADOR-JOANA.md). Uma "rodada" = conferir a autorização vigente → tomar a vez (uma coordenação por vez) → conferir de novo →
// um tique do laço com cada ação protegida por nova conferência da autorização → soltar a vez. Nada de estado entre rodadas.
//   autorização vigente = JANELA/2 aberta (pts_central_janela 'situacao'), com fim adiante da margem e ESCOPO fechado; as tarefas da
//   rodada são só as do escopo. Janela encerrada ou vencida = a rodada não faz nada, e uma ação já em curso é recusada antes de sair.
//   vez = arrendamento com prazo (portas.vez.tomar(dono, ttl) / soltar(dono)): se a coordenação cair segurando a vez, o prazo vence e a
//   próxima rodada assume; como o laço não guarda estado, assumir é só rodar de novo (recuperação).
// v16 final (parecer D3 db9a5df): G-1 dono ÚNICO por invocação (UUID) e vez exclusiva (nem o mesmo dono toma duas vezes);
// G-2 interruptor ausente ou ilegível = desligado; G-5 o disparador nunca usa a exceção de ordens conhecidas e emite marcado como rotina (joana_disparador).
// deno-lint-ignore-file no-explicit-any
import { randomUUID } from "node:crypto";
import { tique } from "./laco.mjs";

// A Central só aceita as origens painel | joana_mcp | agente (_origem_ok, v5.7 — política, não mexemos): o disparador fala com a Central
// pelo MCP (origem joana_mcp) e se identifica como ROTINA. Na implantação, quem põe 'rotina' é a Edge, a partir da credencial própria do
// disparador (nunca do corpo); aqui o disparador também a põe, para que nenhum caminho dele chegue ao banco sem a marca.
export const ORIGEM_DISPARADOR = "joana_disparador";

export const MARGEM_MIN = 10, TTL_VEZ_S = 300;

export async function autorizacao(portas, opc = {}) {
  const agora = opc.agora ? opc.agora() : new Date();
  const sit = await portas.situacao();
  const ab = sit?.aberta;
  if (!ab) return { vigente: false, motivo: "sem janela aberta: nenhuma autorização vigente" };
  if (!(new Date(ab.fim).getTime() > agora.getTime() + (opc.margemMin ?? MARGEM_MIN) * 60000))
    return { vigente: false, motivo: `a janela ${ab.janela} termina em menos de ${opc.margemMin ?? MARGEM_MIN} min` };
  if (!Array.isArray(ab.escopo) || !ab.escopo.length) return { vigente: false, motivo: `a janela ${ab.janela} não tem escopo fechado: a noite exige escopo` };
  const tarefas = (opc.tarefas ?? ab.escopo).filter((t) => ab.escopo.includes(t));
  return { vigente: true, janela: ab.janela, fim: ab.fim, agentes: ab.agentes, tarefas, situacao: sit };
}

export async function rodada(portas, opc = {}) {
  const dono = `${opc.dono ?? "disparador"}:${randomUUID()}`;   // G-1: nunca dois com o mesmo dono
  let ligado = false;
  try { ligado = typeof portas.interruptor === "function" && (await portas.interruptor()) === true; } catch { ligado = false; }
  if (!ligado) return { executou: false, motivo: "interruptor do disparador desligado ou ausente" };   // G-2: falha fechada
  const a0 = await autorizacao(portas, opc);
  if (!a0.vigente) return { executou: false, motivo: a0.motivo };
  if (!(await portas.vez.tomar(dono, opc.ttlSeg ?? TTL_VEZ_S))) return { executou: false, motivo: "outra coordenação está na vez" };
  try {
    const a = await autorizacao(portas, opc);   // de novo, já com a vez: a janela pode ter fechado entre as duas leituras
    if (!a.vigente) return { executou: false, motivo: a.motivo };
    const recusadas = [];
    const protegida = (nome) => async (...args) => {   // cada ação confere a autorização imediatamente antes de sair
      const v = await autorizacao(portas, opc);
      if (!v.vigente) { recusadas.push({ acao: nome, motivo: v.motivo }); return { recusado: true, motivo: v.motivo }; }
      if (nome === "emitir") {   // G-5: sem exceção de conhecidas; marca de rotina (o banco recusa conhecidas com rotina)
        const o = args[0] ?? {};
        if (Array.isArray(o.conhecidas) && o.conhecidas.length) { recusadas.push({ acao: nome, motivo: "exceção de conhecidas não é automática" }); return { recusado: true, motivo: "exceção de conhecidas não é automática" }; }
        const { conhecidas, ...limpa } = o; void conhecidas;
        return portas.emitir({ ...limpa, rotina: ORIGEM_DISPARADOR });
      }
      return portas[nome](...args);
    };
    const r = await tique({ ...portas, situacao: () => a.situacao, emitir: protegida("emitir"), retomar: protegida("retomar") }, a.tarefas, opc);
    if (r.paraHumano.length && portas.avisar) await portas.avisar(r.paraHumano);
    return { executou: true, janela: a.janela, tarefas: a.tarefas, ...r, recusadas };
  } finally { await portas.vez.soltar(dono); }
}

/** vez em memória (testes e referência do contrato): tomar só se livre ou com o prazo vencido; soltar só pelo dono */
export function vezEmMemoria(relogio = () => Date.now()) {
  let dono = null, ate = 0;
  return {
    tomar: async (d, ttl) => { const t = relogio(); if (dono && ate > t) return false; dono = d; ate = t + ttl * 1000; return true; },   // G-1: exclusiva
    soltar: async (d) => { if (dono === d) { dono = null; ate = 0; } },
    estado: () => ({ dono, ate }),
  };
}
