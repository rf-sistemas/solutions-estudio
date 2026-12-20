// Testes do canal da Joana integrado ao Estúdio (D8 · Demanda nº 20). Banco v4 do D4 @9835cf8 num Postgres 16 DESCARTÁVEL.
// Uso: bash estudio-integrado/canal-d4/bin/rodar-testes.sh
import test from "node:test";
import assert from "node:assert/strict";
import { createRequire } from "node:module";
import { D4, I6, ORIGEM, Pessoas, laboratorio, bancoPsql, bancoPGlite, aleatorio } from "./apoio.mjs";
import { CORPO_MAX } from "../anfitriao-rota.mjs";

const req = createRequire(import.meta.url);
const CJ = req("../../canal-joana.js"), SITUACAO_D8 = CJ.SITUACAO_D4, ROTULO_SITUACAO = CJ.ROTULO_SITUACAO_D4;
const F = req("../../../estudio-integral/prototipo/fluxo-core.js");
const L = laboratorio(bancoPsql());
const U = (u) => Pessoas.PESSOAS[u];
import { deflateSync, crc32 } from "node:zlib";
// PNG de verdade (assinatura, IHDR, IDAT, IEND), 2×2 numa cor: o D6 confere o arquivo inteiro e preserva PNG cortado
const PNG = (t) => { const cor = [...Buffer.from(t)].slice(0, 3).concat([0, 0, 0]).slice(0, 3), n = [...Buffer.from(t)].reduce((s, x) => (s * 31 + x) >>> 0, 7);
  const bloco = (tipo, d) => { const c = Buffer.concat([Buffer.from(tipo), d]), l = Buffer.alloc(4), k = Buffer.alloc(4); l.writeUInt32BE(d.length); k.writeUInt32BE(crc32(c)); return Buffer.concat([l, c, k]); };
  const ihdr = Buffer.alloc(13); ihdr.writeUInt32BE(2, 0); ihdr.writeUInt32BE(2, 4); ihdr[8] = 8; ihdr[9] = 2;
  const linha = Buffer.from([0, ...cor, n & 255, (n >> 8) & 255, (n >> 16) & 255]);
  return Buffer.concat([Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]), bloco("IHDR", ihdr), bloco("IDAT", deflateSync(Buffer.concat([linha, linha]))), bloco("IEND", Buffer.alloc(0))]); };
const WEBM = Buffer.concat([Buffer.from([0x1a, 0x45, 0xdf, 0xa3]), Buffer.from("voz ficticia do laboratorio")]);
const dataUrl = (tipo, b) => `data:${tipo};base64,` + Buffer.from(b).toString("base64");
const respostas = (a) => a.fila.respostas(a.u);
const ultima = (a) => respostas(a).at(-1);
const conversa = async (a, prot) => { const c = await a.cliente.acompanhar(prot); assert.ok(c.ok, JSON.stringify(c)); return c; };
const chamadaCrua = (cab, metodo = "GET", url = "/estudio/v1/pedidos", corpo = null) => L.atender({ metodo, url, cabecalhos: cab, corpo });

test("C01 [item 3] anfitrião: sem token 401, token falso 401, origem estranha 403, POST sem origem 403, pessoa desligada 403", async () => {
  const a = L.aba("func04");
  assert.equal((await chamadaCrua({ origin: ORIGEM })).status, 401);
  assert.equal((await chamadaCrua({ origin: ORIGEM, authorization: "Bearer lab-" + "0".repeat(48) })).status, 401);
  assert.equal((await chamadaCrua({ origin: "https://outro.invalid", authorization: "Bearer " + a.token })).status, 403);
  assert.equal((await chamadaCrua({ authorization: "Bearer " + a.token, "content-type": "application/json" }, "POST", "/estudio/v1/pedidos", "{}")).status, 403);
  assert.equal((await chamadaCrua({ origin: ORIGEM, authorization: "Bearer " + a.token })).status, 200);
  L.sessoes.desligar("func04");
  assert.equal((await chamadaCrua({ origin: ORIGEM, authorization: "Bearer " + a.token })).status, 403);
  L.sessoes.religar("func04");
});

