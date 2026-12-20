// Proteção da ferramenta central_proximo_passo — mcp-estudio v16 (DEV102, PROT-1 e PROT-2 do parecer D5 aec1259; D1, 20/12/2026).
// O cálculo do passo continua sendo o do D4 (autonomia-d4/coordenacao/proximo-passo.mjs, intocado). Este arquivo faz duas coisas:
//   1. INTERRUPTOR: a ferramenta só existe se MCP_CENTRAL_PROXIMO_PASSO = "ligado". Ausente ou qualquer outro valor = desligada: não
//      aparece em tools/list, chamada direta é recusada pelo próprio MCP, e nenhuma porta (histórico, autoria, autenticidade) é consultada.
//   2. PROJEÇÃO POR LISTA FECHADA de toda a saída. Nenhum texto livre vindo do banco, do agente ou das portas sai:
//      - motivo: texto FIXO por etapa, montado só com campos validados (ORD, TSK, sha40, rodada, repo e ramo conferidos);
//      - histórico: só campos tipados; a ENTREGA só sai se repo, ramo e commit passarem no formato e na varredura do D3 (PROT-2);
//      - ordem sugerida: RECONSTRUÍDA dos campos validados e comparada byte a byte com a do D4. Se qualquer dado obrigatório não
//        passa (ramo suspeito, código fora do formato, texto diferente), a sugestão é BLOQUEADA com motivo fixo — nunca se sugere
//        ordem "limpa" com vínculo alterado;
//      - erro: mensagem fixa (o detalhe da exceção não sai nem vai para o log do MCP).
//   sha40, ORD, TSK, repo e ramo legítimos ficam nos campos tipados, conferidos por formato e lista fechada; o limparTexto/varredura do
//   D3 NÃO é aplicado a eles (o detector base64/hex ≥ 24 apagaria sha40 e recusaria "rf-sistemas/solutions-estudio").
// deno-lint-ignore-file no-explicit-any

export const INTERRUPTOR = "MCP_CENTRAL_PROXIMO_PASSO", LIGADO = "ligado";
export const ERRO_FIXO = "central_proximo_passo: não foi possível calcular o passo (o detalhe não sai aqui; veja central_atividade)";
const RE_ORD = /^ORD-\d{8}-[0-9A-Z]{8}$/, RE_TSK = /^TSK-\d{8}-[0-9A-Z]{6}$/, RE_SHA40 = /^[0-9a-f]{40}$/;
const RE_RAMO = /^[A-Za-z0-9][A-Za-z0-9._/-]{0,99}$/;
const RE_FIN = /^[a-z0-9][a-z0-9_-]{0,39}$/;
export const AGENTES = ["dev1-claude", "desenvolvedor-2", "desenvolvedor-3"];
export const ESTADOS = ["pendente", "acionada", "recebida", "em_execucao", "impedida", "concluida", "cancelada", "recusada"];
export const CATEGORIAS = ["pendente_valida", "em_andamento", "duplicada", "impedida", "sem_validade_legado", "vencida", "superada", "encerrada", "controle", "desconhecida"];
export const ACOES = ["emitir", "aguardar", "retomar", "resolver_impedimento", "pedir_decisao", "conferir", "levar_ao_renato"];
export const OPCOES_IMPEDIDA = ["ordem_retomar (se o impedimento foi resolvido)", "pts_pedir_decisao (se depende do Renato)"];
const D1 = "dev1-claude", D3 = "desenvolvedor-3";

const ord = (v: any) => (typeof v === "string" && RE_ORD.test(v) ? v : null);
const um = (v: any, lista: string[]) => (typeof v === "string" && lista.includes(v) ? v : null);
const inteiro = (v: any, max = 99) => (Number.isInteger(v) && v >= 0 && v <= max ? v : null);
/** repositórios que a entrega pode citar: a mesma lista fechada da porta de autoria (V-6) */
export const REPOS = ["rf-sistemas/solutions-estudio", "rf-sistemas/ia-propria-solutions", "rf-sistemas/solutions-tests"];
// ramo: o detector base64/hex do D3 (≥ 24) recusaria ramos legítimos ("claude/d1-mcp-janela-roteamento"), então aqui a conferência é por
// segmento: prefixo de credencial ou de rotina, nome de host (termina em rótulo alfabético depois de ponto), ou sequência alfanumérica ≥ 32
const SEG_CREDENCIAL = /^(?:ghp|gho|ghs|ghu|github_pat|glpat|sbp|sb_secret|sb_publishable|sk|pk|rk|rtn|trg|xox[abprs]|xapp|npm|ya29)[_-]|^(?:AKIA|ASIA)[0-9A-Z]{8}|^eyJ|^AIza/i;
const SEG_HOST = /^[A-Za-z0-9-]+(?:\.[A-Za-z0-9-]+)*\.[A-Za-z][A-Za-z0-9-]*$/, SEG_LONGO = /[A-Za-z0-9]{32,}/;
export function ramoSeguro(ramo: unknown): ramo is string {
  if (typeof ramo !== "string" || !RE_RAMO.test(ramo) || ramo.includes("..") || ramo.includes("//") || ramo.endsWith("/") || ramo.endsWith(".")) return false;
  return ramo.split("/").every((g) => g !== "" && !SEG_CREDENCIAL.test(g) && !SEG_HOST.test(g) && !SEG_LONGO.test(g) && !/^routines?$/i.test(g));
}
/** PROT-2: entrega só passa inteira: repo da lista fechada, ramo seguro e commit sha40 */
export function entregaValida(e: any): { repo: string; ramo: string; commit: string } | null {
  if (!e || typeof e !== "object") return null;
  const { repo, ramo, commit } = e;
  if (typeof repo !== "string" || !REPOS.includes(repo)) return null;
  if (!ramoSeguro(ramo)) return null;
  if (typeof commit !== "string" || !RE_SHA40.test(commit)) return null;
  return { repo, ramo, commit };
}
const curto = (sha: string) => sha.slice(0, 7);

