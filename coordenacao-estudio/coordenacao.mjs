// Coordenação pela Joana dentro da conversa do Estúdio (D7, 22/12/2026; ato, saldo, complemento, histórico e Suspender na faixa: D8, 23/12/2026).
// Contrato: coordenacao-d4/CONTRATO-TELA.md do D4 @7935869 e,
// para a interrupção assinada, CONTRATO-RETIRADA.md (tipo "interromper") do mesmo commit.
// DESLIGADA enquanto window.COORDENACAO_PORTA não existir: a comunicação e a passkey são do D8 (ver CONTRATO-D8.md). Este arquivo não usa rede.
// Só acrescenta um cartão por proposta, junto da resposta da Joana, e uma linha acima da conversa. Não altera nada que já existe.
import { autorizar, complementar, montarComplemento } from "./contrato-d4/cliente/coordenacao-cliente.mjs";
import { montarRetirada } from "./contrato-d4/cliente/retirada-cliente.mjs";
import { dev, estadoDe, viva, origem, lerTexto, passosDe, proximo, aprovadoNaAuditoria, emExecucao, publicacaoDe, quemPublica, atosDe, atoVigente, proximoAto } from "./nucleo.mjs";

const INTERVALO_MS = 20000, MAX_CONVERSAS = 12, RE_PROT = /^DEM-\d{8}-[0-9A-Z]{8}$/;
const g = (f, p) => { try { return f(); } catch { return p; } };   // E, joanaAqui e pessoaJoana são do script clássico do Estúdio
const $ = (id) => document.getElementById(id), porta = () => window.COORDENACAO_PORTA;
const esc = (s) => String(s ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]);
const ligada = () => !!porta() && g(() => joanaAqui(), false) && g(() => E.vista, null) === "conversa" && !!g(() => E.projeto.id, null);
const dono = () => g(() => pessoaJoana(), "") + "|" + g(() => E.projeto.id, "");
const quando = (t) => { const d = new Date(t), h = d.toLocaleTimeString("pt-BR", { hour: "2-digit", minute: "2-digit" }); return d.toDateString() === new Date().toDateString() ? h : d.toLocaleDateString("pt-BR", { day: "2-digit", month: "2-digit" }) + ", " + h; };
const reais = (n) => "R$ " + Number(n).toFixed(2).replace(".", ","), curto = (c) => String(c ?? "").slice(0, 7);

let de = null, lendo = false, denovo = false;
const conversas = new Map();   // protocolo → { propostas, ligado, canal (canal_d3 da rota), eventos: Map(seq → evento), seq, central: Map(tarefa → situação), falha }

// ---------- leitura ----------
const naTela = () => [...new Set([...document.querySelectorAll("#fio > .m[data-protocolo], #fio > .m[data-joana-id]")].map((x) => x.dataset.protocolo || x.dataset.joanaId.split("#")[0]))].filter((x) => RE_PROT.test(x)).slice(-MAX_CONVERSAS);
async function ler(prot) {
  const meu = de, c = conversas.get(prot) ?? { propostas: [], eventos: new Map(), seq: 0, central: new Map() }, base = "/estudio/v1/pedidos/" + prot;
  let falha = null;
  try {
    const r = await porta().estudio("GET", base + "/ordens");
    c.fora = false; if (r.status === 200) { c.propostas = r.corpo.propostas ?? []; c.ligado = r.corpo.ligado !== false; c.canal = r.corpo.canal_d3 ?? null; }
    else if ([503, 404, 403].includes(r.status)) { c.propostas = []; c.fora = true; }   // instalação sem a coordenação, ou conversa de outra pessoa: nada a mostrar
    else falha = "leitura " + r.status;
    if (c.propostas.some((p) => p.itens?.some((i) => i.ordens?.length))) {
      const v = await porta().estudio("GET", `${base}?desde=${c.seq}`);
      if (v.status === 200) for (const e of v.corpo.eventos ?? []) { c.eventos.set(e.seq, e); c.seq = Math.max(c.seq, e.seq); } else falha = "leitura " + v.status;
    }
    if (porta().central) for (const p of c.propostas) for (const i of p.itens ?? []) if (i.tarefa && aprovadoNaAuditoria(passosDe(i, [...c.eventos.values()]))) {
      const s = await porta().central("GET", "/pts/v1/maestro/situacao?tarefa=" + encodeURIComponent(i.tarefa)); if (s.status === 200) c.central.set(i.tarefa, s.corpo); else c.central.delete(i.tarefa);
    }
  } catch { falha = "sem resposta"; }
  c.falha = falha; if (meu === de) conversas.set(prot, c);
}
async function atualizar(quais) {
  if (!ligada()) return limparTela();
  if (dono() !== de) { conversas.clear(); de = dono(); limparTela(); }
  if (lendo) { denovo = true; return; } lendo = true;
  try {
    const ps = quais ?? naTela(); for (let i = 0; i < ps.length; i += 4) await Promise.all(ps.slice(i, i + 4).map(ler));
    if (ligada() && dono() === de) desenhar();
  } finally { lendo = false; if (denovo) { denovo = false; atualizar(); } }
}
const acompanhar = () => atualizar(naTela().filter((x) => { const c = conversas.get(x); return !c || (!c.fora && (c.falha || c.propostas.some(viva))); }));