test("C02 [item 3/8] anfitrião: só /estudio/v1 (o Motor é 404), só GET/POST, POST só JSON, corpo grande 413, pessoa nunca vem do corpo", async () => {
  const a = L.aba("func04"), cab = { origin: ORIGEM, authorization: "Bearer " + a.token, "content-type": "application/json" };
  for (const url of ["/functions/v1/estudio-motor", "/estudio-motor", "/estudio/v2/pedidos", "/pts/v1/painel/resumo"]) assert.equal((await chamadaCrua(cab, "POST", url, "{}")).status, 404, url);
  assert.equal((await chamadaCrua(cab, "DELETE")).status, 405);
  assert.equal((await chamadaCrua({ ...cab, "content-type": "text/plain" }, "POST", "/estudio/v1/pedidos", "{}")).status, 415);
  assert.equal((await chamadaCrua(cab, "POST", "/estudio/v1/anexos", "x".repeat(CORPO_MAX + 1))).status, 413);
  const outro = await chamadaCrua(cab, "POST", "/estudio/v1/pedidos", JSON.stringify({ pedido_id: "ped-" + "1".repeat(24), projeto: "ponto", texto: "pedido com solicitante forjado no corpo", solicitante: U("func01") }));
  assert.equal(outro.status, 422);   // a rota do D4 recusa campo fora da lista fechada
  const r = L.registro.at(-1);
  assert.deepEqual(Object.keys(r).sort(), ["caminho", "em", "metodo", "pessoa", "status"]);   // registro sem corpo e sem token
  assert.equal(r.pessoa, U("func04"));
  assert.equal(r.cabecalhos, undefined);
  assert.equal((await chamadaCrua(cab)).cabecalhos["cache-control"], "no-store");
});

test("C03 [itens 2, 5, 6, 7] fila do D8 → cliente verdadeiro do D4: sem internet guarda; volta e envia UM pedido com protocolo DEM do projeto", async () => {
  const rede = { ok: false }, a = L.aba("func04", L.aparelho(), { rede });
  a.fila.enfileirar(a.u, "conversar", { projeto: "ponto", texto: "Preciso do relatório de horas extras por equipe, por mês.", anexos: [] });
  assert.equal((await a.fila.esvaziar(a.u)).parado, "sem_rede");
  assert.equal(a.fila.fila(a.u).length, 1);                                       // nada se perde; nada é "enviado"
  assert.equal(respostas(a).length, 0);
  rede.ok = true;
  await a.fila.esvaziar(a.u);
  assert.equal(a.fila.fila(a.u).length, 0);
  const r = ultima(a).resposta;
  assert.ok(r.ok); assert.match(r.protocolo, /^DEM-\d{8}-[0-9A-Z]{8}$/);
  const lista = await a.cliente.meusPedidos("ponto");
  assert.equal(lista.pedidos.length, 1); assert.equal(lista.pedidos[0].projeto, "ponto"); assert.equal(lista.pedidos[0].protocolo, r.protocolo);
  const c = await conversa(a, r.protocolo);
  assert.equal(c.situacao, "recebido"); assert.equal(SITUACAO_D8[c.situacao], "enviada");
});

test("C04 [item 7] mesma chave reenviada (recarga no meio do envio) e DUAS ABAS ao mesmo tempo = um pedido só", async () => {
  const ap = L.aparelho(), a1 = L.aba("func05", ap), a2 = L.aba("func05", ap);
  a1.fila.enfileirar(a1.u, "conversar", { projeto: "escola", texto: "Quero a lista de chamada impressa por turma e por dia.", anexos: [] });
  await Promise.all([a1.fila.esvaziar(a1.u), a2.fila.esvaziar(a2.u)]);
  const item = a1.fila.respostas(a1.u)[0];
  // a página caiu depois do envio e antes de tirar da fila: a MESMA chave volta a ser aplicada
  const de_novo = await a1.ponte.aplicar(a1.u, item.chave, "conversar", { projeto: "escola", texto: "Quero a lista de chamada impressa por turma e por dia.", anexos: [] });
  assert.equal(de_novo.protocolo, item.resposta.protocolo);
  // e outro aparelho sem memória local, mas a mesma chave: o pedido_id é derivado (sha256) → o banco devolve o mesmo protocolo
  const outroAparelho = L.aba("func05");
  const r3 = await outroAparelho.ponte.aplicar("func05", item.chave, "conversar", { projeto: "escola", texto: "Quero a lista de chamada impressa por turma e por dia.", anexos: [] });
  assert.equal(r3.protocolo, item.resposta.protocolo);
  const n = await L.banco.sql("select count(*)::int as n from estudio_joana.pedidos where projeto = 'escola'");
  assert.equal(n[0].n, 1);
  const ev = await conversa(a1, item.resposta.protocolo);
  assert.equal(ev.eventos.filter((e) => e.tipo === "pedido").length, 1);
});

