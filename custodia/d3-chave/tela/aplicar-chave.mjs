// Aplicação do documento D3-CHAVE/1 já assinado (T1) — solução mínima para o titular aplicar pelo navegador, com o login do painel.
//  - NÃO pede usuário nem senha e não guarda nada: usa a sessão que o painel (homologacao.html) deixou nesta aba (sessionStorage
//    "sol_sessao"). O token só sai daqui no cabeçalho Authorization do único pedido, para a Central; nunca vai para a tela, URL ou log;
//  - confere de novo, antes de enviar, com a MESMA biblioteca e os mesmos pinos da tela de assinatura: forma, passkey fixada, hash de
//    cada documento e, na troca, o encadeamento. A Central confere tudo outra vez (e a cadeia inteira) antes de gravar;
//  - envia UMA vez, só depois do toque em "Aplicar" com a confirmação marcada. Sem reenvio automático. Não liga o canal.
import * as C from "../lib/d3-chave.mjs";
/*CONFIG*/
const CONFIG = { projeto: "lxotkjkthjviuectamtl", ambiente: "HOMOLOGAÇÃO", rpId: "rf-sistemas.github.io",
  api: "https://lxotkjkthjviuectamtl.supabase.co/functions/v1/pts-hml",
  nucleo_url: "./ordens-core.mjs", passkey_url: "./renato-passkey.json",
  passkey_sha256: "49f8cce67f3206ee70b6a80a6ee2ffe667c79a1bd481ba88ed6cdabdc90817e1" };
/*FIM-CONFIG*/
const ROTA = "/pts/v1/painel/central/d3-chave", MAX_ARQUIVO = 16384;
const $ = (id) => document.getElementById(id), S = crypto.subtle;
const hex = (b) => [...new Uint8Array(b)].map((x) => x.toString(16).padStart(2, "0")).join("");
let K = null, passkey = null, lote = null, enviado = false;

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
/** Token da sessão do painel nesta aba, ou null. Nunca é mostrado nem guardado em outro lugar. */
function token() { try { const s = JSON.parse(sessionStorage.getItem("sol_sessao") || "null"); return typeof s?.access_token === "string" && s.access_token.length > 20 && s.access_token.length < 4000 ? s.access_token : null; } catch { return null; } }
const ctx = () => ({ K, passkey, projeto: CONFIG.projeto });

