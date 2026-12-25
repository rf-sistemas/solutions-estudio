// Assinatura do Maestro (D7): desenha as etapas, os avisos e a folha de assinatura. As regras estão em fluxo.mjs.
// A comparação usa a mesma peça da prévia aprovada (alteracoes-maestro/fonte-maestro.js): quadro sem scripts e sem rede.
import { criarFluxo } from "./fluxo.mjs";
import { sha256 } from "./contrato-d4/decisao-cliente.mjs";
const $ = (id) => document.getElementById(id), { esc, ehHex } = window.AlteracoesMedida;
const hora = (x) => new Intl.DateTimeFormat("pt-BR", { hour: "2-digit", minute: "2-digit" }).format(new Date(x)), curto = (c) => c.slice(0, 7);
// central.html usa a Central e a passkey de verdade; index.html é a prévia, com tudo simulado. Uma nunca carrega o módulo da outra.
const real = document.documentElement.dataset.fonte === "central"; let automatico = false;
const { criarSimulacao, PEDIDO = [], LARGURA } = real ? {} : await import("./simulacao.mjs");
const sim = real ? await (await import("./central.mjs")).ligar() : criarSimulacao(); if (!real) sim.assinarNaTela = assinarSimulado;
const fluxo = criarFluxo({ porta: sim.porta, assinar: real ? sim.assinar : assinarSimulado, depois: sim.depois, ...(sim.contrato ? { contrato: sim.contrato } : {}), tarefa: sim.tarefa, demanda: sim.demanda, tela: sim.tela, largura: LARGURA ?? sim.largura, agora: sim.agora, mudou: () => desenhar() });
const f = fluxo.estado;

// ---------- comparação ----------
let modo = "divisoria", ver = "depois", x = null, fonte = null, daVersao = null;
async function prepararComparacao() {
  if (!f.visto) return;
  if (f.visto.relatorio) return mostrarRelatorio(f.visto);
  if (daVersao === f.visto.conteudo.previa.sha256) return;
  const { conteudo: c, telas } = f.visto; daVersao = c.previa.sha256;
  const antes = telas.anterior ?? "<!doctype html><p>Esta tela ainda não existia.</p>", v = (commit, html, sha) => ({ commit, html, sha256: sha, largura: c.previa.largura });
  const nova = window.FonteMaestro({ ler: async () => ({ formato: "ALTERACAO-MAESTRO/1", origem: "maestro", lido_em: new Date().toISOString(), demanda: { codigo: c.demanda.toUpperCase().replace(/[^A-Z0-9-]/g, "-").slice(0, 61), titulo: c.demanda, tela: c.previa.tela },
    ciclo: { situacao: "aguardando_renato" }, anterior: v(c.previa.base, antes, await sha256(antes)), propostas: [{ n: 1, ...v(c.commit, telas.proposta, c.previa.sha256) }], pedido: PEDIDO, parecer: null, decisao: null, autorizacao: null, historico: [] }) });
  await nova.abrir(); if (daVersao !== c.previa.sha256) return;
  fonte = nova.propostas.length ? nova : null; if (!fonte) { $("mudancas").textContent = "Não consegui montar a comparação: " + nova.motivoVazio; return; }
  $("mudancas").innerHTML = fonte.medir(1).mudou.map((d) => { const s = (y) => `${ehHex(y) ? `<i class="am" style="background:${y}"></i>` : ""}${esc(String(y).replace(/^([\d.]+)px$/, "$1 px"))}`; return `<div><b>${esc(d.nome)}</b> ${s(d.antes)} → ${s(d.depois)}${d.falta ? ' <span class="fora">não feita</span>' : d.pedida ? "" : ' <span class="fora">não pedida</span>'}</div>`; }).join("");
  desenharComparacao(); if (real) desenhar();
}
/** tarefa sem tela: o texto montado pela Central, exatamente como veio. É o hash dele que a passkey assina */
function mostrarRelatorio({ relatorio, conteudo }) {
  const s = conteudo.relatorio.apresentado_sha256; if (daVersao === s) return;
  $("relTexto").textContent = relatorio.texto; $("relAvisos").textContent = relatorio.avisos.join("\n"); $("relAvisos").hidden = !relatorio.avisos.length;
  $("relatorio").hidden = false; $("comparacao").hidden = true; daVersao = s; desenhar();
}
/** na Central de verdade, só decide quem está vendo: sem a comparação ou o relatório desta versão na tela, não há botão */
const naTela = () => { const c = f.ap?.conteudo; return !real || (!!c && daVersao === (c.relatorio?.apresentado_sha256 ?? c.previa.sha256) && (!!c.relatorio || !!fonte)); };
function desenharComparacao() {
  const q = $("quadro"); q.dataset.modo = modo; q.dataset.ver = ver;
  document.querySelectorAll("button[data-modo]").forEach((b) => b.setAttribute("aria-pressed", b.dataset.modo === modo));
  $("trocar").hidden = modo !== "alternar"; $("trocar").textContent = ver === "depois" ? "Ver versão atual" : "Ver proposta";
  if (!fonte) return; fonte.desenhar($("tAntes"), "antes"); fonte.desenhar($("tDepois"), 1); posicionar();
}
function posicionar() {
  if (modo !== "divisoria") return; const q = $("quadro").getBoundingClientRect(); let p = x;
  if (p == null) { const b = ($("tDepois").querySelector("[data-foco]") ?? $("tDepois")).getBoundingClientRect(); p = (b.left + b.width / 2 - q.left) / q.width * 100; }
  $("quadro").style.setProperty("--x", p + "%"); $("linha").setAttribute("aria-valuenow", Math.round(p));
}
document.querySelectorAll("button[data-modo]").forEach((b) => b.onclick = () => { modo = b.dataset.modo; desenharComparacao(); });
$("trocar").onclick = () => { ver = ver === "depois" ? "antes" : "depois"; desenharComparacao(); };
{ let arrasta = false; const q = $("quadro"), ir = (e) => { const r = q.getBoundingClientRect(); x = Math.min(100, Math.max(0, (e.clientX - r.left) / r.width * 100)); posicionar(); };
  q.onpointerdown = (e) => { if (modo !== "divisoria") return; arrasta = true; q.setPointerCapture(e.pointerId); ir(e); }; q.onpointermove = (e) => { if (arrasta) ir(e); }; q.onpointerup = q.onpointercancel = () => { arrasta = false; };
  $("linha").onkeydown = (e) => { const d = { ArrowLeft: -2, ArrowRight: 2 }[e.key]; if (!d) return; e.preventDefault(); x = Math.min(100, Math.max(0, +$("linha").getAttribute("aria-valuenow") + d)); posicionar(); }; }
