// Registro de Agentes — testes da evolução de 22/12/2026 (bloco operacao): especialidades, horários, disponibilidade, impedimentos,
// limites de acionamento, ramos compatíveis com o distribuidor do D1, cadastro da IA própria e separação execução × revisão × auditoria.
// Rodar da raiz do solutions-estudio: node --test registro-agentes/testes/*.test.mjs
import test from "node:test"; import assert from "node:assert/strict";
import path from "node:path"; import { fileURLToPath } from "node:url";
import * as R from "../registro-core.mjs";
import { carregar, validarTudo } from "../registro.mjs";
import { passkeyDeTeste } from "./apoio.mjs";

const DIR = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const { escopo, agentes } = carregar(DIR);
const copia = (x) => JSON.parse(JSON.stringify(x));
const ag = (id) => copia(agentes.find((a) => a.id === id));
const erros = (a) => R.validarAgente(a, escopo, `${a.id}.json`);
const recusa = (a, trecho) => { const e = erros(a); assert.ok(e.some((m) => m.includes(trecho)), `esperava erro com "${trecho}", veio: ${JSON.stringify(e)}`); };
const ev = (a, acao, em = "2026-12-22T12:30:00Z") => a.historico.push({ seq: a.historico.length + 1, em, acao, por: "teste", ref: "teste", detalhe: "teste" });
const trocar = (a) => agentes.map((x) => (x.id === a.id ? a : x));
const amplia = (b, a) => R.compararComBase([b], [a]).filter((m) => m.includes("ampliação sem autorização"));
// instantes na Bahia (UTC−3): terça 22/12/2026 10h, sábado 26/12 10h, Natal (sexta) 25/12 10h, terça 22/12 20h
const TER10 = "2026-12-22T13:00:00Z", SAB10 = "2026-12-26T13:00:00Z", NATAL = "2026-12-25T13:00:00Z", TER20 = "2026-12-22T23:00:00Z";
// proposta do D1 (protocolo/maestro/distribuicao/cenarios.mjs @040253f), copiada aqui só para comparar
const PROPOSTA_D1 = {
  "dev1-claude": ["backend", "mcp", "sql"], "desenvolvedor-2": ["ia", "backend"], "desenvolvedor-3": ["auditoria"], "desenvolvedor-4": ["coordenacao", "sql", "canal"],
  "desenvolvedor-5": ["auditoria", "validacao"], "desenvolvedor-6": ["visual", "aprovacao"], "desenvolvedor-7": ["frontend", "visual"], "desenvolvedor-8": ["funcoes", "frontend", "canal"] };

test("OP-01 os 9 cadastros reais (D1–D8 e IAP) têm operacao e validam; o escopo exige o bloco", () => {
  assert.deepEqual(validarTudo(DIR, null, { confianca: null }).erros.filter((m) => !m.includes("modo local")), []);
  assert.equal(escopo.exigir_operacao, true);
  for (const a of agentes) assert.ok(a.operacao, a.id);
  const sem = ag("desenvolvedor-4"); delete sem.operacao; recusa(sem, "operacao obrigatória");
});

test("OP-02 especialidades: as de D1–D8 seguem a proposta do D1 (D7 acrescenta infraestrutura) e saem no formato do distribuidor", () => {
  const g = R.gerarEspecialidades(agentes);
  for (const [id, areas] of Object.entries(PROPOSTA_D1)) assert.deepEqual(g[id].areas.slice(0, areas.length), areas, id);
  assert.deepEqual(g["desenvolvedor-7"].areas, ["frontend", "visual", "infraestrutura"]);
  assert.deepEqual(g["ia-propria"].areas, ["ia"]);
  const a = ag("desenvolvedor-4");
  a.operacao.especialidades.principal = "dados-cliente"; recusa(a, "fora de escopo.especialidades");
  const b = ag("desenvolvedor-4"); b.operacao.especialidades.outras.push("coordenacao"); recusa(b, "especialidades repetidas");
  const c = ag("desenvolvedor-4"); delete c.operacao.especialidades.fonte; recusa(c, "especialidades.fonte");
});

test("OP-03 horários individuais: formato, fuso, dias e de=ate são conferidos", () => {
  const casos = [[(h) => { h.fuso = "Bahia"; }, "fuso inválido"], [(h) => { h.janelas[0].dias = [0, 1]; }, "dias deve listar"], [(h) => { h.janelas[0].dias = [1, 1]; }, "dias deve listar"],
    [(h) => { h.janelas[0].de = "8:00"; }, "HH:MM"], [(h) => { h.janelas[0].ate = h.janelas[0].de; }, "janela fechada"], [(h) => { h.excecoes = [{ data: "25/12" }]; }, "excecoes[0]"],
    [(h) => { delete h.fonte; }, "horarios.fonte"]];
  for (const [mudar, trecho] of casos) { const a = ag("desenvolvedor-6"); mudar(a.operacao.horarios); recusa(a, trecho); }
});

