// MAESTRO/1 · etapa 2 (ORD-20261216-W21J101Q): validação TRANSACIONAL com relógio confiável e idempotência DURÁVEL (ambiente local).
//
// O núcleo (maestro-core.mjs) é puro e só confere. Este módulo é a "transação" que o lado servidor/ponte faria:
//   1. trava exclusiva do registro (arquivo .trava criado com O_EXCL; ocupado ⇒ recusa, não espera nem atropela);
//   2. relê o estado do disco e confere a cadeia de hash (corrompido ⇒ fail-closed, nada é gravado);
//   3. deduplica ANTES de conferir: mesmo id ⇒ "duplicado" (nada novo); mesma chave_idempotencia com outro id ⇒ "recusado";
//   4. monta o contexto a partir do PRÓPRIO registro (referido, ciclos reprovados, nº de eventos e custo da ordem) — o emissor
//      não informa nada disso — e o "agora" vem do relógio confiável, lido UMA vez dentro da trava;
//   5. conferirEvento (M1..M14); só se ok grava: arquivo temporário + fsync + rename atômico (tudo ou nada);
//   6. solta a trava (sempre).
// Sem rede, sem banco real, sem segredo. A pasta é local (ex.: um diretório temporário nos testes).
import fs from "node:fs";
import path from "node:path";
import { conferirEvento, sha256hex, instanteMs } from "./maestro-core.mjs";

export const VERSAO_REGISTRO = "MAESTRO-REGISTRO/1";
const ZERO = "0".repeat(64);
const elo = (anterior, ev) => sha256hex(anterior + ev.id);

/**
 * Relógio confiável: o instante vem de uma REFERÊNCIA (ex.: horário da resposta da ponte/GitHub Actions ou cabeçalho Date do
 * pts-hml), não do relógio local do agente. Fail-closed (devolve NaN — e o M12 recusa) quando:
 *   • a referência não existe ou não é instante válido;
 *   • o relógio local diverge da referência mais que a tolerância (máquina com hora errada);
 *   • a referência anda para trás em relação à última leitura (monotonicidade).
 */
export function criarRelogioConfiavel({ referencia, local = Date.now, toleranciaMs = 120_000 } = {}) {
  let ultimo = -Infinity, motivo = null;
  return {
    agora() {
      let r;
      try { r = referencia?.(); } catch { r = NaN; }
      if (typeof r === "string") r = instanteMs(r);
      const l = local();
      if (!Number.isFinite(r)) { motivo = "referência de tempo ausente ou inválida"; return NaN; }
      if (!Number.isFinite(l) || Math.abs(l - r) > toleranciaMs) { motivo = "relógio local diverge da referência"; return NaN; }
      if (r < ultimo) { motivo = "referência de tempo andou para trás"; return NaN; }
      ultimo = r; motivo = null; return r;
    },
    motivo: () => motivo,
  };
}

function lerEstado(arq) {
  if (!fs.existsSync(arq)) return { versao: VERSAO_REGISTRO, eventos: [] };
  const st = JSON.parse(fs.readFileSync(arq, "utf8"));
  if (st.versao !== VERSAO_REGISTRO || !Array.isArray(st.eventos)) throw new Error("registro em formato desconhecido");
  let ant = ZERO;
  st.eventos.forEach((x, i) => {
    if (x.seq !== i + 1 || x.id !== x.ev?.id || x.hash !== elo(ant, x.ev)) throw new Error(`registro corrompido no seq ${i + 1} (cadeia de hash)`);
    ant = x.hash;
  });
  return st;
}
function gravarAtomico(arq, st) {
  const tmp = arq + ".tmp-" + process.pid + "-" + Date.now();
  const fd = fs.openSync(tmp, "wx", 0o600);
  try { fs.writeSync(fd, JSON.stringify(st, null, 1) + "\n"); fs.fsyncSync(fd); } finally { fs.closeSync(fd); }
  fs.renameSync(tmp, arq);
  try { const d = fs.openSync(path.dirname(arq), "r"); fs.fsyncSync(d); fs.closeSync(d); } catch { /* fsync de pasta pode não existir no SO */ }
}