test("C05 [item 7] recusa definitiva NUNCA vira confirmação: sai da fila como recusada (texto curto, sem cadastro); 5xx fica na fila", async () => {
  const a = L.aba("func06");
  a.fila.enfileirar(a.u, "conversar", { projeto: "oficina", texto: "oi", anexos: [] });
  await a.fila.esvaziar(a.u);
  let r = ultima(a).resposta;
  assert.equal(r.ok, false); assert.equal(r.codigo, 422); assert.equal(r.protocolo, undefined);
  assert.equal(a.fila.fila(a.u).length, 0);
  // projeto em que a pessoa não tem cadastro individual (I-3): 403, sem protocolo
  a.fila.enfileirar(a.u, "conversar", { projeto: "agenda", texto: "Pedido num projeto que não é meu, deve ser recusado.", anexos: [] });
  await a.fila.esvaziar(a.u);
  r = ultima(a).resposta; assert.equal(r.ok, false); assert.equal(r.codigo, 403);
  // servidor fora (503 do anfitrião): o item fica na fila com mais uma tentativa, sem resposta
  const quebrado = laboratorio({ ...L.banco, rpc: async () => { throw new Error("banco fora"); } });
  const b = quebrado.aba("func06");
  b.fila.enfileirar(b.u, "conversar", { projeto: "oficina", texto: "Pedido enquanto o banco está fora do ar.", anexos: [] });
  const s = await b.fila.esvaziar(b.u);
  assert.equal(s.parado, "erro"); assert.equal(b.fila.fila(b.u).length, 1); assert.equal(b.fila.fila(b.u)[0].tentativas, 1); assert.equal(respostas(b).length, 0);
});

test("C06 [item 4] anexos do D6 (sol.anexos-d6/1 @a5df514): original + marcada + áudio pela fila; o servidor guarda os MESMOS bytes (SHA-256)", async () => {
  const a = L.aba("func01");
  const original = PNG("tela original do teste"), marcada = PNG("tela com circulo vermelho");
  const pacote = await I6.montar({ origem: "captura", autor: "func01", projeto: "TST", versao: "3", texto: "O total está fora do quadro (ver círculo).",
    itens: [{ papel: "original", dados: dataUrl("image/png", original), nome: "tela" }, { papel: "marcada", dados: dataUrl("image/png", marcada), nome: "marcada", hash_original: "sha256:" + await I6.sha256(original) },
      { papel: "audio", dados: dataUrl("audio/webm", WEBM), nome: "voz", duracao: 7.4 }] });
  assert.ok((await I6.conferirPacote(pacote)).ok); assert.equal(pacote.completo, true, JSON.stringify(pacote.avisos));
  const metas = await I6.entregarD8(a.ap.Anexos, pacote);                         // D6 → IndexedDB do D8, conferido
  const ped = I6.paraPedidoD4(pacote);
  ped.anexos = ped.anexos.map(({ dados, ...x }, i) => ({ ...x, mime: pacote.anexos[i].tipo }));   // na fila vai sem os bytes
  a.fila.enfileirar(a.u, "conversar", { projeto: "teste", texto: "", anexos: metas, d6: { pedido: ped } });
  await a.fila.esvaziar(a.u);
  const r = ultima(a).resposta; assert.ok(r.ok, JSON.stringify(r));
  const c = await conversa(a, r.protocolo);
  const ax = c.eventos.flatMap((e) => e.anexos || []);
  assert.deepEqual(ax.map((x) => x.sha256).sort(), pacote.anexos.map((x) => x.sha256).sort());
  assert.deepEqual(ax.map((x) => x.origem).sort(), ["anexo", "audio", "imagem_marcada"]);
  assert.equal(ax.find((x) => x.origem === "audio").duracao_s, 8);
  assert.equal(ax.find((x) => x.origem === "imagem_marcada").hash_original, await I6.sha256(original));
  for (const x of ax) { const b = await L.armazem.ler(`teste/${U("func01")}/${x.sha256}`); assert.equal(await I6.sha256(b), x.sha256); }
  // a Joana abre a imagem marcada pelas ferramentas do D4
  const img = await L.equipe.anexo(r.protocolo, ax.find((x) => x.origem === "imagem_marcada").sha256);
  assert.equal(img.content[1].type, "image");
});

test("C07 [item 4/7] anexo alterado no aparelho não sobe e nada é confirmado (409 do adaptador do D4); anexo sumido = recusa clara", async () => {
  const a = L.aba("func01");
  const f = new File([PNG("print do celular")], "print.png", { type: "image/png" });
  const meta = await a.ap.Anexos.guardar(f, true);
  a.ap.arquivos.set(meta.sha256, PNG("print do celular ALTERADO"));               // 1 byte diferente depois de guardado
  a.fila.enfileirar(a.u, "conversar", { projeto: "teste", texto: "Segue o print do erro na tela de login.", anexos: [meta] });
  await a.fila.esvaziar(a.u);
  let r = ultima(a).resposta; assert.equal(r.ok, false); assert.equal(r.codigo, 409);
  a.ap.arquivos.delete(meta.sha256);
  a.fila.enfileirar(a.u, "conversar", { projeto: "teste", texto: "Segue o print do erro na tela de login.", anexos: [meta] });
  await a.fila.esvaziar(a.u);
  r = ultima(a).resposta; assert.equal(r.ok, false); assert.equal(r.codigo, 422);
});

