// O-M1-1 · proteção de dados da leitura `central_atividade` (mcp-estudio v15) — desenvolvimento complementar do D3 (DEV102, 20/12/2026).
// A ferramenta devolvia o `painel` de pts_central SEM projeção: `ordens[].texto` e `ordens[].atividade[].detalhe` são texto livre
// (escrito pela Joana e pelos agentes, inclusive em impedimento e conclusão) e qualquer coluna nova do painel saía direto para o MCP.
// Este módulo é ISOLADO e PURO (só reaproveita os detectores do M-1): projeção por lista fechada do painel, com texto livre filtrado.
// Uso no index.ts: `async (a) => protegerPainelAtividade(await central("painel", { dias: a.dias || 7 }))`.
// deno-lint-ignore-file no-explicit-any
import { AGENTES_CONHECIDOS, RE_ORDEM, RE_TAREFA, REMOVIDO, limparTexto, pareceSensivel } from "./protecao-dados.ts";

export const VERSAO_PROTECAO_ATIVIDADE = "O-M1-1/2 (D3, 20/12/2026, pós-validação D5)";
// listas fechadas = os CHECK do banco (pts_hml_v5_5_central.sql e pts_hml_v5_6_ordens_assinadas.sql @8eb7f9b)
export const FASES: readonly string[] = ["emitida", "acionamento", "acionamento_falhou", "recebida", "sessao_iniciada", "execucao", "impedimento", "conclusao", "retomada", "cancelada"];
export const TIPOS_ORDEM: readonly string[] = ["executar", "revisar", "auditar", "informar", "parar", "credencial", "controle"];
export const ESTADOS_ORDEM: readonly string[] = ["pendente", "acionada", "recebida", "em_execucao", "impedida", "concluida", "cancelada", "recusada"];
export const PRIORIDADES: readonly string[] = ["baixa", "normal", "alta", "maxima"];
export const TIPOS_CANAL: readonly string[] = ["claude_code_api", "github_dispatch", "consulta"];
/** identificador curto (classe, origem, emissor, por): minúsculas, dígitos, ponto, _ e - */
export const RE_IDENT = /^[a-z][a-z0-9._-]{0,39}$/;
/** id de sessão Claude Code (identificador, não credencial): é o que liga a atividade à transcrição auditável */
export const RE_SESSAO = /^(?:cse|session)_[0-9A-Za-z]{10,40}$/;
/** P-3 (D5 S-2): contrato de sessão das rotinas (acionamento/d3-rotina.md @1e8b761: "8 a 80 de [A-Za-z0-9_.:-]").
 *  Todo valor DENTRO do contrato ganha `sessao_resumo` (correlação sem exposição); o valor bruto só sai se for id de sessão Claude. */
export const RE_SESSAO_CONTRATO = /^[A-Za-z0-9_.:-]{8,80}$/;
export const RE_SESSAO_RESUMO = /^[0-9a-f]{32}$/;
export const LIMITES = { ordens: 200, atividade_por_ordem: 100, canais: 20, texto: 300, detalhe: 500 };

const num = (v: unknown) => (typeof v === "number" && Number.isFinite(v) ? v : null);
const inteiro = (v: unknown) => (typeof v === "number" && Number.isInteger(v) && v >= 0 ? v : null);
const objeto = (v: unknown): v is Record<string, any> => !!v && typeof v === "object" && !Array.isArray(v);
const daLista = (l: readonly string[], v: unknown) => (typeof v === "string" && l.includes(v) ? v : null);
const casa = (re: RegExp, v: unknown) => (typeof v === "string" && re.test(v) ? v : null);
const ident = (v: unknown) => (typeof v === "string" && RE_IDENT.test(v) && !pareceSensivel(v) ? v : null);
const agente = (v: unknown) => (typeof v === "string" && AGENTES_CONHECIDOS.includes(v) ? v : v == null ? null : "outro");
/** datas do banco chegam como "2026-12-20T09:30:00.123456+00:00" (PostgREST): normaliza para ISO UTC em segundos */
const RE_DATA = /^\d{4}-\d{2}-\d{2}[T ]\d{2}:\d{2}:\d{2}(?:\.\d{1,9})?(?:Z|[+-]\d{2}(?::?\d{2})?)$/;
export function dataSegura(v: unknown): string | null {
  if (typeof v !== "string" || !RE_DATA.test(v)) return null;
  const t = Date.parse(v.replace(" ", "T").replace(/([+-]\d{2})(\d{2})$/, "$1:$2").replace(/([+-]\d{2})$/, "$1:00"));
  return Number.isNaN(t) ? null : new Date(t).toISOString().replace(/\.\d+Z$/, "Z");
}