addEventListener("resize", desenharComparacao);

// ---------- etapas e avisos ----------
const IC = { feito: '<path d="M5 12.5l4.5 4.5L19 7.5"/>', agora: '<circle cx="12" cy="12" r="4" fill="currentColor" stroke="none"/>', fechado: '<rect x="6" y="11" width="12" height="9" rx="2"/><path d="M9 11V8a3 3 0 0 1 6 0v3"/>', alerta: '<path d="M12 6v7M12 17.5v.1"/>', espera: '<circle cx="12" cy="12" r="8"/><path d="M12 7.5V12l3 2"/>', parado: '<path d="M7 7l10 10M17 7L7 17"/>' };
const etapa = (estado, titulo, texto, botao = "") => `<li class="${estado}"><span class="ic"><svg viewBox="0 0 24 24" aria-hidden="true">${IC[estado]}</svg></span><div><h3>${titulo}</h3>${texto ? `<p>${texto}</p>` : ""}${botao}</div></li>`;
const bt = (acao, rotulo, classe) => `<button type="button" class="bt ${classe}" data-acao="${acao}" ${f.ocupado ? "disabled" : ""}>${rotulo}</button>`;

function avisoAtual(e) {
  const v = f.evento; if (!v) return e.cancelada ? AVISOS.cancelada_central() : null;
  return AVISOS[v.tipo]?.(v, e) ?? null;
}
const motivo = (v) => v.texto ? ` Motivo: ${esc(v.texto)}.` : "";
const AVISOS = {
  vencida: (v) => ["", v.acao === "autorizar_publicacao" ? "O prazo para autorizar venceu" : "O prazo para decidir venceu", "Cada prévia vale 10 minutos. Nada foi registrado nesta tentativa.", "abrir", "Abrir de novo"],
  cancelada: (v) => ["", "Assinatura cancelada", `A ${["pedir_ajuste", "novo_ajuste"].includes(v.acao) ? "solicitação" : v.nome} não foi registrada. A assinatura foi cancelada ou o tempo do tablet acabou.`, "assinar", "Assinar de novo"],
  cancelada_central: () => ["grave", "Decisão cancelada na Central", "Nada foi publicado. É preciso que a coordenação abra uma nova decisão.", "abrir", "Verificar de novo"],
  recusada: (v) => ["grave", "Assinatura recusada", `A Central não aceitou. Nada foi registrado.${motivo(v)}`, v.reabrir ? "abrir" : "assinar", v.reabrir ? "Abrir de novo" : "Assinar de novo"],
  invalidada: (v, e) => ["grave", "A versão mudou", v.caiu && e.caiu ? `Sua aprovação da versão ${curto(e.caiu.commit)} não vale mais, e nada pode ser publicado com ela. Confira a versão nova e decida outra vez.` : "O que você estava vendo não é mais a versão atual. Nada foi registrado.", "abrir", "Ver a versão nova"],
  sem_resposta: (v) => ["", "Sem resposta da Central", v.certeza ? "Nada foi registrado." : "Ainda não dá para saber se foi registrado. Tentar de novo não registra duas vezes.", v.reassinar ? "assinar" : "repetir", "Tentar de novo"],
  sem_leitura: (v) => ["", "Não consegui ler a Central", `Nada mudou. Tente de novo em instantes.${real ? motivo(v) : ""}`, "abrir", "Tentar de novo"],
  sem_passkey: () => ["grave", "Passkey não cadastrada", "Sem a passkey do Renato, nada pode ser decidido. Cadastre no Painel de Homologação.", "abrir", "Verificar de novo"],
  tarde: () => ["", "A publicação já começou", "Não dá mais para desistir nem pedir ajuste desta versão por aqui. Nada foi registrado.", "abrir", "Atualizar"],
  aviso: (v) => ["", "Registrado, com um aviso", esc(v.texto), "fechar", "Entendi"],
};
function desenhar() {
  const e = fluxo.resumo(), v = f.evento, a = avisoAtual(e), livre = !!f.ap && !a && !fluxo.temPendente() && naTela(), fin = f.ap?.conteudo.finalidade, c = (f.ap ?? f.visto)?.conteudo;
  $("sub").textContent = c ? `${c.demanda} · versão ${curto(c.commit)}${v?.tipo === "invalidada" ? " · não vale mais" : e.retirada ? " · retirada por você" : c.parecer.resultado === "APROVADO" ? " · auditoria favorável" : ""}` : sim.demanda;
  $("aviso").innerHTML = a ? `<div class="${a[0]}"><h2>${a[1]}</h2><p>${a[2]}</p><button type="button" class="bt a" data-acao="${a[3]}" ${f.ocupado ? "disabled" : ""}>${a[4]}</button></div>` : "";
  const invalida = v?.tipo === "invalidada" || !!e.retirada; $("velha").textContent = e.retirada ? "Você retirou esta versão." : "Esta versão não vale mais para decidir."; $("quadro").classList.toggle("velha", invalida); $("velha").hidden = !invalida;
  const decidindo = livre && fin === "aprovacao", quem = (d) => `por Renato, às ${hora(d.em)}`, rt = e.retirada, saiu = rt?.tipo === "desistir";
  $("etapas").innerHTML = [
    rt && !saiu ? etapa("feito", "Novo ajuste solicitado", `“${esc(rt.texto)}” O Maestro vai entregar outra versão.`)
      : saiu ? etapa("fechado", "Solicitar ajuste", "")
      : e.ajuste ? etapa("feito", "Ajuste solicitado", `“${esc(e.ajuste.texto.replace(/\s*\{.*\}$/, ""))}” O Maestro vai entregar outra versão.`)
      : e.aprovada ? etapa("fechado", "Solicitar ajuste", "Não foi preciso.") : etapa(decidindo ? "agora" : "fechado", "Solicitar ajuste", "Se algo não ficou como você quer.", decidindo ? bt("pedir_ajuste", "Solicitar ajuste", "l") : ""),
    e.aprovada ? etapa("feito", "Alteração aprovada", `Assinada ${quem(e.apr)}. ${e.autorizada ? "" : "Isso ainda não publica."}`)
      : rt ? etapa("parado", saiu ? "Você desistiu da alteração" : "Aprovação retirada", saiu ? `Registrado às ${hora(rt.em)}. A aprovação deixou de valer.` : `A versão ${curto(rt.commit)} não vale mais. A versão nova precisa de outra aprovação.`)
      : e.caiu ? etapa(decidindo ? "agora" : "alerta", "Aprovar alteração", `A aprovação da versão ${curto(e.caiu.commit)} caiu. A versão nova precisa de outra.`, decidindo ? bt("aprovar", "Aprovar alteração", "v") : "")
      : etapa(decidindo ? "agora" : "fechado", "Aprovar alteração", e.ajuste ? "Espera a versão nova." : "Você confirma o resultado. Não publica.", decidindo ? bt("aprovar", "Aprovar alteração", "v") : ""),
    e.autorizada ? etapa("feito", "Publicação autorizada", `Assinada ${quem(e.aut)}.`)
      : etapa(livre && fin === "publicacao" ? "agora" : "fechado", "Autorizar publicação", e.aprovada ? "Libera esta versão para ir ao ar. Pede outra assinatura." : saiu ? "" : "Só depois da aprovação.", livre && fin === "publicacao" ? bt("autorizar_publicacao", "Autorizar publicação", "a") : ""),
    // só a confirmação da Central troca este título
    e.concluida ? etapa("feito", "Publicação concluída", `Confirmada às ${hora(e.publicada_em)}, na versão ${curto(e.aut.commit)}.`)
      : saiu ? etapa("parado", "Sem publicação", "Nada desta alteração será publicado.")
      : etapa(e.autorizada ? "espera" : "fechado", "Aguardando publicação", e.iniciada ? `A publicação começou às ${hora(e.iniciada)}. Falta a confirmação.` : e.autorizada ? (e.informaPublicacao ? "Autorizada, mas ainda não publicada." : "A Central ainda não informa a publicação.") : "Só depois da autorização."),
  ].join("");
  const podeVoltar = e.podeVoltar && !a && !fluxo.temPendente(); $("voltar").hidden = !podeVoltar;
  $("voltar").querySelectorAll("button").forEach((b) => b.disabled = f.ocupado);
  desenharHistorico(e);
  $("prazo").textContent = f.ocupado ? "Consultando a Central…" : livre ? `Você pode assinar até ${hora(f.ap.conteudo.vence_em)}.` : f.aguardo && !e.ajuste && !e.retirada && !a ? `A Central informou: ${f.aguardo}.` : "";
  if (!real) { $("simNova").disabled = f.ocupado || saiu; $("simPublicar").disabled = f.ocupado || !e.autorizada || e.concluida; $("simPublicar").textContent = e.iniciada ? "Confirmar publicação" : "Iniciar publicação"; }
  document.body.dataset.ocupado = f.ocupado ? "1" : "";
  prepararComparacao();
}
const FATO = { ajuste: "Ajuste solicitado", aprovada: "Alteração aprovada", rejeitada: "Alteração rejeitada", cancelada: "Decisão cancelada na Central", autorizada: "Publicação autorizada", novo_ajuste: "Novo ajuste solicitado", desistir: "Desistência", iniciada: "Publicação iniciada", concluida: "Publicação confirmada" };
const FORA = { retirada: "retirada depois", sem_validade: "perdeu a validade" };
function desenharHistorico(e) {
  const h = fluxo.historico(), d = $("historico"); d.hidden = !h.length; d.querySelector("summary").textContent = `Histórico (${h.length})`; if (e.retirada && !d.dataset.aberto) d.open = true; d.dataset.aberto = e.retirada ? "1" : "";
  d.querySelector("ol").innerHTML = h.map((x) => `<li><time>${hora(x.em)}</time><div><b>${FATO[x.tipo] ?? esc(x.tipo)}</b>${x.fora ? ` <span class="fora">${FORA[x.fora]}</span>` : ""}<small>${[x.commit && "Versão " + curto(x.commit), x.texto && `“${esc(x.texto.replace(/\s*\{.*\}$/, ""))}”`].filter(Boolean).join(" · ")}</small></div></li>`).join("");
}
let ultimaDecisao = {};
document.querySelector(".decidir").onclick = (ev) => {
  const acao = ev.target.closest("[data-acao]")?.dataset.acao; if (!acao) return;
  if (acao === "abrir") fluxo.abrir(); else if (acao === "repetir") fluxo.tentarDeNovo(); else if (acao === "fechar") { f.evento = null; desenhar(); }
  else abrirFolha(acao === "assinar" ? f.evento.acao : acao, acao === "assinar" ? ultimaDecisao : {});
};