test("C08 [itens 5, 9] PERCURSO COMPLETO no projeto teste: pedido → Joana responde → vínculo AGD → Maestro → impedimento → entrega → revisão pede correção → correção → nova entrega → revisão aprova", async () => {
  const a = L.aba("func02");
  a.fila.enfileirar(a.u, "conversar", { projeto: "teste", texto: "Quero um relatório semanal de entregas do projeto de teste, com total por agente.", anexos: [] });
  await a.fila.esvaziar(a.u);
  const prot = ultima(a).resposta.protocolo;
  const sit = async () => (await conversa(a, prot)).situacao;
  // recebimento: a Joana vê na caixa dela e responde (repetir a resposta não duplica)
  const caixa = await L.equipe.caixa();
  assert.ok(caixa.itens.some((i) => i.protocolo === prot));
  const resp = "Recebido. Vou encaminhar ao Maestro: relatório semanal com total por agente.";
  await L.equipe.responder(prot, resp); await L.equipe.responder(prot, resp);
  assert.equal(await sit(), "em_conversa"); assert.equal(SITUACAO_D8.em_conversa, "em_analise");
  const nov = await a.canal.novidades({ projeto: "teste", pessoa: a.u });
  assert.equal(nov.filter((n) => n.tipo === "resposta_joana").length, 1);
  // a pessoa responde pela mesma conversa (mesmo protocolo) e liga ao trabalho do núcleo (vínculo com o projeto)
  a.fila.enfileirar(a.u, "conversar", { projeto: "teste", texto: "Pode ser por semana fechada, de segunda a domingo.", anexos: [] });
  a.fila.enfileirar(a.u, "ligarTrabalho", { projeto: "teste", trabalho: "TST-20261221-0007" });
  await a.fila.esvaziar(a.u);
  assert.equal(respostas(a).at(-2).resposta.protocolo, prot);
  assert.deepEqual(ultima(a).resposta, { ok: true, protocolo: prot, trabalho: "TST-20261221-0007" });
  assert.equal((await a.cliente.meusPedidos("teste")).pedidos.find((p) => p.protocolo === prot).trabalho, "TST-20261221-0007");
  // acompanhamento: Joana encaminha; Maestro executa; impedimento; retoma; entrega formal (linha ENTREGA:)
  const enc = await L.equipe.encaminhar(prot, "Relatório semanal de entregas", "Total por agente, semana fechada.");
  assert.match(enc.tarefa, /^TSK-/);
  assert.equal(await sit(), "encaminhado");
  await L.equipe.executar(prot); assert.equal(await sit(), "em_execucao");
  await L.equipe.impedimento(prot); assert.equal(await sit(), "impedido");
  const e1 = await L.equipe.entregar(prot); assert.equal(await sit(), "entregue");
  // texto PADRONIZADO para o solicitante (M-2): nada do texto cru do agente nem da linha ENTREGA:
  let c = await conversa(a, prot);
  const ent = c.eventos.filter((e) => e.tipo === "entrega").at(-1);
  assert.equal(ent.por, "equipe"); assert.match(ent.texto, /^Entrega registrada \(versão [0-9a-f]{7}\)/); assert.ok(!/ENTREGA:/.test(JSON.stringify(c.eventos)));
  // devolução: revisão pede correção; o solicitante também pede (pela fila, dois toques = um)
  await L.equipe.revisar(prot, "CORRIGIR"); assert.equal(await sit(), "correcao_solicitada");
  const corr = { protocolo: prot, texto: "O total por agente está somando a semana anterior." };
  const it = a.fila.enfileirar(a.u, "pedirCorrecaoJoana", corr);
  await Promise.all([a.fila.esvaziar(a.u), a.ponte.aplicar(a.u, it.chave, "pedirCorrecaoJoana", corr)]);
  c = await conversa(a, prot);
  assert.equal(c.eventos.filter((e) => e.tipo === "correcao_solicitada" && e.autor === "solicitante").length, 1);
  const e2 = await L.equipe.entregar(prot); assert.notEqual(e2.commit, e1.commit); assert.equal(await sit(), "entregue");
  await L.equipe.revisar(prot, "APROVADO"); assert.equal(await sit(), "aprovado");
  // "aprovado" da revisão é INFORMAÇÃO (V-1/C-4): a tela mostra, mas a aprovação do commit continua sendo do Renato no núcleo
  assert.equal(SITUACAO_D8.aprovado, "aguardando_teste"); assert.notEqual(SITUACAO_D8.aprovado, "aprovada"); assert.ok(F.PODE.aprovar.every((p) => p === "dono"));
  const cad = await L.equipe.cadeia(); assert.ok(cad.ok);
  assert.equal(await L.equipe.pedidosMotor(), 0);                                // nada chegou ao Motor pago
});

