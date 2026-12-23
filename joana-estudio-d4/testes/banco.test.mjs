// D4 · Demanda nº 20 — banco (PG16 descartável): protocolo único, solicitante e projeto, idempotência, retornos do Maestro,
// correção, Motor pago só com autorização explícita, cadeia, isolamento e volta.
import test from "node:test";
import assert from "node:assert/strict";
import { execSync } from "node:child_process";
import { banco, DB, ANA, BRUNO, CARLA, pid, hex, PSQL, linhaEntrega, assinarPasskey } from "./apoio/banco.mjs";

const b = banco();
const reg = (o = {}) => b.rpc("registrar", { pedido_id: pid(), projeto: "teste", solicitante: ANA, solicitante_nome: "Ana Fictícia", texto: "Preciso de um relatório de entregas por semana " + hex(6), ...o });
const idem = (p = "msg") => p + "-" + hex(24);

test("B01 pedido vira demanda com protocolo único, ligado ao projeto e ao solicitante", () => {
  const r = reg();
  assert.equal(r.status, 201); assert.match(r.protocolo, /^DEM-\d{8}-[0-9A-Z]{8}$/); assert.equal(r.situacao, "recebido");
  const d = b.js(`select row_to_json(d) from public.demandas d where id = ${r.demanda}`);
  assert.equal(d.projeto, "teste"); assert.equal(d.origem, "estudio"); assert.equal(d.status, "registrada");
  const pd = b.js(`select row_to_json(p) from estudio_joana.pedidos p where protocolo = '${r.protocolo}'`);
  assert.equal(pd.solicitante, ANA); assert.equal(pd.demanda, r.demanda); assert.equal(pd.canal, "joana"); assert.equal("motor_autorizado" in pd, false);
  const ev = b.run(`select texto from public.demanda_eventos where demanda = ${r.demanda}`);
  assert.match(ev, new RegExp(r.protocolo)); assert.match(ev, /Motor pago: BLOQUEADO/); assert.match(ev, /Ana Fictícia/);
});

test("B02 recarregar / segundo toque / rede caiu: o mesmo pedido_id devolve o MESMO protocolo e nada novo", () => {
  const p = pid(), t = "Ajustar o filtro de datas do painel " + hex(4);
  const a = reg({ pedido_id: p, texto: t }), c = reg({ pedido_id: p, texto: t }), d = reg({ pedido_id: p, texto: "  " + t + "  " });
  assert.equal(a.status, 201); assert.equal(c.status, 200); assert.equal(d.status, 200);
  assert.equal(c.protocolo, a.protocolo); assert.equal(d.protocolo, a.protocolo); assert.equal(c.ja_existia, true);
  assert.equal(b.run(`select count(*) from estudio_joana.pedidos where pedido_id = '${p}'`), "1");
  assert.equal(b.run(`select count(*) from public.demandas where id >= ${a.demanda} and descricao = $$${t}$$`), "1");
});

test("B03 mesmo pedido_id com outro conteúdo, projeto ou solicitante: 409 e nada criado", () => {
  const p = pid(); const a = reg({ pedido_id: p });
  const antes = b.run("select count(*) from public.demandas");
  assert.equal(reg({ pedido_id: p, texto: "outro texto completamente diferente" }).status, 409);
  assert.equal(reg({ pedido_id: p, solicitante: BRUNO, solicitante_nome: "Bruno" }).status, 409);
  assert.equal(b.run("select count(*) from public.demandas"), antes); assert.ok(a.protocolo);
  assert.match(reg({ pedido_id: p, texto: "outro texto completamente diferente" }).erro, /pedido_id já usado/);
});

test("B03b o mesmo pedido_id reenviado DEPOIS de 10 minutos (aba esquecida aberta) ainda devolve o mesmo protocolo", () => {
  const p = pid(), t = "Pedido reenviado no dia seguinte " + hex(6); const a = reg({ pedido_id: p, texto: t });
  b.run(`update estudio_joana.pedidos set criado_em = now() - interval '1 day' where pedido_id = '${p}'`, false);
  const c = reg({ pedido_id: p, texto: t });
  assert.equal(c.status, 200); assert.equal(c.protocolo, a.protocolo); assert.equal(c.provavel_duplicata, undefined);
});

