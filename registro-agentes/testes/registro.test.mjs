// Registro de Agentes — testes (DEV102, D7). Rodar da raiz do solutions-estudio:  node --test registro-agentes/testes/
// Sem rede e sem dependências. Cada mutação desliga UMA regra e precisa ser recusada; os fluxos (entrada, rotação, revogação) precisam passar.
import test from "node:test"; import assert from "node:assert/strict";
import fs from "node:fs"; import path from "node:path"; import crypto from "node:crypto"; import { fileURLToPath } from "node:url";
import * as R from "../registro-core.mjs";
import { passkeyDeTeste, semObservacao } from "./apoio.mjs";
import { carregar, validarTudo, jsonDoSql, alcanceDoTs } from "../registro.mjs";

const DIR = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const RAIZ = path.resolve(DIR, "..");
const { escopo, agentes } = carregar(DIR);
const copia = (x) => JSON.parse(JSON.stringify(x));
const ag = (id) => copia(agentes.find((a) => a.id === id));
const erros = (a) => R.validarAgente(a, escopo, `${a.id}.json`);
const recusa = (a, trecho) => { const e = erros(a); assert.ok(e.some((m) => m.includes(trecho)), `esperava erro com "${trecho}", veio: ${JSON.stringify(e)}`); };
const par = () => {
  const s = crypto.generateKeyPairSync("ed25519"), c = crypto.generateKeyPairSync("x25519");
  const pem = (k) => k.export({ type: "spki", format: "pem" });
  return { assinatura_ed25519: pem(s.publicKey), cifra_x25519: pem(c.publicKey), privada: s.privateKey.export({ type: "pkcs8", format: "pem" }) };
};
const ev = (a, acao, em, detalhe = "teste") => a.historico.push({ seq: a.historico.length + 1, em, acao, por: "Renato (teste)", ref: "teste", detalhe });

test("R1 os cadastros reais (D1 a D8; entrega 5: D4, D6 e D8 entram como propostos; 22/12: a IAP entra como sistema) validam, sozinhos e em conjunto", () => {
  const r = validarTudo(DIR);
  assert.deepEqual(r.erros, []); assert.equal(r.agentes, 9);
});

test("R2 central_politica gerada = a do SQL da JANELA/2 (G1EB1T) no main", () => {
  const sql = fs.readFileSync(path.join(RAIZ, "supabase/pts_hml_janela2_g1eb1t.sql"), "utf8");
  assert.deepEqual(R.gerarPolitica(agentes), jsonDoSql(sql, "central_politica"));
});

test("R3 central_prazo_agente gerado = o do canal do D3 (maestro-canal db30940, central/prazo-por-agente.sql)", () => {
  // cópia literal do valor inserido pelo SQL do maestro-canal (repositório privado, fora deste); o comparar confere contra o arquivo real
  const fonte = `insert into pts_hml.config (chave, valor) values ('central_prazo_agente', '{"desenvolvedor-3": {"prazo_sessao_min": 45, "sem_recebida_min": 25}}'::jsonb)`;
  assert.deepEqual(R.gerarPrazo(agentes, escopo), jsonDoSql(fonte, "central_prazo_agente"));
});

test("R4 delegação gerada = delegacoes.joana de custodia/chaves-ordens.json", () => {
  const dj = JSON.parse(fs.readFileSync(path.join(RAIZ, "custodia/chaves-ordens.json"), "utf8")).delegacoes.joana, g = R.gerarDelegacao(agentes, escopo);
  assert.deepEqual([...g.para].sort(), [...dj.para].sort()); assert.deepEqual(g.tipos_por_agente, dj.tipos_por_agente);
});

test("R5 ALCANCE gerado = o do roteamento.ts do D1 (8eb7f9b): repositório só de canal não entra (revisão R-1)", () => {
  const ts = `export const ALCANCE: Record<string, Alcance> = {
  "dev1-claude": { alcanca: ["rf-sistemas/solutions-estudio"], nao_alcanca: ["rf-sistemas/solutions-tests"],
  "desenvolvedor-3": { alcanca: ["rf-sistemas/solutions-tests"], nao_alcanca: [],
  "desenvolvedor-2": { alcanca: [], nao_alcanca: [], evidencia: "x" },`; // trechos literais de mcp-estudio-v21/roteamento.ts em 8eb7f9b
  const f = alcanceDoTs(ts), g = R.gerarAlcance(agentes);
  assert.deepEqual(Object.keys(g).sort(), Object.keys(f).sort());
  for (const k of Object.keys(f)) {
    assert.deepEqual(g[k].nao_alcanca, f[k].nao_alcanca);
    for (const r of f[k].alcanca) assert.ok(g[k].alcanca.includes(r), `${k} perdeu ${r}`);
  }
  for (const k of Object.keys(f)) assert.deepEqual([...g[k].alcanca].sort(), [...f[k].alcanca].sort());
});

