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
//
// Correções da auditoria D3 (nota 139, ORD-20261216-NWVPCRKW):
//   E2-01 trava órfã: a trava guarda { pid, host, nonce, em }. Trava de processo morto (mesmo host) ou mais velha que
//         travaMaxMs é ÓRFÃ e é recuperada por rename atômico (só um processo ganha); a trava só é solta por quem a tem (nonce)
//         e, antes de gravar, o dono confere que ainda a tem — senão desiste sem gravar ("ocupado").
//   E2-02 leitura de uso único: cada leitura da PTS (tarefa_proximo_seq) só sustenta UM evento por tarefa. Evento cuja leitura
//         não é estritamente posterior à última já consumida naquela tarefa é recusado (ler de novo depois da escrita na PTS).
//   E2-03 âncora externa: depois de cada gravação o par { seq, hash } da cauda vai para uma âncora FORA do arquivo do registro
//         (outra pasta/serviço). Na leitura, registro mais curto que a âncora ou com hash diferente no seq ancorado ⇒ corrompido
//         (cauda truncada). Sem âncora, o registro não abre (fail-closed).
// Sem rede, sem banco real, sem segredo. A pasta é local (ex.: um diretório temporário nos testes).
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import crypto from "node:crypto";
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

function lerEstado(arq, ancora) {
  const a = ancora ? ancora.ler() : null;
  if (a != null && (!Number.isInteger(a.seq) || a.seq < 0 || typeof a.hash !== "string")) throw new Error("registro corrompido: âncora externa ilegível");
  const st = fs.existsSync(arq) ? JSON.parse(fs.readFileSync(arq, "utf8")) : { versao: VERSAO_REGISTRO, eventos: [] };
  if (st.versao !== VERSAO_REGISTRO || !Array.isArray(st.eventos)) throw new Error("registro em formato desconhecido");
  let ant = ZERO;
  st.eventos.forEach((x, i) => {
    if (x.seq !== i + 1 || x.id !== x.ev?.id || x.hash !== elo(ant, x.ev)) throw new Error(`registro corrompido no seq ${i + 1} (cadeia de hash)`);
    ant = x.hash;
  });
  // E2-03: a âncora externa diz até onde o registro já chegou; menos eventos (ou outro hash no seq ancorado) = cauda truncada/trocada
  if (a && a.seq > 0) {
    if (st.eventos.length < a.seq) throw new Error(`registro corrompido: cauda truncada (âncora no seq ${a.seq}, registro com ${st.eventos.length})`);
    if (st.eventos[a.seq - 1].hash !== a.hash) throw new Error(`registro corrompido: hash do seq ${a.seq} difere da âncora externa`);
  }
  return st;
}

/** E2-03: âncora em arquivo FORA da pasta do registro (nos testes: outra pasta; em uso real: a PTS ou o banco). Gravação atômica. */
export function ancoraEmArquivo(caminho) {
  return {
    ler() { if (!fs.existsSync(caminho)) return null; const a = JSON.parse(fs.readFileSync(caminho, "utf8")); return { seq: a.seq, hash: a.hash }; },
    gravar({ seq, hash }) {
      const atual = this.ler();
      if (atual && seq < atual.seq) throw new Error("âncora não anda para trás");
      fs.mkdirSync(path.dirname(caminho), { recursive: true });
      gravarAtomico(caminho, { versao: "MAESTRO-ANCORA/1", seq, hash });
    },
  };
}

