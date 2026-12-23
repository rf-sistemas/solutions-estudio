// D4 · SOL20-BOTAO-01 — contraprova: desliga uma regra por vez (cópia temporária) e exige que o teste indicado acuse. 4 em paralelo.
import fs from "node:fs"; import os from "node:os"; import path from "node:path"; import { spawn, execSync } from "node:child_process"; import { fileURLToPath } from "node:url";
const AQ = path.join(path.dirname(fileURLToPath(import.meta.url)), ".."), PSQL = process.env.D4_PSQL;
const S = "sql/d4_acionamento.sql", N = "nucleo/despachante.mjs", P = "nucleo/perfis.mjs";
const M = [   // [id, arquivo, trecho, troca, testes]
  ["C0 controle (sem mudança; tem de passar)", S, "begin;", "begin;", "AC-04"],
  ["M01 perfil inativo aceito", S, "if not f.ativo then return 'registro", "if false then return 'registro", "AC-02|AC-27"], ["M02 pausa ignorada", S, "if f.pausado then", "if false then", "AC-12"],
  ["M03 tipo ignorado no bloqueio", S, "if p_tipo is not null and not", "if false and not", "AC-08"], ["M04 tipo ignorado na emissão", S, "if not (coalesce(q->>'tipo','executar') = any(f.tipos))", "if false", "AC-08"],
  ["M05 horário individual ignorado", S, "if fecha is null then return", "if false then return", "AC-09"], ["M06 folga do fim ignorada", S, "if p_novo and fecha <", "if false and fecha <", "AC-09"],
  ["M07 janela da Central ignorada", S, "if j.id is null then return 'janela_central", "if false then return 'janela_central", "AC-11"], ["M08 escopo ignorado", S, "if p_tarefa is not null and j.escopo", "if false and j.escopo", "AC-11"],
  ["M09 saldo ignorado", S, "if not coalesce((s->>'pode')::boolean, false) then", "if false then", "AC-11"], ["M10 interruptor ausente = ligado", S, "= 'true'::jsonb, false)", "= 'true'::jsonb, true)", "AC-03"],
  ["M11 aciona ordem não pendente (gatilho)", S, "if o.estado <> 'pendente' then raise", "if false then raise", "AC-05|AC-16"], ["M12 gatilho não confere permissões", S, "if m is not null then raise", "if false then raise", "AC-08|AC-09"],
  ["M13 segunda sessão toma a ordem", S, "if e.estado = 'em_curso' then", "if false then", "AC-04", "if e.estado <> 'aguardando' or o.estado <> 'acionada' then return", "if false then return", "if exists (select 1 from pts_hml.d4_ac_execucoes e4", "if false and exists (select 1 from pts_hml.d4_ac_execucoes e4"], ["M14 fase aceita de qualquer sessão", S, "and e.sessao = new.sessao)", ")", "AC-20"],
  ["M15 sessão antiga ainda conclui", S, "if e.estado <> 'em_curso' or e.sessao is distinct from p->>'sessao' or e.geracao is distinct from (p->>'geracao')::int then", "if false then", "AC-04|AC-14"],
  ["M16 prazo não conferido na vigia", S, "e5.prazo_ate < now()", "true", "AC-14", "e.prazo_ate >= now()", "false"], ["M17 retomada sem limite", S, "if e.retomadas < f.max_retomadas", "if true", "AC-15"],
  ["M18 sessão antiga continua dona", S, "set estado = 'aguardando', sessao = null, prazo_ate = null, retomadas", "set prazo_ate = now() + interval '1 hour', retomadas", "AC-14"],
  ["M19 demanda gera segunda ordem", S, "if d.codigo is not null then return", "if false then return", "AC-07|AC-26"], ["M20 vez não exclusiva", S, "and (dono is null or ate <= now())", "", "AC-06|AC-18"],
  ["M21 ciclo da Edge aciona de novo", S, "set reacionar = false", "set reacionar = reacionar", "AC-16"], ["M22 recebe com interruptor desligado", S, "m := pts_hml.d4_ac_bloqueio(o.para, o.tipo, o.tarefa, false);", "m := null;", "AC-03"],
  ["M23 cancelada continua", S, "if o.estado = 'cancelada' then return", "if false then return", "AC-19"], ["M24 detalhe cortado", S, "if length(p->>'detalhe') > 2000", "if false", "AC-20"],
  ["M25 pausa por qualquer um", S, "not in ('joana','renato.couto')", "in ('ninguem')", "AC-12"], ["M26 fim da janela inclusivo", S, "h >= p.hora_ini and h < p.hora_fim", "h >= p.hora_ini and h <= p.hora_fim", "AC-10"],
  ["M27 madrugada usa o dia errado", S, "if ontem = any(p.dias)", "if dia = any(p.dias)", "AC-10"], ["M28 vencida depois de iniciada é reemitida", S, "and ev.geracao > 0)) then", "and false)) then", "AC-26"],
  ["M29 volta com execução em curso", "sql/d4_acionamento_volta.sql", "raise exception 'há execução", "raise notice 'há execução", "AC-24"],
  ["M30 previstos vira permissão", P, "a.ordens?.tipos ?? []", "a.ordens?.previstos ?? a.ordens?.tipos ?? []", "AC-22"], ["M31 bloqueado do Registro ignorado", P, "a.limites?.bloqueado === false", "true", "AC-27"],
  ["M32 ramo fora do alcance", N, "if (!(al?.escrita_ramos ?? [])", "if (false && !(al?.escrita_ramos ?? [])", "AC-22"], ["M33 ramo sem o código da ordem", N, "if (!opc.ordem || ", "if (false && ", "AC-22"],
  ["M34 estado não conferido", N, "carregarEstado(lido.texto)", "JSON.parse(lido.texto).estado", "AC-18"], ["M35 vez não é solta", N, 'finally { await ac("vez_soltar", { dono }); }', "finally { }", "AC-06"],
  ["M36 resultado do canal não registrado", N, 'await rpc("pts_central", "acionamento_resultado"', 'await (async () => {})("x"', "AC-28"],
];
const roda = (m, i) => new Promise((ok) => {
  const X = fs.mkdtempSync(path.join(os.tmpdir(), "mut-")), base = "mut" + i, [id, arq, de, para, testes, ...mais] = m;
  for (const d of ["acionamento-d4", "autonomia-d4"]) fs.cpSync(path.join(AQ, "..", d), path.join(X, d), { recursive: true });
  const f = path.join(X, "acionamento-d4", arq); let t = fs.readFileSync(f, "utf8"); if (!t.includes(de) || mais.some((x, k) => k % 2 === 0 && !t.includes(x))) return ok([id, "TRECHO NÃO ENCONTRADO"]);
  t = t.replaceAll(de, para); for (let k = 0; k < mais.length; k += 2) t = t.replaceAll(mais[k], mais[k + 1]); fs.writeFileSync(f, t);
  try { execSync(`${PSQL} -q -c "create database ${base} template acantes"`); execSync(`${PSQL} -d ${base} -q -v ON_ERROR_STOP=1 -f ${path.join(X, "acionamento-d4", S)}`, { stdio: "pipe" }); } catch (e) { return ok([id, "NÃO MONTOU " + String(e.stderr).slice(0, 200)]); }
  const p = spawn("node", ["--test", "--test-concurrency=1", `--test-name-pattern=${testes}`, path.join(X, "acionamento-d4/testes/acionamento.test.mjs")], { env: { ...process.env, D4_BASE: base } });
  p.on("close", (c) => { fs.rmSync(X, { recursive: true }); ok([id, c === 0 ? "VIVA" : "pega"]); }); p.stdout.resume(); p.stderr.resume();
});
const res = [], fila = M.map((m, i) => [m, i]).filter(([m]) => !process.env.SO || new RegExp(process.env.SO).test(m[0]));
await Promise.all([1, 2, 3, 4].map(async () => { for (let x; (x = fila.shift()); ) { const r = await roda(...x); res.push(r); } }));
res.sort((a, b) => a[0].localeCompare(b[0])); for (const r of res) console.log(r.join(": "));
const mut = res.filter((r) => !r[0].startsWith("C0")), ctl = res.find((r) => r[0].startsWith("C0"));
console.log(`mutações: ${mut.filter((r) => r[1] === "pega").length}/${mut.length} pegas; controle ${ctl?.[1] === "VIVA" ? "vivo" : "FALHOU"}`);
process.exit(mut.every((r) => r[1] === "pega") && (!ctl || ctl[1] === "VIVA") ? 0 : 1);
