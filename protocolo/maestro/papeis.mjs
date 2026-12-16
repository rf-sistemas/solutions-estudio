// MAESTRO/1 · etapa 2: configuração de papéis (papeis-maestro-1.json) → contexto do conferirEvento.
// Fail-closed: configuração incoerente LANÇA (nada é conferido com papéis errados).
//  P1 agente desconhecido não entra;           P2 revisor ativo e nunca executor (R-PTS-02/09);
//  P3 D2 (desenvolvedor-2) só ativo com autorização do Renato registrada (nota da PTS + ordem assinada) — sem isso, fica fora;
//  P4 executor ativo;                          P5 autoridades de impedimento só da coordenação;
//  P6 repositório só rf-sistemas/solutions-estudio (homologação desta rotina; outro repositório exige nova autorização).
export const AGENTES_CONHECIDOS = Object.freeze(["dev1-claude", "desenvolvedor-2", "desenvolvedor-3", "joana", "central", "renato"]);
const REPOS_PERMITIDOS = new Set(["rf-sistemas/solutions-estudio"]);
const RE_ORDEM = /^ORD-[0-9]{8}-[0-9A-Z]{8}$/;

export function carregarPapeis(cfg) {
  if (!cfg || cfg.versao !== "PAPEIS-MAESTRO/1") throw new Error("P0: configuração de papéis em versão desconhecida");
  const ag = cfg.agentes || {};
  for (const n of Object.keys(ag)) if (!AGENTES_CONHECIDOS.includes(n)) throw new Error("P1: agente desconhecido: " + n);
  const ativo = (n) => ag[n]?.ativo === true;
  const d2 = ag["desenvolvedor-2"];
  if (d2?.ativo === true) {
    const a = d2.autorizacao;
    if (!a || a.por !== "renato" || !Number.isInteger(a.nota) || !RE_ORDEM.test(String(a.ordem || "")))
      throw new Error("P3: D2 ativo exige autorização do Renato (nota da PTS e ordem assinada)");
  }
  if (!ativo(cfg.revisor)) throw new Error("P2: revisor precisa estar ativo");
  if ((cfg.executores || []).includes(cfg.revisor)) throw new Error("P2: revisor não pode ser executor (R-PTS-02/R-PTS-09)");
  for (const x of cfg.executores || []) if (!ativo(x)) throw new Error("P4: executor inativo: " + x);
  for (const x of cfg.autoridades_impedimento || []) if (!(cfg.coordenacao || []).includes(x)) throw new Error("P5: autoridade de impedimento fora da coordenação: " + x);
  for (const r of cfg.repositorios || []) if (!REPOS_PERMITIDOS.has(r)) throw new Error("P6: repositório não autorizado: " + r);
  return Object.freeze({
    papeis: { revisor: cfg.revisor },
    destinosAtivos: AGENTES_CONHECIDOS.filter(ativo),
    autoridadesImpedimento: [...(cfg.autoridades_impedimento || [])],
    repositorios: [...(cfg.repositorios || [])],
  });
}
