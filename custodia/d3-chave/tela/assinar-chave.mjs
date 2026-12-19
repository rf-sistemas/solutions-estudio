// Tela de assinatura do documento D3-CHAVE/1 (T1-c do parecer D3 2dcd026). O titular confere o texto e assina com a passkey.
//  - o documento é montado SÓ dos dados do formulário; a impressão é CALCULADA da chave pública, nunca digitada;
//  - o texto exibido é exatamente textoDaTela(documento) e o que a passkey assina é sha256(textoAssinado(documento)), ambos da
//    MESMA biblioteca usada pela Central, pela rotina do D3 e pelo verificador offline (lib/d3-chave.mjs);
//  - o núcleo (ordens-core.mjs) e a passkey fixada (renato-passkey.json) são conferidos pelo sha256 ANTES de qualquer uso;
//  - depois do toque, o documento assinado é conferido de novo aqui (conferirDocumento) e só então é mostrado;
//  - a tela NÃO envia nada: só lê os próprios arquivos. O resultado é um arquivo para o D3 conferir offline (T1-e).
import * as C from "../lib/d3-chave.mjs";
/*CONFIG*/
const CONFIG = { projeto: "lxotkjkthjviuectamtl", ambiente: "HOMOLOGAÇÃO", rpId: "rf-sistemas.github.io",
  nucleo_url: "./ordens-core.mjs", passkey_url: "./renato-passkey.json",
  passkey_sha256: "49f8cce67f3206ee70b6a80a6ee2ffe667c79a1bd481ba88ed6cdabdc90817e1" };
/*FIM-CONFIG*/
const $ = (id) => document.getElementById(id), S = crypto.subtle;
const hex = (b) => [...new Uint8Array(b)].map((x) => x.toString(16).padStart(2, "0")).join("");
const CAMPOS = ["acao", "antiga_id", "antiga_pub", "nova_id", "nova_pub", "seq", "anterior", "registros_n", "registros_hash", "motivo", "horas"];
let K = null, passkey = null, plano = null;   // plano = { acao, base, fila: [documento a assinar], assinados: [], pendente: dados do 2º documento da troca }

async function carregar() {
  const nb = await (await fetch(CONFIG.nucleo_url, { cache: "no-store" })).arrayBuffer();
  if (hex(await S.digest("SHA-256", nb)) !== C.NUCLEO_SHA256) throw new Error("PARAR: o núcleo (ordens-core.mjs) é diferente do pino. Não use esta tela.");
  const url = URL.createObjectURL(new Blob([nb], { type: "text/javascript" })); try { K = await import(url); } finally { URL.revokeObjectURL(url); }
  const pb = await (await fetch(CONFIG.passkey_url, { cache: "no-store" })).arrayBuffer();
  if (hex(await S.digest("SHA-256", pb)) !== CONFIG.passkey_sha256) throw new Error("PARAR: a passkey fixada (renato-passkey.json) é diferente do pino. Não use esta tela.");
  const p = JSON.parse(new TextDecoder().decode(pb));
  if (p.rp !== CONFIG.rpId || new URL(p.origem).origin !== location.origin) throw new Error("PARAR: esta tela não está no endereço da passkey fixada.");
  passkey = { credencial: p.credencial, spki: p.spki, rp: p.rp, origem: p.origem };
}
const ctx = () => ({ K, passkey, projeto: CONFIG.projeto });
const inteiro = (t) => (/^(0|[1-9]\d{0,8})$/.test(t) ? Number(t) : NaN);
const iso = (ms) => new Date(ms).toISOString().slice(0, 19) + "Z";

