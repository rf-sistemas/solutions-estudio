// OD 016 · M-01 — conferência independente da custódia (roda FORA do Supabase: D3, Renato ou qualquer auditor).
// Lê a chave pública do Renato fixada no GitHub e confere, uma a uma, as decisões tomadas desde a fixação:
// toda decisão precisa da assinatura da passkey dele sobre {decisao, resultado, motivo, em}. Sem assinatura ou com
// assinatura inválida = decisão NÃO custodiada (possível forja por quem administra o banco).
// D1-CUSTODIA/2 (22/12/2026 · RT-4 e C-9 dos pareceres D3 da reauditoria e3c7449 e da coordenação 2ca9fc4):
//  · fechamento automático da Central (devolvida_auditoria por orquestrador) só é aceito SEM nenhum rastro: sem passkey, sem data,
//    sem motivo assinado, sem impressão da chave e SEM evento assinado na cadeia de hash que cite aquela decisão ('cadeia' na listagem).
//    Decisão do Renato disfarçada de fechamento (custódia apagada e rótulo trocado no banco) é acusada pela cadeia;
//  · cruzamento inverso: evento assinado da cadeia cuja decisão sumiu do banco = decisão apagada;
//  · C-9: cada autorização COORDENA/1 é conferida com a chave do Renato, e ordem coordenada sem autorização válida é acusada.
//  Listagem antiga (sem 'cadeia') nunca aceita fechamento automático: não há como provar que não houve decisão humana.
//  N-2 do D4 (ajuste-custodia-atos, revisado e adotado pelo D1 em 23/12): corpo com ato=N; atos 1, 2, 3… sem falta; suspensão invalida o que
//  veio antes; ordem ou custo com a proposta suspensa, custo além do assinado e acionamento depois da validade são acusados.
// Uso:  PTS_TOKEN=<token da auditoria> node conferir.mjs [--chave arquivo|url] [--decisoes arquivo.json] [--desde ISO]
import fs from "node:fs"; import crypto from "node:crypto";
const arg = (n) => { const i = process.argv.indexOf("--" + n); return i > 0 ? process.argv[i + 1] : null; };
const CHAVE = arg("chave") || "https://raw.githubusercontent.com/rf-sistemas/solutions-estudio/main/custodia/renato-passkey.json";
const PTS = process.env.PTS_URL || "https://lxotkjkthjviuectamtl.supabase.co/functions/v1/pts-hml";
const ler = async (x) => /^https?:/.test(x) ? (await fetch(x)).json() : JSON.parse(fs.readFileSync(x, "utf8"));
const sha = (b) => crypto.createHash("sha256").update(b).digest();
const b64u = (s) => Buffer.from(s.replace(/-/g, "+").replace(/_/g, "/"), "base64");
export const corpoDecisao = (x) => JSON.stringify({ v: "PTS-DEC-PK/1", decisao: Number(x.decisao), resultado: x.resultado, motivo: x.motivo || "", em: x.em });

export function conferir(chave, corpo, a) {
  try {
    if (!a) return "sem assinatura da passkey";
    if (a.credencial !== chave.credencial) return "assinatura de outra chave";
    const cliente = b64u(a.cliente), cd = JSON.parse(cliente.toString("utf8"));
    if (cd.type !== "webauthn.get") return "tipo WebAuthn inválido";
    if (cd.origin !== chave.origem) return "origem inválida";
    if (cd.challenge !== sha(Buffer.from(corpo)).toString("base64url")) return "assinatura não corresponde à decisão";
    const aut = b64u(a.autenticador);
    if (!aut.subarray(0, 32).equals(sha(Buffer.from(chave.rp)))) return "rpId inválido";
    if ((aut[32] & 0x05) !== 0x05) return "sem presença/verificação do usuário";
    const pub = crypto.createPublicKey({ key: b64u(chave.spki), format: "der", type: "spki" });
    const ok = crypto.verify("sha256", Buffer.concat([aut, sha(cliente)]), { key: pub, dsaEncoding: "der" }, b64u(a.assinatura));
    return ok ? null : "assinatura inválida";
  } catch (e) { return "ilegível: " + String(e?.message || e).slice(0, 100); }
}

export const corpoPosse = (x) => JSON.stringify({ v: "PTS-POSSE/1", impressao: x.impressao, humano: x.humano });
export const corpoRotacao = (x) => JSON.stringify({ v: "PTS-ROT/1", anterior: x.anterior, nova: x.nova });
export const impressaoDe = (spki) => sha(b64u(spki)).toString("hex").slice(0, 32);

/** Proteção obrigatória da chave: confere a posse de cada versão do arquivo e que toda troca foi assinada pela chave anterior,
 *  a partir da RAIZ (impressão que o Renato confirmou no aparelho dele e o D3 registrou no repositório privado). */