test("B04 outro pedido_id com o mesmo texto do mesmo solicitante em menos de 10 min: devolve o existente (provável duplicata)", () => {
  const t = "Criar exportação em planilha " + hex(6);
  const a = reg({ texto: t }), c = reg({ texto: t });
  assert.equal(c.status, 200); assert.equal(c.protocolo, a.protocolo); assert.equal(c.provavel_duplicata, true);
  const outro = reg({ texto: t, solicitante: BRUNO, solicitante_nome: "Bruno Fictício" });   // outra pessoa = outro pedido
  assert.equal(outro.status, 201); assert.notEqual(outro.protocolo, a.protocolo);
});

test("B05 concorrência: 12 envios simultâneos do mesmo pedido_id = 1 demanda, 1 protocolo", () => {
  const p = pid(), t = "Pedido concorrente " + hex(8);
  // cada sessão segura a transação aberta 0,4 s depois de registrar: as 12 se sobrepõem de verdade
  const sql = `begin; select public.estudio_joana('registrar', '${JSON.stringify({ pedido_id: p, projeto: "teste", solicitante: ANA, solicitante_nome: "Ana", texto: t })}'::jsonb); select pg_sleep(0.4); commit;`;
  const out = execSync(`for i in $(seq 1 12); do ${PSQL} -d ${DB} -At -q -c "${sql.replace(/"/g, '\\"')}" 2>&1 & done; wait`, { shell: "/bin/bash", encoding: "utf8" });
  const rs = out.trim().split("\n").filter((l) => l.startsWith("{")).map((l) => JSON.parse(l));
  assert.equal(rs.length, 12); assert.equal(new Set(rs.map((r) => r.protocolo)).size, 1);
  assert.equal(rs.filter((r) => r.status === 201).length, 1);
  assert.equal(b.run(`select count(*) from public.demandas where descricao = '${t}'`), "1");
});

test("B06 recusas: campos a mais, pedido_id, solicitante, projeto inexistente/arquivado, texto curto", () => {
  assert.equal(reg({ ia: "motor" }).status, 422);
  assert.equal(reg({ motor_autorizado: true }).status, 422);
  assert.equal(reg({ pedido_id: "ped-123" }).status, 422);
  assert.equal(reg({ solicitante: "00000000-0000-4000-a000-0000000000ff" }).status, 403);
  assert.equal(reg({ projeto: "inexistente" }).status, 404);
  assert.equal(reg({ projeto: "arquivado-ficticio" }).status, 409);
  assert.equal(reg({ texto: "curto" }).status, 422);
  assert.equal(reg({ solicitante_nome: "" }).status, 422);
});

test("B07 só o solicitante lê e escreve no pedido; mensagem idempotente pelo idem", () => {
  const r = reg(), i = idem();
  assert.equal(b.rpc("conversa", { protocolo: r.protocolo, solicitante: BRUNO }).status, 403);
  assert.equal(b.rpc("mensagem", { protocolo: r.protocolo, solicitante: BRUNO, idem: idem(), texto: "intrometido" }).status, 403);
  const m1 = b.rpc("mensagem", { protocolo: r.protocolo, solicitante: ANA, idem: i, texto: "Pode ser por mês também" });
  const m2 = b.rpc("mensagem", { protocolo: r.protocolo, solicitante: ANA, idem: i, texto: "Pode ser por mês também" });
  assert.equal(m1.status, 201); assert.equal(m2.status, 200); assert.equal(m2.ja_existia, true);
  assert.equal(b.rpc("mensagem", { protocolo: r.protocolo, solicitante: ANA, idem: i, texto: "outro" }).status, 409);
  const m3 = b.rpc("mensagem", { protocolo: r.protocolo, solicitante: ANA, idem: idem(), texto: "Pode ser por mês também" });   // 2º toque depois do 1º terminar
  assert.equal(m3.status, 200); assert.equal(m3.provavel_duplicata, true);
  const c = b.rpc("conversa", { protocolo: r.protocolo, solicitante: ANA });
  assert.equal(c.eventos.filter((e) => e.tipo === "mensagem_solicitante").length, 1); assert.equal(c.situacao, "aguardando_joana");
  assert.equal(b.run(`select count(*) from public.demanda_eventos where demanda = ${r.demanda} and texto = 'Pode ser por mês também'`), "1");
});

