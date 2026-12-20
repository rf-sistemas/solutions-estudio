#!/usr/bin/env node
// Registro de Agentes — linha de comando (DEV102, D7). Só lê arquivos e o git; não chama rede, banco nem GitHub.
//   node registro-agentes/registro.mjs validar [--base <ref git>]           confere cada cadastro, o conjunto e (com --base) que o histórico só cresce
//   node registro-agentes/registro.mjs gerar politica|prazo|alcance|delegacao|acionamento|allowed_signers  imprime o formato que o Maestro já usa
//   node registro-agentes/registro.mjs comparar --estudio <clone> [--canal <clone do maestro-canal>] [--roteamento <arquivo roteamento.ts>]
//        [--hml <leitura REGISTRO-HML/1>]  compara o que o registro gera com o que está hoje nas fontes (migração gradual: fase M1, só leitura)
import fs from "node:fs"; import path from "node:path"; import crypto from "node:crypto"; import { execFileSync } from "node:child_process";
import { fileURLToPath } from "node:url";
import * as R from "./registro-core.mjs";

const AQUI = path.dirname(fileURLToPath(import.meta.url));
const arg = (n) => { const i = process.argv.indexOf("--" + n); return i > 0 ? process.argv[i + 1] : null; };
const lerJson = (p) => JSON.parse(fs.readFileSync(p, "utf8"));
const ordem = (a) => Number(String(a.apelido || "").slice(1)) || 999;

export function carregar(dir = AQUI) {
  const escopo = lerJson(path.join(dir, "escopo.json"));
  const pasta = path.join(dir, "agentes");
  const itens = fs.readdirSync(pasta).filter((f) => f.endsWith(".json")).sort().map((f) => {
    try { return { arquivo: f, agente: lerJson(path.join(pasta, f)) }; } catch (e) { return { arquivo: f, agente: null, erro: "JSON ilegível: " + e.message }; }
  });
  itens.sort((x, y) => ordem(x.agente || {}) - ordem(y.agente || {}));
  return { escopo, itens, agentes: itens.map((x) => x.agente).filter(Boolean) };
}

const gitEm = (raiz) => (...a) => execFileSync("git", ["-C", raiz, ...a], { encoding: "utf8", stdio: ["ignore", "pipe", "pipe"] });
/** Cadastros do registro num commit. Base inexistente ou sem registro = ERRO (C-3: nunca "nada a comparar"). */
export function carregarBase(ref, raiz) {
  const git = gitEm(raiz);
  try { git("rev-parse", "--verify", "--quiet", `${ref}^{commit}`); } catch { throw new Error(`base inexistente: ${ref}`); }
  let lista = "";
  try { lista = git("ls-tree", "--name-only", `${ref}:registro-agentes/agentes`); } catch { throw new Error(`base sem registro-agentes/agentes: ${ref}`); }
  return lista.split("\n").filter((f) => f.endsWith(".json")).map((f) => JSON.parse(git("show", `${ref}:registro-agentes/agentes/${f}`)));
}
const lerOpcional = (p) => { try { return fs.readFileSync(p); } catch { return null; } };
export function carregarPasskey(dir = AQUI) { const t = lerOpcional(path.join(dir, "..", "custodia", "renato-passkey.json")); try { return t ? JSON.parse(t) : null; } catch { return null; } }
export function carregarCorrecoes(dir = AQUI) { const t = lerOpcional(path.join(dir, "CORRECOES-HISTORICO.json")); return t ? JSON.parse(t).correcoes || [] : []; }
export function carregarAncora(dir = AQUI) { const t = lerOpcional(path.join(dir, "ANCORA.json")); return t ? JSON.parse(t) : null; }

/** Valida os cadastros e, com base (ou com a âncora), a CADEIA commit a commit desde a base (C-3):
 *  base precisa existir e ser ancestral do HEAD; base anterior à âncora é recusada; em cada passo: histórico só cresce, datas não
 *  passam do commit, ampliação só com autorização verificável e escopo.json só em commit próprio. Depois, HEAD × árvore de trabalho. */