test("R6 impressão = fórmula da ponte v2 (confere com dev1-rotina.json publicado)", () => {
  const j = JSON.parse(fs.readFileSync(path.join(RAIZ, "ponte/v2/chaves/dev1-rotina.json"), "utf8"));
  assert.equal(R.impressao(j.assinatura_ed25519, j.cifra_x25519), j.impressao);
});

test("R7 agentes propostos (D5, D7) não entram na Central, no roteamento nem na delegação", () => {
  for (const id of ["desenvolvedor-5", "desenvolvedor-7"]) {
    for (const g of [R.gerarPolitica(agentes), R.gerarAlcance(agentes), R.gerarPrazo(agentes, escopo)]) assert.ok(!(id in g));
    assert.ok(!R.gerarDelegacao(agentes, escopo).para.includes(id));
  }
});

// ---------------- fluxos que precisam passar ----------------
test("F1 entrada de um desenvolvedor novo só com cadastro: proposto → ativo, sem mudar código", () => {
  const novo = ag("desenvolvedor-7"); Object.assign(novo, { id: "desenvolvedor-9", apelido: "D9", emissor_pts: "d9-hml" });
  novo.identidades = [{ ...novo.identidades[0], nome: "d9-rotina" }]; novo.alcance[0].escrita_ramos = ["claude/d9-*"]; delete novo.presenca_hml; semObservacao(novo); novo.alcance = [novo.alcance[0]]; // a leitura do HML era do D7
  novo.operacao.ramos = { trabalho: ["claude/d9-*"], entrega: "claude/d9-{ordem}", repositorios_entrega: ["rf-sistemas/solutions-estudio"] };
  assert.deepEqual(R.validarAgente(novo, escopo, "desenvolvedor-9.json"), []);
  const base = [...agentes, copia(novo)];
  const k = par(), d = novo.identidades[0];
  Object.assign(d, { estado: "ativa", assinatura_ed25519: k.assinatura_ed25519, cifra_x25519: k.cifra_x25519, impressao: R.impressao(k.assinatura_ed25519, k.cifra_x25519), criada_em: "2026-12-22T12:10:00Z", fonte: "registro-agentes (teste)" });
  novo.alcance[0].prova = { ref: "prova de alcance RA-D9 (teste)", em: "2026-12-22T12:20:00Z" };
  Object.assign(novo, { situacao: "ativo" });
  novo.canais = [{ id: "rotina-d9", modo: "rotina_api", papel: "unico", configurado: true, habilitado: { valor: true, fonte: "teste", conferido_em: "2026-12-22T12:30:00Z" }, interruptor: "teste", repositorio: null, ref: null, chave: null, identidade: "d9-rotina" }];
  novo.limites = { ...novo.limites, bloqueado: false, obs: "liberado (teste)" }; delete novo.limites.motivo;
  ev(novo, "alcance", "2026-12-22T12:30:00Z"); ev(novo, "canal", "2026-12-22T12:30:00Z");
  const pk = passkeyDeTeste(); pk.autorizar(novo, "ativacao", "2026-12-22T12:30:00Z"); // C-4: ativar exige passkey, não texto
  assert.deepEqual(R.validarAgente(novo, escopo, "desenvolvedor-9.json"), []);
  const atual = [...agentes, novo];
  assert.deepEqual(R.validarConjunto(atual), []); assert.deepEqual(R.compararComBase(base, atual, { passkey: pk.chave }), []);
  assert.ok(R.compararComBase(base, atual, {}).some((m) => m.includes("ampliação sem autorização verificável")), "sem a passkey informada, a ativação é recusada");
  assert.equal(R.gerarPolitica(atual)["desenvolvedor-9"].bloqueado, false);
  assert.deepEqual(R.gerarAlcance(atual)["desenvolvedor-9"].alcanca, ["rf-sistemas/solutions-estudio"]);
  assert.deepEqual(R.gerarDelegacao(atual, escopo).tipos_por_agente["desenvolvedor-9"], ["informar", "parar"]);
});

