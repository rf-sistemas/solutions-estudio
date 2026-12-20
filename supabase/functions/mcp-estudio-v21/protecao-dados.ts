// M-1 · proteção de dados da leitura `central_janela` (mcp-estudio v15) — desenvolvimento complementar do D3 (nota 377).
// Módulo ISOLADO e PURO: não importa nada, não faz rede nem banco. Recebe a saída de `resumoJanela` (janela-leitura.ts @8eb7f9b)
// e devolve uma PROJEÇÃO por lista fechada: cada campo da saída é reconstruído a partir de um formato conhecido; o que não cabe
// no formato vira null, {} ou é descartado. Nada de texto livre de entrada chega à saída sem passar por `limparTexto`, e o
// `detalhe` é regenerado só com números (nenhum texto de entrada).
//
// Os seis caminhos do parecer D3 8eb7f9b (M-1) e a regra aplicada a cada um:
//   1. agentes[x].detalhe              → texto FIXO por motivo, montado só com números já validados        (correção d)
//   2. agentes[x].motivo_bloqueio      → limparTexto (sem URL, trecho de segredo, base64/hex ≥ 24, e-mail) (correção d)
//   3. janela.escopo (e agentes[x].escopo) → só `^TSK-\d{8}-[0-9A-Z]{6}$`                                  (correção a)
//   4. ultimas_janelas[].agentes       → só { agente conhecido: inteiro 0..1000 }                         (correção b)
//   5. ultimas_janelas[].escopo        → só `^TSK-\d{8}-[0-9A-Z]{6}$`                                      (correção a)
//   6. ultimas_janelas[].motivo        → lista FECHADA de motivos de encerramento + texto fixo            (correção c)
// Caminhos adicionais encontrados ao desenvolver (não estavam na lista do parecer; ver LEIA-ME):
//   7. chaves dos mapas (janela.agentes, janela.teto24, agentes{}) → só agentes conhecidos
//   8. janela.codigo / ultimas_janelas[].codigo → só `ORD-AAAAMMDD-XXXXXXXX`; janela.versao → só `JANELA/n`
//   9. agentes[x].motivo               → lista fechada do banco (_central_saldo) ou "outro"
// Por último, `varreduraFinal` percorre todos os VALORES de texto da saída; se algum ainda parecer URL/segredo/base64,
// a leitura inteira é retida (resposta mínima sem dados). É a rede de segurança, não o filtro principal.
// deno-lint-ignore-file no-explicit-any no-control-regex

export const VERSAO_PROTECAO = "M-1/1 (D3, 20/12/2026)";
export const AGENTES_CONHECIDOS: readonly string[] = ["dev1-claude", "desenvolvedor-2", "desenvolvedor-3"];
/** valores de `motivo` que o banco devolve em pts_hml._central_saldo e no `avaliar` (escopo) */
export const MOTIVOS_SALDO: readonly string[] = ["bloqueado", "teto_24h", "orcamento", "sem_janela", "janela", "escopo", "politica"];
/** motivos de encerramento de janela (janela_fechar): código → texto fixo exibido */
export const MOTIVOS_FIM: Readonly<Record<string, string>> = {
  prazo: "fim do prazo assinado",
  concluida_quantidade: "trabalho da janela concluído (quantidade usada e nada em andamento)",
  concluida_teto: "trabalho da janela concluído (teto atingido e nada em andamento)",
  bloqueio_politica: "agente bloqueado ou sem política válida",
  manual: "encerrada manualmente pelo titular (texto livre não exibido)",
};
/** P-2 (D5 C-3/E-1): estados ABERTOS de uma ordem = os estados reais da tabela (pts_hml_v5_5_central.sql:36) que ainda não terminaram.
 *  Inclui recebida e em_execucao (a operação `minhas` do banco já os trata como abertos); `emitida` é FASE, não estado. */
