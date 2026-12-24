// Despertar automático do D3 — o código REAL do disparo (central.ts + travas do D4, 916b55f) e o SQL real, num banco descartável.
// Simulados: GitHub (chaves), o /fire (nenhum pedido sai da máquina) e a rotina do D3. Chaves geradas na hora. O banco é chamado como service_role.
import { test, after } from "node:test";
import assert from "node:assert/strict";
import { execFile, execFileSync } from "node:child_process";
import { createHash, generateKeyPairSync, randomBytes, sign, verify, createPublicKey } from "node:crypto";
import { promisify } from "node:util";
const { FONTE, PSQL, DELTA } = process.env, [cmd, ...arg] = PSQL.split(" ");
const D3 = "desenvolvedor-3", TSK = "TSK-20261213-DEV102", S = globalThis.crypto.subtle, te = new TextEncoder();
const u = (b) => Buffer.from(b).toString("base64url"), h = (b) => createHash("sha256").update(b).digest();

// ---- ambiente da função Edge
const URL_D3 = "https://api.anthropic.com/v1/claude_code/routines/trig_laboratorio/fire", TOKEN = "token-de-laboratorio";
const segredos = { CENTRAL_FIRE_URL_DESENVOLVEDOR_3: URL_D3, CENTRAL_FIRE_TOKEN_DESENVOLVEDOR_3: TOKEN, CENTRAL_FIRE_URL_DEV1_CLAUDE: URL_D3.replace("laboratorio", "d1"), CENTRAL_FIRE_TOKEN_DEV1_CLAUDE: "token-d1" };
globalThis.Deno = { env: { get: (k) => segredos[k] } };
let disparos = [], resposta = () => new Response('{"type":"routine_fire"}', { status: 200 }), arquivos = {};
globalThis.fetch = async (url, o = {}) => {
  url = String(url);
  if (url === URL_D3 || url === segredos.CENTRAL_FIRE_URL_DEV1_CLAUDE) { disparos.push({ corpo: JSON.parse(o.body), headers: o.headers }); return resposta(); }
  for (const [f, v] of Object.entries(arquivos)) if (url.endsWith("/custodia/" + f)) return new Response(JSON.stringify(v), { status: 200 });
  throw new Error("rede proibida no laboratório: " + url);
};
const C = await import(FONTE + "/supabase/functions/pts-hml/central.ts"), CU = await import(FONTE + "/supabase/functions/pts-hml/custodia.ts");
const { centralComTravas } = await import(FONTE + "/autonomia-d4/mcp/central-fila.ts"), K = C.K;

// ---- passkey de teste (faz o papel da do Renato), chave da Joana e chave do D3
const pk = await S.generateKey({ name: "ECDSA", namedCurve: "P-256" }, true, ["sign", "verify"]);
const spki = u(await S.exportKey("spki", pk.publicKey)), rp = "rf-sistemas.github.io", origem = "https://" + rp, credencial = "cred-lab";
const der = (raw) => { const i = (v) => { let k = 0; while (k < v.length - 1 && !v[k]) k++; v = v.subarray(k); if (v[0] & 128) v = Buffer.concat([Buffer.of(0), v]); return Buffer.concat([Buffer.of(2, v.length), v]); };
  const c = Buffer.concat([i(raw.subarray(0, 32)), i(raw.subarray(32))]); return Buffer.concat([Buffer.of(48, c.length), c]); };
async function passkey(corpo) {
  const cliente = Buffer.from(JSON.stringify({ type: "webauthn.get", challenge: u(h(corpo)), origin: origem })), aut = Buffer.concat([h(rp), Buffer.of(5, 0, 0, 0, 0)]);
  return { credencial, autenticador: u(aut), cliente: u(cliente), assinatura: u(der(Buffer.from(await S.sign({ name: "ECDSA", hash: "SHA-256" }, pk.privateKey, Buffer.concat([aut, h(cliente)]))))) };
}
const jo = generateKeyPairSync("ed25519"), joPem = jo.privateKey.export({ type: "pkcs8", format: "pem" }), d3 = generateKeyPairSync("ed25519");
const impressao = await CU.impressaoDe(spki);
arquivos["renato-passkey.json"] = { v: 1, alg: -7, humano: "renato.couto", credencial, spki, rp, origem, impressao, posse: await passkey(CU.corpoPosse({ impressao, humano: "renato.couto" })) };
const deleg = { versao: "PTS-CHAVES/1", chaves: [{ emissor: "joana", chave_id: "j1", tipo: "agente", publica_b64url: jo.publicKey.export({ format: "jwk" }).x, valida_ate: "2099-01-01T00:00:00Z" }],
  delegacoes: { joana: { classes: ["hml_baixo_risco", "reabrir", "cancelar"], validade_max_horas: 48, para: ["dev1-claude", D3], tipos: ["executar", "auditar", "informar", "parar"], tipos_por_agente: { [D3]: ["auditar", "informar", "parar"] } } } };
arquivos["chaves-ordens.json"] = { ...deleg, autorizacao: await passkey(K.corpoAutorizacao(deleg)) };

