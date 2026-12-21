// maestro_sugestoes — testes. Uso: REGISTRO=<dir com registro-agentes/ do D7 da249c4> LEITURA=<leitura-hml-20261221.json do solutions-tests> node --test sugestoes.test.mjs
import test from "node:test"; import assert from "node:assert/strict";
import fs from "node:fs"; import path from "node:path"; import { fileURLToPath, pathToFileURL } from "node:url";
import { maestroSugestoes, estadoDosAgentes } from "./sugestoes.mjs";
import { distribuir } from "../distribuicao/distribuicao.mjs";
import { DESENVOLVEDORES, ESPECIALIDADES, simulado, H, ord } from "../distribuicao/cenarios.mjs";
import { classificarFila, conferirDuplicidade } from "../../../autonomia-d4/fila/classificar.mjs";
import { lerEntrega } from "../../../autonomia-d4/coordenacao/proximo-passo.mjs";
const AQUI = path.dirname(fileURLToPath(import.meta.url)), REG = process.env.REGISTRO;
const { avaliarAcionamento } = await import(pathToFileURL(path.join(REG, "registro-agentes/registro-core.mjs")).href);
const dep = { avaliarAcionamento, classificarFila, conferirDuplicidade, lerEntrega, distribuir };
const real = await import(pathToFileURL(path.join(AQUI, "simulacao-real.mjs")).href);

// ---------- retrato sintético mínimo: X1 com TODAS as provas positivas ----------
const AG = new Date(H(10));
const devs = [{ id: "x1", apelido: "X1" }, { id: "x2", apelido: "X2" }];
const base = (o = {}) => ({
  desenvolvedores: devs, especialidades: { x1: { areas: ["backend"] }, x2: { areas: ["backend"] } },
  registro: [simulado("x1", "X1", "executor", ["executar"]), simulado("x2", "X2", "executor", ["executar"])],
  painel: { ordens: [], canais: [{ agente: "x1", tipo: "claude_code_api", ativo: true, limite_dia: 12, acionamentos_24h: 0 }, { agente: "x2", tipo: "claude_code_api", ativo: true, limite_dia: 12, acionamentos_24h: 0 }] },
  janela: { aberta: { janela: "ORD-20261221-JANELA01", agentes: { x1: 2, x2: 2 }, escopo: null, fim: H(12) }, saldos: { x1: { pode: true, motivo: null }, x2: { pode: true, motivo: null } } },
  tarefas: [], decisoes: [], lido_em: { painel: H(10), janela: H(10), tarefas: H(10), decisoes: H(10) }, demandas: [], ...o });
const est = (f) => Object.fromEntries(estadoDosAgentes(f, dep, AG).map((a) => [a.dev, a.estado]));

