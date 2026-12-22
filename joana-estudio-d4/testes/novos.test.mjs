// D4 · Demanda nº 20 · 2ª missão — banco (PG16 descartável): Motor pago individual/limitado/rastreável, vínculo explícito (A-1),
// anexos/imagens/áudio (item 7), trabalho do D8 (A-14), caixa incremental (A-16), hora de origem (A-7) e isolamento (A-5/A-6).
import test from "node:test";
import assert from "node:assert/strict";
import { banco, DB, ANA, BRUNO, CARLA, pid, hex, linhaEntrega } from "./apoio/banco.mjs";

const b = banco();
const reg = (o = {}) => b.rpc("registrar", { pedido_id: pid(), projeto: "teste", solicitante: ANA, solicitante_nome: "Ana Fictícia", texto: "Pedido fictício da 2ª missão " + hex(8), ...o });
const conv = (r, quem = ANA) => b.rpc("conversa", { protocolo: r.protocolo, solicitante: quem });
const conta = (sql) => Number(b.run(sql));
const anexo = (o = {}) => ({ sha256: hex(64), nome: "print.png", tipo: "image/png", tamanho: 1234, ...o });
const uso = () => "uso-" + hex(24);

test("N01 Motor: consumir_motor libera só o protocolo + projeto + texto autorizados, um uso por vez; retentativa (mesmo uso) não consome", () => {
  const r = reg(), texto = "Gerar o relatório semanal pelo Motor (fictício)";
  const sem = b.rpc("consumir_motor", { protocolo: r.protocolo, projeto: "teste", texto, uso: uso() });
  assert.equal(sem.pode, false);                                                                  // bloqueado por padrão
  assert.equal(b.autorizarMotor(r.protocolo, "teste", texto, { usos: 2 }).status, 201);
  assert.equal(b.rpc("consumir_motor", { protocolo: r.protocolo, projeto: "demo-cliente", texto, uso: uso() }).pode, false);   // outro projeto
  assert.equal(b.rpc("consumir_motor", { protocolo: r.protocolo, projeto: "teste", texto: texto + "!", uso: uso() }).pode, false);   // outro texto
  assert.equal(b.rpc("consumir_motor", { protocolo: r.protocolo, projeto: "teste", texto, uso: "curto" }).status, 422);
  const u1 = uso();
  const a = b.rpc("consumir_motor", { protocolo: r.protocolo, projeto: "teste", texto: "\n  " + texto + "  \n", uso: u1 });   // o mesmo corte do Motor (trim)
  assert.equal(a.pode, true); assert.equal(a.restante, 1);
  const rep = b.rpc("consumir_motor", { protocolo: r.protocolo, projeto: "teste", texto, uso: u1 });
  assert.equal(rep.pode, true); assert.equal(rep.repetido, true); assert.equal(rep.restante, 1);
  assert.equal(b.rpc("consumir_motor", { protocolo: r.protocolo, projeto: "teste", texto: "outro texto", uso: u1 }).pode, false);   // uso não troca de texto
  assert.equal(b.rpc("consumir_motor", { protocolo: r.protocolo, projeto: "teste", texto, uso: uso() }).restante, 0);
  assert.equal(b.rpc("consumir_motor", { protocolo: r.protocolo, projeto: "teste", texto, uso: uso() }).pode, false);   // esgotou
  assert.equal(b.rpc("pode_motor", { protocolo: r.protocolo }).pode, false);
  const c = b.rpc("conversa", { protocolo: r.protocolo, leitor: "joana" });
  assert.equal(c.eventos.filter((e) => e.tipo === "motor_uso").length, 2);                      // rastreável: cada uso é um evento na cadeia
  assert.deepEqual(c.eventos.filter((e) => e.tipo === "motor_uso").map((e) => e.restante), [1, 0]);
  assert.ok(c.eventos.some((e) => e.tipo === "motor_recusado"));                                  // a Joana vê as recusas
  assert.ok(!conv(r).eventos.some((e) => e.tipo === "motor_recusado"));                           // o solicitante não
  assert.equal(conta(`select usos from estudio_joana.autorizacoes_motor where protocolo='${r.protocolo}'`), 2);
});

