// D4 · coordenação pela Joana — cada defeito plantado tem de reprovar o caso indicado. Trabalha em cópias temporárias; o ramo não muda.
// Uso: bash coordenacao-d4/testes/mutacoes.sh   (SO=<id> filtra; 4 ao mesmo tempo)
import { execFile, execSync } from "node:child_process"; import fs from "node:fs"; import os from "node:os"; import path from "node:path"; import { promisify } from "node:util";
const run = promisify(execFile), S = "coordenacao-d4/sql/d4_coordenacao.sql", N = "coordenacao-d4/nucleo/coordenador.mjs", R = "coordenacao-d4/rota/coordenacao.ts", C = "coordenacao-d4/cliente/coordenacao-cliente.mjs", V = "coordenacao-d4/sql/d4_canal_varias_tarefas.sql", A = "acionamento-d4/nucleo/despachante.mjs";
const M = [
  ["P1 qualquer login propõe", S, "if s is null or s <> (p->>'seq')::bigint then return", "if false then return", "CO-04"],
  ["P2 D3 aceito como executor", S, "if i->>'para' = 'desenvolvedor-3' then return", "if false then return", "CO-09", ["(dev1-claude|desenvolvedor-[245678])", "(dev1-claude|desenvolvedor-[2-8])"]],
  ["P3 marca reservada passa", S, "~* '(ENTREGA\\s*:|PARECER\\s*:|JANELA/|\\[\\s*finalidade)'", "~* 'nuncaocorre'", "CO-09"],
  ["P4 instrução sem recuo no texto assinado", S, "replace(i->>'instrucao', E'\\n', E'\\n  | ')", "(i->>'instrucao')", "CO-09"],
  ["P5 projeto sem repositório aceito", S, "if cardinality(pts_hml.d4_repos_do_projeto(pd.projeto)) = 0 then", "if false then", "CO-16"],
  ["P6 proposta antiga continua viva", S, "update pts_hml.d4_co_propostas set estado = 'substituida'", "update pts_hml.d4_co_propostas set estado = 'proposta'", "CO-21"],
  ["P7 desligada ainda propõe", S, "    if not pts_hml.d4_co_ligado() then return jsonb_build_object('status',423,'erro','coordenação desligada'); end if;\n    if exists (select 1 from jsonb_object_keys(p)", "    if exists (select 1 from jsonb_object_keys(p)", "CO-16"],
  ["A1 banco não exige conferência da rota", S, "if coalesce(p->>'conferida','') <> 'true' then", "if false then", "CO-06"],
  ["A2 assinatura antiga vale", S, "if em not between now() - interval '10 minutes'", "if em not between now() - interval '10 days'", "CO-06"],
  ["A3 corpo não é comparado", S, "if p->>'corpo' is distinct from pts_hml.d4_co_corpo(pr, p->>'em') then", "if false then", "CO-06"],
  ["A4 assinatura reutilizável", S, "if not found then return jsonb_build_object('status',409,'erro','assinatura já usada: assine de novo'); end if;", "", "CO-06"],
  ["A5 quem não decide autoriza", S, "then 'ver' else 'decidir' end);", "then 'ver' else 'ver' end);", "CO-08"],
  ["A6 proposta vencida é autorizada", S, "if pr.estado = 'proposta' and pr.vence_em <= now() then", "if false then", "CO-21"],
  ["A7 conteúdo pode mudar", S, "  if (to_jsonb(new) - array", "  if false and (to_jsonb(new) - array", "CO-21"],
  ["A8 rota não confere a passkey", R, "if (m) return resp(403", "if (false) return resp(403", "CO-06"],
  ["A9 rota sem conferidor autoriza", R, "if (!conferir) return resp(503, { erro: \"conferência da passkey indisponível nesta instalação; nada foi autorizado\" });", "if (!conferir) conferir = async () => null;", "CO-06"],
  ["A10 rota aceita campo a mais", R, "if (!so(corpo, [\"proposta\", \"em\", \"corpo\", \"assinatura\"]) || typeof", "if (typeof", "CO-06"],
  ["A11 tela assina texto trocado", C, "sha !== p.texto_sha256", "false", "CO-06"],
  ["A12 coordenador confia na linha gravada", N, "await portas.conferirPasskey(a.corpo, a.assinatura)", "null", "CO-07"],
  ["L1 liga sem autorização", S, "if pr.estado <> 'autorizada' then return 'proposta '", "if false then return 'proposta '", "CO-05", ["if not exists (select 1 from pts_hml.d4_co_assinaturas where proposta = pr.codigo) then", "if false then"], ["if pr.autorizada_ate <= now() then return", "if false then return"]],
  ["L2 recusa do PTS ignorada", S, "if (r->>'status')::int is distinct from 201 then raise", "if (r->>'status')::int is distinct from 201 then continue; raise", "CO-16"],
  ["L3 liga duas vezes", S, "    if pr.ligada_em is not null then return jsonb_build_object('status',200,'ja_existia',true); end if;\n", "", "CO-19"],
  ["E1 teto de ordens ignorado", S, "if n >= pr.teto_ordens then", "if false then", "CO-10"],
  ["E2 custo ignorado", S, "if gasto + c > pr.custo_max_brl then", "if false then", "CO-11"],
  ["E3 validade ignorada", S, "if pr.autorizada_ate <= now() then return", "if false then return", "CO-21", null, null, [N, "if (h < 0.5)", "if (false)"], [S, "if o.expira_em > pr.autorizada_ate then", "if false then"]],
  ["E4 texto da ordem não é comparado", S, " or o.texto is distinct from e->>'texto' then", " then", "CO-13"],
  ["E5 sem trava na emissão", S, "  if new.id !~ '^PRP-' then return new; end if;", "  return new;", "CO-01"],
  ["E6 auditoria emitida com D3 bloqueado", S, "if coalesce((pts_hml._central_politica(e->>'para')->>'bloqueado')::boolean, true) then return jsonb_build_object('status',423", "if false then return jsonb_build_object('status',423", "CO-14"],
  ["E7 suspensa ainda aciona", S, "  if pr.codigo is null then return new; end if;\n  perform 1", "  return new;\n  perform 1", "CO-12"],
  ["E8 correção sem parecer", N, "if (e.erro) return e;", "if (e.erro) return ordem;", "CO-12", null, null, [N, "async preparar(d, ordem) {", "async preparar(d, ordem) { return { ...ordem };"]],
  ["E9 item vai a qualquer especialista", N, "\"so:\" + id", "\"so:desenvolvedor-6\"", "CO-18"],
  ["D1 parecer sem Ed25519 anda", S, "pts_hml.cfg('d4_coordenacao')->'aceitar_sem_ed25519' = 'true'::jsonb or", "true or", "CO-20"],
  ["D2 trava do banco derruba a rodada", A, "catch (e) { r = { acionar: false, motivo: String(e.message).slice(0, 200) }; }", "catch (e) { throw e; }", "CO-12"],
  ["D3 disponibilidade de D1 a D3 inventada", S, "if m is not null then return jsonb_build_object('acionar',false,'adiada',true,'motivo',m); end if;\n    begin return", "begin return", "CO-14", ["select jsonb_object_agg(a, pts_hml.d4_co_espera_central(a, null) is null)", "select jsonb_object_agg(a, true)"]],
  ["V1 canal compara com a entrega de outra tarefa", V, " and e.dados->>'tarefa' = r.tarefa order by$b$", " order by$b$", "CO-18"],
  ["C1 aviso repetido", S, "z where not exists (select 1 from pts_hml.d4_co_avisos a where a.marco = z.marco)", "z where true", "CO-01"],
  ["C2 aviso encerra a mensagem do Renato", S, "      if exists (select 1 from estudio_joana.recebimento rc join", "      if false and exists (select 1 from estudio_joana.recebimento rc join", "CO-17"],
  ["C3 correção do D3 trava o aviso", S, "and not (ep.autor = 'revisor' and ('evento:' || rc.evento) = any(marcos))", "", "CO-02"],
  ["C4 aviso sem identidade da Joana", S, "public.estudio_joana('responder', jsonb_build_object('login_mcp', lj,", "public.estudio_joana('responder', jsonb_build_object('login_mcp', 'x',", "CO-01"],
  ["S1 porta aberta a authenticated", S, "revoke all on function public.pts_d4_coordenacao(text, jsonb) from public, anon, authenticated;", "grant execute on function public.pts_d4_coordenacao(text, jsonb) to anon, authenticated;", "CO-23"],
];
const raiz = process.cwd(), base0 = process.env.D4_PSQL, psql = (db, args) => execSync(`${base0} -q -v ON_ERROR_STOP=1 -d ${db} ${args}`, { stdio: ["ignore", "ignore", "pipe"] });
const copia = (k) => { const d = fs.mkdtempSync(path.join(os.tmpdir(), "comut-")); fs.chmodSync(d, 0o755); for (const p of ["coordenacao-d4", "acionamento-d4", "autonomia-d4"]) fs.cpSync(path.join(raiz, p), path.join(d, p), { recursive: true });
  fs.cpSync(process.env.D4_PECAS, path.join(d, "pecas"), { recursive: true }); return d; };