/** E2-01: processo vivo? (só dá para saber no mesmo host; em outro host vale só a idade da trava) */
function processoVivo(pid) {
  if (!Number.isInteger(pid) || pid < 1) return false;
  try { process.kill(pid, 0); return true; } catch (e) { return e.code === "EPERM"; }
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
export function abrirRegistroDuravel(pasta, { base, relogio, leituraAtual, ancora, travaMaxMs = 30_000, agoraLocal = Date.now }) {
  fs.mkdirSync(pasta, { recursive: true });
  const arq = path.join(pasta, "registro.json"), trava = path.join(pasta, ".trava");
  if (!relogio) throw new Error("registro durável exige relógio confiável");
  if (!ancora || typeof ancora.ler !== "function" || typeof ancora.gravar !== "function") throw new Error("registro durável exige âncora externa (E2-03)");
  const HOST = os.hostname();

  const lerTrava = (f) => { try { return { txt: fs.readFileSync(f, "utf8"), st: fs.statSync(f) }; } catch { return null; } };
  const donoDe = (txt) => { try { const j = JSON.parse(txt); return j && typeof j.nonce === "string" ? j : null; } catch { return null; } };
  /** E2-01: trava órfã = dono morto no mesmo host, ou idade (conteúdo ou mtime) acima de travaMaxMs. Ilegível e recente = ocupada. */
  function orfa(t) {
    const d = donoDe(t.txt), agora = agoraLocal();
    const em = d && Number.isFinite(Date.parse(d.em)) ? Date.parse(d.em) : t.st.mtimeMs;
    if (agora - Math.max(em, t.st.mtimeMs) > travaMaxMs) return "trava mais velha que " + travaMaxMs + " ms";
    if (d && d.host === HOST && !processoVivo(d.pid)) return "dono da trava (pid " + d.pid + ") não existe mais";
    return null;
  }
  /** recupera a trava órfã: rename atômico para nome único (só um ganha) e confere que levou A MESMA trava; senão devolve. */
  function recuperar(t) {
    const destino = trava + ".orfa-" + process.pid + "-" + crypto.randomBytes(4).toString("hex");
    try { fs.renameSync(trava, destino); } catch (e) { if (e.code === "ENOENT") return false; throw e; }
    const levada = lerTrava(destino);
    if (!levada || levada.txt !== t.txt) { try { fs.linkSync(destino, trava); } catch { /* já há outra trava: a dela vale */ } fs.rmSync(destino, { force: true }); return false; }
    fs.rmSync(destino, { force: true });
    return true;
  }
  const minhaAinda = (nonce) => { const t = lerTrava(trava); return !!t && donoDe(t.txt)?.nonce === nonce; };

  async function comTrava(fn) {
    const nonce = crypto.randomBytes(12).toString("hex"), avisos = [];
    const conteudo = JSON.stringify({ pid: process.pid, host: HOST, nonce, em: new Date(agoraLocal()).toISOString() });
    let fd = null;
    for (let tentativa = 0; tentativa < 2 && fd === null; tentativa++) {
      try { fd = fs.openSync(trava, "wx", 0o600); }
      catch (e) {
        if (e.code !== "EEXIST") throw e;
        const t = lerTrava(trava);
        if (!t) continue;                                   // soltaram entre o open e a leitura: tenta de novo
        const motivo = tentativa === 0 ? orfa(t) : null;
        if (!motivo || !recuperar(t)) return { situacao: "ocupado", erros: ["registro ocupado por outra transação; tente de novo"], avisos: [] };
        avisos.push("E2-01: trava órfã recuperada (" + motivo + ")");
      }
    }
    if (fd === null) return { situacao: "ocupado", erros: ["registro ocupado por outra transação; tente de novo"], avisos: [] };
    try { fs.writeSync(fd, conteudo); fs.fsyncSync(fd); } finally { fs.closeSync(fd); }
    try {
      const r = await fn(() => minhaAinda(nonce));
      if (avisos.length) r.avisos = [...avisos, ...(r.avisos || [])];
      return r;
    } finally { if (minhaAinda(nonce)) fs.rmSync(trava, { force: true }); }
  }

  return {
    arquivo: arq,
    /** Transação completa. Devolve { situacao: novo|duplicado|recusado|ocupado|corrompido, erros, avisos, seq? }. */
    aplicar: (ev) => comTrava(async (aindaMinha) => {
      let st;
      try { st = lerEstado(arq, ancora); } catch (e) { return { situacao: "corrompido", erros: [String(e.message)], avisos: [] }; }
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
      // E2-02: uma leitura da PTS sustenta UM evento por tarefa; a próxima escrita exige leitura posterior (seq maior)
      const seqLido = ev?.leitura?.tarefa_proximo_seq;
      const consumida = st.eventos.map((x) => x.ev).filter((x) => x.tarefa === ev?.tarefa && Number.isInteger(x.leitura?.tarefa_proximo_seq))
        .reduce((m, x) => Math.max(m, x.leitura.tarefa_proximo_seq), 0);
      if (Number.isInteger(seqLido) && seqLido <= consumida) r.erros.push(`E2-02: leitura já consumida (tarefa_proximo_seq ${seqLido} ≤ ${consumida}); ler a PTS de novo depois da escrita`);
      if (r.erros.length) return { situacao: "recusado", erros: r.erros, avisos: r.avisos };
      if (!aindaMinha()) return { situacao: "ocupado", erros: ["E2-01: a trava foi perdida durante a transação; nada gravado"], avisos: r.avisos };
      const anterior = st.eventos.length ? st.eventos[st.eventos.length - 1].hash : ZERO;
      const novo = { seq: st.eventos.length + 1, id: ev.id, hash: elo(anterior, ev), aceito_em: new Date(agora).toISOString(), ev };
      gravarAtomico(arq, { ...st, eventos: [...st.eventos, novo] });
      ancora.gravar({ seq: novo.seq, hash: novo.hash });   // E2-03 (registro primeiro; âncora atrasada 1 seq após queda é tolerada)
      return { situacao: "novo", id: ev.id, seq: novo.seq, erros: [], avisos: r.avisos };
    }),
    /** Leitura pura (zero toques): eventos aceitos, cadeia e âncora externa conferidas. */
    ler() { return lerEstado(arq, ancora).eventos.map((x) => ({ seq: x.seq, id: x.id, hash: x.hash, aceito_em: x.aceito_em, ev: structuredClone(x.ev) })); },
  };
}
