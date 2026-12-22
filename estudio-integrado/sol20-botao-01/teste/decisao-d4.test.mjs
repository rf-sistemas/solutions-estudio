// D8 · ordem de 22/12 (13:21Z): decisão segura pelo contrato DECISAO-MAESTRO/1 do D4 @825bd24, com a tela CONGELADA do D7 @83f6ccd.
// Piloto oficial (Consultar #6B7280 → #1D4ED8, 40 → 48 px) do pedido ao registro, e o que a camada do D8 garante: CA-1, CA-3, CA-4,
// CA-6, CA-7, CA-8, CA-9 e CA-10 (parecer D3 9b43b2c), itens 4 (alteração posterior derruba), 5 (recuperação) e 6 (autorização ≠ publicação).
// Laboratório: Central do D4 real em Postgres descartável (bin/central-d4.sh), GitHub = git local, passkey e sessão FICTÍCIAS. Sem HML.
// Uso: bash estudio-integrado/sol20-botao-01/bin/central-d4.sh node --test --test-concurrency=1 estudio-integrado/sol20-botao-01/teste/decisao-d4.test.mjs
import { test, before, after } from "node:test";
import assert from "node:assert/strict";
import { readFileSync, writeFileSync, appendFileSync, mkdirSync, mkdtempSync, utimesSync, existsSync, copyFileSync } from "node:fs";
import { join } from "node:path";
import { createHash } from "node:crypto";
import { spawnSync } from "node:child_process";
import { montarLaboratorio, fecharNavegador } from "../laboratorio.mjs";
import { criarAdaptadorMaestro, telaDoCommit, conferirNoServidor } from "../adaptador-previa/adaptador-maestro.mjs";
import { iniciarServidor } from "../adaptador-previa/servidor-lab.mjs";
import { carregarMaestro } from "../../canal-d4/integracao-maestro/maestro-alheio.mjs";
import { git } from "../portas/git-lab.mjs";

const PILOTO = "Joana, alterar o botão Consultar de cinza #6B7280 para azul #1D4ED8 e aumentar sua altura de 40 para 48 px. O campo ao lado continua com 40 px; preservar o texto e os demais elementos.";
const FOTOS = process.env.FOTOS, SAIDA = process.env.SOL20_SAIDA, evid = {};
const sha = (t) => createHash("sha256").update(t).digest("hex");
let M, nav; const abertos = [];
before(async () => { M = await carregarMaestro(); const { chromium } = await import(process.env.PLAYWRIGHT || "/opt/node-tools/node_modules/playwright/index.mjs"); nav = await chromium.launch(); if (FOTOS) mkdirSync(FOTOS, { recursive: true }); });
after(async () => { for (const S of abertos) await S.fechar().catch(() => {}); await nav?.close(); await fecharNavegador(); if (SAIDA) writeFileSync(join(SAIDA, "evidencias-decisao-d4.json"), JSON.stringify(evid, null, 1) + "\n"); });

