// D4 · Demanda nº 20 · segurança final (v4) — tela de ASSINATURA do Renato para o Estúdio (proposta; NÃO publicada).
// Assina, com a passkey do Renato, só quatro coisas: cadastro individual (ESTUDIO-CADASTRO/1 acesso), revisor visual do C-2 (v5,
// ESTUDIO-CADASTRO/1 revisor), ciência de anexos (ESTUDIO-CADASTRO/1 ciencia) e autorização do Motor Claude para UM pedido e UM texto
// (ESTUDIO-MOTOR-AUTORIZA/2, 1–3 usos, 1–24 h).
//  - o corpo é montado SÓ dos campos do formulário pela mesma biblioteca que os testes usam (corpos.mjs);
//  - o núcleo de conferência (custodia/ordens-core.mjs) e a passkey fixada (custodia/renato-passkey.json) são conferidos pelo SHA-256
//    ANTES de qualquer uso, como na tela da chave do D3; depois do toque, a assinatura é conferida aqui com a chave fixada;
//  - a tela NÃO envia nada: devolve a linha SQL para o Renato colar no editor do HML (ou a Joana repassar), e o JSON para o D3 conferir.
// Só funciona publicada no endereço da passkey (rf-sistemas.github.io): publicar é decisão do Renato (roteiro, passo 2a).
import * as P from "./corpos.mjs";
/*CONFIG*/
const CONFIG = { rpId: "rf-sistemas.github.io", nucleo_url: "../../custodia/ordens-core.mjs", passkey_url: "../../custodia/renato-passkey.json",
  nucleo_sha256: "90a4f734e62e83216c5564c9bad09ebb662e9c354394407ae3756d8fbe1c7342",
  passkey_sha256: "49f8cce67f3206ee70b6a80a6ee2ffe667c79a1bd481ba88ed6cdabdc90817e1" };
/*FIM-CONFIG*/
const $ = (id) => document.getElementById(id), S = crypto.subtle;
const hex = (b) => [...new Uint8Array(b)].map((x) => x.toString(16).padStart(2, "0")).join("");
let K = null, passkey = null, pronto = null;

async function carregar() {
  const nb = await (await fetch(CONFIG.nucleo_url, { cache: "no-store" })).arrayBuffer();
  if (hex(await S.digest("SHA-256", nb)) !== CONFIG.nucleo_sha256) throw new Error("PARAR: o núcleo (ordens-core.mjs) é diferente do pino.");
  const url = URL.createObjectURL(new Blob([nb], { type: "text/javascript" })); try { K = await import(url); } finally { URL.revokeObjectURL(url); }
  const pb = await (await fetch(CONFIG.passkey_url, { cache: "no-store" })).arrayBuffer();
  if (hex(await S.digest("SHA-256", pb)) !== CONFIG.passkey_sha256) throw new Error("PARAR: a passkey fixada é diferente do pino.");
  const p = JSON.parse(new TextDecoder().decode(pb));
  if (p.rp !== CONFIG.rpId || new URL(p.origem).origin !== location.origin) throw new Error("PARAR: esta tela não está no endereço da passkey fixada.");
  passkey = { credencial: p.credencial, spki: p.spki, rp: p.rp, origem: p.origem };
}
function dados() {
  const tipo = $("tipo").value, v = (id) => $(id).value.trim();
  if (tipo === "acesso") return { tipo, d: { projeto: v("projeto"), pessoa: v("pessoa").toLowerCase(), papel: v("papel") } };
  if (tipo === "ciencia") return { tipo, d: { projeto: v("projeto") } };
  if (tipo === "revisor") return { tipo, d: { projeto: v("projeto"), pessoa: v("pessoa").toLowerCase() } };
  return { tipo, d: { protocolo: v("protocolo"), projeto: v("projeto"), texto: $("texto").value, usos: Number(v("usos")), horas: Number(v("horas")) } };
}
async function montar() {
  $("erro").textContent = ""; $("saida").value = ""; $("assinar").disabled = true; pronto = null;
  try {
    const { tipo, d } = dados(), em = P.agora(Math.floor(Date.now() / 1000) * 1000);
    const corpo = tipo === "acesso" ? P.corpoAcesso({ ...d, em }) : tipo === "ciencia" ? P.corpoCiencia({ ...d, em })
      : tipo === "revisor" ? P.corpoRevisor({ ...d, em }) : await P.corpoMotor({ ...d, em });
    pronto = { tipo, d, corpo };
    $("corpo").textContent = corpo + (tipo === "motor" ? `\n\nTexto que irá ao Motor Claude (exato):\n${String(d.texto).trim()}` : "");
    $("assinar").disabled = false;
  } catch (e) { $("erro").textContent = "Dados recusados: " + e.message; }
}
async function assinar() {
  if (!pronto) return; $("assinar").disabled = true;
  try {
    if (Date.now() - Date.parse(pronto.corpo.split(" ").pop()) > 9 * 60e3) throw new Error("passaram mais de 9 minutos; monte de novo");
    const cred = await navigator.credentials.get({ publicKey: { challenge: await P.desafio(pronto.corpo), rpId: CONFIG.rpId, userVerification: "required", timeout: 120000,
      allowCredentials: [{ type: "public-key", id: K.b64u.dec(passkey.credencial) }] } });
    const a = P.deAssercao(cred), m = await K.conferirPasskey(passkey, pronto.corpo, a);
    if (m) throw new Error("a assinatura não foi aceita na conferência (" + m + ")");
    const { op, p } = P.parametros(pronto.tipo, pronto.d, pronto.corpo, a);
    $("saida").value = P.sqlPronto(op, p);
    $("ok").textContent = "Assinado e conferido com a chave fixada. Vale por 10 minutos e uma vez só. Copie a linha abaixo.";
  } catch (e) { $("erro").textContent = "Não assinado: " + e.message; $("assinar").disabled = false; }
}
$("tipo").addEventListener("change", () => { for (const el of document.querySelectorAll("[data-tipo]")) el.hidden = !el.dataset.tipo.split(" ").includes($("tipo").value); });
$("montar").addEventListener("click", (e) => { e.preventDefault(); montar(); });
$("assinar").addEventListener("click", (e) => { e.preventDefault(); assinar(); });
carregar().then(() => { $("estado").textContent = "Arquivos conferidos. Preencha e monte o texto."; $("dados").hidden = false; $("tipo").dispatchEvent(new Event("change")); },
  (e) => { $("estado").textContent = e.message; $("estado").className = "erro"; });
