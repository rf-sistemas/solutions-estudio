// Coordenação pela Joana dentro da conversa do Estúdio (D7 e D8, 23/12/2026). Contrato: coordenacao-d4/CONTRATO-TELA.md do D4 @e1ea322 e,
// para a interrupção assinada, CONTRATO-RETIRADA.md (tipo "interromper") do mesmo commit.
// DESLIGADA enquanto window.COORDENACAO_PORTA não existir: a comunicação e a passkey são do D8 (ver CONTRATO-D8.md). Este arquivo não usa rede.
// Só acrescenta um cartão por proposta, junto da resposta da Joana, e uma linha acima da conversa. Não altera nada que já existe.
import { autorizar, complementar, montarComplemento } from "./contrato-d4/cliente/coordenacao-cliente.mjs";
import { montarInterrupcao } from "./contrato-d4/cliente/interrupcao-cliente.mjs";
import { montarRetirada } from "./contrato-d4/cliente/retirada-cliente.mjs";
import { invisivel } from "./contrato-d4/nucleo/conferencia.mjs";
import { atosDe, proximoAto, pedeComplemento, assinarAte, dev, estadoDe, viva, origem, lerTexto, passosDe, proximo, aprovadoNaAuditoria, emExecucao, publicacaoDe, quemPublica } from "./nucleo.mjs";

const INTERVALO_MS = 20000, FORA_MS = 60000, MAX_CONVERSAS = 12, RE_PROT = /^DEM-\d{8}-[0-9A-Z]{8}$/;
const g = (f, p) => { try { return f(); } catch { return p; } };   // E, joanaAqui e pessoaJoana são do script clássico do Estúdio
const $ = (id) => document.getElementById(id), porta = () => window.COORDENACAO_PORTA;
const esc = (s) => String(s ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]);
const ligada = () => !!porta() && g(() => joanaAqui(), false) && g(() => E.vista, null) === "conversa" && !!g(() => E.projeto.id, null);
const dono = () => g(() => pessoaJoana(), "") + "|" + g(() => E.projeto.id, "");
const quando = (t) => { const d = new Date(t), h = d.toLocaleTimeString("pt-BR", { hour: "2-digit", minute: "2-digit" }); return d.toDateString() === new Date().toDateString() ? h : d.toLocaleDateString("pt-BR", { day: "2-digit", month: "2-digit" }) + ", " + h; };
const reais = (n) => "R$ " + Number(n).toFixed(2).replace(".", ","), curto = (c) => String(c ?? "").slice(0, 7);

let de = null, lendo = null, denovo = false;
const conversas = new Map();   // protocolo → { propostas, eventos: Map(seq → evento), seq, central: Map(tarefa → situação), falha, lida (última leitura inteira), fora (quando a rota disse que não há coordenação), vez (quantas decisões suas o servidor já confirmou) }

// ---------- leitura ----------
const naTela = () => [...new Set([...document.querySelectorAll("#fio > .m[data-protocolo], #fio > .m[data-joana-id]")].map((x) => x.dataset.protocolo || x.dataset.joanaId.split("#")[0]))].filter((x) => RE_PROT.test(x)).slice(-MAX_CONVERSAS);
async function ler(prot) {
  const meu = de, c = conversas.get(prot) ?? { propostas: [], eventos: new Map(), seq: 0, central: new Map(), vez: 0 }, base = "/estudio/v1/pedidos/" + prot;
  let falha = null; const vez = c.vez;
  try {
    const r = await porta().estudio("GET", base + "/ordens");
    c.fora = 0; if (c.vez !== vez) falha = "leitura anterior à sua decisão"; else if (r.status === 200) { c.propostas = r.corpo.propostas ?? []; c.canal = r.corpo.canal_d3 ?? null; c.ligado = r.corpo.ligado !== false; }
    else if ([503, 404, 403].includes(r.status) && !c.propostas.length) c.fora = Date.now();   // instalação sem a coordenação, ou conversa de outra pessoa: nada a mostrar. Quem já apareceu fica, com o Suspender e o aviso
    else falha = "leitura " + r.status;
    if (c.propostas.some((p) => p.itens?.some((i) => i.ordens?.length))) {
      const v = await porta().estudio("GET", `${base}?desde=${c.seq}`);
      if (v.status === 200) for (const e of v.corpo.eventos ?? []) { c.eventos.set(e.seq, e); c.seq = Math.max(c.seq, e.seq); } else falha = "leitura " + v.status;
    }
    if (porta().central) for (const p of c.propostas) for (const i of p.itens ?? []) if (i.tarefa && aprovadoNaAuditoria(passosDe(i, [...c.eventos.values()], c.canal))) {
      const s = await porta().central("GET", "/pts/v1/maestro/situacao?tarefa=" + encodeURIComponent(i.tarefa)); if (s.status === 200) c.central.set(i.tarefa, s.corpo); else c.central.delete(i.tarefa);
    }
  } catch { falha = "sem resposta"; }
  c.falha = falha; if (!falha) c.lida = Date.now(); if (meu === de) conversas.set(prot, c);
}
async function atualizar(quais) {
  if (!ligada()) return limparTela();
  if (dono() !== de) { conversas.clear(); de = dono(); limparTela(); }
  if (lendo) { denovo = true; return lendo; }   // uma leitura por vez; quem pede no meio espera a releitura inteira
  lendo = (async () => {
    let ps = quais ?? naTela();
    for (;;) { denovo = false; for (let i = 0; i < ps.length; i += 4) await Promise.all(ps.slice(i, i + 4).map(ler)); if (!denovo || !ligada()) break; ps = naTela(); }
    if (ligada() && dono() === de) desenhar();
  })();
  try { await lendo; } finally { lendo = null; }
}
const acompanhar = () => atualizar(naTela().filter((x) => { const c = conversas.get(x); return !c || (c.fora ? Date.now() - c.fora >= FORA_MS : c.falha || c.propostas.some(viva)); }));