export function conferirCadeia(versoes, raiz) {
  const erros = []; let anterior = null;
  versoes.forEach((c, i) => {
    const imp = impressaoDe(c.spki), rot = `versão ${i + 1} (${imp.slice(0, 8)})`;
    const mp = conferir(c, corpoPosse({ impressao: imp, humano: c.humano }), c.posse);
    if (mp) erros.push(`${rot}: sem prova de posse — ${mp}`);
    if (i === 0) { if (raiz && imp !== raiz) erros.push(`${rot}: a primeira chave NÃO é a raiz registrada (${raiz.slice(0, 8)})`); }
    else if (imp !== anterior) {
      const ant = c.anterior;
      if (!ant || ant.impressao !== anterior || impressaoDe(ant.spki) !== anterior) erros.push(`${rot}: troca sem apontar para a chave anterior`);
      else { const mr = conferir({ ...c, credencial: ant.credencial, spki: ant.spki }, corpoRotacao({ anterior, nova: imp }), ant.rotacao);
        if (mr) erros.push(`${rot}: troca não assinada pela chave anterior — ${mr}`); }
    }
    anterior = imp;
  });
  return { integra: erros.length === 0, erros, atual: anterior };
}

const AUTOMATICA = (d) => d.decisao === "devolvida_auditoria" && d.por === "orquestrador";
const rastro = (d) => [d.passkey && "passkey", d.em && "data assinada", d.motivo_assinado && "motivo assinado", d.impressao && "impressão da chave"].filter(Boolean);
const cadeiaTxt = (c) => c.map((e) => `${e.resultado ?? "?"} por ${e.por ?? "?"}${e.seq != null ? " (evento " + e.seq + ")" : ""}`).join("; ");
export const RE_COORDENA = /^COORDENA\/1 (autorizar|complementar) (PRP-\d{8}-[0-9A-F]{8}) \S+ \S+ sha256:[0-9a-f]{64} (?:mais_)?ordens=(\d{1,2}) (?:mais_)?custo_brl=(\d{1,6}\.\d\d) horas=(\d{1,2})(?: ato=(\d{1,3}))? em=(\S+)$/;