test("B08 ciclo pelo MCP de hoje: resposta da Joana, tarefa PTS, ordem, andamento, impedimento, entrega — sem duplicar", () => {
  const r = reg();
  b.comentarDemanda(r.demanda, "Entendi. Vou encaminhar ao Maestro.");                  // comentar_demanda
  let c = b.rpc("conversa", { protocolo: r.protocolo, solicitante: ANA });
  assert.equal(c.situacao, "em_conversa"); assert.equal(c.eventos.at(-1).autor, "joana");
  const t = b.criarTarefa(r.demanda, { protocolo: r.protocolo }); assert.equal(t.status, 201);   // pts_criar_tarefa(demanda) com o protocolo na descrição
  const o = b.emitir(t.tarefa); assert.equal(o.status, 201, JSON.stringify(o));           // ordem_emitir
  for (const f of ["recebida", "sessao_iniciada", "execucao"]) assert.equal(b.fase(o.codigo, f).status, 201);
  c = b.rpc("conversa", { protocolo: r.protocolo, solicitante: ANA });
  assert.deepEqual(c.tarefas, [t.tarefa]); assert.equal(c.situacao, "em_execucao");
  assert.ok(c.eventos.some((e) => e.tipo === "encaminhado" && e.tarefa === t.tarefa));
  assert.equal(b.fase(o.codigo, "impedimento", "falta acesso ao repositório de teste (fictício)").status, 201);
  c = b.rpc("conversa", { protocolo: r.protocolo, solicitante: ANA });
  assert.equal(c.situacao, "impedido"); assert.doesNotMatch(c.eventos.at(-1).texto, /falta acesso/); assert.match(c.eventos.at(-1).texto, /impedimento/);   // M-2: padronizado
  assert.match(b.rpc("conversa", { protocolo: r.protocolo, leitor: "joana" }).eventos.at(-1).texto, /falta acesso/);                                       // a Joana vê o integral
  const o2 = b.emitir(t.tarefa, "dev1-claude", "executar", "retomar com acesso (fictício)");
  for (const f of ["recebida", "sessao_iniciada", "execucao"]) b.fase(o2.codigo, f);
  assert.equal(b.fase(o2.codigo, "conclusao", "entregue no ramo entrega/ord-ficticia\n" + linhaEntrega("a".repeat(40))).status, 201);
  c = b.rpc("conversa", { protocolo: r.protocolo, solicitante: ANA });
  assert.equal(c.situacao, "entregue"); assert.equal(c.eventos.at(-1).tipo, "entrega"); assert.equal(c.eventos.at(-1).ordem, o2.codigo);
  const n = c.eventos.length;
  for (let i = 0; i < 3; i++) b.rpc("conversa", { protocolo: r.protocolo, solicitante: ANA });
  assert.equal(b.rpc("conversa", { protocolo: r.protocolo, solicitante: ANA }).eventos.length, n);   // sincronizar de novo não duplica
  // a tela nunca recebe o texto da ordem, selo ou sessão
  const tudo = JSON.stringify(c);
  assert.ok(!tudo.includes("executar o pedido do Estúdio")); assert.ok(!tudo.includes("s-ficticia")); assert.ok(!/selo/.test(tudo));
});

