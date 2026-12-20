// Registro de Agentes do Maestro — núcleo (REGISTRO-AGENTES/1). DEV102, D7, PREPARAÇÃO: nada aqui é lido pela Central nem implantado.
// Sem dependências: Node 20+ (node:crypto). Só dado PÚBLICO: chaves públicas, alcance, limites e histórico. Nenhum segredo.
//
// O registro é a fonte única de: identidade individual (chaves e impressão), permissão mínima por repositório, canal,
// tipos de ordem, limites da JANELA/2 e histórico (cadastro, ativação, rotação, suspensão, revogação). Os geradores
// devolvem os formatos que o Maestro já usa (central_politica, central_prazo_agente, ALCANCE do roteamento, delegação),
// para a migração ser gradual: primeiro comparar, depois consumir.
import crypto from "node:crypto";

export const VERSAO = "REGISTRO-AGENTES/1";
export const SITUACOES = ["proposto", "ativo", "suspenso", "revogado"];
export const PAPEIS = ["executor", "revisor", "auditor", "infraestrutura"];
export const ESTADOS_IDENTIDADE = ["ativa", "pendente", "nao_declarada", "substituida", "revogada"];
export const MODOS_CANAL = ["ponte_v2", "mcanal", "webhook", "github_dispatch", "rotina_api", "manual"];
export const ACOES = ["cadastro", "ativacao", "suspensao", "reativacao", "revogacao", "rotacao_chave", "alcance", "limites", "canal", "ordens", "importacao"];
const RE_ID = /^[a-z0-9][a-z0-9-]{1,39}$/;
const RE_REPO = /^[a-z0-9][a-z0-9-]{0,38}\/[A-Za-z0-9._-]{1,100}$/;
const RE_ISO = /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}(\.\d{1,3})?Z$/;
const RE_HEX32 = /^[0-9a-f]{32}$/;
const RE_RAMO = /^[A-Za-z0-9._\/*-]{1,120}$/;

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
export function impressao(assinaturaPem, cifraPem) {
  const partes = [der(assinaturaPem)]; if (cifraPem) partes.push(der(cifraPem));
  return crypto.createHash("sha256").update(Buffer.concat(partes)).digest("hex").slice(0, 32);
}

const ehObj = (x) => x !== null && typeof x === "object" && !Array.isArray(x);
const inteiro = (x) => Number.isInteger(x);
function chavesPermitidas(o, permitidas, onde, erros) {
  for (const k of Object.keys(o)) if (!permitidas.includes(k) && !k.startsWith("_")) erros.push(`${onde}: campo desconhecido "${k}"`);
}

/** Valida UM cadastro. Devolve a lista de erros (vazia = válido). `escopo` = escopo.json. */
export function validarAgente(a, escopo, nomeArquivo) {
  const e = [], E = (m) => e.push(m);
  if (!ehObj(a)) return ["cadastro não é um objeto JSON"];
  chavesPermitidas(a, ["versao", "id", "apelido", "papel", "situacao", "emissor_pts", "identidades", "alcance", "alcance_negado", "canal", "ordens", "limites", "historico"], a.id || "?", e);
  if (a.versao !== VERSAO) E(`versao deve ser ${VERSAO}`);
  if (!RE_ID.test(a.id || "")) E("id inválido (a-z, 0-9 e hífen, 2 a 40)");
  if (nomeArquivo && nomeArquivo !== `${a.id}.json`) E(`o arquivo deve se chamar ${a.id}.json`);
  if (typeof a.apelido !== "string" || !/^D\d{1,2}$/.test(a.apelido)) E("apelido deve ser D<n>");
  if (!PAPEIS.includes(a.papel)) E(`papel deve ser um de ${PAPEIS.join(", ")}`);
  if (!SITUACOES.includes(a.situacao)) E(`situacao deve ser uma de ${SITUACOES.join(", ")}`);
  if (a.emissor_pts !== null && !RE_ID.test(a.emissor_pts || "")) E("emissor_pts inválido (ou null)");

  // identidades
  if (!Array.isArray(a.identidades)) E("identidades deve ser lista");
  const ids = a.identidades || [], nomesAtivos = new Set();
  ids.forEach((d, i) => {
    const on = `identidades[${i}]`;
    if (!ehObj(d)) return E(`${on}: não é objeto`);
    chavesPermitidas(d, ["nome", "estado", "assinatura_ed25519", "cifra_x25519", "impressao", "criada_em", "valida_ate", "encerrada_em", "motivo", "fonte"], on, e);
    if (!RE_ID.test(d.nome || "")) E(`${on}: nome inválido`);
    if (d.estado === "ativa") { if (nomesAtivos.has(d.nome)) E(`${on}: duas identidades ativas com o nome ${d.nome}`); nomesAtivos.add(d.nome); }
    if (!ESTADOS_IDENTIDADE.includes(d.estado)) E(`${on}: estado deve ser um de ${ESTADOS_IDENTIDADE.join(", ")}`);
    const temChave = d.assinatura_ed25519 != null;
    if (["ativa", "nao_declarada"].includes(d.estado) && !temChave) E(`${on}: identidade ${d.estado} precisa da chave pública de assinatura`);
    if (d.estado === "pendente" && (temChave || d.impressao)) E(`${on}: identidade pendente não tem chave nem impressão (é gerada no aparelho do Renato)`);
    if (temChave) {
      try { if (tipoChave(d.assinatura_ed25519) !== "ed25519") E(`${on}: assinatura_ed25519 não é Ed25519`); } catch { E(`${on}: assinatura_ed25519 ilegível`); }
      if (d.cifra_x25519 != null) { try { if (tipoChave(d.cifra_x25519) !== "x25519") E(`${on}: cifra_x25519 não é X25519`); } catch { E(`${on}: cifra_x25519 ilegível`); } }
      try { if (d.impressao !== impressao(d.assinatura_ed25519, d.cifra_x25519)) E(`${on}: impressão não confere com as chaves`); } catch { /* já acusado */ }
      if (/PRIVATE/.test(String(d.assinatura_ed25519) + String(d.cifra_x25519))) E(`${on}: chave PRIVADA no registro`);
    } else if (d.impressao != null && !RE_HEX32.test(d.impressao)) E(`${on}: impressão deve ter 32 hex`);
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
  const vistos = new Set();
  (a.alcance || []).forEach((x, i) => {
    const on = `alcance[${i}]`;
    if (!ehObj(x)) return E(`${on}: não é objeto`);
    chavesPermitidas(x, ["repositorio", "leitura", "escrita_ramos", "canal_ramos", "prova"], on, e);
    if (!conferirRepo(x.repositorio, on)) return;
    if (vistos.has(x.repositorio)) E(`${on}: ${x.repositorio} repetido`); vistos.add(x.repositorio);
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
        } else if (!(cfg.ramos_canal || []).some((q) => p === q || casaRamo(q, p.replace(/\*+/g, "x")))) E(`${on}: "${p}" não é ramo de canal de ${x.repositorio}`);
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
    chavesPermitidas(x, ["repositorio", "prova"], on, e);
    if (!RE_REPO.test(x.repositorio || "")) E(`${on}: repositorio fora do formato dono/nome`);
    if (vistos.has(x.repositorio)) E(`${on}: ${x.repositorio} está no alcance e no alcance_negado`);
    if (!(ehObj(x.prova) && String(x.prova.ref || "").trim() && RE_ISO.test(x.prova.em || ""))) E(`${on}: alcance negado só entra com prova {ref, em}`);
  });

  // canal
  const c = a.canal;
  if (!ehObj(c)) E("canal deve ser objeto");
  else {
    chavesPermitidas(c, ["modo", "ligado", "repositorio", "ref", "chave", "identidade"], "canal", e);
    if (!MODOS_CANAL.includes(c.modo)) E(`canal.modo deve ser um de ${MODOS_CANAL.join(", ")}`);
    if (typeof c.ligado !== "boolean") E("canal.ligado deve ser booleano");
    if (c.repositorio != null) conferirRepo(c.repositorio, "canal");
    if (c.identidade != null && !ids.some((d) => d && d.nome === c.identidade)) E(`canal.identidade "${c.identidade}" não existe em identidades`);
    if (c.modo === "mcanal" && !(c.repositorio && c.ref && c.chave && c.identidade)) E("canal mcanal precisa de repositorio, ref (tag protegida), chave e identidade");
    if (c.ligado && c.identidade && !ativas.some((d) => d.nome === c.identidade)) E("canal ligado com identidade que não está ativa");
  }

  // ordens
  if (!ehObj(a.ordens) || !Array.isArray(a.ordens.tipos)) E("ordens.tipos deve ser lista");
  else {
    chavesPermitidas(a.ordens, ["tipos"], "ordens", e);
    for (const t of a.ordens.tipos) if (!(escopo.tipos_de_ordem || []).includes(t)) E(`ordens.tipos: "${t}" desconhecido`);
    if (new Set(a.ordens.tipos).size !== a.ordens.tipos.length) E("ordens.tipos repetido");
    if (a.papel === "auditor" && a.ordens.tipos.some((t) => ["executar", "revisar"].includes(t))) E("auditor não recebe executar nem revisar (R-PTS-09, E-N7)");
    if (a.situacao === "proposto" && a.ordens.tipos.some((t) => t !== "informar" && t !== "parar")) E("agente proposto só recebe informar ou parar");
  }

  // limites (JANELA/2 + prazo por agente)
  const L = a.limites, D = escopo.limites_duros || {};
  if (!ehObj(L)) E("limites deve ser objeto");
  else {
    chavesPermitidas(L, ["teto_24h", "max_janela", "custo_brl_acionamento", "orcamento_brl_24h", "bloqueado", "motivo", "obs", "prazo_sessao_min", "sem_recebida_min"], "limites", e);
    const faixa = (k, obrig) => {
      if (L[k] === undefined && !obrig) return;
      const [lo, hi] = D[k] || [-Infinity, Infinity];
      if (!inteiro(L[k]) || L[k] < lo || L[k] > hi) E(`limites.${k} deve ser inteiro entre ${lo} e ${hi}`);
    };
    faixa("teto_24h", true); faixa("max_janela", true); faixa("prazo_sessao_min", false); faixa("sem_recebida_min", false);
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
      chavesPermitidas(h, ["seq", "em", "acao", "por", "ref", "detalhe"], on, e);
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
      if (c && c.ligado) E("agente revogado com canal ligado");
    }
    for (const d of ids) if (d && d.estado === "revogada" && !a.historico.some((h) => h.acao === "revogacao" || h.acao === "rotacao_chave" || h.acao === "importacao")) E(`identidade ${d.nome} revogada sem registro no histórico`);
  }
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
  return e;
}

/** Migração e auditoria: o histórico só cresce, identidade encerrada não volta, agente não some (revoga-se). */
export function compararComBase(base, atual) {
  const e = [], mb = new Map(base.map((a) => [a.id, a])), ma = new Map(atual.map((a) => [a.id, a]));
  for (const [id, b] of mb) {
    const a = ma.get(id);
    if (!a) { e.push(`${id}: cadastro apagado (agente não se apaga: revoga-se)`); continue; }
    const hb = b.historico || [], ha = a.historico || [];
    if (ha.length < hb.length || hb.some((h, i) => JSON.stringify(h) !== JSON.stringify(ha[i]))) e.push(`${id}: histórico reescrito (só pode crescer)`);
    const novas = ha.slice(hb.length);
    const mudou = (k) => JSON.stringify(b[k]) !== JSON.stringify(a[k]);
    const exige = (cond, acoes, o) => { if (cond && !novas.some((h) => acoes.includes(h.acao))) e.push(`${id}: ${o} mudou sem registro no histórico (${acoes.join(" ou ")})`); };
    exige(mudou("alcance") || mudou("alcance_negado"), ["alcance"], "alcance");
    exige(mudou("limites"), ["limites", "suspensao", "reativacao", "ativacao", "revogacao"], "limites");
    exige(mudou("canal"), ["canal", "ativacao", "suspensao", "revogacao", "rotacao_chave"], "canal");
    exige(mudou("ordens"), ["ordens", "ativacao"], "ordens");
    exige(mudou("identidades"), ["rotacao_chave", "revogacao", "ativacao"], "identidades");
    exige(b.situacao !== a.situacao, ["ativacao", "suspensao", "reativacao", "revogacao"], "situacao");
    if (b.situacao === "revogado" && a.situacao !== "revogado") e.push(`${id}: agente revogado não volta (cadastre um id novo)`);
    for (const db of b.identidades || []) {
      const da = (a.identidades || []).find((x) => x.nome === db.nome && x.impressao === db.impressao);
      if (!da) { if (db.estado !== "pendente") e.push(`${id}: identidade ${db.nome} sumiu (encerra-se, não se apaga)`); continue; }
      if (["substituida", "revogada"].includes(db.estado) && da.estado !== db.estado) e.push(`${id}: identidade ${db.nome} encerrada voltou a ${da.estado}`);
    }
  }
  return e;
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
    const al = (a.alcance || []).filter((x) => x.prova), ng = a.alcance_negado || [];
    o[a.id] = { alcanca: al.map((x) => x.repositorio), nao_alcanca: ng.map((x) => x.repositorio),
      evidencia: [...al.map((x) => x.prova.ref), ...ng.map((x) => x.prova.ref)].join("; ") || "nenhuma prova de alcance registrada" };
  }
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