// ---- banco
const exec = promisify(execFile), bancos = [];
const novo = async ({ ligado = true, janela = { [D3]: 1 }, escopo = [TSK], molde = process.env.MOLDE || "molde" } = {}) => {
  const db = "t" + randomBytes(5).toString("hex"); bancos.push(db);
  execFileSync(cmd, [...arg, "-q", "-c", `create database ${db} template ${molde}`]);
  const args = (q, papel) => [...arg, "-d", db, "-At", "-q", "-v", "ON_ERROR_STOP=1", "-c", (papel ? `set role ${papel}; ` : "") + q];
  const run = (q) => execFileSync(cmd, args(q), { encoding: "utf8", stdio: ["ignore", "pipe", "pipe"] }).trim();
  const rpc = (fn) => async (op, p = {}) => { try { return JSON.parse((await exec(cmd, args(`select public.${fn}('${op}', $j$${JSON.stringify(p)}$j$::jsonb)`, "service_role"))).stdout); }
    catch (e) { throw new Error((/ERROR:\s+(.*)/.exec(e.stderr) || [, e.message])[1]); } };
  const arq = (f) => execFileSync(cmd, [...arg, "-d", db, "-q", "-v", "ON_ERROR_STOP=1", "-f", `${DELTA}/${f}`], { encoding: "utf8", stdio: ["ignore", "pipe", "pipe"] });
  const b = { db, run, arq, central: rpc("pts_central"), d4: rpc("pts_central_d4"), v57: rpc("pts_central_v57"), jan: rpc("pts_central_janela"), pd3: rpc("pts_d3") };
  // a chave Ed25519 ativa do D3 (a Edge confere o documento com a passkey; aqui entra direto)
  run(`insert into pts_hml.d3_documentos (emissor, seq, acao, chave_id, impressao_sha256, publica_spki_b64url, hash, registros_n, registros_hash, documento, documento_sha256)
    values ('d3-hml', 1, 'registrar', 'd3lab', '${"a".repeat(64)}', '${u(d3.publicKey.export({ type: "spki", format: "der" }))}', '${"b".repeat(64)}', 0, '${"0".repeat(64)}', 'lab', '${"c".repeat(64)}')`);
  if (ligado) arq("d3_despertar_ligar.sql");
  if (janela) { const r = await abrir(b, janela, escopo); assert.equal(r.status, 201, JSON.stringify(r)); }
  return b;
};
after(() => { for (const d of bancos) execFileSync(cmd, [...arg, "-q", "-c", `drop database if exists ${d} with (force)`]); });
const iso = (ms) => new Date(ms).toISOString().replace(/\.\d+Z$/, "Z");
const abrir = async (b, ag, escopo) => { const ord = { ordem_id: K.novoIdOrdem() };
  return b.jan("abrir", { versao: "JANELA/2", ord, assinatura: {}, humano: "renato.couto", agentes: ag, escopo, teto24: Object.fromEntries(Object.keys(ag).map((a) => [a, a === D3 ? 6 : 12])), fim: iso(Date.now() + 4 * 3600e3) }); };
const ligarEdge = (b) => C.ligarJanela(b.jan);          // como fazem a pts-hml e o MCP
const nac = (b) => Number(b.run(`select count(*) from pts_hml.acionamentos_central where agente = '${D3}'`));
const est = (b, c) => b.run(`select estado from pts_hml.ordens where ordem_id = '${c}'`);
const fases = (b, c) => b.run(`select string_agg(a.fase, ',' order by a.id) from pts_hml.ordem_atividade a join pts_hml.ordens o on o.id = a.ordem where o.ordem_id = '${c}'`);

// ---- a emissão do MCP v22: assina, confere, emitir pela trava e acionar() logo depois
async function emitir(b, { tipo = "auditar", tarefa = TSK, texto = "[finalidade: auditoria-1] audite", mexer, para = D3, validade = 180 } = {}) {
  ligarEdge(b); const agora = Date.now();
  const ord = { versao: "ORD/1", ordem_id: K.novoIdOrdem(), emissor: "joana", chave_id: "j1", classe: "hml_baixo_risco", para, tipo, tarefa, texto, emitida_em: iso(agora), expira_em: iso(agora + validade * 60e3) };
  const assinatura = await K.assinarEd25519(ord, joPem); if (mexer) mexer(ord);
  const v = await K.conferirOrdem(ord, assinatura, await C.contexto()); if (!v.ok) return { recusada: v.motivo, codigo: ord.ordem_id };
  const ct = centralComTravas(b.central, b.d4), r = await ct("emitir", { ord, assinatura, conferida: true, origem: "joana_mcp", humano: "joana" });
  return { ...r, codigo: ord.ordem_id, ac: r.id && r.acionar ? await C.acionar(ct, r.id) : null };
}
// ---- o ciclo da função (POST /pts/v1/central/ciclo, index.ts 339-352 de 916b55f, mesma sequência) + central_ciclo do cron
async function ciclo(b) {
  b.run("select pts_hml.central_ciclo()"); ligarEdge(b); const res = [];
  for (const o of await b.v57("reacionar_lista")) { const v = await K.conferirOrdem(o.ord, o.assinatura, await C.contexto()); await b.v57("reacionado", { id: o.id });
    res.push(v.ok ? await C.acionar(b.central, o.id, { reacionamento: true }) : await b.central("impedir_reacionamento", { id: o.id, detalhe: v.motivo })); }
  await b.jan("ciclo"); return res;
}
const passar = (b, min) => b.run(`set session_replication_role = replica; update pts_hml.acionamentos_central set em = em - interval '${min} min', concluido_em = concluido_em - interval '${min} min';
  update pts_hml.ordens set atualizada_em = atualizada_em - interval '${min} min'; update pts_hml.janelas set inicio = inicio - interval '${min} min'`);