test("C09 [item 5] isolamento: outra pessoa não lê nem escreve no protocolo; vínculo só do próprio solicitante; trabalho fora do formato recusado", async () => {
  const a = L.aba("func03"), b = L.aba("func02");
  a.fila.enfileirar(a.u, "conversar", { projeto: "teste", texto: "Pedido da Carla: exportar a agenda da equipe em CSV.", anexos: [] });
  await a.fila.esvaziar(a.u);
  const prot = ultima(a).resposta.protocolo;
  assert.equal((await b.cliente.acompanhar(prot)).ok, false);
  const w = await b.cliente.enviarMensagem(prot, "tentando escrever no pedido de outra pessoa");
  assert.equal(w.ok, false); assert.ok([403, 404].includes(w.status));
  assert.equal((await b.cliente.ligarTrabalho(prot, "TST-20261221-0099")).ok, false);
  a.fila.enfileirar(a.u, "ligarTrabalho", { projeto: "teste", trabalho: "demanda-1" });
  await a.fila.esvaziar(a.u);
  assert.equal(ultima(a).resposta.codigo, 422);
  // o mesmo trabalho não liga dois protocolos
  a.fila.enfileirar(a.u, "ligarTrabalho", { projeto: "teste", trabalho: "TST-20261221-0007" });
  await a.fila.esvaziar(a.u);
  assert.equal(ultima(a).resposta.codigo, 409);
});

test("C10 [item 8] Joana é o destino padrão; Motor só com escolha explícita E protocolo autorizado — e mesmo assim nada neste canal chama o Motor", async () => {
  assert.equal(D4.escolherCanal({ ia: "auto", projeto: "teste" }).canal, "joana");
  assert.equal(D4.escolherCanal({ ia: "joana", projeto: "agenda" }).canal, "joana");
  assert.equal(D4.escolherCanal({ ia: "motor", projeto: "teste" }).canal, "bloqueado");
  assert.equal(D4.escolherCanal({ ia: "auto", projeto: "sol" }).canal, "pts_sol");
  const caminhos = new Set(L.registro.map((r) => r.caminho.split("/").slice(0, 4).join("/")));
  for (const c of caminhos) assert.ok(c.startsWith("/estudio/v1/") || c === "/functions/v1/estudio-motor" || c.startsWith("/estudio") || c.startsWith("/pts"), c);
  assert.ok(L.registro.filter((r) => /motor/.test(r.caminho)).every((r) => r.status === 404));
  assert.equal(await L.equipe.pedidosMotor(), 0);
});

test("C11 [G-8] contrato do canal no D8 atualizado: estudio.joana/2 2.2.0 + banco v4; sem 'ao_vivo'; toda situação do D4 tem estado e rótulo na tela", async () => {
  assert.equal(CJ.CONTRATO.versao, "sol.canal-joana/1");
  assert.equal(CJ.CONTRATO.d4.contrato, "estudio.joana/2"); assert.equal(CJ.CONTRATO.d4.versao, "2.2.0"); assert.equal(CJ.CONTRATO.d4.banco, "estudio_joana/4");
  assert.equal(CJ.CONTRATO.d4.commit, "9835cf8");
  assert.ok(!("ao_vivo" in CJ.ESTADOS_CANAL)); assert.deepEqual(CJ.CONTRATO.estados, ["assincrono", "indisponivel"]);
  const doBanco = ["recebido", "aguardando_joana", "em_conversa", "encaminhado", "em_execucao", "impedido", "entregue", "em_revisao", "correcao_solicitada", "aprovado"];
  for (const s of doBanco) { assert.ok(F.ROTULO[SITUACAO_D8[s]], s); assert.ok(ROTULO_SITUACAO[s], s); }
  const a = L.aba("func07");
  assert.equal(await a.canal.estado(), "assincrono");
  const off = L.aba("func07", L.aparelho(), { rede: { ok: false } });
  assert.equal(await off.canal.estado(), "indisponivel");
});

test("C12 equivalência: o mesmo percurso no PGlite (banco da prévia no navegador) dá as mesmas respostas e situações que no Postgres 16", async () => {
  const P = laboratorio(await bancoPGlite());
  const roteiro = async (LL, quem) => {
    const a = LL.aba(quem), passos = [];
    a.fila.enfileirar(a.u, "conversar", { projeto: "teste", texto: "Roteiro de equivalência: painel de pendências por pessoa.", anexos: [] });
    a.fila.enfileirar(a.u, "conversar", { projeto: "teste", texto: "oi", anexos: [] });
    await a.fila.esvaziar(a.u);
    const prot = a.fila.respostas(a.u)[0].resposta.protocolo;
    passos.push(a.fila.respostas(a.u).map((x) => x.resposta.ok));
    const s = async () => passos.push((await a.cliente.acompanhar(prot)).situacao);
    await LL.equipe.responder(prot, "Recebido, vou encaminhar."); await s();
    await LL.equipe.encaminhar(prot, "Painel de pendências", "Por pessoa."); await s();
    await LL.equipe.executar(prot); await s();
    await LL.equipe.entregar(prot); await s();
    await LL.equipe.revisar(prot, "CORRIGIR"); await s();
    await LL.equipe.entregar(prot); await s();
    await LL.equipe.revisar(prot, "APROVADO"); await s();
    const c = await a.cliente.acompanhar(prot);
    passos.push(c.eventos.map((e) => `${e.tipo}/${e.autor}/${e.por}/${e.texto?.replace(/\(versão [0-9a-f]{7}\)/, "(versão X)").replace(/TSK-\S+/, "TSK")}`));
    passos.push((await LL.equipe.cadeia()).ok, await LL.equipe.pedidosMotor());
    return passos;
  };
  const pg = await roteiro(L, "func01"), lite = await roteiro(P, "func01");
  assert.deepEqual(lite, pg);
  await P.banco.fechar();
});