export const ESTADOS_ORDEM_ABERTA: readonly string[] = ["pendente", "acionada", "recebida", "em_execucao", "impedida"];
/** P-4 (D5 C-1): contrato proposto para o motivo da elegibilidade do M-2 (ver CONTRATO-M2-ELEGIBILIDADE.md). */
export const MOTIVOS_ELEGIBILIDADE: readonly string[] = ["intervalo", "teto_24h", "janela", "nova_janela", "sem_janela", "validade", "bloqueado", "orcamento", "politica", "duplicata"];
/** motivos em que não há hora conhecida para voltar a emitir: proximo_elegivel_em = null */
export const MOTIVOS_SEM_HORA: readonly string[] = ["nova_janela", "sem_janela", "janela", "validade", "bloqueado", "orcamento", "politica", "duplicata"];
export const FONTE = "banco da Central (pts_central_janela situacao + pts_central painel); quem decide o acionamento é o banco, esta leitura não autoriza nada";
export const OBS_SEM_ACIONAMENTO = "nenhum acionamento na atividade lida (últimos dias): sem espera conhecida";
export const NATUREZA_CUSTO = "estimativa da política (não é custo real)";
export const REMOVIDO = "[removido]";

export const RE_TAREFA = /^TSK-\d{8}-[0-9A-Z]{6}$/;
export const RE_ORDEM = /^ORD-\d{8}-[0-9A-Z]{8}$/;   // o mesmo formato que o index.ts aceita em ordem_retomar/ordem_cancelar
export const RE_VERSAO_JANELA = /^JANELA\/\d{1,2}$/;
const RE_ISO = /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}Z$/;
const MAX_ENTRADA = 2000;   // corta antes de aplicar as expressões (evita custo quadrático com texto enorme)

// ---- detectores (usados por limparTexto e pela varreduraFinal) ----
const RE_ID_SESSAO_SOLTO = /(?<![A-Za-z0-9+/=_-])(?:cse|session)_[0-9A-Za-z]{10,40}(?![A-Za-z0-9+/=_-])/g;
const INVISIVEIS = /[\u0000-\u001f\u007f-\u009f\u00ad\u200b-\u200f\u2028-\u202e\u2060-\u206f\ufeff]/g;
const DETECTORES: { nome: string; re: RegExp }[] = [
  { nome: "url", re: /\b[a-z][a-z0-9+.-]{1,20}:\/\/\S*/gi },
  { nome: "www", re: /\bwww\.\S+/gi },
  { nome: "email", re: /[^\s@]+@[^\s@]+\.[^\s@]+/g },
  { nome: "host", re: /\b(?:[a-z0-9-]+\.)+(?:co|com|io|net|org|br|app|dev|cloud|ai|so|sh|xyz|me|in|run|site|link|pt|gov|edu|local|internal|lan|corp|test)\b\S*/gi },
  { nome: "localhost", re: /\blocalhost\b\S*/gi },   // D5 FN-1: host interno sem domínio
  // D1-R1 (revisão do D1 sobre 6d6b6d6): host com CAMINHO em domínio fora da lista acima ("isca.invalido/caminho") — o "/" logo depois
  // do nome com ponto é o que distingue endereço de texto comum; caminho de arquivo do repositório ("mcp-estudio-v21/index.ts") não tem ponto antes da "/", e extensão de arquivo
  // antes da "/" ("index.ts/linha") não é domínio.
  { nome: "host_caminho", re: /(?<![\w@\/.-])(?:[a-z0-9-]+\.)+(?!(?:ts|mts|js|mjs|sql|json|html|txt|py|yml|yaml|toml|lock)\/)[a-z][a-z0-9-]{1,62}(?::\d{1,5})?\/\S*/gi },
  // D1-R1: identificador de rotina do /fire (rtn_…, trg_…) e o trecho "routines/…" da URL, mesmo soltos no texto
  { nome: "rotina", re: /(?<![A-Za-z0-9])(?:rtn|trg)_[0-9A-Za-z_-]{3,}\S*|\broutines?\/\S*/gi },
  { nome: "ipv6", re: /(?:\[[0-9a-f:.]*::?[0-9a-f:.]*\]|(?<![\w:])(?:[0-9a-f]{1,4}:)*[0-9a-f]{0,4}::(?:[0-9a-f]{1,4}:?)*)\S*/gi },   // D5 FN-1: exige "::" (hora nunca tem)
  { nome: "ip", re: /\b\d{1,3}(?:\.\d{1,3}){3}\b\S*/g },
  // D5 FP-1/FN-1: o termo só vale no INÍCIO de palavra (ou depois de _ - . etc.), então "resenha"/"desenha"/"keyboard" ficam;
  // termos em português (chave, segredo, credencial, cofre) e pat/basic entram.
  { nome: "segredo", re: /(?:\S*[^a-zà-öø-ÿ\s]|(?<!\S))(?:token|api[_-]?key|key|secret|senha|password|passwd|bearer|authorization|cookie|jwt|segredo|credencia(?:l|is)|cofre|pat|basic|pwd)s?(?![a-zà-öø-ÿ])\S*(?:\s+(?:privad[ao]s?|secret[ao]s?|de\s+acesso|da\s+api|api))?(?:(?:\s*[:=]\s*|\s+)(?:bearer|basic|token)\b)?(?:\s*[:=]\s*|\s+)?\S*/gi },
  { nome: "segredo_camel", re: /\S*[a-z0-9](?:Token|Key|Secret|Senha|Password|Chave|Segredo)s?\b\S*(?:(?:\s*[:=]\s*|\s+)\S*)?/g },   // apiKey, secretKey
  // D3 (P-1, avaliação da proposta do D5): "chave" é palavra comum na operação ("chave ativa", "chave_id d3ea", "registrar chave nova").
  // Só sai com atribuição ("chave: X", "chave_privada=X"), com qualificador ("chave privada X", "chave de acesso X") ou como
  // nome de variável em maiúsculas ("MINHA_CHAVE X"). Assim "chave ativa diferente do pino" (motivo real do passo 0) fica legível.
  { nome: "segredo_chave", re: /(?:\S*[^a-zà-öø-ÿ\s]|(?<!\S))chaves?(?![a-zà-öø-ÿ])\S*?(?:\s*[:=]\s*\S*|[_\s-]+(?:privad[ao]s?|secret[ao]s?|de\s+acesso|da\s+api|api)\b(?:\s*[:=]\s*|\s+)?\S*)/gi },
  { nome: "segredo_var", re: /\b[A-Z0-9_]*CHAVE[A-Z0-9_]*\b(?:\s*[:=]\s*|\s+)\S*/g },
  { nome: "pem", re: /-{3,}\s*(?:BEGIN|END)\b.*|\b(?:PRIVATE|PUBLIC)\s+KEY\b\S*(?:\s+\S+)?/g },   // cabeçalho PEM: o resto do texto é material da chave
  { nome: "ssh", re: /\b(?:ssh-(?:rsa|ed25519|dss)|ecdsa-sha2-\S+)\s+\S*/g },
  { nome: "aws", re: /\b(?:AKIA|ASIA)[0-9A-Z]{12,}/g },
  { nome: "prefixo", re: /\b(?:sk|pk|rk|ghp|gho|ghs|ghu|github_pat|glpat|xox[abprs]|xapp|eyJ|sbp|sb_secret|sb_publishable|npm|AIza|ya29)[-_A-Za-z0-9.]{6,}/g },
  { nome: "base64_hex", re: /[A-Za-z0-9+/=_-]{24,}/g },
];