/** motivo FIXO por etapa (só com campos validados); null = etapa desconhecida ou dado obrigatório inválido */
function motivoDe(etapa: string, acao: string, ref: string | null, rodada: number, ent: { repo: string; commit: string } | null): string | null {
  const r = (s: string) => (ref ? s : null);
  switch (etapa) {
    case "historico-incompleto": return "sem o histórico completo da tarefa: não decido sobre ciclo parcial";
    case "1-emitir-d1": return "tarefa sem ordem de execução válida: emitir ao D1";
    case "bloqueada": return r(`ordem ${ref} impedida: o motivo do impedimento não sai aqui (veja central_atividade)`);
    case "2-aguardar-d1": case "4-aguardar-d3":
      return acao === "retomar" ? r(`a ordem ${ref} está pendente e pode ser acionada agora: retomar (não emitir outra)`)
        : r(`${etapa === "2-aguardar-d1" ? "D1" : "D3"} com a ordem ${ref}: aguardar`);
    case "sessao-parada": return r(`a ordem ${ref} foi recebida e não registra fase: sessão possivelmente perdida (cancelar e reemitir é decisão humana)`);
    case "limite": return `limite de rodadas de auditoria atingido (rodada ${rodada}): levar ao Renato`;
    case "entrega-sem-vinculo": return r(`a conclusão de ${ref} não traz a linha ENTREGA com repo, ramo e commit (V-1)`);
    case "conferir-autoria": return ent ? `conferir a autoria de ${ent.repo}@${curto(ent.commit)} antes de encaminhar ao D3 (V-6)` : null;
    case "autoria-nao-verificada": return r(`não foi possível verificar a autoria da entrega de ${ref} (V-6): decisão humana`);
    case "conflito-de-interesse": return r(`a entrega de ${ref} contém commit de autoria do D3: o D3 não audita código próprio; decide o Renato (V-6)`);
    case "3-encaminhar-d3": return r(`D1 concluiu ${ref}: encaminhar ao D3 (rodada ${rodada})`);
    case "parecer-divergente": return r(`o parecer de ${ref} não confere com a entrega auditada (V-3/V-4): decisão humana`);
    case "conferir-autenticidade": return r(`conferir se a conclusão de ${ref} chegou pelo canal direto Ed25519 (V-5)`);
    case "parecer-nao-autenticado": return r(`o parecer de ${ref} não chegou por registro válido do canal direto Ed25519 (V-5)`);
    case "fim-aprovado": return r(`D3 aprovou em ${ref}: a decisão final é do Renato`);
    case "5-devolver-d1": return r(`D3 pediu correção em ${ref}: devolver ao D1`);
    case "parecer-ilegivel": return r(`a conclusão de ${ref} não começa com "PARECER: APROVADO" nem "PARECER: CORRIGIR"`);
    default: return null;
  }
}
/** ordem sugerida reconstruída SÓ de campos validados; precisa ser IGUAL à do D4, senão null (bloqueia) */
function ordemSugerida(p: any, tarefa: string, ref: string | null, ent: ReturnType<typeof entregaValida>): any {
  const o = p?.ordem; if (!o || typeof o !== "object") return null;
  const m = typeof o.texto === "string" ? o.texto.match(/^\[finalidade: ([a-z0-9][a-z0-9_-]{0,39})\] /) : null;
  const fin = m && RE_FIN.test(m[1]) ? m[1] : null;
  let esperado: { para: string; tipo: string; texto: string } | null = null;
  if (p.etapa === "1-emitir-d1" && fin === "execucao") esperado = { para: D1, tipo: "executar", texto: `[finalidade: ${fin}] ` };
  else if (p.etapa === "5-devolver-d1" && fin && /^correcao-\d{1,2}$/.test(fin) && ref) esperado = { para: D1, tipo: "executar", texto: `[finalidade: ${fin}] ` };
  else if (p.etapa === "3-encaminhar-d3" && fin && /^auditoria-\d{1,2}$/.test(fin) && ref && ent)
    esperado = { para: D3, tipo: "auditar", texto: `[finalidade: ${fin}] AUDITAR ENTREGA: repo=${ent.repo} ramo=${ent.ramo} commit=${ent.commit} execucao=${ref} — ` };
  if (!esperado || o.para !== esperado.para || o.tipo !== esperado.tipo || o.tarefa !== tarefa || o.texto !== esperado.texto) return null;
  return { ...esperado, tarefa };
}
function historicoDe(h: any): any[] {
  return (Array.isArray(h) ? h : []).slice(0, 200).map((x: any) => {
    const temEntrega = x?.entrega !== undefined && x?.entrega !== null, ent = temEntrega ? entregaValida(x.entrega) : null;
    return { codigo: ord(x?.codigo), para: um(x?.para, AGENTES), finalidade: typeof x?.finalidade === "string" && RE_FIN.test(x.finalidade) ? x.finalidade : null,
      estado: um(x?.estado, ESTADOS), categoria: um(x?.categoria, CATEGORIAS), parecer: um(x?.parecer, ["APROVADO", "CORRIGIR"]),
      entrega: ent, ...(temEntrega && !ent ? { entrega_recusada: true } : {}) };
  });
}
/** saída projetada da ferramenta (lista fechada). Em dado obrigatório inválido: bloqueio com motivo fixo. */
export function projetarPasso(p: any) {
  const tarefa = typeof p?.tarefa === "string" && RE_TSK.test(p.tarefa) ? p.tarefa : null;
  const historico = historicoDe(p?.historico), ref = ord(p?.referencia), rodada = inteiro(p?.rodada) ?? 0;
  const bloqueio = (porque: string) => ({ tarefa, etapa: "bloqueado-pela-protecao", rodada, acao: "pedir_decisao", referencia: ref,
    motivo: "a sugestão do passo tem dado fora do formato (" + porque + "): nada é sugerido; decisão humana", historico });
  if (!tarefa) return bloqueio("tarefa");
  const acao = um(p?.acao, ACOES); if (!acao) return bloqueio("ação");
  if (p?.referencia != null && !ref) return bloqueio("referência");
  const entTopo = p?.entrega !== undefined ? entregaValida(p.entrega) : null;
  if (p?.entrega !== undefined && !entTopo) return bloqueio("linha ENTREGA");
  const entConf = p?.conferir?.tipo === "autoria" ? entregaValida(p.conferir.entrega) : null;
  if (p?.conferir?.tipo === "autoria" && !entConf) return bloqueio("linha ENTREGA");
  const motivo = motivoDe(String(p?.etapa), acao, ref, rodada, entTopo ?? entConf);
  if (!motivo) return bloqueio("etapa");
  const out: any = { tarefa, etapa: p.etapa, rodada, acao, motivo, referencia: ref, historico };
  if (acao === "emitir") { const o = ordemSugerida(p, tarefa, ref, entTopo); if (!o) return bloqueio("ordem sugerida"); out.ordem = o; if (entTopo) out.entrega = entTopo; }
  if (acao === "retomar") { if (!Number.isInteger(p?.id) || p.id <= 0) return bloqueio("id da retomada"); out.id = p.id; }
  if (p?.etapa === "bloqueada") out.opcoes = OPCOES_IMPEDIDA;
  if (acao === "conferir") {
    if (p?.conferir?.tipo === "autoria") out.conferir = { tipo: "autoria", entrega: entConf };
    else if (p?.conferir?.tipo === "autenticidade" && ord(p.conferir.codigo)) out.conferir = { tipo: "autenticidade", codigo: p.conferir.codigo };
    else return bloqueio("conferência");
  }
  if (acao === "levar_ao_renato") { out.consequencia_automatica = false; out.autenticado = p?.autenticado === true; }
  return out;
}
type Reg = (nome: string, desc: string, schema: Record<string, any>, fn: (a: any) => Promise<unknown>, escrita?: boolean) => void;
/** reg que projeta a saída e troca qualquer erro pela mensagem fixa */
export const regProtegido = (reg: Reg): Reg => (nome, desc, schema, fn, escrita) => reg(nome, desc, schema, async (a: any) => {
  let p: unknown; try { p = await fn(a); } catch { throw new Error(ERRO_FIXO); }
  return projetarPasso(p);
}, escrita);
/** registra central_proximo_passo SÓ com o interruptor ligado; devolve se registrou */
export function registrarPassoProtegido(valor: string | undefined, reg: Reg, registrar: (r: Reg) => void): boolean {
  if (valor !== LIGADO) return false;
  registrar(regProtegido(reg)); return true;
}
