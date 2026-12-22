// D8 · SOL20-BOTAO-01 · monta o LABORATÓRIO: repositórios git locais (app fictício e pareceres), Chromium local e as portas.
// Portas padrão: Joana SIMULADA, Maestro REAL do D1 @040253f (só laboratório; MAESTRO=simulado troca pelo simulador), Central, dev, auditor,
// prévia e decisão SIMULADOS. Trocar uma porta = passar outra em `trocar` (mesmo contrato: portas/contrato.mjs).
import { mkdtempSync, mkdirSync, existsSync } from "node:fs";
import { join } from "node:path";
import { tmpdir } from "node:os";
import { criarRepositorios } from "./portas/git-lab.mjs";
import { abrirNavegador } from "./portas/navegador.mjs";
import { criarJoanaSimulada } from "./portas/joana-simulada.mjs";
import { criarMaestroD1 } from "./portas/maestro-d1.mjs";
import { criarMaestroSimulado } from "./portas/maestro-simulado.mjs";
import { criarCentralSimulada } from "./portas/central-simulada.mjs";
import { criarDevSimulado } from "./portas/dev-simulado.mjs";
import { criarAuditorSimulado } from "./portas/auditor-simulado.mjs";
import { criarPreviaLocal } from "./portas/previa-local.mjs";
import { criarDecisaoSimulada } from "./portas/decisao-simulada.mjs";
import { criarFluxo } from "./fluxo.mjs";
import { criarDecisaoD4 } from "./portas/decisao-d4.mjs";

let NAV = null;
export const navegador = async () => (NAV ??= await abrirNavegador());
export async function fecharNavegador() { if (NAV) { await NAV.fechar(); NAV = null; } }
/** laboratório novo (diretório temporário); falhas = injeções por porta; maestro = "d1" | "simulado" */
/** decisao = "simulada" (porta do piloto) | "d4" (rota DECISAO-MAESTRO/1 do D4 @825bd24 numa Central de laboratório: bin/central-d4.sh) */
let NBANCO = 0;
export async function montarLaboratorio({ dir = mkdtempSync(join(tmpdir(), "sol20-")), falhas = {}, maestro = process.env.MAESTRO || "d1", trocar = {}, decisao = process.env.D8_DECISAO || "simulada" } = {}) {
  const lab = criarRepositorios(join(dir, "git")); mkdirSync(join(dir, "estado"), { recursive: true });
  const D4 = decisao === "d4" ? await criarDecisaoD4({ dir: join(dir, "estado"), lab, banco: `d8_${process.pid}_${++NBANCO}`, novo: !existsSync(join(dir, "estado", "d4.json")) }) : null;
  const nav = await navegador();
  const portas = () => ({
    joana: criarJoanaSimulada({ falhas: falhas.joana }),
    maestro: null,
    central: criarCentralSimulada(join(dir, "estado", "central.json")),
    desenvolvedor: criarDevSimulado(lab, { agentes: falhas.dev }),
    auditor: criarAuditorSimulado(lab, nav, { agentes: falhas.auditor }),
    previa: criarPreviaLocal(lab, nav, { falhas: falhas.previa }),
    decisao: D4 ?? criarDecisaoSimulada(join(dir, "estado", "decisoes-pts.json")),
  });
  const M = maestro === "simulado" ? criarMaestroSimulado() : await criarMaestroD1();
  /** um orquestrador sobre o MESMO estado (vários = várias execuções/processos sobre o mesmo laboratório) */
  const fluxo = (opc = {}) => criarFluxo({ dir: join(dir, "estado"), lab, portas: { ...portas(), maestro: M, ...trocar, ...(opc.portas || {}) }, ...opc });
  return { dir, lab, fluxo, maestro: M, d4: D4 };
}