test("F2 rotação de chave: a antiga fica como substituida, a nova entra, o histórico só cresce", () => {
  const a = ag("dev1-claude"), k = par(), i = a.identidades.findIndex((d) => d.estado === "ativa");
  a.identidades[i] = { ...a.identidades[i], estado: "substituida", encerrada_em: "2026-12-22T12:30:00Z", motivo: "rotação programada (teste)" };
  a.identidades.push({ nome: "dev1-rotina", estado: "ativa", assinatura_ed25519: k.assinatura_ed25519, cifra_x25519: k.cifra_x25519, impressao: R.impressao(k.assinatura_ed25519, k.cifra_x25519), criada_em: "2026-12-22T12:30:00Z", valida_ate: null, encerrada_em: null, motivo: null, fonte: "teste" });
  const pk = passkeyDeTeste(); pk.autorizar(a, "rotacao_chave", "2026-12-22T12:30:00Z"); // identidade nova ativa = ampliação (C-4)
  assert.deepEqual(erros(a), []);
  assert.deepEqual(R.compararComBase(agentes, agentes.map((x) => (x.id === a.id ? a : x)), { passkey: pk.chave }), []);
});

test("F3 revogação: identidades revogadas, canal desligado, bloqueado e registrado; o agente continua no registro", () => {
  const a = semObservacao(ag("desenvolvedor-2"));
  a.situacao = "revogado"; a.limites.motivo = "revogado (teste)"; delete a.canais[0].irregularidade;
  a.canais = a.canais.map((c) => ({ ...c, configurado: false, habilitado: { valor: false, fonte: "desligado na revogação (teste)", conferido_em: "2026-12-22T12:30:00Z" } }));
  a.identidades = a.identidades.map((d) => ({ ...d, estado: "revogada", encerrada_em: "2026-12-22T12:30:00Z", motivo: "revogação (teste)" }));
  ev(a, "revogacao", "2026-12-22T12:30:00Z");
  assert.deepEqual(erros(a), []);
  const atual = agentes.map((x) => (x.id === a.id ? a : x));
  assert.deepEqual(R.compararComBase(agentes, atual), []);
  assert.ok(!R.gerarDelegacao(atual, escopo).para.includes("desenvolvedor-2"));
  assert.ok(!("desenvolvedor-2" in R.gerarAlcance(atual)));
});

// ---------------- mutações: cada uma precisa ser recusada ----------------
const M = [
  ["M01 repositório fora do escopo do Estúdio", (a) => a.alcance.push({ repositorio: "rf-sistemas/cliente-qualquer", leitura: true, escrita_ramos: [], canal_ramos: [], prova: null }), "fora do escopo"],
  ["M02 maestro-executor no alcance (B-4)", (a) => a.alcance.push({ repositorio: "rf-sistemas/maestro-executor", leitura: true, escrita_ramos: [], canal_ramos: [], prova: null }), "proibido"],
  ["M03 escrita no main", (a) => a.alcance[0].escrita_ramos.push("main"), "escrita só em"],
  ["M04 escrita em ramo protegido com prefixo válido", (a) => { a.alcance[0].escrita_ramos.push("entrega/*"); a.alcance[0].repositorio = "rf-sistemas/maestro-canal"; a.alcance[0].canal_ramos = []; }, "ramo protegido"],
  ["M05 ramo claude/ de outro agente", (a) => a.alcance[0].escrita_ramos.push("claude/d3-x"), "exclusivo do agente"],
  ["M06 padrão amplo demais", (a) => a.alcance[0].escrita_ramos.push("claude/**"), "amplo demais"],
  ["M07 ramo de canal inexistente", (a) => a.alcance[0].canal_ramos.push("main"), "não é ramo de canal"],
  ["M08 impressão adulterada", (a) => { a.identidades[1].impressao = "0".repeat(32); }, "impressão não confere"],
  ["M09 chave privada no registro", (a) => { a.identidades[1].assinatura_ed25519 = par().privada; }, "PRIVADA"],
  ["M10 chave X25519 no lugar da Ed25519", (a) => { a.identidades[1].assinatura_ed25519 = a.identidades[1].cifra_x25519; }, "não é Ed25519"],
  ["M11 teto_24h acima do limite duro", (a) => { a.limites.teto_24h = 25; }, "teto_24h"],
  ["M12 max_janela acima de 12", (a) => { a.limites.max_janela = 13; a.limites.teto_24h = 20; }, "max_janela deve"],
  ["M13 max_janela maior que o teto", (a) => { a.limites.teto_24h = 4; a.limites.max_janela = 6; }, "maior que teto"],
  ["M14 custo negativo", (a) => { a.limites.custo_brl_acionamento = -1; }, "custo_brl_acionamento"],
  ["M15 bloqueado sem motivo", (a) => { a.limites.bloqueado = true; delete a.limites.motivo; }, "precisa de motivo"],
  ["M16 ativo com escrita sem prova de alcance", (a) => { a.alcance[0].prova = null; }, "prova de alcance"],
  ["M17 histórico com seq quebrado", (a) => { a.historico[1].seq = 9; }, "seq deve ser 2"],
  ["M18 histórico fora de ordem no tempo", (a) => { a.historico[1].em = "2026-01-01T00:00:00Z"; }, "fora de ordem"],
  ["M19 evento sem autorização (ref)", (a) => { a.historico[1].ref = ""; }, "por e ref"],
  ["M20 campo desconhecido", (a) => { a.admin = true; }, "campo desconhecido"],
  ["M21 canal habilitado com identidade não ativa", (a) => { a.canais[0].identidade = "dev1-claude"; }, "não está ativa"],
  ["M22 duas identidades ativas com o mesmo nome", (a) => { a.identidades[2].nome = "dev1-rotina"; a.identidades[2].estado = "ativa"; }, "duas identidades ativas"],
  ["M23 identidade revogada sem data", (a) => { a.identidades[0].encerrada_em = null; }, "encerrada_em e motivo"],
  ["M24 revogado sem evento de revogação", (a) => { a.situacao = "revogado"; a.limites.bloqueado = true; a.limites.motivo = "x"; a.canais[0].habilitado = { valor: false, fonte: "x", conferido_em: "2026-12-22T00:00:00Z" }; a.identidades.forEach((d) => { d.estado = "revogada"; d.encerrada_em = "2026-12-22T00:00:00Z"; d.motivo = "x"; }); }, "última ação"],
];
for (const [nome, mudar, trecho] of M) test(nome, () => { const a = ag("dev1-claude"); mudar(a); recusa(a, trecho); });

