// MAESTRO/1 · etapa 2: configuração de papéis (papeis-maestro-1.json) → contexto do conferirEvento.
// Fail-closed: configuração incoerente LANÇA (nada é conferido com papéis errados).
//  P1 agente desconhecido não entra;           P2 revisor ativo e nunca executor (R-PTS-02/09);
//  P3 D2 (desenvolvedor-2) só ativo com autorização do Renato registrada (nota da PTS + ordem assinada) — sem isso, fica fora;
//  P4 executor ativo;                          P5 autoridades de impedimento só da coordenação;
//  P6 repositório só rf-sistemas/solutions-estudio (homologação desta rotina; outro repositório exige nova autorização).
//  P7 (M8 do D2, spec IAP 3765669 A2.2): repositório POR EXECUTOR, opcional (`repositorios_por_executor`). Cada executor só pode ter
//     os repositórios da tabela fixa abaixo: D1 → só solutions-estudio; D2 → só ia-propria-solutions. A chave tem de ser executor
//     (logo ativo: P4; o D2 ativo exige a assinatura do P3, que cobre esta tabela pelo config_sha256). O contexto de cada ordem
//     (contextoDaOrdem) usa a lista do executor DAQUELA ordem: o D1 não entrega no repositório da IAP e o D2 não entrega no Estúdio.
//     Sem a tabela, vale a lista global de hoje (compatível). Com a tabela, a lista global LANÇA ao ser lida (M8-1, falha fechada). Nada muda no maestro-core.mjs (o D2 fixa o hash dele).
//
// E2-06 (nota 139, ORD-20261216-NWVPCRKW): P3 deixou de conferir só o FORMATO. Para o D2 ficar ativo a autorização precisa de
// ASSINATURA Ed25519 do Renato (chave publicada, ativa e não revogada) sobre o canônico de
//   { versao: "AUTORIZA-D2/1", agente: "desenvolvedor-2", nota, ordem, emitida_em, config_sha256 }
// em que config_sha256 = sha256 do canônico da configuração INTEIRA sem o campo autorizacao do D2. Editar o JSON (ligar o D2,
// trocar revisor, executores, repositórios…) depois da assinatura invalida a autorização ⇒ lança. Sem chaves ⇒ lança.
import crypto from "node:crypto";
import { canon, sha256hex, impressaoDe, instanteMs } from "./maestro-core.mjs";

export const VERSAO_AUTORIZA_D2 = "AUTORIZA-D2/1";
/** sha256 da configuração sem a autorização do D2 (o que o Renato assina) */
export function shaConfigSemAutorizacao(cfg) {
  const c = structuredClone(cfg);
  if (c?.agentes?.["desenvolvedor-2"]) delete c.agentes["desenvolvedor-2"].autorizacao;
  return sha256hex(canon(c));
}
/** texto que o Renato assina para ligar o D2 */
export const textoAutorizacaoD2 = (cfg, a) => canon({ versao: VERSAO_AUTORIZA_D2, agente: "desenvolvedor-2", nota: a.nota, ordem: a.ordem, emitida_em: a.emitida_em, config_sha256: shaConfigSemAutorizacao(cfg) });

function conferirAutorizacaoD2(cfg, a, { chaves, agora }) {
  const k = chaves?.[a.identidade];
  if (!k || k.agente !== "renato" || k.ativa !== true) return "chave do Renato ausente ou inativa";
  if (!Number.isFinite(agora)) return "relógio inválido (fail-closed)";
  if (k.revogada_em != null && !(Number.isFinite(instanteMs(k.revogada_em)) && agora < instanteMs(k.revogada_em))) return "chave do Renato revogada";
  const em = instanteMs(a.emitida_em);
  if (!Number.isFinite(em) || em > agora + 60_000) return "emitida_em inválido ou no futuro";
  if (impressaoDe(k.assinatura_ed25519) !== k.impressao) return "impressão da chave não confere";
  let ok = false;
  try { ok = crypto.verify(null, Buffer.from(textoAutorizacaoD2(cfg, a)), k.assinatura_ed25519, Buffer.from(String(a.assinatura || ""), "base64url")); } catch { ok = false; }
  return ok ? null : "assinatura do Renato não confere (configuração editada depois da autorização?)";
}
export const AGENTES_CONHECIDOS = Object.freeze(["dev1-claude", "desenvolvedor-2", "desenvolvedor-3", "joana", "central", "renato"]);
const REPOS_PERMITIDOS = new Set(["rf-sistemas/solutions-estudio"]);
export const REPOS_POR_EXECUTOR_PERMITIDOS = Object.freeze({
  "dev1-claude": Object.freeze(["rf-sistemas/solutions-estudio"]),
  "desenvolvedor-2": Object.freeze(["rf-sistemas/ia-propria-solutions"]),
});
const RE_ORDEM = /^ORD-[0-9]{8}-[0-9A-Z]{8}$/;

