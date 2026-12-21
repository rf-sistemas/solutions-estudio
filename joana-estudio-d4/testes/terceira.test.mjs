// D4 · Demanda nº 20 · 3ª missão — os achados do parecer D3 0281c11 (sondas S20-1..S20-5), agora como testes que precisam PASSAR.
// Postgres descartável, dados fictícios. Roda pelo rodar.sh (D4_DB = d4, d4v16 ou d4v16sem).
import test from "node:test";
import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import { banco, ANA, BRUNO, pid, hex, linhaEntrega, linhaParecer, assinarPasskey, outraChave, CHAVE_TESTE, pAcesso, pCiencia } from "./apoio/banco.mjs";
import { conferirMotor, consumirMotor } from "../motor/guarda-motor.ts";
import { rotaEstudioJoana } from "../rota/estudio-joana.ts";
import { criarConferenciaCadastro } from "../rota/conferir-cadastro.ts";

const b = banco();
const DANI = "00000000-0000-4000-a000-00000000e005";   // login fictício SEM cadastro
b.run(`insert into auth.users (id, email) values ('${DANI}', 'dani.ficticia@exemplo.invalid') on conflict (id) do nothing`, false);
const sha = (x) => createHash("sha256").update(x).digest("hex");
const reg = (o = {}) => b.rpc("registrar", { pedido_id: pid(), projeto: "teste", solicitante: ANA, solicitante_nome: "Ana Fictícia", texto: "Pedido fictício da 3ª missão " + hex(8), ...o });
const conv = (r, quem = ANA) => b.rpc("conversa", { protocolo: r.protocolo, solicitante: quem });
// v4 (B-1): autorizar_acesso leva o corpo ESTUDIO-CADASTRO/1 assinado pela passkey (de teste); revogar continua sem passkey
const acesso = (op, o = {}) => op === "autorizar_acesso" ? b.rpc(op, { ...pAcesso(o.projeto ?? "teste", o.pessoa ?? DANI, o.papel), ...o })
  : b.rpc(op, { humano: "renato.couto", projeto: "teste", pessoa: DANI, ...o });

test("T01 [I-3/M-3 · S20-3] sem cadastro individual NINGUÉM entra; só o Renato cadastra, por pessoa e projeto; revogar fecha na hora", () => {
  const sem = reg({ solicitante: DANI, solicitante_nome: "Dani" });
  assert.equal(sem.status, 403); assert.match(sem.erro, /cadastro ausente/);
  assert.equal(b.rpc("pode_enviar", { projeto: "teste", solicitante: DANI }).status, 403);
  assert.equal(reg({ solicitante: BRUNO, solicitante_nome: "Bruno", projeto: "demo-cliente" }).status, 403);   // S20-3: era 201
  assert.equal(reg({ projeto: "demo-cliente" }).status, 403);                                                       // a Ana também: cadastro é por projeto
  assert.equal(acesso("autorizar_acesso", { humano: "joana", papel: "dono" }).status, 403);                         // só o Renato
  assert.equal(acesso("autorizar_acesso", { papel: "chefe" }).status, 422);
  assert.equal(acesso("autorizar_acesso", { papel: "dono", pessoa: "00000000-0000-4000-a000-0000000000ff" }).status, 404);
  assert.equal(acesso("autorizar_acesso", { papel: "dono", projeto: "arquivado-ficticio" }).status, 404);
  assert.equal(acesso("autorizar_acesso", { papel: "teste" }).status, 201);
  assert.match(reg({ solicitante: DANI, solicitante_nome: "Dani" }).erro, /papel teste não pode criar/);
  assert.equal(acesso("autorizar_acesso", { papel: "desenvolvimento" }).status, 201);
  const r = reg({ solicitante: DANI, solicitante_nome: "Dani" }); assert.equal(r.status, 201);
  assert.equal(conv(r, DANI).status, 200);
  assert.equal(acesso("revogar_acesso", {}).revogados, 1);
  assert.equal(conv(r, DANI).status, 403);
  assert.equal(b.rpc("mensagem", { protocolo: r.protocolo, solicitante: DANI, idem: "msg-" + hex(24), texto: "ainda estou aqui?" }).status, 403);
  assert.deepEqual(b.rpc("meus_pedidos", { solicitante: DANI }).pedidos, []);
  assert.equal(b.rpc("conversa", { protocolo: r.protocolo, leitor: "joana" }).status, 200);                         // a Joana continua vendo o pedido
});

