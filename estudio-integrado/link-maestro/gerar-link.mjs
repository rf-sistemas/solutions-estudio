// D8 · link da tela de assinatura do Maestro (D7, assinatura-maestro/central.html) para o aviso da entrega. Só monta e confere: não envia, não grava, não abre rede.
// Uso:
//   node gerar-link.mjs --tarefa TSK-... --demanda DM-... --tela pasta/arquivo.html [--largura 1280]
//   node gerar-link.mjs --tarefa TSK-... --demanda DM-... --relatorio pasta/arquivo.json
//   node gerar-link.mjs --tarefa TSK-... --demanda DM-... --commit <40 letras> --repo <clone do solutions-estudio>    acha a tela no commit entregue
// Com --commit e --repo, confere também que o arquivo existe no commit e que a rota do D4 (8c5430d) aceitaria a tela.
import { execFileSync } from "node:child_process";
import { fileURLToPath } from "node:url";
export const BASE = "https://rf-sistemas.github.io/solutions-estudio/assinatura-maestro/central.html";
const CAMINHO = /^(?=.{1,200}$)[\w-][\w.-]*(\/[\w-][\w.-]*)*$/, para = (m) => { throw new Error(m); };

/** as mesmas regras da rota do D4 e da página do D7: link que a página ou a Central recusaria não é gerado */
export function gerarLink({ tarefa, demanda, tela, relatorio, largura = 1280 }) {
  if (!/^TSK-\d{8}-[0-9A-Z]{6}$/.test(tarefa ?? "")) para("tarefa inválida: use o código da Central, TSK-AAAAMMDD-XXXXXX");
  if (!/^[A-Za-z0-9][\w.-]{2,79}$/.test(demanda ?? "")) para("demanda inválida ou ausente");
  if (!tela === !relatorio) para("informe a tela (.html) ou o relatório técnico (.json), um só");
  const arquivo = tela ?? relatorio;
  if (!CAMINHO.test(arquivo) || !arquivo.endsWith(tela ? ".html" : ".json")) para("caminho inválido: " + arquivo);
  if (tela && (!Number.isInteger(largura) || largura < 320 || largura > 2560)) para("largura fora de 320 a 2560");
  return BASE + "?" + new URLSearchParams({ tarefa, demanda, ...(tela ? { tela, largura } : { relatorio }) }).toString().replaceAll("%2F", "/");
}

/** acha (ou confere) no git o que será decidido. Mais de uma tela mudada: quem entrega escolhe, o D8 não adivinha */
export function conferirEntrega({ repo, commit, tela, relatorio, main = "origin/main" }) {
  if (!/^[0-9a-f]{40}$/.test(commit ?? "")) para("commit inválido: use as 40 letras da linha ENTREGA");
  const git = (...a) => { try { return execFileSync("git", ["-C", repo, ...a], { encoding: "utf8", stdio: ["ignore", "pipe", "ignore"], maxBuffer: 1 << 26 }); } catch { return null; } };
  const base = git("merge-base", main, commit)?.trim(); if (!base) para("commit não encontrado neste clone: atualize-o antes");
  if (base === commit) para("este commit já está no main: não há o que decidir");
  const mudou = (git("diff", "--name-only", "--diff-filter=d", base, commit) ?? "").split("\n").filter(Boolean);
  if (!tela && !relatorio) {
    const telas = mudou.filter((f) => f.endsWith(".html"));
    if (telas.length !== 1) para(telas.length ? "a entrega muda " + telas.length + " telas; informe qual: " + telas.join(", ") : "a entrega não muda nenhum .html; informe a tela ou o relatório técnico");
    tela = telas[0];
  }
  const texto = git("show", commit + ":" + (tela ?? relatorio)); if (texto === null) para((tela ?? relatorio) + " não existe no commit entregue");
  if (tela && /<script\b|<iframe\b|<object\b|<embed\b|<base\b/i.test(texto)) para(tela + " tem script ou conteúdo externo: a Central recusa esta tela na aprovação");
  return tela ? { tela } : { relatorio };
}

if (process.argv[1] === fileURLToPath(import.meta.url)) try {
  const o = {}, a = process.argv.slice(2), aceitos = ["tarefa", "demanda", "tela", "relatorio", "largura", "commit", "repo"];
  for (let i = 0; i < a.length; i += 2) { const k = a[i].slice(2); if (!a[i].startsWith("--") || !aceitos.includes(k) || a[i + 1] === undefined) para("argumento inválido: " + a[i]); o[k] = a[i + 1]; }
  if (o.largura !== undefined) o.largura = Number(o.largura);
  if (!o.commit !== !o.repo) para("--commit e --repo vão juntos");
  console.log(gerarLink({ ...o, ...(o.commit ? conferirEntrega(o) : {}) }));
} catch (e) { console.error("LINK NÃO GERADO: " + e.message); process.exitCode = 1; }