test("M25 proposto desbloqueado ou com ordem de execução", () => {
  const a = ag("desenvolvedor-7"); a.limites.bloqueado = false; recusa(a, "precisa estar bloqueado");
  const b = ag("desenvolvedor-7"); b.ordens.tipos.push("executar"); recusa(b, "proposto só recebe");
});
test("M26 auditor recebendo executar (R-PTS-09)", () => { const a = ag("desenvolvedor-3"); a.ordens.tipos.unshift("executar"); recusa(a, "auditor não recebe"); });
test("M27 canal mcanal configurado sem tag protegida", () => { const a = ag("desenvolvedor-3"); a.canais[0].ref = null; recusa(a, "sem a declaração completa do modo mcanal"); });
test("M28 pendente com chave", () => { const a = ag("desenvolvedor-7"); a.identidades[0].impressao = "a".repeat(32); recusa(a, "pendente não tem chave"); });

test("M29 conjunto: emissor ou impressão repetidos entre agentes", () => {
  const a = ag("desenvolvedor-2"); a.emissor_pts = "d3-hml";
  assert.ok(R.validarConjunto(agentes.map((x) => (x.id === a.id ? a : x))).some((m) => m.includes("emissor_pts")));
  const b = ag("desenvolvedor-2"); b.identidades[0] = copia(ag("desenvolvedor-3").identidades[1]);
  assert.ok(R.validarConjunto(agentes.map((x) => (x.id === b.id ? b : x))).some((m) => m.includes("impressao")));
});

test("M30 base: histórico reescrito, mudança sem evento, cadastro apagado, revogado que volta", () => {
  const trocar = (a) => agentes.map((x) => (x.id === a.id ? a : x));
  const h = ag("dev1-claude"); h.historico[1].detalhe = "reescrito"; assert.ok(R.compararComBase(agentes, trocar(h)).some((m) => m.includes("histórico reescrito")));
  const l = ag("dev1-claude"); l.limites.teto_24h = 6; assert.ok(R.compararComBase(agentes, trocar(l)).some((m) => m.includes("limites mudou")));
  const al = ag("desenvolvedor-3"); al.alcance.pop(); assert.ok(R.compararComBase(agentes, trocar(al)).some((m) => m.includes("alcance mudou")));
  assert.ok(R.compararComBase(agentes, agentes.filter((x) => x.id !== "desenvolvedor-2")).some((m) => m.includes("apagado")));
  const v = ag("desenvolvedor-3"); v.identidades[0].estado = "ativa"; ev(v, "rotacao_chave", "2026-12-22T00:00:00Z");
  assert.ok(R.compararComBase(agentes, trocar(v)).some((m) => m.includes("encerrada voltou")));
  const rev = ag("desenvolvedor-2"); rev.situacao = "revogado";
  const volta = ag("desenvolvedor-2"); volta.situacao = "suspenso"; ev(volta, "reativacao", "2026-12-23T00:00:00Z");
  assert.ok(R.compararComBase(trocar(rev), trocar(volta)).some((m) => m.includes("não volta")));
});