test("C13 [item 3] rota autenticada por HTTP de verdade (servidor do laboratório, 127.0.0.1, Postgres 16 descartável): login, Origin, Bearer, Motor inexistente", async () => {
  const { spawn } = await import("node:child_process");
  const { mkdtempSync, mkdirSync, writeFileSync, rmSync } = await import("node:fs");
  const { tmpdir } = await import("node:os"); const { join } = await import("node:path");
  const previa = mkdtempSync(join(tmpdir(), "d8-lab-")); mkdirSync(join(previa, "estudio-integrado")); writeFileSync(join(previa, "estudio-integrado/index.html"), "<!doctype html><title>prévia</title>");
  const porta = 18700 + Math.floor(Math.random() * 500), O = `http://127.0.0.1:${porta}`;
  const srv = spawn(process.execPath, ["--no-warnings", new URL("../bin/laboratorio.mjs", import.meta.url).pathname, previa, String(porta)], { env: process.env, stdio: ["ignore", "pipe", "pipe"] });
  try {
    await new Promise((ok, falha) => { const t = setTimeout(() => falha(new Error("servidor não subiu")), 30000); srv.stdout.on("data", (d) => { if (String(d).includes("laboratório do canal")) { clearTimeout(t); ok(); } }); srv.on("exit", (c) => falha(new Error("saiu " + c))); });
    const { token } = await (await fetch(O + "/laboratorio/entrar", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ u: "func02" }) })).json();
    assert.match(token, /^[A-Za-z0-9._~+/=-]{16,}$/);
    const H = { origin: O, authorization: "Bearer " + token, "content-type": "application/json" };
    assert.equal((await fetch(O + "/estudio/v1/pedidos")).status, 401);                                            // sem login
    assert.equal((await fetch(O + "/estudio/v1/pedidos", { method: "POST", headers: { ...H, origin: "https://outra.invalid" }, body: "{}" })).status, 403);
    assert.equal((await fetch(O + "/estudio/v1/pedidos", { method: "POST", headers: { authorization: H.authorization, "content-type": "application/json" }, body: "{}" })).status, 403);   // POST sem Origin
    assert.equal((await fetch(O + "/functions/v1/motor", { method: "POST", headers: H, body: "{}" })).status, 404); // o Motor não existe aqui
    const r = await fetch(O + "/estudio/v1/pedidos", { method: "POST", headers: H, body: JSON.stringify({ projeto: "teste", texto: "Pedido pela rota HTTP do laboratório.", pedido_id: "ped-" + Buffer.from(aleatorio(12)).toString("hex") }) });
    const j = await r.json(); assert.ok(r.status < 300, JSON.stringify(j)); assert.match(j.protocolo, /^DEM-\d{8}-[A-Z0-9]{8}$/);
    assert.equal(r.headers.get("cache-control"), "no-store");
    const de = await (await fetch(O + "/estudio/v1/pedidos/" + j.protocolo, { headers: { authorization: H.authorization } })).json();
    assert.ok(de.ok !== false && JSON.stringify(de).includes("Pedido pela rota HTTP"));
    const { token: t3 } = await (await fetch(O + "/laboratorio/entrar", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ u: "func03" }) })).json();
    assert.notEqual((await fetch(O + "/estudio/v1/pedidos/" + j.protocolo, { headers: { authorization: "Bearer " + t3 } })).status, 200);   // outra pessoa não lê
    assert.equal((await (await fetch(O + "/laboratorio/equipe", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ acao: "pedidosMotor", args: [] }) })).json()), 0);
  } finally { srv.kill(); rmSync(previa, { recursive: true, force: true }); }
});