test("T02 [M-1 · S20-1] entrega só da ordem EXECUTAR com a linha ENTREGA:; auditoria = em_revisao; PARECER: CORRIGIR = correção; APROVADO = aprovado", () => {
  const r = reg(), t = b.criarTarefa(r.demanda, { protocolo: r.protocolo }), tarefa = t.tarefa;
  const o1 = b.emitir(tarefa, "dev1-claude", "executar", "[finalidade: exec1] executar (fictício)");
  b.fase(o1.codigo, "recebida"); b.fase(o1.codigo, "conclusao", "terminei, mas sem a linha formal");
  assert.equal(conv(r).situacao, "em_execucao");                                                                    // conclusão sem ENTREGA: não é entrega
  const o2 = b.emitir(tarefa, "dev1-claude", "executar", "[finalidade: exec2] executar (fictício)");
  b.fase(o2.codigo, "conclusao", linhaEntrega("a".repeat(40)) + " extra=1");                                       // campo a mais (R-V1 recusa)
  assert.equal(conv(r).situacao, "em_execucao");
  const o3 = b.emitir(tarefa, "dev1-claude", "executar", "[finalidade: exec3] executar (fictício)");
  b.fase(o3.codigo, "conclusao", "Entrega pronta.\n" + linhaEntrega("a".repeat(40)));
  let c = conv(r); assert.equal(c.situacao, "entregue"); assert.equal(c.eventos.at(-1).commit, "a".repeat(40));
  const o4 = b.emitir(tarefa, "desenvolvedor-3", "auditar", "[finalidade: auditar] AUDITAR ENTREGA (fictício)");
  b.fase(o4.codigo, "recebida", "", "d3-hml");
  c = conv(r); assert.equal(c.situacao, "em_revisao"); assert.ok(!c.eventos.filter((e) => e.ordem === o4.codigo).some((e) => e.tipo === "andamento"));
  b.fase(o4.codigo, "conclusao", linhaParecer("CORRIGIR", o4.codigo, "a".repeat(40)), "d3-hml");
  c = conv(r);
  const ult = c.eventos.at(-1);
  assert.equal(c.situacao, "correcao_solicitada"); assert.equal(ult.tipo, "correcao_solicitada"); assert.equal(ult.autor, "revisor"); assert.equal(ult.veredito, "CORRIGIR");
  assert.equal(c.eventos.filter((e) => e.tipo === "entrega").length, 1);                                           // o parecer NÃO vira entrega
  assert.ok(!/PARECER/.test(JSON.stringify(c.eventos)));                                                           // e o texto do parecer não vai ao solicitante (M-2)
  const o5 = b.emitir(tarefa, "dev1-claude", "executar", "[finalidade: exec4] corrigir (fictício)");
  b.fase(o5.codigo, "conclusao", linhaEntrega("d".repeat(40)));
  assert.equal(conv(r).situacao, "entregue");
  const o6 = b.emitir(tarefa, "desenvolvedor-3", "auditar", "[finalidade: auditar2] AUDITAR ENTREGA (fictício)");
  b.fase(o6.codigo, "conclusao", linhaParecer("APROVADO", o6.codigo, "d".repeat(40)), "d3-hml");
  c = conv(r); assert.equal(c.situacao, "aprovado"); assert.equal(c.eventos.at(-1).tipo, "aprovado");
  // ordem que não é do fluxo (informar) não entra na conversa
  const n = c.eventos.length;
  try { const o7 = b.emitir(tarefa, "dev1-claude", "informar", "[finalidade: info] aviso interno (fictício)"); b.fase(o7.codigo, "recebida"); } catch { /* base sem 'informar' para esse agente */ }
  assert.equal(conv(r).eventos.length, n);
  // pedir correção continua exigindo uma entrega; a Joana vê o parecer integral
  assert.equal(b.rpc("pedir_correcao", { protocolo: r.protocolo, solicitante: ANA, idem: "cor-" + hex(24), texto: "ajustar mais um detalhe" }).status, 201);
  assert.ok(b.rpc("conversa", { protocolo: r.protocolo, leitor: "joana" }).eventos.some((e) => /^PARECER: CORRIGIR/.test(e.texto || "")));
});