// ---------- cartão ----------
const IC = { feito: '<path d="M5 12.5l4.5 4.5L19 7.5"/>', agora: '<circle cx="12" cy="12" r="4" fill="currentColor" stroke="none"/>', alerta: '<path d="M12 6v7M12 17.5v.1"/>', espera: '<circle cx="12" cy="12" r="8"/><path d="M12 7.5V12l3 2"/>', parado: '<path d="M7 7l10 10M17 7L7 17"/>' };
const passo = (icone, titulo, texto, extra = "") => `<li class="${icone}"><span class="ic"><svg viewBox="0 0 24 24" aria-hidden="true">${IC[icone]}</svg></span><div><b>${titulo}</b>${texto ? ` <span>${texto}</span>` : ""}${extra}</div></li>`;
const bt = (acao, rotulo, cls, extra = "") => `<button type="button" class="bt ${cls}" data-co="${acao}"${extra}>${rotulo}</button>`;
function itemHtml(p, i, t, c) {
  const passos = passosDe(i, [...c.eventos.values()], c.canal), prox = proximo(p, i, passos, c.canal), pub = c.central.get(i.tarefa) ? publicacaoDe(c.central.get(i.tarefa)) : null, linhas = [];
  for (const x of passos) linhas.push(passo(x.icone, `${esc(x.nome)} · ${esc(x.quem)}`, `${esc(x.texto)}, ${quando(x.em)}`, (x.commit && x.resultado === "entrega" ? `<small>Versão ${esc(curto(x.commit))}</small>` : "") + (x.detalhe ? `<small>${esc(x.detalhe)}</small>` : "")));
  if (prox) linhas.push(passo(prox.icone, esc(prox.texto), "", (prox.detalhe ? `<small>${esc(prox.detalhe)}</small>` : "") + (prox.janela ? `<a class="bt l" href="atividade.html">Abrir a tela da janela</a>` : "") + (prox.complemento && c.ligado && podeDecidir() ? bt("complementar", "Assinar complemento", "l") : "")));
  if (aprovadoNaAuditoria(passos)) {
    if (!pub) linhas.push(passo("espera", "Falta a sua decisão", "", "<small>Aprovação e publicação são na tela de assinatura do Maestro.</small>"));
    else {
      if (pub.parado) linhas.push(passo("parado", "Publicação interrompida", `por ${esc(quemPublica(pub.parado.por))}, ${quando(pub.parado.em)}`, pub.parado.texto ? `<small>${esc(pub.parado.texto)}</small>` : ""));
      linhas.push(passo(pub.icone, esc(pub.texto), pub.em ? quando(pub.em) : "", (pub.interromper ? `<small>Iniciada por ${esc(quemPublica(pub.interromper.por))}, versão ${esc(curto(pub.interromper.commit))}</small>` : "")
        + (pub.interromper && podeDecidir() ? bt("interromper", "Interromper publicação", "l p", ` data-tarefa="${esc(i.tarefa)}"`) : "") + (pub.decidir && porta().abrirDecisao ? bt("decidir", "Abrir a decisão", "l", ` data-tarefa="${esc(i.tarefa)}"`) : "")));
    }
  }
  const instr = t ? (p.estado === "proposta" ? `<p>${esc(t.instrucao)}</p>` : "") : "";
  return `<li class="co-item"><span class="co-dev">${esc(dev(i.para))}</span><div><h4>${esc(i.titulo)}</h4>${t?.tipo === "revisar" ? "<small>Só revisão</small>" : ""}${instr}${linhas.length ? `<ol class="co-passos">${linhas.join("")}</ol>` : ""}</div></li>`;
}
const atosHtml = (l) => `<ol class="co-atos">${l.map((a) => `<li><b>Ato nº ${esc(a.n)}</b> <span>${esc(a.texto)}, ${quando(a.em)}</span>${a.motivo ? `<small>${esc(a.motivo)}</small>` : ""}</li>`).join("")}</ol>`;
const podeDecidir = () => porta()?.podeDecidir !== false;
function cartaoHtml(p, c) {
  const e = estadoDe(p), t = lerTexto(p), leitura = !viva(p);
  const topo = `<div class="co-topo"><b>Proposta da Joana</b><span class="selo ${e.tom}">${esc(e.rotulo)}</span></div>`;
  if (leitura) return topo + `${t ? `<p>${esc(t.resumo)}</p>` : ""}${p.motivo && p.estado === "recusada" ? `<p class="co-nota">Motivo: ${esc(p.motivo)}</p>` : ""}<details><summary>Texto da proposta</summary><pre>${esc(p.texto)}</pre></details>`;
  const val = p.estado === "autorizada" ? ["Vale até", quando(p.autorizada_ate)] : p.estado === "autorizacao_vencida" ? ["Venceu", quando(p.autorizada_ate)] : ["Validade", `${p.validade_h} h depois da assinatura`];
  const usa = p.estado === "proposta" ? `até ${p.teto_ordens}` : `${p.ordens_usadas} de ${p.teto_ordens}${p.ordens_reservadas ? `, ${p.ordens_reservadas} ${p.ordens_reservadas > 1 ? "reservadas" : "reservada"}` : ""}`;
  const vale = atoVigente(p), prox = proximoAto(p), ato = vale ? `nº ${vale}, em vigor` : prox ? `nº ${prox}, a assinar` : "não informado", atos = atosDe(p);
  const custo = p.estado === "proposta" ? `até ${reais(p.custo_max_brl)}` : `${reais(p.custo_usado_brl)} de ${reais(p.custo_max_brl)}`;
  const acoes = e.acoes.filter((a) => a === "suspender" || (podeDecidir() && (a === "recusar" || c.ligado))).map((a) => a === "autorizar" ? bt(a, p.estado === "proposta" ? "Autorizar" : "Autorizar de novo", "") : a === "recusar" ? bt(a, "Recusar", "l") : a === "complementar" ? bt(a, "Complementar", "l") : bt(a, "Suspender", "l p")).join("");
  return topo + (t ? `<p>${esc(t.resumo)}</p>` : "") + `<ul class="co-itens">${(p.itens ?? []).map((i, k) => itemHtml(p, i, t?.itens[k], c)).join("")}</ul>
    <dl><div><dt>Ordens</dt><dd>${usa}</dd></div><div><dt>Custo dos acionamentos</dt><dd>${custo}</dd></div><div><dt>${val[0]}</dt><dd>${val[1]}</dd></div><div><dt>Ato</dt><dd>${ato}</dd></div></dl>
    ${c.ligado ? "" : `<p class="co-nota">A coordenação está desligada. Nada pode ser assinado agora${p.estado === "autorizada" ? "; suspender continua valendo" : ""}.</p>`}
    ${p.estado === "autorizada" && p.motivo ? `<p class="co-nota">Nenhuma ordem sai agora: ${esc(p.motivo)}.</p>` : ""}
    ${c.canal && !c.canal.canal ? `<p class="co-nota">A auditoria do D3 está parada: ${esc(c.canal.motivo ?? "canal indisponível")}.</p>` : ""}
    ${p.estado === "suspensa" ? `<p class="co-nota">${p.motivo ? `Motivo: ${esc(p.motivo)}. ` : ""}Nenhuma ordem nova sai.${p.aviso ? " " + esc(p.aviso) : ""}</p>` : ""}
    ${t ? "" : `<p class="co-nota">Não consegui separar os itens deste texto. Leia o original antes de decidir.</p>`}
    <details ${t ? "" : "open"}><summary>${p.estado === "proposta" ? "Texto completo que você assina" : "Texto completo da proposta"}</summary><pre>${esc(p.texto)}</pre></details>${atos.length ? `<details class="co-hist"><summary>Histórico dos atos (${atos.length})</summary>${atosHtml(atos)}</details>` : ""}${acoes ? `<div class="co-acoes">${acoes}</div>` : ""}`;
}
/** depois da primeira resposta da Joana à mensagem de origem; sem ela, depois da mensagem; sem a mensagem, no fim daquela conversa */
function ancora(prot, seq) {
  const fio = $("fio"), minha = seq != null && fio.querySelector(`:scope > [data-minha-id="${prot}#${seq}"]`); if (!minha) return [...fio.querySelectorAll(":scope > .m")].filter((x) => x.dataset.protocolo === prot || x.dataset.joanaId?.startsWith(prot + "#")).pop() ?? null;
  let a = minha; for (let x = minha.nextElementSibling; x && !x.classList.contains("c"); x = x.nextElementSibling) { if (x.classList.contains("co-cartao")) continue; if (x.classList.contains("joana") && x.dataset.joanaId?.startsWith(prot + "#")) return x; if (x.dataset.protocolo === prot || x.classList.contains("registro-joana")) a = x; }
  return a;
}
function semPular(fazer) { const m = $("msgs"), fim = m && m.scrollHeight - m.scrollTop - m.clientHeight < 80; fazer(); if (fim) m.scrollTop = m.scrollHeight; }
function desenhar() {
  if (!$("fio")) return;
  semPular(() => {
    const vistos = new Set(), ultimo = new Map();
    for (const [prot, c] of conversas) for (const p of [...c.propostas].reverse()) {   // a rota devolve a mais nova primeiro
      const a = ancora(prot, origem(p)); if (!a) continue; vistos.add(p.proposta);
      let d = $("fio").querySelector(`:scope > .co-cartao[data-proposta="${CSS.escape(p.proposta)}"]`), h = cartaoHtml(p, c);
      if (!d) { d = document.createElement("section"); d.className = "co-cartao"; d.dataset.proposta = p.proposta; d.dataset.protocolo = prot; d.setAttribute("aria-label", "Proposta da Joana"); }
      if (d.desenhado !== h) { const abertos = [...d.querySelectorAll("details[open]")].map((x) => x.className); d.innerHTML = d.desenhado = h; d.querySelectorAll("details").forEach((x) => { if (abertos.includes(x.className)) x.open = true; }); }
      d.dataset.estado = p.estado; const lugar = ultimo.get(a) ?? a; if (d.previousElementSibling !== lugar) lugar.after(d); ultimo.set(a, d);
    }
    document.querySelectorAll("#fio > .co-cartao").forEach((d) => vistos.has(d.dataset.proposta) || d.remove());
    faixa();
  });
}
const todasAsPropostas = () => [...conversas.values()].flatMap((c) => c.propostas);
/** uma linha acima da conversa, no mesmo desenho da faixa "Hoje": o que espera o Renato ou o que está andando */
function faixa() {
  const todas = [...conversas.values()].flatMap((c) => c.propostas.map((p) => ({ p, c }))).filter(({ p }) => $("fio").querySelector(`:scope > .co-cartao[data-proposta="${CSS.escape(p.proposta)}"]`)?.offsetParent);
  const so = (e) => todas.filter(({ p }) => p.estado === e), assina = so("proposta"), roda = so("autorizada"), vence = so("autorizacao_vencida");
  const espera = roda.filter(({ p, c }) => p.itens?.some((i) => proximo(p, i, passosDe(i, [...c.eventos.values()], c.canal), c.canal)?.janela));
  const x = assina.length ? [assina, assina.length > 1 ? `${assina.length} propostas da Joana esperam a sua assinatura` : "Uma proposta da Joana espera a sua assinatura", 1] : vence.length ? [vence, "Uma autorização venceu", 1] : espera.length ? [espera, "A janela de trabalho precisa ser aberta", 1]
    : roda.length ? [roda, roda.some(({ p }) => emExecucao(p).length) ? "Em andamento: " + [...new Set(roda.flatMap(({ p }) => emExecucao(p).map((y) => y.quem)))].join(", ") : "Autorizada, vale até " + quando(roda.at(-1).p.autorizada_ate)] : null;
  let f = $("coFaixa"); if (!x) return f?.remove();
  if (!f) { f = document.createElement("div"); f.id = "coFaixa"; $("msgs").before(f); f.onclick = (ev) => ev.target.closest("[data-co]") ? ACOES.suspender(todasAsPropostas().find((q) => q.proposta === f.dataset.suspende)) : $("fio").querySelector(`:scope > .co-cartao[data-proposta="${CSS.escape(f.dataset.alvo)}"]`)?.scrollIntoView({ block: "start", behavior: matchMedia("(prefers-reduced-motion:reduce)").matches ? "auto" : "smooth" }); }
  f.className = "ed-faixa" + (x[2] ? " alerta" : ""); f.dataset.alvo = x[0].at(-1).p.proposta; f.dataset.suspende = roda.length === 1 ? roda[0].p.proposta : "";   // com mais de uma autorizada, suspende-se no cartão de cada uma
  const h = `<button type="button" class="co-ver"><b>Coordenação:</b> ${esc(x[1])}<span>Ver</span></button>${roda.length === 1 ? bt("suspender", "Suspender", "l p") : ""}`; if (f.desenhado !== h) f.innerHTML = f.desenhado = h;
}
function limparTela() { document.querySelectorAll("#fio > .co-cartao, #coFaixa").forEach((x) => x.remove()); if ($("coFolha")?.open && !ocupada) $("coFolha").close(); }

