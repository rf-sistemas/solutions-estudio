// Registro de Agentes do Maestro — núcleo (REGISTRO-AGENTES/2; a /1 foi a entrega 1, b21cf3c). DEV102, D7, PREPARAÇÃO: nada aqui é lido pela Central nem implantado.
// Sem dependências: Node 20+ (node:crypto). Só dado PÚBLICO: chaves públicas, alcance, limites e histórico. Nenhum segredo.
//
// O registro é a fonte única de: identidade individual (chaves e impressão), permissão mínima por repositório, canal,
// tipos de ordem, limites da JANELA/2 e histórico (cadastro, ativação, rotação, suspensão, revogação). Os geradores
// devolvem os formatos que o Maestro já usa (central_politica, central_prazo_agente, ALCANCE do roteamento, delegação),
// para a migração ser gradual: primeiro comparar, depois consumir.
import crypto from "node:crypto";
import fs from "node:fs";
// texto canônico do D3-CHAVE/1: vem do núcleo PINADO do canal direto (mesmo arquivo que a Edge e a rotina usam), nunca copiado
import { canonicoOrdem } from "../custodia/d3-chave/tela/ordens-core.mjs";
export const NUCLEO_D3_SHA256 = "319505919aaebb9b68eb541933a206ee55392306ae8b5468e63e3c9d64d8f651";
const nucleoD3Ok = (() => { try { return crypto.createHash("sha256").update(fs.readFileSync(new URL("../custodia/d3-chave/tela/ordens-core.mjs", import.meta.url))).digest("hex") === NUCLEO_D3_SHA256; } catch { return false; } })();