// ---------- cartão ----------
const IC = { feito: '<path d="M5 12.5l4.5 4.5L19 7.5"/>', agora: '<circle cx="12" cy="12" r="4" fill="currentColor" stroke="none"/>', alerta: '<path d="M12 6v7M12 17.5v.1"/>', espera: '<circle cx="12" cy="12" r="8"/><path d="M12 7.5V12l3 2"/>', parado: '<path d="M7 7l10 10M17 7L7 17"/>' };
const passo = (icone, titulo, texto, extra = "", codigo = "") => `<li class="${icone}"${codigo ? ` data-passo="${esc(codigo)}" tabindex="-1"` : ""}><span class="ic"><svg viewBox="0 0 24 24" aria-hidden="true">${IC[icone]}</svg></span><div><b>${titulo}</b>${texto ? ` <span>${texto}</span>` : ""}${extra}</div></li>`;
const bt = (acao, rotulo, cls, extra = "") => `<button type="button" class="bt ${cls}" data-co="${acao}"${extra}>${rotulo}</button>`;
function itemHtml(p, i, t, c) {
  const passos = passosDe(i, [...c.eventos.values()], c.canal), prox = proximo(p, i, passos), pub = c.central.get(i.tarefa) ? publicacaoDe(c.central.get(i.tarefa)) : null, linhas = [];
  for (const x of passos) linhas.push(passo(x.icone, `${esc(x.nome)} · ${esc(x.quem)}`, `${esc(x.texto)}, ${quando(x.em)}`, (x.commit && x.resultado === "entrega" ? `<small>Versão ${esc(curto(x.commit))}</small>` : "") + (x.detalhe ? `<small>${esc(x.detalhe)}</small>` : "") + (x.interrompida ? `<small>Se o ${esc(x.quem)} já tinha começado, ele para no próximo contato com a Central.</small>` : "") + (x.parecer ? `<a class="co-link" href="${esc(x.parecer)}" target="_blank" rel="noopener noreferrer">Ler o parecer</a>` : "") + (x.interrompivel && podeDecidir() ? bt("parar", "Interromper ordem em andamento", "l p", ` data-ordem="${esc(x.codigo)}"`) : ""), x.codigo));
  if (prox) linhas.push(passo(prox.icone, esc(prox.texto), "", (prox.detalhe ? `<small>${esc(prox.detalhe)}</small>` : "") + (prox.janela ? `<a class="bt l" href="atividade.html">Abrir a tela da janela</a>` : "")));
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
const podeDecidir = () => porta()?.podeDecidir !== false;
const reservado = (n, t) => (Number(n) ? `<small>e ${t}</small>` : "");   // guardado para o que já está autorizado
/** ordens, custo, validade e ato, com o que já foi usado quando a autorização está valendo */
function limitesHtml(p, t) {
  const vale = ["autorizada", "autorizacao_vencida"].includes(p.estado), le = (x) => (t ? x : "veja o texto"),   // antes de assinar, só vale o limite que está no texto
    dl = (t, d, x = "") => `<div><dt>${t}</dt><dd>${d}${x}</dd></div>`, ato = proximoAto(p), n = p.atos?.length;
  return `<dl>${dl("Ordens", vale ? `${p.ordens_usadas} de ${p.teto_ordens}` : le(`até ${p.teto_ordens}`), vale ? reservado(p.ordens_reservadas, `${p.ordens_reservadas} ${p.ordens_reservadas === 1 ? "reservada" : "reservadas"}`) : "")}
    ${dl("Custo dos acionamentos", vale ? `${reais(p.custo_usado_brl)} de ${reais(p.custo_max_brl)}` : le(`até ${reais(p.custo_max_brl)}`), vale ? reservado(p.custo_reservado_brl, reais(p.custo_reservado_brl) + " reservados") : "")}
    ${p.estado === "autorizada" ? dl("Vale até", quando(p.autorizada_ate)) : p.estado === "autorizacao_vencida" ? dl("Venceu", quando(p.autorizada_ate)) : dl("Validade", le(`${p.validade_h} h depois da assinatura`))}
    ${p.estado === "proposta" ? dl("Assinar até", quando(assinarAte(p))) : ""}${p.estado === "autorizada" && n ? dl("Último ato", `nº ${p.atos.at(-1).ato}`) : ato ? dl("Ato a assinar", `nº ${ato}`) : ""}</dl>`;
}
const atosHtml = (p) => p.atos?.length ? `<details data-d="atos"><summary>Histórico dos atos</summary><ol class="co-atos">${atosDe(p).map((a) => `<li><b>Ato nº ${esc(a.n)}</b> ${esc(a.nome)}, ${quando(a.em)}${a.motivo ? `<small>${esc(a.motivo)}</small>` : ""}</li>`).join("")}</ol></details>` : "";
function cartaoHtml(p, c) {
  const e = estadoDe(p), t = lerTexto(p), leitura = !viva(p), oculto = invisivel(p.texto ?? ""), nota = (x) => `<p class="co-nota">${x}</p>`;
  const topo = `<div class="co-topo"><b>Proposta da Joana</b><span class="selo ${e.tom}">${esc(e.rotulo)}</span></div>`;
  if (leitura) return topo + `${t ? `<p>${esc(t.resumo)}</p>` : ""}${p.motivo && p.estado === "recusada" ? nota("Motivo: " + esc(p.motivo)) : ""}<details data-d="texto"><summary>Texto da proposta</summary><pre>${esc(p.texto)}</pre></details>${atosHtml(p)}`;
  const assina = podeDecidir() && c.ligado !== false && !oculto && proximoAto(p);   // desligada, com texto escondido ou sem número do ato: nada a assinar
  const acoes = [...(assina && pedeComplemento(p) ? ["complementar"] : []), ...e.acoes.filter((a) => a === "suspender" || (a === "recusar" ? podeDecidir() : assina))]
    .map((a) => ({ autorizar: () => bt(a, p.estado === "proposta" ? "Autorizar" : "Autorizar de novo", ""), complementar: () => bt(a, "Complementar", ""), recusar: () => bt(a, "Recusar", "l"), suspender: () => bt(a, "Suspender", "l p") })[a]()).join("");
  return topo + (t ? `<p>${esc(t.resumo)}</p>` : "") + limitesHtml(p, t) + `<ul class="co-itens">${(p.itens ?? []).map((i, k) => itemHtml(p, i, t?.itens[k], c)).join("")}</ul>
    ${p.estado === "suspensa" ? nota(`${p.motivo ? `Motivo: ${esc(p.motivo)}. ` : ""}Nenhuma ordem nova sai.${p.aviso ? " " + esc(p.aviso) : ""}`) : p.estado === "autorizada" && p.motivo ? nota("Parada: " + esc(p.motivo) + ".") : ""}
    ${c.falha ? nota(`Não consegui atualizar. O que aparece aqui é ${c.lida ? "de " + quando(c.lida) : "da última leitura"} e pode ter mudado.${p.estado === "autorizada" ? " As ordens podem continuar saindo." : ""}`) : ""}
    ${c.ligado === false ? nota("A coordenação está desligada: nada sai e não dá para assinar.") : ""}${p.estado === "autorizada" && c.canal && !c.canal.canal ? nota("Auditoria parada: " + esc(c.canal.motivo ?? "o D3 está sem canal") + ".") : ""}
    ${oculto ? nota(`Não assine: a proposta traz ${esc(oculto)}. Peça outra à Joana.`) : ""}${t ? "" : nota("Não consegui separar os itens deste texto. Leia o original antes de decidir.")}
    <details data-d="texto" ${t ? "" : "open"}><summary>${p.estado === "proposta" ? "Texto completo que você assina" : "Texto completo da proposta"}</summary><pre>${esc(p.texto)}</pre></details>${atosHtml(p)}${acoes ? `<div class="co-acoes">${acoes}</div>` : ""}`;
}
/** depois da primeira resposta da Joana à mensagem de origem; sem ela, depois da mensagem; sem a mensagem, no fim daquela conversa */
function ancora(prot, seq) {
  const fio = $("fio"), minha = seq != null && fio.querySelector(`:scope > [data-minha-id="${prot}#${seq}"]`); if (!minha) return [...fio.querySelectorAll(":scope > .m")].filter((x) => x.dataset.protocolo === prot || x.dataset.joanaId?.startsWith(prot + "#")).pop() ?? null;
  let a = minha; for (let x = minha.nextElementSibling; x && !x.classList.contains("c"); x = x.nextElementSibling) { if (x.classList.contains("co-cartao")) continue; if (x.classList.contains("joana") && x.dataset.joanaId?.startsWith(prot + "#")) return x; if (x.dataset.protocolo === prot || x.classList.contains("registro-joana")) a = x; }
  return a;
}
function semPular(fazer) { const m = $("msgs"), fim = m && m.scrollHeight - m.scrollTop - m.clientHeight < 80; fazer(); if (fim) m.scrollTop = m.scrollHeight; }
// ---------- ponto de leitura ----------
const passoNaTela = (prp, codigo) => $("fio")?.querySelector(`:scope > .co-cartao[data-proposta="${CSS.escape(prp)}"] [data-passo="${CSS.escape(codigo)}"]`);
/** a conversa (estudio-conversa.js) só para de puxar para o fim depois de um gesto da pessoa em #msgs; ir a um ponto pela faixa também é escolha dela */
const soltarDoFim = () => $("msgs").dispatchEvent(new Event("wheel"));
let fixo = null;
/** a ordem fica no mesmo lugar da tela, com o cartão redesenhado ou mensagem nova embaixo, até o próximo gesto da pessoa fora da folha */
function fixarNaOrdem(prp, codigo) {
  soltarOrdem(); const m = $("msgs"), li = passoNaTela(prp, codigo); if (!li) return; const alto = () => passoNaTela(prp, codigo)?.getBoundingClientRect().top, y = alto();   // medido na tela, não na conversa: a faixa "Hoje" pode entrar em cima
  const repor = () => { const d = alto() - y; if (Math.abs(d) > 1) { soltarDoFim(); m.scrollTop += d; } }, gesto = (e) => { if (e.isTrusted && !e.target.closest?.("#coFolha")) soltarOrdem(); }, GESTOS = ["pointerdown", "touchstart", "wheel", "keydown"], ro = new ResizeObserver(repor);
  ro.observe($("fio")); ro.observe(m); m.addEventListener("scroll", repor, { passive: true }); GESTOS.forEach((g) => document.addEventListener(g, gesto, { capture: true, passive: true }));
  fixo = { repor, ordem: [prp, codigo], soltar() { ro.disconnect(); m.removeEventListener("scroll", repor); GESTOS.forEach((g) => document.removeEventListener(g, gesto, { capture: true })); } };
}
function soltarOrdem() { fixo?.soltar(); fixo = null; }
/** leva à ordem, com o título da tarefa e o botão de interromper à vista */
function irPara(prp, codigo) {
  const li = codigo && passoNaTela(prp, codigo), alvo = li || $("fio").querySelector(`:scope > .co-cartao[data-proposta="${CSS.escape(prp)}"]`); if (!alvo) return; soltarOrdem(); soltarDoFim();
  alvo.scrollIntoView({ block: "start", behavior: matchMedia("(prefers-reduced-motion:reduce)").matches ? "auto" : "smooth" });
  if (li) { li.focus({ preventScroll: true }); li.classList.remove("co-achada"); void li.offsetWidth; li.classList.add("co-achada"); }
}
function desenhar() {
  if (!$("fio")) return;
  semPular(() => {
    const vistos = new Set(), ultimo = new Map();
    for (const [prot, c] of conversas) for (const p of [...c.propostas].reverse()) {   // a rota devolve a mais nova primeiro
      const a = ancora(prot, origem(p)); if (!a) continue; vistos.add(p.proposta);
      let d = $("fio").querySelector(`:scope > .co-cartao[data-proposta="${CSS.escape(p.proposta)}"]`), h = cartaoHtml(p, c);
      if (!d) { d = document.createElement("section"); d.className = "co-cartao"; d.dataset.proposta = p.proposta; d.dataset.protocolo = prot; d.setAttribute("aria-label", "Proposta da Joana"); }
      if (d.desenhado !== h) { const abertos = [...d.querySelectorAll("details[open]")].map((x) => x.dataset.d), foco = d.contains(document.activeElement) && document.activeElement.closest("[data-passo]")?.dataset.passo, noBotao = document.activeElement?.dataset.co; d.innerHTML = d.desenhado = h; for (const x of d.querySelectorAll("details")) if (abertos.includes(x.dataset.d)) x.open = true;
        const li = foco && d.querySelector(`[data-passo="${CSS.escape(foco)}"]`); if (li) ((noBotao && li.querySelector(`[data-co="${noBotao}"]`)) || li).focus({ preventScroll: true }); }
      d.dataset.estado = p.estado; const lugar = ultimo.get(a) ?? a; if (d.previousElementSibling !== lugar) lugar.after(d); ultimo.set(a, d);
    }
    document.querySelectorAll("#fio > .co-cartao").forEach((d) => vistos.has(d.dataset.proposta) || d.remove());
    faixa();
  });
  fixo?.repor();
}
/** uma linha acima da conversa, no mesmo desenho da faixa "Hoje": o que espera o Renato ou o que está andando */
function faixa() {
  const todas = [...conversas.values()].flatMap((c) => c.propostas.map((p) => ({ p, c }))).filter(({ p }) => $("fio").querySelector(`:scope > .co-cartao[data-proposta="${CSS.escape(p.proposta)}"]`)?.offsetParent);
  const so = (e) => todas.filter(({ p }) => p.estado === e), assina = so("proposta"), roda = so("autorizada"), vence = so("autorizacao_vencida"), pede = roda.filter(({ p }) => pedeComplemento(p)), segue = so("suspensa").filter(({ p }) => emExecucao(p).length), quemCorre = (l) => [...new Set(l.flatMap(({ p }) => emExecucao(p).map((y) => y.quem)))].join(", ");
  const espera = roda.filter(({ p, c }) => p.itens?.some((i) => proximo(p, i, passosDe(i, [...c.eventos.values()], c.canal))?.janela));
  const x = assina.length ? [assina, assina.length > 1 ? `${assina.length} propostas da Joana esperam a sua assinatura` : "Uma proposta da Joana espera a sua assinatura", 1] : vence.length ? [vence, "Uma autorização venceu", 1] : pede.length ? [pede, "O trabalho precisa de um complemento assinado", 1] : espera.length ? [espera, "A janela de trabalho precisa ser aberta", 1]
    : roda.length ? [roda, roda.some(({ p }) => emExecucao(p).length) ? "Em andamento: " + quemCorre(roda) : "Autorizada, vale até " + quando(roda.at(-1).p.autorizada_ate)] : segue.length ? [segue, "Suspensa, com ordem ainda em andamento: " + quemCorre(segue)] : null;
  const velhas = x ? [...x[0], ...roda].filter(({ c }) => c.falha) : [], velha = !velhas.length ? "" : velhas.some(({ c }) => !c.lida) ? "sem atualizar" : "sem atualizar desde " + quando(Math.min(...velhas.map(({ c }) => c.lida)));
  let f = $("coFaixa"); if (!x) return f?.remove();
  if (!f) { f = document.createElement("div"); f.id = "coFaixa"; $("msgs").before(f); f.onclick = (ev) => ev.target.closest("[data-co]") ? ACOES.suspender([...conversas.values()].flatMap((c) => c.propostas).find((q) => q.proposta === f.dataset.suspende)) : verNaFaixa(f); }
  const correm = [roda, segue].includes(x[0]) ? x[0].flatMap(({ p }) => emExecucao(p).map((y) => ({ ...y, prp: p.proposta }))) : [], agora = correm.find((y) => y.codigo === f.dataset.ordem) ?? correm[0];   // com mais de uma, cada toque leva à seguinte
  f.ordens = correm; f.dataset.ordem = agora?.codigo ?? "";
  f.className = "ed-faixa" + (x[2] || velha ? " alerta" : ""); f.dataset.alvo = x[0].at(-1).p.proposta; f.dataset.suspende = roda.length === 1 ? roda[0].p.proposta : "";   // com mais de uma valendo, suspende-se no cartão de cada uma
  const h = `<button type="button" class="co-ver"><b>Coordenação:</b> ${esc(x[1])}${velha ? ` (${esc(velha)})` : ""}<span>${!agora ? "Ver" : correm.length > 1 ? "Ver ordem do " + esc(agora.quem) : "Ver ordem"}</span></button>${roda.length === 1 ? bt("suspender", "Suspender", "l p") : ""}`; if (f.desenhado !== h) f.innerHTML = f.desenhado = h;
}
function verNaFaixa(f) {
  const i = f.ordens.findIndex((y) => y.codigo === f.dataset.ordem), y = f.ordens[i]; if (!y) return irPara(f.dataset.alvo);
  irPara(y.prp, y.codigo); f.dataset.ordem = f.ordens[(i + 1) % f.ordens.length].codigo; faixa();
}
function limparTela() { soltarOrdem(); document.querySelectorAll("#fio > .co-cartao, #coFaixa").forEach((x) => x.remove()); if ($("coFolha")?.open && !ocupada) $("coFolha").close(); }

// ---------- folha de assinatura, recusa e suspensão ----------
let ocupada = false;
function folha() { let d = $("coFolha"); if (d) return d; d = document.createElement("dialog"); d.id = "coFolha"; d.setAttribute("aria-labelledby", "coTitulo"); document.body.append(d);
  d.addEventListener("cancel", (e) => { if (ocupada) e.preventDefault(); }); d.addEventListener("click", (e) => { if (e.target.closest("[data-fechar]") && !ocupada) d.close(); }); return d; }
/** o servidor confirmou a decisão: a tela muda na hora, sem esperar a próxima leitura, que pode falhar (T-4 do D3). tipo = ato numerado, quando houver */
function confirmado(p, muda, tipo, motivo = null) {
  const c = conversas.get(p.protocolo), x = c?.propostas.find((y) => y.proposta === p.proposta); if (!x) return; const nova = muda.estado !== x.estado; c.vez++; Object.assign(x, muda);
  if (tipo && nova && Number.isInteger(x.ato)) { x.atos = [...(x.atos ?? []), { ato: x.ato, tipo, em: new Date().toISOString(), motivo }]; x.ato++; }
  if (dono() === de) desenhar();
}
/** desenha a folha. feita(resposta, texto) = o que muda na tela assim que o servidor confirma; fazer(texto, enviar, campos) monta e envia; enviar guarda o pedido para repetir sem assinar de novo.
 *  lado = coluna da direita na tela deitada; campos = HTML de campos próprios; mudou(form) roda a cada mudança neles; fim(resposta) = o que mostrar depois de registrar */
function abrirFolha({ titulo, corpo, lado = "", motivo, campos = "", mudou, botao, cls = "", fazer, feita, fim }) {
  const d = folha(), [min, max] = motivo ?? []; let pendente = null, vez = 0;
  d.className = lado ? "larga" : "";
  d.innerHTML = `<form novalidate><div class="co-rolo"><h2 id="coTitulo">${titulo}</h2>${corpo}</div>
    <div class="co-pe">${lado}${campos}${motivo ? `<label>Motivo<textarea rows="3" maxlength="${max}"></textarea></label>` : ""}<p class="co-falha" role="alert"></p><button class="bt ${cls}">${botao}</button><button type="button" class="bt l" data-fechar>Voltar</button></div></form>`;
  const f = d.querySelector("form"), falha = f.querySelector(".co-falha"), ok = f.querySelector(".co-pe .bt"), txt = f.querySelector("textarea"), entradas = [...f.querySelectorAll("textarea,input")];
  const trava = (s) => { ocupada = s; f.querySelectorAll("button,textarea,input").forEach((x) => (x.disabled = s)); };
  const enviar = async (metodo, caminho, corpo, via = "estudio") => { pendente = { metodo, caminho, corpo, via }; try { return await porta()[via](metodo, caminho, corpo); } catch { throw Object.assign(new Error("sem resposta"), { semResposta: true }); } };
  const conferirCampos = async () => { if (!mudou) return; const k = ++vez, r = await mudou(f); if (k === vez && !ocupada) ok.disabled = !r; };
  entradas.forEach((x) => (x.oninput = () => { falha.textContent = ""; if (pendente) { pendente = null; ok.textContent = botao; } conferirCampos(); }));
  f.onsubmit = async (ev) => {
    ev.preventDefault(); if (ocupada || ok.hidden) return; const texto = txt?.value.trim() ?? ""; if (txt && texto.length < min) { falha.textContent = `Escreva o motivo, com pelo menos ${min} letras.`; return txt.focus(); }
    falha.textContent = ""; trava(true); let feito = null;
    try {
      const r = pendente ? await enviar(pendente.metodo, pendente.caminho, pendente.corpo, pendente.via) : await fazer(texto, enviar, f), erro = String(r.corpo?.erro ?? ""); pendente = null; ok.textContent = botao;
      if ([200, 201].includes(r.status)) { feito = r; feita?.(r.corpo ?? {}, texto); if (r.corpo?.aviso && r.corpo?.tipo) g(() => aviso("Registrado, com um aviso: " + r.corpo.aviso, 9000)); }
      else if (r.status === 409 && /relógio|hora do aparelho/.test(erro)) falha.textContent = "A hora do aparelho está errada. Acerte a hora e assine de novo. Nada foi registrado.";
      else if (r.status === 409) { falha.textContent = `Mudou desde que você abriu: ${erro || "leia de novo"}. Nada foi registrado agora.`; ok.hidden = true; }
      else falha.textContent = `${{ 401: "Entre de novo no Estúdio.", 423: "A coordenação está desligada.", 403: "A Central não aceitou." }[r.status] ?? "Não foi registrado."} Nada mudou. ${erro ? "Motivo: " + erro + "." : ""}`;
    } catch (e) {
      if (e.semResposta) { falha.textContent = "Sem resposta. Ainda não dá para saber se foi registrado. Tentar de novo não registra duas vezes."; ok.textContent = "Tentar de novo"; }
      else { pendente = null; falha.textContent = e.name === "NotAllowedError" ? "Assinatura cancelada ou tempo esgotado. Nada foi registrado." : `Não assinei: ${e.message}. Nada foi registrado.`; }
    }
    trava(false); if (pendente) entradas.forEach((x) => (x.disabled = true)); const depois = feito && fim?.(feito.corpo ?? {});
    if (depois) { d.className = ""; d.innerHTML = `<form method="dialog"><div class="co-rolo"><h2 id="coTitulo">${depois.titulo}</h2><p role="status">${esc(depois.texto)}</p></div><div class="co-pe um"><button class="bt">Entendi</button></div></form>`; d.querySelector(".bt").focus(); } else if (feito) d.close();
    await atualizar();
  };
  d.onclose = () => { if (fixo) { fixo.repor(); const li = passoNaTela(...fixo.ordem); if (li && !li.contains(document.activeElement)) li.focus({ preventScroll: true }); } };   // fechou: a leitura continua na mesma ordem, também para o teclado
  conferirCampos(); if (!d.open) d.showModal(); (entradas[0] ?? ok).focus({ preventScroll: true }); d.querySelector(".co-rolo").scrollTop = 0;
}
const ACOES = {
  autorizar: (p, t = lerTexto(p)) => abrirFolha({ titulo: "Autorizar a proposta", botao: "Assinar com passkey", corpo: `<p>Você assina exatamente este texto.</p><pre tabindex="0">${esc(p.texto)}</pre>`,
    lado: `<h3>Ato nº ${esc(p.ato)}</h3><dl><div><dt>Ordens</dt><dd>${t ? "até " + t.ordens : "veja o texto"}</dd></div><div><dt>Custo dos acionamentos</dt><dd>${t ? "até " + reais(t.custo) : "veja o texto"}</dd></div><div><dt>Validade</dt><dd>${t ? t.horas + " h depois da assinatura" : "veja o texto"}</dd></div></dl><p>A janela de trabalho é outra assinatura.</p>`,
    fazer: (_, enviar) => autorizar(p, { assinar: (t) => porta().assinar(t, null), chamar: enviar }),
    feita: (r) => r.autorizada_ate && confirmado(p, { estado: "autorizada", autorizada_ate: r.autorizada_ate, motivo: null, aviso: null }, "autorizar") }),
  complementar: (p) => {
    const ler = (f) => ({ ordens: Number(f.ordens.value), custo_brl: Number(f.custo.value.replace(",", ".") || NaN), horas: Number(f.horas.value) }); let visto = "";
    abrirFolha({ titulo: "Complementar a autorização", botao: "Assinar com passkey",
      corpo: `${(p.itens ?? []).filter((i) => i.esperando).map((i) => `<p>${esc(dev(i.para))}, “${esc(i.titulo)}”: ${esc(i.esperando)}.</p>`).join("")}<p><b>O que você assina</b></p><pre id="coResumo" aria-live="polite"></pre>`,
      lado: `<h3>Ato nº ${esc(p.ato)}</h3><p>Acrescentar à autorização:</p>`, campos: `<div class="co-campos"><label>Ordens<input name="ordens" type="number" inputmode="numeric" min="0" max="30" step="1" value="2"></label><label>Custo (R$)<input name="custo" inputmode="decimal" value="0,00"></label><label>Horas<input name="horas" type="number" inputmode="numeric" min="1" max="24" step="1" value="${esc(p.validade_h)}"></label></div>`,
      mudou: async (f) => { try { visto = (await montarComplemento(p, ler(f))).resumo; f.querySelector("#coResumo").textContent = visto; return true; } catch (e) { visto = ""; f.querySelector("#coResumo").textContent = "Escolha até 30 ordens, custo a partir de zero e de 1 a 24 horas, com ao menos uma ordem ou algum custo a mais."; return false; } },
      fazer: (_, enviar, f) => complementar(p, ler(f), { chamar: enviar, assinar: (t, resumo) => { if (resumo !== visto) throw new Error("os números mudaram; confira de novo"); return porta().assinar(t, null); } }) });
  },
  recusar: (p) => abrirFolha({ titulo: "Recusar a proposta", botao: "Recusar", cls: "r", motivo: [3, 500], corpo: "<p>Nenhuma ordem sai. A Joana pode fazer outra proposta. Não pede assinatura.</p>",
    fazer: (motivo, enviar) => enviar("POST", `/estudio/v1/pedidos/${p.protocolo}/ordens/recusar`, { proposta: p.proposta, motivo }), feita: (_, motivo) => confirmado(p, { estado: "recusada", motivo }) }),
  suspender: (p) => abrirFolha({ titulo: "Suspender as próximas ordens", botao: "Suspender agora", cls: "r", motivo: [3, 500], corpo: `${lerTexto(p) ? `<p><b>${esc(lerTexto(p).resumo)}</b></p>` : ""}<p>${proximoAto(p) ? `Fica registrado como ato nº ${proximoAto(p)}. ` : ""}Nenhuma ordem nova sai, e as assinaturas anteriores deixam de valer. Não pede assinatura; para voltar, você assina de novo.</p>${emExecucao(p).length ? `<p class="co-nota">A ordem que já está com ${[...new Set(emExecucao(p).map((x) => esc(x.quem)))].join(" e ")} continua. Para pará-la, use “Interromper ordem em andamento”, no cartão.</p>` : ""}`,
    fazer: (motivo, enviar) => enviar("POST", `/estudio/v1/pedidos/${p.protocolo}/ordens/suspender`, { proposta: p.proposta, motivo }), feita: (r, motivo) => confirmado(p, { estado: "suspensa", motivo, aviso: r.aviso?.replace(/^Nenhuma ordem nova[^.]*\.\s*/, "") || null }, "suspender", motivo), fim: (r) => ({ titulo: "Proposta suspensa", texto: r.aviso ?? "Nenhuma ordem nova sai." }) }),
};
/** para UMA ordem que já saiu: a ordem "cancelar" da Central (D1), assinada. Suspender é o contrário: para as próximas e deixa esta seguir */
function parar(p, codigo) {
  const i = p.itens?.find((x) => x.ordens?.some((o) => o.codigo === codigo)), o = i?.ordens.find((x) => x.codigo === codigo), prp = structuredClone(p); if (!o) return;
  const [s] = passosDe({ ...i, ordens: [o] }), quem = esc(dev(o.para)); if (!s.interrompivel) return atualizar(); let visto = ""; fixarNaOrdem(p.proposta, codigo);
  abrirFolha({ titulo: "Interromper ordem em andamento", botao: "Assinar com passkey", cls: "r", motivo: [3, 500],
    corpo: `<p>Para só esta ordem. <b>${s.recebida ? `O ${quem} para no próximo contato com a Central, não no instante da assinatura.` : `O ${quem} ainda não confirmou que a recebeu. Se já tiver começado, para no próximo contato com a Central.`}</b> O que ele já enviou não é apagado. ${s.auditoria ? "Outra auditoria pede complemento ou nova autorização." : "Ela não volta sozinha: para refazer, peça outra proposta à Joana."}</p><p><b>O que você assina</b></p><pre id="coTexto" aria-live="polite"></pre>
      ${p.estado === "autorizada" ? `<p class="co-nota">As outras ordens desta proposta continuam saindo. Para impedir as próximas, use Suspender.</p>` : ""}`,
    lado: `<h3>${quem} · ${esc(s.nome)}</h3><dl><div><dt>Situação</dt><dd>${esc(s.texto)}, ${quando(s.em)}</dd></div></dl>`,
    mudou: (f) => { let t; try { visto = t = montarInterrupcao({ proposta: prp, ordem: codigo, motivo: f.querySelector("textarea").value }).texto; } catch (e) { visto = ""; t = f.querySelector("textarea").value.trim().length < 3 ? "Escreva o motivo para ver o texto inteiro." : e.message; } f.querySelector("#coTexto").textContent = t; return true; },
    fazer: async (motivo, enviar) => { const m = montarInterrupcao({ proposta: prp, ordem: codigo, motivo }); if (m.texto !== visto) throw new Error("o texto mudou; confira de novo"); const assinatura = await porta().assinar(m.corpo, null); return enviar("POST", `/estudio/v1/pedidos/${p.protocolo}/ordens/interromper`, { proposta: m.proposta, ordem: m.ordem, assinatura }); },
    feita: (r, motivo) => { const x = conversas.get(p.protocolo)?.propostas.find((y) => y.proposta === p.proposta); if (!x) return; const em = new Date().toISOString(), aberto = (x.em_aberto ?? []).filter((y) => y.codigo !== codigo);   // já estava interrompida: quem e por quê vêm na próxima leitura
      confirmado(p, { em_aberto: aberto, aviso: aberto.length ? x.aviso : null, itens: x.itens.map((y) => ({ ...y, ordens: y.ordens?.map((z) => (z.codigo === codigo ? { ...z, estado: "cancelada", pode_interromper: false, atualizada_em: em, interrompida: r.ja_existia ? null : { por: "renato.couto", em, motivo } } : z)) })) }); },
    fim: (r) => ({ titulo: "Ordem interrompida", texto: r.aviso ?? `O ${dev(o.para)} para no próximo contato com a Central. Nenhuma entrega desta ordem é aceita a partir de agora.` }) });
}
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
  if (b.dataset.co === "interromper") interromper(p, b.dataset.tarefa, b); else if (b.dataset.co === "parar") parar(p, b.dataset.ordem); else if (b.dataset.co === "decidir") porta().abrirDecisao(b.dataset.tarefa); else ACOES[b.dataset.co]?.(p);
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
