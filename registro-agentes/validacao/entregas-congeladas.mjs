#!/usr/bin/env node
// Validação do Registro (bloco operacao, 22/12/2026) contra as entregas de referência do D1, D2 e D4. SÓ LEITURA: os arquivos dos
// outros desenvolvedores são importados de cópias extraídas por `git archive`/`git worktree` dos commits fixados abaixo; nada é copiado
// para este ramo nem alterado. Uso (da raiz do solutions-estudio):
//   node registro-agentes/validacao/entregas-congeladas.mjs --d1 <raiz do 040253f> --d4 <raiz do 467dbe4> --iap <clone do ia-propria-solutions>
import fs from "node:fs"; import path from "node:path"; import crypto from "node:crypto"; import { execFileSync } from "node:child_process";
import { pathToFileURL, fileURLToPath } from "node:url";
import * as R from "../registro-core.mjs";
import { carregar } from "../registro.mjs";

export const FIXADOS = { d1: "040253f", d4: "467dbe4", d4_fila: "5e13325", d2: "a2262eb", d2_marco: "marco/v0.1.30",
  d2_contrato_doc_sha256: "490e81b11355270e435d9aac29f54b53c88485eb5d346c9ad4bde8138a74524b" };
const AQUI = path.dirname(fileURLToPath(import.meta.url)), DIR = path.resolve(AQUI, "..");
const arg = (n) => { const i = process.argv.indexOf("--" + n); return i > 0 ? process.argv[i + 1] : null; };
const imp = (...p) => import(pathToFileURL(path.join(...p)).href);
const sha = (b) => crypto.createHash("sha256").update(b).digest("hex");
const commitDe = (raiz) => execFileSync("git", ["-C", raiz, "rev-parse", "HEAD"], { encoding: "utf8" }).trim();