test("C14 [D4 v4 / B-1] chave do laboratório = passkey FICTÍCIA de teste do D4 @9835cf8; a CHAVE_RENATO real nunca aceita o cadastro fictício", async () => {
  const { execFileSync } = await import("node:child_process");
  const { writeFileSync, mkdtempSync, rmSync } = await import("node:fs"); const { tmpdir } = await import("node:os"); const { join } = await import("node:path");
  const d = mkdtempSync(join(tmpdir(), "d8-c14-")); const f = join(d, "assinar.mjs");
  writeFileSync(f, execFileSync("git", ["-C", new URL("../../..", import.meta.url).pathname, "show", "9835cf8:joana-estudio-d4/testes/apoio/assinar.mjs"]));
  try { const { CHAVE_TESTE } = await import(f); assert.deepEqual({ ...Pessoas.CHAVE_LABORATORIO }, { ...CHAVE_TESTE }); } finally { rmSync(d, { recursive: true, force: true }); }
  const { CHAVE_RENATO } = await import(new URL("../.alheios/joana-estudio-d4/motor/guarda-motor.mjs", import.meta.url).href);
  assert.notEqual(CHAVE_RENATO.spki, Pessoas.CHAVE_LABORATORIO.spki);
  const real = D4.criarConferenciaCadastro(L.banco.rpc, CHAVE_RENATO);        // a conferência da instalação real recusa o cadastro fictício
  assert.equal((await real(U("func01"))).status, 403);
  assert.equal(await D4.criarConferenciaCadastro(L.banco.rpc, Pessoas.CHAVE_LABORATORIO)(U("func01")), null);
});

test("C15 [D4 v4 / B-1, item 3] rota sem a conferência do cadastro = 503 (falha fechada); linha de cadastro gravada por fora suspende SÓ aquela pessoa (403)", async () => {
  const { criarAnfitriao, sessoesLaboratorio } = await import("../anfitriao-rota.mjs");
  const sessoes = sessoesLaboratorio({ pessoas: Pessoas.PESSOAS, aleatorio });
  const sem = criarAnfitriao({ rota: D4.rotaEstudioJoana, sessoes, rpc: L.banco.rpc, origens: [ORIGEM] });   // sem `cadastro`
  const t = sessoes.entrar("func01", "Ana");
  assert.equal((await sem({ metodo: "GET", url: "/estudio/v1/pedidos", cabecalhos: { origin: ORIGEM, authorization: "Bearer " + t } })).status, 503);
  // gravação "por fora" (SQL direto, sem passkey) para a func06 no projeto teste
  const { execSync } = await import("node:child_process");
  const psql = (q) => execSync(`${process.env.D4_PSQL} -d ${process.env.D8_DB || "d8lab"} -At -q -v ON_ERROR_STOP=1 -f -`, { input: q, encoding: "utf8" });
  psql(`insert into estudio_joana.acessos (projeto, pessoa, papel, autorizado_por, corpo, assinatura)
    values ('teste', '${U("func06")}', 'leitura', 'renato.couto', 'ESTUDIO-CADASTRO/1 acesso teste ${U("func06")} leitura ${new Date().toISOString()}',
    '{"credencial":"x","autenticador":"eA","cliente":"eA","assinatura":"eA"}'::jsonb);`);
  const f6 = L.aba("func06"), f1 = L.aba("func01");
  const r6 = await f6.cliente.meusPedidos(); assert.equal(r6.ok, false); assert.equal(r6.status, 403, JSON.stringify(r6));
  assert.ok((await f1.cliente.meusPedidos()).ok, "outra pessoa não pode ser afetada");
  psql(`delete from estudio_joana.acessos where projeto = 'teste' and pessoa = '${U("func06")}';`);
});