/** Normaliza (NFKC, invisíveis viram espaço) e tira URL, host, e-mail, trecho de segredo e base64/hex ≥ 24. */
export function limparTexto(v: unknown, n = 200): string | null {
  if (typeof v !== "string") return null;
  let t = v.slice(0, MAX_ENTRADA).normalize("NFKC").replace(INVISIVEIS, " ");
  const ids: string[] = [];   // D5: id de sessão solto (cse_…/session_…) é identificador auditável, não credencial: guarda e devolve
  t = t.replace(RE_ID_SESSAO_SOLTO, (m) => (ids.push(m), "\u0001" + (ids.length - 1) + "\u0001"));
  for (const d of DETECTORES) t = t.replace(d.re, REMOVIDO);
  t = t.replace(/\u0001(\d+)\u0001/g, (_, i) => ids[Number(i)]);
  t = t.replace(/\s+/g, " ").trim();
  if (pareceSensivel(t)) return REMOVIDO;   // segunda passada: remoção que montou um novo padrão
  return t.slice(0, n) || null;
}

/** true se o texto (já normalizado) ainda tiver algo que um detector reconheça. */
export function pareceSensivel(v: string): boolean {
  const t = v.normalize("NFKC").replace(INVISIVEIS, " ").split(REMOVIDO).join(" ").replace(RE_ID_SESSAO_SOLTO, " ");
  return DETECTORES.some((d) => { d.re.lastIndex = 0; const r = d.re.test(t); d.re.lastIndex = 0; return r; });
}