test("MS-1 retrato REAL do HML: ninguém disponível; estados por agente; nenhuma sugestão", () => {
  const r = real.resultado, e = Object.fromEntries(r.agentes.map((a) => [a.dev, a.estado]));
  assert.deepEqual(e, { D1: "aguardando_decisao", D2: "aguardando_decisao", D3: "canal_inativo", D4: "sem_cadastro", D5: "canal_inativo", D6: "sem_cadastro", D7: "canal_inativo", D8: "sem_cadastro" });
  assert.equal(r.sugestoes.length, 0); assert.equal(r.agentes.length, 8);
  for (const a of r.agentes) { assert.ok(a.motivo.length > 0); assert.ok(a.proximas_acoes.length > 0, a.dev + " sem próxima ação"); }
});
test("MS-2 com todas as provas positivas o agente é disponível (controle positivo)", () => { assert.deepEqual(est(base()), { X1: "disponivel", X2: "disponivel" }); });
test("MS-3 regra-mãe: sem atividade NÃO basta — tirar QUALQUER prova positiva derruba o 'disponível'", () => {
  const casos = {
    "canal desligado": base({ painel: { ...base().painel, canais: base().painel.canais.map((c) => ({ ...c, ativo: false })) } }),
    "sem canal na Central": base({ painel: { ordens: [], canais: [] } }),
    "Central não pode (sem janela)": base({ janela: { aberta: null, saldos: { x1: { pode: false, motivo: "sem_janela" }, x2: { pode: false, motivo: "sem_janela" } } } }),
    "sem saldo do agente": base({ janela: { ...base().janela, saldos: {} } }),
    "Registro suspenso": base({ registro: base().registro.map((a) => ({ ...a, situacao: "suspenso" })) }),
    "Registro canal desconhecido": base({ registro: base().registro.map((a) => ({ ...a, canais: [{ ...a.canais[0], habilitado: { valor: "desconhecido" } }] })) }),
    "leitura velha (30 min)": base({ lido_em: { painel: H(9.5), janela: H(9.5), tarefas: H(10), decisoes: H(10) } }),
    "painel não lido": base({ painel: null }), "janela não lida": base({ janela: null }), "Registro não lido": base({ registro: null }),
    "tarefas não lidas": base({ tarefas: null }), "decisões não lidas": base({ decisoes: null }),
  };
  for (const [nome, f] of Object.entries(casos)) for (const [dev, e] of Object.entries(est(f))) assert.notEqual(e, "disponivel", `${nome}: ${dev} ficou disponível`);
});
test("MS-4 cada falta cai no estado certo (canal inativo × desconhecido)", () => {
  assert.equal(est(base({ painel: { ...base().painel, canais: base().painel.canais.map((c) => ({ ...c, ativo: false })) } })).X1, "canal_inativo");
  assert.equal(est(base({ janela: { aberta: null, saldos: { x1: { pode: false, motivo: "sem_janela" }, x2: { pode: false, motivo: "sem_janela" } } } })).X1, "canal_inativo");
  assert.equal(est(base({ painel: null })).X1, "situacao_desconhecida");
  assert.equal(est(base({ lido_em: { painel: H(9.5), janela: H(9.5), tarefas: H(10), decisoes: H(10) } })).X1, "situacao_desconhecida");
  assert.equal(est(base({ registro: null })).X1, "situacao_desconhecida");
  // janela aberta e Registro acionável, mas a Central recusa agora (intervalo): o saldo da Central sozinho segura
  const intervalo = base({ janela: { ...base().janela, saldos: { x1: { pode: false, motivo: "intervalo" }, x2: { pode: true, motivo: null } } } });
  const r = estadoDosAgentes(intervalo, dep, AG).find((a) => a.dev === "X1"); assert.equal(r.estado, "canal_inativo"); assert.match(r.motivo, /Central: intervalo/);
});
test("MS-5 sem cadastro só com as DUAS fontes lidas; cadastro numa fonte só = desconhecida", () => {
  const sem = base({ registro: [base().registro[0]], painel: { ordens: [], canais: [base().painel.canais[0]] } });
  assert.equal(est(sem).X2, "sem_cadastro");
  assert.equal(est({ ...sem, registro: null }).X2, "situacao_desconhecida");
  const soCentral = base({ registro: [base().registro[0]] });   // X2 tem canal na Central mas não está no Registro
  assert.equal(est(soCentral).X2, "situacao_desconhecida");
  assert.match(estadoDosAgentes(soCentral, dep, AG).find((a) => a.dev === "X2").motivo, /tem canal na Central mas não está no Registro/);
});
test("MS-6 trabalhando: ordem em andamento vence canal desligado; pendente válida já destinada também ocupa", () => {
  const f = base({ painel: { ordens: [ord(1, "x1", "TSK-20261221-ZZZ001", "executar", "execucao", "recebida", 9, { atividade: [{ fase: "recebida", em: H(9.9) }] })],
    canais: base().painel.canais.map((c) => ({ ...c, ativo: false })) } });
  assert.equal(est(f).X1, "trabalhando");
  const p = base({ painel: { ...base().painel, ordens: [ord(2, "x1", "TSK-20261221-ZZZ002", "executar", "execucao", "pendente", 9.9)] } });
  assert.equal(est(p).X1, "trabalhando");
});
test("MS-7 aguardando decisão: ordem impedida ou decisão pendente do Renato em tarefa que executa", () => {
  const imp = base({ painel: { ...base().painel, ordens: [ord(3, "x1", "TSK-20261221-ZZZ003", "executar", "execucao", "impedida", 8, { atividade: [{ fase: "impedimento", detalhe: "texto livre secreto", em: H(8.5) }] })] } });
  assert.equal(est(imp).X1, "aguardando_decisao");
  const dec = base({ tarefas: [{ id: "TSK-20261221-ZZZ004", executor: "x1", revisor: "x2", estado: "atribuida" }], decisoes: [{ id: 99, tarefa: "TSK-20261221-ZZZ004", motivo: "agente_parado" }] });
  const e = est(dec); assert.equal(e.X1, "aguardando_decisao"); assert.equal(e.X2, "disponivel");   // o revisor não fica preso por decisão do executor
});
test("MS-8 sugestão só para disponível: a mesma demanda vai para X1 disponível e nunca para X2 com canal desligado", () => {
  const dm = [{ id: "Z-1", titulo: "z", prioridade: 1, criada_em: H(1), tarefa: "TSK-20261221-ZZZ005", finalidade: "execucao", area: "backend", tipo: "executar" }];
  const f = base({ demandas: dm, painel: { ordens: [], canais: [base().painel.canais[0], { ...base().painel.canais[1], ativo: false }] } });
  const r = maestroSugestoes(f, dep, AG);
  assert.deepEqual(r.sugestoes.map((s) => s.agente), ["x1"]);
  const g = base({ demandas: dm, painel: { ordens: [], canais: base().painel.canais.map((c) => ({ ...c, ativo: false })) } });
  assert.deepEqual(maestroSugestoes(g, dep, AG).sugestoes, []);
});
test("MS-9 projeção fechada (padrão da ferramenta): texto livre do banco não sai; com textoLivre sai", () => {
  const f = base({ painel: { ...base().painel, ordens: [ord(3, "x1", "TSK-20261221-ZZZ003", "executar", "execucao", "impedida", 8, { atividade: [{ fase: "impedimento", detalhe: "texto livre secreto", em: H(8.5) }] })] },
    janela: { aberta: null, saldos: { x1: { pode: false, motivo: "bloqueado", bloqueado: true, motivo_bloqueio: "política secreta", detalhe: "detalhe secreto" }, x2: { pode: false, motivo: "sem_janela", detalhe: "outro secreto" } } } });
  const fechado = JSON.stringify(maestroSugestoes(f, dep, AG));
  for (const x of ["texto livre secreto", "política secreta", "detalhe secreto", "outro secreto"]) assert.ok(!fechado.includes(x), x);
  assert.ok(JSON.stringify(maestroSugestoes(f, dep, AG, { textoLivre: true })).includes("texto livre secreto"));
  const proj = JSON.stringify(real.resultadoFerramenta);
  assert.ok(!/DESTINAT|impedimento:/.test(proj), "projeção do retrato real vazou texto livre de ordem");
});
test("MS-10 só leitura: o núcleo não importa rede nem banco; a ferramenta só chama as 4 leituras e é registrada sem escrita", () => {
  const nucleo = fs.readFileSync(path.join(AQUI, "sugestoes.mjs"), "utf8");
  assert.ok(!/^\s*import\s/m.test(nucleo) && !/fetch\(|\.rpc\(|createClient|insert|update\(|delete\(/.test(nucleo));
  const fer = fs.readFileSync(path.join(AQUI, "ferramenta.ts"), "utf8");
  const nomes = [...fer.matchAll(/\["(pts_[a-z_0-9]+)", \{ (?:op|p_acao): "([a-z_]+)"/g)].map((m) => m[1] + ":" + m[2]);
  assert.deepEqual(nomes, ["pts_central:painel", "pts_central_janela:situacao", "pts_hml_joana:listar", "pts_hml_joana:decisoes",
    "pts_central_d4:historico_tarefa", "pts_central_d4:parecer_autenticado"]);   // as duas últimas só com o parâmetro tarefa (ligação do piloto)
  const chamadas = [...fer.matchAll(/rpc\("([a-z_0-9]+)", \{ op: "([a-z_]+)"/g)].map((m) => m[1] + ":" + m[2]);
  assert.deepEqual([...new Set(chamadas)].sort(), ["pts_central_d4:historico_tarefa", "pts_central_d4:parecer_autenticado"]);
  assert.ok(!/"(emitir|avaliar|abrir|encerrar|ciclo|retomar|cancelar|pedir_decisao|criar|nota|autorizacao_registrar)"/.test(fer.replace(/\/\/.*$|"Maestro \(só leitura\)[^"]*"|acao: "[a-z_]+"/gm, "")   /* rótulo de passo do D4 (acao) não é chamada */), "a ferramenta cita operação de escrita");
  assert.ok(/reg\("maestro_sugestoes",[\s\S]*?\}\);\n\}/.test(fer) && !/,\s*true\);\s*\n\}/.test(fer.slice(fer.indexOf('reg("maestro_sugestoes"'))), "registrada como escrita");
});
test("MS-11 Registro do D7 sem cópia: arquivos fixados por SHA-256 batem com o commit da249c4", async () => {
  const fer = fs.readFileSync(path.join(AQUI, "ferramenta.ts"), "utf8"), crypto = await import("node:crypto");
  const pares = [...fer.matchAll(/"((?:agentes\/)?[a-z0-9-]+\.(?:json|mjs))": "([0-9a-f]{64})"/g)];
  assert.equal(pares.length, 7);   // núcleo, 5 agentes e o escopo.json (ligação do piloto)
  for (const [, f, h] of pares) assert.equal(crypto.createHash("sha256").update(fs.readFileSync(path.join(REG, "registro-agentes", f))).digest("hex"), h, f);
  assert.ok(!fs.existsSync(path.join(AQUI, "registro-core.mjs")), "cópia do núcleo do D7 dentro do Maestro");
});
test("MS-12 entregas: com dados reais, conclusões sem a linha ENTREGA viram observação (não auditoria inventada)", () => {
  assert.ok(real.resultado.observacoes.some((x) => /sem a linha "ENTREGA/.test(x)));
});
