#!/usr/bin/env node
// Registro de Agentes — linha de comando (DEV102, D7). Só lê arquivos e o git; não chama rede, banco nem GitHub.
//   node registro-agentes/registro.mjs validar [--base <ref git>]           confere cada cadastro, o conjunto e (com --base) que o histórico só cresce
//   node registro-agentes/registro.mjs gerar politica|prazo|alcance|delegacao|acionamento|allowed_signers  imprime o formato que o Maestro já usa
//   node registro-agentes/registro.mjs comparar --estudio <clone> [--canal <clone do maestro-canal>] [--roteamento <arquivo roteamento.ts>]
//        compara o que o registro gera com o que está hoje nas fontes (migração gradual: fase M1, só leitura)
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

function carregarBase(ref, raiz) {
  const git = (...a) => execFileSync("git", ["-C", raiz, ...a], { encoding: "utf8", stdio: ["ignore", "pipe", "pipe"] });
  let lista = "";
  try { lista = git("ls-tree", "--name-only", `${ref}:registro-agentes/agentes`); } catch { return []; } // base sem registro = nada a comparar
  return lista.split("\n").filter((f) => f.endsWith(".json")).map((f) => JSON.parse(git("show", `${ref}:registro-agentes/agentes/${f}`)));
}

export function validarTudo(dir = AQUI, base = null) {
  const { escopo, itens, agentes } = carregar(dir), erros = [];
  for (const x of itens) {
    if (x.erro) { erros.push(`${x.arquivo}: ${x.erro}`); continue; }
    for (const m of R.validarAgente(x.agente, escopo, x.arquivo)) erros.push(`${x.arquivo}: ${m}`);
  }
  erros.push(...R.validarConjunto(agentes));
  if (base) erros.push(...R.compararComBase(carregarBase(base, path.resolve(dir, "..")), agentes));
  return { ok: erros.length === 0, agentes: agentes.length, erros };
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

export function comparar({ estudio, canal, roteamento }, dir = AQUI) {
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
  const divergentes = itens.filter((x) => x.situacao === "divergente").length;
  return { ok: divergentes === 0, divergentes, indisponiveis: itens.filter((x) => x.situacao === "indisponivel").length, itens };
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const cmd = process.argv[2];
  if (cmd === "validar") {
    const r = validarTudo(AQUI, arg("base")); console.log(JSON.stringify(r, null, 1)); process.exit(r.ok ? 0 : 1);
  } else if (cmd === "gerar") {
    const { escopo, agentes } = carregar(), alvo = process.argv[3];
    const jan = { valor: R.DESCONHECIDO, fonte: "janela da Central não informada (use o m1 com --janela)", conferido_em: null };
    const g = { politica: () => R.gerarPolitica(agentes), prazo: () => R.gerarPrazo(agentes, escopo), alcance: () => R.gerarAlcance(agentes), delegacao: () => R.gerarDelegacao(agentes, escopo),
      acionamento: () => agentes.map((a) => R.avaliarAcionamento(a, jan)), allowed_signers: () => R.gerarAllowedSigners(agentes) }[alvo];
    if (!g) { console.error("alvo: politica | prazo | alcance | delegacao | acionamento | allowed_signers"); process.exit(2); }
    const v = validarTudo(); if (!v.ok) { console.error("registro inválido: nada gerado\n" + v.erros.join("\n")); process.exit(1); }
    const r = g(); console.log(typeof r === "string" ? r.trimEnd() : JSON.stringify(r, null, 1));
  } else if (cmd === "comparar") {
    const r = comparar({ estudio: arg("estudio"), canal: arg("canal"), roteamento: arg("roteamento") }); console.log(JSON.stringify(r, null, 1)); process.exit(r.ok ? 0 : 1);
  } else { console.error("uso: validar [--base ref] | gerar <alvo> | comparar --estudio <dir> [--canal <dir>] [--roteamento <arquivo>]"); process.exit(2); }
}