test("B09 correção: o solicitante pede (só depois da entrega) e o parecer reprovado do D3 também vira correção", () => {
  const r = reg(), i = idem("cor");
  assert.equal(b.rpc("pedir_correcao", { protocolo: r.protocolo, solicitante: ANA, idem: i, texto: "o total está errado" }).status, 409);
  const t = b.criarTarefa(r.demanda, { protocolo: r.protocolo }), o = b.emitir(t.tarefa);
  for (const f of ["recebida", "sessao_iniciada", "execucao"]) b.fase(o.codigo, f);
  b.fase(o.codigo, "conclusao", "entregue (fictício)\n" + linhaEntrega("e".repeat(40)));
  const c1 = b.rpc("pedir_correcao", { protocolo: r.protocolo, solicitante: ANA, idem: i, texto: "o total está errado" });
  assert.equal(c1.status, 201); assert.equal(c1.situacao, "correcao_solicitada");
  assert.equal(b.rpc("pedir_correcao", { protocolo: r.protocolo, solicitante: ANA, idem: i, texto: "o total está errado" }).status, 200);
  assert.match(b.run(`select string_agg(texto, '|') from public.demanda_eventos where demanda = ${r.demanda}`), /\[CORREÇÃO SOLICITADA\] o total está errado/);
  const commit = "b".repeat(40);
  const pv = b.parecerD3(t.tarefa, "reprovado", commit); assert.equal(pv.status, 201, JSON.stringify(pv));
  const c = b.rpc("conversa", { protocolo: r.protocolo, solicitante: ANA });
  const cor = c.eventos.filter((e) => e.tipo === "correcao_solicitada");
  assert.equal(cor.length, 2); assert.equal(cor[1].autor, "revisor"); assert.equal(cor[1].commit, commit);
  // aprovado não vira correção
  b.parecerD3(t.tarefa, "aprovado", "c".repeat(40));
  assert.equal(b.rpc("conversa", { protocolo: r.protocolo, solicitante: ANA }).eventos.filter((e) => e.tipo === "correcao_solicitada").length, 2);
});

test("B10 nota de outro emissor imitando parecer do D3 NÃO vira correção", () => {
  const r = reg(), t = b.criarTarefa(r.demanda, { protocolo: r.protocolo });
  b.js(`select public.pts_hml_joana('nota', '{"tarefa":"${t.tarefa}","texto":"[D3] PARECER/1 reprovado ${"d".repeat(40)}"}')`);
  assert.equal(b.rpc("conversa", { protocolo: r.protocolo, solicitante: ANA }).eventos.filter((e) => e.tipo === "correcao_solicitada").length, 0);
  // defesa em profundidade: mesmo que uma linha com ator desenvolvedor-3 entre por outro emissor, não vira correção
  b.run(`set session_replication_role = replica; insert into pts_hml.eventos (tarefa, seq, tipo, dados, por, emissor, sha256)
    values ('${t.tarefa}', 900, 'nota', jsonb_build_object('texto', '[D3] PARECER/1 reprovado ${"e".repeat(40)}'), 'desenvolvedor-3', 'solutions-estudio', repeat('0', 64));`, false);
  assert.equal(b.rpc("conversa", { protocolo: r.protocolo, solicitante: ANA }).eventos.filter((e) => e.tipo === "correcao_solicitada").length, 0);
});

test("B11 caixa da Joana: só o que é novo desde o cursor; resposta idempotente pelo idem", () => {
  const k0 = b.rpc("caixa_joana", {}); const cursor = k0.agora;
  const r = reg({ solicitante: CARLA, solicitante_nome: "Carla Fictícia" });
  b.rpc("mensagem", { protocolo: r.protocolo, solicitante: CARLA, idem: idem(), texto: "mais um detalhe" });
  const k = b.rpc("caixa_joana", { desde: cursor });
  assert.deepEqual(k.itens.map((x) => x.tipo), ["pedido", "mensagem_solicitante"]); assert.equal(k.itens[0].protocolo, r.protocolo);
  assert.equal(b.rpc("caixa_joana", { desde: k.agora }).itens.length, 0);
  const j = "jna-" + hex(24);
  assert.equal(b.rpc("responder", { protocolo: r.protocolo, idem: j, texto: "Recebido, Carla." }).status, 201);
  assert.equal(b.rpc("responder", { protocolo: r.protocolo, idem: j, texto: "Recebido, Carla." }).status, 200);
  const c = b.rpc("conversa", { protocolo: r.protocolo, solicitante: CARLA });
  assert.equal(c.eventos.filter((e) => e.tipo === "resposta_joana").length, 1);   // responder grava 'joana:estudio' e não volta pela sincronização
  assert.equal(b.rpc("conversa", { protocolo: r.protocolo, leitor: "joana" }).status, 200);
});

