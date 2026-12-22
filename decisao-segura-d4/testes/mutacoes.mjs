// D4 · contraprovas: um defeito por vez, numa cópia; o teste indicado tem de falhar. O trecho precisa existir exatamente 1 vez. Chamado por rodar.sh.
import fs from "node:fs"; import path from "node:path"; import { spawn, execFileSync } from "node:child_process"; import { fileURLToPath } from "node:url";
const Q = path.dirname(path.dirname(fileURLToPath(import.meta.url))), [cmd, ...base] = process.env.D4_PSQL.split(" "), EDGE = path.dirname(process.env.D4_PTS_INDEX), TMP = path.resolve(EDGE, "../../../..");
const pg = (d, q) => execFileSync(cmd, [...base, "-d", d, "-q", "-v", "ON_ERROR_STOP=1", "-f", "-"], { input: q, stdio: ["pipe", "pipe", "pipe"] });
const S = "sql", T = "ts", I = "index", K = "tec", SQL = fs.readFileSync(Q + "/sql/d4_decisao_segura.sql", "utf8"), TS = fs.readFileSync(EDGE + "/decisao-maestro.ts", "utf8"), TEC = fs.readFileSync(EDGE + "/decisao-tecnica.ts", "utf8"), IDX = fs.readFileSync(EDGE + "/index.ts", "utf8");
const M = [
  // CA-1
  [S, "if m is not null then perform pts_hml.d4_invalidar(d.id, m, jsonb_build_object('ordem', o.ordem_id), 'central'); end if;", "", "V2", "entrega nova não derruba a aprovação"],
  [S, "o.tipo not in ('executar','auditar')", "o.tipo not in ('executar')", "V4", "parecer novo não derruba"],
  [S, "    when p_conteudo->'parecer' is distinct from p_central->'parecer' then", "    when false then", "V4", "parecer trocado passa"],
  [S, "  update pts_hml.decisoes set decidido_em = now(), decisao = 'devolvida_auditoria', por = 'orquestrador' where tarefa = d.tarefa and motivo = 'publicacao' and decidido_em is null;", "", "V2", "publicação fica aberta depois da queda"],
  [S, "    when o->>'ponta' is distinct from c->>'commit' then", "    when false then", "V1", "ponta do ramo não é comparada"],
  [S, "(o->>'sha256' is distinct from c#>>'{previa,sha256}' or", "(", "V1", "prévia não é comparada"],
  [S, "or o->>'anterior_sha256' is distinct from c#>>'{previa,anterior_sha256}') then", ") then", "V1", "tela anterior não é comparada"],
  [S, "    when o->>'parecer_sha256' is distinct from c#>>'{parecer,sha256}' then", "    when false then", "C3", "arquivo do parecer não é comparado"],
  [S, "r[3] <> e[3] or a.cid < o.cid", "false", "C1", "parecer de outro commit aceito"],
  [S, "or a.cid < o.cid then", "then", "C1", "parecer anterior à entrega aceito"],
  [S, "if m is not null then return m; end if;\n  if d.conteudo", "if d.conteudo", "V7", "invalidação registrada é ignorada"],
  [S, "  if d.conteudo is null then return 'aprovação antiga, sem conteúdo registrado'; end if;", "  if d.conteudo is null then return null; end if;", "V9", "aprovação antiga continua valendo"],
  [S, "v.dados->>'resultado' in ('reprovado','parcial')", "false", "V8", "teste reprovado depois é ignorado"],
  [S, "    if new.por <> 'orquestrador' or not exists (select 1 from pts_hml.d4_invalidacoes where decisao = ap.id) then", "    if false then", "V10", "aprovada volta ao ciclo sem invalidação"],
  [S, "  select estado into est from pts_hml.tarefas where id = o.tarefa for update;", "  select estado into est from pts_hml.tarefas where id = o.tarefa;", "T2", "entrega não espera a decisão em curso"],
  [T, "if (ponta !== c.commit) {", "if (false) {", "V7", "sem releitura depois de gravar"],
  // CA-2
  [S, "new.commit := c->>'commit';", "", "R1", "decisão sem commit"],
  [S, "new.previa_sha256 := c#>>'{previa,sha256}';", "", "R1", "decisão sem hash da prévia"],
  [S, "(p->'ancora') || jsonb_build_object('conteudo', a.conteudo, 'assinado', p->>'resultado')", "(p->'ancora')", "R1", "conteúdo não vai na cadeia"],
  [T, "corpoDecisao({ decisao: a.decisao, resultado, motivo, em })", "corpoDecisao({ decisao: a.decisao, resultado, motivo: txt, em })", "A2", "passkey não cobre o conteúdo"],
  [S, "before insert or update on pts_hml.decisoes for each row execute function pts_hml.d4_decisao_conteudo()", "before update of decidido_em on pts_hml.decisoes for each row execute function pts_hml.d4_decisao_conteudo()", "R3", "colunas graváveis por fora"],
  [S, "  if tg_op = 'DELETE' or old.uso is not null or new.uso is null", "  if false", "R3", "apresentação alterável"],
  // CA-3
  [S, "create trigger d4_decisao_exige_conteudo before insert on pts_hml.eventos for each row", "create trigger d4_decisao_exige_conteudo before insert on pts_hml.eventos for each row when (false)", "C5", "rotas antigas voltam a aprovar", (s) => s.replace("  if tx is null and new.decisao in", "  if false and new.decisao in")],
  [S, "if para not in ('aprovada','publicacao_autorizada') then return new", "if para not in ('aprovada') then return new", "E4", "autorização sem conteúdo aceita por fora da rota", (s) => s.replace("new.decisao in ('aprovada','publicacao_autorizada') then raise", "new.decisao in ('aprovada') then raise")],
  [S, "    if a.vence_em <= now() then", "    if false then", "A5", "apresentação vencida aceita", (s) => s.replace("uso is null and vence_em > now();", "uso is null;")],
  [S, "    if a.humano is distinct from p->>'humano' then", "    if false then", "A5", "apresentação de outra pessoa aceita", (s) => s.replace("and humano = new.por and", "and")],
  [S, "    if exists (select 1 from pts_hml.d4_apresentacoes where uso_chave = p->>'chave') then", "    if false then", "A6", "chave repetida não é conflito"],
  [S, "if a.uso_chave = p->>'chave' and a.uso = p->>'resultado' and a.uso_texto = p->>'texto' then", "if a.uso_chave = p->>'chave' then", "A6", "mesma chave com outro texto é tida como repetida"],
  [S, "not coalesce((o->>'em')::timestamptz between now() - interval '2 minutes' and now() + interval '1 minute', false)\n", "o->>'em' is null\n", "C6", "leitura velha aceita"],
  [S, "    if p->>'motivo' is distinct from ltrim(", "    if false and p->>'motivo' is distinct from ltrim(", "C6", "motivo sem o conteúdo aceito pelo banco"],
  [S, "jsonb_typeof(p->'passkey') is distinct from 'object'", "false", "C6", "banco aceita sem passkey"],
  [S, "revoke all on function public.pts_decisao_d4(text, jsonb), ", "grant execute on function public.pts_decisao_d4(text, jsonb) to anon; revoke all on function ", "C6", "porta do banco aberta ao público"],
  [S, "  if r[1] <> 'APROVADO' then", "  if false then", "C1", "parecer CORRIGIR aprova"],
  [S, "  if r is null or r[2] <> a.ordem_id then", "  if r is null then", "C1", "parecer de outra ordem aceito"],
  [S, "x.estado = 'concluida' and (x.para = a.para or pts_hml.mesmo_emissor(x.para, a.para))", "false", "C1", "o autor audita a própria entrega"],
  [S, "  if n <> 1 then", "  if n < 1 then", "C1", "duas linhas ENTREGA aceitas"],
  [S, "'gravar', jsonb_build_object(", "'gravar_x', jsonb_build_object(", "R2", "custódia fora da transação não é percebida"],
  [T, 'if (b.codigo !== c.demanda || b.commit !== c.commit || b.sha256 !== (c.relatorio?.apresentado_sha256 ?? c.previa?.sha256) || b.conteudo_sha256 !== a.conteudo_sha256) throw', "if (false) throw", "A3", "o que a tela mostrou não é comparado"],
  [T, "  if (!chave) throw new Recusa(503", "  if (false) throw new Recusa(503", "C7", "decide sem passkey cadastrada"],
  [T, "  if (mp) throw", "  if (false) throw", "A2", "assinatura inválida aceita"],
  [T, "if (!(Math.abs(Date.parse(em) - Date.now()) <= VALIDADE_PASSKEY_MIN * 60e3)) throw", "if (false) throw", "A2", "assinatura vencida aceita"],
  [T, "    if (!token) throw", "    if (false) throw", "C2", "sem acesso ao GitHub segue"],
  [T, "    if (r.status !== 200) throw", "    if (r.status === 999) throw", "C2", "erro do GitHub ignorado"],
  [T, "  if (/<script\\b|", "  if (/<nunca\\b|", "C4", "tela com script aceita"],
  [T, "if (/<\\/style|@import/i.test(s)) throw", "if (false) throw", "C4", "folha com @import aceita"],
  [T, 'if ("recusa" in lg) return', 'if (false) return', "A1", "rota sem login"],
  [T, "const fora = Object.keys(b).filter((k) => !CAMPOS.has(k) || (tecnica && FORA_TEC.has(k)));", "const fora: string[] = [];", "A4", "campo a mais aceito"],
  // publicação e ajuste
  [S, "(c->>'finalidade' = 'publicacao' and p->>'resultado' = case when c ? 'relatorio' then 'publicacao_autorizada' else 'publicada' end)", "p->>'resultado' in ('publicada','publicacao_autorizada')", "P1", "aprovação visual serve para publicar"],
  [S, "case when ap.conteudo::jsonb->'previa' is distinct from c->'previa' or", "case when false or", "P2", "publica prévia que não é a aprovada"],
  [S, "((x.demanda = p->>'demanda' and x.tarefa <> t.id) or", "(false or", "P3", "demanda serve para outra tarefa"],
  [S, "    if m is null and p->>'resultado' = 'aprovada' then m := pts_hml.d4_ajuste_pedido", "    if false then m := pts_hml.d4_ajuste_pedido", "J1", "versão com ajuste pedido é aprovada"],
  // estados separados (item 1)
  [S, "    if new.por <> 'orquestrador' or de is distinct from 'publicacao_autorizada'", "    if false and new.por <> 'orquestrador' or false and de is distinct from 'publicacao_autorizada'", "E4", "'publicada' declarada sem comprovação", (s) => s.replace("       or not exists (select 1 from pts_hml.d4_publicacoes where tarefa = new.tarefa and prova", "       or false and not exists (select 1 from pts_hml.d4_publicacoes where tarefa = new.tarefa and prova")],
  [S, "    if new.decisao = 'publicada' then raise", "    if false then raise", "E4", "uma decisão volta a dizer 'publicada'"],
  [S, "when 'publicada' then 'publicacao_autorizada' else p->>'resultado' end;", "when '-' then '' else p->>'resultado' end;", "E1", "autorizar grava 'publicada'"],
  [S, "then case when pb.tarefa is not null then 'publicada' else 'autorizada_antes_da_separacao' end", "then 'publicada'", "E10", "registro antigo passa por publicado"],
  [S, "when t.estado in ('aprovada','publicacao_autorizada') and m is null then t.estado when", "when t.estado in ('aprovada','publicacao_autorizada') and m is null then 'aprovada' when", "E1", "leitura oficial confunde autorizada com aprovada"],
  [S, "    if t.estado <> 'publicacao_autorizada' then return", "    if false then return", "E9", "comprova publicação que não foi autorizada"],
  [S, "    if o->'no_main' is distinct from 'true'::jsonb or", "    if", "E7", "publicada sem o commit no main"],
  [S, "    if o->'conteudo_igual' is distinct from 'true'::jsonb then", "    if false then", "E7", "publicada com outro conteúdo no main"],
  [S, "  if t.estado not in ('aprovada','publicacao_autorizada') then return; end if;", "  if t.estado not in ('aprovada') then return; end if;", "E6", "autorização não cai com entrega nova"],
  [S, "if (d.decisao is distinct from p->>'resultado' and not (d.decisao = 'publicacao_autorizada' and p->>'resultado' = 'publicada')) or$b$", "if$b$", "E3", "custódia aceita qualquer palavra"],
  [S, "case when dd.decisao = 'publicacao_autorizada' and cc.resultado = 'publicada' then cc.resultado else dd.decisao end decisao", "coalesce(cc.resultado, dd.decisao) decisao", "E3", "custódia esconde assinatura de outra resposta"],
  [S, "values (d.id, d.tarefa, p->>'resultado', d.por,$b$", "values (d.id, d.tarefa, d.decisao, d.por,$b$", "E2", "custódia perde a palavra assinada"],
  [S, "'resultado',case when x.decisao = 'publicacao_autorizada' and x.previa is not null then 'publicada' else x.decisao end,", "'resultado',x.decisao,", "K2", "DECISAO-MAESTRO/1 recebe palavra nova na situação"],
  [T, 'resultado: resultado === "publicada" ? "publicacao_autorizada" : resultado,', "resultado,", "E11", "âncora com palavra diferente da gravada"],
  [T, 'return !!r && (await r.json())?.merge_base_commit?.sha === commit;', "return !!r;", "E7", "qualquer commit é tido como no main"],
  [T, "conteudo_igual = t !== null && await sha256(t) === c.previa.sha256;", "conteudo_igual = true;", "E7", "tela do main não é comparada"],
  [T, "if (observado.ponta === null) observado.ponta = c.commit;", "", "E8", "ramo apagado depois da junção derruba a autorização"],
  [T, 'else if (at.estado === "aprovada") extra =', "else if (false) extra =", "E9", "publicação sem autorização passa calada"],
  [T, "  if (pub && await gh.noMain(", "  if (false && await gh.noMain(", "E9", "autoriza depois de já publicado"],
  // aprovação técnica (item 3)
  [K, 'if (d.tarefa !== c.tarefa || d.ordem !== c.ordem || d.demanda !== demanda) throw', "if (false) throw", "L3", "relatório de outra ordem aceito"],
  [K, 'if (d.efeito_na_tela !== "nenhum") throw', "if (false) throw", "L3", "efeito na tela aceito sem prévia"],
  [K, 'if (x.resultado !== "aprovado") throw', "if (false) throw", "L3", "teste não aprovado aceito"],
  [K, "if (!b || await sha256(b) !== e.sha256) throw", "if (false) throw", "L3", "evidência não é conferida"],
  [K, "if (!GRAVIDADE.includes(x.gravidade)) throw", "if (false) throw", "L3", "gravidade inventada aceita"],
  [K, "!Array.isArray(x) || !x.length ||", "!Array.isArray(x) ||", "L3", "lista vazia aceita (alterações, testes ou riscos)"],
  [K, "if (fora) throw", "if (false) throw", "L3", "campo a mais no relatório"],
  [K, "if (calada) throw", "if (false) throw", "L4", "arquivo calado pelo executor aceito"],
  [K, "if (inventada) throw", "if (false) throw", "L4", "arquivo inventado aceito"],
  [K, "if (tela) throw", "if (false) throw", "L4", "arquivo de tela aprovado sem prévia"],
  [K, "DE_TELA.test(m.arquivo) || DE_TELA.test(m.antes ?? \"\")", "DE_TELA.test(m.arquivo)", "L4", "tela renomeada escapa"],
  [K, '&& m.situacao === "added"', "", "L4", "arquivo existente disfarçado de evidência"],
  [K, "const avisos = talvez.length ?", "const avisos = false ?", "L2", "código que pode rodar no navegador sem aviso"],
  [K, "GRAVIDADE.indexOf(b.gravidade) - GRAVIDADE.indexOf(a.gravidade)", "0 * GRAVIDADE.indexOf(b.gravidade) + GRAVIDADE.indexOf(a.gravidade)", "L2", "maior risco não vem primeiro"],
  [K, "apresentado_sha256: await sha256(apresentado),", "apresentado_sha256: await sha256(resumo),", "L2", "assina outra coisa que não o texto lido"],
  [T, "if (f.length >= 300) throw", "if (false) throw", "L4", "lista cortada do GitHub aceita"],
  [T, "if (tecnica !== !!c.relatorio) throw", "if (false) throw", "L7", "rota visual decide o que é técnico"],
  [S, "    when ap.conteudo::jsonb->'relatorio' is distinct from c->'relatorio' then 'o relatório técnico não é o aprovado' end", "    end", "L10", "publica relatório que não é o aprovado"],
  [S, "when c ? 'relatorio' and (o->>'relatorio_sha256'", "when false and (o->>'relatorio_sha256'", "L6", "relatório ou arquivos trocados depois de vistos"],
  [T, "conteudo_igual = !depois.some(", "conteudo_igual = true || !depois.some(", "L9", "arquivo aprovado mexido no main passa"],
  [S, "new.relatorio := c#>>'{relatorio,id}';", "", "L1", "decisão técnica sem relatório registrado"],
  [I, "tarefaIntegra: async (t) => (await conferir(t)).integra", "tarefaIntegra: async (_t) => false", "A6", "controle da ligação: conferência da cadeia é mesmo chamada"],
  [null, "", "", ".", "controle: sem defeito nenhum, tudo passa"]];