test("T03 [M-2 · S20-2] o solicitante vê texto PADRONIZADO nos fatos do Maestro; URL, token e caminho ficam só com a Joana", () => {
  const r = reg(), t = b.criarTarefa(r.demanda, { protocolo: r.protocolo });
  const o = b.emitir(t.tarefa, "dev1-claude", "executar", "[finalidade: priv] executar (fictício)");
  const isca = "impedido: https://exemplo.supabase.co/functions/v1/x?token=sk-ant-api03-FICTICIO /home/user/.env rtn_FICTICIO";
  b.fase(o.codigo, "impedimento", isca);
  b.fase(o.codigo, "conclusao", "detalhe interno " + isca + "\n" + linhaEntrega("b".repeat(40)));
  const tela = JSON.stringify(conv(r));
  for (const s of ["sk-ant", "token=", "/home/user", "rtn_", "supabase.co", "dev1-claude"]) assert.ok(!tela.includes(s), s);
  const ev = conv(r).eventos;
  assert.match(ev.find((e) => e.tipo === "impedimento").texto, /impedimento\. A Joana vai avaliar/);
  // v5.5 (ajuste da Joana, item 2): o commit sai do texto da tela (antes "Entrega registrada (versão bbbbbbb)"); fica no campo e na cadeia
  assert.match(ev.find((e) => e.tipo === "entrega").texto, /^Entrega registrada\. Confira/); assert.equal(ev.find((e) => e.tipo === "entrega").commit.slice(0, 7), "bbbbbbb");
  assert.ok(ev.filter((e) => e.autor === "maestro").every((e) => e.por === "equipe"));
  const joana = JSON.stringify(b.rpc("conversa", { protocolo: r.protocolo, leitor: "joana" }));
  assert.ok(joana.includes("sk-ant-api03-FICTICIO") && joana.includes("dev1-claude"));                              // a Joana precisa do integral
  assert.ok(JSON.stringify(b.rpc("caixa_joana", { desde: 0 })).includes("rtn_FICTICIO"));
});