test("C16 [passo 5 do D4] entrada da função estudio-joana (NÃO implantada) com um Supabase SIMULADO: fumaça 200/403/503, CORS só do Estúdio, Storage por dono, Motor inexistente", async () => {
  const { criarServico } = await import("../implantacao/estudio-joana/servico.mjs");
  // Supabase simulado: auth.getUser → logins fictícios; operadores → só "renato"; rpc → o banco v4 descartável; storage → memória
  const LOG = { "tok-renato-000000000000": ["renato", "renato.ficticio@laboratorio.invalid"], "tok-func01-000000000000": ["func01", "ana.ficticia@laboratorio.invalid"] };
  const OPER = new Set(["renato.ficticio@laboratorio.invalid"]), ST = new Map(), chamadasRpc = [];
  const sb = {
    auth: { getUser: async (t) => (LOG[t] ? { data: { user: { id: U(LOG[t][0]), email: LOG[t][1], user_metadata: {} } }, error: null } : { data: { user: null }, error: { message: "jwt" } }) },
    from: (tab) => { assert.equal(tab, "operadores"); const f = {}; const q = { select: () => q, eq: (k, v) => ((f[k] = v), q), maybeSingle: async () => ({ data: f.ativo === true && OPER.has(f.email) ? { email: f.email } : null, error: null }) }; return q; },
    rpc: async (nome, a) => { assert.equal(nome, "estudio_joana"); chamadasRpc.push(a.op); return { data: await L.banco.rpc(a.op, a.p), error: null }; },
    storage: { from: (b) => { assert.equal(b, "estudio-joana"); return {
      upload: async (c, bytes, o) => (ST.has(c) ? { error: { message: "The resource already exists" } } : (ST.set(c, { b: Uint8Array.from(bytes), tipo: o.contentType }), { error: null })),
      list: async (dir, o) => ({ data: [...ST.entries()].filter(([c]) => c.startsWith(dir + "/") && c.slice(dir.length + 1) === o.search).map(([c, v]) => ({ name: c.slice(dir.length + 1), metadata: { size: v.b.length } })), error: null }),
      download: async (c) => (ST.has(c) ? { data: new Blob([ST.get(c).b]), error: null } : { data: null, error: { message: "not found" } }) }; } },
  };
  const OR = "https://rf-sistemas.github.io", FN = "https://hml.supabase.invalid/functions/v1/estudio-joana";
  const servir = criarServico({ sb, rota: D4.rotaEstudioJoana, criarConferenciaCadastro: D4.criarConferenciaCadastro, chave: Pessoas.CHAVE_LABORATORIO });
  const pedir = (s, tok, cam = "/estudio/v1/pedidos", o = {}) => s(new Request(FN + cam, { method: o.method || "GET", headers: { origin: OR, ...(tok ? { authorization: "Bearer " + tok } : {}), ...(o.body ? { "content-type": "application/json" } : {}), ...(o.h || {}) }, body: o.body }));
  // fumaça do passo 5: Renato 200; outro login 403; sem `cadastro` 503
  const r200 = await pedir(servir, "tok-renato-000000000000"); assert.equal(r200.status, 200, await r200.clone().text());
  assert.equal(r200.headers.get("access-control-allow-origin"), OR); assert.equal(r200.headers.get("cache-control"), "no-store");
  assert.equal((await pedir(servir, "tok-func01-000000000000")).status, 403);                          // login válido, mas não é operador
  assert.equal((await pedir(servir, "tok-falso-0000000000000")).status, 401);
  const semCad = criarServico({ sb, rota: D4.rotaEstudioJoana, criarConferenciaCadastro: D4.criarConferenciaCadastro, semCadastro: true });
  assert.equal((await pedir(semCad, "tok-renato-000000000000")).status, 503);
  // a conferência PADRÃO (chave real do Renato, sem `chave`) recusa o cadastro fictício do laboratório: 403
  const real = criarServico({ sb, rota: D4.rotaEstudioJoana, criarConferenciaCadastro: D4.criarConferenciaCadastro });
  assert.equal((await pedir(real, "tok-renato-000000000000")).status, 403);
  // CORS: preflight só para a origem do Estúdio; outra origem 403 e sem allow-origin
  const pre = await servir(new Request(FN + "/estudio/v1/pedidos", { method: "OPTIONS", headers: { origin: OR } }));
  assert.equal(pre.status, 204); assert.match(pre.headers.get("access-control-allow-methods"), /POST/);
  const preX = await servir(new Request(FN + "/estudio/v1/pedidos", { method: "OPTIONS", headers: { origin: "https://outra.invalid" } }));
  assert.equal(preX.status, 403); assert.equal(preX.headers.get("access-control-allow-origin"), null);
  assert.equal((await pedir(servir, "tok-renato-000000000000", "/estudio/v1/pedidos", { h: { origin: "https://outra.invalid" } })).status, 403);
  assert.equal((await pedir(servir, "tok-renato-000000000000", "/estudio-motor", { method: "POST", body: "{}" })).status, 404);   // o Motor não existe aqui
  // anexo vai ao Storage por dono e o pedido que o cita é aceito; o mesmo anexo de novo não duplica
  const png = PNG("passo5");
  const an = await pedir(servir, "tok-renato-000000000000", "/estudio/v1/anexos", { method: "POST", body: JSON.stringify({ projeto: "teste", nome: "print.png", tipo: "image/png", dados: png.toString("base64") }) });
  const ja = await an.json(); assert.equal(an.status, 201, JSON.stringify(ja));
  assert.ok(ST.has(`teste/${U("renato")}/${ja.anexo.sha256}`)); assert.deepEqual([...ST.get(`teste/${U("renato")}/${ja.anexo.sha256}`).b], [...png]);
  assert.equal((await pedir(servir, "tok-renato-000000000000", "/estudio/v1/anexos", { method: "POST", body: JSON.stringify({ projeto: "teste", nome: "print.png", tipo: "image/png", dados: png.toString("base64") }) })).status, 201);
  assert.equal(ST.size, 1);
  const p = await pedir(servir, "tok-renato-000000000000", "/estudio/v1/pedidos", { method: "POST", body: JSON.stringify({ projeto: "teste", texto: "1º teste real (simulado): pedido do Renato com print.", pedido_id: "ped-" + Buffer.from(aleatorio(12)).toString("hex"), anexos: [ja.anexo] }) });
  const jp = await p.json(); assert.ok(p.status < 300, JSON.stringify(jp)); assert.match(jp.protocolo, /^DEM-\d{8}-[A-Z0-9]{8}$/);
  assert.ok(!chamadasRpc.some((op) => /motor/i.test(op)), "nenhuma operação do Motor: " + chamadasRpc.join(","));
});