/** piloto oficial até a prévia, com a decisão pela Central do D4; servidor da tela do D7 no modo de decisão */
async function piloto({ falhas = {}, texto = PILOTO } = {}) {
  const L = await montarLaboratorio({ falhas, decisao: "d4" }), f = L.fluxo();
  const { pedido } = await f.solicitar({ texto, chave: "SOL20-BOTAO-01" }); await f.ciclo();
  const fluxoDir = join(L.dir, "estado"), ad = criarAdaptadorMaestro({ fluxoDir, lab: L.lab, M, fluxo: f, d4: L.d4 }), S = await iniciarServidor({ adaptador: ad, decisoes: { fluxo: f, d4: L.d4 } }); abertos.push(S);
  return { L, f, dm: "DM-" + pedido.codigo, fluxoDir, ad, S };
}
async function abrir(S, demanda) {
  const ctx = await nav.newContext({ viewport: { width: 1366, height: 900 }, locale: "pt-BR", timezoneId: "America/Bahia" }), p = await ctx.newPage(), base = new URL(S.base).origin;
  p.erros = []; p.fora = [];
  p.on("pageerror", (e) => p.erros.push(e.message)); p.on("request", (q) => { const u = q.url(); if (!u.startsWith(base) && !/^(data|about|blob):/.test(u)) p.fora.push(u); });
  await p.goto(S.pagina(demanda, { decidir: true })); await p.waitForSelector("html[data-pronto]"); await pronta(p); return p;
}
const pronta = (p) => p.waitForFunction(() => (document.getElementById("vazioTxt")?.textContent || "").trim() || (document.getElementById("mudancas")?.textContent || "").trim(), null, { timeout: 20000 });
const fechar = async (p) => { assert.deepEqual(p.erros, [], "erros na página"); assert.deepEqual(p.fora, [], "pedido para fora do laboratório"); await p.context().close(); };
const foto = (p, n) => FOTOS && p.screenshot({ path: join(FOTOS, n + ".png"), fullPage: true });
const passos = async (p) => (await p.textContent("#passos")).replace(/\s+/g, "");
const recusada = async (p) => ((await p.isVisible("#vazio")) ? (await p.textContent("#vazioTxt")).trim() : "");
/** a tela do D7 não relê sozinha depois do envio: espera a confirmação do envio (ou o erro) e toca em Atualizar */
async function decidiu(p, S, n) {
  await p.waitForFunction((n) => (document.getElementById("erro")?.textContent || "").trim() || +(document.documentElement.dataset.d8Enviadas || 0) >= n, n, { timeout: 20000 }).catch(() => {});
  const erro = (await p.textContent("#erro")).trim(); assert.equal(erro, "", "a tela recusou: " + erro + " / " + (await p.getAttribute("html", "data-d8-recusa"))); assert.equal(S.enviadas.length, n, "o envio não chegou ao servidor"); await atualizar(p);
}
const atualizar = async (p) => { const n = await p.evaluate(() => window.__lidas = (window.__lidas || 0) + 1); await p.evaluate((n) => { const f = window.fetch; window.fetch = async (...a) => { const r = await f(...a); if (String(a[0]).includes("/maestro/leitura")) window.__lida = n; return r; }; }, n);
  await p.click("#btAtualizar"); await p.waitForFunction((n) => window.__lida === n, n, { timeout: 20000 }); await p.waitForTimeout(800); await pronta(p); };

