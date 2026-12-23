// D4 · coordenação pela Joana — cada defeito plantado tem de reprovar o caso indicado. Trabalha em cópias temporárias; o ramo não muda.
// Uso: bash coordenacao-d4/testes/mutacoes.sh   (SO=<id> filtra; 4 ao mesmo tempo)
import { execFile, execSync } from "node:child_process"; import fs from "node:fs"; import os from "node:os"; import path from "node:path"; import { promisify } from "node:util";
const run = promisify(execFile), S = "coordenacao-d4/sql/d4_coordenacao.sql", N = "coordenacao-d4/nucleo/coordenador.mjs", R = "coordenacao-d4/rota/coordenacao.ts", C = "coordenacao-d4/cliente/coordenacao-cliente.mjs", V = "coordenacao-d4/sql/d4_canal_varias_tarefas.sql", A = "acionamento-d4/nucleo/despachante.mjs",
  K = "coordenacao-d4/sql/d4_canal_parecer_e_situacao.sql", F = "coordenacao-d4/nucleo/conferencia.mjs", E8 = "coordenacao-d4/proposta-d1/c8_estados_pts.sql", E9 = "coordenacao-d4/proposta-d1/c9_rt4_custodia.sql", CF = "pecas/custodia/conferir.mjs";
const M = [
  ["P1 qualquer login propõe", S, "if s is null or s <> (p->>'seq')::bigint then return", "if false then return", "CO-04"],
  ["P2 D3 aceito como executor", S, "if i->>'para' = 'desenvolvedor-3' then return", "if false then return", "CO-09", ["(dev1-claude|desenvolvedor-[245678])", "(dev1-claude|desenvolvedor-[2-8])"]],
  ["P3 marca reservada passa", S, "~* '(ENTREGA\\s*:|PARECER\\s*:|JANELA/|COORDENA|\\[\\s*finalidade)'", "~* 'nuncaocorre'", "CO-09"],
  ["P4 instrução sem recuo no texto assinado", S, "replace(i->>'instrucao', E'\\n', E'\\n  | ')", "(i->>'instrucao')", "CO-09"],
  ["P5 projeto sem repositório aceito", S, "if cardinality(pts_hml.d4_repos_do_projeto(pd.projeto)) = 0 then", "if false then", "CO-16"],
  ["P6 proposta antiga continua viva", S, "set estado = 'substituida', motivo = 'nova proposta '", "set estado = 'proposta', motivo = 'nova proposta '", "CO-21"],
  ["P7 desligada ainda propõe", S, "    if not pts_hml.d4_co_ligado() then return jsonb_build_object('status',423,'erro','coordenação desligada'); end if;\n    if exists (select 1 from jsonb_object_keys(p)", "    if exists (select 1 from jsonb_object_keys(p)", "CO-16"],
  ["A1 banco não exige conferência da rota", S, "if coalesce(p->>'conferida','') <> 'true' then", "if false then", "CO-06"],
  ["A2 assinatura antiga vale", S, "if em not between now() - interval '10 minutes'", "if em not between now() - interval '10 days'", "CO-06"],
  ["A3 corpo não é comparado", S, "if p->>'corpo' is distinct from (case op", "if false and p->>'corpo' is distinct from (case op", "CO-06", null, null],
  ["A4 assinatura reutilizável", S, "if not found then return jsonb_build_object('status',409,'erro','assinatura já usada: assine de novo'); end if;", "", "CO-06"],
  ["A5 quem não decide autoriza", S, "then 'ver' else 'decidir' end);", "then 'ver' else 'ver' end);", "CO-08"],
  ["A6 proposta vencida é autorizada", S, "if pr.estado = 'proposta' and pr.vence_em <= now() then", "if false then", "CO-21"],
  ["A7 conteúdo pode mudar", S, "  if (to_jsonb(new) - array", "  if false and (to_jsonb(new) - array", "CO-21"],
  ["A8 rota não confere a passkey", R, "if (m) return resp(403", "if (false) return resp(403", "CO-06"],
  ["A9 rota sem conferidor autoriza", R, "if (!conferir) return resp(503", "if (!conferir) conferir = async () => null; if (!conferir) return resp(503", "CO-06"],
  ["A10 rota aceita campo a mais", R, "if (!so(corpo, campos) || typeof", "if (typeof", "CO-06"],
  ["A11 tela assina texto trocado", C, "sha !== p.texto_sha256", "false", "CO-06"],
  ["A12 coordenador confia na linha gravada", F, "await conferirPasskey(a.corpo, a.assinatura)", "null", "CO-07"],
  ["L1 liga sem autorização", S, "if pr.estado <> 'autorizada' then return 'proposta '", "if false then return 'proposta '", "CO-05", ["  if l ? 'erro' then return l->>'erro'; end if;", ""], ["if least(pr.autorizada_ate, (l->>'ate')::timestamptz) <= now() then return", "if false then return"]],
  ["L2 recusa do PTS ignorada", S, "if (r->>'status')::int is distinct from 201 then raise", "if (r->>'status')::int is distinct from 201 then continue; raise", "CO-16"],
  ["L3 liga duas vezes", S, "    if pr.ligada_em is not null then return jsonb_build_object('status',200,'ja_existia',true); end if;\n", "", "CO-19"],
  ["E1 teto de ordens ignorado", S, "if livres < 1 then return", "if false then return", "CO-10", ["if not aud and livres < (case", "if false and livres < (case"], [N, "if (a.saldo.usadas >= a.assinado.ordens)", "if (false)"]],
  ["E2 custo ignorado", S, "if falta > (s->>'custo_max_brl')::numeric then", "if false then", "CO-29"],
  ["E3 validade ignorada", S, "if least(pr.autorizada_ate, (l->>'ate')::timestamptz) <= now() then return", "if false then return", "CO-21", [N, "if (h < 0.5)", "if (false)"], ["if o.expira_em > least(pr.autorizada_ate, (pts_hml.d4_co_limites(pr)->>'ate')::timestamptz) then", "if false then"]],
  ["E4 texto da ordem não é comparado", S, " or o.texto is distinct from e->>'texto' then", " then", "CO-13"],
  ["E5 sem trava na emissão", S, "  if new.id !~ '^PRP-' then return new; end if;", "  return new;", "CO-01"],
  ["E6 auditoria emitida sem canal nenhum", S, "if x->>'canal' is null then return", "if false then return", "CO-14"],
  ["E7 suspensa ainda aciona", S, "  if c.codigo is null then return new; end if;\n  select * into pr", "  return new;\n  select * into pr", "CO-12", [N, "const a = validas.get(f.proposta); if (!a) return", "return null; const a = validas.get(f.proposta); if (!a) return"]],
  ["E8 correção sem parecer", S, "if pe->>'veredito' is distinct from 'CORRIGIR' then return", "if false then return", "CO-34"],
  ["E9 item vai a qualquer especialista", N, "\"so:\" + id", "\"so:desenvolvedor-6\"", "CO-18"],
  ["D1 parecer sem Ed25519 anda", S, "if not coalesce((au->>'autenticado')::boolean, false) then return jsonb_build_object('valido', false", "if false then return jsonb_build_object('valido', false", "CO-20"],
  ["D2 trava do banco derruba a rodada", A, "catch (e) { r = { acionar: false, motivo: String(e.message).slice(0, 200) }; }", "catch (e) { throw e; }", "CO-32"],
  ["D3 disponibilidade de D1 a D3 inventada", S, "select jsonb_object_agg(a, pts_hml.d4_co_espera_central(a, null) is null)", "select jsonb_object_agg(a, true)", "CO-14"],
  ["V1 canal compara com a entrega de outra tarefa", V, " and e.dados->>'tarefa' = r.tarefa order by$b$", " order by$b$", "CO-18"],
  ["C1 aviso repetido", S, "z where not exists (select 1 from pts_hml.d4_co_avisos a where a.marco = z.marco)", "z where true", "CO-01"],
  ["C2 aviso encerra a mensagem do Renato", S, "      if exists (select 1 from estudio_joana.recebimento rc join", "      if false and exists (select 1 from estudio_joana.recebimento rc join", "CO-17"],
  ["C3 correção do D3 trava o aviso", S, "and not (ep.autor = 'revisor' and ('evento:' || rc.evento) = any(marcos))", "", "CO-02"],
  ["C4 aviso sem identidade da Joana", S, "public.estudio_joana('responder', jsonb_build_object('login_mcp', lj,", "public.estudio_joana('responder', jsonb_build_object('login_mcp', 'x',", "CO-01"],
  ["S1 porta aberta a authenticated", S, "revoke all on function public.pts_d4_coordenacao(text, jsonb) from public, anon, authenticated;", "grant execute on function public.pts_d4_coordenacao(text, jsonb) to anon, authenticated;", "CO-23"],
  // correções do parecer D3 2d45925
  ["C1a banco não refaz o texto assinado", S, "or b[4] is distinct from estudio_joana._sha(pts_hml.d4_co_texto(q)) then return fora", "then return fora", "CO-26"],
  ["C1b coordenador não refaz o texto", F, "if (c.sha256 !== sha) return", "if (false) return", "CO-26"],
  ["C1c coordenador não confere a ordem antes de acionar", N, "return conferirOrdem(a, a.assinado.sha256, f.demanda, f);", "return null;", "CO-27"],
  ["C1d limites do banco maiores que os assinados", N, "return conferirOrdem(a, a.assinado.sha256, f.demanda, f);", "return null;", "CO-07", [F, "const m = await conferirPasskey(a.corpo, a.assinatura); if (m) return { erro: m };", ""]],
  ["C2a banco aceita invisível no item", S, "if m is not null then return jsonb_build_object('status',422,'erro','item ' || n || ': ' || m); end if;", "", "CO-28"],
  ["C2b banco aceita invisível no resumo", S, "if m is not null then return jsonb_build_object('status',422,'erro','resumo: ' || m); end if;", "", "CO-28"],
  ["C2c tela assina texto com invisível", C, "if (oculto) throw", "if (false) throw", "CO-28"],
  ["C2d faixa de etiquetas esquecida no banco", S, "[127,160)", "[127,128)", "CO-28"],
  ["C2e linhas vazias escondem o resto", S, "'(\\n[ \\t]*){5}'", "'nuncaocorre'", "CO-28"],
  ["C2f espaço especial fica no texto", S, "select regexp_replace(regexp_replace(coalesce(p, ''), '[\\u00a0\\u1680\\u2000-\\u200a\\u202f\\u205f\\u3000]', ' ', 'g')", "select regexp_replace(regexp_replace(coalesce(p, ''), 'nuncaocorre', ' ', 'g')", "CO-28"],
  ["C3a reacionamento não é lançado", S, "insert into pts_hml.d4_co_custos (acionamento, codigo, proposta, custo_brl) values (new.id, c.codigo, pr.codigo, pts_hml.d4_co_custo(c.para));", "if not exists (select 1 from pts_hml.d4_co_custos where codigo = c.codigo) then insert into pts_hml.d4_co_custos (acionamento, codigo, proposta, custo_brl) values (new.id, c.codigo, pr.codigo, pts_hml.d4_co_custo(c.para)); end if;", "CO-29"],
  ["C3b custo não reserva a auditoria", S, "case when aud then 0 else (s->>'custo_reservado_brl')::numeric", "case when true then 0 else (s->>'custo_reservado_brl')::numeric", "CO-29"],
  ["C4a teto não cobre a auditoria", S, "if pr.teto_ordens not between n and 30", "if pr.teto_ordens not between 1 and 30", "CO-10"],
  ["C4b complemento somado depois de nova autorização", S, "where proposta = p.codigo and em >= ult order by em loop", "where proposta = p.codigo order by em loop", "CO-30"],
  ["C4c complemento em proposta suspensa", S, "if pr.estado <> 'autorizada' or pr.autorizada_ate <= now() then return jsonb_build_object('status',409,'erro','complemento", "if false then return jsonb_build_object('status',409,'erro','complemento", "CO-30"],
  ["C4d complemento não soma ordens", S, "n := n + b[5]::int;", "n := greatest(n, b[5]::int);", "CO-30"],
  ["C5a conversa diz aprovado sem prova", S, "when z3.p->>'veredito' = 'APROVADO' then", "when e1.tipo in ('aprovado','revisao') then", "CO-34"],
  ["C5b canal marca aprovado sem Ed25519", K, "  if not coo and not", "  if not", "CO-34"],
  ["C5c nova auditoria sem nova assinatura", S, "      and exists (select 1 from pts_hml.d4_co_assinaturas z where z.proposta = c.proposta and z.em >", "      and exists (select 1 from pts_hml.d4_co_assinaturas z where z.proposta = c.proposta and z.em <>", "CO-34"],
  ["C6a desligada para a rodada inteira", N, "  const recusada = new Map(", "  if (!ligada) return { executou: false, coordenacao: \"desligada\", emitidas: [], acionadas: [], esperando: [], motivos: {} };\n  const recusada = new Map(", "CO-31"],
  ["C6b desligada impede a retomada", S, "when not pts_hml.d4_co_ligado() and not exists (select 1 from pts_hml.acionamentos_central a where a.ordem = new.ordem) then", "when not pts_hml.d4_co_ligado() then", "CO-31"],
  ["C6c proposta parada toma a vez da demanda comum", A, "? { ...x, situacao: \"em_espera\" } : x", "? x : x", "CO-31"],
  ["C7a aprovação visual revogada não para", S, "if not coalesce((x->>'ok')::boolean, false) then return 'aprovação visual: '", "if false then return 'aprovação visual: '", "CO-32"],
  ["C10a situação pelo último fato", K, "select case when (select count(*) from tar) < 2", "select case when true", "CO-35"],
  ["C10b só a execução aberta conta", K, "when bool_or(tipo in ('encaminhado','andamento')) then 'em_execucao'", "when bool_and(tipo in ('encaminhado','andamento')) then 'em_execucao'", "CO-35"],
  ["G1 canal segregado aciona o D3", S, "m := case when c.para = 'desenvolvedor-3' and pts_hml.d4_co_canal_d3()->>'canal' is distinct from 'central' then", "m := case when false then", "CO-33"],
  ["G2 auditoria não sai para o canal segregado", N, "if (!ligada || canal.canal !== \"segregado\"", "if (true || canal.canal !== \"segregado\"", "CO-33"],
  ["G3 janela sugerida inclui o D3 segregado", N, "...(canalD3 === \"segregado\" ? [] : [D3])", "D3", "CO-33"],
  ["S2 função interna aberta à service_role", S, "from public, anon, authenticated, service_role'; end loop", "from public, anon, authenticated'; end loop", "CO-23"],
  // propostas ao D1
  ["D8a estado sem fato na Central", E8, "  if f is null then return null; end if;\n  return case", "  return null;\n  return case", "CO-36"],
  ["D8b vai ao Renato sem parecer da entrega atual", E8, "when p_para in ('em_teste','aguardando_aprovacao') and f->>'parecer' is null then", "when false then", "CO-36"],
  ["D9a listagem sem as ordens", S, "'ordens', coalesce((select jsonb_agg(jsonb_build_object('codigo', o.ordem_id, 'proposta'", "'ordens_x', coalesce((select jsonb_agg(jsonb_build_object('codigo', o.ordem_id, 'proposta'", "CO-37"],
  ["D9b decisão disfarçada passa", CF, " && !d.impressao && d.evento_assinado === null", "", "CO-37"],
  ["D9c conferidor não confere a passkey da autorização", CF, "conferir(chave, a.corpo, a.passkey)", "null", "CO-37"],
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
    try { for (const f of ["coordenacao-d4/proposta-d1/pts_hml_joana_d4_d8.sql", V, K, S, ...(/CO-3[67]/.test(alvo) ? [E9, E8] : [])]) psql(db, "-f " + path.join(d, f)); } catch (e) { return [nome, "SQL NÃO CARREGA: " + String(e.stderr).slice(0, 160)]; }
    try { const { stdout } = await run("node", ["--test", "--experimental-strip-types", "--no-warnings", "--test-reporter=tap", `--test-name-pattern=${alvo}`, "coordenacao-d4/testes/coordenacao.test.mjs"], { cwd: d, env: { ...process.env, D4_PECAS: path.join(d, "pecas"), CO_BASE: db, CO_BASE_D1: db, D4_PARTES: "1", D4_PARTE: "0" }, maxBuffer: 1e8, timeout: 90000 }); return [nome, new RegExp(`^ok \\d+ - ${alvo} (?!.*# SKIP)`, "m").test(stdout) ? "SOBREVIVEU" : "O CASO NÃO RODOU", alvo, ""]; }
    catch (e) { const m = String(e.stdout).match(/not ok \d+ - (CO-\d+)[^]*?error: (?:\|-\n)?\s*(.{0,110})/); return [nome, m && m[1] === alvo ? "pega" : "FALHA SEM CASO: " + String(e.stdout).slice(0, 200), alvo, m?.[2]]; }
  } finally { fs.rmSync(d, { recursive: true, force: true }); }
}
const lista = [["CONTROLE sem defeito", S, "begin;", "begin;", "CO-01"], ...M].filter((m) => !process.env.SO || new RegExp(process.env.SO).test(m[0])), res = []; let i = 0;
await Promise.all(Array.from({ length: 4 }, async () => { while (i < lista.length) { const k = i++; res[k] = await uma(lista[k], k); } }));
let ruins = 0; for (const [nome, r, alvo, det] of res) { const bom = nome.startsWith("CONTROLE") ? r === "SOBREVIVEU" : r === "pega"; if (!bom) ruins++; console.log(`${bom ? "✔" : "✖"} ${nome}: ${nome.startsWith("CONTROLE") && bom ? "passa, como deve" : r}${alvo ? ` (${alvo}: ${det})` : ""}`); }
console.log(`defeitos pegos: ${res.filter((r) => r[1] === "pega").length} de ${lista.filter((m) => !m[0].startsWith("CONTROLE")).length}`); process.exit(ruins ? 1 : 0);