const ARQ = (p) => (p === "." ? ["decisao", "estados", "tecnica"] : [{ E: "estados", K: "estados", L: "tecnica" }[p[0]] ?? "decisao"]).map((a) => `${Q}/testes/${a}.test.mjs`);
const roda = (env, pat) => new Promise((ok) => { const p = spawn("node", ["--test", "--test-reporter=tap", `--test-name-pattern=^(${pat})${pat === "." ? "" : " "}`, ...ARQ(pat)], { env: { ...process.env, ...env } }); let o = ""; p.stdout.on("data", (d) => o += d); p.on("close", (c) => ok({ c, n: (o.match(/^(not )?ok \d+ (?!.*# SKIP)/gm) || []).length, o })); });
const linhas = []; let ruins = 0, fila = M.map((_, i) => i).filter((i) => !process.env.SO || new RegExp(process.env.SO).test(M[i][4]));
async function um(i) {
  const [arq, de, para, pat, nome, extra] = M[i], db = "ds_m" + i, dir = path.join(TMP, "m" + i);
  try {
    let q = SQL, t = TS, x = IDX, k = TEC; const troca = (s) => { if (s.split(de).length !== 2) throw new Error(`trecho aparece ${s.split(de).length - 1}×`); return s.replace(de, () => para); };
    if (arq === S) { q = troca(q); if (extra) { const y = extra(q); if (y === q) throw new Error("segundo trecho não encontrado"); q = y; } } if (arq === T) t = troca(t); if (arq === I) x = troca(x); if (arq === K) k = troca(k);
    fs.cpSync(path.resolve(EDGE, "../../.."), dir, { recursive: true }); const f = dir + "/supabase/functions/pts-hml/"; fs.writeFileSync(f + "decisao-maestro.ts", t); fs.writeFileSync(f + "index.ts", x); fs.writeFileSync(f + "decisao-tecnica.ts", k);
    pg("postgres", `create database ${db} template ds_hoje;`); pg(db, q); let antigo, publicada; if (pat === "E10" || !arq) { publicada = db + "p"; pg("postgres", `create database ${publicada} template ds_antes_publicada;`); pg(publicada, q); } if (pat === "V9" || !arq) { antigo = db + "a"; pg("postgres", `create database ${antigo} template ds_antes_aprovada;`); pg(antigo, q); }
    const r = await roda({ MOLDE: db, SUFIXO: "_m" + i, D4_PTS_INDEX: f + "index.ts", ...(antigo ? { MOLDE_ANTIGO: antigo } : {}), ...(publicada ? { MOLDE_PUBLICADA: publicada } : {}) }, pat), certo = arq ? r.c !== 0 && r.n > 0 && !/ERR_MODULE|SyntaxError/.test(r.o) : r.c === 0 && r.n >= 59;
    if (!certo) { ruins++; if (process.env.VER) console.log(r.o.slice(0, 3000)); } linhas[i] = `${certo ? (arq ? "PEGA   " : "OK     ") : "ESCAPOU"} ${pat.padEnd(3)} ${nome}`;
  } catch (e) { ruins++; linhas[i] = `INVÁLIDA ${nome}: ${String(e.stderr || e.message).slice(0, 200)}`; } finally { fs.rmSync(dir, { recursive: true, force: true }); }
}
await Promise.all(Array.from({ length: 4 }, async () => { while (fila.length) await um(fila.shift()); }));
console.log(linhas.filter(Boolean).join("\n")); const n = linhas.filter(Boolean).length; console.log(`contraprovas: ${n - ruins} de ${n} como esperado (${M.length - 1} defeitos e 1 controle)`); process.exit(ruins ? 1 : 0);