test("D-01 piloto oficial pela tela congelada do D7: o Renato aprova; a Central do D4 relê e registra commit, prévia e parecer; o sha256 da tela é o mesmo nos dois lados", async () => {
  const x = await piloto(), p = await abrir(x.S, x.dm);
  assert.match((await p.textContent("#mudancas")).replace(/\s+/g, ""), /CordefundoBotãoConsultar#6B7280#1D4ED8Pedida/);
  assert.match((await p.textContent("#mudancas")).replace(/\s+/g, ""), /AlturaBotãoConsultar40px48pxPedida/);
  assert.equal(await p.isEnabled("#btAprovar"), true, "o botão Aprovar não ficou disponível"); await foto(p, "31-d4-aguardando-renato");
  await p.click("#btAprovar"); await decidiu(p, x.S, 1); assert.equal(await p.textContent("#btAprovar"), "Aprovada");
  assert.match(await passos(p), /SuaaprovaçãoAprovada/); await foto(p, "32-d4-aprovada");
  const l = await x.ad.ler(x.dm), linhas = await x.L.d4.linhas(), ap = linhas.find((y) => y.motivo === "aprovacao");
  assert.equal(ap.decisao, "aprovada"); assert.equal(ap.commit, l.propostas.at(-1).commit); assert.equal(ap.vigente, true); assert.equal(ap.previa_sha256, l.propostas.at(-1).sha256, "a Central gravou outra prévia");
  const minha = telaDoCommit(x.L.lab, ap.commit); assert.equal(sha(minha), ap.previa_sha256, "sha256 do D8 ≠ sha256 da Central"); assert.match(minha, /\n\n<\/style>/, "a quebra de linha final do CSS foi cortada");
  const s = x.f.situacao(); assert.equal(s.decisoes.length, 1); assert.equal(s.decisoes[0].prova.id, ap.id); assert.equal(x.S.enviadas.length, 1);
  // CA-10: rejeitar depois de aprovar a MESMA versão é recusado (não ficam as duas valendo); a Central continua com 1 decisão
  const a2 = await x.f.apresentar(x.dm), rj = await x.f.decidir({ demanda: x.dm, tipo: "rejeitar", previa: a2.previa, chave: "d01-rejeitar-1" });
  assert.equal(rj.ok, false, "rejeição aceita junto com a aprovação"); assert.match(rj.motivo, /já existe decisão \(aprovar\)/); assert.equal((await x.L.d4.linhas()).length, 1);
  await x.f.ciclo(); assert.equal(x.f.situacao().pedidos[0].situacao, "encerrado");
  evid["D-01"] = { registro: { id: ap.id, commit: ap.commit, previa_sha256: ap.previa_sha256, conteudo_sha256: ap.conteudo_sha256 }, tela_d8_sha256: sha(minha), ca10: rj.motivo };
  await fechar(p);
});

test("D-02 item 6: autorização registrada NÃO é publicação — a Central guarda 'publicada', o D8 e a tela mostram 'autorizada'; nada é publicado até o passo separado", async () => {
  const x = await piloto(); let p = await abrir(x.S, x.dm);
  await p.click("#btAprovar"); await decidiu(p, x.S, 1); assert.equal(await p.textContent("#btAprovar"), "Aprovada");
  await x.f.ciclo(); assert.equal((await x.f.publicar(x.dm)).ok, false, "publicou só com a aprovação");
  await atualizar(p); assert.equal(await p.isVisible("#fAutorizar"), true, "a tela não ofereceu a autorização");
  await p.check("#auConf"); await p.$eval("#fAutorizar", (f) => f.requestSubmit()); await decidiu(p, x.S, 2);
  assert.match(await passos(p), /AutorizaçãoparapublicarAutorizada/); assert.equal(await p.isEnabled("#btPublicar"), false, "a tela ofereceu publicar"); await foto(p, "33-d4-autorizada-nao-publicada");
  const l = await x.ad.ler(x.dm), reg = (await x.L.d4.linhas()).find((y) => y.motivo === "publicacao");
  assert.equal(reg.decisao, "publicada", "na Central do D4 o nome é 'publicada'"); assert.equal(l.autorizacao.resultado, "autorizada"); assert.equal(l.autorizacao.commit, l.propostas.at(-1).commit);
  const s = x.f.situacao(), d = s.decisoes.find((y) => y.tipo === "autorizar_publicacao");
  assert.equal(d.central, "autorizada"); assert.equal(s.publicacoes.length, 0, "autorização virou publicação"); assert.notEqual(s.pedidos[0].situacao, "publicado");
  assert.ok(Object.values(s.avisos).some((a) => /AUTORIZADA.*não é a publicação/.test(a.texto)));
  const main = git(x.L.lab.dir, ["--git-dir", x.L.lab.bare("laboratorio/app-ficticio"), "rev-parse", "main"]);
  const pub = await x.f.publicar(x.dm); assert.equal(pub.ok, true, pub.motivo); assert.equal(pub.publicacao.simulada, true);
  assert.equal((await x.f.publicar(x.dm)).repetida, true); assert.equal(x.f.situacao().publicacoes.length, 1);
  // desde a ordem de 15:03Z a publicação do laboratório junta o commit ao main do git LOCAL (junção simulada) e a Central do D4 comprova
  assert.notEqual(git(x.L.lab.dir, ["--git-dir", x.L.lab.bare("laboratorio/app-ficticio"), "rev-parse", "main"]), main); assert.equal(pub.estado.estado, "disponivel_no_site", JSON.stringify(pub.estado));
  evid["D-02"] = { central: reg.decisao, d8: d.central, tela: l.autorizacao.resultado, publicacoes_antes: 0, publicacao_simulada: pub.publicacao };
  await fechar(p);
});

test("D-03 item 4: código, prévia ou parecer alterados derrubam a aprovação ou impedem a decisão (CA-1, CA-3)", async () => {
  const r = {};
  // (a) commit novo DEPOIS da aprovação e do encerramento: a Central invalida na conferência; o D8 marca, avisa e não publica
  { const x = await piloto(), a = await x.f.apresentar(x.dm); assert.ok((await x.f.decidir({ demanda: x.dm, tipo: "aprovar", previa: a.previa, chave: "d03-aprovar-1" })).ok); await x.f.ciclo();
    const b = await x.f.apresentar(x.dm); assert.ok((await x.f.decidir({ demanda: x.dm, tipo: "autorizar_publicacao", previa: b.previa, chave: "d03-autorizar-1" })).ok);
    const { s } = { s: JSON.parse(readFileSync(join(x.fluxoDir, "fluxo.json"), "utf8")) }, e = JSON.parse(s.maestro).estado.demandas.find((d) => d.id === x.dm).entregas.at(-1);
    const w = mkdtempSync(join(x.L.dir, "mexe-")); git(w, ["clone", "-q", "-b", e.ramo, x.L.lab.bare(e.repo), "."]); appendFileSync(join(w, "estilo.css"), "\n.bt-limpar { display: none; }\n"); git(w, ["commit", "-qam", "mudança posterior"], "desenvolvedor-7"); git(w, ["push", "-q", "origin", "HEAD:" + e.ramo]);
    await x.f.ciclo(); const st = x.f.situacao(), tsk = JSON.parse(JSON.parse(readFileSync(join(x.fluxoDir, "fluxo.json"), "utf8")).maestro).estado.demandas.find((d) => d.id === x.dm).tarefa;
    const ap = await x.L.d4.conferir({ tarefa: tsk });   // a Central do D4 calcula na conferência (não regrava a linha): vigente false
    assert.equal(ap.vigente, false); assert.match(ap.motivo, /o código mudou/); assert.ok(st.decisoes.every((d) => d.invalidada), "decisão continua valendo no D8"); assert.equal(st.pedidos[0].situacao, "aprovacao_invalidada");
    const pub = await x.f.publicar(x.dm); assert.equal(pub.ok, false); r.commit_novo = { central: ap.motivo, d8: st.decisoes.map((d) => d.invalidada), publicar: pub.motivo };
    const p = await abrir(x.S, x.dm); r.commit_novo.tela = await recusada(p); assert.match(r.commit_novo.tela, /não é a ponta/); await foto(p, "34-d4-codigo-mudou-depois"); await fechar(p); }
  // (b) prévia guardada alterada antes da decisão; (c) parecer registrado alterado; (d) arquivo do parecer alterado no repositório
  for (const [caso, mexer] of Object.entries({
    previa_guardada: (x, s) => { const d = s.previas[x.dm].dir; copyFileSync(join(d, "antes.png"), join(d, "depois.png")); },
    parecer_registrado: (x) => { const f = join(x.fluxoDir, "central.json"), j = JSON.parse(readFileSync(f, "utf8")), dm = JSON.parse(JSON.parse(readFileSync(join(x.fluxoDir, "fluxo.json"), "utf8")).maestro).estado.demandas.find((d) => d.id === x.dm);
      const a = j.ordens.find((o) => o.codigo === dm.aprovacao.ordem).atividade.findLast((y) => y.fase === "conclusao"); a.detalhe = a.detalhe.replace("APROVADO", "CORRIGIR"); writeFileSync(f, JSON.stringify(j)); },
    // o arquivo fica preso ao commit do parecer (git não deixa trocar os bytes); o que dá para fazer é sumir com ele: reescrever o histórico e limpar
    arquivo_do_parecer: (x) => { const bare = x.L.lab.bare("laboratorio/pareceres"), w = mkdtempSync(join(x.L.dir, "par-")); git(w, ["clone", "-q", bare, "."]);
      git(w, ["reset", "-q", "--hard", "HEAD~1"]); git(w, ["push", "-qf", "origin", "HEAD:main"]); spawnSync("git", ["--git-dir", bare, "reflog", "expire", "--expire=now", "--all"]); spawnSync("git", ["--git-dir", bare, "gc", "-q", "--prune=now"]); },
  })) {
    const x = await piloto(), a = await x.f.apresentar(x.dm), s = JSON.parse(readFileSync(join(x.fluxoDir, "fluxo.json"), "utf8")); mexer(x, s);
    const d = await x.f.decidir({ demanda: x.dm, tipo: "aprovar", previa: a.previa, chave: "d03-" + caso.slice(0, 12) });
    assert.equal(d.ok, false, caso + " aprovou"); assert.equal((await x.L.d4.linhas()).length, 0, caso + ": a Central registrou"); r[caso] = d.motivo;
  }
  assert.match(r.previa_guardada, /prévia guardada foi alterada/); assert.match(r.parecer_registrado, /parecer registrado/); assert.match(r.arquivo_do_parecer, /arquivo do parecer/);
  evid["D-03"] = r;
});

test("D-04 item 5: queda entre a gravação na Central e o registro no D8 — o clique repetido não cria outra, e o ciclo recupera a decisão perdida", async () => {
  // (a) clicar de novo depois da queda: a Central responde "repetida", 1 decisão só
  { const x = await piloto(), a = await x.f.apresentar(x.dm), caiu = x.L.fluxo({ interromperEm: "apos_decisao_pts" });
    await assert.rejects(caiu.decidir({ demanda: x.dm, tipo: "aprovar", previa: a.previa, chave: "d04-clique-01" }), /INTERRUPÇÃO SIMULADA/);
    assert.equal(x.f.situacao().decisoes.length, 0); assert.equal((await x.L.d4.linhas()).length, 1, "a Central não gravou (o cenário não aconteceu)");
    const r = await x.f.decidir({ demanda: x.dm, tipo: "aprovar", previa: a.previa, chave: "d04-clique-01" }); assert.equal(r.ok, true, r.motivo);
    await x.f.ciclo(); assert.equal(x.f.situacao().decisoes.length, 1); assert.equal((await x.L.d4.linhas()).length, 1); assert.equal(x.f.situacao().pedidos[0].situacao, "encerrado"); }
  // (b) ninguém clica de novo: o próximo ciclo encontra a decisão na Central e a recupera (não decide de novo, não perde)
  { const x = await piloto(), a = await x.f.apresentar(x.dm), caiu = x.L.fluxo({ interromperEm: "apos_decisao_pts" });
    await assert.rejects(caiu.decidir({ demanda: x.dm, tipo: "aprovar", previa: a.previa, chave: "d04-clique-02" }), /INTERRUPÇÃO/);
    await x.f.ciclo(); const s = x.f.situacao(); assert.equal(s.decisoes.length, 1); assert.equal(s.decisoes[0].recuperada, true); assert.equal(s.pedidos[0].situacao, "encerrado");
    assert.ok(s.eventos.some((e) => e.tipo === "decisao_recuperada")); evid["D-04"] = { recuperada: s.decisoes[0].prova, registros: (await x.L.d4.linhas()).length }; }
});

test("D-05 mensagens: CA-9 mesma identificação com texto diferente vira conflito guardado e avisado; CA-8 o mesmo pedido com outra identificação, depois de 10 min e aberto, pergunta antes", async () => {
  const L = await montarLaboratorio({ decisao: "d4" }); let min = 0; const f = L.fluxo({ relogio: () => new Date(Date.now() + min * 60e3) });
  const a = await f.solicitar({ texto: PILOTO, chave: "msg-1" }); assert.equal(a.novo, true);
  const b = await f.solicitar({ texto: PILOTO.replace("48", "44"), chave: "msg-1" }); assert.equal(b.conflito, true); assert.equal(b.novo, false);
  let s = f.situacao(); assert.equal(s.conflitos.length, 1); assert.match(s.conflitos[0].texto, /44 px/); assert.ok(Object.values(s.avisos).some((v) => v.para === "joana" && /mesma identificação/.test(v.texto)));
  assert.equal((await f.solicitar({ texto: PILOTO, chave: "msg-1" })).novo, false, "repetição exata não é conflito");
  min = 15; const c = await f.solicitar({ texto: PILOTO, chave: "msg-2" }); assert.equal(c.pergunta, true); assert.equal(c.novo, false);
  await f.ciclo(); s = f.situacao(); assert.equal(s.ordens.filter((o) => o.tipo === "executar").length, 1, "2ª ordem para o mesmo pedido");
  assert.ok(Object.values(s.avisos).some((v) => v.para === "renato" && /É um pedido novo/.test(v.texto)));
  const d = await f.solicitar({ texto: PILOTO, chave: "msg-2", confirmarNovo: true }); assert.equal(d.novo, true, "confirmado pelo Renato, abre outro");
  evid["D-05"] = { conflito: s.conflitos[0], pergunta: Object.values(s.avisos).find((v) => /É um pedido novo/.test(v.texto)).texto };
});

test("D-06 CA-6 e CA-7: trava de processo VIVO não é tomada mesmo velha; de processo morto é; index.lock deixado por processo morto não trava o trabalho", async () => {
  const L = await montarLaboratorio({ decisao: "d4" }), est = join(L.dir, "estado"), trava = join(est, "fluxo.lock");
  // trava de um processo vivo (este), parada há 3 min: o 2º ciclo não entra
  writeFileSync(trava, JSON.stringify({ pid: process.pid, host: (await import("node:os")).hostname(), ficha: "outra", desde: "2026-12-22T00:00:00Z" })); const t = new Date(Date.now() - 180e3); utimesSync(trava, t, t);
  assert.equal((await L.fluxo().ciclo()).ocupado, true, "entrou com o dono vivo");
  // dono morto: a trava é solta e o ciclo anda
  const morto = spawnSync(process.execPath, ["-e", "console.log(process.pid)"]).stdout.toString().trim();
  writeFileSync(trava, JSON.stringify({ pid: +morto, host: (await import("node:os")).hostname(), ficha: "morta" }));
  await L.fluxo().solicitar({ texto: PILOTO, chave: "msg-1" });
  // CA-7: pastas antigas com index.lock (de um git morto) não atrapalham: cada tentativa usa pasta nova
  for (const [pasta, repo] of [["desenvolvedor-7", "laboratorio/app-ficticio"], ["pareceres-desenvolvedor-3", "laboratorio/pareceres"]]) { const w = join(L.dir, "git/trabalho", pasta); mkdirSync(w, { recursive: true }); git(w, ["clone", "-q", L.lab.bare(repo), "."]); writeFileSync(join(w, ".git/index.lock"), ""); }
  const r = await L.fluxo().ciclo(); assert.equal(r.ocupado, undefined); assert.ok(Object.keys(r.previas).length, "não chegou à prévia");
  assert.equal(existsSync(trava), false, "a trava ficou para trás");
  evid["D-06"] = { previa: Object.values(r.previas)[0].commit };
});

test("D-07 CA-4: o servidor não confia na leitura recebida — relê pelo código; leitura forjada (commit não auditado, 'antes' trocado, parecer apagado) ou vencida é recusada", async () => {
  const x = await piloto(), boa = await x.ad.ler(x.dm); assert.equal((await conferirNoServidor(boa, { lab: x.L.lab })).demanda.codigo, x.dm);
  const casos = {
    antes_trocado: (l) => { const p = l.propostas.at(-1); Object.assign(l.anterior, { commit: p.commit, html: p.html, sha256: p.sha256 }); },
    sem_parecer: (l) => { l.parecer = null; },
    pedido_trocado: (l) => { l.pedido.push({ seletor: "#btLimpar", nome: "Botão Limpar", propriedade: "height" }); },
    vencida: (l) => { l.lido_em = new Date(Date.now() - 11 * 60e3).toISOString(); },
  }, msgs = {};
  for (const [n, f] of Object.entries(casos)) { const l = structuredClone(boa); f(l); msgs[n] = await conferirNoServidor(l, { lab: x.L.lab }).then(() => "ACEITA", (e) => e.message); assert.notEqual(msgs[n], "ACEITA", n); }
  for (const n of ["antes_trocado", "sem_parecer", "pedido_trocado"]) assert.match(msgs[n], /não é a que o servidor relê agora/, n + ": quem recusou não foi a releitura do servidor");
  assert.match(msgs.vencida, /vencida/);
  evid["D-07"] = msgs;
});