// ---------- folha de assinatura ----------
const TEXTO = {
  pedir_ajuste: ["Solicitar ajuste", "O Maestro recebe o pedido e prepara outra versão."],
  aprovar: ["Aprovar alteração", "Confirma o resultado. Nada será publicado agora."],
  autorizar_publicacao: ["Autorizar publicação", "Libera esta versão para ir ao ar. A tela avisa quando a publicação terminar."],
  novo_ajuste: ["Solicitar novo ajuste", "Sua aprovação desta versão deixa de valer e ela não será publicada. O Maestro prepara outra. O histórico fica guardado."],
  desistir: ["Desistir da alteração", "Sua aprovação deixa de valer e nada será publicado. O histórico fica guardado."],
};
const DIGITAL = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M5 11a7 7 0 0 1 14 0v2M8 19c-1-2-1-4-1-8a5 5 0 0 1 10 0c0 3 0 5 1 7M10 20c-1-3-1-5-1-9a3 3 0 0 1 6 0c0 4 0 6 1 9M12 11c0 4 0 7 1 10"/></svg>';
let resposta = null;
function abrirFolha(acao, dados) {
  const volta = ["novo_ajuste", "desistir"].includes(acao), apr = fluxo.resumo().apr; if (volta ? !apr : !f.ap) return;
  const c = f.ap?.conteudo ?? (f.visto?.conteudo.commit === apr?.commit ? f.visto.conteudo : { commit: apr.commit }), [t, efeito] = TEXTO[acao], aj = ["pedir_ajuste", "novo_ajuste"].includes(acao), sai = acao === "desistir", tecnica = !!c.relatorio;
  f.evento = null; desenhar();
  $("fForm").innerHTML = `<h2 id="fTitulo">${t}</h2>${aj ? `<div><label for="ajTexto">O que precisa mudar?</label><textarea id="ajTexto" rows="3" maxlength="1300" placeholder="Ex.: deixar o botão um pouco mais baixo">${esc(dados.texto ?? "")}</textarea></div>
    <div class="dois"${tecnica ? " hidden" : ""}><div><label for="ajAltura">Nova altura (px)</label><input id="ajAltura" inputmode="numeric" placeholder="opcional" value="${esc(dados.valores?.altura ?? "")}"></div><div><label for="ajCor">Nova cor</label><input id="ajCor" autocomplete="off" placeholder="opcional" value="${esc(dados.valores?.fundo ?? "")}"></div></div>` : ""}${sai ? `<div><label for="sairTexto">Por que está desistindo?</label><textarea id="sairTexto" rows="2" maxlength="1300" placeholder="opcional">${esc(dados.texto ?? "")}</textarea></div>` : ""}
    <dl><dt>Alteração</dt><dd>${esc(document.querySelector("h1").textContent)}</dd>${real ? `<dt>Tarefa</dt><dd>${esc(sim.tarefa)}</dd><dt>Demanda</dt><dd>${esc(sim.demanda)}</dd>` : ""}<dt>Versão</dt><dd>${curto(c.commit)}</dd>${c.parecer ? `<dt>Auditoria</dt><dd>${c.parecer.resultado === "APROVADO" ? "Favorável" : "Não favorável"}</dd>` : ""}</dl><p>${efeito}</p><p class="falha" role="alert"></p>
    <button class="bt ${acao === "aprovar" ? "v" : sai ? "p" : "a"}">Assinar com passkey</button><button type="button" class="bt l" data-fechar>Voltar</button>`;
  $("fForm").oninput = () => { const m = $("fForm").querySelector(".falha"); if (m) m.textContent = ""; };
  $("fForm").onsubmit = async (ev) => {
    ev.preventDefault(); const dados = {};
    if (aj) {
      const falha = (m) => { $("fForm").querySelector(".falha").textContent = m; }, alt = $("ajAltura").value.trim().replace(/\s*px$/i, ""), cor = $("ajCor").value.trim().toUpperCase().replace(/^#?/, "#"), valores = {};
      dados.texto = $("ajTexto").value.trim(); if (dados.texto.length < 5) return falha("Descreva o ajuste com pelo menos 5 letras.");
      if (alt) { if (!/^\d+$/.test(alt) || +alt < 32 || +alt > 72) return falha("A altura precisa ficar entre 32 e 72 px."); valores.altura = +alt; }
      if (cor !== "#") { if (!ehHex(cor)) return falha("Informe a cor no formato #1D4ED8."); valores.fundo = cor; }
      if (Object.keys(valores).length) dados.valores = valores;
    }
    if (sai) dados.texto = $("sairTexto").value.trim();
    ultimaDecisao = dados; await (volta ? fluxo.voltar : fluxo.decidir)(acao, dados); if ($("folha").open) $("folha").close();
  };
  $("folha").showModal();
}
$("folha").addEventListener("click", (ev) => { if (ev.target.closest("[data-fechar]")) $("folha").close(); });
$("folha").addEventListener("close", () => { resposta?.("cancelar"); });
// No uso real, este passo é a tela do próprio Galaxy. Aqui ele é fingido e marcado como simulação.
async function assinarSimulado(texto, passkey) {
  let r = automatico;
  if (!r) {
    $("fForm").innerHTML = `<h2 id="fTitulo">Confirme no tablet</h2><div class="fing">${DIGITAL}<p><b>Simulação.</b> Aqui o Galaxy pede a sua digital ou a senha do tablet.</p><button type="button" class="bt a" data-r="ok">Digital reconhecida</button><button type="button" class="bt l" data-r="recusada">Assinatura que a Central recusa</button><button type="button" class="bt l" data-r="cancelar">Cancelar</button></div>`;
    r = await new Promise((ok) => { resposta = ok; $("fForm").querySelectorAll("[data-r]").forEach((b) => b.onclick = () => ok(b.dataset.r)); }); resposta = null;
  }
  if ($("folha").open) $("folha").close();
  if (r === "cancelar") throw Object.assign(new Error("cancelada"), { name: "NotAllowedError" });
  if (r === "recusada") sim.proxima = "recusada";
  return sim.assinar(texto, passkey);
}

// ---------- simulação ----------
async function cenario(nome) {
  automatico = "ok"; sim.rapido = true; sim.zerar(); ultimaDecisao = {}; f.visto = f.sit = f.pos = null; $("historico").open = false; await fluxo.abrir();
  const aprovar = () => fluxo.decidir("aprovar"), autorizar = () => fluxo.decidir("autorizar_publicacao");
  if (nome === "ajuste") await fluxo.decidir("pedir_ajuste", { texto: "Deixar o botão um pouco mais baixo", valores: { altura: 44 } });
  if (["aprovada", "autorizada", "concluida", "vencida", "invalidada", "cancelada_central", "cancelada", "recusada", "sem_resposta", "novo_ajuste", "desistencia", "iniciada"].includes(nome)) await aprovar();
  if (["autorizada", "iniciada", "concluida", "desistencia"].includes(nome)) await autorizar();
  if (nome === "novo_ajuste") await fluxo.voltar("novo_ajuste", { texto: "Deixar o botão um pouco mais baixo", valores: { altura: 44 } });
  if (nome === "desistencia") await fluxo.voltar("desistir", { texto: "Vou manter o botão atual" });
  if (nome === "iniciada") { sim.iniciar(); await fluxo.abrir(); }
  if (nome === "concluida") { sim.publicar(); await fluxo.abrir(); }
  if (nome === "vencida") { sim.vencer(); fluxo.relogio(); }
  if (nome === "invalidada") { sim.versaoNova(); await autorizar(); }
  if (nome === "cancelada_central") { sim.cancelarNaCentral(); await autorizar(); }
  if (nome === "cancelada") { automatico = "cancelar"; await autorizar(); }
  if (nome === "recusada") { automatico = "recusada"; await autorizar(); }
  if (nome === "sem_resposta") { sim.proxima = "resposta_perdida"; await autorizar(); }
  automatico = false; sim.rapido = false; $("cenario").value = nome;
}
setInterval(() => fluxo.relogio(), 1000); setInterval(() => fluxo.acompanhar(), 10e3);
if (real) { document.querySelector("h1").textContent = sim.titulo; await fluxo.abrir(); }
else {
  let fila = Promise.resolve();
  const escolher = (nome) => (fila = fila.then(() => cenario(nome)));
  $("cenario").onchange = (ev) => escolher(ev.target.value);
  $("simNova").onclick = async () => { sim.versaoNova(); if (!f.ap) await fluxo.abrir(); };   // com a prévia aberta, a mudança só aparece quando a pessoa tenta assinar, como no uso real
  $("simPublicar").onclick = async () => { if (fluxo.resumo().iniciada) sim.publicar(); else sim.iniciar(); await fluxo.abrir(); };
  const doEndereco = () => { const n = location.hash.slice(1).replace(/-/g, "_"); return [...$("cenario").options].some((o) => o.value === n) ? n : "decidir"; };
  addEventListener("hashchange", () => escolher(doEndereco()));
  await escolher(doEndereco());
}
document.documentElement.dataset.pronto = "1";