// ---------- folha de assinatura, recusa e suspensão ----------
let ocupada = false;
function folha() { let d = $("coFolha"); if (d) return d; d = document.createElement("dialog"); d.id = "coFolha"; d.setAttribute("aria-labelledby", "coTitulo"); document.body.append(d);
  d.addEventListener("cancel", (e) => { if (ocupada) e.preventDefault(); }); d.addEventListener("click", (e) => { if (e.target.closest("[data-fechar]") && !ocupada) d.close(); }); return d; }
/** desenha a folha e devolve só depois de concluir ou desistir. fazer(texto, enviar, f) monta e envia; enviar guarda o pedido para repetir sem assinar de novo.
 *  lado = segunda coluna (no tablet na horizontal fica ao lado do texto, com os botões embaixo dela). depois(corpo) = o que mostrar quando o servidor registrou; sem ele, a folha fecha */
function abrirFolha({ titulo, corpo, lado = "", motivo, botao, cls = "", fazer, depois, aoMudar }) {
  const d = folha(), [min, max] = motivo ?? []; let pendente = null;
  d.className = lado ? "co-larga" : "";
  d.innerHTML = `<form novalidate><div class="co-rolo"><h2 id="coTitulo">${titulo}</h2>${corpo}${motivo ? `<label>Motivo<textarea rows="3" maxlength="${max}"></textarea></label>` : ""}</div>${lado ? `<div class="co-lado">${lado}</div>` : ""}
    <div class="co-pe"><p class="co-falha" role="alert"></p><button class="bt ${cls}">${botao}</button><button type="button" class="bt l" data-fechar>Voltar</button></div></form>`;
  const f = d.querySelector("form"), falha = f.querySelector(".co-falha"), ok = f.querySelector(".co-pe .bt"), txt = f.querySelector("textarea");
  const trava = (s) => { ocupada = s; f.querySelectorAll("button,textarea,input").forEach((x) => (x.disabled = s)); };
  const enviar = async (metodo, caminho, corpo, via = "estudio") => { pendente = { metodo, caminho, corpo, via }; try { return await porta()[via](metodo, caminho, corpo); } catch { throw Object.assign(new Error("sem resposta"), { semResposta: true }); } };
  f.oninput = () => { falha.textContent = ""; if (pendente) { pendente = null; ok.textContent = botao; } aoMudar?.(f, ok); };
  f.onsubmit = async (ev) => {
    ev.preventDefault(); if (ocupada) return; const texto = txt?.value.trim() ?? ""; if (txt && texto.length < min) { falha.textContent = `Escreva o motivo, com pelo menos ${min} letras.`; return txt.focus(); }
    falha.textContent = ""; trava(true); let feito = null;
    try {
      const r = pendente ? await enviar(pendente.metodo, pendente.caminho, pendente.corpo, pendente.via) : await fazer(texto, enviar, f); pendente = null; ok.textContent = botao;
      if ([200, 201].includes(r.status)) { feito = r; if (!depois && r.corpo?.aviso && r.corpo?.tipo) g(() => aviso("Registrado, com um aviso: " + r.corpo.aviso, 9000)); }
      else if (r.status === 409 && /relógio|hora do aparelho/i.test(r.corpo?.erro ?? "")) falha.textContent = `Acerte a data e a hora do aparelho e assine de novo. Nada foi registrado. Motivo: ${r.corpo.erro}.`;
      else if (r.status === 409) { falha.textContent = `Mudou desde que você abriu: ${r.corpo?.erro ?? "leia de novo"}. Nada foi registrado agora.`; ok.hidden = true; }
      else falha.textContent = `${{ 401: "Entre de novo no Estúdio.", 423: "A coordenação está desligada.", 403: "A Central não aceitou." }[r.status] ?? "Não foi registrado."} Nada mudou. ${r.corpo?.erro ? "Motivo: " + r.corpo.erro + "." : ""}`;
    } catch (e) {
      if (e.semResposta) { falha.textContent = "Sem resposta. Ainda não dá para saber se foi registrado. Tentar de novo não registra duas vezes."; ok.textContent = "Tentar de novo"; }
      else { pendente = null; falha.textContent = e.name === "NotAllowedError" ? "Assinatura cancelada ou tempo esgotado. Nada foi registrado." : `Não assinei: ${e.message}. Nada foi registrado.`; }
    }
    trava(false); if (pendente) f.querySelectorAll("textarea,input").forEach((x) => (x.disabled = true));
    if (feito) { const h = depois?.(feito.corpo ?? {}); if (h) { d.className = ""; f.innerHTML = `<div class="co-rolo" role="status">${h}</div><div class="co-pe"><button type="button" class="bt co-so" data-fechar>Fechar</button></div>`; f.querySelector("[data-fechar]").focus(); f.onsubmit = (e) => e.preventDefault(); } else d.close(); }
    await atualizar();
  };
  if (!d.open) d.showModal(); (txt ?? f.querySelector("input") ?? ok).focus({ preventScroll: true }); d.querySelector(".co-rolo").scrollTop = 0; aoMudar?.(f, ok);
}
const rota = (p, acao) => `/estudio/v1/pedidos/${p.protocolo}/ordens/${acao}`, assinarTexto = (t) => porta().assinar(t, null);
const dado = (nome, valor, nota = "") => `<div><dt>${nome}</dt><dd>${valor}${nota ? `<small>${nota}</small>` : ""}</dd></div>`;
const anteriores = (p) => { const l = atosDe(p); return l.length ? `<h3>Atos anteriores</h3>${atosHtml(l)}` : ""; };
/** o que a assinatura libera, ao lado do texto que é assinado. Os números saem do próprio texto; se ele não puder ser lido, só o texto aparece */
function resumoDaAssinatura(p) {
  const t = lerTexto(p), c = conversas.get(p.protocolo); if (!t) return `<p class="co-nota">Não consegui separar os itens deste texto. Leia o original inteiro antes de decidir.</p><dl>${dado("Ato", "nº " + esc(proximoAto(p) ?? "não informado"))}</dl>${anteriores(p)}`;
  return `<h3>${t.itens.length > 1 ? `${t.itens.length} tarefas` : "Uma tarefa"}</h3><ul class="co-tarefas">${t.itens.map((i) => `<li><span class="co-dev">${esc(dev(i.para))}</span><b>${esc(i.titulo)}</b></li>`).join("")}</ul>
    <h3>Limites desta assinatura</h3><dl>${dado("Ordens", `até ${t.ordens}`, "execução, auditoria e correção")}${dado("Custo dos acionamentos", `até ${reais(t.custo)}`, "sem o consumo de IA de cada agente")}${dado("Validade", `${t.horas} h`, `assinando agora, até ${quando(Date.now() + t.horas * 36e5)}`)}${dado("Ato", `nº ${esc(proximoAto(p) ?? "não informado")}`, "vale uma vez")}</dl>
    ${c?.canal && !c.canal.canal ? `<p class="co-nota">A auditoria do D3 está parada: ${esc(c.canal.motivo ?? "canal indisponível")}.</p>` : ""}<p>Você pode suspender a qualquer momento, sem assinatura.</p>${anteriores(p)}`;
}
const autorizadaHtml = (p) => (r) => `<h2>Coordenação autorizada</h2><p>Ato nº ${esc(p.ato)} registrado. Vale até <b>${quando(r.autorizada_ate)}</b>.</p><p>As ordens só saem com a janela de trabalho aberta. Para parar, toque em Suspender, acima da conversa.</p>`;
const lerMais = (f) => { const n = (k) => { const v = f.elements[k].value.trim().replace(",", "."); return v === "" ? NaN : Number(v); }; return { ordens: n("ordens"), custo_brl: n("custo"), horas: n("horas") }; };
const ACOES = {
  autorizar: (p) => abrirFolha({ titulo: p.estado === "proposta" ? "Autorizar a coordenação automática" : "Autorizar de novo", botao: "Assinar com passkey", corpo: `<p>Você assina exatamente este texto. Autorizar não abre a janela de trabalho.</p><pre>${esc(p.texto)}</pre>`, lado: resumoDaAssinatura(p),
    fazer: (_, enviar) => autorizar(p, { assinar: assinarTexto, chamar: enviar }), depois: autorizadaHtml(p) }),
  // mais ordens, custo ou prazo para a MESMA proposta: o resumo mostrado sai da mesma função que monta o corpo assinado
  complementar: (p) => abrirFolha({ titulo: "Assinar um complemento", botao: "Assinar com passkey", corpo: `<p>Mais saldo para a mesma proposta. As tarefas e as instruções não mudam.</p>
      <div class="co-campos"><label>Mais ordens<input name="ordens" inputmode="numeric" value="2"></label><label>Mais custo (R$)<input name="custo" inputmode="decimal" value="0,00"></label><label>Validade (horas)<input name="horas" inputmode="numeric" value="${Math.min(24, Number(p.validade_h) || 8)}"></label></div><p class="co-resumo" aria-live="polite"></p>`,
    lado: `<h3>Hoje, nesta proposta</h3><dl>${dado("Ordens", `${p.ordens_usadas} de ${p.teto_ordens} usadas`, `${p.ordens_reservadas ?? 0} reservadas`)}${dado("Custo dos acionamentos", `${reais(p.custo_usado_brl)} de ${reais(p.custo_max_brl)}`)}${dado("Vale até", quando(p.autorizada_ate))}${dado("Ato", `nº ${esc(proximoAto(p) ?? "não informado")}`, "vale uma vez")}</dl>${anteriores(p)}`,
    aoMudar: (f, ok) => montarComplemento(p, lerMais(f)).then((x) => { f.querySelector(".co-resumo").textContent = x.resumo; ok.disabled = ocupada; }, (e) => { f.querySelector(".co-resumo").textContent = "Falta acertar: " + e.message; ok.disabled = true; }),
    fazer: (_, enviar, f) => complementar(p, lerMais(f), { assinar: assinarTexto, chamar: enviar }), depois: (r) => `<h2>Complemento registrado</h2><p>Ato nº ${esc(p.ato)}. Agora são até ${esc(r.ordens)} ordens e ${reais(r.custo_max_brl)} de acionamentos, até <b>${quando(r.autorizada_ate)}</b>.</p>` }),
  recusar: (p) => abrirFolha({ titulo: "Recusar a proposta", botao: "Recusar", cls: "r", motivo: [3, 500], corpo: "<p>Nenhuma ordem sai. A Joana pode fazer outra proposta. Não pede assinatura.</p>",
    fazer: (motivo, enviar) => enviar("POST", rota(p, "recusar"), { proposta: p.proposta, motivo }) }),
  suspender: (p) => p && abrirFolha({ titulo: "Suspender a coordenação", botao: "Suspender agora", cls: "r", motivo: [3, 500], corpo: "<p>Nenhuma ordem nova sai. O que já está em andamento continua até receber ordem de parar. Não pede assinatura; para voltar, você assina de novo.</p>",
    fazer: (motivo, enviar) => enviar("POST", rota(p, "suspender"), { proposta: p.proposta, motivo }), depois: (r) => `<h2>Coordenação suspensa</h2><p>${esc(r.aviso ?? "Nenhuma ordem nova sai.")}</p>` }),
};
async function interromper(p, tarefa, botao) {
  const visto = publicacaoDe(conversas.get(p.protocolo)?.central.get(tarefa))?.interromper; if (!visto) return atualizar();
  botao.disabled = true; let r; try { r = await porta().central("POST", "/pts/v1/maestro/retirada/apresentar", { tarefa, tipo: "interromper" }); } catch { r = { status: 0 }; }
  botao.disabled = false; const c = r.corpo?.conteudo;
  if (r.status !== 201 || !c) { g(() => aviso(`Não abri a interrupção: ${r.corpo?.erro ?? "sem resposta da Central"}. Nada mudou.`, 8000)); return atualizar(); }
  if (c.inicio !== visto.inicio || c.commit !== visto.commit) { g(() => aviso("A publicação mudou. Confira de novo antes de interromper.", 8000)); return atualizar(); }
  if (!r.corpo.passkey) return g(() => aviso("A sua passkey não está cadastrada. Cadastre no Painel de homologação.", 8000));
  const chave = "int-" + crypto.randomUUID();
  abrirFolha({ titulo: "Interromper a publicação", botao: "Assinar com passkey", cls: "r", motivo: [5, 1500],
    corpo: `<p>${esc(c.efeito)}</p><dl><div><dt>Versão</dt><dd>${esc(curto(c.commit))}</dd></div><div><dt>Iniciada por</dt><dd>${esc(quemPublica(c.iniciada_por))}</dd></div><div><dt>Início</dt><dd>${quando(c.iniciada_em)}</dd></div></dl>`,
    fazer: async (texto, enviar) => enviar("POST", "/pts/v1/maestro/retirada/decisoes", await montarRetirada({ apresentacao: r.corpo, tipo: "interromper", esperado: { aprovacao: c.aprovacao, commit: visto.commit }, texto, chave, assinar: (t) => porta().assinar(t, r.corpo.passkey) }), "central") });
}
document.addEventListener("click", (ev) => {
  const b = ev.target.closest?.("#fio > .co-cartao [data-co]"); if (!b || !ligada()) return;
  const d = b.closest(".co-cartao"), p = conversas.get(d.dataset.protocolo)?.propostas.find((x) => x.proposta === d.dataset.proposta); if (!p) return;
  if (b.dataset.co === "interromper") interromper(p, b.dataset.tarefa, b); else if (b.dataset.co === "decidir") porta().abrirDecisao(b.dataset.tarefa); else ACOES[b.dataset.co]?.(p);
});

// ---------- quando reler ----------
let agendado = false;
new MutationObserver((ms) => {   // bolhas novas ou reordenadas: lê a conversa que faltava e mantém o cartão no lugar
  if (agendado || !ms.some((m) => m.target.id === "fio" || m.target.id === "conteudo" || [...m.addedNodes].some((n) => n.id === "fio"))) return; agendado = true;
  requestAnimationFrame(() => { agendado = false; if (!ligada()) return limparTela(); if (dono() !== de || naTela().some((x) => !conversas.has(x))) atualizar(); else desenhar(); });
}).observe(document.body, { childList: true, subtree: true });
document.addEventListener("estudio:joana-mensagem", (e) => { if (ligada() && RE_PROT.test(e.detail?.protocolo)) atualizar([e.detail.protocolo]); });
document.addEventListener("visibilitychange", () => { if (document.visibilityState === "visible") acompanhar(); });
document.addEventListener("coordenacao:porta", () => atualizar());
setInterval(() => { if (document.visibilityState === "visible" && ligada()) acompanhar(); }, INTERVALO_MS);
window.EstudioCoordenacao = { atualizar: () => atualizar(), INTERVALO_MS };
atualizar();
