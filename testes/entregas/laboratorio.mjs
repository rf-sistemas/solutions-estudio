// D7 · laboratório das entregas: a Central é simulada no formato do HML (pts_central e pts_api) e o "GitHub" responde com o git deste clone.
import { execFileSync } from "node:child_process"; import fs from "node:fs"; import path from "node:path"; import { fileURLToPath } from "node:url";
export const RAIZ = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "../..");
export const EST = "rf-sistemas/solutions-estudio", TST = "rf-sistemas/solutions-tests", MR = "rf-sistemas/contas-por-empresa";
export const ORDEM = "ORD-20261226-H96NM17H", COMMIT = "6cfc80b9007d15c189b0616914adb191a23b80ba", RAMO = "entrega/ord-20261226-h96nm17h", BASE = "e719b2bcad6d431a8e0288b4e0b19fe39a3f6acd";
export const linha = (repo, ramo, commit) => `ENTREGA: repo=${repo} ramo=${ramo} commit=${commit}`;
const git = (...a) => execFileSync("git", ["-C", RAIZ, ...a], { maxBuffer: 1e8, stdio: ["ignore", "pipe", "ignore"] });
let n = 0;
export function ordem(codigo, tarefa, detalhes, o = {}) {
  const em = o.em || `2026-12-26T0${n++ % 10}:00:00Z`;
  return { codigo, tarefa, para: "dev1-claude", tipo: "executar", estado: "concluida", criada_em: "2026-12-26T13:56:22Z", atividade: [{ fase: "recebida", detalhe: "", em }, ...[].concat(detalhes).map((detalhe) => ({ fase: "conclusao", detalhe, em }))], ...o };
}
/** cenário: a ordem real da referência e, em volta, o que não pode aparecer */
export function cenario() {
  const ramo = (c) => "entrega/" + c.toLowerCase();
  const c = { projetoCod: { teste: TST, sol: EST, mr: MR }, tarefas: [
    { id: "TSK-20261226-VM2QF1", projeto: "teste", titulo: "Prévia HTML independente para acompanhar ordem" }, { id: "TSK-SOL", projeto: "sol", titulo: "Tarefa do Estúdio" },
    { id: "TSK-MR", projeto: "mr", titulo: "Tarefa de cliente" }, { id: "TSK-TESTE2", projeto: "teste", titulo: "Correção de servidor" }], antigas: [{ tarefa: "TSK-ANTIGA", projeto: "teste", titulo: "Tarefa antiga" }], ordens: [
    ordem(ORDEM, "TSK-20261226-VM2QF1", `Prévia entregue.\nTestes: 9 de 9.\n${linha(EST, RAMO, COMMIT)}`, { em: "2026-12-26T14:01:01Z" }),
    ordem("ORD-20261226-SOLSOL01", "TSK-SOL", linha(EST, ramo("ORD-20261226-YMSH98AC"), "db4819030635ed68803e283619493399f12b8630"), { em: "2026-12-26T13:50:00Z", criada_em: "2026-12-26T13:25:06Z" }),
    ordem("ORD-20261226-SEMHTML1", "TSK-TESTE2", linha(EST, ramo("ORD-20261226-YCPC4C0Y"), "2321829dd10ee4fbffe6b7bd118996ab7b0bde0b"), { em: "2026-12-26T02:33:00Z", criada_em: "2026-12-26T02:23:17Z" }),
    ordem("ORD-20261226-ANTIGA01", "TSK-ANTIGA", linha(EST, "entrega/apagado", COMMIT), { em: "2026-12-20T02:33:00Z" }),
    ordem("ORD-20261226-CLIENTE1", "TSK-MR", linha(MR, "entrega/x", COMMIT)), ordem("ORD-20261226-CLIENTE2", "TSK-TESTE2", linha(MR, "entrega/x", COMMIT)),
    ordem("ORD-20261226-IAPNOTES", "TSK-TESTE2", linha("rf-sistemas/ia-propria-solutions", "entrega/x", COMMIT)),
    ordem("ORD-20261226-DUASLINH", "TSK-TESTE2", linha(EST, RAMO, COMMIT) + "\n" + linha(EST, "entrega/y", BASE)), ordem("ORD-20261226-SEMLINHA", "TSK-TESTE2", "Só texto, commit 6cfc80b"),
    ordem("ORD-20261226-ABERTA01", "TSK-TESTE2", linha(EST, RAMO, COMMIT), { estado: "em_execucao" }), ordem("ORD-20261226-REVISAR1", "TSK-TESTE2", linha(EST, RAMO, COMMIT), { tipo: "revisar" }),
    ordem("ORD-20261226-FORAREM1", "TSK-TESTE2", linha(EST, "outro-ramo", COMMIT), { em: "2026-12-19T00:00:00Z" })] };
  return c;
}
/** todas as entregas registradas na Central até 26/12/2026: [ordem, emitida, commit] */
export const REAIS = fs.readFileSync(path.join(RAIZ, "testes/entregas/entregas-reais.txt"), "utf8").trim().split("\n").map((l) => l.split(" "));
/** dep de entrega.ts; registra cada leitura em `lidos` */
export function dep(c, lidos = []) {
  const sha = (r) => ({ [RAMO]: COMMIT, "entrega/ord-20261226-ymsh98ac": "db4819030635ed68803e283619493399f12b8630", "entrega/ord-20261226-ycpc4c0y": "2321829dd10ee4fbffe6b7bd118996ab7b0bde0b", main: BASE, "outro-ramo": BASE, ...c.ramos })[r] || (/^[0-9a-f]{40}$/.test(r) ? r : null);
  const arqs = (a, b) => git("diff", "--name-status", "--no-renames", a, b).toString().trim().split("\n").filter(Boolean).map((l) => { const [s, f] = l.split("\t"); return { filename: f, status: { A: "added", M: "modified", D: "removed" }[s], additions: 1, deletions: 0 }; });
  return { lidos,
    rpc: async (nome, { op, p }) => { lidos.push(`rpc ${nome} ${op}`);
      if (nome === "pts_central" && op === "painel") return { ordens: c.ordens };
      if (op === "painel_resumo") return { tarefas: c.tarefas }; if (op === "painel_tarefa") return c.antigas.find((t) => t.tarefa === p.tarefa) || null; throw new Error("operação inesperada " + op); },
    gh: async (caminho) => { lidos.push("gh " + caminho); const nao = () => new Response("{}", { status: 404 }); let m;
      if (!caminho.startsWith(`/repos/${EST}/`)) return nao();
      if ((m = /\/compare\/(.+)\.\.\.(.+)$/.exec(caminho))) { const a = sha(m[1]), b = sha(m[2]); if (!a || !b) return nao(); const mb = git("merge-base", a, b).toString().trim();
        return Response.json({ status: a === b ? "identical" : mb === a ? "ahead" : mb === b ? "behind" : "diverged", files: arqs(mb, b) }); }
      if ((m = /\/commits\?sha=([0-9a-f]{40})&per_page=(\d+)$/.exec(caminho))) return Response.json(git("log", "-n", m[2], "--format=%H%x1f%P%x1f%cI%x1f%B%x1e", m[1]).toString().split("\x1e").map((l) => l.trim()).filter(Boolean)
        .map((l) => { const [sha, pais, date, message] = l.split("\x1f"); return { sha, parents: pais.split(" ").filter(Boolean).map((x) => ({ sha: x })), commit: { committer: { date }, message } }; }));
      if ((m = /\/commits\/([0-9a-f]{40})$/.exec(caminho))) return Response.json({ files: arqs(m[1] + "^", m[1]) });
      if ((m = /\/contents\/(.+)\?ref=([0-9a-f]{40})$/.exec(caminho))) { try { return new Response(git("show", `${m[2]}:${decodeURIComponent(m[1])}`)); } catch { return nao(); } }
      return nao(); } };
}