export function carregarPapeis(cfg, { chaves = null, agora = Date.now() } = {}) {
  if (!cfg || cfg.versao !== "PAPEIS-MAESTRO/1") throw new Error("P0: configuração de papéis em versão desconhecida");
  const ag = cfg.agentes || {};
  for (const n of Object.keys(ag)) if (!AGENTES_CONHECIDOS.includes(n)) throw new Error("P1: agente desconhecido: " + n);
  const ativo = (n) => ag[n]?.ativo === true;
  const d2 = ag["desenvolvedor-2"];
  if (d2?.ativo === true) {
    const a = d2.autorizacao;
    if (!a || a.por !== "renato" || !Number.isInteger(a.nota) || !RE_ORDEM.test(String(a.ordem || "")))
      throw new Error("P3: D2 ativo exige autorização do Renato (nota da PTS e ordem assinada)");
    const m = conferirAutorizacaoD2(cfg, a, { chaves, agora });
    if (m) throw new Error("P3: autorização do D2 não confere — " + m);
  }
  if (!ativo(cfg.revisor)) throw new Error("P2: revisor precisa estar ativo");
  if ((cfg.executores || []).includes(cfg.revisor)) throw new Error("P2: revisor não pode ser executor (R-PTS-02/R-PTS-09)");
  for (const x of cfg.executores || []) if (!ativo(x)) throw new Error("P4: executor inativo: " + x);
  for (const x of cfg.autoridades_impedimento || []) if (!(cfg.coordenacao || []).includes(x)) throw new Error("P5: autoridade de impedimento fora da coordenação: " + x);
  for (const r of cfg.repositorios || []) if (!REPOS_PERMITIDOS.has(r)) throw new Error("P6: repositório não autorizado: " + r);
  const porExec = cfg.repositorios_por_executor;
  if (porExec != null) {
    if (typeof porExec !== "object" || Array.isArray(porExec)) throw new Error("P7: repositorios_por_executor fora do formato");
    for (const [x, lista] of Object.entries(porExec)) {
      if (!(cfg.executores || []).includes(x)) throw new Error("P7: repositórios para quem não é executor: " + x);
      const ok = REPOS_POR_EXECUTOR_PERMITIDOS[x];
      if (!ok || !Array.isArray(lista) || !lista.length) throw new Error("P7: lista de repositórios inválida para " + x);
      for (const r of lista) if (!ok.includes(r)) throw new Error("P7: repositório " + r + " não permitido para " + x);
    }
    for (const x of cfg.executores || []) if (!porExec[x]) throw new Error("P7: executor sem repositório na tabela: " + x);
  }
  const base = {
    papeis: { revisor: cfg.revisor },
    destinosAtivos: AGENTES_CONHECIDOS.filter(ativo),
    autoridadesImpedimento: [...(cfg.autoridades_impedimento || [])],
    repositorios: [...(cfg.repositorios || [])],
  };
  /** repositórios do executor (P7) ou, sem tabela, a lista global */
  const repositoriosPara = (executor) => porExec ? [...(porExec[executor] || [])] : [...base.repositorios];
  /** contexto do conferirEvento para UMA ordem: M8 com os repositórios do executor daquela ordem */
  const contextoDaOrdem = (ordem) => ({ ...base, repositorios: repositoriosPara(ordem?.para) });
  const r = { ...base, repositoriosPara, contextoDaOrdem };
  // M8-1 (parecer D3 a0a3dac): com a tabela, NÃO existe lista global — ler `repositorios` do objeto (ou espalhá-lo num contexto)
  // LANÇA. Só contextoDaOrdem(ordem) monta o M8. Falha fechada: o padrão antigo de montagem não aceita mais o D2 no Estúdio.
  if (porExec) Object.defineProperty(r, "repositorios", { enumerable: true, get() {
    throw new Error("P7: com repositorios_por_executor não há lista global — use contextoDaOrdem(ordem)"); } });
  return Object.freeze(r);
}