test("T04 [B-1 · S20-4] anexo por DONO: citar o SHA-256 e o tamanho do arquivo de outra pessoa não alcança o arquivo dela", async () => {
  const armazem = new Map(); const storage = { gravar: async (c, x) => void armazem.set(c, Uint8Array.from(x)), info: async (c) => (armazem.has(c) ? { tamanho: armazem.get(c).length } : null), ler: async (c) => armazem.get(c) };
  const rota = (u, m, cam, corpo) => rotaEstudioJoana(m, cam, corpo === undefined ? null : JSON.stringify(corpo), u, b.rpcAsync, storage, criarConferenciaCadastro(b.rpcAsync, CHAVE_TESTE));
  const ana = { id: ANA, nome: "Ana" }, bruno = { id: BRUNO, nome: "Bruno" };
  const txt = Buffer.from("arquivo privado da Ana (fictício) " + hex(8));
  const up = await rota(ana, "POST", "/estudio/v1/anexos", { projeto: "teste", nome: "privado.txt", tipo: "text/plain", dados: txt.toString("base64") });
  assert.equal(up.status, 201); assert.ok(armazem.has(`teste/${ANA}/${sha(txt)}`));
  const desc = up.corpo.anexo;
  const rb = await rota(bruno, "POST", "/estudio/v1/pedidos", { pedido_id: pid(), projeto: "teste", texto: "Pedido do Bruno citando o hash da Ana", anexos: [{ ...desc, nome: "copiado.txt" }] });
  assert.equal(rb.status, 422);                                                                                      // a rota não acha o arquivo no caminho do Bruno
  // mesmo direto no banco (sem a rota), o caminho devolvido é o do DONO do pedido, onde o arquivo da Ana não está
  const rbd = reg({ solicitante: BRUNO, solicitante_nome: "Bruno", texto: "Pedido do Bruno direto no banco " + hex(6), anexos: [{ ...desc, nome: "copiado.txt" }] });
  const m = b.rpc("anexo", { protocolo: rbd.protocolo, solicitante: BRUNO, sha256: sha(txt) });
  assert.equal(m.caminho, `teste/${BRUNO}/${sha(txt)}`); assert.ok(!armazem.has(m.caminho));
  const g = await rota(bruno, "GET", `/estudio/v1/pedidos/${rbd.protocolo}/anexos/${sha(txt)}`);
  assert.notEqual(g.status, 200);
  const ra = await rota(ana, "POST", "/estudio/v1/pedidos", { pedido_id: pid(), projeto: "teste", texto: "Pedido da Ana com o próprio anexo " + hex(6), anexos: [desc] });
  assert.equal(ra.status, 201);
  const ga = await rota(ana, "GET", `/estudio/v1/pedidos/${ra.corpo.protocolo}/anexos/${sha(txt)}`);
  assert.equal(ga.status, 200); assert.equal(Buffer.from(ga.corpo.dados, "base64").equals(txt), true);
});

test("T05 [M-4 · S20-5] service_role não fabrica autorização: sem assinatura = 403 no banco; assinatura falsa = a guarda recusa e NÃO consome", async () => {
  const r = reg(), texto = "fazer algo pago (fictício)";
  const em = new Date().toISOString(), corpo = `ESTUDIO-MOTOR-AUTORIZA/2 ${r.protocolo} teste ${sha(texto)} 3 24 ${em}`;
  const base = { protocolo: r.protocolo, humano: "renato.couto", texto, usos: 3, horas: 24, em, corpo };
  assert.equal(b.rpc("autorizar_motor", { ...base, passkey_conferida: true }).status, 403);                         // S20-5: era 201
  // quem tem service_role monta o "cliente" certo (desafio = SHA-256 do corpo) com OUTRA chave: o banco aceita a forma; a guarda não
  const falsa = b.rpc("autorizar_motor", { ...base, assinatura: assinarPasskey(corpo, { chave: outraChave() }) });
  assert.equal(falsa.status, 201);
  const antes = b.run(`select usos from estudio_joana.autorizacoes_motor where id = ${falsa.autorizacao}`);
  const v = await conferirMotor({ projeto: "teste", texto, protocolo: r.protocolo }, b.bancoMotor, CHAVE_TESTE);
  assert.equal(v.ok, false); assert.equal(v.status, 403); assert.match(v.erro, /passkey não confere/);
  assert.equal(b.run(`select usos from estudio_joana.autorizacoes_motor where id = ${falsa.autorizacao}`), antes);   // nada consumido
  assert.equal(b.run(`select count(*) from estudio_joana.eventos where protocolo = '${r.protocolo}' and tipo = 'motor_uso'`), "0");
  // com a passkey certa passa, e consome a MESMA autorização que foi conferida (não a falsa)
  const boa = b.autorizarMotor(r.protocolo, "teste", texto, { usos: 1, horas: 24 }); assert.equal(boa.status, 201);   // vence DEPOIS da falsa
  const c = await conferirMotor({ projeto: "teste", texto, protocolo: r.protocolo }, b.bancoMotor, CHAVE_TESTE);
  assert.equal(c.ok, true); assert.equal(c.autorizacao, boa.autorizacao);
  assert.equal((await consumirMotor(c, b.bancoMotor)).ok, true);
  assert.equal(b.run(`select usos from estudio_joana.autorizacoes_motor where id = ${falsa.autorizacao}`), antes);
  assert.equal(b.run(`select usos from estudio_joana.autorizacoes_motor where id = ${boa.autorizacao}`), "1");
  // consumir pedindo a autorização falsa (id dela) com outro texto não pega a boa
  assert.equal(b.rpc("consumir_motor", { protocolo: r.protocolo, projeto: "teste", texto, uso: "uso-" + hex(24), autorizacao: "abc" }).status, 422);
});