// ---- formatos ----
const num = (v: unknown) => (typeof v === "number" && Number.isFinite(v) ? v : null);
const bool = (v: unknown) => v === true;
const iso = (v: unknown) => (typeof v === "string" && RE_ISO.test(v) && !Number.isNaN(Date.parse(v)) ? v : null);
const casa = (re: RegExp, v: unknown) => (typeof v === "string" && re.test(v) ? v : null);
const objeto = (v: unknown): v is Record<string, unknown> => !!v && typeof v === "object" && !Array.isArray(v);

/** escopo: só códigos de tarefa TSK-AAAAMMDD-XXXXXX; qualquer outra coisa (texto, objeto, número) é descartada. */
export function tarefasSeguras(v: unknown, max = 20): string[] | null {
  if (!Array.isArray(v)) return null;
  return v.filter((x) => typeof x === "string" && RE_TAREFA.test(x)).slice(0, max);
}

/** mapa { agente conhecido: inteiro 0..1000 }; chave desconhecida ou valor que não é inteiro é descartado. */
export function quantidadesSeguras(v: unknown): Record<string, number> {
  const out: Record<string, number> = {};
  if (!objeto(v)) return out;
  for (const ag of AGENTES_CONHECIDOS) {
    if (!Object.prototype.hasOwnProperty.call(v, ag)) continue;
    const q = v[ag];
    if (typeof q === "number" && Number.isInteger(q) && q >= 0 && q <= 1000) out[ag] = q;
  }
  return out;
}

export function motivoSaldo(v: unknown): string | null {
  if (v === null || v === undefined) return null;
  return typeof v === "string" && MOTIVOS_SALDO.includes(v) ? v : "outro";
}

/** classifica o motivo_fim (texto do banco) num código da lista fechada; texto livre (ex.: motivo digitado ao encerrar) vira "manual". */
export function codigoMotivoFim(v: unknown): string | null {
  if (typeof v !== "string" || v === "") return null;
  const t = v.normalize("NFKC").trim();
  if (t === MOTIVOS_FIM.prazo) return "prazo";
  if (t === MOTIVOS_FIM.concluida_quantidade) return "concluida_quantidade";
  if (t === MOTIVOS_FIM.concluida_teto) return "concluida_teto";
  if (t.startsWith("agente bloqueado ou sem política válida")) return "bloqueio_politica";
  return "manual";
}

/** `detalhe` regenerado só com números já validados — nenhum texto de entrada é usado. */
export function detalheFixo(motivo: string | null, a: any): string | null {
  const n = (x: unknown) => (num(x) === null ? "?" : String(x));
  switch (motivo) {
    case null: return null;
    case "bloqueado": return "agente bloqueado pela política (ver motivo_bloqueio)";
    case "teto_24h": return `teto das últimas 24 h atingido (${n(a?.rolante_24h?.usados)} de ${n(a?.rolante_24h?.teto)})` +
      (iso(a?.rolante_24h?.libera_em) ? `; libera em ${a.rolante_24h.libera_em} (UTC)` : "");
    case "orcamento": return "orçamento das 24 h esgotado ou zero";
    case "sem_janela": return "sem janela aberta que liste o agente";
    case "janela": return `quantidade autorizada na janela já usada (${n(a?.janela?.usados)} de ${n(a?.janela?.quantidade)})`;
    case "escopo": return "tarefa fora do escopo assinado da janela";
    case "politica": return "sem política válida para o agente (não verificável): não aciona";
    default: return "motivo não reconhecido pela leitura: consulte o titular";
  }
}

function projetarJanela(j: any) {
  if (!objeto(j)) return { aberta: false, codigo: null, minutos_restantes: null, aceita_ordem_nova: false, validade_minima_min: null };
  const out: Record<string, unknown> = { aberta: bool(j.aberta), codigo: casa(RE_ORDEM, j.codigo), minutos_restantes: num(j.minutos_restantes) };
  if ("versao" in j) out.versao = casa(RE_VERSAO_JANELA, j.versao);
  if ("inicio" in j) out.inicio = iso(j.inicio);
  if ("fim" in j) out.fim = iso(j.fim);
  if ("escopo" in j) out.escopo = tarefasSeguras(j.escopo);
  if ("agentes" in j) out.agentes = quantidadesSeguras(j.agentes);
  if ("teto24" in j) out.teto24 = quantidadesSeguras(j.teto24);
  out.aceita_ordem_nova = bool(j.aceita_ordem_nova);
  out.validade_minima_min = num(j.validade_minima_min);
  return out;
}