test("N02 Motor: validade e revogação; só o Renato revoga; outra autorização do mesmo pedido não herda usos", () => {
  const r = reg(), texto = "Outro pedido ao Motor (fictício)";
  b.autorizarMotor(r.protocolo, "teste", texto, { usos: 3, horas: 2 });
  b.run(`set session_replication_role = replica; update estudio_joana.autorizacoes_motor set expira_em = now() - interval '1 second' where protocolo='${r.protocolo}'`, false);   // v4 (N-2): só o DONO do banco, desligando a proteção, consegue simular o vencimento
  assert.equal(b.rpc("consumir_motor", { protocolo: r.protocolo, projeto: "teste", texto, uso: uso() }).pode, false);   // venceu
  b.autorizarMotor(r.protocolo, "teste", texto, { usos: 1, em: new Date(Date.now() - 1000).toISOString() });
  assert.equal(b.rpc("pode_motor", { protocolo: r.protocolo }).restante, 1);
  assert.equal(b.rpc("revogar_motor", { protocolo: r.protocolo, humano: "joana" }).status, 403);
  assert.equal(b.rpc("revogar_motor", { protocolo: r.protocolo, humano: "renato.couto" }).revogadas, 1);
  assert.equal(b.rpc("consumir_motor", { protocolo: r.protocolo, projeto: "teste", texto, uso: uso() }).pode, false);
  assert.ok(conv(r).eventos.some((e) => e.tipo === "motor_revogado"));
  assert.equal(b.rpc("consumir_motor", { protocolo: "DEM-20261220-ZZZZZZZZ", projeto: "teste", texto, uso: uso() }).pode, false);
});

test("N03 A-16: tentativas recusadas de autorizar o Motor gravam no máximo 1 evento por minuto (sem inchar a cadeia)", () => {
  const r = reg(); const antes = conta("select count(*) from estudio_joana.eventos");
  for (let i = 0; i < 5; i++) assert.equal(b.rpc("autorizar_motor", { protocolo: r.protocolo, humano: "outro" }).status, 403);
  assert.ok(conta("select count(*) from estudio_joana.eventos") - antes <= 2);                   // 1 (ou 2 se virar o minuto no meio)
});

test("N04 A-1: vincular (estudio_encaminhar) só com tarefa do MESMO projeto e da MESMA demanda; tarefa de um pedido não vai para outro", () => {
  const r = reg(), r2 = reg({ solicitante: BRUNO, solicitante_nome: "Bruno" });
  const tOutroProj = b.criarTarefa(r.demanda, { projeto: "sol" });
  assert.equal(b.rpc("vincular", { protocolo: r.protocolo, tarefa: tOutroProj.tarefa }).status, 409);
  const tOutraDem = b.criarTarefa(r2.demanda);
  assert.equal(b.rpc("vincular", { protocolo: r.protocolo, tarefa: tOutraDem.tarefa }).status, 409);
  assert.equal(b.rpc("vincular", { protocolo: r.protocolo, tarefa: "TSK-20261220-ZZZZZZ" }).status, 404);
  const t = b.criarTarefa(r.demanda);                                                            // sem protocolo na descrição
  assert.deepEqual(conv(r).tarefas, []);                                                         // sozinha não liga…
  const v = b.rpc("vincular", { protocolo: r.protocolo, tarefa: t.tarefa }); assert.equal(v.status, 201); assert.equal(v.situacao, "encaminhado");
  assert.equal(b.rpc("vincular", { protocolo: r.protocolo, tarefa: t.tarefa }).status, 200);  // …a Joana liga explicitamente (idempotente)
  assert.deepEqual(conv(r).tarefas, [t.tarefa]);
  assert.equal(b.run(`select modo from estudio_joana.encaminhamentos where tarefa='${t.tarefa}'`), "vinculo_joana");
});