// ---- P-3: resumo da sessão = sha256("sessao:" + id) em hex, 32 primeiros (o MESMO `resumoSessao` do canal direto, lib/mensagem.mjs),
// em SHA-256 síncrono e puro (a projeção continua síncrona, sem mudar a API usada pelo index.ts e pelos testes do D5).
const K256 = new Uint32Array([0x428a2f98, 0x71374491, 0xb5c0fbcf, 0xe9b5dba5, 0x3956c25b, 0x59f111f1, 0x923f82a4, 0xab1c5ed5, 0xd807aa98, 0x12835b01, 0x243185be, 0x550c7dc3,
  0x72be5d74, 0x80deb1fe, 0x9bdc06a7, 0xc19bf174, 0xe49b69c1, 0xefbe4786, 0x0fc19dc6, 0x240ca1cc, 0x2de92c6f, 0x4a7484aa, 0x5cb0a9dc, 0x76f988da, 0x983e5152, 0xa831c66d,
  0xb00327c8, 0xbf597fc7, 0xc6e00bf3, 0xd5a79147, 0x06ca6351, 0x14292967, 0x27b70a85, 0x2e1b2138, 0x4d2c6dfc, 0x53380d13, 0x650a7354, 0x766a0abb, 0x81c2c92e, 0x92722c85,
  0xa2bfe8a1, 0xa81a664b, 0xc24b8b70, 0xc76c51a3, 0xd192e819, 0xd6990624, 0xf40e3585, 0x106aa070, 0x19a4c116, 0x1e376c08, 0x2748774c, 0x34b0bcb5, 0x391c0cb3, 0x4ed8aa4a,
  0x5b9cca4f, 0x682e6ff3, 0x748f82ee, 0x78a5636f, 0x84c87814, 0x8cc70208, 0x90befffa, 0xa4506ceb, 0xbef9a3f7, 0xc67178f2]);
export function sha256hexSincrono(texto: string): string {
  const m = new TextEncoder().encode(texto), L = m.length, n = (((L + 8) >> 6) + 1) << 6, b = new Uint8Array(n); b.set(m); b[L] = 0x80;
  const dv = new DataView(b.buffer); dv.setUint32(n - 4, (L * 8) >>> 0); dv.setUint32(n - 8, Math.floor(L / 0x20000000));
  const H = new Uint32Array([0x6a09e667, 0xbb67ae85, 0x3c6ef372, 0xa54ff53a, 0x510e527f, 0x9b05688c, 0x1f83d9ab, 0x5be0cd19]), W = new Uint32Array(64);
  const r = (x: number, k: number) => (x >>> k) | (x << (32 - k));
  for (let o = 0; o < n; o += 64) {
    for (let i = 0; i < 16; i++) W[i] = dv.getUint32(o + i * 4);
    for (let i = 16; i < 64; i++) W[i] = (W[i - 16] + (r(W[i - 15], 7) ^ r(W[i - 15], 18) ^ (W[i - 15] >>> 3)) + W[i - 7] + (r(W[i - 2], 17) ^ r(W[i - 2], 19) ^ (W[i - 2] >>> 10))) >>> 0;
    let [a, bb, c, d, e, f, g, h] = H;
    for (let i = 0; i < 64; i++) {
      const t1 = (h + (r(e, 6) ^ r(e, 11) ^ r(e, 25)) + ((e & f) ^ (~e & g)) + K256[i] + W[i]) >>> 0, t2 = ((r(a, 2) ^ r(a, 13) ^ r(a, 22)) + ((a & bb) ^ (a & c) ^ (bb & c))) >>> 0;
      h = g; g = f; f = e; e = (d + t1) >>> 0; d = c; c = bb; bb = a; a = (t1 + t2) >>> 0;
    }
    H[0] += a; H[1] += bb; H[2] += c; H[3] += d; H[4] += e; H[5] += f; H[6] += g; H[7] += h;
  }
  return [...H].map((x) => x.toString(16).padStart(8, "0")).join("");
}
export const resumoSessao = (id: string) => sha256hexSincrono("sessao:" + id).slice(0, 32);

