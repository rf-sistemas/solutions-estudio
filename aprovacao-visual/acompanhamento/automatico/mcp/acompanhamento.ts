// D6 · PROPOSTA para o D1 (não ligada): ferramenta "acompanhamento_resumo" para o MCP da Joana (mcp-estudio-v21).
// Mesma assinatura de reg(nome, desc, schema, fn, escrita) usada por central_avisos (B9) e central_fila (D4). Só LEITURA.
// Para ligar (decisão do D1), dentro de montar() em index.ts:
//   import { registrarAcompanhamento } from "./acompanhamento.ts";
//   registrarAcompanhamento(reg, { painel: (d) => painelProtegido("painel", { dias: d }), resumo: …, demandas: …, sessoes: … }, z, nucleo());
// O núcleo (acompanhamento-core.js, sessoes-manuais.js, automatico/mudancas.js) é o MESMO do painel: copiar os três arquivos para a
// pasta da função e carregar com import (eles se registram em globalThis: AcompanhamentoCore, SessoesManuais, AcompanhamentoMudancas).
// deno-lint-ignore-file no-explicit-any
type Reg = (nome: string, desc: string, schema: Record<string, any>, fn: (a: any) => Promise<unknown>, escrita?: boolean) => void;
export type Fontes = {
  painel: (dias: number) => Promise<any>;          // central("painel", {dias}) já protegido (protegerPainelAtividade)
  resumo?: () => Promise<any>;                     // {agentes, tarefas, decisoes} (registro do PTS)
  demandas?: () => Promise<any[]>;
  classes?: () => Promise<any[]>;
  sessoes?: () => Promise<any[]>;                   // eventos SESSAO-MANUAL/1 (sessoes_manuais_recentes, quando existir)
};
export type Nucleo = { C: any; M: any };
export const DIAS = 7;
const RE_ISO = /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}(:\d{2}(\.\d+)?)?(Z|[+-]\d{2}:?\d{2})$/;

/** lê as fontes reais; cada uma que falhar vira "falha" em fontes (a principal com falha bloqueia os eventos, não o resumo) */
export async function lerEntrada(f: Fontes, agora = new Date().toISOString()) {
  const fontes: any[] = [];
  const tentar = async (nome: string, fn?: () => Promise<any>) => {
    if (!fn) { fontes.push({ nome, situacao: "pendente", detalhe: "não ligada" }); return null; }
    try { const d = await fn(); fontes.push({ nome, situacao: "ok", detalhe: "" }); return d; }
    catch (e: any) { fontes.push({ nome, situacao: "falha", detalhe: String(e?.message ?? e).slice(0, 120) }); return null; }
  };
  const central = await tentar("Central (ordens, fases, alertas, canais)", () => f.painel(DIAS));
  const resumo = await tentar("Registro do PTS (agentes, tarefas, decisões)", f.resumo);
  const classes = await tentar("Classificação das decisões", f.classes);
  const demandas = await tentar("Demandas da Joana", f.demandas);
  const sessoes = await tentar("Sessões manuais (D1/D4)", f.sessoes);
  return { agora, central, resumo, classes, demandas, sessoes: sessoes || [], repositorio: [], fontes };
}

export function registrarAcompanhamento(reg: Reg, f: Fontes, z: any, n: Nucleo) {
  reg("acompanhamento_resumo", "Acompanhamento dos desenvolvedores D1–D8 (só leitura): a situação de cada um (🟢 trabalhando, 🔴 impedido, 🟡 aguardando aprovação ou dependência, 🔵 disponível — só quando uma fonte afirma —, ⚪ sem informação), atividade, início, última atualização, última entrega, motivo, alerta de atividade sem atualização e demandas atribuídas; e, com 'desde', as MUDANÇAS (início, conclusão, impedimento, disponibilidade) depois desse instante, com chave única. Nunca emite ordem; ausência de registro não quer dizer parado nem disponível.", {
    dev: z.string().regex(/^D[1-8]$/).optional().describe("só este desenvolvedor"),
    desde: z.string().max(40).optional().describe("ISO 8601: devolve as mudanças depois disso (use o 'cursor' da resposta anterior)"),
    texto: z.boolean().optional().describe("true = inclui o texto pronto do resumo"),
  }, async (a: any) => {
    const agora = new Date().toISOString();
    const entrada = await lerEntrada(f, agora);
    const painel = n.C.montar(entrada);
    const resumo = n.C.resumoParaJoana(painel);
    const desde = a.desde && RE_ISO.test(a.desde) ? a.desde : null;
    const mud = n.M.detectar(painel, { agora, cursor: desde, recuoMin: 0, origem: "real", janelaMin: desde ? 7 * 24 * 60 : 120 }); // consulta da Joana: estritamente depois do cursor
    const so = (x: any) => !a.dev || x.dev === a.dev;
    return {
      formato: "ACOMPANHAMENTO-CONSULTA/1", lido_em: painel.geradoEm,
      situacoes: resumo.situacoes, alertas: resumo.alertas.filter(so), conflitos: resumo.conflitos,
      desenvolvedores: resumo.desenvolvedores.filter(so),
      mudancas: { estado: mud.estado, motivo: mud.motivo, eventos: mud.eventos.filter(so), cursor: mud.estado === "ok" ? mud.cursor : desde },
      fontes: entrada.fontes, regra: resumo.regra,
      ...(a.texto ? { texto: resumo.texto } : {}),
      aviso: "só leitura; eventos são informativos (geraOrdem=false) — para emitir, use central_fila e a trava de duplicidade",
    };
  });
}