export function validarTudo(dir = AQUI, base = null, opcoes = {}) {
  const { escopo, itens, agentes } = carregar(dir), erros = [];
  for (const x of itens) {
    if (x.erro) { erros.push(`${x.arquivo}: ${x.erro}`); continue; }
    for (const m of R.validarAgente(x.agente, escopo, x.arquivo)) erros.push(`${x.arquivo}: ${m}`);
  }
  erros.push(...R.validarConjunto(agentes));
  const ancora = carregarAncora(dir), ref = base || ancora?.commit || null;
  if (ref) {
    const raiz = path.resolve(dir, ".."), git = gitEm(raiz), ler = (rel) => lerOpcional(path.join(dir, rel));
    const ctx = { passkey: opcoes.passkey !== undefined ? opcoes.passkey : carregarPasskey(dir), ler, correcoes: opcoes.correcoes || [] };
    try {
      carregarBase(ref, raiz);
      try { git("merge-base", "--is-ancestor", ref, "HEAD"); } catch { throw new Error(`base ${ref} não é ancestral do HEAD (ramo reescrito?)`); }
      if (ancora?.commit && !opcoes.correcoes) { try { git("merge-base", "--is-ancestor", ancora.commit, ref); } catch { throw new Error(`base ${ref} é anterior à âncora ${ancora.commit.slice(0, 12)} (o histórico antes dela foi regravado uma única vez: use a âncora ou o comando correcoes)`); } }
      const commits = git("rev-list", "--reverse", `${ref}..HEAD`, "--", "registro-agentes").split("\n").filter(Boolean);
      let correcoesPendentes = ctx.correcoes; // a regravação única vale só no primeiro passo que mexe em cadastros
      for (const c of commits) {
        const arqs = git("diff-tree", "--no-commit-id", "--name-only", "-r", `${c}^`, c).split("\n").filter(Boolean);
        if (arqs.includes("registro-agentes/escopo.json") && arqs.some((f) => f.startsWith("registro-agentes/agentes/"))) erros.push(`${c.slice(0, 7)}: escopo.json mudou no mesmo commit que cadastros (C-4: escopo em commit próprio)`);
        if (!arqs.some((f) => f.startsWith("registro-agentes/agentes/"))) continue;
        const tempo = new Date(git("show", "-s", "--format=%cI", c).trim()).toISOString().replace(/\.\d{3}Z$/, "Z");
        const passoCtx = { ...ctx, tempo, correcoes: correcoesPendentes }; correcoesPendentes = [];
        for (const m of R.compararComBase(carregarBase(`${c}^`, raiz), carregarBase(c, raiz), passoCtx)) erros.push(`${c.slice(0, 7)}: ${m}`);
      }
      const agora = opcoes.agora || new Date().toISOString().replace(/\.\d{3}Z$/, "Z");
      for (const m of R.compararComBase(carregarBase("HEAD", raiz), agentes, { ...ctx, tempo: agora, correcoes: correcoesPendentes })) erros.push(`árvore de trabalho: ${m}`);
    } catch (e) { erros.push(e.message); }
  }
  return { ok: erros.length === 0, agentes: agentes.length, base: ref, erros };
}

// ---------------- comparação com as fontes atuais (fase M1) ----------------
const canon = (x) => Array.isArray(x) ? x.map(canon) : x && typeof x === "object" ? Object.fromEntries(Object.keys(x).sort().map((k) => [k, canon(x[k])])) : x;
const igual = (a, b) => JSON.stringify(canon(a)) === JSON.stringify(canon(b));
const conjunto = (l) => [...new Set(l)].sort();
export function jsonDoSql(sql, chave) {
  const m = sql.match(new RegExp(`'${chave}',\\s*'(\\{[\\s\\S]*?\\})'::jsonb`));
  return m ? JSON.parse(m[1].replace(/''/g, "'")) : null;
}
export function alcanceDoTs(ts) {
  const o = {}, re = /"([a-z0-9-]+)":\s*\{\s*alcanca:\s*\[([^\]]*)\],\s*nao_alcanca:\s*\[([^\]]*)\]/g, lista = (s) => [...s.matchAll(/"([^"]+)"/g)].map((m) => m[1]);
  for (const m of ts.matchAll(re)) o[m[1]] = { alcanca: lista(m[2]), nao_alcanca: lista(m[3]) };
  return Object.keys(o).length ? o : null;
}
const der = (pem) => crypto.createPublicKey(pem).export({ type: "spki", format: "der" }).toString("base64");