/** @param extras {eventos_decisao?, autorizacoes?, ordens_coordenadas?, suspensoes?, custos?} — o resto da listagem D1-CUSTODIA/2 (opcional: sem ela, só as decisões) */
export function conferirTodas(chave, decisoes, desde, extras = {}) {
  const linhas = []; let ruins = 0, automaticas = 0, apagadas = 0;
  const depois = (t) => !(desde && t && new Date(t) < new Date(desde));
  for (const d of decisoes) {
    if (desde && new Date(d.decidido_em) < new Date(desde) && !(extras.eventos_decisao ?? []).some((e) => String(e.decisao) === String(d.id) && depois(e.em))) { linhas.push({ id: d.id, situacao: "anterior à custódia" }); continue; }
    if (AUTOMATICA(d)) {
      const r = rastro(d), semCadeia = !Array.isArray(d.cadeia);
      if (!r.length && !semCadeia && d.cadeia.length === 0) {
        automaticas++; linhas.push({ id: d.id, tarefa: d.tarefa, decisao: d.decisao, por: d.por, situacao: "fechamento automático da Central (não é decisão do Renato)" }); continue;
      }
      ruins++;
      linhas.push({ id: d.id, tarefa: d.tarefa, decisao: d.decisao, por: d.por, situacao: "NÃO CUSTODIADA — rotulada como fechamento automático, mas " +
        (semCadeia ? "a listagem não traz a cadeia (não dá para provar que não houve decisão humana)"
          : [r.length ? "tem " + r.join(", ") : null, d.cadeia.length ? "a cadeia registra decisão assinada: " + cadeiaTxt(d.cadeia) : null].filter(Boolean).join("; ")) });
      continue;
    }
    const m = conferir(chave, corpoDecisao({ decisao: d.id, resultado: d.decisao, motivo: d.motivo_assinado ?? "", em: d.em }), d.passkey);
    if (m) ruins++;
    const c = Array.isArray(d.cadeia) && d.cadeia.length && m ? " (a cadeia registra: " + cadeiaTxt(d.cadeia) + ")" : "";
    linhas.push({ id: d.id, tarefa: d.tarefa, decisao: d.decisao, por: d.por, situacao: m ? "NÃO CUSTODIADA — " + m + c : "assinada pela passkey ✓" });
  }
  // cruzamento inverso: a cadeia guarda a decisão assinada, o banco não tem mais a linha
  const ids = new Set(decisoes.map((d) => String(d.id)));
  const faltam = new Map();
  for (const e of extras.eventos_decisao ?? []) if (depois(e.em) && !ids.has(String(e.decisao))) faltam.set(String(e.decisao), [...(faltam.get(String(e.decisao)) ?? []), e]);
  for (const [id, ev] of faltam) { ruins++; apagadas++; linhas.push({ id: Number(id), tarefa: ev[0].tarefa, situacao: "DECISÃO APAGADA DO BANCO — a cadeia registra: " + cadeiaTxt(ev) }); }
  // C-9: autorizações COORDENA/1 e as ordens que dependem delas
  // a listagem só manda autorização do período ou que sustenta ordem do período: todas são conferidas. Quantidade e prazo saem do corpo assinado
  const validas = new Map(); let aut = 0, autRuins = 0, ordensRuins = 0; const FOLGA = 6e4, cent = (x) => Math.round(Number(x) * 100);
  for (const a of extras.autorizacoes ?? []) {
    aut++; const c = RE_COORDENA.exec(a.corpo ?? ""), m = !c ? "corpo fora do formato COORDENA/1" : c[2] !== a.proposta ? "o corpo é de outra proposta (" + c[2] + ")"
      : c[6] && (+c[6] !== a.ato || !(Math.abs(Date.parse(a.em) - Date.parse(c[7])) <= 6e5 + FOLGA)) ? "ato ou hora gravados não são os do corpo assinado" : conferir(chave, a.corpo, a.assinatura);
    if (m) { ruins++; autRuins++; linhas.push({ id: a.proposta, situacao: "AUTORIZAÇÃO COORDENA/1 NÃO CUSTODIADA — " + m }); continue; }
    validas.set(a.proposta, [...(validas.get(a.proposta) ?? []), { tipo: c[1], ordens: +c[3], custo: cent(c[4]), ato: c[6] ? a.ato : null,
      de: c[6] ? Date.parse(a.em) + FOLGA : Date.parse(c[7]), ate: Math.min(Date.parse(c[7]), c[6] ? Date.parse(a.em) : Infinity) + c[5] * 36e5, usadas: 0, gasto: 0 }]);
    linhas.push({ id: a.proposta, situacao: (c[1] === "autorizar" ? "autorização" : "complemento") + " COORDENA/1 com assinatura da passkey ✓" });
  }
  for (const l of validas.values()) l.sort((x, y) => x.de - y.de);
  // atos numerados (ato=N): autorizações, complementos e suspensões são 1, 2, 3… sem falta; suspender invalida o que veio antes
  const suspensas = new Map(), atos = new Map(), junta = (m, k, v) => m.set(k, [...(m.get(k) ?? []), v]);
  for (const s of extras.suspensoes ?? []) { junta(suspensas, s.proposta, { ato: s.ato, em: Date.parse(s.em) }); junta(atos, s.proposta, s.ato); }
  for (const a of extras.autorizacoes ?? []) if (a.ato != null) junta(atos, a.proposta, a.ato);
  for (const [p, l] of atos) if (validas.has(p) && l.sort((x, y) => x - y).some((n, k) => n !== k + 1)) { ruins++; autRuins++; linhas.push({ id: p, situacao: "FALTA UM ATO NO REGISTRO DA PROPOSTA — autorização, complemento ou suspensão apagada" }); }
  const suspensa = (p, ciclo, em) => ciclo[0].ato != null && (suspensas.get(p) ?? []).some((s) => s.ato > ciclo[0].ato && s.em < em);
  const cicloDe = (p, em) => { const l = validas.get(p) ?? [], i = l.findLastIndex((x) => x.tipo === "autorizar" && x.de <= em + FOLGA); return i < 0 ? [] : l.slice(i).filter((x, n) => !n || (x.tipo === "complementar" && x.de <= em + FOLGA)); };
  for (const o of extras.ordens_coordenadas ?? []) {
    if (!depois(o.em)) continue;
    const em = Date.parse(o.em), ciclo = cicloDe(o.proposta, em);
    const m = !ciclo.length ? "ORDEM COORDENADA SEM AUTORIZAÇÃO VÁLIDA — proposta " + o.proposta + " (autorização ausente, apagada ou inválida)"
      : suspensa(o.proposta, ciclo, em) ? "ORDEM EMITIDA COM A PROPOSTA SUSPENSA — proposta " + o.proposta : em > Math.max(...ciclo.map((x) => x.ate)) ? "ORDEM EMITIDA DEPOIS DA VALIDADE ASSINADA — proposta " + o.proposta
      : !o.vencida_sem_receber && ++ciclo[0].usadas > ciclo.reduce((n, x) => n + x.ordens, 0) ? "ORDEM ALÉM DO NÚMERO ASSINADO — proposta " + o.proposta : null;
    if (m) { ruins++; ordensRuins++; linhas.push({ id: o.ordem, situacao: m }); }
  }
  for (const k of extras.custos ?? []) {
    if (!depois(k.em)) continue;
    const em = Date.parse(k.em), ciclo = cicloDe(k.proposta, em), m = !ciclo.length ? "CUSTO SEM AUTORIZAÇÃO VÁLIDA" : suspensa(k.proposta, ciclo, em) ? "CUSTO COM A PROPOSTA SUSPENSA"
      : em > Math.max(...ciclo.map((x) => x.ate)) + FOLGA ? "ACIONAMENTO DEPOIS DA VALIDADE ASSINADA (custo lançado fora do prazo)"
      : (ciclo[0].gasto += cent(k.custo_brl)) > ciclo.reduce((n, x) => n + x.custo, 0) ? "CUSTO ALÉM DO ASSINADO" : null;
    if (m) { ruins++; ordensRuins++; linhas.push({ id: k.codigo, situacao: m + " — proposta " + k.proposta }); }
  }
  return { integra: ruins === 0, nao_custodiadas: ruins, automaticas, apagadas, autorizacoes: { conferidas: aut, invalidas: autRuins, ordens_sem_autorizacao: ordensRuins }, linhas };
}

