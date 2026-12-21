// mcp-estudio v17 (candidata) · B9 — central_avisos: a Joana LÊ os avisos que pedem gente (alertas da Central e do disparador). D1, 20/12/2026.
// Só leitura (pts_central_avisos, projeção fechada no BANCO: nenhum texto livre do detalhe sai). Aqui a resposta é conferida de novo por
// lista fechada de campos e formatos (defesa em profundidade): o que não passar no formato sai como null.
// deno-lint-ignore-file no-explicit-any
type Reg = (nome: string, desc: string, schema: Record<string, any>, fn: (a: any) => Promise<unknown>, escrita?: boolean) => void;
const RE_ORD = /^ORD-\d{8}-[0-9A-Z]{8}$/, RE_TSK = /^TSK-\d{8}-[0-9A-Z]{6}$/, RE_TIPO = /^[a-z_]{1,40}$/, RE_ETAPA = /^[a-z0-9-]{1,40}$/;
const AGENTES = ["dev1-claude", "desenvolvedor-2", "desenvolvedor-3"], ACOES = ["pedir_decisao", "levar_ao_renato", "resolver_impedimento"];
const RESUMOS = new Set(["ordem pendente há mais de 30 min com o canal do agente desligado", 'ordem acionada sem "recebida" do agente',
  "recado parado na caixa de um agente manual", "ordem impedida: ver a ordem na central_atividade", "política de acionamento de um agente mudou",
  "o disparador precisa de decisão humana", "alerta da Central",
  // D6 (acompanhamento D1–D8)
  "um desenvolvedor começou uma atividade", "um desenvolvedor concluiu uma atividade", "um desenvolvedor ficou impedido", "um desenvolvedor está disponível (vale por 10 min)"]);
const EVENTOS_ACOMP = ["inicio", "conclusao", "impedimento", "disponivel"];
const iso = (v: unknown) => (typeof v === "string" && !Number.isNaN(Date.parse(v)) ? new Date(v).toISOString() : null);
/** projeção fechada da resposta do banco */
export function projetarAvisos(r: any) {
  const n = (v: unknown) => (Number.isInteger(v) && (v as number) >= 0 ? v : null);
  const por: Record<string, number> = {};
  for (const [k, v] of Object.entries(r?.por_tipo ?? {})) if (RE_TIPO.test(k) && Number.isInteger(v)) por[k] = v as number;
  return {
    lido_em: iso(r?.lido_em), desde: iso(r?.desde), limite: n(r?.limite), total: n(r?.total), decisoes_abertas: n(r?.decisoes_abertas), por_tipo: por,
    avisos: (Array.isArray(r?.avisos) ? r.avisos : []).slice(0, 100).map((a: any) => {
      const d = a?.disparador && typeof a.disparador === "object" ? a.disparador : null;
      return { id: n(a?.id), tipo: RE_TIPO.test(a?.tipo ?? "") ? a.tipo : null, em: iso(a?.em), agente: AGENTES.includes(a?.agente) ? a.agente : null,
        ordem: RE_ORD.test(a?.ordem ?? "") ? a.ordem : null, resumo: RESUMOS.has(a?.resumo) ? a.resumo : "alerta da Central",
        ...(d ? { disparador: { tarefa: RE_TSK.test(d.tarefa ?? "") ? d.tarefa : null, acao: ACOES.includes(d.acao) ? d.acao : null,
          etapa: RE_ETAPA.test(d.etapa ?? "") ? d.etapa : null, referencia: RE_ORD.test(d.referencia ?? "") ? d.referencia : null } } : {}),
        ...(a?.acompanhamento && typeof a.acompanhamento === "object" ? { acompanhamento: ((x: any) => ({ dev: /^D[1-8]$/.test(x.dev ?? "") ? x.dev : null,
          evento: EVENTOS_ACOMP.includes(x.evento) ? x.evento : null, ordem: RE_ORD.test(x.ordem ?? "") ? x.ordem : null,
          demanda: /^[A-Za-z0-9._:\/-]{1,40}$/.test(x.demanda ?? "") ? x.demanda : null, commit: /^[0-9a-f]{7,40}$/.test(x.commit ?? "") ? x.commit : null,
          valido_ate: iso(x.valido_ate), gera_ordem: false }))(a.acompanhamento) } : {}) };
    }),
    aviso: "só leitura; o detalhe livre de cada alerta não sai daqui — para agir, use central_atividade / pts_decisoes_pendentes",
  };
}
export function registrarAvisos(reg: Reg, rpc: (fn: string, args: Record<string, unknown>) => Promise<any>, z: any) {
  reg("central_avisos", "Central do Estúdio (só leitura): os AVISOS que pedem gente — alertas da Central (ordem pendente sem canal, acionada sem 'recebida', recado parado, ordem impedida, política alterada) e do disparador (decisão, levar ao Renato, resolver impedimento) — com tipo, hora, agente, código da ordem e, do disparador, tarefa/ação/etapa. Também o total de decisões abertas. Sem texto livre.", {
    desde: z.string().max(40).optional().describe("ISO 8601; padrão: últimas 48 h; no máximo 7 dias"),
    tipo: z.string().regex(/^[a-z_]{1,40}$/).optional().describe("só este tipo (ex.: disparador, pendente_sem_canal)"),
    limite: z.number().int().min(1).max(100).optional().describe("padrão 50"),
  }, async (a: any) => {
    const r = await rpc("pts_central_avisos", { p: { desde: a.desde, tipo: a.tipo, limite: a.limite } });
    if (r?.status >= 400) throw new Error(String(r.erro ?? "recusado").slice(0, 120));
    return projetarAvisos(r);
  });
}
