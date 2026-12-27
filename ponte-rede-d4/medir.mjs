// node ponte-rede-d4/medir.mjs [quantas=300] — só leitura (gh api): quanto durou cada busca do git (os 2 checkouts) nas últimas execuções da ponte.
import { execFile } from "node:child_process"; import { promisify } from "node:util";
const R = "repos/rf-sistemas/solutions-estudio/actions", N = Number(process.argv[2] || 300), x = promisify(execFile), gh = async (u) => JSON.parse((await x("gh", ["api", u], { maxBuffer: 1e8 })).stdout);
const runs = []; for (let p = 1; runs.length < N; p++) { const l = (await gh(`${R}/workflows/ponte-agentes.yml/runs?per_page=100&page=${p}`)).workflow_runs; if (!l.length) break; runs.push(...l); }
runs.length = Math.min(runs.length, N); const buscas = []; let i = 0;
await Promise.all(Array.from({ length: 8 }, async () => { while (i < runs.length) { const r = runs[i++]; for (const j of (await gh(`${R}/runs/${r.id}/jobs`)).jobs) for (const s of j.steps ?? []) if (/^(Código fixo|Pedidos)/.test(s.name) && s.started_at) buscas.push({ id: r.id, em: s.started_at, passo: s.name, seg: ((s.completed_at ? Date.parse(s.completed_at) : Date.now()) - Date.parse(s.started_at)) / 1000, fim: s.conclusion ?? "EM ANDAMENTO" }); } }));
const v = buscas.map((b) => b.seg).sort((a, b) => a - b), q = (f) => v[Math.min(v.length - 1, Math.floor(f * v.length))];
console.log(`${runs.length} execuções desde ${runs.at(-1).created_at}, ${v.length} buscas do git\nmediana ${q(0.5)} s · 95% até ${q(0.95)} s · maior sem trava ${v.filter((s) => s <= 30).at(-1)} s`);
console.log(`travadas (mais de 30 s): ${v.filter((s) => s > 30).length}`); for (const b of buscas.filter((b) => b.seg > 30).sort((a, b) => a.em < b.em ? -1 : 1)) console.log(`  ${b.em}  ${String(Math.round(b.seg)).padStart(4)} s  ${b.passo}  ${b.fim}  execução ${b.id}`);