function projetarOrdemAberta(o: any) {   // preparado para o M-4 (ordens abertas por agente)
  if (!objeto(o)) return null;
  const codigo = casa(RE_ORDEM, o.codigo), tarefa = casa(RE_TAREFA, o.tarefa);
  const estado = typeof o.estado === "string" && ESTADOS_ORDEM_ABERTA.includes(o.estado) ? o.estado : null;
  return codigo && tarefa && estado ? { codigo, tarefa, estado, expira_em: iso(o.expira_em) } : null;
}

function projetarAgente(a: any) {
  if (!objeto(a)) return null;
  const s = a as any, motivo = motivoSaldo(s.motivo);
  const out: Record<string, unknown> = {
    na_janela: bool(s.na_janela), escopo: tarefasSeguras(s.escopo),
    pode_acionar: bool(s.pode_acionar), motivo, detalhe: null,
    bloqueado: bool(s.bloqueado), motivo_bloqueio: limparTexto(s.motivo_bloqueio, 120),
    janela: { quantidade: num(s.janela?.quantidade), usados: num(s.janela?.usados), saldo: num(s.janela?.saldo) },
    rolante_24h: { teto: num(s.rolante_24h?.teto), usados: num(s.rolante_24h?.usados), saldo: num(s.rolante_24h?.saldo),
      libera_em: iso(s.rolante_24h?.libera_em), proximo_libera_em: iso(s.rolante_24h?.proximo_libera_em) },
    saldo: num(s.saldo),
    canal: { ativo: bool(s.canal?.ativo), intervalo_min: num(s.canal?.intervalo_min), limite_por_janela: num(s.canal?.limite_por_janela),
      acionamentos_24h: num(s.canal?.acionamentos_24h) },
    intervalo: { ultimo_acionamento_em: iso(s.intervalo?.ultimo_acionamento_em), proximo_permitido_em: iso(s.intervalo?.proximo_permitido_em),
      aguardar_min: num(s.intervalo?.aguardar_min), observacao: s.intervalo?.observacao === OBS_SEM_ACIONAMENTO ? OBS_SEM_ACIONAMENTO : null },
    custo: { brl_por_acionamento: num(s.custo?.brl_por_acionamento), orcamento_brl_24h: num(s.custo?.orcamento_brl_24h),
      gasto_brl_24h: num(s.custo?.gasto_brl_24h), saldo_orcamento_acionamentos: num(s.custo?.saldo_orcamento_acionamentos) },
  };
  out.detalhe = detalheFixo(motivo, out);
  // campos previstos para M-2/M-4/B-1 (só entram se o D1 os criar; sempre com formato fechado)
  if (objeto(s.intervalo) && "fim_do_intervalo_em" in s.intervalo) (out.intervalo as any).fim_do_intervalo_em = iso(s.intervalo.fim_do_intervalo_em);
  if ("proximo_elegivel_em" in s) out.proximo_elegivel_em = iso(s.proximo_elegivel_em);
  if ("pode_emitir_agora" in s) out.pode_emitir_agora = bool(s.pode_emitir_agora);
  if ("elegibilidade_motivo" in s) out.elegibilidade_motivo = typeof s.elegibilidade_motivo === "string" && MOTIVOS_ELEGIBILIDADE.includes(s.elegibilidade_motivo) ? s.elegibilidade_motivo : s.elegibilidade_motivo == null ? null : "outro";
  if ("ordens_abertas" in s) out.ordens_abertas = (Array.isArray(s.ordens_abertas) ? s.ordens_abertas : []).slice(0, 20).map(projetarOrdemAberta).filter(Boolean);
  if (objeto(s.custo) && "natureza" in s.custo) (out.custo as any).natureza = NATUREZA_CUSTO;
  return out;
}

function projetarUltima(x: any) {
  if (!objeto(x)) return null;
  const cod = codigoMotivoFim(x.motivo);
  const out: Record<string, unknown> = { codigo: casa(RE_ORDEM, x.codigo), inicio: iso(x.inicio), fim: iso(x.fim), encerrada_em: iso(x.encerrada_em),
    motivo: cod ? MOTIVOS_FIM[cod] : null, motivo_codigo: cod, agentes: quantidadesSeguras(x.agentes), escopo: tarefasSeguras(x.escopo) };
  if ("versao" in x) out.versao = casa(RE_VERSAO_JANELA, x.versao);
  return out;
}