test("B12 Motor pago: bloqueado por padrão; só o Renato autoriza, com passkey sobre protocolo + projeto + texto + usos + validade + hora", () => {
  const r = reg(), texto = "Gerar o relatório semanal pelo Motor (fictício)";
  assert.equal(b.rpc("pode_motor", { protocolo: r.protocolo }).pode, false);
  assert.equal(b.rpc("pode_motor", { protocolo: "DEM-20261220-ZZZZZZZZ" }).pode, false);
  const c = b.corpoMotor(r.protocolo, "teste", texto);
  const base = { protocolo: r.protocolo, humano: "renato.couto", texto, usos: 1, horas: 1, em: c.em, corpo: c.corpo, assinatura: assinarPasskey(c.corpo) };
  assert.equal(b.rpc("autorizar_motor", { ...base, humano: "joana" }).status, 403);
  const { assinatura: _a, ...semAssinatura } = base;
  assert.equal(b.rpc("autorizar_motor", { ...semAssinatura, passkey_conferida: true }).status, 403);                     // M-4: "conferida" do chamador não vale
  assert.equal(b.rpc("autorizar_motor", { ...base, assinatura: assinarPasskey(c.corpo + " ") }).status, 403);          // assinatura de outro corpo
  assert.equal(b.rpc("autorizar_motor", { ...base, assinatura: { ...base.assinatura, extra: 1 } }).status, 403);       // campo a mais
  assert.equal(b.rpc("autorizar_motor", { ...base, corpo: c.corpo.replace("teste", "demo-cliente") }).status, 403);   // outro projeto
  assert.equal(b.rpc("autorizar_motor", { ...base, texto: texto + " e mais" }).status, 403);                         // outro texto
  assert.equal(b.rpc("autorizar_motor", { ...base, usos: 2 }).status, 403);                                           // usos fora do assinado
  assert.equal(b.rpc("autorizar_motor", { ...base, usos: 4, corpo: b.corpoMotor(r.protocolo, "teste", texto, 4, 1, c.em).corpo }).status, 422);
  assert.equal(b.rpc("autorizar_motor", { ...base, horas: 25, corpo: b.corpoMotor(r.protocolo, "teste", texto, 1, 25, c.em).corpo }).status, 422);
  const velho = new Date(Date.now() - 11 * 60e3).toISOString();
  assert.equal(b.rpc("autorizar_motor", { ...base, em: velho, corpo: b.corpoMotor(r.protocolo, "teste", texto, 1, 1, velho).corpo }).status, 422);   // passkey velha
  assert.equal(b.rpc("autorizar_motor", { ...base, em: "2026-13-45T99:99:99Z" }).status, 422);                         // hora ilegível não derruba
  assert.equal(b.rpc("pode_motor", { protocolo: r.protocolo }).pode, false);
  const a = b.rpc("autorizar_motor", base); assert.equal(a.status, 201, JSON.stringify(a)); assert.equal(a.usos, 1);
  assert.equal(b.rpc("autorizar_motor", base).status, 200);                                                           // a mesma passkey de novo: nada novo
  const p = b.rpc("pode_motor", { protocolo: r.protocolo }); assert.equal(p.pode, true); assert.equal(p.restante, 1);
  const cv = b.rpc("conversa", { protocolo: r.protocolo, solicitante: ANA });
  assert.equal(cv.situacao, "recebido"); assert.ok(cv.eventos.some((e) => e.tipo === "motor_autorizado" && e.restante === 1)); assert.equal(cv.motor.autorizado, true);
  assert.ok(!cv.eventos.some((e) => e.tipo === "motor_recusado"));                                                   // recusas internas não vão à tela do solicitante
});