function projetarAtividade(a: any) {
  if (!objeto(a)) return null;
  const noContrato = typeof a.sessao === "string" && RE_SESSAO_CONTRATO.test(a.sessao);
  return { fase: daLista(FASES, a.fase), detalhe: limparTexto(a.detalhe, LIMITES.detalhe), sessao: casa(RE_SESSAO, a.sessao),
    sessao_resumo: noContrato ? resumoSessao(a.sessao) : null, por: ident(a.por), em: dataSegura(a.em) };
}
/** P-5 (D5 L-2/L-3): só objetos contam como atividade; acima do limite ficam as mais recentes E a fase `emitida` (quem assinou). */
function limitarAtividade(atv: unknown[]) {
  const validas = atv.filter(objeto), invalidas = atv.length - validas.length, lim = LIMITES.atividade_por_ordem;
  if (validas.length <= lim) return { lista: validas, omitida: 0, invalidas };
  const iEmitida = validas.findIndex((x: any) => x.fase === "emitida");
  const lista = iEmitida >= 0 && iEmitida < validas.length - lim ? [validas[iEmitida], ...validas.slice(-(lim - 1))] : validas.slice(-lim);
  return { lista, omitida: validas.length - lista.length, invalidas };
}
function projetarOrdem(o: any) {
  if (!objeto(o)) return null;
  const atv = limitarAtividade(Array.isArray(o.atividade) ? o.atividade : []);
  return {
    id: inteiro(o.id), codigo: casa(RE_ORDEM, o.codigo), para: agente(o.para), tarefa: casa(RE_TAREFA, o.tarefa),
    tipo: daLista(TIPOS_ORDEM, o.tipo), classe: ident(o.classe), referencia: casa(RE_ORDEM, o.referencia), emissor_ord: ident(o.emissor_ord),
    texto: limparTexto(o.texto, LIMITES.texto), prioridade: daLista(PRIORIDADES, o.prioridade), origem: ident(o.origem), estado: daLista(ESTADOS_ORDEM, o.estado),
    criada_em: dataSegura(o.criada_em), atualizada_em: dataSegura(o.atualizada_em), expira_em: dataSegura(o.expira_em),
    // a atividade mais RECENTE é a que importa: se passar do limite, ficam as últimas
    atividade: atv.lista.map(projetarAtividade),
    atividade_omitida: atv.omitida, atividade_invalida: atv.invalidas,
  };
}
function projetarCanal(c: any) {
  if (!objeto(c)) return null;
  const ag = typeof c.agente === "string" && AGENTES_CONHECIDOS.includes(c.agente) ? c.agente : null;
  if (!ag) return null;   // canal de agente desconhecido não aparece (o nome seria texto livre)
  return { agente: ag, tipo: daLista(TIPOS_CANAL, c.tipo), emissor: ident(c.emissor), ativo: c.ativo === true,
    limite_dia: num(c.limite_dia), intervalo_min: num(c.intervalo_min), acionamentos_24h: num(c.acionamentos_24h) };
}

/** Varre só os VALORES de texto; `sessao` vale pelo formato próprio (id de sessão), não pelos detectores. */
export function varreduraAtividade(v: unknown, caminho = "$", achados: string[] = []): string[] {
  if (typeof v === "string") {
    const ehSessao = caminho.endsWith(".sessao"), ehResumo = caminho.endsWith(".sessao_resumo");
    if (ehSessao ? !RE_SESSAO.test(v) : ehResumo ? !RE_SESSAO_RESUMO.test(v) : pareceSensivel(v)) achados.push(caminho);
  } else if (Array.isArray(v)) v.forEach((x, i) => varreduraAtividade(x, `${caminho}[${i}]`, achados));
  else if (objeto(v)) for (const [k, x] of Object.entries(v)) varreduraAtividade(x, `${caminho}.${k}`, achados);
  return achados;
}

/** Ponto de entrada: projeção por lista fechada de `pts_central('painel')`. */
export function protegerPainelAtividade(painel: unknown) {
  const p: any = objeto(painel) ? painel : {};
  const ordens = Array.isArray(p.ordens) ? p.ordens : [], canais = Array.isArray(p.canais) ? p.canais : [];
  // P-5 (D5 L-1/L-3): o que não aparece é CONTADO. O painel vem por id DESC: ficam as ordens mais recentes.
  const ordensObj = ordens.filter(objeto), canaisVal = canais.map(projetarCanal).filter(Boolean);
  const saida = {
    ordens: ordensObj.slice(0, LIMITES.ordens).map(projetarOrdem),
    canais: canaisVal.slice(0, LIMITES.canais),
    omitidos: { ordens_alem_do_limite: Math.max(0, ordensObj.length - LIMITES.ordens), ordens_invalidas: ordens.length - ordensObj.length,
      canais_alem_do_limite: Math.max(0, canaisVal.length - LIMITES.canais), canais_descartados: canais.length - canaisVal.length },
    protecao_dados: { regra: VERSAO_PROTECAO_ATIVIDADE, campos: "lista fechada; texto e detalhe filtrados (" + REMOVIDO + " marca o trecho retirado)" },
  };
  const achados = varreduraAtividade(saida);
  if (achados.length) return { retida: true, protecao_dados: { regra: VERSAO_PROTECAO_ATIVIDADE, motivo: "leitura retida: um valor de saída ainda parecia URL, segredo ou código longo", caminhos: achados.slice(0, 10) } };
  return saida;
}