test("OP-04 dentro do horário: semana útil, fim de semana, exceção (Natal) e janela que vira a meia-noite (mesma semântica do D4)", () => {
  const a = ag("desenvolvedor-6");
  assert.equal(R.dentroDoHorario(a, TER10).dentro, true);
  assert.equal(R.dentroDoHorario(a, SAB10).dentro, false);
  assert.equal(R.dentroDoHorario(a, TER20).dentro, false);
  assert.match(R.dentroDoHorario(a, NATAL).motivo, /Natal/);
  a.operacao.horarios.janelas = [{ dias: [2], de: "22:00", ate: "02:00" }];
  assert.equal(R.dentroDoHorario(a, "2026-12-23T02:30:00Z").dentro, true, "terça 23h30 na Bahia");
  assert.equal(R.dentroDoHorario(a, "2026-12-23T04:30:00Z").dentro, true, "quarta 01h30: ainda na janela de terça");
  assert.equal(R.dentroDoHorario(a, "2026-12-23T05:30:00Z").dentro, false, "quarta 02h30");
  assert.equal(R.dentroDoHorario(ag("dev1-claude"), SAB10).dentro, true, "D1 sem restrição (como hoje)");
});

test("OP-05 disponibilidade e impedimentos: formato e efeito (impedimento vigente, por tipo e por área; vencido não vale)", () => {
  const a = ag("dev1-claude");
  a.operacao.disponibilidade.estado = "ocupado"; recusa(a, "disponibilidade.estado");
  const b = ag("dev1-claude"); b.operacao.disponibilidade = { ...b.operacao.disponibilidade, estado: "indisponivel" }; recusa(b, "precisa de motivo");
  const c = ag("dev1-claude"); c.operacao.impedimentos = [{ id: "x", tipo: "ferias", desde: TER10, ate: null, motivo: "t" }]; recusa(c, "tipo deve ser");
  const d = ag("dev1-claude"); d.operacao.impedimentos = [{ id: "x", tipo: "ausencia", desde: TER10, ate: "2026-12-21T00:00:00Z", motivo: "t" }]; recusa(d, "ate deve ser");
  const e = ag("dev1-claude"); e.operacao.impedimentos = [{ id: "x", tipo: "ausencia", desde: TER10, ate: null, motivo: "" }]; recusa(e, "motivo obrigatório");
  const f = ag("dev1-claude"); f.operacao.impedimentos = [{ id: "x", tipo: "conflito_de_interesse", desde: "2026-12-22T12:00:00Z", ate: "2026-12-22T14:00:00Z", motivo: "t", tipos_ordem: ["executar"], areas: ["sql"] }];
  assert.equal(R.impedimentosVigentes(f, TER10, { tipo: "executar", area: "sql" }).length, 1);
  assert.equal(R.impedimentosVigentes(f, TER10, { tipo: "executar", area: "mcp" }).length, 0, "outra área");
  assert.equal(R.impedimentosVigentes(f, TER10, { tipo: "informar" }).length, 0, "outro tipo");
  assert.equal(R.impedimentosVigentes(f, "2026-12-22T15:00:00Z", { tipo: "executar", area: "sql" }).length, 0, "vencido");
});

test("OP-06 avaliarAcionamento: sem o 3º argumento o resultado é o de antes (D1 e D4 chamam assim); com agora, a operação só restringe", () => {
  const jan = { valor: true, fonte: "t", conferido_em: TER10 };
  for (const a of agentes) assert.deepEqual(R.avaliarAcionamento(a, jan), R.avaliarAcionamento({ ...a, operacao: undefined }, jan), a.id);
  const d1 = ag("dev1-claude");
  assert.equal(R.avaliarAcionamento(d1, jan, TER10).aciona, true);
  d1.operacao.impedimentos = [{ id: "pausa", tipo: "manutencao", desde: "2026-12-22T12:00:00Z", ate: null, motivo: "pausa (teste)" }];
  const r = R.avaliarAcionamento(d1, jan, TER10); assert.equal(r.aciona, false); assert.ok(r.canais[0].motivos.some((m) => m.includes("pausa")));
  const x = ag("dev1-claude"); x.operacao.disponibilidade = { ...x.operacao.disponibilidade, estado: "desconhecido", motivo: "t" };
  assert.equal(R.avaliarAcionamento(x, jan, TER10).acionavel, R.DESCONHECIDO);
  const y = ag("dev1-claude"); y.operacao.horarios.janelas = [{ dias: [6, 7], de: "08:00", ate: "18:00" }];
  assert.equal(R.avaliarAcionamento(y, jan, TER10).aciona, false);
  for (const a of agentes.filter((z) => z.id !== "dev1-claude")) assert.notEqual(R.avaliarAcionamento(a, jan, TER10).aciona, true, `${a.id} continua sem acionar`);
});