test("N05 item 7: anexos, imagem marcada (hash da original) e áudio (com transcrição) no pedido e nas mensagens; regras fechadas", () => {
  assert.equal(reg({ anexos: [anexo({ tipo: "application/x-msdownload" })] }).status, 422);
  assert.equal(reg({ anexos: Array.from({ length: 11 }, () => anexo()) }).status, 422);
  assert.equal(reg({ anexos: [anexo({ tamanho: 26214401 })] }).status, 422);
  assert.equal(reg({ anexos: [anexo({ origem: "audio" })] }).status, 422);                      // áudio com tipo de imagem
  assert.equal(reg({ anexos: [anexo({ tipo: "audio/webm" })] }).status, 422);                    // tipo de áudio sem origem áudio
  assert.equal(reg({ anexos: [anexo({ tipo: "audio/webm", origem: "audio", duracao_s: 900 })] }).status, 422);
  assert.equal(reg({ anexos: [anexo({ origem: "imagem_marcada", tipo: "application/pdf" })] }).status, 422);
  assert.equal(reg({ anexos: [anexo({ hash_original: "xyz" })] }).status, 422);
  assert.equal(reg({ anexos: [anexo({ caminho: "../../segredo" })] }).status, 422);
  const im = anexo({ origem: "imagem_marcada", hash_original: hex(64), nome: "marcada.png" });
  const r = reg({ anexos: [im] }); assert.equal(r.status, 201);
  const voz = anexo({ tipo: "audio/webm", origem: "audio", nome: "voz.webm", duracao_s: 12, transcricao: "trocar a cor do botão de salvar" });
  assert.equal(b.rpc("mensagem", { protocolo: r.protocolo, solicitante: ANA, idem: "msg-" + hex(24), texto: "segue o áudio", anexos: [voz] }).status, 201);
  const c = conv(r);
  assert.equal(c.eventos[0].anexos[0].origem, "imagem_marcada"); assert.equal(c.eventos[0].anexos[0].hash_original, im.hash_original);
  assert.equal(c.eventos[1].anexos[0].transcricao, "trocar a cor do botão de salvar");
  assert.match(b.run(`select string_agg(texto, '|' order by id) from public.demanda_eventos where demanda=${r.demanda}`), /Anexos: 1.*\[1 anexo\(s\) no protocolo/s);   // a Joana fica sabendo pelo comentar de hoje também
  const m = b.rpc("anexo", { protocolo: r.protocolo, sha256: voz.sha256, leitor: "joana" });
  assert.equal(m.caminho, "teste/" + ANA + "/" + voz.sha256);   // B-1: por dono assert.equal(m.transcricao, voz.transcricao);
  assert.equal(b.rpc("anexo", { protocolo: r.protocolo, sha256: voz.sha256, solicitante: BRUNO }).status, 403);
  assert.equal(b.rpc("anexo", { protocolo: r.protocolo, sha256: hex(64), leitor: "joana" }).status, 404);
  assert.equal(b.rpc("validar_anexos", { anexos: [voz] }).status, 200);
  assert.equal(b.rpc("validar_anexos", { anexos: [{ ...voz, tipo: "image/png" }] }).status, 422);
  assert.equal(conta(`select count(*) from public.pedidos`), 0);                                 // nada foi ao Motor
});

test("N06 A-14: trabalho do D8 (AGD-AAAAMMDD-NNNN) ligado ao protocolo — um para um, sem confundir os prefixos", () => {
  const trab = "AGD-20261221-" + String(1000 + Math.floor(Math.random() * 8999));
  const r = reg({ trabalho: trab }); assert.equal(r.status, 201);
  assert.equal(reg({ trabalho: trab }).status, 409);
  assert.equal(reg({ trabalho: "DEM-0001" }).status, 422);
  const r2 = reg();
  assert.equal(b.rpc("ligar_trabalho", { protocolo: r2.protocolo, solicitante: ANA, trabalho: trab }).status, 409);
  assert.equal(b.rpc("ligar_trabalho", { protocolo: r2.protocolo, solicitante: BRUNO, trabalho: "AGD-20261221-9999" }).status, 403);
  assert.equal(b.rpc("ligar_trabalho", { protocolo: r2.protocolo, solicitante: ANA, trabalho: "AGD-20261221-77777" }).status, 201);
  assert.equal(b.rpc("ligar_trabalho", { protocolo: r2.protocolo, solicitante: ANA, trabalho: "AGD-20261221-77777" }).status, 200);
  assert.equal(conv(r).trabalho, trab);
  assert.ok(b.rpc("meus_pedidos", { solicitante: ANA }).pedidos.some((p) => p.trabalho === "AGD-20261221-77777"));
});

test("N07 A-16: a caixa da Joana sincroniza só pedidos com novidade desde a última marca", () => {
  b.rpc("caixa_joana", {});
  b.run(`update estudio_joana.marcas set valor = now() + interval '1 hour' where chave = 'caixa'`, false);   // marca no futuro: nada é novo
  assert.equal(conta("select estudio_joana._sincronizar_novidades()"), 0);
  const r = reg();
  b.run(`update estudio_joana.marcas set valor = now() + interval '1 hour' where chave = 'caixa'`, false);
  b.run(`insert into public.demanda_eventos (demanda, por, texto, quando) values (${r.demanda}, 'joana', 'resposta nova', now() + interval '55 minutes')`, false);
  assert.equal(conta("select estudio_joana._sincronizar_novidades()"), 1);                       // só o pedido com novidade
  b.run(`delete from estudio_joana.marcas`, false);
});

test("N08 A-7: linha do tempo pela hora de ORIGEM; a situação segue o fluxo (entrega) mesmo com conversa depois", () => {
  const r = reg(), t = b.criarTarefa(r.demanda, { protocolo: r.protocolo }), o = b.emitir(t.tarefa);
  for (const f of ["recebida", "sessao_iniciada", "execucao", "conclusao"]) b.fase(o.codigo, f, f === "conclusao" ? "entregue (fictício)\n" + linhaEntrega("e".repeat(40)) : "");
  b.run(`insert into public.demanda_eventos (demanda, por, texto, quando) values (${r.demanda}, 'joana', 'comentário escrito ANTES da entrega', now() - interval '1 hour')`, false);
  const c = conv(r);
  const ems = c.eventos.map((e) => Date.parse(e.em)); assert.deepEqual(ems, [...ems].sort((a, z) => a - z));
  assert.equal(c.eventos.findIndex((e) => /ANTES da entrega/.test(e.texto)) < c.eventos.findIndex((e) => e.tipo === "entrega"), true);
  b.comentarDemanda(r.demanda, "Obrigada, confira a entrega.");
  assert.equal(conv(r).situacao, "entregue");
});

test("N09 A-5/A-6: quem deixa o projeto perde leitura e escrita nos pedidos antigos; papel 'leitura' lê mas não escreve", () => {
  b.run(`create table public.projeto_membros (projeto text, pessoa uuid, papel text); insert into public.projeto_membros values ('teste', '${ANA}', 'dono')`, false);
  try {
    const r = reg(); assert.equal(r.status, 201);
    b.run(`update public.projeto_membros set papel = 'leitura' where pessoa = '${ANA}'`, false);
    assert.equal(conv(r).status, 200);
    assert.equal(b.rpc("mensagem", { protocolo: r.protocolo, solicitante: ANA, idem: "msg-" + hex(24), texto: "ainda escrevo?" }).status, 403);
    assert.equal(b.rpc("pode_enviar", { projeto: "teste", solicitante: ANA }).status, 403);
    b.run(`delete from public.projeto_membros where pessoa = '${ANA}'`, false);
    assert.equal(conv(r).status, 403);
    assert.equal(b.rpc("anexo", { protocolo: r.protocolo, solicitante: ANA, sha256: hex(64) }).status, 403);
    assert.equal(b.rpc("meus_pedidos", { solicitante: ANA }).pedidos.filter((p) => p.projeto === "teste").length, 0);
  } finally { b.run(`drop table public.projeto_membros`, false); }
  assert.equal(b.rpc("pode_enviar", { projeto: "teste", solicitante: ANA }).status, 200);         // sem a tabela (fase atual): vale o login
  assert.equal(b.rpc("pode_enviar", { projeto: "arquivado-ficticio", solicitante: ANA }).status, 404);
});

test("N10 A-9: 'repetir' deixa passar a mensagem igual de propósito; texto com espaços diferentes conta como o mesmo pedido", () => {
  const r = reg();
  assert.equal(b.rpc("mensagem", { protocolo: r.protocolo, solicitante: CARLA, idem: "msg-" + hex(24), texto: "sim" }).status, 403);
  b.rpc("mensagem", { protocolo: r.protocolo, solicitante: ANA, idem: "msg-" + hex(24), texto: "sim" });
  assert.equal(b.rpc("mensagem", { protocolo: r.protocolo, solicitante: ANA, idem: "msg-" + hex(24), texto: "sim" }).provavel_duplicata, true);
  assert.equal(b.rpc("mensagem", { protocolo: r.protocolo, solicitante: ANA, idem: "msg-" + hex(24), texto: "sim", repetir: true }).status, 201);
  assert.equal(b.rpc("mensagem", { protocolo: r.protocolo, solicitante: ANA, idem: "msg-" + hex(24), texto: "sim", repetir: "talvez" }).provavel_duplicata, true);
  assert.equal(conv(r).eventos.filter((e) => e.tipo === "mensagem_solicitante").length, 2);
  const t = "Relatório   de\tentregas por semana " + hex(4);
  const a = reg({ texto: t }), c = reg({ texto: t.replace(/\s+/g, " ") });
  assert.equal(c.protocolo, a.protocolo); assert.equal(c.provavel_duplicata, true);
});
