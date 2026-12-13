// OD 016 · M-01 — conferência independente da custódia (roda FORA do Supabase: D3, Renato ou qualquer auditor).
// Lê a chave pública do Renato fixada no GitHub e confere, uma a uma, as decisões tomadas desde a fixação:
// toda decisão precisa da assinatura da passkey dele sobre {decisao, resultado, motivo, em}. Sem assinatura ou com
// assinatura inválida = decisão NÃO custodiada (possível forja por quem administra o banco).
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

export function conferirTodas(chave, decisoes, desde) {
  const linhas = []; let ruins = 0;
  for (const d of decisoes) {
    if (desde && new Date(d.decidido_em) < new Date(desde)) { linhas.push({ id: d.id, situacao: "anterior à custódia" }); continue; }
    const m = conferir(chave, corpoDecisao({ decisao: d.id, resultado: d.decisao, motivo: d.motivo_assinado ?? "", em: d.em }), d.passkey);
    if (m) ruins++;
    linhas.push({ id: d.id, tarefa: d.tarefa, decisao: d.decisao, por: d.por, situacao: m ? "NÃO CUSTODIADA — " + m : "assinada pela passkey ✓" });
  }
  return { integra: ruins === 0, nao_custodiadas: ruins, linhas };
}

if (import.meta.url === "file://" + process.argv[1]) {
  const chave = await ler(CHAVE);
  const impressao = sha(b64u(chave.spki)).toString("hex").slice(0, 32);
  const dados = arg("decisoes") ? await ler(arg("decisoes"))
    : await (await fetch(PTS + "/pts/v1/custodia/decisoes" + (arg("desde") ? "?desde=" + encodeURIComponent(arg("desde")) : ""), { headers: { Authorization: "Bearer " + process.env.PTS_TOKEN } })).json();
  if (!Array.isArray(dados.decisoes)) { console.error("resposta sem decisões:", JSON.stringify(dados).slice(0, 300)); process.exit(2); }
  const r = conferirTodas(chave, dados.decisoes, arg("desde") || chave.desde);
  console.log(`chave fixada no GitHub: ${impressao} (desde ${chave.desde})${dados.impressao_fixada && dados.impressao_fixada !== impressao ? " ⚠ o servidor usa OUTRA chave: " + dados.impressao_fixada : ""}`);
  for (const l of r.linhas) console.log(`#${l.id} ${l.tarefa ?? ""} ${l.decisao ?? ""} ${l.por ?? ""} — ${l.situacao}`);
  console.log(r.integra ? "CUSTÓDIA ÍNTEGRA" : `CUSTÓDIA VIOLADA: ${r.nao_custodiadas} decisão(ões) sem assinatura válida`);
  process.exit(r.integra ? 0 : 1);
}