test("OP-07 ampliação pela operação exige autorização: horário maior, exceção retirada, voltar a disponível, retirar ou encurtar impedimento", () => {
  const casos = [
    ["dev1-claude", (a) => { a.operacao.horarios.janelas = [{ dias: [1, 2, 3, 4, 5], de: "08:00", ate: "18:00" }]; }, null],   // reduzir: não amplia
    ["desenvolvedor-6", (a) => { a.operacao.horarios.janelas[0].ate = "20:00"; }, "horário ampliado"],
    ["desenvolvedor-6", (a) => { a.operacao.horarios.excecoes = []; }, "exceção de 2026-12-25 retirada"],
    ["desenvolvedor-2", (a) => { a.operacao.disponibilidade = { estado: "disponivel", desde: "2026-12-22T12:30:00Z", fonte: "t" }; }, "→ disponivel"],
    ["desenvolvedor-3", (a) => { a.operacao.impedimentos = []; }, "impedimento d3-canal-antigo retirado"],
    ["desenvolvedor-3", (a) => { a.operacao.impedimentos[0].ate = "2026-12-23T00:00:00Z"; }, "impedimento d3-canal-antigo reduzido"],
    ["dev1-claude", (a) => { a.limites.max_simultaneas = 2; }, "max_simultaneas 1 → 2"],
    ["desenvolvedor-6", (a) => { a.limites.intervalo_min = 0; }, "intervalo_min 10 → 0"],
  ];
  for (const [id, mudar, trecho] of casos) {
    const b = ag(id), a = ag(id); mudar(a); ev(a, "operacao"); ev(a, "limites");
    // D3 e D2 não são propostos; D6 é proposto → ampliação proposto → proposto é isenta, então testa as regras também pela função expansoes
    const exp = R.expansoes(b, a).map((x) => x.detalhe).join("; ");
    if (trecho === null) { assert.equal(exp, "", id); continue; }
    assert.ok(exp.includes(trecho), `${id}: esperava "${trecho}", veio "${exp}"`);
    if (b.situacao !== "proposto") assert.equal(amplia(b, a).length, 1, `${id}: compararComBase recusa sem autorização`);
  }
  // com a passkey (de teste), a mesma ampliação do D3 passa
  const b = ag("desenvolvedor-3"), a = ag("desenvolvedor-3"); a.operacao.impedimentos = []; ev(a, "operacao");
  const pk = passkeyDeTeste(); pk.autorizar(a, "operacao", "2026-12-22T12:40:00Z");
  assert.deepEqual(R.compararComBase([b], [a], { passkey: pk.chave }), []);
});

test("OP-08 operacao mudada sem evento no histórico é recusada; especialidade nova não é ampliação (não concede canal, tipo, alcance nem limite)", () => {
  const b = ag("dev1-claude"), a = ag("dev1-claude"); a.operacao.especialidades.outras.push("canal");
  assert.ok(R.compararComBase([b], [a]).some((m) => m.includes("operacao mudou sem registro")));
  ev(a, "operacao"); assert.deepEqual(R.compararComBase([b], [a]), []);
  const c = ag("ia-propria"), d = ag("ia-propria"); d.natureza = "desenvolvedor";
  assert.ok(R.compararComBase([c], [d]).some((m) => m.includes("operacao mudou sem registro")), "natureza também exige evento");
});