test("T06 [B-2] a 1ª etapa da guarda NÃO consome: recusa por chave ausente ou 409 depois dela deixa o uso intacto", async () => {
  const r = reg(), texto = "relatório pago (fictício) " + hex(6);
  const a = b.autorizarMotor(r.protocolo, "teste", texto, { usos: 1 }); assert.equal(a.status, 201);
  for (let i = 0; i < 3; i++) {                                                                                      // 3 tentativas que paravam em 400/409
    const c = await conferirMotor({ projeto: "teste", texto, protocolo: r.protocolo }, b.bancoMotor, CHAVE_TESTE);
    assert.equal(c.ok, true);
  }
  assert.equal(b.run(`select usos from estudio_joana.autorizacoes_motor where id = ${a.autorizacao}`), "0");
  assert.equal(b.rpc("pode_motor", { protocolo: r.protocolo }).restante, 1);
});

test("T07 [B-3] conteúdo de anexo só vai à Joana com a ciência do Renato registrada para o projeto; metadados continuam na conversa", () => {
  const voz = { sha256: hex(64), nome: "voz.webm", tipo: "audio/webm", tamanho: 9, origem: "audio", duracao_s: 3, transcricao: "trocar a cor (fictício)" };
  const r = reg({ anexos: [voz] }); assert.equal(r.status, 201);
  assert.equal(b.rpc("anexo", { protocolo: r.protocolo, sha256: voz.sha256, leitor: "joana" }).status, 200);         // 'teste' tem ciência (cadastro fictício)
  assert.equal(b.rpc("revogar_ciencia", { humano: "joana", projeto: "teste" }).status, 403);
  assert.equal(b.rpc("revogar_ciencia", { humano: "renato.couto", projeto: "teste" }).revogadas, 1);
  try {
    const m = b.rpc("anexo", { protocolo: r.protocolo, sha256: voz.sha256, leitor: "joana" });
    assert.equal(m.status, 412); assert.match(m.erro, /ciência/);
    assert.equal(b.rpc("anexo", { protocolo: r.protocolo, sha256: voz.sha256, solicitante: ANA }).status, 200);      // a dona continua baixando o que é dela
    assert.ok(b.rpc("conversa", { protocolo: r.protocolo, leitor: "joana" }).eventos[0].anexos.length === 1);         // a Joana sabe que existe
  } finally {
    assert.equal(b.rpc("registrar_ciencia", pCiencia("teste")).status, 201);
  }
  assert.equal(b.rpc("registrar_ciencia", pCiencia("teste")).ja_existia, true);
});

test("T08 contrato estudio_joana/4 (a guarda recusa SQL antigo) e pode_motor com texto devolve só autorizações daquele projeto e texto", () => {
  assert.equal(b.rpc("versao").contrato, "estudio_joana/4");
  const r = reg(), texto = "outro relatório pago (fictício) " + hex(6);
  b.autorizarMotor(r.protocolo, "teste", texto, { usos: 2 });
  const p = b.rpc("pode_motor", { protocolo: r.protocolo, projeto: "teste", texto });
  assert.equal(p.contrato, "estudio_joana/4"); assert.equal(p.autorizacoes.length, 1); assert.ok(p.autorizacoes[0].assinatura.assinatura);
  assert.equal(b.rpc("pode_motor", { protocolo: r.protocolo, projeto: "teste", texto: texto + "!" }).autorizacoes.length, 0);
  assert.equal(b.rpc("pode_motor", { protocolo: r.protocolo, projeto: "demo-cliente", texto }).autorizacoes.length, 0);
});
