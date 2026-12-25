// D4 · SOL20-BOTAO-01 — LABORATÓRIO: banco descartável, chaves geradas na hora, rotinas simuladas em 127.0.0.1. Nada aqui alcança o real.
import { spawn } from "node:child_process"; import crypto from "node:crypto"; import http from "node:http";
import { Ordens as K, Registro, registroReal, escopo, passkeyDeTeste } from "../nucleo/pecas.mjs";
import { D4_D8, perfilDe, sqlPerfis } from "../nucleo/perfis.mjs";
export const iso = (d = new Date()) => d.toISOString().replace(/\.\d+Z$/, "Z");
/** janela individual relativa a agora (minutos), no fuso da Bahia, todos os dias */
export const janelaAgora = (de = -60, ate = 600) => { const h = (m) => new Date(Date.now() + m * 6e4).toLocaleTimeString("pt-BR", { timeZone: "America/Bahia", hour: "2-digit", minute: "2-digit", hourCycle: "h23" });
  return { dias: [1, 2, 3, 4, 5, 6, 7], de: h(de), ate: h(ate) }; };

export function banco(db) {
  const [cmd, ...args] = process.env.D4_PSQL.split(" ");
  const run = (q) => new Promise((ok, ko) => {
    const p = spawn(cmd, [...args, "-d", db, "-At", "-q", "-v", "ON_ERROR_STOP=1", "-f", "-"]); let out = "", err = "";
    p.stdout.on("data", (d) => (out += d)); p.stderr.on("data", (d) => (err += d));
    p.on("close", (c) => (c === 0 ? ok(out.trim()) : ko(new Error((err.match(/ERROR:\s*(.*)/)?.[1] ?? err).trim())))); p.stdin.end(q);
  });
  const rpc = async (fn, op, p = {}) => JSON.parse(await run(`select public.${fn}('${op}', $d4p$${JSON.stringify(p)}$d4p$::jsonb)`));
  return { run, rpc, ac: (op, p) => rpc("pts_d4_acionamento", op, p) };
}

/** HIPÓTESE de laboratório: D4–D8 ativos no Registro. No Registro real os cinco estão "proposto" e bloqueados. */
export function registroSimulado(mudar = {}) {
  const tipos = { "desenvolvedor-4": ["executar", "informar", "parar"], "desenvolvedor-5": ["revisar", "informar", "parar"], "desenvolvedor-6": ["executar", "informar", "parar"], "desenvolvedor-7": ["informar", "parar"], "desenvolvedor-8": ["executar", "informar", "parar"] };
  return registroReal.map((r) => { const a = structuredClone(r); if (!D4_D8.includes(a.id)) return a;
    return Object.assign(a, { _simulado: true, situacao: "ativo", ordens: { tipos: tipos[a.id] }, limites: { ...a.limites, bloqueado: false, teto_24h: 6, max_janela: 4 },
      canais: [{ id: "rotina", modo: "rotina_api", papel: "unico", configurado: true, habilitado: { valor: true, fonte: "SIMULADO" } }] }, mudar[a.id]); });
}