test("OP-09 limites de acionamento: faixas do escopo, simultâneas ≤ max_janela e conferência de uso", () => {
  const a = ag("dev1-claude"); a.limites.max_simultaneas = 4; recusa(a, "limites.max_simultaneas deve ser inteiro entre 1 e 3");
  const b = ag("desenvolvedor-4"); b.limites.max_simultaneas = 2; recusa(b, "max_simultaneas maior que max_janela");
  const c = ag("desenvolvedor-4"); c.limites.intervalo_min = 300; recusa(c, "intervalo_min");
  const d = ag("dev1-claude");
  assert.equal(R.conferirLimites(d, { em24: 3, vivas: 0 }).ok, true);
  assert.match(R.conferirLimites(d, { em24: 12 }).motivos[0], /teto de 12/);
  assert.match(R.conferirLimites(d, { vivas: 1 }).motivos[0], /máximo de 1 simultânea/);
  const e = ag("desenvolvedor-6");
  assert.match(R.conferirLimites(e, { ultimo_em: "2026-12-22T12:55:00Z" }, TER10).motivos[0], /intervalo mínimo de 10 min/);
  assert.equal(R.conferirLimites(e, { ultimo_em: "2026-12-22T12:40:00Z" }, TER10).ok, true);
});

test("OP-10 ramos: trabalho só do alcance, entrega no formato do D1 ou do próprio agente, repositório de entrega da classe certa", () => {
  const a = ag("desenvolvedor-4"); a.operacao.ramos.trabalho.push("claude/d4-outro-*"); recusa(a, "não está no alcance de escrita");
  const b = ag("desenvolvedor-4"); b.operacao.ramos.entrega = "claude/d4-{ordem}-x"; recusa(b, "deve terminar com {ordem}");
  const c = ag("desenvolvedor-4"); c.operacao.ramos.entrega = "claude/d8-{ordem}"; recusa(c, "nem um ramo de trabalho do próprio agente");
  const d = ag("desenvolvedor-4"); d.operacao.ramos.repositorios_entrega = ["rf-sistemas/solutions-tests"]; recusa(d, "não entrega em repositório de auditoria");
  const e = ag("desenvolvedor-6"); e.operacao.ramos.repositorios_entrega = ["rf-sistemas/ia-propria-solutions"]; recusa(e, "fora do alcance do agente");
  const f = ag("desenvolvedor-6"); f.operacao.ramos.repositorios_entrega = []; recusa(f, "deve listar onde o agente entrega");
});

test("OP-11 compatibilidade com o distribuidor do D1 (E-6: entrega/<ordem>) e com o D4 (ramo do alcance terminado na ordem)", () => {
  const O = "ORD-20261222-ABC12345";
  const d1 = R.compatibilidadeRamo(ag("dev1-claude"), "rf-sistemas/solutions-estudio", O);
  assert.equal(d1.ramo, "entrega/ord-20261222-abc12345"); assert.equal(d1.d1, true); assert.equal(d1.d4, true);
  const iap = R.compatibilidadeRamo(ag("ia-propria"), "rf-sistemas/ia-propria-solutions", O);
  assert.equal(iap.ramo, "entrega/ord-20261222-abc12345"); assert.equal(iap.d1, true, "A10 do contrato congelado: ramo entrega/<ordem>");
  for (const id of ["desenvolvedor-4", "desenvolvedor-6", "desenvolvedor-7", "desenvolvedor-8"]) {
    const r = R.compatibilidadeRamo(ag(id), "rf-sistemas/solutions-estudio", O);
    assert.equal(r.d4, true, id); assert.equal(r.d1, false, id); assert.ok(r.motivos_d1.some((m) => m.includes("autorização do Renato")), id);
  }
  // a linha ENTREGA do D1 aceita o ramo (formato do RE_RAMO de entrega.mjs): só [\w./-], sem espaço
  for (const a of agentes) for (const r of a.operacao.ramos.repositorios_entrega || []) assert.match(R.compatibilidadeRamo(a, r, O).ramo, /^(?!-)[\w./-]{1,200}$/);
  assert.ok(R.avisosOperacao(ag("desenvolvedor-4")).some((w) => w.includes("E-6")));
});