export function comparar({ estudio, canal, roteamento, hml, hmlMaxIdadeH, agora }, dir = AQUI) {
  const { escopo, agentes } = carregar(dir), itens = [];
  const item = (fonte, situacao, detalhe) => itens.push({ fonte, situacao, ...(detalhe ? { detalhe } : {}) });
  const ler = (p) => { try { return fs.readFileSync(p, "utf8"); } catch { return null; } };

  // 1. central_politica (JANELA/2)
  const sqlJ = estudio && ler(path.join(estudio, "supabase/pts_hml_janela2_g1eb1t.sql")), pol = sqlJ && jsonDoSql(sqlJ, "central_politica");
  if (!pol) item("central_politica", "indisponivel", "supabase/pts_hml_janela2_g1eb1t.sql não encontrado");
  else { const g = R.gerarPolitica(agentes); for (const k of conjunto([...Object.keys(pol), ...Object.keys(g)])) item(`central_politica.${k}`, igual(pol[k], g[k]) ? "igual" : "divergente", igual(pol[k], g[k]) ? null : { fonte: pol[k] ?? null, registro: g[k] ?? null }); }

  // 2. central_prazo_agente (canal do D3)
  const sqlP = canal && ler(path.join(canal, "central/prazo-por-agente.sql")), prazo = sqlP && jsonDoSql(sqlP, "central_prazo_agente");
  if (!prazo) item("central_prazo_agente", "indisponivel", "maestro-canal/central/prazo-por-agente.sql não encontrado (--canal)");
  else { const g = R.gerarPrazo(agentes, escopo); item("central_prazo_agente", igual(prazo, g) ? "igual" : "divergente", igual(prazo, g) ? null : { fonte: prazo, registro: g }); }

  // 3. delegação da Joana
  const ch = estudio && ler(path.join(estudio, "custodia/chaves-ordens.json")), dj = ch && JSON.parse(ch).delegacoes?.joana;
  if (!dj) item("delegacoes.joana", "indisponivel", "custodia/chaves-ordens.json não encontrado");
  else {
    const g = R.gerarDelegacao(agentes, escopo), f = { para: conjunto(dj.para || []), tipos_por_agente: dj.tipos_por_agente || {} }, gg = { para: conjunto(g.para), tipos_por_agente: g.tipos_por_agente };
    item("delegacoes.joana", igual(f, gg) ? "igual" : "divergente", igual(f, gg) ? null : { fonte: f, registro: gg });
  }

  // 4. ALCANCE do roteamento (mcp-estudio v2.5 do D1, não implantado)
  const ts = roteamento && ler(roteamento), al = ts && alcanceDoTs(ts);
  if (!al) item("roteamento.ALCANCE", "indisponivel", "roteamento.ts não informado ou sem tabela ALCANCE (--roteamento)");
  else {
    const g = R.gerarAlcance(agentes);
    for (const k of conjunto([...Object.keys(al), ...Object.keys(g)])) {
      const f = al[k] && { alcanca: conjunto(al[k].alcanca), nao_alcanca: conjunto(al[k].nao_alcanca) }, r = g[k] && { alcanca: conjunto(g[k].alcanca), nao_alcanca: conjunto(g[k].nao_alcanca) };
      const extra = f && r && r.alcanca.filter((x) => !f.alcanca.includes(x));
      const sit = igual(f, r) ? "igual" : f && r && !f.alcanca.some((x) => !r.alcanca.includes(x)) && igual(f.nao_alcanca, r.nao_alcanca) ? "registro_amplia" : "divergente";
      item(`roteamento.ALCANCE.${k}`, sit, sit === "igual" ? null : { fonte: f ?? null, registro: r ?? null, ...(extra?.length ? { so_no_registro: extra } : {}) });
    }
  }

  // 5. chaves públicas: cada identidade confere com o arquivo de onde veio
  for (const a of agentes) for (const d of a.identidades || []) {
    if (d.autoridade === "d3-chave-1") continue; // a fonte é o HML (cadeia D3-CHAVE/1): conferida no item 6
    if (!d.assinatura_ed25519 && !(d.impressao && /substitui/.test(d.fonte))) continue;
    const rotulo = `chaves.${a.id}/${d.nome}/${d.impressao.slice(0, 8)}`;
    let txt = null; const m = /^rf-sistemas\/maestro-canal@([^:]+):(\S+)/.exec(d.fonte), p = /^([\w./-]+\.json)/.exec(d.fonte);
    try {
      if (m && canal) txt = execFileSync("git", ["-C", canal, "show", `${m[1]}:${m[2]}`], { encoding: "utf8", stdio: ["ignore", "pipe", "ignore"] });
      else if (!m && p && estudio) txt = ler(path.join(estudio, p[1]));
    } catch { txt = null; }
    if (!txt) { item(rotulo, "indisponivel", `fonte não lida: ${d.fonte}`); continue; }
    const f = JSON.parse(txt);
    if (/substitui/.test(d.fonte)) { item(rotulo, f.substitui?.impressao === d.impressao ? "igual" : "divergente"); continue; }
    const ok = der(f.assinatura_ed25519) === der(d.assinatura_ed25519) && (f.cifra_x25519 ? d.cifra_x25519 && der(f.cifra_x25519) === der(d.cifra_x25519) : !d.cifra_x25519)
      && (!f.impressao || f.impressao === d.impressao);
    item(rotulo, ok ? "igual" : "divergente");
  }
  // 6. HML (leitura datada, REGISTRO-HML/1): política viva, chaves D3-CHAVE/1, interruptor do canal direto e presença.
  //    Distingue "o registro não tem a informação" (sem_informacao) de "o HML foi lido e não tem" (ausente, comparado como valor).
  let H = null; try { H = hml ? JSON.parse(ler(hml) || "null") : null; } catch { H = null; }
  const velha = H && hmlMaxIdadeH && agora && (Date.parse(agora) - Date.parse(H.lido_em || 0)) > hmlMaxIdadeH * 3600e3;
  if (!H || !["REGISTRO-HML/1", "REGISTRO-HML/2"].includes(H.versao)) item("hml", "indisponivel", hml ? `leitura do HML ilegível: ${hml}` : "leitura do HML não informada (--hml); sem credencial, a M1 não lê o HML");
  else if (velha) item("hml", "indisponivel", `leitura do HML velha: ${H.lido_em} (máximo ${hmlMaxIdadeH} h)`);
  else {
    const g = R.gerarPolitica(agentes), pv = H.config?.central_politica || {};
    for (const k of conjunto([...Object.keys(pv), ...Object.keys(g)])) {
      const reg = (agentes.find((a) => a.id === k)?.divergencias || []).find((d) => d.campo === "politica");
      item(`hml.central_politica.${k}`, igual(pv[k], g[k]) ? "igual" : reg ? "divergencia_registrada" : "divergente", igual(pv[k], g[k]) ? null : { hml: pv[k] ?? null, registro: g[k] ?? null, ...(reg ? { divergencia: reg } : {}) });
    }
    const docs = H.d3_documentos || [], ultimo = new Map(); for (const d of docs) ultimo.set(d.chave_id, d);
    const idsD3 = agentes.flatMap((a) => (a.identidades || []).filter((d) => d.autoridade === "d3-chave-1").map((d) => ({ a, d })));
    for (const { d } of idsD3) {
      const doc = ultimo.get(d.chave_id), reg = d.no_hml?.valor ?? R.DESCONHECIDO, rot = `hml.d3_chaves.${d.chave_id}`;
      if (reg === R.DESCONHECIDO) { item(rot, "sem_informacao", { hml: doc ? "presente" : "ausente", registro: "desconhecido" }); continue; }
      if (!doc) { item(rot, reg === "ausente" ? "igual" : "divergente", reg === "ausente" ? null : { hml: "ausente", registro: reg }); continue; }
      const estadoHml = doc.acao === "revogar" ? "revogada" : "ativa";
      const ok = reg === "presente" && doc.impressao_sha256 === d.impressao && d.estado === estadoHml
        && (!d.assinatura_ed25519 || crypto.createPublicKey(d.assinatura_ed25519).export({ type: "spki", format: "der" }).toString("base64url") === doc.publica_spki_b64url);
      item(rot, ok ? "igual" : "divergente", ok ? null : { hml: { presenca: "presente", estado: estadoHml, impressao: doc.impressao_sha256 }, registro: { presenca: reg, estado: d.estado, impressao: d.impressao } });
    }
    for (const id of ultimo.keys()) if (!idsD3.some(({ d }) => d.chave_id === id)) item(`hml.d3_chaves.${id}`, "divergente", { hml: "presente", registro: "chave não cadastrada" });
    const dd = H.config?.d3_direto;
    for (const a of agentes) for (const c of a.canais || []) if (c.modo === "direto_ed25519") {
      const v = c.habilitado?.valor ?? R.DESCONHECIDO, rot = `hml.d3_direto.${c.id}`;
      if (!dd) item(rot, "indisponivel", "d3_direto não está na leitura");
      else if (v === R.DESCONHECIDO) item(rot, "sem_informacao", { hml: dd.ativo === true, registro: v });
      else item(rot, v === (dd.ativo === true) ? "igual" : "divergente", v === (dd.ativo === true) ? null : { hml: dd.ativo === true, registro: v });
    }
    // C-2 (REGISTRO-HML/2): prazo, cobertura do pts_hml.agentes, emissor do agente e observação guardada no cadastro
    if (H.versao === "REGISTRO-HML/2") {
      const pz = H.config?.central_prazo_agente || {}, gp = R.gerarPrazo(agentes, escopo);
      item("hml.central_prazo_agente", igual(pz, gp) ? "igual" : "divergente", igual(pz, gp) ? null : { hml: pz, registro: gp });
      const ex = escopo.agentes_hml_excluidos || {};
      for (const ag of H.agentes || []) {
        const r = agentes.find((a) => a.id === ag.id);
        if (!r && !(ag.id in ex)) item(`hml.agentes.${ag.id}`, "divergente", { hml: ag, registro: "nem cadastrado nem excluído com motivo (escopo.agentes_hml_excluidos)" });
        else if (r) item(`hml.agentes.${ag.id}.emissor`, ag.emissor === r.emissor_pts || (r.divergencias || []).some((d) => d.campo === "emissor") ? "igual" : "divergente", ag.emissor === r.emissor_pts ? null : { hml: ag.emissor, registro: r.emissor_pts, divergencia_registrada: (r.divergencias || []).some((d) => d.campo === "emissor") });
      }
      for (const a of agentes) {
        const O = a.observado_hml, rot = `hml.observado.${a.id}`;
        if (!O) { item(rot, "sem_informacao", { hml: "lido", registro: "sem observado_hml" }); continue; }
        const ag = (H.agentes || []).find((x) => x.id === a.id), em = (H.emissores || []).find((x) => x.id === a.emissor_pts);
        const agora_ = { politica: pv[a.id] ?? null, prazo: (H.config?.central_prazo_agente || {})[a.id] ?? null, agente: ag ? { emissor: ag.emissor, modo: ag.modo, ativo: ag.ativo, tem_endpoint: ag.tem_endpoint } : null, emissor: em ? { id: em.id, ativo: em.ativo } : null };
        const guardado = { politica: O.politica, prazo: O.prazo, agente: O.agente, emissor: O.emissor };
        item(rot, igual(agora_, guardado) ? "igual" : "divergente", igual(agora_, guardado) ? null : { hml: agora_, registro: guardado, lido_em_registro: O.lido_em, lido_em_hml: H.lido_em });
      }
    }
    const ids = (l) => (l || []).map((x) => (typeof x === "string" ? x : x.id));
    const real = { emissor: (a) => !!a.emissor_pts && ids(H.emissores).includes(a.emissor_pts), agente: (a) => ids(H.agentes).includes(a.id), politica: (a) => a.id in pv };
    for (const a of agentes) for (const k of R.PRESENCA_HML) {
      const h = real[k](a) ? "presente" : "ausente", reg = a.presenca_hml?.[k]?.valor ?? R.DESCONHECIDO, rot = `hml.presenca.${a.id}.${k}`;
      if (reg === R.DESCONHECIDO) item(rot, "sem_informacao", { hml: h, registro: "desconhecido" });
      else item(rot, reg === h ? "igual" : "divergente", reg === h ? null : { hml: h, registro: reg });
    }
  }
  const divergentes = itens.filter((x) => x.situacao === "divergente").length;
  return { ok: divergentes === 0, divergentes, indisponiveis: itens.filter((x) => x.situacao === "indisponivel").length, sem_informacao: itens.filter((x) => x.situacao === "sem_informacao").length,
    divergencias_registradas: itens.filter((x) => x.situacao === "divergencia_registrada").length, itens };
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const cmd = process.argv[2];
  if (cmd === "validar") {
    const r = validarTudo(AQUI, arg("base")); console.log(JSON.stringify(r, null, 1)); process.exit(r.ok ? 0 : 1);
  } else if (cmd === "correcoes") {
    // a regravação única (CORRECOES-HISTORICO.json): só as datas listadas mudam desde --de; todo o resto segue as regras da cadeia
    const r = validarTudo(AQUI, arg("de"), { correcoes: carregarCorrecoes(AQUI) }); console.log(JSON.stringify(r, null, 1)); process.exit(r.ok ? 0 : 1);
  } else if (cmd === "gerar") {
    const { escopo, agentes } = carregar(), alvo = process.argv[3];
    const jan = { valor: R.DESCONHECIDO, fonte: "janela da Central não informada (use o m1 com --janela)", conferido_em: null };
    const g = { politica: () => R.gerarPolitica(agentes), prazo: () => R.gerarPrazo(agentes, escopo), alcance: () => R.gerarAlcance(agentes), delegacao: () => R.gerarDelegacao(agentes, escopo),
      acionamento: () => agentes.map((a) => R.avaliarAcionamento(a, jan)), allowed_signers: () => R.gerarAllowedSigners(agentes) }[alvo];
    if (!g) { console.error("alvo: politica | prazo | alcance | delegacao | acionamento | allowed_signers"); process.exit(2); }
    const v = validarTudo(); if (!v.ok) { console.error("registro inválido: nada gerado\n" + v.erros.join("\n")); process.exit(1); }
    const r = g(); console.log(typeof r === "string" ? r.trimEnd() : JSON.stringify(r, null, 1));
  } else if (cmd === "comparar") {
    const r = comparar({ estudio: arg("estudio"), canal: arg("canal"), roteamento: arg("roteamento"), hml: arg("hml"), hmlMaxIdadeH: arg("hml-max-idade-h") ? Number(arg("hml-max-idade-h")) : null, agora: new Date().toISOString() }); console.log(JSON.stringify(r, null, 1)); process.exit(r.ok ? 0 : 1);
  } else { console.error("uso: validar [--base ref] (padrão: ANCORA.json) | correcoes --de <ref> | gerar <alvo> | comparar --estudio <dir> [--canal <dir>] [--roteamento <arquivo>] [--hml <leitura REGISTRO-HML/1 ou /2>] [--hml-max-idade-h <h>]"); process.exit(2); }
}