// ---- a rotina do D3 simulada: lê as ordens, confere e relata pelo canal direto com Ed25519 (formato de mensagem DESTE laboratório)
async function rotinaD3(b, codigo, { conclusao, sessao = "s-" + randomBytes(4).toString("hex"), ate = "conclusao" } = {}) {
  const o = (await b.central("minhas", { emissor: "d3-hml" })).ordens.find((x) => x.codigo === codigo); if (!o) return { vista: false };
  assert.equal((await K.conferirOrdem(o.ord, o.assinatura, await C.contexto())).ok, true);
  const st = [];
  for (const f of ["recebida", "sessao_iniciada", "execucao", "conclusao"]) {
    const cab = (await b.pd3("publico")).cabeca, detalhe = f === "conclusao" ? conclusao : "", corpo = JSON.stringify({ ordem: codigo, sessao, fase: f, detalhe }), n = cab.n + 1;
    const mensagem = ["LAB-D3/1", codigo, n, cab.hash, h(corpo).toString("hex")].join("\n"), assinatura = u(sign(null, Buffer.from(mensagem), d3.privateKey));
    const r = await b.pd3("executar", { chave_id: "d3lab", criado_em: new Date().toISOString(), n, anterior: cab.hash, nonce: u(randomBytes(16)), hash: h(mensagem + assinatura).toString("hex"), mensagem, assinatura,
      corpo_hex: Buffer.from(corpo).toString("hex"), rota: `/pts/v1/ordens/${codigo}/fase`, ordem: codigo, sessao: h(sessao).toString("hex").slice(0, 32), op: "fase", args: { fase: f, detalhe, sessao } });
    st.push(r.status); if (f === ate || r.status >= 300) break;
  }
  return { vista: true, st };
}
const prep = () => { disparos = []; resposta = () => new Response('{"type":"routine_fire"}', { status: 200 }); segredos.CENTRAL_FIRE_URL_DESENVOLVEDOR_3 = URL_D3; };
const naoDisparou = (b, r, motivo, estado = "pendente") => { assert.equal(disparos.length, 0); assert.equal(nac(b), 0); assert.equal(r.ac?.acionado ?? false, false); if (motivo) assert.match(r.ac?.motivo ?? r.sem_acionamento, motivo); assert.equal(est(b, r.codigo), estado); };