test("OP-12 separação execução × revisão × auditoria: função = papel, tipos dentro da função, cadeia com três agentes distintos", () => {
  const a = ag("desenvolvedor-5"); a.operacao.funcao = "auditoria"; recusa(a, "operacao.funcao deve ser revisao");
  const b = ag("desenvolvedor-5"); b.ordens.previstos.push("auditar"); recusa(b, "ordens.previstos fora da função revisao");
  const c = ag("desenvolvedor-4"); c.ordens.tipos = ["revisar"]; recusa(c, "ordens fora da função execucao");
  const base = ag("dev1-claude"), d = ag("dev1-claude"); d.ordens.tipos = d.ordens.tipos.filter((t) => t !== "auditar"); const d2 = copia(d); d2.ordens.tipos.push("auditar"); ev(d2, "ordens");
  assert.ok(R.compararComBase([d], [d2]).some((m) => m.includes("tipo auditar acrescentado fora da função execucao")));
  assert.ok(R.avisosOperacao(base).some((w) => w.includes("revisar, auditar")), "legado do D1 vira aviso para o Renato");
  assert.equal(R.conferirSeparacao({ execucao: "dev1-claude", revisao: "desenvolvedor-5", auditoria: "desenvolvedor-3" }, agentes).ok, true);
  const dup = R.conferirSeparacao({ execucao: "dev1-claude", auditoria: "dev1-claude" }, agentes).motivos.join();
  assert.match(dup, /não faz auditoria/); assert.match(dup, /o mesmo agente em duas funções/);
  assert.match(R.conferirSeparacao({ execucao: "desenvolvedor-5" }, agentes).motivos[0], /não faz execucao/);
  const x = ag("desenvolvedor-3"); x.identidades.push({ ...ag("dev1-claude").identidades.find((i) => i.estado === "ativa") });
  assert.match(R.conferirSeparacao({ execucao: "dev1-claude", auditoria: "desenvolvedor-3" }, trocar(x)).motivos.join(), /mesma identidade/);
});

test("OP-13 IA própria: sistema do escopo, proposta, bloqueada, canais sem acionar, fora da Central e da delegação", () => {
  const iap = ag("ia-propria");
  assert.equal(iap.natureza, "sistema"); assert.equal(iap.situacao, "proposto"); assert.equal(iap.limites.bloqueado, true);
  assert.deepEqual(iap.canais.map((c) => c.id), ["webhook-ia-propria", "api-pts-iap"]);
  assert.equal(R.avaliarAcionamento(iap, { valor: true, fonte: "t", conferido_em: TER10 }, TER10).aciona, false);
  assert.ok(!("ia-propria" in R.gerarPolitica(agentes))); assert.ok(!R.gerarDelegacao(agentes, escopo).para.includes("ia-propria"));
  assert.ok(!("ia-propria" in (escopo.agentes_hml_excluidos || {})), "saiu da lista de excluídos: agora é cadastro");
  const a = ag("ia-propria"); a.id = "outro-sistema"; recusa(a, "fora de escopo.sistemas");
  const b = ag("ia-propria"); b.apelido = "D9"; recusa(b, "apelido de sistema");
  const c = ag("ia-propria"); delete c.natureza; recusa(c, "apelido deve ser D<n>");
  const d = ag("ia-propria"); d.natureza = "robo"; recusa(d, "natureza deve ser");
  const e = ag("ia-propria"); e.ordens.tipos = ["executar"]; recusa(e, "agente proposto só recebe informar ou parar");
  // ativar a IAP como novo agente (não proposto) exige autorização verificável
  const f = ag("ia-propria"); f.situacao = "suspenso";
  assert.ok(R.compararComBase(agentes.filter((x) => x.id !== "ia-propria"), [...agentes.filter((x) => x.id !== "ia-propria"), f]).some((m) => m.includes("agente novo suspenso sem autorização")));
});

test("OP-14 janela no formato do perfil do D4 (perfilDe: dias, de, ate) e operação de todos para a Joana", () => {
  for (const id of ["desenvolvedor-4", "desenvolvedor-5", "desenvolvedor-6", "desenvolvedor-7", "desenvolvedor-8"]) assert.deepEqual(R.janelaD4(ag(id)).janela, { dias: [1, 2, 3, 4, 5], de: "08:00", ate: "18:00" }, id);
  const a = ag("desenvolvedor-4"); a.operacao.horarios.janelas.push({ dias: [6], de: "09:00", ate: "12:00" }); assert.equal(R.janelaD4(a).janela, null);
  const op = R.gerarOperacao(agentes, TER10);
  assert.equal(op.length, 9); assert.deepEqual(op.filter((x) => x.acionavel_com_janela_aberta === true).map((x) => x.id), ["dev1-claude"]);
  assert.ok(op.find((x) => x.id === "ia-propria").canais.every((c) => c.configurado === false));
});

test("OP-15 data da operação (disponibilidade, impedimento) posterior ao commit é recusada (P-3)", () => {
  const b = ag("desenvolvedor-6"), a = ag("desenvolvedor-6"); a.operacao.impedimentos.push({ id: "futuro", tipo: "ausencia", desde: "2026-12-30T00:00:00Z", ate: null, motivo: "t" }); ev(a, "operacao");
  assert.ok(R.compararComBase([b], [a], { tempo: "2026-12-22T13:00:00Z" }).some((m) => m.includes("2026-12-30T00:00:00Z é posterior ao commit")));
});