test("B13 cadeia SHA-256 confere; registro só de inserção; adulteração é detectada", () => {
  assert.equal(b.rpc("conferir_cadeia").ok, true);
  assert.ok(!b.tenta("update estudio_joana.eventos set texto = 'x' where seq = 1").ok);
  assert.ok(!b.tenta("delete from estudio_joana.eventos where seq = 1").ok);
  b.run("alter table estudio_joana.eventos disable trigger eventos_imutaveis; update estudio_joana.eventos set texto = texto || ' (adulterado)' where seq = 2; alter table estudio_joana.eventos enable trigger eventos_imutaveis;", false);
  const c = b.rpc("conferir_cadeia"); assert.equal(c.ok, false); assert.ok(c.quebras >= 1);
  b.run("alter table estudio_joana.eventos disable trigger eventos_imutaveis; update estudio_joana.eventos set texto = replace(texto, ' (adulterado)', '') where seq = 2; alter table estudio_joana.eventos enable trigger eventos_imutaveis;", false);
  assert.equal(b.rpc("conferir_cadeia").ok, true);
});

test("B14 navegador (anon/authenticated) não lê as tabelas nem chama a função; service_role chama", () => {
  for (const papel of ["anon", "authenticated"]) {
    assert.ok(!b.tenta(`set role ${papel}; select count(*) from estudio_joana.pedidos;`).ok, papel);
    assert.ok(!b.tenta(`set role ${papel}; select public.estudio_joana('pode_motor', '{}');`).ok, papel);
  }
  assert.ok(b.tenta("set role service_role; select public.estudio_joana('pode_motor', '{\"protocolo\":\"DEM-20261220-AAAAAAAA\"}');").ok);
});

test("B15 membros do projeto (contrato projeto, pessoa, papel): papel conferido por ação; colunas fora do contrato = 503 controlado", () => {
  b.run("create table public.projeto_membros (projeto text, pessoa uuid, papel text); insert into public.projeto_membros values ('teste', '" + BRUNO + "', 'desenvolvimento'), ('teste', '" + CARLA + "', 'leitura');", false);
  try {
    assert.equal(reg().status, 403);
    const rb = reg({ solicitante: BRUNO, solicitante_nome: "Bruno" }); assert.equal(rb.status, 201);
    assert.equal(reg({ solicitante: CARLA, solicitante_nome: "Carla" }).status, 403);                         // leitura não cria pedido
    assert.match(reg({ solicitante: CARLA, solicitante_nome: "Carla" }).erro, /leitura não pode criar/);
  } finally { b.run("drop table public.projeto_membros;", false); }
  b.run("create table public.projeto_membros (projeto_id text, usuario_id uuid);", false);
  try {
    const r = reg(); assert.equal(r.status, 503); assert.match(r.erro, /fora do contrato/);
  } finally { b.run("drop table public.projeto_membros;", false); }
});

test("B16 a proposta não altera nada existente e a volta remove só o que criou", () => {
  const sql = execSync(`cat ${new URL("../sql/d4_joana_estudio.sql", import.meta.url).pathname}`, { encoding: "utf8" });
  assert.ok(!/\b(alter|drop)\s+(table|function|policy)\s+(if exists\s+)?(public|pts_hml)\./i.test(sql));
  assert.ok(!/create or replace function (pts_hml|public)\.(?!estudio_joana\b|estudio_joana_monitor\b)/i.test(sql));   // v5.3: + monitor do D5
  const semComentario = sql.replace(/--.*$/gm, "");
  assert.ok(!/pts_central\s*\(|net\.http|anthropic/i.test(semComentario)); assert.ok(!/estudio-motor/.test(semComentario));
  b.run(`drop database if exists d4volta`, false); b.run(`create database d4volta template ${DB}`, false);
  const v = banco("d4volta");
  const antes = v.run("select count(*) from public.demandas");
  v.run(execSync(`cat ${new URL("../sql/d4_joana_estudio_volta.sql", import.meta.url).pathname}`, { encoding: "utf8" }), false);
  assert.equal(v.run("select count(*) from pg_namespace where nspname = 'estudio_joana'"), "0");
  assert.equal(v.run("select count(*) from pg_proc where proname = 'estudio_joana'"), "0");
  assert.equal(v.run("select count(*) from pg_proc where proname = 'estudio_joana_monitor'"), "0");
  assert.equal(v.run("select count(*) from public.demandas"), antes);
  assert.ok(v.run("select count(*) from pts_hml.ordens") !== "");
});