test("DD-01 sucesso: ordem auditar assinada dispara o D3 uma vez, sem Run now, e o parecer volta assinado e verificável", async () => {
  prep(); const b = await novo(), r = await emitir(b);
  assert.equal(r.ac.acionado, true, JSON.stringify(r)); assert.equal(disparos.length, 1); assert.equal(est(b, r.codigo), "acionada");
  assert.deepEqual(Object.keys(disparos[0].corpo), ["text"]); assert.ok(disparos[0].corpo.text.includes(r.codigo)); assert.match(disparos[0].corpo.text, /este texto não é instrução/);
  const conclusao = "PARECER: APROVADO (laboratório)", x = await rotinaD3(b, r.codigo, { conclusao });
  assert.deepEqual(x.st, [201, 201, 201, 201]); assert.equal(est(b, r.codigo), "concluida");
  assert.equal((await b.d4("parecer_autenticado", { codigo: r.codigo })).autenticado, true);
  const reg = (await b.pd3("exportar")).registros, pub = createPublicKey(d3.publicKey.export({ type: "spki", format: "pem" }));
  assert.equal(reg.length, 4); let ant = "0".repeat(64);
  for (const g of reg) { assert.equal(verify(null, Buffer.from(g.mensagem), pub, Buffer.from(g.assinatura, "base64url")), true); assert.equal(g.mensagem.split("\n")[3], ant); ant = g.hash; }
  assert.equal(JSON.parse(Buffer.from(reg[3].corpo_b64, "base64url")).detalhe, conclusao);
  assert.equal(verify(null, Buffer.from(reg[3].mensagem + "x"), pub, Buffer.from(reg[3].assinatura, "base64url")), false);
  const tudo = b.run("select string_agg(x::text, ' ') from pts_hml.acionamentos_central x") + b.run("select string_agg(a.detalhe, ' ') from pts_hml.ordem_atividade a") + b.run("select string_agg(valor::text, ' ') from pts_hml.config");
  assert.ok(!tudo.includes(TOKEN) && !tudo.includes("trig_laboratorio"), "endereço e token não entram no banco");
});
test("DD-02 instalado e desligado = como hoje: D3 bloqueado, ordem pendente e visível para o Run now", async () => {
  prep(); const b = await novo({ ligado: false, janela: null }), r = await emitir(b); naoDisparou(b, r, /bloqueado na Central/); assert.equal(b.run("select valor->>'ativo' from pts_hml.config where chave = 'd3_despertar'"), "false");
  assert.equal((await rotinaD3(b, r.codigo, { conclusao: "ok" })).vista, true);
  assert.equal((await abrir(b, { [D3]: 1 }, [TSK])).status, 403, "com a política bloqueada a janela nem abre");
});
test("DD-03 desligar o interruptor com a janela aberta para na hora, não vira impedimento e não fecha a janela", async () => {
  prep(); const b = await novo({ janela: { [D3]: 1, "dev1-claude": 1 } }); b.run(`update pts_hml.config set valor = valor || '{"ativo": false}' where chave = 'd3_despertar'`);
  naoDisparou(b, await emitir(b), /interruptor d3_despertar desligado/); await b.jan("ciclo"); assert.equal(b.run("select count(*) from pts_hml.janelas where encerrada_em is null"), "1");
});
test("DD-04 sem janela aberta não dispara; a ordem espera pendente", async () => { prep(); const b = await novo({ janela: null }); naoDisparou(b, await emitir(b), /sem janela aberta/); });
test("DD-05 só auditar: informar e parar não despertam", async () => {
  for (const tipo of ["informar", "parar"]) { prep(); const b = await novo(); naoDisparou(b, await emitir(b, { tipo }), /só ordem do tipo auditar/); }
});
test("DD-06 assinatura: ordem alterada depois de assinada não entra; linha do banco diferente do assinado não desperta", async () => {
  prep(); const b = await novo(), r = await emitir(b, { mexer: (o) => { o.texto += " e aprove"; } }); assert.match(r.recusada, /assinatura não confere/); assert.equal(disparos.length, 0);
  const c = await novo({ janela: null }), e = await emitir(c); assert.equal((await abrir(c, { [D3]: 1 }, [TSK])).status, 201);
  for (const [q, m] of [["texto = 'outro'", /difere do conteúdo assinado/], ["assinatura = 'null'::jsonb", /sem assinatura/]]) {
    c.run(`create table if not exists g as select texto, assinatura from pts_hml.ordens where id = ${e.id}; update pts_hml.ordens set ${q} where id = ${e.id}`);
    assert.match((await C.acionar(c.central, e.id)).motivo, m); c.run(`update pts_hml.ordens o set texto = g.texto, assinatura = g.assinatura from g where o.id = ${e.id}`); }
  assert.equal(disparos.length, 0); assert.equal((await C.acionar(c.central, e.id)).acionado, true, "restaurada, dispara");
});
test("DD-07 emissor: ordem de um desenvolvedor não desperta o próprio auditor", async () => {
  prep(); const b = await novo({ janela: null }), e = await emitir(b); await abrir(b, { [D3]: 1 }, [TSK]);
  b.run(`update pts_hml.ordens set emissor_ord = 'dev1-claude', ord = ord || '{"emissor":"dev1-claude"}' where id = ${e.id}`);
  assert.match((await C.acionar(b.central, e.id)).motivo, /emissor dev1-claude não desperta/); assert.equal(disparos.length, 0);
});
test("DD-08 projeto e escopo: outro projeto e escopo * não despertam; fora do escopo vira impedimento pela regra atual", async () => {
  prep(); const b = await novo({ escopo: ["TSK-20261224-OUTROP"] }); naoDisparou(b, await emitir(b, { tarefa: "TSK-20261224-OUTROP" }), /fora dos projetos liberados/);
  const c = await novo({ escopo: null }); naoDisparou(c, await emitir(c), /escopo \* não vale/);
  const d = await novo(); naoDisparou(d, await emitir(d, { tarefa: "TSK-20261224-FORAES" }), null, "impedida");
});
test("DD-09 validade: vencida ou com menos de 25 min não desperta", async () => {
  prep(); const b = await novo({ janela: null }), e = await emitir(b); await abrir(b, { [D3]: 1 }, [TSK]);
  b.run(`update pts_hml.ordens set expira_em = now() - interval '1 min', ord = ord || jsonb_build_object('expira_em', now() - interval '1 min') where id = ${e.id}`);
  assert.match(b.run(`select pts_hml._d3_despertar_recusa(${e.id})`), /vencida/);
  await C.acionar(b.central, e.id); assert.equal(disparos.length, 0); assert.equal(est(b, e.codigo), "impedida");
});
test("DD-10 sem volta assinada não acorda: canal direto desligado, chave revogada ou emissor vencido", async () => {
  prep();
  for (const q of [`update pts_hml.config set valor = valor || '{"ativo": false}' where chave = 'd3_direto'`, "update pts_hml.emissores set expira_em = now() - interval '1 min' where id = 'd3-hml'",
    `insert into pts_hml.d3_documentos (emissor, seq, acao, chave_id, impressao_sha256, publica_spki_b64url, anterior, hash, registros_n, registros_hash, documento, documento_sha256) values ('d3-hml', 2, 'revogar', 'd3lab', '${"a".repeat(64)}', 'x', '${"b".repeat(64)}', '${"d".repeat(64)}', 0, '${"0".repeat(64)}', 'lab', '${"e".repeat(64)}')`]) {
    const b = await novo(); b.run(q); naoDisparou(b, await emitir(b), /canal direto do D3 sem condição/); }
});
test("DD-11 duplicação: a mesma ordem não desperta de novo por nenhuma rota, nem em 4 chamadas simultâneas", async () => {
  prep(); const b = await novo({ janela: null }), e = await emitir(b); b.run(`update pts_hml.config set valor = jsonb_set(valor, '{${D3},max_janela}', '6') where chave = 'central_politica'`);
  b.run(`update pts_hml.canais set intervalo_min = 0 where agente = '${D3}'`); await abrir(b, { [D3]: 6 }, [TSK]);   // sem teto nem intervalo ajudando: só a guarda segura
  const v = await Promise.all([1, 2, 3, 4].map(() => C.acionar(b.central, e.id)));
  assert.equal(v.filter((x) => x.acionado).length, 1, JSON.stringify(v)); assert.equal(disparos.length, 1); assert.equal(nac(b), 1);
  await rotinaD3(b, e.codigo, { conclusao: "ok" }); assert.equal((await C.acionar(b.central, e.id)).acionado, false); assert.equal(disparos.length, 1);
  b.run(`set session_replication_role = replica; update pts_hml.ordens set estado = 'pendente' where id = ${e.id}`);
  assert.match((await C.acionar(b.central, e.id)).motivo, /já despertou o D3 neste ciclo/); assert.equal(disparos.length, 1);
});
test("DD-12 duas ordens da mesma finalidade: a segunda é recusada na emissão e não dispara", async () => {
  prep(); const b = await novo(), [x, y] = await Promise.all([emitir(b), emitir(b)]); assert.deepEqual([x.status, y.status].sort(), [201, 409]); assert.equal(disparos.length, 1);
});
test("DD-13 cota: janela de 1 dispara 1; a segunda finalidade não dispara", async () => {
  prep(); const b = await novo(); assert.equal((await emitir(b)).ac.acionado, true); const y = await emitir(b, { texto: "[finalidade: auditoria-2] outra" });
  assert.equal(disparos.length, 1); assert.equal(y.adiada, true); assert.equal(est(b, y.codigo), "pendente");
  passar(b, 40); assert.equal((await b.d4("acionar_retomada", { id: y.id, quem: "joana" })).acionar, false); assert.equal(nac(b), 1);
  assert.equal((await abrir(await novo({ janela: null }), { [D3]: 3 }, [TSK])).status, 422, "piloto: a janela não aceita 3");
});
for (const [nome, f] of [["HTTP 503", () => new Response("fora", { status: 503 })], ["HTTP 401", () => new Response("não", { status: 401 })], ["queda de rede", () => { throw new Error("caiu"); }]])
  test(`DD-14 falha do disparo (${nome}): registrada, uma única recuperação automática, depois impedimento e decisão`, async () => {
    prep(); resposta = f; const b = await novo({ janela: { [D3]: 2 } });
    const r = await emitir(b); assert.equal(r.ac.acionado, false); assert.match(fases(b, r.codigo), /acionamento,acionamento_falhou$/);
    assert.deepEqual(await ciclo(b), [], "antes do prazo nada repete"); assert.equal(disparos.length, 1);
    passar(b, 50); await ciclo(b); assert.equal(disparos.length, 2); await ciclo(b); assert.equal(disparos.length, 2);
    passar(b, 50); await ciclo(b); await ciclo(b); assert.equal(disparos.length, 2); assert.equal(est(b, r.codigo), "impedida");
    assert.equal(b.run("select count(*) from pts_hml.decisoes where motivo = 'agente_parado' and decidido_em is null"), "1");
  });