export const VERSAO = "REGISTRO-AGENTES/2";
export const DESCONHECIDO = "desconhecido";
export const SITUACOES = ["proposto", "ativo", "suspenso", "revogado"];
export const PAPEIS = ["executor", "revisor", "auditor", "infraestrutura", "a_definir"];
export const ESTADOS_IDENTIDADE = ["ativa", "pendente", "nao_declarada", "substituida", "revogada"];
export const MODOS_CANAL = ["ponte_v2", "mcanal", "direto_ed25519", "webhook", "github_dispatch", "rotina_api", "manual"];
export const PAPEIS_CANAL = ["unico", "principal", "volta", "alvo"];
export const FORMATOS_IMPRESSAO = ["ponte-v2-32", "spki-sha256-64"];
export const AUTORIDADES = ["registro", "d3-chave-1"];
/** Finalidade da chave (C-6): "canal" (ordens, ponte, canal) ou "commit" (assinatura de commit). Uma chave nunca serve às duas. */
export const FINALIDADES = ["canal", "commit"];
export const CLASSES_REPO = ["execucao", "auditoria", "canal"];
/** Quem grava em qual classe de repositório (C-5): auditor e revisor só onde auditam; executor e infraestrutura só onde executam. */
export const ESCRITA_POR_PAPEL = { executor: ["execucao"], infraestrutura: ["execucao"], auditor: ["auditoria"], revisor: ["auditoria"], a_definir: [] };
export const CAMPOS_DIVERGENCIA = ["politica", "prazo", "emissor"];
export const ACOES = ["cadastro", "ativacao", "suspensao", "reativacao", "revogacao", "rotacao_chave", "alcance", "limites", "canal", "ordens", "importacao", "formato", "papel", "operacao"];
/** Presença observada numa fonte externa (HML): "desconhecido" = o registro NÃO TEM a informação; "ausente" = a fonte foi lida e a coisa NÃO ESTÁ lá. */
export const PRESENCAS = ["presente", "ausente", DESCONHECIDO];
export const PRESENCA_HML = ["emissor", "agente", "politica"];
const RE_ID = /^[a-z0-9][a-z0-9-]{1,39}$/;
const RE_REPO = /^[a-z0-9][a-z0-9-]{0,38}\/[A-Za-z0-9._-]{1,100}$/;
const RE_ISO = /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}(\.\d{1,3})?Z$/;
const RE_HEX32 = /^[0-9a-f]{32}$/;
const RE_RAMO = /^[A-Za-z0-9._\/*-]{1,120}$/;
const RE_CHAVE_ID = /^[a-z0-9]{2,16}$/;

/** padrão de ramo: `*` casa qualquer sequência sem `/`; `**` casa qualquer coisa. */
export function casaRamo(padrao, ramo) {
  const re = "^" + padrao.split("**").map((p) => p.split("*").map((s) => s.replace(/[.+?^${}()|[\]\\]/g, "\\$&")).join("[^/]*")).join(".*") + "$";
  return new RegExp(re).test(ramo);
}
/** dois padrões podem casar o mesmo ramo? (conservador: testa um contra o outro com os curingas trocados por um texto neutro) */
const sobrepoe = (a, b) => casaRamo(a, b.replace(/\*+/g, "x")) || casaRamo(b, a.replace(/\*+/g, "x"));

const der = (pem) => crypto.createPublicKey(pem).export({ type: "spki", format: "der" });
const tipoChave = (pem) => crypto.createPublicKey(pem).asymmetricKeyType;
/** impressão = sha256(DER da assinatura || DER da cifra)[0..32] — a mesma fórmula da ponte v2 (`agente.mjs conferir`). Sem cifra: só a assinatura. */
/** D3-CHAVE/1 (canal direto do D3): impressao_sha256 = sha256(SPKI DER da Ed25519), 64 hex. */
export const impressaoSpki = (assinaturaPem) => crypto.createHash("sha256").update(der(assinaturaPem)).digest("hex");
export const impressaoDe = (d) => d.formato_impressao === "spki-sha256-64" ? impressaoSpki(d.assinatura_ed25519) : impressao(d.assinatura_ed25519, d.cifra_x25519);
export function impressao(assinaturaPem, cifraPem) {
  const partes = [der(assinaturaPem)]; if (cifraPem) partes.push(der(cifraPem));
  return crypto.createHash("sha256").update(Buffer.concat(partes)).digest("hex").slice(0, 32);
}

const ehObj = (x) => x !== null && typeof x === "object" && !Array.isArray(x);
export const canon = (x) => Array.isArray(x) ? x.map(canon) : ehObj(x) ? Object.fromEntries(Object.keys(x).sort().map((k) => [k, canon(x[k])])) : x;
const igualC = (a, b) => JSON.stringify(canon(a ?? null)) === JSON.stringify(canon(b ?? null));
const sha256 = (b) => crypto.createHash("sha256").update(b).digest();
const inteiro = (x) => Number.isInteger(x);
function chavesPermitidas(o, permitidas, onde, erros) {
  for (const k of Object.keys(o)) if (!permitidas.includes(k) && !k.startsWith("_")) erros.push(`${onde}: campo desconhecido "${k}"`);
}

/** Estado observável: { valor: true | false | "desconhecido", fonte, conferido_em }. true/false só com observação datada;
 *  o que não foi observado diretamente é "desconhecido" (e "desconhecido" nunca vira permissão: não verificável = não aciona). */
export function validarEstado(x, on) {
  const e = [];
  if (!ehObj(x)) return [`${on}: estado deve ser {valor, fonte, conferido_em}`];
  for (const k of Object.keys(x)) if (!["valor", "fonte", "conferido_em"].includes(k)) e.push(`${on}: campo desconhecido "${k}"`);
  if (![true, false, DESCONHECIDO].includes(x.valor)) e.push(`${on}.valor deve ser true, false ou "${DESCONHECIDO}"`);
  if (!String(x.fonte || "").trim()) e.push(`${on}.fonte obrigatória (onde foi observado, ou por que não dá para observar)`);
  if (x.valor === DESCONHECIDO) { if (x.conferido_em != null) e.push(`${on}: estado desconhecido não tem conferido_em`); }
  else if (!RE_ISO.test(x.conferido_em || "")) e.push(`${on}: valor ${x.valor} exige conferido_em (observação datada)`);
  return e;
}
/** Presença numa fonte externa: { valor: "presente" | "ausente" | "desconhecido", fonte, conferido_em }.
 *  "desconhecido" = falta informação no registro (ninguém leu a fonte); "ausente" = a fonte foi lida, com data, e a coisa não está lá.
 *  Os dois não acionam, mas significam coisas diferentes: um pede leitura, o outro pede cadastro (ou confirma que não existe). */
export function validarPresenca(x, on) {
  const e = [];
  if (!ehObj(x)) return [`${on}: presença deve ser {valor, fonte, conferido_em}`];
  for (const k of Object.keys(x)) if (!["valor", "fonte", "conferido_em"].includes(k)) e.push(`${on}: campo desconhecido "${k}"`);
  if (!PRESENCAS.includes(x.valor)) e.push(`${on}.valor deve ser presente, ausente ou "${DESCONHECIDO}"`);
  if (!String(x.fonte || "").trim()) e.push(`${on}.fonte obrigatória (o que foi lido, ou por que não foi)`);
  if (x.valor === DESCONHECIDO) { if (x.conferido_em != null) e.push(`${on}: presença desconhecida não tem conferido_em`); }
  else if (!RE_ISO.test(x.conferido_em || "")) e.push(`${on}: ${x.valor} exige conferido_em (leitura datada da fonte)`);
  return e;
}
const presenca = (x) => (x && PRESENCAS.includes(x.valor) ? x.valor : DESCONHECIDO);

/** Lógica de três valores: algum false → false; senão algum desconhecido → desconhecido; senão true. */
export function e3(...vals) { return vals.includes(false) ? false : vals.includes(DESCONHECIDO) ? DESCONHECIDO : true; }

/** Valida UM cadastro. Devolve a lista de erros (vazia = válido). `escopo` = escopo.json. */
export function validarAgente(a, escopo, nomeArquivo) {
  const e = [], E = (m) => e.push(m);
  if (!ehObj(a)) return ["cadastro não é um objeto JSON"];
  chavesPermitidas(a, ["versao", "id", "apelido", "natureza", "papel", "situacao", "emissor_pts", "presenca_hml", "observado_hml", "divergencias", "identidades", "alcance", "alcance_negado", "alcance_irregular", "canais", "ordens", "limites", "historico", "operacao"], a.id || "?", e);
  if (a.versao !== VERSAO) E(`versao deve ser ${VERSAO}`);
  if (!RE_ID.test(a.id || "")) E("id inválido (a-z, 0-9 e hífen, 2 a 40)");
  if (nomeArquivo && nomeArquivo !== `${a.id}.json`) E(`o arquivo deve se chamar ${a.id}.json`);
  if (typeof a.apelido !== "string" || !(a.natureza === "sistema" ? /^[A-Z][A-Z0-9]{1,7}$/.test(a.apelido) && !/^D\d/.test(a.apelido) : /^D\d{1,2}$/.test(a.apelido))) E(a.natureza === "sistema" ? "apelido de sistema deve ser sigla em maiúsculas que não comece com D<n> (ex.: IAP)" : "apelido deve ser D<n>");
  if (!PAPEIS.includes(a.papel)) E(`papel deve ser um de ${PAPEIS.join(", ")}`);
  if (!SITUACOES.includes(a.situacao)) E(`situacao deve ser uma de ${SITUACOES.join(", ")}`);
  if (a.emissor_pts !== null && !RE_ID.test(a.emissor_pts || "")) E("emissor_pts inválido (ou null)");
  if (a.papel === "a_definir" && a.situacao !== "proposto") E("papel a_definir só vale para agente proposto");

  // presença no HML (opcional): emissor, agente e política lidos na fonte, separando "não sei" de "não está lá"
  if (a.presenca_hml !== undefined) {
    if (!ehObj(a.presenca_hml)) E("presenca_hml deve ser objeto");
    else {
      chavesPermitidas(a.presenca_hml, PRESENCA_HML, "presenca_hml", e);
      for (const k of Object.keys(a.presenca_hml)) if (PRESENCA_HML.includes(k)) e.push(...validarPresenca(a.presenca_hml[k], `presenca_hml.${k}`));
      const P = (k) => presenca(a.presenca_hml[k]);
      if (a.situacao === "ativo" && a.emissor_pts && P("emissor") === "ausente") E("agente ativo com emissor_pts ausente no HML");
      if (a.situacao === "proposto" && P("politica") === "presente") E("agente proposto com política presente no HML (proposto não entra na Central)");
      if (a.emissor_pts === null && P("emissor") === "presente") E("presenca_hml.emissor presente, mas emissor_pts é null: declare o emissor");
    }
  }

  // identidades
  if (!Array.isArray(a.identidades)) E("identidades deve ser lista");
  const ids = a.identidades || [], nomesAtivos = new Set();
  ids.forEach((d, i) => {
    const on = `identidades[${i}]`;
    if (!ehObj(d)) return E(`${on}: não é objeto`);
    chavesPermitidas(d, ["nome", "estado", "assinatura_ed25519", "cifra_x25519", "impressao", "criada_em", "valida_ate", "encerrada_em", "motivo", "fonte", "chave_id", "formato_impressao", "autoridade", "no_hml", "finalidade"], on, e);
    if (d.finalidade !== undefined && !FINALIDADES.includes(d.finalidade)) E(`${on}: finalidade deve ser uma de ${FINALIDADES.join(", ")}`);
    if (d.finalidade === "commit" && (d.autoridade ?? "registro") !== "registro") E(`${on}: chave de commit só com autoridade do registro (a D3-CHAVE/1 nunca assina commit)`);
    if (d.finalidade === "commit" && d.cifra_x25519 != null) E(`${on}: chave de commit é só Ed25519 (sem cifra)`);
    const fmt = d.formato_impressao ?? "ponte-v2-32", aut = d.autoridade ?? "registro";
    if (!FORMATOS_IMPRESSAO.includes(fmt)) E(`${on}: formato_impressao deve ser um de ${FORMATOS_IMPRESSAO.join(", ")}`);
    if (!AUTORIDADES.includes(aut)) E(`${on}: autoridade deve ser uma de ${AUTORIDADES.join(", ")}`);
    if (d.chave_id != null && !RE_CHAVE_ID.test(d.chave_id)) E(`${on}: chave_id fora do formato (a-z, 0-9, 2 a 16)`);
    if (aut === "d3-chave-1") {
      // canal direto do D3: a autoridade é a cadeia D3-CHAVE/1 assinada pela passkey do Renato (pts_hml.d3_chaves); o registro só ESPELHA
      if (!d.chave_id) E(`${on}: identidade d3-chave-1 precisa de chave_id`);
      if (fmt !== "spki-sha256-64") E(`${on}: identidade d3-chave-1 usa formato_impressao spki-sha256-64`);
      if (d.cifra_x25519 != null) E(`${on}: identidade d3-chave-1 é só Ed25519 (sem cifra)`);
      if (a.emissor_pts !== "d3-hml" || a.id !== "desenvolvedor-3") E(`${on}: D3-CHAVE/1 só vale para o desenvolvedor-3 / d3-hml`);
      // a autoridade está no HML: o registro precisa dizer se LEU o HML e o que achou ("desconhecido" ≠ "ausente")
      if (d.no_hml === undefined) E(`${on}: identidade d3-chave-1 precisa de no_hml (presente, ausente ou desconhecido)`);
      const h = presenca(d.no_hml);
      if (d.estado === "ativa" && h !== "presente") E(`${on}: d3-chave-1 ativa exige no_hml presente (lida no HML com data); ${h === "ausente" ? "a chave está AUSENTE no HML" : "o registro não tem a informação"}`);
      if (d.estado === "pendente" && h === "presente") E(`${on}: registro desatualizado — a chave já está no HML; espelhe a pública e marque ativa`);
      if (["substituida", "revogada"].includes(d.estado) && h === "ausente") E(`${on}: chave encerrada não some do HML (a cadeia D3-CHAVE/1 só cresce); ausente indica leitura errada`);
    }
    if (d.no_hml !== undefined) e.push(...validarPresenca(d.no_hml, `${on}.no_hml`));
    if (!RE_ID.test(d.nome || "")) E(`${on}: nome inválido`);
    if (d.estado === "ativa") { if (nomesAtivos.has(d.nome)) E(`${on}: duas identidades ativas com o nome ${d.nome}`); nomesAtivos.add(d.nome); }
    if (!ESTADOS_IDENTIDADE.includes(d.estado)) E(`${on}: estado deve ser um de ${ESTADOS_IDENTIDADE.join(", ")}`);
    const temChave = d.assinatura_ed25519 != null;
    if (["ativa", "nao_declarada"].includes(d.estado) && !temChave) E(`${on}: identidade ${d.estado} precisa da chave pública de assinatura`);
    if (d.estado === "pendente" && (temChave || d.impressao)) E(`${on}: identidade pendente não tem chave nem impressão (é gerada no aparelho do Renato)`);
    if (temChave) {
      try { if (tipoChave(d.assinatura_ed25519) !== "ed25519") E(`${on}: assinatura_ed25519 não é Ed25519`); } catch { E(`${on}: assinatura_ed25519 ilegível`); }
      if (d.cifra_x25519 != null) { try { if (tipoChave(d.cifra_x25519) !== "x25519") E(`${on}: cifra_x25519 não é X25519`); } catch { E(`${on}: cifra_x25519 ilegível`); } }
      try { if (d.impressao !== impressaoDe(d)) E(`${on}: impressão não confere com as chaves (${fmt})`); } catch { /* já acusado */ }
      if (/PRIVATE/.test(String(d.assinatura_ed25519) + String(d.cifra_x25519))) E(`${on}: chave PRIVADA no registro`);
    } else if (d.impressao != null && !(fmt === "spki-sha256-64" ? /^[0-9a-f]{64}$/ : RE_HEX32).test(d.impressao)) E(`${on}: impressão fora do formato ${fmt}`);
    if (d.criada_em != null && !RE_ISO.test(d.criada_em)) E(`${on}: criada_em deve ser ISO UTC`);
    if (d.valida_ate != null && !RE_ISO.test(d.valida_ate)) E(`${on}: valida_ate deve ser ISO UTC`);
    const encerrada = ["substituida", "revogada"].includes(d.estado);
    if (encerrada && (!RE_ISO.test(d.encerrada_em || "") || !String(d.motivo || "").trim())) E(`${on}: identidade ${d.estado} precisa de encerrada_em e motivo`);
    if (!encerrada && d.encerrada_em != null) E(`${on}: encerrada_em só vale para identidade substituida ou revogada`);
    if (typeof d.fonte !== "string" || !d.fonte.trim()) E(`${on}: fonte obrigatória (onde a chave pública foi publicada, ou "pendente")`);
  });
  const ativas = ids.filter((d) => d && d.estado === "ativa");

  // alcance: permissão mínima por repositório
  const repos = escopo.repositorios || {}, proibidos = escopo.fora_do_alcance_de_agentes || {};
  const conferirRepo = (r, on) => {
    if (!RE_REPO.test(r || "")) return E(`${on}: repositorio fora do formato dono/nome`), false;
    if (r in proibidos) return E(`${on}: ${r} é proibido a qualquer agente (${proibidos[r]})`), false;
    if (!(r in repos)) return E(`${on}: ${r} está fora do escopo do Estúdio (escopo.json)`), false;
    return true;
  };
  if (!Array.isArray(a.alcance)) E("alcance deve ser lista");
  const vistos = new Set(), vistosPor = new Map();
  (a.alcance || []).forEach((x, i) => {
    const on = `alcance[${i}]`;
    if (!ehObj(x)) return E(`${on}: não é objeto`);
    chavesPermitidas(x, ["repositorio", "uso", "canal_id", "leitura", "escrita_ramos", "canal_ramos", "prova", "identidades"], on, e);
    if (x.identidades !== undefined) { // alcance por identidade (proposta R-2): ausente = vale para todas as identidades do agente
      if (!Array.isArray(x.identidades) || !x.identidades.length) E(`${on}: identidades deve ser lista não vazia (ou ausente = todas)`);
      else for (const n of x.identidades) if (!ids.some((d) => d && d.nome === n && !["substituida", "revogada"].includes(d.estado))) E(`${on}: identidade "${n}" não existe ou está encerrada`);
    }
    if (!["trabalho", "canal"].includes(x.uso)) E(`${on}: uso deve ser trabalho ou canal`);
    if (x.uso === "canal" && (x.escrita_ramos || []).length) E(`${on}: repositório de canal não tem escrita de trabalho`);
    if ((x.canal_ramos || []).length || x.uso === "canal") {
      if (!(a.canais || []).some((c) => c && c.id === x.canal_id)) E(`${on}: canal_ramos exige canal_id de um canal cadastrado`);
    } else if (x.canal_id != null) E(`${on}: canal_id sem canal_ramos`);
    if (!conferirRepo(x.repositorio, on)) return;
    // o mesmo repositório só repete com identidades disjuntas (alcance por identidade, proposta R-2)
    const quem = Array.isArray(x.identidades) ? x.identidades : null;
    for (const v of vistosPor.get(x.repositorio) || []) if (!quem || !v || quem.some((n) => v.includes(n))) { E(`${on}: ${x.repositorio} repetido para a mesma identidade`); break; }
    vistosPor.set(x.repositorio, [...(vistosPor.get(x.repositorio) || []), quem]); vistos.add(x.repositorio);
    const cfg = repos[x.repositorio];
    if (x.leitura !== true) E(`${on}: leitura deve ser true (escrita sem leitura não existe)`);
    for (const campo of ["escrita_ramos", "canal_ramos"]) {
      if (!Array.isArray(x[campo])) { E(`${on}: ${campo} deve ser lista (vazia = nenhum)`); continue; }
      for (const p of x[campo]) {
        if (typeof p !== "string" || !RE_RAMO.test(p)) { E(`${on}: padrão de ramo inválido "${p}"`); continue; }
        if (p.includes("**") || /^\*/.test(p)) E(`${on}: padrão amplo demais "${p}"`);
        if (campo === "escrita_ramos") {
          if (!(escopo.prefixos_de_escrita || []).some((pre) => p.startsWith(pre))) E(`${on}: escrita só em ${escopo.prefixos_de_escrita.join(" ou ")} ("${p}")`);
          if ((cfg.ramos_protegidos || []).some((q) => sobrepoe(p, q))) E(`${on}: "${p}" alcança ramo protegido`);
          if (p.startsWith("claude/") && !p.startsWith(`claude/${a.apelido?.toLowerCase()}-`)) E(`${on}: ramo claude/ deve ser exclusivo do agente (claude/${a.apelido?.toLowerCase()}-…)`);
          const pode = ESCRITA_POR_PAPEL[a.papel] || [];
          if (!pode.includes(cfg.classe)) E(`${on}: ${a.papel} não grava em repositório de ${cfg.classe || "classe não declarada"} (${x.repositorio}): separação auditor × executor`);
        } else if (p.startsWith("claude/") && !p.startsWith(`claude/${a.apelido?.toLowerCase()}-`)) E(`${on}: ramo de canal claude/ deve ser exclusivo do agente (claude/${a.apelido?.toLowerCase()}-…): "${p}"`);
        else if (!(cfg.ramos_canal || []).some((q) => p === q || casaRamo(q, p.replace(/\*+/g, "x")))) E(`${on}: "${p}" não é ramo de canal de ${x.repositorio}`);
      }
    }
    const escreve = (x.escrita_ramos || []).length + (x.canal_ramos || []).length > 0;
    if (x.prova !== null && !(ehObj(x.prova) && typeof x.prova.ref === "string" && x.prova.ref.trim() && RE_ISO.test(x.prova.em || ""))) E(`${on}: prova deve ser null ou {ref, em ISO}`);
    if (a.situacao === "ativo" && escreve && !x.prova) E(`${on}: agente ativo com escrita precisa de prova de alcance`);
  });
  if (!Array.isArray(a.alcance_negado)) E("alcance_negado deve ser lista (vazia = nenhum)");
  (a.alcance_negado || []).forEach((x, i) => {
    const on = `alcance_negado[${i}]`;
    if (!ehObj(x)) return E(`${on}: não é objeto`);
    chavesPermitidas(x, ["repositorio", "prova", "identidades"], on, e);
    if (!RE_REPO.test(x.repositorio || "")) E(`${on}: repositorio fora do formato dono/nome`);
    const qn = Array.isArray(x.identidades) ? x.identidades : null;
    if (x.identidades !== undefined && !(qn && qn.length && qn.every((n) => ids.some((d) => d && d.nome === n)))) E(`${on}: identidades deve listar identidades cadastradas`);
    if ((vistosPor.get(x.repositorio) || []).some((v) => !qn || !v || qn.some((n) => v.includes(n)))) E(`${on}: ${x.repositorio} está no alcance e no alcance_negado`);
    if (!(ehObj(x.prova) && String(x.prova.ref || "").trim() && RE_ISO.test(x.prova.em || ""))) E(`${on}: alcance negado só entra com prova {ref, em}`);
  });

  // alcance_irregular: alcance REAL observado que a política não concede (descreve, nunca concede; fica fora dos geradores)
  if (a.alcance_irregular !== undefined) {
    if (!Array.isArray(a.alcance_irregular)) E("alcance_irregular deve ser lista");
    else a.alcance_irregular.forEach((x, i) => {
      const on = `alcance_irregular[${i}]`;
      if (!ehObj(x)) return E(`${on}: não é objeto`);
      chavesPermitidas(x, ["repositorio", "identidades", "ramos", "prova", "tratamento"], on, e);
      if (!RE_REPO.test(x.repositorio || "") || !(x.repositorio in repos)) E(`${on}: repositório fora do escopo do Estúdio`);
      if (x.identidades !== undefined && !(Array.isArray(x.identidades) && x.identidades.length && x.identidades.every((n) => ids.some((d) => d && d.nome === n)))) E(`${on}: identidades deve listar identidades cadastradas`);
      if (!Array.isArray(x.ramos) || !x.ramos.length || x.ramos.some((r) => typeof r !== "string" || !RE_RAMO.test(r))) E(`${on}: ramos deve listar os padrões observados`);
      if (!(ehObj(x.prova) && String(x.prova.ref || "").trim() && RE_ISO.test(x.prova.em || ""))) E(`${on}: prova {ref, em} obrigatória`);
      if (!String(x.tratamento || "").trim()) E(`${on}: tratamento obrigatório (como a irregularidade será fechada)`);
    });
  }

  // observado no HML × declarado (C-7 da DEV102: política declarada separada da observada)
  if (a.observado_hml !== undefined) {
    const O = a.observado_hml, on = "observado_hml";
    if (!ehObj(O)) E(`${on} deve ser objeto`);
    else {
      chavesPermitidas(O, ["lido_em", "leitura", "politica", "prazo", "agente", "emissor"], on, e);
      if (!RE_ISO.test(O.lido_em || "")) E(`${on}.lido_em deve ser ISO UTC`);
      if (!String(O.leitura || "").trim()) E(`${on}.leitura obrigatória (arquivo da leitura do HML)`);
      for (const k of ["politica", "prazo", "agente", "emissor"]) if (O[k] !== null && !ehObj(O[k])) E(`${on}.${k} deve ser objeto ou null (null = lido e ausente)`);
      const decl = { politica: gerarPolitica([a])[a.id] ?? null, prazo: gerarPrazo([a], escopo)[a.id] ?? null };
      const div = new Set((Array.isArray(a.divergencias) ? a.divergencias : []).map((d) => d && d.campo));
      const difere = { politica: !igualC(decl.politica, O.politica), prazo: !igualC(decl.prazo, O.prazo), emissor: ehObj(O.agente) && O.agente.emissor !== a.emissor_pts };
      for (const k of CAMPOS_DIVERGENCIA) {
        if (difere[k] && !div.has(k)) E(`${k} declarado difere do observado no HML sem divergência registrada (divergencias[].campo = "${k}")`);
        if (!difere[k] && div.has(k)) E(`divergência de ${k} registrada, mas declarado e observado são iguais: encerre a divergência`);
      }
      const P = a.presenca_hml || {};
      for (const [k, v] of [["politica", O.politica], ["agente", O.agente], ["emissor", O.emissor]]) {
        const esperado = v === null ? "ausente" : "presente";
        if (P[k] && presenca(P[k]) !== esperado) E(`presenca_hml.${k} (${presenca(P[k])}) contradiz observado_hml.${k} (${esperado})`);
      }
    }
  }
  if (a.divergencias !== undefined) {
    if (!Array.isArray(a.divergencias)) E("divergencias deve ser lista");
    else {
      if (a.observado_hml === undefined && a.divergencias.length) E("divergencias sem observado_hml (divergência é entre declarado e observado)");
      a.divergencias.forEach((d, i) => {
        if (!ehObj(d)) return E(`divergencias[${i}]: não é objeto`);
        chavesPermitidas(d, ["campo", "ref", "desde", "decisao"], `divergencias[${i}]`, e);
        if (!CAMPOS_DIVERGENCIA.includes(d.campo)) E(`divergencias[${i}].campo deve ser um de ${CAMPOS_DIVERGENCIA.join(", ")}`);
        if (!String(d.ref || "").trim() || !RE_ISO.test(d.desde || "") || !String(d.decisao || "").trim()) E(`divergencias[${i}]: ref, desde (ISO) e decisao obrigatórios`);
      });
    }
  }

  // canais: configurado (declarado e completo) × habilitado (interruptor observado) — a janela aberta é estado da Central, não do registro
  if (!Array.isArray(a.canais)) E("canais deve ser lista (vazia = nenhum canal)");
  const idsCanal = new Set();
  (a.canais || []).forEach((c, i) => {
    const on = `canais[${i}]`;
    if (!ehObj(c)) return E(`${on}: não é objeto`);
    chavesPermitidas(c, ["id", "modo", "papel", "configurado", "habilitado", "interruptor", "repositorio", "ref", "chave", "identidade", "irregularidade"], on, e);
    if (!RE_ID.test(c.id || "")) E(`${on}: id inválido`); else if (idsCanal.has(c.id)) E(`${on}: id ${c.id} repetido`); idsCanal.add(c.id);
    if (!MODOS_CANAL.includes(c.modo)) E(`${on}: modo deve ser um de ${MODOS_CANAL.join(", ")}`);
    if (!PAPEIS_CANAL.includes(c.papel)) E(`${on}: papel deve ser um de ${PAPEIS_CANAL.join(", ")}`);
    if (typeof c.configurado !== "boolean") E(`${on}: configurado deve ser booleano (declaração completa no registro)`);
    if (!String(c.interruptor || "").trim()) E(`${on}: interruptor obrigatório (onde o canal liga e desliga)`);
    e.push(...validarEstado(c.habilitado, `${on}.habilitado`));
    if (c.repositorio != null) conferirRepo(c.repositorio, on);
    const cand = c.identidade == null ? [] : ids.filter((d) => d && d.nome === c.identidade && (c.modo !== "direto_ed25519" || d.autoridade === "d3-chave-1"));
    const ident = cand.find((d) => !["substituida", "revogada"].includes(d.estado)) || null;
    if (c.identidade != null && !cand.length) E(`${on}: identidade "${c.identidade}" não existe`);
    else if (c.identidade != null && !ident && (c.configurado !== false || c.habilitado?.valor !== false)) E(`${on}: canal com identidade encerrada precisa estar desconfigurado e comprovadamente desligado`);
    const completo = { mcanal: !!(c.repositorio && c.ref && c.chave && ident), direto_ed25519: !!(ident && ident.autoridade === "d3-chave-1" && ident.estado !== "pendente"),
      ponte_v2: !!(c.repositorio && c.ref && c.chave && ident), webhook: !!(c.ref && ident), github_dispatch: !!(c.repositorio && ident), rotina_api: !!ident, manual: true }[c.modo];
    if (c.configurado === true && !completo) E(`${on}: configurado=true sem a declaração completa do modo ${c.modo}`);
    if (ident && ident.finalidade === "commit") E(`${on}: canal não usa chave de commit (finalidade commit é exclusiva de assinatura de commit)`);
    // habilitado observado fora do que o registro declara: só como irregularidade registrada e com o agente bloqueado (não aciona)
    const irregularOk = String(c.irregularidade || "").trim() && a.limites?.bloqueado === true;
    if (c.irregularidade !== undefined && !String(c.irregularidade || "").trim()) E(`${on}: irregularidade vazia`);
    if (c.habilitado?.valor === true && !irregularOk) {
      if (c.configurado !== true) E(`${on}: habilitado sem estar configurado`);
      if (!ident || ident.estado !== "ativa") E(`${on}: habilitado com identidade que não está ativa`);
    }
  });
  if ((a.canais || []).filter((c) => c && c.papel === "principal").length > 1) E("mais de um canal principal");

  // ordens
  if (!ehObj(a.ordens) || !Array.isArray(a.ordens.tipos)) E("ordens.tipos deve ser lista");
  else {
    chavesPermitidas(a.ordens, ["tipos", "previstos"], "ordens", e);
    for (const t of a.ordens.tipos) if (!(escopo.tipos_de_ordem || []).includes(t)) E(`ordens.tipos: "${t}" desconhecido`);
    // previstos: o que o agente receberá DEPOIS da ativação (documenta o papel; a Central e a delegação nunca leem)
    if (a.ordens.previstos !== undefined) {
      if (!Array.isArray(a.ordens.previstos)) E("ordens.previstos deve ser lista");
      else for (const t of a.ordens.previstos) if (!(escopo.tipos_de_ordem || []).includes(t)) E(`ordens.previstos: "${t}" desconhecido`);
    }
    const todosTipos = [...a.ordens.tipos, ...(Array.isArray(a.ordens.previstos) ? a.ordens.previstos : [])];
    if (a.papel === "revisor" && todosTipos.includes("executar")) E("revisor independente não recebe executar (quem revisa não produz o que revisa)");
    if (new Set(a.ordens.tipos).size !== a.ordens.tipos.length) E("ordens.tipos repetido");
    if (a.papel === "auditor" && todosTipos.some((t) => ["executar", "revisar"].includes(t))) E("auditor não recebe executar nem revisar (R-PTS-09, E-N7)");
    if (a.situacao === "proposto" && a.ordens.tipos.some((t) => t !== "informar" && t !== "parar")) E("agente proposto só recebe informar ou parar");
  }

  // limites (JANELA/2 + prazo por agente)
  const L = a.limites, D = escopo.limites_duros || {};
  if (!ehObj(L)) E("limites deve ser objeto");
  else {
    chavesPermitidas(L, ["teto_24h", "max_janela", "custo_brl_acionamento", "orcamento_brl_24h", "bloqueado", "motivo", "obs", "prazo_sessao_min", "sem_recebida_min", "max_simultaneas", "intervalo_min"], "limites", e);
    const faixa = (k, obrig) => {
      if (L[k] === undefined && !obrig) return;
      const [lo, hi] = D[k] || [-Infinity, Infinity];
      if (!inteiro(L[k]) || L[k] < lo || L[k] > hi) E(`limites.${k} deve ser inteiro entre ${lo} e ${hi}`);
    };
    faixa("teto_24h", true); faixa("max_janela", true); faixa("prazo_sessao_min", false); faixa("sem_recebida_min", false); faixa("max_simultaneas", false); faixa("intervalo_min", false);
    if (inteiro(L.max_simultaneas) && inteiro(L.max_janela) && L.max_simultaneas > L.max_janela) E("limites.max_simultaneas maior que max_janela");
    if (inteiro(L.max_janela) && inteiro(L.teto_24h) && L.max_janela > L.teto_24h) E("limites.max_janela maior que teto_24h");
    for (const k of ["custo_brl_acionamento", "orcamento_brl_24h"]) if (typeof L[k] !== "number" || !(L[k] >= 0)) E(`limites.${k} deve ser número ≥ 0`);
    if (typeof L.bloqueado !== "boolean") E("limites.bloqueado deve ser booleano");
    if (L.bloqueado === true && !String(L.motivo || "").trim()) E("limites.bloqueado precisa de motivo");
    if (a.situacao !== "ativo" && L.bloqueado !== true) E(`agente ${a.situacao} precisa estar bloqueado na JANELA/2`);
    if (a.situacao === "ativo" && L.bloqueado === false && !ativas.length) E("agente desbloqueado sem identidade ativa");
  }

  // histórico (só cresce; a conferência de "só cresce" contra a base está em compararComBase)
  if (!Array.isArray(a.historico) || !a.historico.length) E("historico deve ter ao menos o cadastro");
  else {
    let antes = "";
    a.historico.forEach((h, i) => {
      const on = `historico[${i}]`;
      if (!ehObj(h)) return E(`${on}: não é objeto`);
      chavesPermitidas(h, ["seq", "em", "acao", "por", "ref", "detalhe", "autorizacao"], on, e);
      if (h.autorizacao !== undefined && !(ehObj(h.autorizacao) && ["passkey", "espelho_hml"].includes(h.autorizacao.tipo))) E(`${on}: autorizacao.tipo deve ser passkey ou espelho_hml`);
      if (h.seq !== i + 1) E(`${on}: seq deve ser ${i + 1}`);
      if (!RE_ISO.test(h.em || "")) E(`${on}: em deve ser ISO UTC`); else { if (h.em < antes) E(`${on}: fora de ordem no tempo`); antes = h.em; }
      if (!ACOES.includes(h.acao)) E(`${on}: acao deve ser uma de ${ACOES.join(", ")}`);
      if (!String(h.por || "").trim() || !String(h.ref || "").trim()) E(`${on}: por e ref obrigatórios (quem e onde está a autorização)`);
    });
    if (!["cadastro", "importacao"].includes(a.historico[0]?.acao)) E("historico[0] deve ser cadastro ou importacao");
    const ult = a.historico.at(-1)?.acao;
    if (a.situacao === "revogado") {
      if (ult !== "revogacao") E("agente revogado: a última ação do histórico deve ser revogacao");
      if (ativas.length || ids.some((d) => d && ["pendente", "nao_declarada"].includes(d.estado))) E("agente revogado não pode ter identidade ativa, pendente ou não declarada");
      if ((a.canais || []).some((c) => c?.habilitado?.valor !== false)) E("agente revogado com canal que não está comprovadamente desligado");
    }
    for (const d of ids) if (d && d.estado === "revogada" && !a.historico.some((h) => h.acao === "revogacao" || h.acao === "rotacao_chave" || h.acao === "importacao")) E(`identidade ${d.nome} revogada sem registro no histórico`);
  }
  e.push(...validarOperacao(a, escopo));
  return e;
}

/** Regras ENTRE cadastros: id, apelido, emissor e impressão únicos. */
export function validarConjunto(agentes) {
  const e = [], por = (campo, val, quem) => { const k = campo + ":" + val; if (por.m.has(k)) e.push(`${campo} "${val}" repetido em ${por.m.get(k)} e ${quem}`); else por.m.set(k, quem); };
  por.m = new Map();
  for (const a of agentes) {
    if (!a || typeof a !== "object") continue;
    por("id", a.id, a.id); por("apelido", a.apelido, a.id); if (a.emissor_pts) por("emissor_pts", a.emissor_pts, a.id);
    for (const d of a.identidades || []) if (d?.impressao) por("impressao", d.impressao, `${a.id}/${d.nome}`);
  }
  // independência: quem revisa ou audita não divide ramo de escrita com nenhum outro agente, no mesmo repositório
  const validos = agentes.filter((a) => a && typeof a === "object" && Array.isArray(a.alcance));
  for (const r of validos) if (["revisor", "auditor"].includes(r.papel)) for (const o of validos) if (o !== r && o.situacao !== "revogado")
    for (const xr of r.alcance) for (const xo of o.alcance) if (xr?.repositorio === xo?.repositorio)
      for (const p of xr.escrita_ramos || []) for (const q of xo.escrita_ramos || []) if (sobrepoe(p, q)) e.push(`independência: ${r.id} (${r.papel}) e ${o.id} escrevem no mesmo ramo "${p}" × "${q}" em ${xr.repositorio}`);
  // exclusividade (C-5): nenhum ramo de escrita ou de canal é de dois agentes no mesmo repositório (entrega/*, claude/* e canal)
  const ramos = (a) => (a.alcance || []).flatMap((x) => [...(x?.escrita_ramos || []), ...(x?.canal_ramos || [])].map((p) => [x.repositorio, p]));
  for (let i = 0; i < validos.length; i++) for (let j = i + 1; j < validos.length; j++) {
    const A = validos[i], B = validos[j]; if (A.situacao === "revogado" || B.situacao === "revogado") continue;
    if (["revisor", "auditor"].includes(A.papel) || ["revisor", "auditor"].includes(B.papel)) { /* já coberto pela independência, com mensagem própria */ }
    for (const [ra, p] of ramos(A)) for (const [rb, q] of ramos(B)) if (ra === rb && sobrepoe(p, q)) e.push(`exclusividade: ${A.id} e ${B.id} declaram o mesmo ramo "${p}" × "${q}" em ${ra}`);
  }
  return e;
}

/** Migração e auditoria: o histórico só cresce, identidade encerrada não volta, agente não some (revoga-se). */
/** ctx (opcional): tempo = data do commit que traz `atual` (ISO; datas novas depois dela são recusadas — C-3);
 *  correcoes = regravação única e listada de datas (CORRECOES-HISTORICO.json); passkey = chave do Renato {credencial, spki, rp, origem};
 *  dir = pasta do registro (para ler a leitura do HML citada em autorizacao espelho_hml). */
export function compararComBase(base, atual, ctx = {}) {
  const e = [], mb = new Map(base.map((a) => [a.id, a])), ma = new Map(atual.map((a) => [a.id, a]));
  const tempo = ctx.tempo ? Date.parse(ctx.tempo) : null;
  if (tempo !== null) for (const a of atual) {
    const antes = new Set(datasDe(mb.get(a.id) || {}));
    for (const d of datasDe(a)) if (!antes.has(d) && Date.parse(d) > tempo) e.push(`${a.id}: data ${d} é posterior ao commit (${ctx.tempo}): observação ou evento no futuro`);
  }
  for (const a of atual) if (!mb.has(a.id) && a.situacao !== "proposto") {
    const ev = (a.historico || []).find((h) => h.autorizacao); const m = conferirAutorizacao(ev, a, [{ tipo: "cadastro", detalhe: `agente novo ${a.situacao}` }], ctx);
    if (m) e.push(`${a.id}: agente novo ${a.situacao} sem autorização verificável (${m})`);
  }
  for (const [id, b] of mb) {
    const a = ma.get(id);
    if (!a) { e.push(`${id}: cadastro apagado (agente não se apaga: revoga-se)`); continue; }
    const hb = corrigir(b.historico || [], id, ctx.correcoes), ha = a.historico || [];
    if (ha.length < hb.length || hb.some((h, i) => JSON.stringify(h) !== JSON.stringify(ha[i]))) e.push(`${id}: histórico reescrito (só pode crescer)`);
    const novas = ha.slice(hb.length);
    const mudou = (k) => JSON.stringify(b[k]) !== JSON.stringify(a[k]);
    const exige = (cond, acoes, o) => { if (cond && !novas.some((h) => acoes.includes(h.acao))) e.push(`${id}: ${o} mudou sem registro no histórico (${acoes.join(" ou ")})`); };
    exige(mudou("alcance") || mudou("alcance_negado"), ["alcance"], "alcance");
    if (b.versao !== a.versao && !novas.some((h) => h.acao === "formato")) e.push(`${id}: versão do formato mudou sem evento formato`);
    exige(mudou("limites"), ["limites", "suspensao", "reativacao", "ativacao", "revogacao"], "limites");
    exige(mudou("canais") || mudou("canal"), ["canal", "ativacao", "suspensao", "revogacao", "rotacao_chave", "formato"], "canais");
    exige(mudou("ordens"), ["ordens", "ativacao"], "ordens");
    exige(mudou("identidades"), ["rotacao_chave", "revogacao", "ativacao", "canal", "formato"], "identidades");
    exige(mudou("papel") || mudou("emissor_pts"), ["formato", "ativacao", "papel"], "papel/emissor");
    exige(b.situacao !== a.situacao, ["ativacao", "suspensao", "reativacao", "revogacao"], "situacao");
    exige(mudou("operacao") || mudou("natureza"), ["operacao", "formato"], "operacao");
    const fa = FUNCAO_DO_PAPEL[a.papel];
    if (fa) for (const t of a.ordens?.tipos || []) if (!(b.ordens?.tipos || []).includes(t) && !TIPOS_DA_FUNCAO[fa].includes(t)) e.push(`${id}: tipo ${t} acrescentado fora da função ${fa} (separação execução × revisão × auditoria)`);
    if (b.situacao === "revogado" && a.situacao !== "revogado") e.push(`${id}: agente revogado não volta (cadastre um id novo)`);
    for (const db of b.identidades || []) {
      const da = (a.identidades || []).find((x) => x.nome === db.nome && x.impressao === db.impressao);
      if (!da) { if (db.estado !== "pendente") e.push(`${id}: identidade ${db.nome} sumiu (encerra-se, não se apaga)`); continue; }
      if (["substituida", "revogada"].includes(db.estado) && da.estado !== db.estado) e.push(`${id}: identidade ${db.nome} encerrada voltou a ${da.estado}`);
    }
    // C-4: o que AMPLIA poder (ativação, alcance, limites mais frouxos, canal, ordens, identidade ativa) precisa de autorização verificável
    const exp = expansoes(b, a);
    if (exp.length && !(b.situacao === "proposto" && a.situacao === "proposto")) {
      const ev = [...novas].reverse().find((h) => h.autorizacao), m = conferirAutorizacao(ev, a, exp, ctx);
      if (m) e.push(`${id}: ampliação sem autorização verificável — ${exp.map((x) => x.detalhe).join("; ")} (${m})`);
    }
  }
  return e;
}

/** Todas as datas que o cadastro afirma (eventos, observações, provas, leituras). */
export function datasDe(a) {
  const l = [];
  for (const h of a.historico || []) l.push(h.em);
  for (const c of a.canais || []) if (c?.habilitado?.conferido_em) l.push(c.habilitado.conferido_em);
  for (const d of a.identidades || []) { if (d?.no_hml?.conferido_em) l.push(d.no_hml.conferido_em); if (d?.criada_em) l.push(d.criada_em); }
  for (const k of Object.values(a.presenca_hml || {})) if (k?.conferido_em) l.push(k.conferido_em);
  for (const x of [...(a.alcance || []), ...(a.alcance_negado || []), ...(a.alcance_irregular || [])]) if (x?.prova?.em) l.push(x.prova.em);
  if (a.observado_hml?.lido_em) l.push(a.observado_hml.lido_em);
  for (const d of a.divergencias || []) if (d?.desde) l.push(d.desde);
  if (a.operacao?.disponibilidade?.desde) l.push(a.operacao.disponibilidade.desde);
  for (const x of a.operacao?.impedimentos || []) if (x?.desde) l.push(x.desde);
  return l.filter((x) => typeof x === "string" && RE_ISO.test(x));
}
function corrigir(hist, id, correcoes) {
  if (!Array.isArray(correcoes) || !correcoes.length) return hist;
  return hist.map((h) => { const c = correcoes.find((x) => x.agente === id && x.seq === h.seq && x.campo === "em" && x.de === h.em); return c ? { ...h, em: c.para } : h; });
}

/** Ampliações de poder entre a base e o atual (cada uma: {tipo, detalhe, identidade?, canal?}). */
export function expansoes(b, a) {
  const x = [], add = (tipo, detalhe, extra = {}) => x.push({ tipo, detalhe, ...extra });
  if (b.situacao !== "ativo" && a.situacao === "ativo") add("ativacao", `${b.situacao} → ativo`);
  if (b.papel !== a.papel && a.situacao !== "proposto") add("papel", `papel ${b.papel} → ${a.papel}`);
  const Lb = b.limites || {}, La = a.limites || {};
  if (Lb.bloqueado === true && La.bloqueado === false) add("limites", "desbloqueio na JANELA/2");
  for (const k of ["teto_24h", "max_janela", "custo_brl_acionamento", "orcamento_brl_24h", "prazo_sessao_min", "sem_recebida_min"]) if (typeof La[k] === "number" && La[k] > (Lb[k] ?? -Infinity)) add("limites", `${k} ${Lb[k] ?? "—"} → ${La[k]}`);
  for (const t of a.ordens?.tipos || []) if (!(b.ordens?.tipos || []).includes(t)) add("ordens", `ordem ${t}`);
  if (inteiro(Lb.intervalo_min) && (!inteiro(La.intervalo_min) || La.intervalo_min < Lb.intervalo_min)) add("limites", `intervalo_min ${Lb.intervalo_min} → ${La.intervalo_min ?? "—"}`);
  // max_simultaneas e intervalo_min novos só restringem (ausente = sem limite próprio): ampliação é afrouxar o que já existia
  if (inteiro(Lb.max_simultaneas) && (!inteiro(La.max_simultaneas) || La.max_simultaneas > Lb.max_simultaneas)) add("limites", `max_simultaneas ${Lb.max_simultaneas} → ${La.max_simultaneas ?? "—"}`);
  // operacao só restringe; desfazer uma restrição é ampliação (horário maior, voltar a disponível, retirar impedimento)
  if (b.operacao || a.operacao) {
    const Hb = minutosCobertos(b.operacao?.horarios), Ha = minutosCobertos(a.operacao?.horarios); let novos = 0; for (const m of Ha) if (!Hb.has(m)) novos++;
    if (novos) add("operacao", `horário ampliado em ${novos} min por semana`);
    const exb = new Set((b.operacao?.horarios?.excecoes || []).map((x) => x.data)); for (const d of exb) if (!(a.operacao?.horarios?.excecoes || []).some((x) => x.data === d)) add("operacao", `exceção de ${d} retirada`);
    if (b.operacao && b.operacao.disponibilidade?.estado !== "disponivel" && a.operacao?.disponibilidade?.estado === "disponivel") add("operacao", `disponibilidade ${b.operacao.disponibilidade?.estado} → disponivel`);
    for (const x of b.operacao?.impedimentos || []) { const y = (a.operacao?.impedimentos || []).find((z) => z.id === x.id);
      if (!y) add("operacao", `impedimento ${x.id} retirado`); else if ((x.ate === null && y.ate !== null) || (x.ate && y.ate && y.ate < x.ate) || !igualC(x.tipos_ordem, y.tipos_ordem) && y.tipos_ordem || !igualC(x.areas, y.areas) && y.areas) add("operacao", `impedimento ${x.id} reduzido`); }
  }
  const gb = concessoes(b), ga = concessoes(a);
  for (const [n, set] of Object.entries(ga)) for (const t of set) if (!(gb[n] || new Set()).has(t)) add("alcance", `${n}: ${t}`, { identidade: n });
  for (const d of a.identidades || []) if (d?.estado === "ativa" && !(b.identidades || []).some((y) => y?.nome === d.nome && y.impressao === d.impressao && y.estado === "ativa"))
    add("identidade", `identidade ${d.nome} ativa`, { identidade: d.nome });
  for (const c of a.canais || []) {
    const cb = (b.canais || []).find((y) => y?.id === c?.id);
    if (c?.configurado === true && cb?.configurado !== true) add("canal", `canal ${c.id} configurado`, { canal: c.id });
    // habilitado observado com irregularidade registrada e agente bloqueado não concede nada (não aciona): é descrição, não ampliação
    if (c?.habilitado?.valor === true && cb?.habilitado?.valor !== true && !String(c.irregularidade || "").trim()) add("canal", `canal ${c.id} habilitado`, { canal: c.id });
  }
  return x;
}
/** Concessões por identidade viva: "repositorio|leitura", "repositorio|escrita|padrão", "repositorio|canal|padrão". */
function concessoes(a) {
  const o = {};
  for (const [n, l] of Object.entries(gerarAlcancePorIdentidade(a))) o[n] = new Set(l.flatMap((x) => [`${x.repositorio}|leitura`, ...x.escrita_ramos.map((p) => `${x.repositorio}|escrita|${p}`), ...x.canal_ramos.map((p) => `${x.repositorio}|canal|${p}`)]));
  return o;
}

/** Texto que a passkey do Renato assina para autorizar um evento do registro (REGISTRO-AUT/1). Amarra o evento ao estado de poder do cadastro. */
export function corpoAutorizacaoRegistro(a, ev) {
  const { historico, presenca_hml, observado_hml, divergencias, alcance_irregular, ...poder } = a;
  poder.canais = (poder.canais || []).map(({ habilitado, ...c }) => c);
  const estado = sha256(JSON.stringify(canon(poder))).toString("hex");
  return JSON.stringify(canon({ v: "REGISTRO-AUT/1", agente: a.id, seq: ev.seq, acao: ev.acao, em: ev.em, estado_sha256: estado }));
}
const b64uDec = (t) => Buffer.from(String(t), "base64url");
/** WebAuthn (passkey) síncrono, mesma regra do custodia/ordens-core.mjs (conferirPasskey). null = válida; senão o motivo. */
export function conferirPasskeySync(chave, corpo, a) {
  try {
    if (!chave) return "passkey do Renato não informada";
    if (!ehObj(a) || [a.autenticador, a.cliente, a.assinatura].some((x) => typeof x !== "string")) return "assinatura de passkey incompleta";
    if (a.credencial !== chave.credencial) return "não é a passkey fixada";
    const cliente = b64uDec(a.cliente), cd = JSON.parse(cliente.toString("utf8"));
    if (cd.type !== "webauthn.get") return "tipo WebAuthn";
    if (cd.origin !== (chave.origem || "https://rf-sistemas.github.io")) return "origem";
    if (cd.challenge !== sha256(Buffer.from(corpo, "utf8")).toString("base64url")) return "a passkey assinou outro conteúdo";
    const aut = b64uDec(a.autenticador);
    if (aut.length < 37 || !aut.subarray(0, 32).equals(sha256(chave.rp || "rf-sistemas.github.io"))) return "rpId";
    if ((aut[32] & 0x05) !== 0x05) return "sem presença/verificação do usuário";
    const pub = crypto.createPublicKey({ key: b64uDec(chave.spki), format: "der", type: "spki" });
    return crypto.verify("sha256", Buffer.concat([aut, sha256(cliente)]), pub, b64uDec(a.assinatura)) ? null : "assinatura de passkey inválida";
  } catch { return "passkey ilegível"; }
}
/** Confere a autorização de um evento para as ampliações `exp`. null = autorizado. */
export function conferirAutorizacao(ev, a, exp, ctx = {}) {
  const A = ev?.autorizacao;
  if (!A) return "nenhum evento novo com autorizacao (texto em por/ref não autoriza)";
  if (A.tipo === "passkey") return conferirPasskeySync(ctx.passkey, corpoAutorizacaoRegistro(a, ev), A.passkey);
  if (A.tipo === "espelho_hml") return conferirEspelhoD3(A, a, exp, ctx);
  return `autorizacao.tipo desconhecido`;
}

/** P-2 (parecer D5 8d95dc0): espelho_hml só vale com o DOCUMENTO D3-CHAVE/1 assinado pela passkey do Renato (o mesmo texto que está em
 *  pts_hml.d3_documentos.documento), guardado verbatim no git e conferido por sha256, forma e assinatura. Uma "leitura do HML" qualquer não
 *  autoriza nada: o autor do commit consegue fabricá-la (sonda H1b). A passkey é a da raiz de confiança (ctx.passkey), não a da árvore. */
export function conferirDocumentoD3(txt, passkey) {
  if (!nucleoD3Ok) return "núcleo do D3-CHAVE/1 fora do pino (custodia/d3-chave/tela/ordens-core.mjs)";
  let doc; try { doc = JSON.parse(txt); } catch { return "documento D3-CHAVE/1 ilegível"; }
  if (!ehObj(doc) || doc.versao !== "D3-CHAVE/1" || doc.acao !== "registrar" || doc.emissor !== "d3-hml" || doc.agente !== "desenvolvedor-3") return "não é um D3-CHAVE/1 de registro do d3-hml";
  let spki; try { spki = Buffer.from(String(doc.publica_spki_b64url), "base64url"); } catch { return "chave pública ilegível"; }
  if (spki.length !== 44 || spki.subarray(0, 12).toString("hex") !== "302a300506032b6570032100") return "chave pública não é Ed25519";
  if (sha256(spki).toString("hex") !== doc.impressao_sha256) return "impressão não confere com a chave pública";
  const { autorizacao, ...resto } = doc;
  const m = conferirPasskeySync(passkey, canonicoOrdem(resto), autorizacao);
  return m ? `documento D3-CHAVE/1 sem assinatura válida da passkey: ${m}` : null;
}
function conferirEspelhoD3(A, a, exp, ctx) {
  if (!ctx.ler) return "documento D3-CHAVE/1 não disponível para conferir o espelho";
  if (typeof A.documento !== "string" || !/^[0-9a-f]{64}$/.test(String(A.documento_sha256))) return "espelho_hml sem documento D3-CHAVE/1 (campos documento e documento_sha256): leitura do HML não autoriza (P-2)";
  const txt = ctx.ler(A.documento); if (!txt) return `documento ${A.documento} não encontrado`;
  if (sha256(txt).toString("hex") !== A.documento_sha256) return "sha256 do documento D3-CHAVE/1 não confere";
  const m = conferirDocumentoD3(txt.toString("utf8"), ctx.passkey); if (m) return m;
  const doc = JSON.parse(txt);
  for (const x of exp) {
    if (x.tipo === "identidade") {
      const d = (a.identidades || []).find((y) => y?.nome === x.identidade);
      if (!d || d.autoridade !== "d3-chave-1") return `espelho_hml só autoriza identidade d3-chave-1 (${x.detalhe})`;
      if (d.chave_id !== doc.chave_id || d.impressao !== doc.impressao_sha256) return `identidade ${d.nome} não é a chave do documento (${doc.chave_id})`;
      if (crypto.createPublicKey(d.assinatura_ed25519).export({ type: "spki", format: "der" }).toString("base64url") !== doc.publica_spki_b64url) return `pública de ${d.chave_id} difere do documento`;
    } else if (x.tipo === "canal") {
      const c = (a.canais || []).find((y) => y?.id === x.canal);
      if (!c || c.modo !== "direto_ed25519") return `espelho_hml só autoriza o canal direto do D3 (${x.detalhe})`;
      const d = (a.identidades || []).find((y) => y?.nome === c.identidade);
      if (!d || d.chave_id !== doc.chave_id) return `canal ${c.id} não usa a chave do documento`;
    } else return `espelho_hml não autoriza ${x.detalhe}`;
  }
  return null;
}

// ---------------- geradores: os formatos que o Maestro já usa ----------------
/** pts_hml.config 'central_politica' (JANELA/2). Mesmas chaves e a mesma ordem do SQL do G1EB1T. */
export function gerarPolitica(agentes) {
  const o = {};
  for (const a of agentes) {
    if (a.situacao === "proposto") continue; // proposto não entra na Central (sem política = não aciona)
    const L = a.limites, p = { teto_24h: L.teto_24h, max_janela: L.max_janela, custo_brl_acionamento: L.custo_brl_acionamento, orcamento_brl_24h: L.orcamento_brl_24h, bloqueado: L.bloqueado };
    if (L.bloqueado) p.motivo = L.motivo; else if (L.obs) p.obs = L.obs;
    o[a.id] = p;
  }
  return o;
}
/** pts_hml.config 'central_prazo_agente' (maestro-canal/central/prazo-por-agente.sql): só quem difere do padrão da Central. */
export function gerarPrazo(agentes, escopo) {
  const P = escopo.padrao_central || {}, o = {};
  for (const a of agentes) {
    const L = a.limites || {};
    if (a.situacao === "proposto") continue;
    if (L.prazo_sessao_min === undefined && L.sem_recebida_min === undefined) continue;
    const x = { prazo_sessao_min: L.prazo_sessao_min ?? P.prazo_sessao_min, sem_recebida_min: L.sem_recebida_min ?? P.sem_recebida_min };
    if (x.prazo_sessao_min !== P.prazo_sessao_min || x.sem_recebida_min !== P.sem_recebida_min) o[a.id] = x;
  }
  return o;
}
/** ALCANCE do roteamento (mcp-estudio v2.5, roteamento.ts): só o que tem prova. */
export function gerarAlcance(agentes) {
  const o = {};
  for (const a of agentes) {
    if (a.situacao === "proposto" || a.situacao === "revogado") continue;
    // o roteamento manda ordem para a ROTINA: com alcance por identidade, vale só o das identidades usadas pelos canais
    const rot = new Set((a.canais || []).map((c) => c && c.identidade).filter(Boolean)), daRotina = (x) => !x.identidades || x.identidades.some((n) => rot.has(n));
    const al = (a.alcance || []).filter((x) => x.prova && x.uso === "trabalho" && daRotina(x)), ng = (a.alcance_negado || []).filter(daRotina);
    o[a.id] = { alcanca: al.map((x) => x.repositorio), nao_alcanca: ng.map((x) => x.repositorio),
      evidencia: [...al.map((x) => x.prova.ref), ...ng.map((x) => x.prova.ref)].join("; ") || "nenhuma prova de alcance registrada" };
  }
  return o;
}
/** Proposta R-2: alcance POR IDENTIDADE (quem pode gravar onde, separando rotina e sessão interativa do mesmo agente).
 *  Entrada sem `identidades` vale para todas as identidades vivas do agente. Só leitura: nada aqui muda permissão. */
export function gerarAlcancePorIdentidade(a) {
  const vivas = (a.identidades || []).filter((d) => d && !["substituida", "revogada"].includes(d.estado)).map((d) => d.nome);
  const o = {};
  for (const n of new Set(vivas)) o[n] = (a.alcance || []).filter((x) => !x.identidades || x.identidades.includes(n))
    .map((x) => ({ repositorio: x.repositorio, uso: x.uso, escrita_ramos: x.escrita_ramos || [], canal_ramos: x.canal_ramos || [] }));
  return o;
}
/** delegação da Joana (custodia/chaves-ordens.json, delegacoes.joana): para quem e quais tipos. */
export function gerarDelegacao(agentes, escopo) {
  const todos = escopo.tipos_de_ordem || [], para = [], tipos_por_agente = {};
  for (const a of agentes) {
    if (a.situacao === "proposto" || a.situacao === "revogado") continue;
    para.push(a.id);
    const t = a.ordens?.tipos || [];
    if (t.length !== todos.length || todos.some((x) => !t.includes(x))) tipos_por_agente[a.id] = todos.filter((x) => t.includes(x));
  }
  return { para, tipos_por_agente };
}

// ---------------- acionável: configurado × habilitado × janela aberta × bloqueio ----------------
/** Para um agente e uma janela observada ({valor, fonte, conferido_em}: a janela está aberta E lista o agente), devolve, por canal,
 *  se a Central pode acioná-lo: true, false ou "desconhecido" (= não aciona), com os motivos. Não lê nada: só combina o que recebe. */
export function avaliarAcionamento(a, janela, agora, ctx = {}) {
  const op = agora === undefined ? null : avaliarOperacao(a, agora, ctx);
  const bloqueio = a.situacao === "ativo" && a.limites?.bloqueado === false;
  const jan = janela && [true, false, DESCONHECIDO].includes(janela.valor) ? janela.valor : DESCONHECIDO;
  const canais = (a.canais || []).map((c) => {
    // canal cuja autoridade está no HML (direto_ed25519): a chave precisa estar PRESENTE lá; ausente = false; sem informação = desconhecido
    const idc = c.modo === "direto_ed25519" ? (a.identidades || []).find((d) => d && d.nome === c.identidade && d.autoridade === "d3-chave-1" && !["substituida", "revogada"].includes(d.estado)) : null;
    const hml = c.modo !== "direto_ed25519" ? true : !idc ? false : { presente: true, ausente: false }[presenca(idc.no_hml)] ?? DESCONHECIDO;
    const valor = e3(c.configurado === true, c.habilitado?.valor ?? DESCONHECIDO, jan, bloqueio, hml, op ? op.valor : true), motivos = [...(op?.motivos || [])];
    if (hml === false) motivos.push(idc ? "chave ausente no HML" : "canal direto sem identidade d3-chave-1 viva");
    else if (hml !== true) motivos.push("presença da chave no HML desconhecida (registro sem a informação)");
    if (c.configurado !== true) motivos.push("canal não configurado");
    if (c.habilitado?.valor === false) motivos.push("canal desligado"); else if (c.habilitado?.valor !== true) motivos.push("canal com estado desconhecido");
    if (jan === false) motivos.push("janela fechada ou sem o agente"); else if (jan !== true) motivos.push("janela com estado desconhecido");
    if (!bloqueio) motivos.push(a.situacao !== "ativo" ? `agente ${a.situacao}` : "bloqueado na JANELA/2");
    return { canal: c.id, papel: c.papel, acionavel: valor, aciona: valor === true, motivos };
  });
  const v = canais.length ? (canais.some((x) => x.acionavel === true) ? true : canais.some((x) => x.acionavel === DESCONHECIDO) ? DESCONHECIDO : false) : false;
  return { agente: a.id, acionavel: v, aciona: v === true, canais, ...(canais.length ? {} : { motivos: ["sem canal cadastrado"] }) };
}

// ---------------- G3 (proposta): assinatura de commit por agente, verificável sem conta GitHub própria ----------------
/** Converte a Ed25519 pública (PEM) para o formato OpenSSH "ssh-ed25519 AAAA…". */
export function sshEd25519(pem) {
  const raw = der(pem).subarray(12); if (raw.length !== 32) throw new Error("não é Ed25519");
  const str = (b) => { const n = Buffer.alloc(4); n.writeUInt32BE(b.length); return Buffer.concat([n, b]); };
  return "ssh-ed25519 " + Buffer.concat([str(Buffer.from("ssh-ed25519")), str(raw)]).toString("base64");
}
/** Linhas de allowed_signers do git (gpg.format=ssh): só identidades ATIVAS com finalidade "commit" (C-6) e autoridade do registro.
 *  Chave de ponte ou de canal (dev1-rotina, d3-hml, d3c1) nunca entra. */
export function gerarAllowedSigners(agentes) {
  const l = [];
  for (const a of agentes) if (a.situacao === "ativo") for (const d of a.identidades || [])
    if (d.estado === "ativa" && d.finalidade === "commit" && d.assinatura_ed25519 && (d.autoridade ?? "registro") === "registro") l.push(`${a.apelido.toLowerCase()}.${d.nome}@maestro namespaces="git" ${sshEd25519(d.assinatura_ed25519)}`);
  return l.join("\n") + (l.length ? "\n" : "");
}

// ---------------- REGISTRO-AGENTES/2 + operacao (evolução de 22/12/2026, pedido da Joana/Renato) ----------------
// operacao: o que o Maestro precisa para DISTRIBUIR (especialidades, horários, disponibilidade, impedimentos, ramos e função).
// Regra de ouro: operacao só RESTRINGE. Nada aqui concede canal, tipo de ordem, alcance ou limite; quem concede continua sendo
// situacao + papel + ordens + canais + limites + alcance (e a ampliação deles exige autorização verificável, C-4).
export const NATUREZAS = ["desenvolvedor", "sistema"];
export const FUNCOES = ["execucao", "revisao", "auditoria"];
/** separação execução × revisão × auditoria: cada papel tem UMA função, e cada função recebe só o seu tipo de ordem (+ informar e parar) */
export const FUNCAO_DO_PAPEL = { executor: "execucao", infraestrutura: "execucao", revisor: "revisao", auditor: "auditoria", a_definir: null };
export const TIPOS_DA_FUNCAO = { execucao: ["executar", "informar", "parar"], revisao: ["revisar", "informar", "parar"], auditoria: ["auditar", "informar", "parar"] };
export const DISPONIBILIDADES = ["disponivel", "indisponivel", DESCONHECIDO];
export const TIPOS_IMPEDIMENTO = ["ausencia", "conflito_de_interesse", "dependencia", "bloqueio_tecnico", "decisao_pendente", "manutencao"];
/** ramo de entrega exigido pelo distribuidor do D1 (protocolo/maestro/ciclo/entrega.mjs, regra E-6, 040253f) */
export const RAMO_ENTREGA_D1 = "entrega/{ordem}";
const RE_HORA = /^([01]\d|2[0-3]):[0-5]\d$/, RE_DATA = /^\d{4}-\d{2}-\d{2}$/;
const fusoOk = (f) => { try { new Intl.DateTimeFormat("pt-BR", { timeZone: f }); return typeof f === "string" && f.includes("/"); } catch { return false; } };
const minutos = (h) => Number(h.slice(0, 2)) * 60 + Number(h.slice(3));

/** Regras do bloco operacao (O-1 a O-9). Devolve erros. Sem operacao: só erro se o escopo exigir. */
export function validarOperacao(a, escopo) {
  const e = [], E = (m) => e.push(m), O = a.operacao;
  if (a.natureza !== undefined && !NATUREZAS.includes(a.natureza)) E(`natureza deve ser uma de ${NATUREZAS.join(", ")}`);
  if (a.natureza === "sistema" && !(escopo.sistemas && a.id in escopo.sistemas)) E(`sistema ${a.id} fora de escopo.sistemas (só o escopo admite um sistema como agente)`);
  if (O === undefined) { if (escopo.exigir_operacao === true) E("operacao obrigatória (escopo.exigir_operacao): especialidades, horários, disponibilidade, ramos e função"); return e; }
  if (!ehObj(O)) return ["operacao deve ser objeto"];
  chavesPermitidas(O, ["funcao", "especialidades", "horarios", "disponibilidade", "impedimentos", "ramos"], "operacao", e);
  // O-1 função coerente com o papel (separação execução × revisão × auditoria)
  const f = FUNCAO_DO_PAPEL[a.papel];
  if (a.papel === "a_definir") { if (O.funcao !== null) E("operacao.funcao deve ser null enquanto o papel é a_definir"); }
  else if (O.funcao !== f) E(`operacao.funcao deve ser ${f} para o papel ${a.papel} (separação execução × revisão × auditoria)`);
  // O-2 tipos de ordem dentro da função: proposto/novo não recebe tipo de outra função (o legado de agente já ativo vira aviso)
  if (f && ehObj(a.ordens)) {
    const fora = [...(a.ordens.tipos || []), ...(a.ordens.previstos || [])].filter((t) => !TIPOS_DA_FUNCAO[f].includes(t));
    if (fora.length && a.situacao === "proposto") E(`ordens fora da função ${f}: ${[...new Set(fora)].join(", ")} (separação execução × revisão × auditoria)`);
    if ((a.ordens.previstos || []).some((t) => !TIPOS_DA_FUNCAO[f].includes(t))) E(`ordens.previstos fora da função ${f}`);
  }
  // O-3 especialidades do vocabulário do escopo
  const voc = escopo.especialidades || {}, S = O.especialidades;
  if (!ehObj(S)) E("operacao.especialidades deve ser objeto {principal, outras, fonte}");
  else {
    chavesPermitidas(S, ["principal", "outras", "fonte"], "operacao.especialidades", e);
    if (!(S.principal in voc)) E(`especialidade principal "${S.principal}" fora de escopo.especialidades`);
    if (!Array.isArray(S.outras)) E("especialidades.outras deve ser lista (vazia = nenhuma)");
    else {
      for (const x of S.outras) if (!(x in voc)) E(`especialidade "${x}" fora de escopo.especialidades`);
      if (new Set(S.outras).size !== S.outras.length || S.outras.includes(S.principal)) E("especialidades repetidas (a principal não se repete em outras)");
      if (S.outras.length > 5) E("no máximo 5 especialidades além da principal");
    }
    if (!String(S.fonte || "").trim()) E("especialidades.fonte obrigatória (de onde veio a lista)");
  }
  // O-4 horários configuráveis por agente (mesma semântica da janela individual do D4: dias ISO 1 = segunda; ate < de vira a meia-noite)
  const H = O.horarios;
  if (!ehObj(H)) E("operacao.horarios deve ser objeto {fuso, janelas, excecoes, fonte}");
  else {
    chavesPermitidas(H, ["fuso", "janelas", "excecoes", "fonte"], "operacao.horarios", e);
    if (!fusoOk(H.fuso)) E(`horarios.fuso inválido "${H.fuso}" (IANA, ex.: America/Bahia)`);
    if (!Array.isArray(H.janelas)) E("horarios.janelas deve ser lista (vazia = nunca disponível)");
    else H.janelas.forEach((j, i) => {
      const on = `horarios.janelas[${i}]`;
      if (!ehObj(j)) return E(`${on}: não é objeto`);
      chavesPermitidas(j, ["dias", "de", "ate"], on, e);
      if (!Array.isArray(j.dias) || !j.dias.length || j.dias.some((d) => !inteiro(d) || d < 1 || d > 7) || new Set(j.dias).size !== j.dias.length) E(`${on}: dias deve listar 1 (segunda) a 7 (domingo), sem repetir`);
      if (!RE_HORA.test(j.de || "") || !RE_HORA.test(j.ate || "")) E(`${on}: de e ate no formato HH:MM`);
      else if (j.de === j.ate) E(`${on}: de = ate seria janela fechada (retire o dia em vez disso)`);
    });
    if (!Array.isArray(H.excecoes)) E("horarios.excecoes deve ser lista");
    else H.excecoes.forEach((x, i) => { if (!ehObj(x) || !RE_DATA.test(x.data || "") || !String(x.motivo || "").trim()) E(`horarios.excecoes[${i}]: {data AAAA-MM-DD, motivo}`); else chavesPermitidas(x, ["data", "motivo"], `horarios.excecoes[${i}]`, e); });
    if (!String(H.fonte || "").trim()) E("horarios.fonte obrigatória (quem definiu)");
  }
  // O-5 disponibilidade declarada (estado observável: valor + fonte + data)
  const D = O.disponibilidade;
  if (!ehObj(D)) E("operacao.disponibilidade deve ser objeto {estado, desde, motivo, fonte}");
  else {
    chavesPermitidas(D, ["estado", "desde", "motivo", "fonte"], "operacao.disponibilidade", e);
    if (!DISPONIBILIDADES.includes(D.estado)) E(`disponibilidade.estado deve ser um de ${DISPONIBILIDADES.join(", ")}`);
    if (!RE_ISO.test(D.desde || "")) E("disponibilidade.desde deve ser ISO UTC");
    if (D.estado !== "disponivel" && !String(D.motivo || "").trim()) E("disponibilidade sem ser disponivel precisa de motivo");
    if (!String(D.fonte || "").trim()) E("disponibilidade.fonte obrigatória");
  }
  // O-6 impedimentos: temporários ou não, cada um com motivo; podem valer só para alguns tipos de ordem ou áreas
  if (!Array.isArray(O.impedimentos)) E("operacao.impedimentos deve ser lista (vazia = nenhum)");
  else {
    const vistos = new Set();
    O.impedimentos.forEach((x, i) => {
      const on = `impedimentos[${i}]`;
      if (!ehObj(x)) return E(`${on}: não é objeto`);
      chavesPermitidas(x, ["id", "tipo", "desde", "ate", "motivo", "tipos_ordem", "areas", "ref"], on, e);
      if (!RE_ID.test(x.id || "") || vistos.has(x.id)) E(`${on}: id inválido ou repetido`); vistos.add(x.id);
      if (!TIPOS_IMPEDIMENTO.includes(x.tipo)) E(`${on}: tipo deve ser um de ${TIPOS_IMPEDIMENTO.join(", ")}`);
      if (!RE_ISO.test(x.desde || "")) E(`${on}: desde deve ser ISO UTC`);
      if (x.ate !== null && !(RE_ISO.test(x.ate || "") && x.ate > x.desde)) E(`${on}: ate deve ser null (até decisão) ou ISO depois de desde`);
      if (!String(x.motivo || "").trim()) E(`${on}: motivo obrigatório`);
      if (x.tipos_ordem !== undefined && !(Array.isArray(x.tipos_ordem) && x.tipos_ordem.length && x.tipos_ordem.every((t) => (escopo.tipos_de_ordem || []).includes(t)))) E(`${on}: tipos_ordem deve listar tipos do escopo`);
      if (x.areas !== undefined && !(Array.isArray(x.areas) && x.areas.length && x.areas.every((t) => t in voc))) E(`${on}: areas deve listar especialidades do escopo`);
    });
  }
  // O-7 ramos: trabalho só o que o alcance JÁ dá (operacao não concede escrita); entrega compatível com o distribuidor do D1
  const Rm = O.ramos;
  if (!ehObj(Rm)) E("operacao.ramos deve ser objeto {trabalho, entrega, repositorios_entrega}");
  else {
    chavesPermitidas(Rm, ["trabalho", "entrega", "repositorios_entrega"], "operacao.ramos", e);
    const escrita = (a.alcance || []).flatMap((x) => (x?.escrita_ramos || []).map((p) => [x.repositorio, p]));
    if (!Array.isArray(Rm.trabalho)) E("ramos.trabalho deve ser lista");
    else for (const p of Rm.trabalho) if (!escrita.some(([, q]) => q === p)) E(`ramos.trabalho "${p}" não está no alcance de escrita (operacao não concede escrita)`);
    if (Rm.entrega !== null) {
      if (typeof Rm.entrega !== "string" || (Rm.entrega.match(/\{ordem\}/g) || []).length !== 1 || !Rm.entrega.endsWith("{ordem}")) E("ramos.entrega deve terminar com {ordem} (uma vez) ou ser null");
      else {
        const pre = Rm.entrega.slice(0, -"{ordem}".length);
        const doAgente = (Rm.trabalho || []).some((p) => p.endsWith("*") && pre.startsWith(p.slice(0, -1)));
        if (Rm.entrega !== RAMO_ENTREGA_D1 && !doAgente) E(`ramos.entrega "${Rm.entrega}" não é o do D1 (${RAMO_ENTREGA_D1}) nem um ramo de trabalho do próprio agente`);
      }
      if (!Array.isArray(Rm.repositorios_entrega) || !Rm.repositorios_entrega.length) E("ramos.repositorios_entrega deve listar onde o agente entrega");
      else for (const r of Rm.repositorios_entrega) {
        const cfg = (escopo.repositorios || {})[r];
        if (!cfg) E(`ramos.repositorios_entrega: ${r} fora do escopo`);
        else if (!(ESCRITA_POR_PAPEL[a.papel] || []).includes(cfg.classe)) E(`ramos.repositorios_entrega: ${a.papel} não entrega em repositório de ${cfg.classe} (${r})`);
        else if (typeof Rm.entrega === "string" && !(a.alcance || []).some((x) => x?.repositorio === r && (x.escrita_ramos || []).some((p) => casaRamo(p, Rm.entrega.replace("{ordem}", "ord-20261222-exemplo1")))))
          E(`ramos.repositorios_entrega: ${r} fora do alcance do agente (sem escrita do ramo de entrega ${Rm.entrega})`);
      }
    } else if (Rm.repositorios_entrega !== undefined && !(Array.isArray(Rm.repositorios_entrega) && !Rm.repositorios_entrega.length)) E("ramos.entrega null não tem repositorios_entrega");
  }
  return e;
}

/** Avisos (não bloqueiam): legado de agente já ativo/suspenso com tipo de ordem fora da sua função, e ramo de entrega sem escrita no alcance. */
export function avisosOperacao(a) {
  const w = [], f = FUNCAO_DO_PAPEL[a.papel], O = a.operacao;
  if (f && a.situacao !== "proposto") {
    const fora = (a.ordens?.tipos || []).filter((t) => !TIPOS_DA_FUNCAO[f].includes(t));
    if (fora.length) w.push(`${a.apelido}: tipos ${fora.join(", ")} fora da função ${f} (legado; o distribuidor do D1 já não usa; reduzir depende do Renato)`);
  }
  if (O?.ramos?.entrega) for (const r of O.ramos.repositorios_entrega || []) {
    const c = compatibilidadeRamo(a, r, "ORD-20261222-EXEMPLO1");
    if (!c.d1) w.push(`${a.apelido}: em ${r}, ${c.motivos_d1.join("; ")}`);
  }
  return w;
}

/** Minuto da semana (0..10079, segunda 00:00 = 0) de um instante no fuso dado. */
function minutoDaSemana(t, fuso) {
  const p = Object.fromEntries(new Intl.DateTimeFormat("en-US", { timeZone: fuso, weekday: "short", hour: "2-digit", minute: "2-digit", hourCycle: "h23", year: "numeric", month: "2-digit", day: "2-digit" }).formatToParts(t).map((x) => [x.type, x.value]));
  const dia = ["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"].indexOf(p.weekday) + 1;
  return { dia, minuto: (dia - 1) * 1440 + Number(p.hour) * 60 + Number(p.minute), data: `${p.year}-${p.month}-${p.day}` };
}
/** Conjunto de minutos da semana cobertos pelas janelas (ate < de atravessa a meia-noite, como no D4). */
export function minutosCobertos(horarios) {
  const s = new Set();
  if (!horarios) { for (let m = 0; m < 10080; m++) s.add(m); return s; }   // sem o bloco = sem restrição de horário (como antes)
  for (const j of horarios.janelas || []) {
    const de = minutos(j.de), ate = minutos(j.ate);
    for (const d of j.dias) { const b = (d - 1) * 1440, fim = ate > de ? ate : ate + 1440; for (let m = de; m < fim; m++) s.add((b + m) % 10080); }
  }
  return s;
}
/** Dentro do horário do agente em `agora`? (exceção do dia fecha o dia inteiro; sem operacao = sem restrição) */
export function dentroDoHorario(a, agora) {
  const H = a.operacao?.horarios; if (!H) return { dentro: true, motivo: "sem horário cadastrado (sem restrição)" };
  const t = new Date(agora), x = minutoDaSemana(t, H.fuso);
  const exc = (H.excecoes || []).find((y) => y.data === x.data);
  if (exc) return { dentro: false, motivo: `exceção de ${x.data}: ${exc.motivo}` };
  return minutosCobertos(H).has(x.minuto) ? { dentro: true, motivo: "dentro do horário" } : { dentro: false, motivo: `fora do horário (${H.fuso})` };
}
/** Impedimentos vigentes em `agora` (para um tipo de ordem e área, se informados). */
export function impedimentosVigentes(a, agora, { tipo, area } = {}) {
  const t = new Date(agora).toISOString();
  return (a.operacao?.impedimentos || []).filter((x) => x.desde <= t && (x.ate === null || t < x.ate)
    && (!x.tipos_ordem || !tipo || x.tipos_ordem.includes(tipo)) && (!x.areas || !area || x.areas.includes(area)));
}
/** O que a operação do agente permite em `agora`: true, false ou desconhecido, com motivos. Nunca concede: só restringe. */
export function avaliarOperacao(a, agora, ctx = {}) {
  if (!a.operacao) return { valor: true, motivos: [] };
  const m = [], h = dentroDoHorario(a, agora), D = a.operacao.disponibilidade || {}, imp = impedimentosVigentes(a, agora, ctx);
  if (!h.dentro) m.push(h.motivo);
  if (D.estado === "indisponivel") m.push(`indisponível desde ${D.desde}: ${D.motivo}`);
  else if (D.estado !== "disponivel") m.push("disponibilidade desconhecida");
  for (const x of imp) m.push(`impedimento ${x.id} (${x.tipo}): ${x.motivo}`);
  const valor = e3(h.dentro, D.estado === "disponivel" ? true : D.estado === "indisponivel" ? false : DESCONHECIDO, imp.length ? false : true);
  return { valor, motivos: m };
}
/** Limites de acionamento além do teto de 24 h: simultâneas e intervalo mínimo. uso = { em24, vivas, ultimo_em } */
export function conferirLimites(a, uso = {}, agora = new Date()) {
  const L = a.limites || {}, m = [];
  if (inteiro(L.teto_24h) && (uso.em24 ?? 0) >= L.teto_24h) m.push(`teto de ${L.teto_24h} acionamentos em 24 h atingido`);
  if (inteiro(L.max_simultaneas) && (uso.vivas ?? 0) >= L.max_simultaneas) m.push(`${uso.vivas} ordem(ns) viva(s): máximo de ${L.max_simultaneas} simultânea(s)`);
  if (inteiro(L.intervalo_min) && uso.ultimo_em && new Date(agora) - new Date(uso.ultimo_em) < L.intervalo_min * 6e4) m.push(`intervalo mínimo de ${L.intervalo_min} min desde o último acionamento`);
  return { ok: !m.length, motivos: m };
}
/** Ramo que o agente usa para entregar a ordem num repositório, e se ele passa no E-6 do D1 (040253f) e na regra do D4 (467dbe4). */
export function compatibilidadeRamo(a, repo, ordem) {
  const cod = String(ordem).toLowerCase(), Rm = a.operacao?.ramos || {}, ramo = Rm.entrega ? Rm.entrega.replace("{ordem}", cod) : null;
  const escrita = (a.alcance || []).filter((x) => x?.repositorio === repo).flatMap((x) => x.escrita_ramos || []);
  const noAlcance = !!ramo && escrita.some((p) => casaRamo(p, ramo));
  const motivos_d1 = [], motivos_d4 = [];
  if (!ramo) motivos_d1.push("sem ramo de entrega (função sem entrega de código)");
  else {
    if (ramo !== "entrega/" + cod) motivos_d1.push(`E-6 do D1 exige entrega/${cod}, o agente declara ${ramo}`);
    if (!escrita.some((p) => casaRamo(p, "entrega/" + cod))) motivos_d1.push(`entrega/${cod} fora do alcance de escrita em ${repo} (incluir entrega/ord-* é ampliação: exige autorização do Renato)`);
  }
  if (!ramo) motivos_d4.push("sem ramo de entrega");
  else { if (!noAlcance) motivos_d4.push("ramo fora do alcance do agente"); if (!ramo.endsWith(cod)) motivos_d4.push("ramo não termina com o código da ordem"); }
  return { agente: a.id, repo, ordem, ramo, d1: !motivos_d1.length, d4: !motivos_d4.length, motivos_d1, motivos_d4 };
}
/** Separação na cadeia de uma entrega: executor, revisor e auditor distintos, cada um na sua função, sem identidade em comum. */
export function conferirSeparacao(cadeia, agentes) {
  const por = new Map(agentes.map((a) => [a.id, a])), m = [], quem = Object.entries(cadeia).filter(([, id]) => id);
  for (const [f, id] of quem) {
    const a = por.get(id); if (!a) { m.push(`${id} não está no Registro`); continue; }
    if (FUNCAO_DO_PAPEL[a.papel] !== f) m.push(`${a.apelido} (${a.papel}) não faz ${f}`);
  }
  const ids = quem.map(([, id]) => id);
  if (new Set(ids).size !== ids.length) m.push("o mesmo agente em duas funções da cadeia");
  const imp = (id) => new Set((por.get(id)?.identidades || []).filter((d) => d?.impressao && !["substituida", "revogada"].includes(d.estado)).map((d) => d.impressao));
  for (let i = 0; i < ids.length; i++) for (let j = i + 1; j < ids.length; j++) for (const x of imp(ids[i])) if (imp(ids[j]).has(x)) m.push(`${ids[i]} e ${ids[j]} usam a mesma identidade (${x.slice(0, 8)}…)`);
  return { ok: !m.length, motivos: m };
}
/** rt.especialidades no formato do distribuidor do D1 ({ id: { areas: [principal, ...outras] } }) — substitui a proposta de cenarios.mjs. */
export function gerarEspecialidades(agentes) {
  const o = {};
  for (const a of agentes) if (a.operacao?.especialidades && a.situacao !== "revogado") o[a.id] = { areas: [a.operacao.especialidades.principal, ...a.operacao.especialidades.outras] };
  return o;
}
/** Janela individual no formato do D4 (perfilDe: { dias, de, ate }): só quando há UMA janela; senão null com o motivo. */
export function janelaD4(a) {
  const H = a.operacao?.horarios;
  if (!H) return { janela: undefined, motivo: "sem horário: o D4 trata como fechada" };
  if (H.fuso !== "America/Bahia") return { janela: null, motivo: `o perfil do D4 usa America/Bahia; o agente usa ${H.fuso}` };
  if (H.janelas.length !== 1) return { janela: null, motivo: `${H.janelas.length} janelas: o perfil do D4 tem uma só` };
  const j = H.janelas[0]; return { janela: { dias: [...j.dias].sort(), de: j.de, ate: j.ate }, motivo: "ok" };
}
/** Perfil operacional de todos (para a Joana, a prévia e o distribuidor): o que cada um faz, quando, por onde e por que não. */
export function gerarOperacao(agentes, agora) {
  return agentes.map((a) => {
    const ac = avaliarAcionamento(a, { valor: true }, agora);
    return { id: a.id, apelido: a.apelido, natureza: a.natureza || "desenvolvedor", papel: a.papel, funcao: a.operacao?.funcao ?? null, situacao: a.situacao,
      especialidades: a.operacao?.especialidades ? [a.operacao.especialidades.principal, ...a.operacao.especialidades.outras] : [],
      horarios: a.operacao?.horarios ?? null, disponibilidade: a.operacao?.disponibilidade ?? null, impedimentos: a.operacao?.impedimentos ?? [],
      tipos: a.ordens?.tipos || [], previstos: a.ordens?.previstos || [], limites: a.limites, ramos: a.operacao?.ramos ?? null,
      canais: (a.canais || []).map((c) => ({ id: c.id, modo: c.modo, configurado: c.configurado, habilitado: c.habilitado?.valor, irregularidade: c.irregularidade || null })),
      acionavel_com_janela_aberta: ac.acionavel, motivos: [...new Set((ac.canais || []).flatMap((c) => c.motivos).concat(ac.motivos || []))], avisos: avisosOperacao(a) };
  });
}