export async function validar({ d1, d4, iap }) {
  const { escopo, agentes } = carregar(DIR), itens = [], item = (id, ok, detalhe) => itens.push({ id, ok, detalhe });
  // ---------------- D1 (040253f): distribuidor, cenários e ENTREGA ----------------
  if (!commitDe(d1).startsWith(FIXADOS.d1)) throw new Error(`--d1 não está em ${FIXADOS.d1}`);
  const M = path.join(d1, "protocolo/maestro");
  const { distribuir } = await imp(M, "distribuicao/distribuicao.mjs");
  const C = await imp(M, "distribuicao/cenarios.mjs");
  const { conferirConclusao } = await imp(M, "ciclo/entrega.mjs");
  const { classificarFila, conferirDuplicidade } = await imp(d1, "autonomia-d4/fila/classificar.mjs");
  const { lerEntrega } = await imp(d1, "autonomia-d4/coordenacao/proximo-passo.mjs");
  const dep = { avaliarAcionamento: R.avaliarAcionamento, classificarFila, conferirDuplicidade, lerEntrega };
  const ESP = R.gerarEspecialidades(agentes), resumo = (r) => ({ estados: Object.fromEntries(r.agentes.map((a) => [a.apelido, a.estado])), sugestoes: r.sugestoes.map((s) => `${s.apelido}:${s.demanda}`) });
  const rtA = (esp, extra = {}) => ({ desenvolvedores: C.DESENVOLVEDORES, especialidades: esp, registro: agentes, painel: C.PAINEL_R1, janela: C.JANELA_TODOS, demandas: C.DEMANDAS, lido_em: C.H(7), ...extra });
  const A1 = resumo(distribuir(rtA(C.ESPECIALIDADES), dep, new Date(C.H(7)))), A2 = resumo(distribuir(rtA(ESP), dep, new Date(C.H(7))));
  item("D1-A especialidades do Registro = proposta do D1 (Registro real)", JSON.stringify(A1) === JSON.stringify(A2), { proposta_d1: A1, registro: A2 });
  // cenário B do D1 (D2–D8 simulados ativos), com as especialidades do Registro
  const regB = [agentes.find((a) => a.id === "dev1-claude"), C.simulado("desenvolvedor-2", "D2", "executor", ["executar", "informar", "parar"]), C.simulado("desenvolvedor-3", "D3", "auditor", ["auditar", "informar", "parar"]),
    C.simulado("desenvolvedor-4", "D4", "executor", ["executar", "informar", "parar"]), C.simulado("desenvolvedor-5", "D5", "revisor", ["auditar", "revisar", "informar", "parar"]),
    C.simulado("desenvolvedor-6", "D6", "executor", ["executar", "informar", "parar"]), C.simulado("desenvolvedor-7", "D7", "executor", ["executar", "informar", "parar"]),
    C.simulado("desenvolvedor-8", "D8", "executor", ["executar", "informar", "parar"])];
  const janB = { ...C.JANELA_TODOS, "desenvolvedor-3": false };
  const rtB = (esp, reg = regB, lido = C.H(13)) => ({ desenvolvedores: C.DESENVOLVEDORES, especialidades: esp, registro: reg, painel: C.PAINEL_R1, janela: janB, demandas: C.DEMANDAS, lido_em: lido });
  const B1 = resumo(distribuir(rtB(C.ESPECIALIDADES), dep, new Date(C.H(13)))), B2 = resumo(distribuir(rtB(ESP), dep, new Date(C.H(13))));
  item("D1-B especialidades do Registro = proposta do D1 (D2–D8 simulados ativos, 10h da Bahia)", JSON.stringify(B1) === JSON.stringify(B2), { proposta_d1: B1, registro: B2 });
  // horário individual: os simulados recebem os HORÁRIOS do Registro (e, como na simulação do D1, ficam disponíveis e sem impedimento);
  // avaliarAcionamento com `agora` (o D1 não muda: só o `dep` injetado)
  const regH = regB.map((s) => { const op = agentes.find((a) => a.id === s.id).operacao;
    return s._simulado ? { ...s, operacao: { ...op, disponibilidade: { estado: "disponivel", desde: "2026-12-21T00:00:00Z", fonte: "SIMULADO" }, impedimentos: [] } } : { ...s, operacao: op }; });
  const depH = (t) => ({ ...dep, avaliarAcionamento: (a, j) => R.avaliarAcionamento(a, j, t) });
  const H04 = resumo(distribuir(rtB(ESP, regH, C.H(7)), depH(C.H(7)), new Date(C.H(7)))), H10 = resumo(distribuir(rtB(ESP, regH), depH(C.H(13)), new Date(C.H(13))));
  const so = (r, est) => Object.entries(r.estados).filter(([, e]) => e === est).map(([k]) => k);
  item("D1-H horário individual: às 4h da Bahia só o D1 (24 h) fica livre; às 10h, o resultado é o mesmo do cenário B",
    JSON.stringify(so(H04, "livre")) === JSON.stringify(["D1"]) && JSON.stringify(H10.sugestoes) === JSON.stringify(B2.sugestoes), { as_4h: H04, as_10h: H10 });
  // ENTREGA (E-4..E-6 do D1) com o ramo que o Registro dá a cada um
  const O = "ORD-20261222-VAL00001", sha40 = "a".repeat(40), ent = [];
  for (const a of agentes) for (const repo of a.operacao?.ramos?.repositorios_entrega || []) {
    const c = R.compatibilidadeRamo(a, repo, O), r = conferirConclusao(`ENTREGA: repo=${repo} ramo=${c.ramo} commit=${sha40}`, { lerEntrega }, { escopo, ordem: O });
    ent.push({ agente: a.apelido, repo, ramo: c.ramo, d1_aceita: r.ok, erros_d1: r.erros, registro_diz_d1: c.d1, registro_diz_d4: c.d4 });
  }
  item("D1-E o que o Registro diz sobre o E-6 é o que o entrega.mjs do D1 decide", ent.every((x) => x.d1_aceita === x.registro_diz_d1), ent);
  // ---------------- D4 (467dbe4): perfil individual e ramo ----------------
  if (!commitDe(d4).startsWith(FIXADOS.d4)) throw new Error(`--d4 não está em ${FIXADOS.d4}`);
  const { perfilDe, D4_D8 } = await imp(d4, "acionamento-d4/nucleo/perfis.mjs");
  const perfis = D4_D8.map((id) => { const a = agentes.find((x) => x.id === id), j = R.janelaD4(a); try { return { id, ok: true, perfil: perfilDe(a, j.janela, "registro-d7") }; } catch (e) { return { id, ok: false, erro: e.message }; } });
  item("D4-P perfilDe do D4 aceita a janela individual do Registro para D4 a D8 (e mantém ativo=false)", perfis.every((p) => p.ok && p.perfil.ativo === false && p.perfil.dias.length === 5), perfis);
  const rD4 = agentes.filter((a) => D4_D8.includes(a.id) && a.operacao.ramos.entrega).map((a) => {
    const c = R.compatibilidadeRamo(a, "rf-sistemas/solutions-estudio", O), al = a.alcance.find((x) => x.repositorio === "rf-sistemas/solutions-estudio");
    return { agente: a.apelido, ramo: c.ramo, alcance: al.escrita_ramos.some((p) => R.casaRamo(p, c.ramo)), termina_com_ordem: c.ramo.endsWith("-" + O.toLowerCase()) };
  });
  item("D4-R ramo de entrega de D4, D6, D7 e D8 passa na regra do despachante do D4 (alcance + termina com -<ordem>)", rD4.every((x) => x.alcance && x.termina_com_ordem), rD4);
  // ---------------- D2 (IAP, marco/v0.1.30 a2262eb): contrato A1–A11 congelado ----------------
  const g = (ref, f) => execFileSync("git", ["-C", iap, "show", `${ref}:${f}`]);
  const cj = JSON.parse(g(FIXADOS.d2, "contratos/central-A1-A11-congelado.json")), doc = g(FIXADOS.d2, cj.contrato);
  const docSha = sha(doc), ia = agentes.find((a) => a.id === "ia-propria"), cIap = R.compatibilidadeRamo(ia, "rf-sistemas/ia-propria-solutions", O);
  item("D2-C contrato A1–A11 congelado intacto (sha256 do documento = o do contrato)", docSha === cj.sha256 && docSha === FIXADOS.d2_contrato_doc_sha256, { sha256: docSha, situacao: cj.situacao });
  item("D2-A10 ramo entrega/<ordem> no ia-propria-solutions: o Registro dá à IAP o mesmo ramo, e ele passa no E-6 do D1", /entrega\/<ordem>/.test(doc.toString()) && cIap.d1, cIap);
  const canal = (id) => ia.canais.find((c) => c.id === id);
  item("D2-A1 emissor d2-hml inativo (A1 a confirmar): o canal de API da IAP está desconfigurado e desligado; o webhook só aparece como irregularidade",
    canal("api-pts-iap").configurado === false && canal("api-pts-iap").habilitado.valor === false && canal("webhook-ia-propria").configurado === false && !!canal("webhook-ia-propria").irregularidade
    && R.avaliarAcionamento(ia, { valor: true }, "2026-12-22T13:00:00Z").aciona === false, ia.canais.map((c) => ({ id: c.id, configurado: c.configurado, habilitado: c.habilitado.valor })));
  return { versao: "VALIDACAO-ENTREGAS/1", fixados: FIXADOS, d1_commit: commitDe(d1), d4_commit: commitDe(d4), ok: itens.every((x) => x.ok), itens };
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const r = await validar({ d1: arg("d1"), d4: arg("d4"), iap: arg("iap") });
  console.log(JSON.stringify(r, null, 1)); process.exit(r.ok ? 0 : 1);
}