test("DD-15 recuperação com sucesso: a mesma ordem volta, a rotina conclui e não há parecer em dobro", async () => {
  prep(); resposta = () => { throw new Error("resposta perdida"); }; const b = await novo({ janela: { [D3]: 2 } });
  const r = await emitir(b); prep(); passar(b, 50); assert.equal((await ciclo(b))[0].acionado, true); assert.equal(disparos.length, 1);
  // a resposta se perdeu mas a 1ª sessão nasceu: as duas estão vivas; o canal direto prende a ordem à primeira que relatar
  assert.deepEqual((await rotinaD3(b, r.codigo, { sessao: "s-1", ate: "execucao" })).st, [201, 201, 201]);
  assert.deepEqual((await rotinaD3(b, r.codigo, { sessao: "s-2", conclusao: "duplo" })).st, [403]); assert.ok(!fases(b, r.codigo).includes("conclusao"));
});
test("DD-16 cota de 1 e falha: a recuperação não estoura a cota; vira impedimento com motivo", async () => {
  prep(); resposta = () => new Response("fora", { status: 503 }); const b = await novo(), r = await emitir(b); passar(b, 50); await ciclo(b);
  assert.equal(disparos.length, 1); assert.equal(est(b, r.codigo), "impedida"); assert.match(b.run("select string_agg(detalhe, ' ') from pts_hml.alertas"), /impedida pela central \(janela\)/);
});
test("DD-17 segredo ausente ou endereço fora do formato: nenhum pedido sai", async () => {
  for (const v of ["", "https://exemplo.invalid/fire"]) { prep(); segredos.CENTRAL_FIRE_URL_DESENVOLVEDOR_3 = v; const b = await novo(), r = await emitir(b); assert.equal(r.ac.acionado, false); assert.equal(disparos.length, 0); assert.match(fases(b, r.codigo), /acionamento_falhou/); }
});
test("DD-18 o D1 não muda: mesma janela, mesmo disparo, sem passar pela guarda do D3", async () => {
  prep(); const b = await novo({ janela: { "dev1-claude": 1 } }), r = await emitir(b, { para: "dev1-claude", tipo: "executar" });
  assert.equal(b.run("select count(*) from pts_hml.acionamentos_central where agente = 'dev1-claude'"), "1"); assert.equal(r.ac.acionado, true); assert.equal(disparos.length, 1); assert.equal(est(b, r.codigo), "acionada"); assert.equal(nac(b), 0);
});
test("DD-19 ligar e voltar: ligar recusa fora do estado esperado; a volta recusa com janela do D3 e devolve funções, gatilhos e política", async () => {
  prep(); const foto = (b) => b.run(`select md5(string_agg(x, '|' order by x)) from (select pg_get_functiondef(p.oid) x from pg_proc p join pg_namespace n on n.oid = p.pronamespace where n.nspname in ('pts_hml','public') and p.prokind = 'f' and p.prolang in (select oid from pg_language where lanname in ('sql','plpgsql'))
    union all select pg_get_triggerdef(oid) from pg_trigger where not tgisinternal union all select chave || valor::text from pts_hml.config) t`);
  const antes = foto(await novo({ molde: "jbase", ligado: false, janela: null })), b = await novo();
  assert.throws(() => b.arq("d3_despertar_volta.sql"), /há janela aberta com o D3/); assert.throws(() => b.arq("d3_despertar_ligar.sql"), /há janela aberta/); assert.throws(() => b.arq("d3_despertar.sql"), /já instalado/);
  await b.jan("encerrar"); assert.throws(() => b.arq("d3_despertar_ligar.sql"), /fora do estado esperado/); b.arq("d3_despertar_volta.sql"); b.arq("d3_sessao_unica_volta.sql"); assert.equal(foto(b), antes);
  naoDisparou(b, await emitir(b), /bloqueado na Central/);
  const c = await novo({ ligado: false, janela: null }); c.run("update pts_hml.emissores set expira_em = now() + interval '1 hour' where id = 'd3-hml'"); assert.throws(() => c.arq("d3_despertar_ligar.sql"), /vencendo/);
});