async function uma([nome, arq, de, para, alvo, ...mais], k) {
  const d = copia(k), db = `mut_${process.pid}_${k}`, trocas = [[arq, de, para], ...mais.filter(Boolean).map((m) => (m.length === 3 ? m : [arq, ...m]))];
  try {
    for (const [f, a, b] of trocas) { const p = path.join(d, f), t = fs.readFileSync(p, "utf8"); if (!t.includes(a)) return [nome, "TRECHO AUSENTE: " + a.slice(0, 60)]; fs.writeFileSync(p, t.replace(a, () => b)); }
    fs.copyFileSync(path.join(d, R), path.join(d, "pecas/joana-estudio-d4/rota/coordenacao.ts"));
    psql("postgres", `-c "create database ${db} template coantes"`);
    try { for (const f of ["coordenacao-d4/proposta-d1/pts_hml_joana_d4_d8.sql", V, S]) psql(db, "-f " + path.join(d, f)); } catch (e) { return [nome, "SQL NÃO CARREGA: " + String(e.stderr).slice(0, 160)]; }
    try { const { stdout } = await run("node", ["--test", "--experimental-strip-types", "--no-warnings", "--test-reporter=tap", `--test-name-pattern=${alvo}`, "coordenacao-d4/testes/coordenacao.test.mjs"], { cwd: d, env: { ...process.env, D4_PECAS: path.join(d, "pecas"), CO_BASE: db, D4_PARTES: "1", D4_PARTE: "0" }, maxBuffer: 1e8, timeout: 90000 }); return [nome, new RegExp(`^ok \\d+ - ${alvo} (?!.*# SKIP)`, "m").test(stdout) ? "SOBREVIVEU" : "O CASO NÃO RODOU", alvo, ""]; }
    catch (e) { const m = String(e.stdout).match(/not ok \d+ - (CO-\d+)[^]*?error: (?:\|-\n)?\s*(.{0,110})/); return [nome, m && m[1] === alvo ? "pega" : "FALHA SEM CASO: " + String(e.stdout).slice(0, 200), alvo, m?.[2]]; }
  } finally { fs.rmSync(d, { recursive: true, force: true }); }
}
const lista = [["CONTROLE sem defeito", S, "begin;", "begin;", "CO-01"], ...M].filter((m) => !process.env.SO || new RegExp(process.env.SO).test(m[0])), res = []; let i = 0;
await Promise.all(Array.from({ length: 4 }, async () => { while (i < lista.length) { const k = i++; res[k] = await uma(lista[k], k); } }));
let ruins = 0; for (const [nome, r, alvo, det] of res) { const bom = nome.startsWith("CONTROLE") ? r === "SOBREVIVEU" : r === "pega"; if (!bom) ruins++; console.log(`${bom ? "✔" : "✖"} ${nome}: ${nome.startsWith("CONTROLE") && bom ? "passa, como deve" : r}${alvo ? ` (${alvo}: ${det})` : ""}`); }
console.log(`defeitos pegos: ${res.filter((r) => r[1] === "pega").length} de ${lista.filter((m) => !m[0].startsWith("CONTROLE")).length}`); process.exit(ruins ? 1 : 0);