if (import.meta.url === "file://" + process.argv[1]) {
  const chave = await ler(CHAVE);
  const impressao = impressaoDe(chave.spki);
  // cadeia: --repo <clone do solutions-estudio> lê todas as versões do arquivo no main; --raiz <impressão registrada pelo D3>
  let cadeiaOk = true;
  if (arg("repo")) {
    const { execFileSync } = await import("node:child_process");
    const g = (...a) => execFileSync("git", ["-C", arg("repo"), ...a], { encoding: "utf8" });
    const shas = g("log", "--reverse", "--format=%H", "origin/main", "--", "custodia/renato-passkey.json").trim().split("\n").filter(Boolean);
    const versoes = shas.map((h) => JSON.parse(g("show", `${h}:custodia/renato-passkey.json`)));
    const cad = conferirCadeia(versoes, arg("raiz"));
    console.log(`cadeia de chaves: ${versoes.length} versão(ões) no main — ${cad.integra ? "íntegra ✓" : "VIOLADA"}`); cad.erros.forEach((e) => console.log("  ✗ " + e));
    if (!arg("raiz")) console.log("  (sem --raiz: a primeira chave não foi comparada com o registro do D3)");
    cadeiaOk = cad.integra && cad.atual === impressao;
  } else { const cad = conferirCadeia([chave], arg("raiz")); cadeiaOk = cad.integra; cad.erros.forEach((e) => console.log("  ✗ " + e)); }
  const dados = arg("decisoes") ? await ler(arg("decisoes"))
    : await (await fetch(PTS + "/pts/v1/custodia/decisoes" + (arg("desde") ? "?desde=" + encodeURIComponent(arg("desde")) : ""), { headers: { Authorization: "Bearer " + process.env.PTS_TOKEN } })).json();
  if (!Array.isArray(dados.decisoes)) { console.error("resposta sem decisões:", JSON.stringify(dados).slice(0, 300)); process.exit(2); }
  const r = conferirTodas(chave, dados.decisoes, arg("desde") || chave.desde, dados);
  if (dados.conferencia !== "D1-CUSTODIA/2") console.log("⚠ listagem sem a cadeia nem as autorizações COORDENA/1 (servidor anterior à D1-CUSTODIA/2): fechamento automático não é aceito");
  console.log(`chave fixada no GitHub: ${impressao} (desde ${chave.desde})${dados.impressao_fixada && dados.impressao_fixada !== impressao ? " ⚠ o servidor usa OUTRA chave: " + dados.impressao_fixada : ""}`);
  for (const l of r.linhas) console.log(`#${l.id} ${l.tarefa ?? ""} ${l.decisao ?? ""} ${l.por ?? ""} — ${l.situacao}`);
  if (r.automaticas) console.log(`${r.automaticas} fechamento(s) automático(s) da Central, sem nenhum rastro de decisão humana: não são decisões do Renato`);
  if (r.autorizacoes.conferidas) console.log(`autorizações COORDENA/1 conferidas: ${r.autorizacoes.conferidas} (inválidas: ${r.autorizacoes.invalidas}; ordens sem autorização: ${r.autorizacoes.ordens_sem_autorizacao})`);
  const ok = r.integra && cadeiaOk;
  console.log(ok ? "CUSTÓDIA ÍNTEGRA" : `CUSTÓDIA VIOLADA: ${r.nao_custodiadas} decisão(ões) sem assinatura válida${cadeiaOk ? "" : "; cadeia de chaves inválida"}`);
  process.exit(ok ? 0 : 1);
}
