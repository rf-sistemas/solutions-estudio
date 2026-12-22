// D4 · S20-6 — contraprovas: um defeito por vez, numa cópia; o teste esperado tem de falhar. O trecho precisa existir exatamente 1 vez. Chamado por publicacao.sh.
import fs from "node:fs"; import os from "node:os"; import path from "node:path"; import { spawn, execFileSync } from "node:child_process"; import { fileURLToPath } from "node:url";
const R = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "../.."), [cmd, ...base] = process.env.D4_PSQL.split(" ");
const pg = (d, q) => execFileSync(cmd, [...base, "-d", d, "-q", "-v", "ON_ERROR_STOP=1", "-f", "-"], { input: q, stdio: ["pipe", "pipe", "pipe"] });
const G = "joana-estudio-d4/motor/guarda-publicacao.ts", I = "joana-estudio-d4/implantacao/estudio-motor/index.ts", Q = "joana-estudio-d4/sql/d4_motor_publicacao.sql", A = "joana-estudio-d4/assinatura/publicar-com-passkey.mjs";
const M = [
  [I, "const au = await conferirPublicacao(b, alvo); if (!au.ok) return J({ erro: au.erro }, au.status);", "const au: any = {};", "B1 ", "publica sem autorização (o S20-6 volta)", (t) => t.replace("await registrarPublicacao(sb, au, operador)", "{ ok: true, prova: 0 } as any")],
  [I, "if (!prova.ok) return", "if (false) return", "B11 ", "publica sem a prova gravada"],
  [I, "head: alvo.commit", "head: ped.ramo", "B2 ", "merge do ramo em vez do commit assinado"],
  [I, "commit: await shaRamo(p.repo, ped.ramo)", "commit: String(b.autorizacao?.corpo || '').split(' ')[5] || await shaRamo(p.repo, ped.ramo)", "B6 ", "confia no commit do corpo recebido"],
  [I, "if (!op) return J(", "if (false) return J(", "B9 ", "sessão do operador dispensada"],
  [I, "const nega = podePublicar(b, ped); if (nega)", "const nega = podePublicar(b, ped); if (false && nega)", "B10 ", "conferência do pedido ignorada"],
  [G, "if (!certo || au.corpo !== certo)", "if (!certo)", "B5 ", "corpo de outra coisa aceito"],
  [G, "if (agora - t > VALIDADE_MIN * 60e3)", "if (false)", "B7 ", "autorização vencida aceita na guarda"],
  [G, "t > agora + 60e3", "false", "B7 ", "hora no futuro aceita na guarda"],
  [G, "if (m !== null)", "if (false)", "B8 ", "passkey não conferida"],
  [G, 'if (ped.projeto === "sol" || b?.projeto === "sol")', "if (false)", "B10 ", "SOL publicado pelo Motor"],
  [G, "if (b?.projeto !== ped.projeto)", "if (false)", "B10 ", "pedido de outro projeto"],
  [G, "r?.status === 201 && Number.isSafeInteger(r.prova)", "r?.status === 201", "B11 ", "resposta estranha do banco vale como prova"],
  [Q, "corpo text not null unique", "corpo text not null", "B3 |B4 ", "autorização reutilizável", (t) => t.replace(" on conflict (corpo) do nothing", "")],
  [Q, "if t not between now() - interval '10 minutes' and now() + interval '1 minute'", "if false", "B12 ", "banco aceita autorização velha"],
  [Q, "or cd->>'challenge' is distinct from", "or false and cd->>'challenge' is distinct from", "B12 ", "banco aceita assinatura de outro texto"],
  [Q, "or ped.versao is distinct from m[4]::int", "", "B12 ", "banco aceita outra versão"],
  [Q, "before update or delete or truncate", "before update", "B12 ", "prova apagável"],
  [Q, "revoke all on public.motor_publicacoes from public, anon, authenticated, service_role;", "grant all on public.motor_publicacoes to service_role;", "B12 ", "prova gravável por fora"],
  [Q, "revoke all on function public.motor_publicacao(text, jsonb) from public, anon, authenticated;", "", "B12 ", "função aberta ao público"],
  [A, "if (await confirmar(p.dados) !== true) return null;", "await confirmar(p.dados);", "B13 ", "tela assina sem o sim"],
  [null, "", "", "B", "controle: sem defeito nenhum, tudo passa"]];
let ruins = 0; const L = [];
for (const [i, [arq, de, para, pat, nome, extra]] of M.entries()) { const d = fs.mkdtempSync(path.join(os.tmpdir(), "s20p-")), db = "pub_m" + i;
  try { for (const x of ["joana-estudio-d4", "custodia"]) fs.cpSync(path.join(R, x), path.join(d, x), { recursive: true });
    if (arq) { const f = path.join(d, arq); let s = fs.readFileSync(f, "utf8"); if (s.split(de).length !== 2) throw new Error(`trecho aparece ${s.split(de).length - 1}×`); s = s.replace(de, () => para); fs.writeFileSync(f, extra ? extra(s) : s); }
    pg("postgres", `create database ${db} template d4`); pg(db, fs.readFileSync(path.join(d, Q), "utf8"));
    const r = await new Promise((ok) => { const p = spawn("node", ["--test", "--test-reporter=tap", `--test-name-pattern=^(${pat})`, path.join(d, "joana-estudio-d4/testes/publicacao.test.mjs")], { env: { ...process.env, D4_DB: db } }); let o = ""; p.stdout.on("data", (x) => o += x); p.on("close", (c) => ok({ c, f: (o.match(/^not ok \d+ - B/gm) || []).length, n: (o.match(/^ok \d+ - B/gm) || []).length })); });
    const certo = arq ? r.f > 0 : r.c === 0 && r.n === 14; if (!certo) ruins++; L.push(`${certo ? (arq ? "PEGA   " : "OK     ") : "ESCAPOU"} ${nome}`);
  } catch (e) { ruins++; L.push(`INVÁLIDA ${nome}: ${String(e.stderr || e.message).slice(0, 200)}`); } finally { fs.rmSync(d, { recursive: true, force: true }); } }
L.forEach((l) => console.log(l)); console.log(`${ruins ? "FALHA" : "OK"}: ${M.length - 1 - ruins} de ${M.length - 1} defeitos pegos, mais o controle`); process.exit(ruins ? 1 : 0);
