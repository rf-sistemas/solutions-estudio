// D4 · coordenação pela Joana — laboratório: reaproveita o do acionamento (banco descartável, chaves de teste, rotinas em 127.0.0.1).
import { execSync } from "node:child_process"; import crypto from "node:crypto"; import path from "node:path"; import { pathToFileURL } from "node:url"; import assert from "node:assert/strict";
import { montar, rotinas, agente, registroSimulado } from "../../acionamento-d4/laboratorio/lab.mjs";
import { Ordens as K } from "../../acionamento-d4/nucleo/pecas.mjs";
import { coordenar, sugerirJanela } from "../nucleo/coordenador.mjs";
import { montarAutorizacao } from "../cliente/coordenacao-cliente.mjs";
const P = (...x) => import(pathToFileURL(path.join(process.env.D4_PECAS, ...x)).href);
export const { assinarPasskey, CHAVE_TESTE, outraChave } = await P("joana-estudio-d4/testes/apoio/assinar.mjs");
export const { rotaEstudioJoana } = await P("joana-estudio-d4/rota/estudio-joana.ts");
export const Joana = await P("protocolo/joana-integral/v17/funcao/nucleo.mjs");
export const ANA = "00000000-0000-4000-a000-00000000a001", BRUNO = "00000000-0000-4000-a000-00000000b002", LOGIN = "00000000-0000-4000-a000-00000000d0a1";
export const D = (n) => (n === 1 ? "dev1-claude" : "desenvolvedor-" + n), sha = (t) => crypto.createHash("sha256").update(t).digest("hex"), sha1 = (t) => crypto.createHash("sha1").update(t).digest("hex");
export const item = (n, titulo = "Ajustar o botão Consultar", x = {}) => ({ para: D(n), tipo: "executar", titulo, instrucao: "Trocar a cor do botão Consultar para azul.\nPronto quando a tela de teste mostrar a cor nova.", prioridade: 3, ...x });
const canal = { id: "rotina", modo: "rotina_api", papel: "unico", configurado: true, habilitado: { valor: true, fonte: "SIMULADO" } };
let nb = 0;
/** HIPÓTESE de laboratório: D4–D8 ativos e D3 desbloqueado. No HML real os seis estão bloqueados ou propostos (decisão do Renato). */
export async function novo({ d3 = true, ligado = true, aceitar = true, base = process.env.CO_BASE ?? "cobase", registro } = {}) {
  const db = `co_${process.pid}_${++nb}`; execSync(`${process.env.D4_PSQL} -q -c "create database ${db} template ${base}"`);
  const reg = registro ?? registroSimulado(); for (const a of reg) if ([D(1), D(3)].includes(a.id)) { a.situacao = "ativo"; a.canais = [canal]; a.limites = { ...a.limites, bloqueado: a.id === D(3) ? !d3 : false }; }
  const l = await montar(db, { registro: reg, tarefas: [] }), rot = await rotinas(), centrais = [];
  if (d3) await l.run(`update pts_hml.config set valor = jsonb_set(valor, '{desenvolvedor-3,bloqueado}', 'false') where chave = 'central_politica'`);
  await l.run(`insert into pts_hml.config (chave, valor) values ('d4_coordenacao', '${JSON.stringify({ ligado, login_joana: LOGIN, aceitar_sem_ed25519: aceitar })}')`);
  const co = (op, p) => l.rpc("pts_d4_coordenacao", op, p), ej = (op, p) => l.rpc("estudio_joana", op, p);
  const conferirPasskey = (corpo, a) => K.conferirPasskey(CHAVE_TESTE, corpo, a);
  const disparar = async (a, c) => { if (/-[4-8]$/.test(a)) return rot.disparar(a, c); centrais.push({ agente: a, codigo: c }); return { status: 200, resposta: "{}" }; };
  const L = Object.assign(l, { db, rot, centrais, co, ej, conferirPasskey,
    rodar: (o = {}) => coordenar({ rpc: l.rpc, assinar: l.assinar, disparar, conferirPasskey, ...o.portas }, { registro: reg, ...o }),
    /** a tela: rota do canal com o login da pessoa */
    http: async (metodo, caminho, corpo, pessoa = ANA, o = {}) => { const r = await rotaEstudioJoana(metodo, "http://x/estudio/v1/pedidos" + caminho, corpo === undefined ? null : JSON.stringify(corpo), { id: pessoa, nome: "Fictício" }, ej, undefined, async () => null, undefined, undefined,
      "coordenacao" in o ? o.coordenacao : { rpc: co, conferir: conferirPasskey }); return { status: r.status, ...r.corpo }; },
    async pedir(texto = "Preciso que o botão Consultar fique azul na tela de teste.", pessoa = ANA) { const r = await L.http("POST", "", { pedido_id: "ped-" + crypto.randomBytes(12).toString("hex"), projeto: "teste", texto }, pessoa); assert.equal(r.status, 201, JSON.stringify(r)); return { prot: r.protocolo, seq: await L.ultima(r.protocolo) }; },
    ultima: async (prot) => Number(await l.run(`select max(seq) from estudio_joana.eventos where protocolo = '${prot}' and autor = 'solicitante'`)),
    falar: (prot, texto) => L.http("POST", `/${prot}/mensagens`, { idem: "msg-" + crypto.randomBytes(12).toString("hex"), texto }),
    responde: async (prot, texto = "Certo, analisei e propus as ordens.") => { const seq = await L.ultima(prot), r = await ej("responder", { login_mcp: LOGIN, protocolo: prot, idem: "res-" + crypto.randomBytes(12).toString("hex"), texto, responde_a: seq }); assert.ok([200, 201].includes(r.status), JSON.stringify(r)); },
    propor: (c, itens = [item(6)], x = {}) => co("propor", { protocolo: c.prot, seq: c.seq, login_mcp: LOGIN, resumo: "Deixar o botão Consultar azul.", itens, ...x }),
    async autorizar(prot, { assinar = assinarPasskey, pessoa = ANA, em, muda = (x) => x } = {}) { const v = await L.http("GET", `/${prot}/ordens`, undefined, pessoa); const p = v.propostas[0], a = await montarAutorizacao(p, em ? { em } : {}); return L.http("POST", `/${prot}/ordens/autorizar`, muda({ ...a, assinatura: assinar(a.corpo) }), pessoa); },
    async pronto(itens, x) { const c = await L.pedir(); await L.responde(c.prot); const p = await L.propor(c, itens, x); assert.equal(p.status, 201, JSON.stringify(p)); const a = await L.autorizar(c.prot); assert.equal(a.status, 201, JSON.stringify(a)); return { ...c, prp: p.proposta }; },
    itens: (prp) => l.run(`select coalesce(jsonb_agg(jsonb_build_object('tarefa', tarefa, 'n', n) order by n), '[]') from pts_hml.d4_co_itens where proposta = '${prp}'`).then(JSON.parse),
    /** o Renato assina a janela sugerida, pela porta que já existe */
    async janela(prp) { const its = await L.itens(prp), pr = JSON.parse(await l.run(`select itens from pts_hml.d4_co_propostas where codigo = '${prp}'`)), pol = JSON.parse(await l.run("select pts_hml.cfg('central_politica')"));
      const s = sugerirJanela(its.map((i) => ({ tarefa: i.tarefa, para: pr[i.n - 1].para })), pol); assert.ok(s.texto, JSON.stringify(s)); const t = K.lerJanela({ texto: s.texto, tarefa: its[0].tarefa, emitida_em: new Date().toISOString(), expira_em: new Date(Date.now() + 8 * 36e5).toISOString(), classe: "janela", emissor: "renato.couto" });
      const q = Object.fromEntries(s.texto.split(" | ")[0].replace("JANELA/2 ", "").split(" ").map((z) => z.split("=")).map(([a, n]) => [a, Number(n)])); const r = await l.abrirJanela(q, its.map((i) => i.tarefa)); assert.equal(r.status, 201, JSON.stringify(r)); return { sugestao: s.texto, lida: t }; },
    ordens: async (prp) => JSON.parse(await l.run(`select coalesce(jsonb_agg(jsonb_build_object('codigo', o.ordem_id, 'id', o.id, 'para', o.para, 'tipo', o.tipo, 'estado', o.estado, 'texto', o.texto, 'tarefa', o.tarefa, 'demanda', c.demanda) order by o.id), '[]') from pts_hml.d4_co_ordens c join pts_hml.ordens o on o.ordem_id = c.codigo where c.proposta = '${prp}'`)),
    async entrega(r = rot.recebidos.at(-1)) { const a = agente(l, r); assert.equal((await a.receber()).status, 201); const x = await a.concluir("Feito.\n" + a.entrega()); assert.equal(x.status, 201, JSON.stringify(x)); return { codigo: r.codigo, commit: sha1(r.codigo) }; },
    fase: (codigo, emissor, detalhe, fase = "conclusao") => l.rpc("pts_central", "fase", { codigo, emissor, fase, sessao: "sessao-central", detalhe }),
    async parecer(v = "APROVADO", x = {}) { const c = x.codigo ?? centrais.filter((y) => y.agente === D(3)).at(-1).codigo, t = await l.run(`select texto from pts_hml.ordens where ordem_id = '${c}'`), commit = x.commit ?? t.match(/commit=([0-9a-f]{40}) execucao/)[1];
      const r = await L.fase(c, "d3-hml", `PARECER: ${v} ordem=${c} commit=${commit} parecer=rf-sistemas/solutions-tests@${"e".repeat(40)}/pareceres/${c}.md sha256=${sha(c)}\nDetalhes no parecer.`); assert.equal(r.status, 201, JSON.stringify(r)); return c; },
    conversa: async (prot) => (await L.http("GET", "/" + prot)).eventos, avisos: async (prot) => (await L.conversa(prot)).filter((e) => e.autor === "joana" && e.tipo === "resposta_joana").map((e) => e.texto),
    conta: async (q) => Number(await l.run("select count(*) from " + q)) });
  return L;
}