function limpar(manterArquivo = false) {
  lote = null; $("passo-conferir").hidden = true; $("passo-resultado").hidden = true; $("documentos").textContent = ""; $("confirmo").checked = false; $("aplicar").disabled = true;
  for (const id of ["erro-arquivo", "erro-aplicar", "arq-sha", "resultado", "ativa"]) $(id).textContent = ""; if (!manterArquivo) $("arquivo").value = "";
}
async function lerArquivo() {
  const f = $("arquivo").files[0]; limpar(true); if (!f) return;
  const E = (m) => { $("erro-arquivo").textContent = "Arquivo recusado (" + f.name.slice(0, 60) + "): " + m; $("arquivo").value = ""; };   // recusado: solta o arquivo, para poder escolher de novo
  if (f.size > MAX_ARQUIVO) return E("grande demais para ser o documento da chave");
  const bytes = await f.arrayBuffer(); let j; try { j = JSON.parse(new TextDecoder("utf-8", { fatal: true }).decode(bytes)); } catch { return E("não é o JSON gerado pela tela de assinatura"); }
  if (!j || typeof j !== "object" || Object.keys(j).join() !== "lote" || !Array.isArray(j.lote) || j.lote.length < 1 || j.lote.length > 2) return E("o arquivo tem de ter só o campo \"lote\", com 1 ou 2 documentos");
  const docs = [];
  for (const it of j.lote) {
    if (!it || Object.keys(it).sort().join() !== "documento,hash" || typeof it.documento !== "string" || typeof it.hash !== "string") return E("item do lote fora do formato");
    let d; try { d = JSON.parse(it.documento); } catch { return E("documento ilegível"); }
    const m = await C.conferirDocumento(d, ctx()); if (m) return E("documento nº " + (d?.seq ?? "?") + ": " + m);
    if ((await C.hashDocumento(d, K)) !== it.hash) return E("hash do documento nº " + d.seq + " não confere");
    if (!C.dentroDaJanela(d)) return E("documento nº " + d.seq + " fora do prazo de aplicação (" + d.aplicar_ate + ")");
    docs.push(d);
  }
  if (docs.length === 2 && !(docs[0].acao === "revogar" && docs[1].acao === "registrar" && docs[1].seq === docs[0].seq + 1 && docs[1].anterior === j.lote[0].hash
      && docs[1].registros_n === docs[0].registros_n && docs[1].registros_hash === docs[0].registros_hash)) return E("a troca tem de ser revogar + registrar, encadeados e com a mesma cabeça");
  lote = j.lote; $("arq-sha").textContent = hex(await S.digest("SHA-256", bytes));
  docs.forEach((d, i) => { const h = document.createElement("p"); h.className = "nota"; h.textContent = `Documento ${i + 1} de ${docs.length} · nº ${d.seq} · motivo: ${d.motivo}`;
    const pre = document.createElement("pre"); pre.textContent = C.textoDaTela(d, { nomeAmbiente: CONFIG.ambiente }); $("documentos").append(h, pre); });
  $("passo-conferir").hidden = false;
}
async function aplicar() {
  const t = token(); $("erro-aplicar").textContent = "";
  if (!lote || enviado || !$("confirmo").checked) return;
  if (!t) return void ($("erro-aplicar").textContent = "O login do painel não está mais aberto nesta aba. Entre de novo no painel e volte.");
  $("aplicar").disabled = true; enviado = true;                                   // uma tentativa por carregamento da página: sem reenvio automático
  let r, j = null;
  try { r = await fetch(CONFIG.api + ROTA, { method: "POST", headers: { Authorization: "Bearer " + t, "Content-Type": "application/json" }, body: JSON.stringify({ lote }), cache: "no-store", credentials: "omit", referrerPolicy: "no-referrer" });
    try { j = await r.json(); } catch { j = null; } }
  catch { return void ($("erro-aplicar").textContent = "Sem resposta da Central. NÃO se sabe se o documento entrou: peça ao D3 para conferir a leitura pública antes de tentar de novo (recarregue a página para uma nova tentativa)."); }
  if (r.status === 201 && j && typeof j.ativa !== "undefined") {
    $("passo-conferir").hidden = true; $("passo-arquivo").hidden = true; $("passo-resultado").hidden = false;
    $("resultado").textContent = `Aplicado: ${j.aplicados} documento(s) gravado(s) na Central.`; $("ativa").textContent = j.ativa ? C.impressaoEmGrupos(j.ativa) : "(nenhuma chave ativa: a chave foi revogada)"; return;
  }
  const motivo = r.status === 401 ? "o login do painel venceu ou não é o do titular. Entre de novo no painel e volte" : r.status === 403 ? "este login não é o do titular" : (j?.erro ? String(j.erro).slice(0, 200) : "resposta " + r.status);
  $("erro-aplicar").textContent = `Não aplicado (${r.status}): ${motivo}. Nada foi gravado. Recarregue a página para tentar de novo.`;
}

try {
  await carregar();
  if (!token()) { $("estado").textContent = `Arquivos conferidos. Ambiente: ${CONFIG.ambiente} (${CONFIG.projeto}).`; $("sem-login").hidden = false; }
  else { $("estado").textContent = `Arquivos conferidos. Login do painel encontrado nesta aba. Ambiente: ${CONFIG.ambiente} (${CONFIG.projeto}).`; $("passo-arquivo").hidden = false;
    $("arquivo").addEventListener("change", lerArquivo); $("trocar").addEventListener("click", () => limpar()); $("aplicar").addEventListener("click", aplicar);
    $("confirmo").addEventListener("change", () => { $("aplicar").disabled = !($("confirmo").checked && lote && !enviado); }); }
} catch (e) { $("estado").textContent = e?.message || String(e); $("estado").className = "erro"; }