/** Percorre só os VALORES de texto (as chaves já são de lista fechada). Devolve os caminhos suspeitos. */
export function varreduraFinal(v: unknown, caminho = "$", achados: string[] = []): string[] {
  if (typeof v === "string") { if (pareceSensivel(v)) achados.push(caminho); }
  else if (Array.isArray(v)) v.forEach((x, i) => varreduraFinal(x, `${caminho}[${i}]`, achados));
  else if (objeto(v)) for (const [k, x] of Object.entries(v)) varreduraFinal(x, `${caminho}.${k}`, achados);
  return achados;
}

/** Ponto de entrada: `protegerResumoJanela(resumoJanela(sit, painel, agora))`. */
export function protegerResumoJanela(resumo: unknown) {
  const r: any = objeto(resumo) ? resumo : {};
  const agentes: Record<string, unknown> = {};
  if (objeto(r.agentes)) for (const ag of AGENTES_CONHECIDOS) {
    if (!Object.prototype.hasOwnProperty.call(r.agentes, ag)) continue;
    const p = projetarAgente(r.agentes[ag]); if (p) agentes[ag] = p;
  }
  const saida = {
    lido_em: iso(r.lido_em), fonte: FONTE, janela: projetarJanela(r.janela), agentes,
    ultimas_janelas: (Array.isArray(r.ultimas_janelas) ? r.ultimas_janelas : []).slice(0, 5).map(projetarUltima).filter(Boolean),
    protecao_dados: { regra: VERSAO_PROTECAO, campos: "lista fechada; texto livre filtrado ou fixo" },
  };
  const achados = varreduraFinal(saida);
  if (achados.length) return { lido_em: iso(r.lido_em), fonte: FONTE, retida: true,
    protecao_dados: { regra: VERSAO_PROTECAO, motivo: "leitura retida: um valor de saída ainda parecia URL, segredo ou código longo", caminhos: achados.slice(0, 10) } };
  return saida;
}

/**
 * P-4 · invariantes do contrato M-2 (proposta do D3; o D1 pode importar esta função nos próprios testes de paridade).
 * Recebe UM agente da saída projetada e o `lido_em`. Devolve a lista de violações (vazia = conforme). Só confere o que existir.
 */
export function conferirElegibilidade(agente: unknown, lidoEm: string | null): string[] {
  const v: string[] = [], a: any = agente;
  if (!objeto(agente) || !("pode_emitir_agora" in agente)) return v;   // M-2 ainda não implementado: nada a conferir
  const pode = a.pode_emitir_agora === true, mot = a.elegibilidade_motivo ?? null, prox = a.proximo_elegivel_em ?? null;
  const fimInt = a.intervalo?.fim_do_intervalo_em ?? null, libera = a.rolante_24h?.libera_em ?? null;
  if (!("elegibilidade_motivo" in a)) v.push("E0 pode_emitir_agora sem elegibilidade_motivo");
  if (mot === "outro") v.push("E0 elegibilidade_motivo fora da lista fechada");
  if (pode && mot !== null) v.push("E1 pode_emitir_agora = true exige elegibilidade_motivo = null");
  if (pode && a.pode_acionar !== true) v.push("E1 pode_emitir_agora = true exige pode_acionar (decisão do banco) = true");
  if (!pode && mot === null) v.push("E2 pode_emitir_agora = false exige elegibilidade_motivo");
  if (!pode && prox === null && mot !== null && !MOTIVOS_SEM_HORA.includes(mot)) v.push(`E3 proximo_elegivel_em = null só com motivo sem hora (${mot})`);
  if (!pode && prox !== null && mot !== null && MOTIVOS_SEM_HORA.includes(mot)) v.push(`E3 motivo ${mot} não tem hora conhecida: proximo_elegivel_em tem de ser null`);
  if (mot === "intervalo" && (fimInt === null || prox !== fimInt)) v.push("E4 motivo intervalo: proximo_elegivel_em = intervalo.fim_do_intervalo_em");
  if (mot === "teto_24h" && (libera === null || prox === null || prox < libera)) v.push("E4 motivo teto_24h: proximo_elegivel_em ≥ rolante_24h.libera_em");
  if (prox !== null && fimInt !== null && prox < fimInt) v.push("E5 proximo_elegivel_em antes do fim do intervalo");
  if (pode && lidoEm && fimInt !== null && fimInt > lidoEm) v.push("E5 pode_emitir_agora = true com o intervalo ainda correndo");
  return v;
}