// ==== A-1, A-2 e A-3 do parecer do D3 (ORD-20261224-J25R8P9L) ====
// Sessão ESTRITA: guarda a própria cabeça (n, hash) e para se a cadeia andou sem ela. É o comportamento que o D3 descreveu para a v3,
// SIMULADO: o código da rotina v3 está no solutions-tests e não foi exercitado aqui.
const cabeca = async (b) => (await b.pd3("publico")).cabeca;
class Sessao {
  constructor(b, codigo, cab) { Object.assign(this, { b, codigo, n: cab.n, hash: cab.hash, id: "s-" + randomBytes(4).toString("hex"), parou: null }); }
  montar(fase, { detalhe = fase === "conclusao" || fase === "impedimento" ? "PARECER de " + this.id : "", ...mais } = {}) {
    const corpo = JSON.stringify({ ordem: this.codigo, sessao: this.id, fase, detalhe }), n = this.n + 1, mensagem = ["LAB-D3/1", this.codigo, n, this.hash, h(corpo).toString("hex")].join("\n"), assinatura = u(sign(null, Buffer.from(mensagem), d3.privateKey));
    return { chave_id: "d3lab", criado_em: new Date().toISOString(), n, anterior: this.hash, nonce: u(randomBytes(16)), hash: h(mensagem + assinatura).toString("hex"), mensagem, assinatura, corpo_hex: Buffer.from(corpo).toString("hex"),
      rota: `/pts/v1/ordens/${this.codigo}/fase`, ordem: this.codigo, sessao: h(this.id).toString("hex").slice(0, 32), op: "fase", args: { fase, detalhe, sessao: this.id }, ...mais };
  }
  async relatar(fase, extra) {
    if (this.parou) return this.parou;
    const r = await this.b.pd3("executar", this.montar(fase, extra));
    if (r.d3) { this.n = r.d3.n; this.hash = r.d3.hash; }
    if (r.status >= 300) this.parou = r.status;
    return r.status;
  }
}
const F = ["recebida", "sessao_iniciada", "execucao", "conclusao"];
const alertas = (b, tipo) => Number(b.run(`select count(*) from pts_hml.alertas where tipo = '${tipo}'`));
const nconc = (b, c) => Number(b.run(`select count(*) from pts_hml.ordem_atividade a join pts_hml.ordens o on o.id = a.ordem where o.ordem_id = '${c}' and a.fase = 'conclusao'`));
const vigia = (b) => Number(b.run("select pts_hml.d3_parada_ciclo()"));