/**
 * @param pasta  diretório local do registro (criado se faltar)
 * @param base   contexto fixo: { schema, ordem, chaves, papeis, destinosAtivos, autoridadesImpedimento, repositorios, limites }
 * @param relogio criarRelogioConfiavel(...)
 * @param leituraAtual () => { tarefa_proximo_seq, ordem_estado, estado_sha256 } — o que o registro da PTS diz AGORA (P0.3)
 */
export function abrirRegistroDuravel(pasta, { base, relogio, leituraAtual }) {
  fs.mkdirSync(pasta, { recursive: true });
  const arq = path.join(pasta, "registro.json"), trava = path.join(pasta, ".trava");
  if (!relogio) throw new Error("registro durável exige relógio confiável");

  async function comTrava(fn) {
    let fd;
    try { fd = fs.openSync(trava, "wx", 0o600); } catch (e) { if (e.code === "EEXIST") return { situacao: "ocupado", erros: ["registro ocupado por outra transação; tente de novo"] }; throw e; }
    try { return await fn(); } finally { fs.closeSync(fd); fs.rmSync(trava, { force: true }); }
  }

  return {
    arquivo: arq,
    /** Transação completa. Devolve { situacao: novo|duplicado|recusado|ocupado|corrompido, erros, avisos, seq? }. */
    aplicar: (ev) => comTrava(async () => {
      let st;
      try { st = lerEstado(arq); } catch (e) { return { situacao: "corrompido", erros: [String(e.message)], avisos: [] }; }
      if (st.eventos.some((x) => x.id === ev?.id)) return { situacao: "duplicado", id: ev.id, erros: [], avisos: [] };
      const mesmaChave = st.eventos.find((x) => x.ev.chave_idempotencia === ev?.chave_idempotencia);
      if (mesmaChave) return { situacao: "recusado", erros: ["mesma chave_idempotencia com conteúdo diferente"], avisos: [] };

      const daOrdem = st.eventos.map((x) => x.ev).filter((x) => x.ordem === ev?.ordem);
      const agora = relogio.agora();
      const ctx = {
        ...base,
        referido: ev?.em_resposta_a ? (st.eventos.find((x) => x.id === ev.em_resposta_a)?.ev ?? null) : null,
        ciclosReprovados: daOrdem.filter((x) => x.tipo === "parecer" && x.corpo.veredito === "reprovado").length,
        eventosNaOrdem: daOrdem.length,
        custoUsdNaOrdem: daOrdem.reduce((s, x) => s + (x.custo?.usd || 0), 0),
        leituraAtual: leituraAtual ? leituraAtual() : null,
        agora,
      };
      const r = await conferirEvento(ev, ctx);
      if (!Number.isFinite(agora)) r.erros.push("relógio: " + (relogio.motivo?.() || "inválido"));
      if (!r.ok) return { situacao: "recusado", erros: r.erros, avisos: r.avisos };
      const anterior = st.eventos.length ? st.eventos[st.eventos.length - 1].hash : ZERO;
      const novo = { seq: st.eventos.length + 1, id: ev.id, hash: elo(anterior, ev), aceito_em: new Date(agora).toISOString(), ev };
      gravarAtomico(arq, { ...st, eventos: [...st.eventos, novo] });
      return { situacao: "novo", id: ev.id, seq: novo.seq, erros: [], avisos: r.avisos };
    }),
    /** Leitura pura (zero toques): eventos aceitos e cadeia conferida. */
    ler() { return lerEstado(arq).eventos.map((x) => ({ seq: x.seq, id: x.id, hash: x.hash, aceito_em: x.aceito_em, ev: structuredClone(x.ev) })); },
  };
}