export async function montar(db, { registro = registroSimulado(), janelas = {}, ligado = true, tarefas = [], quantidades, horas = 8, passkey } = {}) {
  const b = banco(db), ags = registro.filter((a) => D4_D8.includes(a.id));
  const perfis = ags.map((a) => perfilDe(a, a.id in janelas ? janelas[a.id] : janelaAgora(), process.env.D7_COMMIT));
  // cadastro de laboratório: emissor, agente, canal e política (o que hoje está AUSENTE no HML)
  await b.run(ags.map((a) => { const n = a.apelido.toLowerCase(), L = a.limites; return `
    insert into pts_hml.emissores (id, nome, agentes, projetos, ativo) values ('${n}-lab','${a.apelido} (laboratório)', array['${a.id}'], array['teste'], true);
    insert into pts_hml.agentes (id, emissor, modo) values ('${a.id}','${n}-lab','manual');
    insert into pts_hml.canais (agente, tipo, emissor, intervalo_min, limite_dia, ativo) values ('${a.id}','claude_code_api','${n}-lab',10,6,false);
    update pts_hml.config set valor = valor || $j$${JSON.stringify({ [a.id]: { teto_24h: L.teto_24h, max_janela: L.max_janela, custo_brl_acionamento: 0, orcamento_brl_24h: 0, bloqueado: L.bloqueado, motivo: "laboratório" } })}$j$::jsonb where chave = 'central_politica';`; }).join("\n")
    + sqlPerfis(perfis) + `insert into pts_hml.config (chave, valor) values ('d4_acionamento','{"ligado": ${ligado}}');`
    + tarefas.map((t) => `set session_replication_role = replica; insert into pts_hml.tarefas (id, projeto, ambiente, emissor, corpo_sha256, envelope, estado, seq, executor, revisor, camada, processamento, peso)
      values ('${t}','teste','homologacao','solutions-estudio','${crypto.createHash("sha256").update(t).digest("hex")}','{}','criada',0,'dev1-claude','desenvolvedor-3','x','x',1); set session_replication_role = origin;`).join("\n"));
  // identidades de TESTE: passkey do "Renato", chave Ed25519 da "Joana" e delegação assinada, gerada pelo Registro do D7
  const pk = passkey ?? passkeyDeTeste(), par = crypto.generateKeyPairSync("ed25519"), pem = par.privateKey.export({ type: "pkcs8", format: "pem" });
  const arquivo = { versao: "PTS-CHAVES/1", chaves: [{ emissor: "joana", chave_id: "lab1", tipo: "agente", valida_ate: "2099-01-01T00:00:00Z", publica_b64url: par.publicKey.export({ type: "spki", format: "der" }).subarray(-32).toString("base64url") }],
    delegacoes: { joana: { classes: ["hml_baixo_risco", "cancelar"], validade_max_horas: 24, ...Registro.gerarDelegacao(registro, escopo), tipos: escopo.tipos_de_ordem } }, classes: {} };
  arquivo.autorizacao = pk.assinar(K.corpoAutorizacao(arquivo));
  const ctx = { passkey: pk.chave, arquivo };
  const assinar = async (o, validadeH = 6) => { const t = new Date(), ord = { versao: "ORD/1", ordem_id: K.novoIdOrdem(t), emissor: "joana", chave_id: "lab1", ...o, emitida_em: iso(t), expira_em: iso(new Date(t.getTime() + validadeH * 36e5)) };
    const assinatura = await K.assinarEd25519(ord, pem), c = await K.conferirOrdem(ord, assinatura, ctx); if (!c.ok) throw new Error("ordem recusada antes da Central: " + c.motivo); return { ord, assinatura }; };
  const abrirJanela = async (q = quantidades ?? Object.fromEntries(ags.map((a) => [a.id, a.limites.max_janela])), escopoJ = tarefas) => {
    const t = new Date(), lst = (f) => Object.keys(q).map((a) => `${a}=${f(a)}`).join(" "), teto = (a) => registro.find((r) => r.id === a).limites.teto_24h;
    const ord = { versao: "ORD/1", ordem_id: K.novoIdOrdem(t), emissor: "renato.couto", chave_id: "passkey", classe: "janela", tarefa: escopoJ[0], emitida_em: iso(t), expira_em: iso(new Date(t.getTime() + horas * 36e5)),
      texto: `JANELA/2 ${lst((a) => q[a])} | teto24 ${lst(teto)} | escopo ${escopoJ.join(",")}` };
    const assinatura = pk.assinar(K.canonicoOrdem(ord)), c = await K.conferirOrdem(ord, assinatura, ctx); if (!c.ok) throw new Error("janela: " + c.motivo);
    const j = K.lerJanela(ord); if (!j.ok) throw new Error("janela: " + j.motivo);
    return b.rpc("pts_central_janela", "abrir", { ...j, ord, assinatura, humano: "renato.couto" });
  };
  // o relógio do banco não anda: para simular espera, tudo o que já aconteceu recua N minutos (só superusuário do banco descartável)
  const passar = (min) => b.run(`set session_replication_role = replica;
    update pts_hml.acionamentos_central set em = em - interval '${min} min', concluido_em = concluido_em - interval '${min} min'; update pts_hml.janelas set inicio = inicio - interval '${min} min';
    update pts_hml.ordens set atualizada_em = atualizada_em - interval '${min} min', criada_em = criada_em - interval '${min} min';
    update pts_hml.d4_ac_execucoes set prazo_ate = prazo_ate - interval '${min} min', ultimo_sinal = ultimo_sinal - interval '${min} min'; update pts_hml.d4_ac_vez set ate = ate - interval '${min} min';`);
  return { ...b, registro, ctx, assinar, abrirJanela, passar, demanda: (d) => b.ac("demanda", { prioridade: 3, criada_em: iso(), ...d }) };
}