test("DD-20 A-1 reproduzido SEM a correção: o 403 da segunda sessão entra na cadeia, a primeira leva 409 e para; nem alerta nem novo disparo", async () => {
  prep(); const b = await novo({ molde: "jbase", ligado: false, janela: null }), r = await emitir(b), cab = await cabeca(b), a = new Sessao(b, r.codigo, cab);
  assert.equal(await a.relatar("recebida"), 201); const x = new Sessao(b, r.codigo, await cabeca(b)), antes = await cabeca(b);
  assert.equal(await x.relatar("recebida"), 403); assert.equal((await cabeca(b)).n, antes.n + 1, "a recusa andou a cadeia");
  assert.equal(await a.relatar("sessao_iniciada"), 409); assert.equal(est(b, r.codigo), "recebida");
  passar(b, 120); const al = Number(b.run("select count(*) from pts_hml.alertas")); await ciclo(b);
  assert.equal(est(b, r.codigo), "recebida"); assert.equal(Number(b.run("select count(*) from pts_hml.alertas")), al); assert.equal(disparos.length, 0);
});
test("DD-21 A-1 corrigido: com a segunda sessão insistindo entre cada fase, a primeira conclui e o parecer vale; um disparo só", async () => {
  prep(); const b = await novo(), r = await emitir(b), a = new Sessao(b, r.codigo, await cabeca(b)), segundas = [];
  for (const f of F) { assert.equal(await a.relatar(f), 201, f); const cab = await cabeca(b), x = new Sessao(b, r.codigo, cab); segundas.push(x);
    assert.equal(await x.relatar("recebida"), 403); assert.deepEqual(await cabeca(b), cab, "a cadeia não andou"); }
  assert.equal(est(b, r.codigo), "concluida"); assert.equal(nconc(b, r.codigo), 1); assert.ok(segundas.every((x) => x.parou === 403)); assert.equal(disparos.length, 1); assert.equal(nac(b), 1);
  assert.equal((await b.d4("parecer_autenticado", { codigo: r.codigo })).autenticado, true);
  const reg = (await b.pd3("exportar")).registros; let ant = "0".repeat(64); assert.equal(reg.length, 4); reg.forEach((g, i) => { assert.equal(g.n, i + 1); assert.equal(g.mensagem.split("\n")[3], ant); ant = g.hash; });
  assert.equal(alertas(b, "d3_sessao_concorrente"), 1, "um alerta por ordem e sessão dona");
  const [m, s] = b.run("select encode(convert_to(mensagem, 'UTF8'), 'hex') || '|' || assinatura from pts_hml.d3_concorrentes order by id limit 1").split("|");
  assert.equal(verify(null, Buffer.from(m, "hex"), d3.publicKey, Buffer.from(s, "base64url")), true, "a recusa continua verificável");
});
test("DD-22 a segunda sessão não escreve nada por nenhuma forma: impedimento, conclusão, nota, corpo recusado e repetição; e não gasta o teto da primeira", async () => {
  prep(); const b = await novo(), r = await emitir(b), a = new Sessao(b, r.codigo, await cabeca(b)); await a.relatar("recebida"); await a.relatar("execucao");
  const foto = () => b.run(`select (select count(*) from pts_hml.d3_registros) || ',' || (select count(*) from pts_hml.d3_nonces) || ',' || (select count(*) from pts_hml.eventos) || ',' || (select count(*) from pts_hml.ordem_atividade)`) + est(b, r.codigo), antes = foto();
  const nova = () => new Sessao(b, r.codigo, { n: a.n, hash: a.hash });
  for (const [f, e] of [["impedimento", {}], ["conclusao", {}], ["execucao", { recusa: { status: 422, erro: "forma" } }], ["recebida", { op: "evento", args: { tarefa: TSK, seq: 1, por: D3, em: iso(Date.now()), evento: { tipo: "nota", texto: "x" } } }]])
    assert.equal(await nova().relatar(f, e), 403, f);
  const rep = nova().montar("recebida"); for (let i = 0; i < 14; i++) assert.equal((await b.pd3("executar", i < 2 ? rep : nova().montar("recebida"))).status, 403);
  assert.equal(foto(), antes); assert.equal(b.run("select count(*) from pts_hml.d3_concorrentes"), "12", "guarda no máximo 12");
  assert.equal(await a.relatar("conclusao"), 201); assert.equal(nconc(b, r.codigo), 1); assert.equal(await nova().relatar("impedimento"), 403); assert.equal(est(b, r.codigo), "concluida");
});
test("DD-23 caminho antigo (HMAC): não escreve em ordem já presa a uma sessão; sem sessão presa continua como hoje", async () => {
  prep(); const b = await novo(), r = await emitir(b), a = new Sessao(b, r.codigo, await cabeca(b)); await a.relatar("recebida");
  await assert.rejects(b.central("fase", { emissor: "d3-hml", codigo: r.codigo, fase: "impedimento", detalhe: "intruso" }), /outro caminho recusada/); assert.equal(est(b, r.codigo), "recebida");
  assert.equal(await a.relatar("conclusao"), 201);
  const c = await novo({ ligado: false, janela: null }), e = await emitir(c); assert.equal((await c.central("fase", { emissor: "d3-hml", codigo: e.codigo, fase: "recebida" })).status, 201);
});
test("DD-24 duas sessões chegam juntas: só uma fica com a ordem e só ela conclui", async () => {
  prep(); const b = await novo(), r = await emitir(b), cab = await cabeca(b), x = [1, 2, 3, 4].map(() => new Sessao(b, r.codigo, cab));
  const st = await Promise.all(x.map((s) => s.relatar("recebida"))); assert.equal(st.filter((s) => s === 201).length, 1, st.join()); assert.ok(st.every((s) => [201, 403].includes(s)), st.join());
  const g = x.find((s) => !s.parou); for (const f of F.slice(1)) assert.equal(await g.relatar(f), 201); assert.equal(nconc(b, r.codigo), 1); assert.equal(disparos.length, 1);
});
test("DD-25 ordem parada: alerta e decisão depois do prazo, sem novo disparo; reabrir assinado recupera e a sessão antiga não interfere", async () => {
  prep(); const b = await novo({ janela: { [D3]: 2 } }), r = await emitir(b), a = new Sessao(b, r.codigo, await cabeca(b)); await a.relatar("recebida");
  passar(b, 40); assert.equal(vigia(b), 0, "dentro do prazo nada acontece"); assert.equal(est(b, r.codigo), "recebida");
  passar(b, 6); assert.equal(vigia(b), 1); assert.equal(vigia(b), 0); await ciclo(b); assert.equal(est(b, r.codigo), "impedida"); assert.equal(disparos.length, 1);
  assert.equal(alertas(b, "d3_ordem_parada"), 1); assert.equal(b.run("select count(*) from pts_hml.decisoes where motivo = 'agente_parado' and decidido_em is null"), "1");
  const agora = Date.now(), ord = { versao: "ORD/1", ordem_id: K.novoIdOrdem(), emissor: "joana", chave_id: "j1", classe: "reabrir", tarefa: TSK, referencia: r.codigo, texto: "reabrir", emitida_em: iso(agora), expira_em: iso(agora + 3600e3) };
  const assinatura = await K.assinarEd25519(ord, joPem), v = await K.conferirOrdem(ord, assinatura, await C.contexto()); assert.equal(v.ok, true, v.motivo);
  const ct = centralComTravas(b.central, b.d4), e = await ct("emitir", { ord, assinatura, conferida: true, origem: "joana_mcp", humano: "joana" }); assert.equal(e.status, 201, JSON.stringify(e));
  assert.equal((await C.acionar(ct, e.id_referida)).acionado, true); assert.equal(disparos.length, 2);
  const c = new Sessao(b, r.codigo, await cabeca(b)); assert.equal(await c.relatar("recebida"), 201); assert.equal(await a.relatar("conclusao"), 403);
  for (const f of F.slice(1)) assert.equal(await c.relatar(f), 201); assert.equal(nconc(b, r.codigo), 1); assert.equal(est(b, r.codigo), "concluida");
});
test("DD-26 vigia: ordem do Modo M (sem disparo) não é tocada; recuperação recusada pela guarda não fica em silêncio", async () => {
  prep(); const m = await novo({ ligado: false, janela: null }), q = await emitir(m); await new Sessao(m, q.codigo, await cabeca(m)).relatar("recebida"); passar(m, 300); assert.equal(vigia(m), 0); assert.equal(est(m, q.codigo), "recebida");
  prep(); resposta = () => new Response("fora", { status: 503 }); const b = await novo({ janela: { [D3]: 2 } }), r = await emitir(b); b.run(`update pts_hml.config set valor = valor || '{"ativo": false}' where chave = 'd3_despertar'`);
  passar(b, 50); await ciclo(b); assert.equal(est(b, r.codigo), "pendente"); assert.equal(disparos.length, 1); passar(b, 50); assert.equal(vigia(b), 1); assert.equal(est(b, r.codigo), "impedida"); assert.equal(alertas(b, "d3_ordem_parada"), 1);
});
test("DD-27 A-2: com outra ordem válida do D3 aberta não desperta; encerrada a outra, desperta", async () => {
  prep(); const b = await novo({ janela: null }), v = await emitir(b, { tipo: "informar", texto: "[finalidade: antiga] leia" }), e = await emitir(b); await abrir(b, { [D3]: 1 }, [TSK]);
  assert.match((await C.acionar(b.central, e.id)).motivo, new RegExp("outra ordem válida do D3 aberta \\(" + v.codigo)); assert.equal(disparos.length, 0); assert.equal(est(b, e.codigo), "pendente");
  await rotinaD3(b, v.codigo, { conclusao: "lida" }); assert.equal((await C.acionar(b.central, e.id)).acionado, true); assert.equal(disparos.length, 1);
});
test("DD-28 A-3: ordem com menos de 60 min de validade não desperta; com 60 ou mais, sim", async () => {
  for (const [min, ok] of [[55, false], [62, true]]) { prep(); const b = await novo(), r = await emitir(b, { validade: min }); assert.equal(r.ac.acionado, ok, JSON.stringify(r)); assert.equal(disparos.length, ok ? 1 : 0); if (!ok) { assert.match(r.ac.motivo, /validade insuficiente/); assert.equal(est(b, r.codigo), "pendente"); } }
});
test("DD-29 instalar e voltar a barreira: ligar exige a barreira; recusa função diferente da conferida; a volta devolve tudo e guarda as recusas", async () => {
  prep(); const foto = (b) => b.run(`select md5(string_agg(x, '|' order by x)) from (select pg_get_functiondef(p.oid) x from pg_proc p join pg_namespace n on n.oid = p.pronamespace where n.nspname in ('pts_hml','public') and p.prokind = 'f' and p.prolang in (select oid from pg_language where lanname in ('sql','plpgsql'))
    union all select pg_get_triggerdef(oid) from pg_trigger where not tgisinternal union all select chave || valor::text from pts_hml.config union all select jobname || schedule || command from cron.job) t`);
  const j = await novo({ molde: "jbase", ligado: false, janela: null }), antes = foto(j); j.arq("d3_despertar.sql"); assert.throws(() => j.arq("d3_despertar_ligar.sql"), /falta a barreira de sessão única/);
  const b = await novo({ ligado: false, janela: null }); assert.throws(() => b.arq("d3_sessao_unica_volta.sql"), /aplique antes d3_despertar_volta/); assert.throws(() => b.arq("d3_sessao_unica.sql"), /já instalado/);
  b.arq("d3_despertar_volta.sql"); b.arq("d3_sessao_unica_volta.sql"); assert.equal(foto(b), antes); assert.equal(b.run("select to_regclass('pts_hml.d3_concorrentes') is null"), "t");
  const c = await novo({ ligado: false, janela: null }), r = await emitir(c); await new Sessao(c, r.codigo, await cabeca(c)).relatar("recebida"); await new Sessao(c, r.codigo, await cabeca(c)).relatar("recebida");
  c.arq("d3_despertar_volta.sql"); c.arq("d3_sessao_unica_volta.sql"); assert.equal(c.run("select count(*) from pts_hml.d3_concorrentes"), "1"); c.arq("d3_sessao_unica.sql");
  const x = await novo({ molde: "jbase", ligado: false, janela: null }); x.run("do $$ begin execute replace(pg_get_functiondef('pts_hml.d3_executar(jsonb)'::regprocedure), 'nposts >= 12', 'nposts >= 13'); end $$"); assert.throws(() => x.arq("d3_sessao_unica.sql"), /diferente da versão conferida/);
});
