// D4 · S20 — contraprovas: um defeito por vez, numa cópia; o teste esperado tem de falhar. O trecho precisa existir exatamente 1 vez. Chamado por s20.sh.
import fs from "node:fs"; import os from "node:os"; import path from "node:path"; import { spawn, execFileSync } from "node:child_process"; import { fileURLToPath } from "node:url";
const A = path.dirname(path.dirname(fileURLToPath(import.meta.url))), [cmd, ...base] = process.env.D4_PSQL.split(" ");
const pg = (d, q) => execFileSync(cmd, [...base, "-d", d, "-q", "-v", "ON_ERROR_STOP=1", "-f", "-"], { input: q, stdio: ["pipe", "pipe", "pipe"] });
const S = ["sql/d4_central_seguro.sql", "sql/d4_projeto_repositorio.sql", "sql/d4_ordem_unica.sql"], [C, R, U] = S, P = "coordenacao/proximo-passo.mjs";
const M = [
  [P, "    if (fp) return res(", "    if (false) return res(", "P5 ", "passo: repositório de outro projeto segue"],
  [P, "  if (fpa) return res(", "  if (false) return res(", "P6 ", "passo: APROVADO de outro projeto segue"],
  [P, 'if (typeof hist?.projeto !== "string" || !Array.isArray(hist.repositorios)) return', "if (!Array.isArray(hist?.repositorios)) return null; if (false) return", "P7 ", "passo: sem projeto deixa passar"],
  [P, "if (!hist.repositorios.length) return", "if (!hist.repositorios.length) return null; if (false) return", "P7 ", "passo: lista vazia deixa passar"],
  [C, "when 'iap' then array['rf-sistemas/ia-propria-solutions']", "when 'iap' then array['rf-sistemas/solutions-estudio']", "P1 ", "lista: IAP aponta para outro repositório"],
  [C, "else array[]::text[] end", "else array['rf-sistemas/solutions-estudio'] end", "P3 ", "lista: projeto desconhecido ganha repositório"],
  [R, "if m is not null then raise exception 'ENTREGA RECUSADA", "if false then raise exception 'ENTREGA RECUSADA", "P1 ", "Central: conclusão de outro projeto aceita"],
  [R, "if m is not null then raise exception 'NÃO EMITIR (S20-1)", "if false then raise exception 'NÃO EMITIR (S20-1)", "P4 ", "Central: auditoria de outro projeto aceita"],
  [R, "'gi') m where", "'g') m where", "P2 ", "Central: minúsculas escapam"],
  [R, "'ENTREGA[^=]{0,200}repo", "'ENTREGA:[ ]repo", "P2 ", "Central: espaço diferente escapa"],
  [C, "    if vivas is not null then\n      return", "    if vivas is not null and p->'conhecidas' is null then\n      return", "U2 ", "emitir_unico: lista de conhecidas volta a liberar", (s) => s[2] = s[2].replace("create trigger d4_ordem_unica before", "create trigger d4_ordem_unica after delete or update of ordem_id on pts_hml.ordens for each row when (false) execute function pts_hml.d4_ordem_unica(); --")],
  [U, "if new.tipo = 'controle' or new.estado in", "if new.emissor_ord = 'renato.couto' or new.tipo = 'controle' or new.estado in", "U1 ", "trava: exceção do Renato de volta"],
  [U, "if new.tipo = 'controle' or new.estado in", "if new.origem = 'agente' or new.tipo = 'controle' or new.estado in", "U1 ", "trava: rota do agente fora"],
  [U, "  perform pg_advisory_xact_lock(hashtext('d4-chave:' || k));   -- a mesma", "  -- a mesma", "U3 ", "trava: sem espera entre emissões simultâneas"],
  [U, "'duplicada','impedida','sem_validade_legado');\n  if vivas is not null then\n    raise exception 'NÃO EMITIR", "'duplicada','sem_validade_legado');\n  if vivas is not null then\n    raise exception 'NÃO EMITIR", "U4 ", "trava: impedida não segura a chave"],
  [U, "raise exception 'NÃO REATIVAR", "raise notice 'NÃO REATIVAR", "U5 ", "reativação: reabrir cria a 2ª", (s) => s[2] = s[2].replace("new.ordem_id, k, vivas using errcode = 'P0001'", "new.ordem_id, k, vivas")],
  [U, "if not (new.estado in ('recebida','em_execucao') or (", "if not ((", "U6 ", "reativação: fase de ordem vencida escapa"],
  [U, "       and not exists (select 1 from pts_hml.ordens c where c.id > old.id", "       and not exists (select 1 from pts_hml.ordens c where false and c.id > old.id", "U7 ", "reativação: superada escapa"],
  [U, "  perform pg_advisory_xact_lock(hashtext('d4-chave:' || k));\n", "", "U9 ", "reativação: não espera a emissão em curso"],
  [null, "", "", ".", "controle: sem defeito nenhum, tudo passa"]];
const roda = (dir, env, pat) => new Promise((ok) => { const p = spawn("node", ["--test", "--test-reporter=tap", `--test-name-pattern=^(${pat})`, path.join(dir, "testes/s20.test.mjs")], { env: { ...process.env, ...env } }); let o = ""; p.stdout.on("data", (d) => o += d); p.on("close", (c) => ok({ c, n: (o.match(/^ok |^not ok /gm) || []).length })); });
let ruins = 0; const linhas = [];
async function um(i) {
  const [arq, de, para, pat, nome, extra] = M[i], dir = fs.mkdtempSync(path.join(os.tmpdir(), "s20m-")), db = "s20_m" + i;
  try {
    fs.cpSync(A, dir, { recursive: true });
    if (arq) { const f = path.join(dir, arq), s = fs.readFileSync(f, "utf8"); if (s.split(de).length !== 2) throw new Error(`trecho aparece ${s.split(de).length - 1}×`); fs.writeFileSync(f, s.replace(de, () => para)); }
    const t = S.map((x) => fs.readFileSync(path.join(dir, x), "utf8")); if (extra) extra(t);
    pg("postgres", `create database ${db} template s20_hoje;`); for (const q of t) pg(db, q);
    const r = await roda(dir, { MOLDE: db, SUFIXO: "_m" + i }, pat), certo = arq ? r.c !== 0 && r.n > 0 : r.c === 0 && r.n >= 21;
    if (!certo) ruins++; linhas[i] = `${certo ? (arq ? "PEGA   " : "OK     ") : "ESCAPOU"} ${nome}`;
  } catch (e) { ruins++; linhas[i] = `INVÁLIDA ${nome}: ${String(e.stderr || e.message).slice(0, 200)}`; } finally { fs.rmSync(dir, { recursive: true, force: true }); }
}
// em série: "create database … template" exige o molde sem outra conexão
let vez = 0; const fila = async () => { while (vez < M.length) await um(vez++); };
await fila(); linhas.forEach((l) => console.log(l)); console.log(`${ruins ? "FALHA" : "OK"}: ${M.length - 1 - ruins} de ${M.length - 1} defeitos pegos, mais o controle`); process.exit(ruins ? 1 : 0);