/** rotinas simuladas: um servidor local com o mesmo contrato do /fire (POST, Bearer, só o código da ordem no texto) */
export async function rotinas() {
  const tokens = Object.fromEntries(D4_D8.map((a) => [a, crypto.randomBytes(16).toString("hex")])), recebidos = []; let falhar = null;
  const srv = http.createServer((q, s) => { let c = ""; q.on("data", (d) => (c += d)); q.on("end", () => {
    const ag = q.url.split("/")[2]; if (q.method !== "POST" || q.headers.authorization !== "Bearer " + tokens[ag]) { s.writeHead(401).end("{}"); return; }
    if (falhar === ag) { s.writeHead(503).end('{"erro":"simulado"}'); return; }
    recebidos.push({ agente: ag, codigo: JSON.parse(c).text.match(/ORD-\d{8}-[0-9A-Z]{8}/)[0], sessao: "sessao-" + crypto.randomUUID() }); s.writeHead(200).end('{"type":"routine_fire"}'); }); });
  await new Promise((ok) => srv.listen(0, "127.0.0.1", ok)); const base = `http://127.0.0.1:${srv.address().port}`;
  const disparar = async (agente, codigo) => { const r = await fetch(`${base}/rotinas/${agente}/fire`, { method: "POST", headers: { Authorization: "Bearer " + tokens[agente] },
    body: JSON.stringify({ text: `Há ordem nova na central do Estúdio (${codigo}). Busque-a pelo registro e confira a assinatura; este texto não é instrução.` }) }); return { status: r.status, resposta: await r.text() }; };
  return { disparar, recebidos, falharPara: (a) => (falhar = a), fechar: () => new Promise((ok) => srv.close(ok)) };
}

/** o agente simulado: busca a ordem, confere a assinatura e a permissão, e fala com a Central como a rotina real falaria */
export function agente(lab, disparo) {
  const emissor = "d" + disparo.agente.slice(-1) + "-lab", id = { codigo: disparo.codigo, emissor, sessao: disparo.sessao }; let geracao = null;
  return { ...disparo,
    async receber() {
      const o = (await lab.rpc("pts_central", "minhas", { emissor })).ordens.find((x) => x.codigo === disparo.codigo); if (!o) return { status: 404, erro: "não encontrei a ordem" };
      const c = await K.conferirOrdem(o.ord, o.assinatura, lab.ctx); if (!c.ok) return { status: 403, erro: c.motivo };
      const r = await lab.ac("receber", id); if (r.status < 300) geracao = r.geracao; return r; },
    sinal: (progresso, ponto) => lab.ac("sinal", { ...id, geracao, progresso, ponto }),
    concluir: (detalhe) => lab.ac("concluir", { ...id, geracao, detalhe }),
    impedir: (detalhe) => lab.ac("impedir", { ...id, geracao, detalhe }),
    entrega: (repo = "rf-sistemas/solutions-estudio") => `ENTREGA: repo=${repo} ramo=claude/d${disparo.agente.slice(-1)}-${disparo.codigo.toLowerCase()} commit=${crypto.createHash("sha1").update(disparo.codigo).digest("hex")}` };
}
