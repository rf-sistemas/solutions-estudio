// PIL-04 · mede, com dados REAIS e só leitura, emissão → recebida nas sessões da rotina do D1.
// uso (na sessão do D1): node medir.mjs <worktree ponte-agentes> <sinais.json> <runs da ponte.json> <raiz do main> [desde ISO]
// Imprime só código da ordem e horários (nenhum texto de ordem, chave ou conteúdo decifrado).
import fs from "node:fs"; import path from "node:path"; import { execFileSync } from "node:child_process";
const [dados, fSin, fRuns, raiz, desde = "2026-12-23T00:00:00Z"] = process.argv.slice(2);
const ler = (id) => { try { return JSON.parse(execFileSync("node", [path.join(raiz, "ponte/v2/agente.mjs"), "ler", path.join(dados, "ponte/respostas", id + ".json"), "dev1-rotina"], { encoding: "utf8", stdio: ["ignore", "pipe", "ignore"] })); } catch { return null; } };
const sinais = JSON.parse(fs.readFileSync(fSin)).workflow_runs, runs = new Map(JSON.parse(fs.readFileSync(fRuns)).workflow_runs.map((r) => [String(r.id), r]));
const T = (x) => Date.parse(x), s = (a, b) => (a && b ? Math.round((T(b) - T(a)) / 1000) : null);
const commits = execFileSync("git", ["-C", dados, "log", "--reverse", "--since=" + desde, "--format=@%H %cI", "--name-only"], { encoding: "utf8" });
const ped = {}, resp = {}; let c;
for (const l of commits.split("\n")) { if (l[0] === "@") { const [h, em] = l.slice(1).split(" "); c = { h, em }; }
  const m = l.match(/^ponte\/(pedidos|respostas)\/(.+)\.json$/); if (m) (m[1] === "pedidos" ? ped : resp)[m[2]] ??= c; }
const ciclo = (id) => { const r = ler(id), run = runs.get(String(r?.execucao).split("/").pop()), sin = sinais.find((x) => x.head_sha === ped[id]?.h);
  return { r, pedido: ped[id]?.em, sinal: sin?.created_at, sinal_fim: sin?.updated_at, ponte: run?.created_at, processa: r?.em, resposta: resp[id]?.em }; };
const ids = Object.keys(ped).sort(), saida = []; let chave = null;
for (let i = 0; i < ids.length; i++) {
  if (/-chave-pedido$/.test(ids[i])) chave = ids[i];
  if (!/-ordens$/.test(ids[i]) || !chave) continue;
  const o = ciclo(ids[i]), k = ciclo(chave); const val = (o.r?.conteudo?.resultado?.d?.ordens || []).filter((x) => x.pode_executar && x.estado === "acionada");
  const prox = ids.slice(i + 1).find((x) => /-(recebida|fase)$/.test(x)); chave = null; if (!val.length || !prox) continue;
  const f = ciclo(prox); if (f.r?.conteudo?.resultado?.d?.codigo !== val[0].codigo) continue;
  const em = val[0].ord.emitida_em;
  saida.push({ ordem: val[0].codigo, emitida: em, recebida: f.processa, total: s(em, f.processa), inicio_sessao: s(em, k.pedido), ciclo_chave: s(k.pedido, k.resposta), intervalo_1: s(k.resposta, o.pedido),
    ciclo_ordens: s(o.pedido, o.resposta), intervalo_2: s(o.resposta, f.pedido), fase_ate_gravar: s(f.pedido, f.processa),
    detalhe: [k, o, f].map((x) => ({ push_ate_sinal: s(x.pedido, x.sinal), sinal_ate_ponte: s(x.sinal, x.ponte), ponte_ate_processar: s(x.ponte, x.processa), processar_ate_resposta: s(x.processa, x.resposta) })) });
}
const med = (v) => { v = v.filter((x) => x != null).sort((a, b) => a - b); return v.length ? { n: v.length, min: v[0], mediana: v.length % 2 ? v[v.length >> 1] : (v[v.length / 2 - 1] + v[v.length / 2]) / 2, max: v.at(-1) } : null; };
const col = (k) => med(saida.map((x) => x[k])), det = (k) => med(saida.flatMap((x) => x.detalhe.map((d) => d[k])));
console.log(JSON.stringify({ unidade: "segundos", ordens: saida, resumo: Object.fromEntries(["total", "inicio_sessao", "ciclo_chave", "intervalo_1", "ciclo_ordens", "intervalo_2", "fase_ate_gravar"].map((k) => [k, col(k)])),
  por_ciclo: Object.fromEntries(["push_ate_sinal", "sinal_ate_ponte", "ponte_ate_processar", "processar_ate_resposta"].map((k) => [k, det(k)])) }, null, 1));