/** Documento a partir dos dados — nenhum campo vem de texto pronto; a impressão sai da chave pública. */
async function documento(acao, chave, base, seq, anterior) {
  let impressao = ""; try { impressao = await C.sha256hex(K.b64u.dec(chave.pub)); } catch { /* validarForma acusa a chave */ }
  return { versao: C.VERSAO_DOC, acao, emissor: C.EMISSOR, agente: C.AGENTE, projeto: CONFIG.projeto, chave_id: chave.id, publica_spki_b64url: chave.pub, impressao_sha256: impressao,
    seq, anterior, registros_n: base.registros_n, registros_hash: base.registros_hash, emitido_em: base.emitido_em, aplicar_ate: base.aplicar_ate, motivo: base.motivo };
}
function limpar() {
  plano = null; $("passo-assinar").hidden = true; $("passo-saida").hidden = true; $("assinar").disabled = true;
  for (const id of ["texto", "erro-dados", "erro-assinar", "ver-motivo", "ver-anterior", "ver-rh", "resumo", "saida-sha"]) $(id).textContent = ""; $("saida").value = "";
  for (const id of CAMPOS) $(id).disabled = false; $("montar").disabled = false;
}
function mostrar(doc, i, total) {
  $("titulo-assinar").textContent = total > 1 ? `2. Confira e assine — documento ${i} de ${total}` : "2. Confira e assine";
  $("texto").textContent = C.textoDaTela(doc, { nomeAmbiente: CONFIG.ambiente });
  $("ver-motivo").textContent = doc.motivo; $("ver-anterior").textContent = doc.anterior === null ? "(nenhum: é o documento nº 1)" : doc.anterior; $("ver-rh").textContent = doc.registros_hash;
  $("passo-assinar").hidden = false; $("assinar").disabled = false;
}
async function montar() {
  limpar(); const v = (id) => $(id).value.trim(), acao = v("acao");
  const n = inteiro(v("registros_n")), horas = inteiro(v("horas")), seq = inteiro(v("seq")), agora = Math.floor(Date.now() / 1000) * 1000;
  if (!(horas >= 1 && horas <= 24)) return void ($("erro-dados").textContent = "Validade: de 1 a 24 horas.");
  const base = { registros_n: n, registros_hash: v("registros_hash") === "" && n === 0 ? C.ZERO64 : v("registros_hash"), motivo: v("motivo"), emitido_em: iso(agora), aplicar_ate: iso(agora + horas * 3600e3) };
  const antiga = { id: v("antiga_id"), pub: v("antiga_pub") }, nova = { id: v("nova_id"), pub: v("nova_pub") }, anterior = v("anterior") === "" ? null : v("anterior");
  for (const [nome, c] of [["atual", antiga], ["nova", nova]]) if ((nome === "atual" ? acao !== "registrar" : acao !== "revogar") && !/^[A-Za-z0-9_-]{59}$/.test(c.pub))
    return void ($("erro-dados").textContent = `Dados recusados: chave ${nome}: chave pública fora do formato (59 caracteres, como o Termux mostrou).`);
  const primeiro = await documento(acao === "registrar" ? "registrar" : "revogar", acao === "registrar" ? nova : antiga, base, seq, anterior);
  let m = await C.validarForma(primeiro, ctx());
  if (!m && acao === "troca") {                      // o 2º documento só existe depois da 1ª assinatura (leva o hash dela); a forma já é conferida agora
    m = await C.validarForma(await documento("registrar", nova, base, seq + 1, C.ZERO64), ctx());
    if (!m && (nova.id === antiga.id || nova.pub === antiga.pub)) m = "a chave nova tem de ser diferente da atual (chave_id e chave pública)";
    if (m) m = "chave nova: " + m;
  }
  if (m) return void ($("erro-dados").textContent = "Dados recusados: " + m);
  plano = { acao, base, fila: [primeiro], assinados: [], pendente: acao === "troca" ? { nova, seq: seq + 1 } : null, total: acao === "troca" ? 2 : 1 };
  for (const id of CAMPOS) $(id).disabled = true; $("montar").disabled = true;    // os dados ficam travados até "Recomeçar"
  mostrar(primeiro, 1, plano.total);
}
async function assinar() {
  if (!plano || !plano.fila.length) return; const doc = plano.fila[0]; $("assinar").disabled = true; $("erro-assinar").textContent = "";
  try {
    const desafio = await S.digest("SHA-256", new TextEncoder().encode(C.textoAssinado(doc, K)));
    const cred = await navigator.credentials.get({ publicKey: { challenge: desafio, rpId: CONFIG.rpId, userVerification: "required", timeout: 120000,
      allowCredentials: [{ type: "public-key", id: K.b64u.dec(passkey.credencial) }] } });
    const r = cred.response, assinado = { ...doc, autorizacao: { credencial: K.b64u.enc(cred.rawId), autenticador: K.b64u.enc(r.authenticatorData), cliente: K.b64u.enc(r.clientDataJSON), assinatura: K.b64u.enc(r.signature) } };
    const m = await C.conferirDocumento(assinado, ctx());                          // confere de novo: forma + passkey fixada + conteúdo assinado
    if (m) throw new Error("a assinatura não foi aceita na conferência (" + m + ")");
    plano.fila.shift(); plano.assinados.push(assinado);
    if (plano.pendente) {
      const p = plano.pendente; plano.pendente = null;
      const seg = await documento("registrar", p.nova, plano.base, p.seq, await C.hashDocumento(assinado, K)), m2 = await C.validarForma(seg, ctx());
      if (m2) throw new Error("2º documento recusado: " + m2);
      plano.fila.push(seg); return mostrar(seg, 2, 2);
    }
    await concluir();
  } catch (e) { $("erro-assinar").textContent = "Não assinado: " + (e?.message || e) + " Use Recomeçar se precisar mudar os dados."; $("assinar").disabled = !plano || !plano.fila.length; }
}
async function concluir() {
  const lote = []; for (const d of plano.assinados) lote.push({ documento: JSON.stringify(d), hash: await C.hashDocumento(d, K) });
  const texto = JSON.stringify({ lote }, null, 1);
  $("passo-assinar").hidden = true; $("saida").value = texto; $("saida-sha").textContent = await C.sha256hex(texto);
  $("resumo").textContent = plano.assinados.length === 2 ? "Troca assinada: 2 documentos (revogar + registrar), para aplicar juntos." : `Documento nº ${plano.assinados[0].seq} assinado (${plano.assinados[0].acao}).`;
  $("baixar").href = URL.createObjectURL(new Blob([texto], { type: "application/json" })); $("passo-saida").hidden = false;
}
function ajustarBlocos() { const a = $("acao").value; $("bloco-antiga").hidden = a === "registrar"; $("bloco-nova").hidden = a === "revogar"; }

try {
  await carregar();
  $("estado").textContent = `Arquivos conferidos. Ambiente: ${CONFIG.ambiente} (${CONFIG.projeto}).`; $("dados").hidden = false; ajustarBlocos();
  $("acao").addEventListener("change", ajustarBlocos); $("montar").addEventListener("click", montar); $("assinar").addEventListener("click", assinar); $("recomecar").addEventListener("click", limpar);
} catch (e) { $("estado").textContent = e?.message || String(e); $("estado").className = "erro"; }
