// RUNNER-IAP/1 · RN-1 e RN-2 (parecer D3 a0a3dac): o que o D3 confere ANTES de aceitar uma evidência do runner da IAP na M9.
// Um push com workflow próprio em repositório privado roda o arquivo DO RAMO e pode gerar artefato com o mesmo nome — por isso o
// artefato só vale se a EXECUÇÃO (lida da API do GitHub) for a do workflow do main auditado, disparada à mão, e bem-sucedida.
// Uso: node conferir-execucao.mjs <run.json da API> <pasta do artefato baixado> <esperado.json>
//   esperado.json = { "runner_main_sha": "<40 hex do main com o runner auditado>", "ordem": "ORD-…", "commit": "<40 hex da entrega>",
//                     "sha256": { "resultado-runner.json": "…", "saida-runner.txt": "…", "junit.xml": "…" } }   (os citados na M9)
import fs from "node:fs"; import path from "node:path"; import crypto from "node:crypto";
export const WORKFLOW = ".github/workflows/entrega-testes.yml";
export function conferir(run, pasta, esp) {
  const erros = []; const e = (c, m) => { if (!c) erros.push(m); };
  e(run?.path === WORKFLOW, `RN-1: path ${run?.path} ≠ ${WORKFLOW}`);
  e(run?.event === "workflow_dispatch", `RN-1: event ${run?.event} ≠ workflow_dispatch`);
  e(run?.head_branch === "main", `RN-1: head_branch ${run?.head_branch} ≠ main`);
  e(/^[0-9a-f]{40}$/.test(String(esp?.runner_main_sha)) && run?.head_sha === esp.runner_main_sha, "RN-1: head_sha não é o main auditado do runner");
  e(run?.status === "completed" && run?.conclusion === "success", `RN-1: conclusão ${run?.conclusion}`);
  for (const [nome, h] of Object.entries(esp?.sha256 || {})) {
    const f = path.join(pasta, nome);
    e(fs.existsSync(f) && crypto.createHash("sha256").update(fs.readFileSync(f)).digest("hex") === h, `RN-1: ${nome} não confere com o SHA-256 citado`);
  }
  e(Object.keys(esp?.sha256 || {}).length === 3, "RN-1: a M9 tem de citar os 3 arquivos do artefato");
  let res = null; try { res = JSON.parse(fs.readFileSync(path.join(pasta, "resultado-runner.json"), "utf8")); } catch { erros.push("resultado-runner.json ilegível"); }
  if (res) {
    e(res.versao === "RUNNER-IAP/1" && res.aprovado === true, "resultado não aprovado ou de outra versão");
    e(res.ordem === esp.ordem, "RN-2: ordem do resultado ≠ ordem da M9");
    e(res.commit === esp.commit, "RN-2: commit do resultado ≠ commit da entrega na M9");
    e(typeof res.execucao === "string" && res.execucao.endsWith("/actions/runs/" + run?.id), "resultado de outra execução");
  }
  return { ok: erros.length === 0, erros };
}
if (import.meta.url === `file://${process.argv[1]}`) {
  const [r, p, x] = process.argv.slice(2);
  const v = conferir(JSON.parse(fs.readFileSync(r, "utf8")), p, JSON.parse(fs.readFileSync(x, "utf8")));
  console.log(JSON.stringify(v)); process.exit(v.ok ? 0 : 1);
}
