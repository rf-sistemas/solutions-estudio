/* Solutions Estúdio · versão integrada em ambiente isolado (Demanda nº 20, 2ª missão, D8, 20/12/2026).
 * Base visual: SOL v11 publicada (418354e), cujo estilo é byte a byte o da SOL v10 (ec0bc55): folha sol-v10.css sem mudança. Servidor SIMULADO no navegador; dados fictícios.
 * Fluxo: projeto → conversa com a Joana → demanda (protocolo) → ordem → acompanhamento → prévia → correção → teste → aprovação.
 * Publicar não existe nesta tela (e o núcleo recusa com 423).
 */
"use strict";
const $ = (id) => document.getElementById(id);
const esc = (t) => String(t ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
const QS = new URLSearchParams(location.search);
const EMBUTIDO = QS.get("embutido") === "1";
const F = window.FluxoEstudio, CJ = window.CanalJoana;
// canal verdadeiro do D4 em laboratório (Demanda nº 20 · integração do canal da Joana): só com ?canal=d4 (canal-d4/tela-canal.js)
const TD4 = window.TelaCanalD4 && window.TelaCanalD4.ativo ? window.TelaCanalD4 : null;
if (TD4) TD4.prepararSemente();
const ARM = TD4 ? TD4.armazenamento : localStorage;   // no modo canal, fila, rascunhos e núcleo simulado ficam à parte ("d4:")
const I = { // mesmos ícones da SOL v10
  painel: '<path d="M3 13h8V3H3zM13 21h8V11h-8zM3 21h8v-6H3zM13 3v6h8V3z"/>',
  conversas: '<path d="M21 12a8 8 0 0 1-11.6 7.1L4 20l1-4.6A8 8 0 1 1 21 12z"/>',
  dev: '<path d="m8 8-4 4 4 4M16 8l4 4-4 4M14 4l-4 16"/>',
  aprovacoes: '<path d="M20 6 9 17l-5-5"/>',
  equipe: '<circle cx="9" cy="8" r="3.5"/><path d="M2.5 20a6.5 6.5 0 0 1 13 0M16 4.5a3.5 3.5 0 0 1 0 7M21.5 20a6.5 6.5 0 0 0-4-6"/>',
  custos: '<path d="M12 2v20M17 6H9.5a3.5 3.5 0 0 0 0 7h5a3.5 3.5 0 0 1 0 7H6"/>',
  testes: '<path d="M9 3h6M10 3v6L5 19a1.5 1.5 0 0 0 1.3 2h11.4A1.5 1.5 0 0 0 19 19l-5-10V3"/>',
  auditoria: '<path d="M12 3 4 6v6c0 5 3.5 8 8 9 4.5-1 8-4 8-9V6z"/><path d="m9 12 2 2 4-4"/>',
  config: '<circle cx="12" cy="12" r="3"/><path d="M12 2v3M12 19v3M2 12h3M19 12h3M4.9 4.9l2.1 2.1M17 17l2.1 2.1M4.9 19.1 7 17M17 7l2.1-2.1"/>',
  clipe: '<path d="m21 11-8.5 8.5a5 5 0 0 1-7-7L14 4a3.5 3.5 0 0 1 5 5l-8.5 8.5a2 2 0 0 1-3-3L15 7"/>',
  camera: '<path d="M4 8h3l2-3h6l2 3h3a1 1 0 0 1 1 1v10a1 1 0 0 1-1 1H4a1 1 0 0 1-1-1V9a1 1 0 0 1 1-1z"/><circle cx="12" cy="13.5" r="3.5"/>',
  galeria: '<rect x="3" y="4" width="18" height="16" rx="2"/><circle cx="8.5" cy="9.5" r="1.5"/><path d="m21 16-5-5-9 9"/>',
  print: '<rect x="3" y="4" width="18" height="12" rx="2"/><path d="M8 20h8M12 16v4M7 8h4"/>',
  enviar: '<path d="M4 12 20 4l-6 16-3-7z"/>',
  lado: '<rect x="3" y="4" width="18" height="16" rx="2"/><path d="M15 4v16"/>',
  mais: '<path d="M12 5v14M5 12h14"/>',
  hist: '<path d="M3 12a9 9 0 1 0 3-6.7L3 8M3 3v5h5M12 7v5l3 3"/>',
};
const ic = (n) => `<svg viewBox="0 0 24 24">${I[n] || I.mais}</svg>`;
const hora = (t) => t ? new Date(t).toLocaleString("pt-BR", { timeZone: "America/Bahia", day: "2-digit", month: "2-digit", hour: "2-digit", minute: "2-digit" }) : "";

/* ---------- rede (real e simulada) e servidor ---------- */
const SRV = ServidorSimulado.criarServidor(TD4 ? { armazenamento: ARM } : {});
let U = EMBUTIDO ? QS.get("como") : sessionStorage.getItem("sol_integrado_eu");
const chaveRede = () => "sol_integrado_rede_caida:" + (U || "-");
const redeCaida = () => sessionStorage.getItem(chaveRede()) === "1";
const online = () => navigator.onLine && !redeCaida();
const espera = (ms) => new Promise((r) => setTimeout(r, ms));
async function chamar(fn) { // toda chamada ao "servidor" passa pela rede: sem rede, falha como falharia de verdade
  if (!online()) { const e = new Error("sem internet"); e.offline = true; throw e; }
  await espera(40 + Math.random() * 120);
  if (!online()) { const e = new Error("a conexão caiu durante o envio"); e.offline = true; throw e; }
  return fn();
}
const servidorNucleo = { aplicar: (u, k, a, args) => chamar(() => SRV.aplicar(u, k, a, args)) };
const servidorRede = TD4 ? TD4.servidor(servidorNucleo) : servidorNucleo;   // modo canal: conversa, vínculo e correção vão ao D4
const CL = ClienteEstudio.criarCliente({ servidor: servidorRede, armazenamento: ARM, online, aoMudar: (tipo, x) => aoMudarFila(tipo, x) });
const AX = ClienteEstudio.Anexos;

/* ---------- estado da tela ---------- */
let VIS = null;          // visão que o servidor deu desta pessoa (guardada também no aparelho para abrir sem internet)
let V = { vista: "inicio", projeto: null, trabalho: null, aba: "demanda", disp: "computador" };
const guardaV = () => sessionStorage.setItem("sol_integrado_v:" + U, JSON.stringify(V));
const lerV = () => { try { Object.assign(V, JSON.parse(sessionStorage.getItem("sol_integrado_v:" + U) || "{}")); } catch (_) {} };
const visaoGuardada = () => { try { return JSON.parse(ARM.getItem("sol_integrado_visao:" + U) || "null"); } catch (_) { return null; } };
const trabalho = (id) => VIS?.trabalhos.find((t) => t.id === id);
const projetoDe = (id) => VIS?.projetos.find((p) => p.id === id);
const papel = (p) => projetoDe(p)?.papel || null;
const pode = (acao, p) => !!papel(p) && F.PODE[acao].includes(papel(p));
const nomeDe = (id) => ({ joana: "Joana", "dev1-claude": "Desenvolvedor 1", "dev-b": "Executor B", "desenvolvedor-3": "Desenvolvedor 3", central: "Central" })[id] || (VIS?.pessoas || []).find((p) => p.id === id)?.nome || (id === U ? VIS?.eu?.nome : null) || id;

// pedido_id no formato da SOL v10 e do canal do D4 (estudio.joana/1): "ped-" + 24 hex. Derivado (mesma proposta = mesmo pedido).
function pedidoDe(base) { let h = ""; for (const semente of [0x811c9dc5, 0x01000193, 0x9e3779b9]) { let x = semente >>> 0; for (const c of base) x = Math.imul(x ^ c.codePointAt(0), 16777619) >>> 0; h += x.toString(16).padStart(8, "0"); } return "ped-" + h; }
function aviso(t, ms = 3600) { const a = $("aviso"); a.textContent = t; a.style.display = "block"; clearTimeout(aviso.t); aviso.t = setTimeout(() => (a.style.display = "none"), ms); }
function janela(h) { $("jbox").oninput = null; $("jbox").innerHTML = h; $("janela").style.display = "grid"; }
function fecharJanela() { $("janela").style.display = "none"; }
$("janela").onclick = (e) => { if (e.target.id === "janela") fecharJanela(); };
const selo = (t) => { const c = { aprovada: "ok", testada: "ok", aguardando_teste: "ag", correcao_solicitada: "ag", impedida: "no", cancelada: "no", em_execucao: "az", em_revisao: "az", ordem_emitida: "az" }[t.estado] || ""; return `<span class="selo ${c}">${esc(F.ROTULO[t.estado])}</span>`; };

/* ---------- login individual ---------- */
async function telaLogin() {
  $("login").style.display = "grid";
  const pessoas = Dados10.SEMENTE.usuarios;
  $("lPessoas").innerHTML = pessoas.map((p) => { const pr = Dados10.SEMENTE.permissoes.filter((x) => x.usuario === p.id);
    return `<button class="pessoa" data-u="${esc(p.id)}"><span class="av">${esc(p.sigla)}</span><span><b>${esc(p.nome)}</b><small>${esc(p.cargo)} · ${pr.length === 1 ? "1 projeto" : pr.length + " projetos"}</small></span></button>`; }).join("");
  $("lPessoas").querySelectorAll("[data-u]").forEach((b) => (b.onclick = () => entrar(b.dataset.u)));
}
async function entrar(u) {
  U = u; if (!EMBUTIDO) sessionStorage.setItem("sol_integrado_eu", u);
  try { VIS = await chamar(() => SRV.entrar(u)); ARM.setItem("sol_integrado_visao:" + U, JSON.stringify(VIS)); }
  catch (e) { if (e.offline && (VIS = visaoGuardada())) aviso("Sem internet: abrindo o que estava guardado neste aparelho."); else { $("lErro").textContent = e.offline ? "Sem internet e nada guardado neste aparelho para esta pessoa." : (e.motivo || e.message); return; } }
  $("login").style.display = "none"; lerV();
  if (QS.get("projeto") && !V.projeto) V = Object.assign(V, { vista: "projeto", projeto: QS.get("projeto") });
  if (EMBUTIDO) V = Object.assign(V, { vista: "projeto", projeto: QS.get("projeto") || VIS.projetos[0]?.id });
  EncaixeD7.carregar(u).then(() => { if (V.vista === "config") montar(); });
  EncaixeD6.carregar().then((s) => { if (s.carregado) ligarPonteD6(); if (V.vista === "config") montar(); });
  if (TD4) TD4.aoEntrar();
  montar(); CL.esvaziar(U).then(atualizar);
}
$("avatar").onclick = async () => { if (!U) return; try { await chamar(() => SRV.sair(U)); } catch (_) {} sessionStorage.removeItem("sol_integrado_eu"); U = null; VIS = null; telaLogin(); };

/* ---------- topo: rede, tela cheia, fila ---------- */
$("btRede").onclick = () => { sessionStorage.setItem(chaveRede(), redeCaida() ? "0" : "1"); estadoRede(); if (online()) CL.esvaziar(U).then(atualizar); };
$("btCheia").onclick = () => { if (document.fullscreenElement) document.exitFullscreen(); else document.documentElement.requestFullscreen?.().catch(() => aviso("O navegador não liberou a tela cheia.")); };
window.addEventListener("online", () => { estadoRede(); CL.esvaziar(U).then(atualizar); });
window.addEventListener("offline", estadoRede);
function estadoRede() {
  $("btRede").classList.toggle("caida", !online());
  $("btRede").querySelector(".txt").textContent = online() ? "Internet" : "Sem internet";
  const n = U ? CL.fila(U).length : 0;
  $("motorSt").classList.toggle("off", n > 0 || !online());
  $("motorSt").querySelector("span").textContent = !online() ? (n ? `${n} guardada(s) no aparelho` : "Sem internet") : n ? `Enviando ${n}…` : "Sincronizado";
  const fx = $("faixaRede"); if (fx) { fx.style.display = !online() || n ? "flex" : "none"; fx.className = "faixa" + (online() ? " ok" : ""); fx.innerHTML = !online() ? `<b>Sem internet.</b> Pode continuar: o que você escrever e enviar fica guardado neste aparelho (${n} na fila) e segue sozinho quando a conexão voltar.` : `Conexão de volta: enviando ${n} ação(ões) guardada(s)…`; }
}
function aoMudarFila(tipo, x) {
  estadoRede();
  if (TD4) TD4.aoMudarFila(tipo, x);
  if (tipo === "resposta" && x.resposta && x.resposta.ok === false) aviso(`Recusado (${x.resposta.codigo}): ${x.resposta.motivo}`, 5200);
  if (tipo === "resposta" && x.item.acao === "criarEEnviar" && x.resposta.ok) aviso(x.resposta.ja_existia || x.resposta.repetida ? "Esta demanda já estava registrada (sem duplicar)." : "Demanda registrada e enviada à Joana.");
}

/* ---------- sincronização com o servidor ---------- */
let ultimaVisao = "";
async function atualizar() {
  if (!U) return;
  try {
    const v = await chamar(() => SRV.ler(U)); const j = JSON.stringify(v);
    ARM.setItem("sol_integrado_visao:" + U, j);
    if (j !== ultimaVisao) { ultimaVisao = j; VIS = v; redesenhar(); }
  } catch (e) { if (e.codigo === 401) { try { VIS = await chamar(() => SRV.entrar(U)); } catch (_) {} } }
  estadoRede();
}
setInterval(() => { if (U && online()) CL.esvaziar(U).then(atualizar); }, 1500);
window.addEventListener("storage", (e) => { if (e.key === (TD4 ? "d4:" : "") + SRV.CHAVE && U && online()) atualizar(); });

/* ---------- menu ---------- */
const MENU = [["inicio", "Início", "painel"], ["demandas", "Demandas e protocolos", "conversas"], ["acompanhar", "Acompanhar", "dev"], ["aprovacoes", "Aprovações", "aprovacoes"],
  ["equipe", "Equipe e permissões", "equipe"], ["custos", "Custos", "custos"], ["historico", "Histórico", "auditoria"], ["simulacao", "Simulação · 10 pessoas", "testes"],
  ["laboratorio", "Laboratório do canal (D4)", "testes"], ["config", "Encaixes e configurações", "config"]];
function desenharMenu() {
  if (!VIS) return;
  $("listaProj").innerHTML = VIS.projetos.map((p) => `<button class="item ${V.vista === "projeto" && V.projeto === p.id ? "at" : ""}" data-p="${esc(p.id)}" title="${esc(p.nome)}"><div class="pi" style="background:${esc(p.cor)}">${esc(p.sigla)}</div><div class="txt">${esc(p.nome)}<small>${esc(p.codigo)} · ${esc(p.papel)}</small></div></button>`).join("") || `<div class="vazio">Nenhum projeto liberado.</div>`;
  const ts = VIS.trabalhos, ehR = U === "renato";
  const n = { aprovacoes: ehR ? ts.filter((t) => ["pronta_para_ordem", "testada"].includes(t.estado)).length : 0, acompanhar: ts.filter((t) => ["ordem_emitida", "em_execucao", "em_revisao"].includes(t.estado)).length,
    inicio: ts.filter((t) => precisaDeMim(t)).length };
  $("menuGestao").innerHTML = MENU.filter(([k]) => (k !== "custos" || VIS.custos.length) && (k !== "simulacao" || (ehR && !TD4)) && (k !== "laboratorio" || TD4)).map(([k, t, i]) => `<button class="item ${V.vista === k ? "at" : ""}" data-v="${k}" title="${t}">${ic(i)}<span class="txt">${t}</span>${n[k] ? `<span class="n ${k !== "acompanhar" ? "alerta" : ""}">${n[k]}</span>` : ""}</button>`).join("");
  $("listaProj").querySelectorAll("[data-p]").forEach((b) => (b.onclick = () => ir("projeto", { projeto: b.dataset.p, trabalho: null })));
  $("menuGestao").querySelectorAll("[data-v]").forEach((b) => (b.onclick = () => ir(b.dataset.v)));
}
const precisaDeMim = (t) => (t.estado === "aguardando_teste" && pode("testar", t.projeto)) || (U === "renato" && ["pronta_para_ordem", "testada", "correcao_solicitada"].includes(t.estado)) || (t.estado === "rascunho" && t.autor === U);
$("btMenu").onclick = () => { if (innerWidth <= 1024) document.body.classList.toggle("aberto"); else document.body.classList.toggle("recolhido"); };
$("veu").onclick = () => document.body.classList.remove("aberto");
$("busca").onkeydown = (e) => { if (e.key === "Enter" && e.target.value.trim()) ir("demandas", { termo: e.target.value.trim() }); };
function ir(vista, arg = {}) { V = Object.assign(V, { vista, termo: null }, arg); document.body.classList.remove("aberto"); guardaV(); montar(); }
function montar() {
  if (!U || !VIS) return telaLogin();
  $("avatar").textContent = VIS.eu?.sigla || "?";
  document.body.classList.toggle("embutido", EMBUTIDO);
  $("local").textContent = V.vista === "projeto" ? (projetoDe(V.projeto)?.nome || "") : (MENU.find((m) => m[0] === V.vista) || [, "Início"])[1];
  desenharMenu();
  (VISTAS[V.vista] || VISTAS.inicio)($("conteudo"));
  estadoRede();
}
function redesenhar() { // depois de novidades do servidor: não recria o compositor (texto e anexos em edição ficam intactos)
  desenharMenu();
  if (V.vista === "projeto" && $("fio")) { desenharFio(); desenharCabecalho(); desenharAba(); }
  else if (!$("janela").style.display.includes("grid") && V.vista !== "simulacao") (VISTAS[V.vista] || VISTAS.inicio)($("conteudo"));
  else if (V.vista === "simulacao") pintarSimulacao();
}

/* ---------- vistas de gestão ---------- */
const VISTAS = {};
// as vistas de gestão ficam numa coluna "chatcol": os painéis do D7 (estudio-paineis.js) só conhecem menu, conversa e prévia; sem
// essa coluna, em tela larga, eles davam a largura inteira ao menu ("só o menu à vista") e a vista ficava com 0 px
const sec = (h) => `<div class="chatcol gestao"><section class="vista"><div class="faixa" id="faixaRede" style="display:none;margin:-18px -18px 14px"></div>${h}</section></div>`;
function lista(ts) {
  return ts.map((t) => `<div class="ver" style="cursor:pointer" data-t="${esc(t.id)}"><span><span class="protocolo">${esc(t.protocolo || t.id)}</span> ${esc(t.titulo)}<br><small style="color:var(--cinza)">${esc(projetoDe(t.projeto)?.nome)} · ${esc(nomeDe(t.autor))} · ciclo ${t.ciclo}</small></span>${selo(t)}</div>`).join("");
}
function ligarLista(c) { c.querySelectorAll("[data-t]").forEach((b) => (b.onclick = () => { const t = trabalho(b.dataset.t); ir("projeto", { projeto: t.projeto, trabalho: t.id, aba: "demanda" }); })); }
VISTAS.inicio = (c) => {
  const ts = VIS.trabalhos, minha = ts.filter(precisaDeMim);
  c.innerHTML = sec(`<h1>Olá, ${esc((VIS.eu?.nome || "").split(" ")[0])}</h1><div class="sub">Os seus projetos e o que precisa de você. Você só vê os projetos liberados para você.</div>
    <div class="grade g4"><div class="card kpi ${minha.length ? "alerta" : ""}"><b>${minha.length}</b><span>precisam de você</span></div>
      <div class="card kpi"><b>${ts.filter((t) => ["ordem_emitida", "em_execucao"].includes(t.estado)).length}</b><span>em desenvolvimento</span></div>
      <div class="card kpi"><b>${ts.filter((t) => ["em_revisao", "aguardando_teste", "testada"].includes(t.estado)).length}</b><span>em revisão ou teste</span></div>
      <div class="card kpi"><b>${ts.filter((t) => t.estado === "aprovada").length}</b><span>aprovadas</span></div></div>
    <div class="grade g2" style="margin-top:14px"><div class="card"><h3>Precisam de você</h3>${lista(minha) || `<div class="vazio">Nada esperando por você.</div>`}</div>
      <div class="card"><h3>Meus projetos</h3>${VIS.projetos.map((p) => `<div class="ver" style="cursor:pointer" data-p="${esc(p.id)}"><div class="pi" style="background:${esc(p.cor)}">${esc(p.sigla)}</div><span>${esc(p.nome)}</span><span class="selo">${esc(p.papel)}</span></div>`).join("")}</div></div>`);
  ligarLista(c); c.querySelectorAll("[data-p]").forEach((b) => (b.onclick = () => ir("projeto", { projeto: b.dataset.p, trabalho: null })));
};
VISTAS.demandas = (c) => {
  const termo = (V.termo || "").toLowerCase();
  const ts = VIS.trabalhos.filter((t) => !termo || [t.protocolo, t.id, t.titulo, t.descricao].join(" ").toLowerCase().includes(termo));
  const fila = CL.fila(U).filter((x) => x.acao === "criarEEnviar");
  c.innerHTML = sec(`<h1>Demandas e protocolos</h1><div class="sub">${termo ? `Pesquisa: “${esc(V.termo)}” · ` : ""}Cada demanda recebe um protocolo do servidor no envio. Reenviar a mesma demanda não gera outro protocolo.</div>
    ${fila.length ? `<div class="card" style="margin-bottom:12px"><h3>Guardadas no aparelho (aguardando internet)</h3>${fila.map((x) => `<div class="ver"><span>${esc(x.args.titulo)}</span><span class="selo ag">sem protocolo ainda</span></div>`).join("")}</div>` : ""}
    <div class="card"><table class="tab"><tr><th>Protocolo</th><th>Projeto</th><th>Assunto</th><th>Autor</th><th>Ciclo</th><th>Situação</th></tr>${ts.map((t) => `<tr class="click" data-t="${esc(t.id)}"><td><span class="protocolo">${esc(t.protocolo)}</span></td><td>${esc(projetoDe(t.projeto)?.nome)}</td><td>${esc(t.titulo)}</td><td>${esc(nomeDe(t.autor))}</td><td>${t.ciclo}</td><td>${selo(t)}</td></tr>`).join("") || `<tr><td colspan="6"><div class="vazio">Nenhuma demanda.</div></td></tr>`}</table></div>`);
  ligarLista(c);
};
VISTAS.acompanhar = (c) => {
  const ag = VIS.agentes.filter((a) => a.executor);
  c.innerHTML = sec(`<h1>Acompanhar</h1><div class="sub">Fila de cada agente (uma sessão por vez), revisão do D3 e testes.</div>
    <div class="grade g3">${ag.map((a) => { const f = (VIS.filas[a.id] || []).filter((o) => ["na_fila", "em_execucao"].includes(o.estado)); return `<div class="card"><h3>${esc(a.nome)}</h3>${f.map((o) => `<div class="ver"><span><code>${esc(o.id)}</code></span><span class="selo ${o.estado === "em_execucao" ? "az" : ""}">${o.estado === "em_execucao" ? "executando" : "na fila"}</span></div>`).join("") || `<div class="vazio">Livre.</div>`}</div>`; }).join("")}
      <div class="card"><h3>Revisão do D3</h3>${VIS.trabalhos.filter((t) => t.estado === "em_revisao").map((t) => `<div class="ver"><span class="protocolo">${esc(t.protocolo)}</span><span class="selo az">aguardando parecer</span></div>`).join("") || `<div class="vazio">Nada para revisar.</div>`}</div></div>
    <div class="card" style="margin-top:14px"><h3>Com ordem emitida</h3>${lista(VIS.trabalhos.filter((t) => t.ordens.length)) || `<div class="vazio">Nenhuma ordem ainda.</div>`}</div>`);
  ligarLista(c);
};
VISTAS.aprovacoes = (c) => {
  const ts = VIS.trabalhos;
  c.innerHTML = sec(`<h1>Aprovações</h1><div class="sub">${U === "renato" ? "O que depende da sua assinatura: emitir ordem, preparar novo ciclo e aprovar commit testado. Publicar não existe nesta tela." : "Só o Renato assina ordens e aprovações."}</div>
    <div class="grade g3"><div class="card"><h3>Ordens para emitir</h3>${lista(ts.filter((t) => t.estado === "pronta_para_ordem")) || `<div class="vazio">Nenhuma.</div>`}</div>
    <div class="card"><h3>Correções pedidas</h3>${lista(ts.filter((t) => t.estado === "correcao_solicitada")) || `<div class="vazio">Nenhuma.</div>`}</div>
    <div class="card"><h3>Commits testados</h3>${lista(ts.filter((t) => t.estado === "testada")) || `<div class="vazio">Nenhum.</div>`}</div></div>`);
  ligarLista(c);
};
VISTAS.equipe = (c) => {
  const ps = VIS.projetos;
  c.innerHTML = sec(`<h1>Equipe e permissões</h1><div class="sub">Pessoas conectadas agora: ${VIS.conectados} de ${VIS.max}. Cada pessoa só enxerga e age nos projetos em que tem papel.</div>
    ${VIS.pessoas ? `<div class="card" style="overflow:auto"><table class="tab"><tr><th>Pessoa</th>${ps.map((p) => `<th title="${esc(p.nome)}">${esc(p.sigla)}</th>`).join("")}<th>Situação</th></tr>${VIS.pessoas.map((u) => `<tr><td><b>${esc(u.nome)}</b><br><small style="color:var(--cinza)">${esc(u.cargo)}</small></td>${ps.map((p) => { const pp = (VIS.permissoes.find((x) => x.usuario === u.id && x.projeto === p.id) || {}).papel; return `<td>${pp ? `<span class="selo ${pp === "dono" ? "az" : "ok"}">${pp === "desenvolvimento" ? "dev" : pp}</span>` : "—"}</td>`; }).join("")}<td><span class="selo ${u.conectado ? "ok" : ""}">${u.conectado ? "conectado" : "ativo"}</span></td></tr>`).join("")}</table></div>` : `<div class="card"><div class="vazio">Só o Renato vê a equipe inteira. Seus projetos: ${VIS.projetos.map((p) => esc(p.nome) + " (" + esc(p.papel) + ")").join(", ")}.</div></div>`}
    <div class="dep"><b>Versão real:</b> incluir pessoa, mudar papel ou desligar alguém exige a passkey do Renato e fica no histórico.</div>`);
};
VISTAS.custos = (c) => {
  c.innerHTML = sec(`<h1>Custos</h1><div class="sub">Acionamentos por projeto e por pessoa. Teto financeiro US$ 0 (sem provedor pago).</div><div class="grade g3">${VIS.custos.map((x) => `<div class="card"><h3>${esc(projetoDe(x.projeto)?.nome)}</h3><div class="kpi"><b>${x.acionamentos}/${x.teto}</b><span>acionamentos · ${x.revisoes} revisão(ões)</span></div>${Object.entries(x.porPessoa).map(([p, n]) => `<div class="ver"><span>${esc(nomeDe(p))}</span><b>${n}</b></div>`).join("")}</div>`).join("")}</div>`);
};
VISTAS.historico = (c) => {
  c.innerHTML = sec(`<h1>Histórico e responsabilidades</h1><div class="sub">Quem fez o quê e quando, encadeado; recusas também. Cadeia: ${VIS.cadeia.ok ? `<span class="selo ok">íntegra · ${VIS.cadeia.eventos} eventos</span>` : `<span class="selo no">quebrada no evento ${VIS.cadeia.quebra}</span>`}</div>
    <div class="card"><table class="tab"><tr><th>#</th><th>Quando</th><th>Quem</th><th>O quê</th><th>Detalhe</th></tr>${VIS.eventos.slice().reverse().map((ev) => `<tr><td>${ev.n}</td><td>${hora(ev.em)}</td><td>${esc(nomeDe(ev.por))}</td><td>${ev.tipo === "recusa" ? `<span class="selo no">recusa</span>` : esc(ev.tipo.replace(/_/g, " "))}</td><td><small>${esc(ev.dados?.trabalho || ev.dados?.projeto || "")} ${ev.dados?.de ? esc(F.ROTULO[ev.dados.de]) + " → " + esc(F.ROTULO[ev.dados.para]) : ""} ${esc(ev.dados?.motivo || "")}</small></td></tr>`).join("")}</table></div>`);
};
VISTAS.config = (c) => {
  const s7 = EncaixeD7.situacao, est = EncaixeD7.conferirEstrutura(document);
  c.innerHTML = sec(`<h1>Encaixes e configurações</h1><div class="sub">Componentes de outros desenvolvedores: encaixados, não copiados nem integrados em definitivo.</div>
    <div class="grade g3"><div class="card"><h3>Painéis móveis · D7 (${EncaixeD7.D7.commit})</h3>
      <div class="ver"><span>Estrutura que o componente espera</span><span class="selo ${est.every((x) => x.ok) ? "ok" : "no"}">${est.filter((x) => x.ok).length}/${est.length}</span></div>
      <div class="ver"><span>Ligado nesta tela (como na SOL v11; ?paineis=0 desliga)</span><span class="selo">${s7.pedido ? "sim" : "não"}</span></div>
      <div class="ver"><span>Componente carregado</span><span class="selo ${s7.carregado ? "ok" : ""}">${s7.carregado ? "v" + esc(s7.versao) : "não"}</span></div>
      ${s7.erro ? `<div class="dep">${esc(s7.erro)}</div>` : ""}<div style="font-size:12.5px;color:var(--cinza);margin-top:8px">Integração definitiva só depois da aprovação visual do Renato.</div></div>
    <div class="card"><h3>Marcação e prévia · D6 (${EncaixeD6.D6.commit})</h3><div class="ver"><span>Lugar reservado</span><span class="selo ok">aba Prévia</span></div><div class="ver"><span>Ferramentas do D6 nesta tela (?d6=1)</span><span class="selo ${EncaixeD6.situacao.carregado ? "ok" : ""}">${EncaixeD6.situacao.carregado ? "carregadas" : EncaixeD6.situacao.pedido ? "não encontradas" : "não"}</span></div><div class="ver"><span>Plano de ações (adaptador do D6)</span><span class="selo">${EncaixeD6.LIGADO ? "ligado" : "desligado"}</span></div>
      <div style="font-size:12.5px;color:var(--cinza);margin-top:8px">Formato ${esc(EncaixeD6.D6.formato)}. Aprovação visual nunca vira aprovação do commit nem publicação.</div></div>
    ${TD4 ? TD4.cardConfig() : `<div class="card"><h3>Canal da Joana · D4</h3><div class="ver"><span>Contrato</span><code>${esc(CJ.CONTRATO.versao)}</code></div><div class="ver"><span>Adaptador nesta tela</span><span class="selo">simulado</span></div>
      <div style="font-size:12.5px;color:var(--cinza);margin-top:8px">Estados previstos: ${Object.values(CJ.ESTADOS_CANAL).map((x) => esc(x.rotulo)).join(" · ")}. Canal verdadeiro do D4: abra com ?canal=d4.</div></div>`}</div>`);
};

VISTAS.laboratorio = (c) => (TD4 ? TD4.vista(c) : VISTAS.inicio(c));

/* ---------- projeto: conversa com a Joana + painel do trabalho ---------- */
VISTAS.projeto = (c) => {
  const p = projetoDe(V.projeto); if (!p) return ir("inicio");
  const podeConv = pode("conversar", p.id), canal = CJ.ESTADOS_CANAL.simulado;
  c.innerHTML = `<div class="conv"><div class="chatcol">
      <div class="faixa" id="faixaRede" style="display:none"></div>
      <div class="chathead"><div class="pi" style="background:${esc(p.cor)}">${esc(p.sigla)}</div><div><h2>${esc(p.nome)}</h2><small id="cSub">${esc(p.codigo)} · ${esc(EMBUTIDO ? VIS.eu.nome : "seu papel: " + p.papel)}</small></div>
        <div class="passos" id="passos"></div>
        <div class="dir"><button class="bt l" id="btNovaDem" ${pode("criar_demanda", p.id) ? "" : "disabled"}>${ic("mais")}<span>Demanda</span></button><button class="bt l" id="btDev" title="Demanda, prévia, correções, teste e aprovação">${ic("lado")}<span>Desenvolvimento</span></button></div></div>
      <div class="msgs" id="msgs"><div class="fio" id="fio"></div></div>
      <div class="compor"><div class="caixa">
        <div class="pend" id="pend"></div>
        <textarea id="txt" rows="1" placeholder="${podeConv ? "Escreva para a Joana… (cole um print com Ctrl+V)" : "Seu papel neste projeto é só leitura"}" ${podeConv ? "" : "disabled"}></textarea>
        <div class="barra">
          <button class="ferr" id="tArq" title="Anexar arquivo">${ic("clipe")}</button>
          <button class="ferr" id="tCam" title="Foto pela câmera">${ic("camera")}</button>
          <button class="ferr" id="tGal" title="Imagem da galeria">${ic("galeria")}</button>
          <button class="ferr" id="tPrint" title="Colar print da área de transferência">${ic("print")}</button>
          ${TD4 ? TD4.seloCanal() : `<span class="canal"><span class="selo ${canal.cor}">${esc(canal.rotulo)}</span></span>`}
          <button class="enviar" id="btEnv" ${podeConv ? "" : "disabled"}>${ic("enviar")}<span>Enviar</span></button>
        </div></div>
        <div class="aviso-ia">${esc(TD4 ? TD4.notaCanal() : canal.nota)} O que você digita fica guardado neste aparelho, mesmo se a internet cair ou a página recarregar.</div></div></div>
    <aside class="devp" id="devp"><div class="abas" id="abas">${[...(TD4 ? [["joana", "Joana · DEM"]] : []), ["demanda", "Demanda"], ["previa", "Prévia"], ["correcoes", "Correções"], ["teste", "Teste"], ["aprovacao", "Aprovação"], ["lista", "Todas"]].map(([k, t]) => `<button data-a="${k}" class="${V.aba === k ? "at" : ""}">${t}</button>`).join("")}<button data-a="fechar" title="Fechar o painel">✕</button></div><div class="devc" id="devc"></div></aside></div>`;
  $("btDev").onclick = () => { document.body.classList.toggle("semdev"); desenharAba(); };
  $("btNovaDem").onclick = () => formDemanda({});
  $("abas").querySelectorAll("button").forEach((b) => (b.onclick = () => { if (b.dataset.a === "fechar") { document.body.classList.add("semdev"); return; } V.aba = b.dataset.a; guardaV(); $("abas").querySelectorAll("button").forEach((x) => x.classList.toggle("at", x === b)); desenharAba(); }));
  if (!EMBUTIDO && (V.trabalho || innerWidth > 1280)) document.body.classList.remove("semdev");
  if (EMBUTIDO) document.body.classList.add("semdev");
  ligarCompositor(p.id); desenharFio(); desenharCabecalho(); desenharAba();
};
function trabalhoAtual() {
  const ts = VIS.trabalhos.filter((t) => t.projeto === V.projeto);
  return (V.trabalho && ts.find((t) => t.id === V.trabalho)) || ts.filter((t) => !["aprovada", "cancelada"].includes(t.estado)).pop() || ts[ts.length - 1] || null;
}
function desenharCabecalho() {
  const t = trabalhoAtual(), el = $("passos"); if (!el) return;
  if (!t) { el.innerHTML = ""; return; }
  const at = F.ETAPAS.findIndex(([k]) => k === etapaDe(t));
  el.innerHTML = `<span class="protocolo" title="Protocolo">${esc(t.protocolo)}</span>` + F.ETAPAS.map(([, n], i) => `<span class="${i < at ? "ok" : i === at ? "ag" : ""}">${n}</span>`).join("");
}
const etapaDe = (t) => ({ rascunho: "demanda", enviada: "conversa", em_analise: "conversa", pronta_para_ordem: "ordem", ordem_emitida: "ordem", em_execucao: "acompanhar", entregue: "entrega", em_revisao: "entrega", aguardando_teste: "teste", correcao_solicitada: "correcao", testada: "aprovacao", aprovada: "aprovacao", impedida: "acompanhar", cancelada: "demanda" })[t.estado];

/* conversa: mensagens do servidor + as que estão na fila de saída deste aparelho */
function desenharFio() {
  if (TD4) return TD4.desenharFio();
  const fio = $("fio"); if (!fio) return;
  const msgs = VIS.conversas.filter((m) => m.projeto === V.projeto);
  const respondidas = new Set(msgs.filter((m) => m.responde).map((m) => m.responde));
  const naFila = CL.fila(U).filter((x) => x.acao === "conversar" && x.args.projeto === V.projeto);
  fio.innerHTML = (msgs.length || naFila.length ? "" : `<div class="vazio">Converse com a Joana sobre o que este sistema precisa. Ela devolve uma proposta de demanda com critérios de aceite.</div>`) +
    msgs.map((m) => bolhaHtml(m, m.de === "joana" ? "" : respondidas.has(m.id) ? CJ.SITUACAO_MSG.respondida : CJ.SITUACAO_MSG.recebida)).join("") +
    naFila.map((x) => bolhaHtml({ de: U, texto: x.args.texto, anexos: x.args.anexos || [], em: x.criado_em }, CJ.SITUACAO_MSG.na_fila)).join("");
  fio.querySelectorAll("[data-sug]").forEach((b) => (b.onclick = () => { const m = msgs.find((x) => x.id === b.dataset.sug); const orig = msgs.find((x) => x.id === m.responde); formDemanda({ ...m.sugestao, anexos: orig?.anexos || [], de: m.id }); }));
  fio.querySelectorAll("[data-ax]").forEach((b) => (b.onclick = () => verAnexo(b.dataset.ax)));
  miniaturas(fio);
  $("msgs").scrollTop = 1e9;
}
function bolhaHtml(m, situacao) {
  const minha = m.de !== "joana";
  const ax = (m.anexos || []).map((a) => `<span class="chip" data-ax="${esc(a.sha256)}" title="${esc(a.nome)} · SHA-256 ${esc(a.sha256.slice(0, 12))}…">${a.tipo.startsWith("image/") ? `<img data-mini="${esc(a.sha256)}" alt="">` : ic("clipe")}<span>${esc(a.nome)}${a.print ? " (print)" : ""}</span></span>`).join("");
  const sug = m.sugestao ? `<div class="sug"><b>Proposta de demanda:</b> ${esc(m.sugestao.titulo)}<ul>${m.sugestao.criterios.map((c) => `<li>${esc(c)}</li>`).join("")}</ul><button class="bt v" data-sug="${esc(m.id)}">Transformar em demanda</button></div>` : "";
  return `<div class="m ${minha ? "c" : "s"}"><div class="q">${minha ? "VOCÊ" : "JOANA · COORDENAÇÃO"}${m.protocolo ? " · " + esc(m.protocolo) : ""} · ${hora(m.em)}</div>${esc(m.texto)}${ax ? `<div class="anx">${ax}</div>` : ""}${sug}${situacao ? `<span class="sit">${esc(situacao)}</span>` : ""}</div>`;
}
async function miniaturas(raiz) {
  for (const img of raiz.querySelectorAll("img[data-mini]")) { const r = await AX.ler(img.dataset.mini).catch(() => null); if (r) img.src = URL.createObjectURL(r.blob); else img.replaceWith(Object.assign(document.createElement("span"), { textContent: "🖼" })); }
}
async function verAnexo(sha) {
  const r = await AX.ler(sha).catch(() => null);
  if (!r) return janela(`<h3>Anexo ${esc(sha.slice(0, 12))}…</h3><p>O conteúdo não está neste aparelho. Na versão real ele fica no armazenamento do projeto, endereçado por este SHA-256.</p>`);
  const url = URL.createObjectURL(r.blob);
  janela(`<h3>${esc(r.meta.nome)}</h3><div style="font-size:12.5px;color:var(--cinza);margin-bottom:8px">${(r.meta.tamanho / 1024).toFixed(0)} KB · SHA-256 <code>${esc(sha)}</code></div>${r.meta.tipo.startsWith("image/") ? `<img src="${url}" alt="">` : `<a class="bt l" href="${url}" download="${esc(r.meta.nome)}">Baixar</a>`}`);
}

/* compositor: rascunho guardado a cada tecla; anexos e prints no IndexedDB */
function ligarCompositor(pid) {
  const t = $("txt"), rasc = CL.lerRascunho(U, pid);
  t.value = rasc.texto || ""; desenharPendentes(pid);
  t.oninput = () => { t.style.height = "auto"; t.style.height = t.scrollHeight + "px"; CL.guardarRascunho(U, pid, { ...CL.lerRascunho(U, pid), texto: t.value }); };
  t.oninput();
  t.onkeydown = (e) => { if (e.key === "Enter" && !e.shiftKey) { e.preventDefault(); enviarMensagem(pid); } };
  $("btEnv").onclick = () => enviarMensagem(pid);
  $("tArq").onclick = () => $("fArquivo").click(); $("tCam").onclick = () => $("fCamera").click(); $("tGal").onclick = () => $("fGaleria").click();
  ["fArquivo", "fCamera", "fGaleria"].forEach((i) => ($(i).onchange = (e) => { anexarArquivos(pid, e.target.files, false); e.target.value = ""; }));
  $("tPrint").onclick = async () => {
    try { const itens = await navigator.clipboard.read(); const fs = []; for (const it of itens) for (const tp of it.types) if (tp.startsWith("image/")) fs.push(new File([await it.getType(tp)], "print.png", { type: tp })); if (!fs.length) return aviso("Não há imagem na área de transferência. Tire o print e cole com Ctrl+V."); anexarArquivos(pid, fs, true); }
    catch (_) { aviso("O navegador não liberou a área de transferência. Cole o print com Ctrl+V na caixa de texto."); }
  };
  t.onpaste = (e) => { const fs = [...(e.clipboardData?.files || [])].filter((f) => f.type.startsWith("image/")); if (fs.length) { e.preventDefault(); anexarArquivos(pid, fs, true); } };
  const msgs = $("msgs");
  msgs.ondragover = (e) => { e.preventDefault(); msgs.classList.add("solta"); };
  msgs.ondragleave = () => msgs.classList.remove("solta");
  msgs.ondrop = (e) => { e.preventDefault(); msgs.classList.remove("solta"); anexarArquivos(pid, e.dataTransfer.files, false); };
}
async function anexarArquivos(pid, files, print) {
  const r = CL.lerRascunho(U, pid); r.anexos = r.anexos || [];
  for (const f of files) {
    if (f.size > 25 * 1024 * 1024) { aviso(`${f.name}: acima de 25 MB.`); continue; }
    if (!/^(image\/(png|jpeg|webp|gif)|application\/pdf|text\/plain)$/.test(f.type)) { aviso(`${f.name}: tipo não aceito (imagens, PDF ou texto).`); continue; }
    const meta = await AX.guardar(f, print);
    if (!r.anexos.some((a) => a.sha256 === meta.sha256)) r.anexos.push(meta);
  }
  CL.guardarRascunho(U, pid, { ...CL.lerRascunho(U, pid), anexos: r.anexos }); desenharPendentes(pid);
}
function desenharPendentes(pid) {
  const ax = CL.lerRascunho(U, pid).anexos || [];
  $("pend").innerHTML = ax.map((a, i) => `<span class="chip">${a.tipo.startsWith("image/") ? `<img data-mini="${esc(a.sha256)}" alt="">` : ic("clipe")}<span>${esc(a.nome)}</span><button data-i="${i}" title="Tirar">×</button></span>`).join("");
  $("pend").querySelectorAll("button").forEach((b) => (b.onclick = () => { const r = CL.lerRascunho(U, pid); r.anexos.splice(Number(b.dataset.i), 1); CL.guardarRascunho(U, pid, r); desenharPendentes(pid); }));
  miniaturas($("pend"));
}
async function enviarMensagem(pid) {
  const r = CL.lerRascunho(U, pid), texto = ($("txt").value || "").trim();
  if (!texto && !(r.anexos || []).length) return;
  CL.enfileirar(U, "conversar", { projeto: pid, texto, anexos: r.anexos || [] });   // primeiro guarda; depois tenta enviar
  CL.limparRascunho(U, pid); $("txt").value = ""; $("txt").oninput(); desenharPendentes(pid); desenharFio();
  await CL.esvaziar(U); atualizar();
}

/* demanda (a partir da proposta da Joana ou em branco) */
function formDemanda(x) {
  const pid = V.projeto; if (!pode("criar_demanda", pid)) return aviso("Seu papel não cria demanda neste projeto.");
  const chaveForm = "sol_integrado_form:" + U + ":" + pid + ":" + (x.de || "novo");
  const salvo = JSON.parse(localStorage.getItem(chaveForm) || "null");
  // demanda vinda de uma proposta da Joana: o identificador é derivado da proposta, então reclicar não cria outra
  const pedidoNovo = x.de ? pedidoDe(U + "|" + x.de) : "ped-" + [...crypto.getRandomValues(new Uint8Array(12))].map((b) => b.toString(16).padStart(2, "0")).join("");
  const f = salvo || { pedido_id: pedidoNovo, titulo: x.titulo || "", descricao: x.descricao || "", criterios: x.criterios || [], prioridade: "media", anexos: x.anexos || [], ...(x.dem ? { dem: x.dem } : {}) };
  janela(`<h3>Enviar demanda · ${esc(projetoDe(pid).nome)}</h3>
    <label class="campo">Título<input id="dTit" maxlength="120" value="${esc(f.titulo)}"></label>
    <label class="campo" style="margin-top:8px">O que precisa<textarea id="dDesc">${esc(f.descricao)}</textarea></label>
    <label class="campo" style="margin-top:8px">Critérios de aceite (um por linha: é o que será testado)<textarea id="dCri">${esc(f.criterios.join("\n"))}</textarea></label>
    <label class="campo" style="margin-top:8px">Prioridade<select id="dPri">${["baixa", "media", "alta", "critica"].map((p) => `<option value="${p}" ${f.prioridade === p ? "selected" : ""}>${p === "media" ? "média" : p === "critica" ? "crítica" : p}</option>`).join("")}</select></label>
    <div style="font-size:12.5px;color:var(--cinza);margin-top:8px">Anexos: ${f.anexos.length ? f.anexos.map((a) => esc(a.nome)).join(", ") : "nenhum"} · identificador do envio <code>${esc(f.pedido_id)}</code> (reenviar não duplica).</div>
    <div class="acoes" style="margin-top:12px"><button class="bt v" id="dEnviar">Enviar demanda</button><button class="bt c" id="dFechar">Fechar</button></div>`);
  const ler = () => ({ ...f, titulo: $("dTit").value.trim(), descricao: $("dDesc").value.trim(), criterios: $("dCri").value.split("\n").map((s) => s.trim()).filter(Boolean), prioridade: $("dPri").value });
  $("jbox").oninput = () => localStorage.setItem(chaveForm, JSON.stringify(ler()));   // o formulário também sobrevive à recarga
  $("dFechar").onclick = fecharJanela;
  $("dEnviar").onclick = async () => {
    const d = ler(); if (!d.titulo || !d.descricao) return aviso("Título e descrição são obrigatórios.");
    localStorage.removeItem(chaveForm); fecharJanela();
    await CL.enviar(U, "criarEEnviar", { projeto: pid, ...d }); V.trabalho = null; V.aba = "demanda"; guardaV(); atualizar();
  };
}

/* painel do trabalho */
function desenharAba() {
  const d = $("devc"); if (!d) return;
  const ts = VIS.trabalhos.filter((t) => t.projeto === V.projeto), t = trabalhoAtual();
  if (TD4 && V.aba === "joana") return TD4.abaJoana(d);
  if (V.aba === "lista" || !t) { d.innerHTML = `<div class="card"><h3>Demandas deste projeto</h3>${lista(ts) || `<div class="vazio">Nenhuma demanda ainda. Converse com a Joana ou use “Demanda”.</div>`}${linkSistema()}</div>`; d.querySelectorAll("[data-t]").forEach((b) => (b.onclick = () => { V.trabalho = b.dataset.t; V.aba = "demanda"; guardaV(); desenharAba(); desenharCabecalho(); $("abas").querySelectorAll("button").forEach((x) => x.classList.toggle("at", x.dataset.a === "demanda")); })); return; }
  ({ demanda: abaDemanda, previa: abaPrevia, correcoes: abaCorrecoes, teste: abaTeste, aprovacao: abaAprovacao }[V.aba] || abaDemanda)(d, t);
}
function abaDemanda(d, t) {
  const ult = t.ordens[t.ordens.length - 1];
  d.innerHTML = `<div class="card"><h3>Protocolo <span class="protocolo">${esc(t.protocolo)}</span> · ciclo ${t.ciclo}</h3>
    <div style="font-size:16px;font-weight:700;color:var(--marinho);margin-bottom:6px">${esc(t.titulo)}</div>${selo(t)}
    <div style="font-size:13.5px;margin:10px 0">${esc(t.descricao)}</div>
    <div style="font-size:12.5px;color:var(--cinza)">Autor: ${esc(nomeDe(t.autor))} · prioridade ${esc(t.prioridade)} · ${t.anexos.length} anexo(s)${ult ? ` · ordem <code>${esc(ult.id)}</code> para ${esc(nomeDe(ult.agente))}` : ""}</div>
    <h3 style="margin-top:14px">Critérios de aceite</h3>${t.criterios.map((x) => `<div class="ver"><span>${esc(x)}</span></div>`).join("")}
    ${t.anexos.length ? `<h3 style="margin-top:14px">Anexos e prints</h3><div class="anx" style="display:flex;gap:6px;flex-wrap:wrap">${t.anexos.map((a) => `<span class="chip" data-ax="${esc(a.sha256)}">${a.tipo.startsWith("image/") ? `<img data-mini="${esc(a.sha256)}" alt="">` : ic("clipe")}<span>${esc(a.nome)}</span></span>`).join("")}</div>` : ""}
    <div class="acoes" style="margin-top:12px">${acoesDe(t)}</div></div>${TD4 ? TD4.cardTrabalho(t) : ""}
    <div class="card" style="margin-top:12px"><h3>Linha do tempo</h3><div class="tl">${t.historico.slice().reverse().map((h) => `<div>${hora(h.em)} · <b>${esc(nomeDe(h.por))}</b>: ${esc(F.ROTULO[h.de])} → ${esc(F.ROTULO[h.para])}${h.nota ? " · " + esc(h.nota) : ""}${h.texto ? " · " + esc(h.texto) : ""}</div>`).join("") || "<div>Criada.</div>"}</div></div>`;
  ligarAcoes(d, t); d.querySelectorAll("[data-ax]").forEach((b) => (b.onclick = () => verAnexo(b.dataset.ax))); miniaturas(d);
}
function acoesDe(t) {
  const p = t.projeto, b = [];
  if (t.estado === "rascunho") b.push(`<button class="bt v" data-ac="enviarDemanda" ${pode("enviar_demanda", p) ? "" : "disabled"}>Enviar à Joana</button>`);
  if (t.estado === "pronta_para_ordem") b.push(`<button class="bt" data-ac="ordem" ${pode("emitir_ordem", p) ? "" : "disabled title='Só o Renato assina a ordem'"}>Emitir ordem (passkey)</button>`);
  if (["correcao_solicitada", "impedida"].includes(t.estado)) b.push(`<button class="bt a" data-ac="prepararNovoCiclo" ${pode("preparar_ordem", p) ? "" : "disabled title='O Renato prepara o novo ciclo'"}>Preparar ciclo ${t.ciclo + 1}</button>`);
  if (t.estado === "aguardando_teste") b.push(`<button class="bt v" data-aba="teste" ${pode("testar", p) ? "" : "disabled"}>Testar agora</button>`);
  if (["aguardando_teste", "testada", "em_revisao"].includes(t.estado)) b.push(`<button class="bt l" data-aba="correcoes" ${pode("pedir_correcao", p) ? "" : "disabled"}>Pedir correção</button>`);
  if (t.estado === "testada") b.push(`<button class="bt v" data-aba="aprovacao">Aprovação</button>`);
  return b.join("");
}
function ligarAcoes(d, t) {
  d.querySelectorAll("[data-aba]").forEach((b) => (b.onclick = () => { V.aba = b.dataset.aba; guardaV(); $("abas").querySelectorAll("button").forEach((x) => x.classList.toggle("at", x.dataset.a === V.aba)); desenharAba(); }));
  d.querySelectorAll("[data-ac]").forEach((b) => (b.onclick = async () => {
    const ac = b.dataset.ac;
    if (ac === "ordem") return formOrdem(t);
    b.disabled = true; await CL.enviar(U, ac, { id: t.id }); atualizar();
  }));
}
function formOrdem(t) {
  const ags = VIS.agentes.filter((a) => a.executor && a.projetos.includes(t.projeto));
  janela(`<h3>Emitir ordem · <span class="protocolo">${esc(t.protocolo)}</span> · ciclo ${t.ciclo + 1}</h3>
    <label class="campo">Agente executor<select id="oAg">${ags.map((a) => `<option value="${esc(a.id)}">${esc(a.nome)}</option>`).join("")}</select></label>
    <label class="campo" style="margin-top:8px">Acionamentos (1 a 6)<input id="oN" type="number" min="1" max="6" value="1"></label>
    <div style="font-size:12.5px;color:var(--cinza);margin-top:8px">Ramo <code>entrega/ord-${esc(t.id.toLowerCase())}-c${t.ciclo + 1}</code>. O agente nunca publica. Na versão real a ordem é assinada na Central (Maestro), que não muda.</div>
    <div class="dep">Ambiente isolado: a passkey é simulada; nada é assinado de verdade.</div>
    <div class="acoes"><button class="bt v" id="oOk">Assinar com a passkey</button><button class="bt c" id="oNao">Cancelar</button></div>`);
  $("oNao").onclick = fecharJanela;
  $("oOk").onclick = async () => { const agente = $("oAg").value, acionamentos = Number($("oN").value); fecharJanela(); await CL.enviar(U, "emitirOrdem", { id: t.id, agente, acionamentos, assinatura: "passkey-ok" }); atualizar(); };
}
function paginaFicticia(t, e) {
  return `<style>body{font-family:Segoe UI,Arial;margin:0;color:#0f1b33}header{background:${esc(projetoDe(t.projeto)?.cor || "#2f6bff")};color:#fff;padding:12px 16px;font-weight:700}main{padding:16px}.c{border:1px solid #d6deec;border-radius:8px;padding:10px;margin:8px 0;font-size:14px}.n{border:2px solid #2f6bff;background:#f3f7ff;font-weight:600}</style><header>${esc(projetoDe(t.projeto)?.nome)} · tela fictícia</header><main><h2 style="font-size:17px">${esc(t.titulo)}</h2>${t.criterios.map((c, i) => `<div class="c ${i === 0 ? "n" : ""}">${esc(c)}</div>`).join("")}<div class="c">Entrega do ciclo ${e.ciclo} · commit ${esc(e.commit.slice(0, 7))}</div></main>`;
}
function abaPrevia(d, t) {
  const e = t.entregas[t.entregas.length - 1];
  if (!e) { d.innerHTML = `<div class="card"><div class="vazio">A prévia aparece quando o agente entregar.${linkSistema()}</div></div>${reservaD6()}`; ligarD6Botao(); return; }
  const W = { computador: "100%", tablet: "768px", celular: "390px" };
  d.innerHTML = `<div class="dispositivos">${Object.keys(W).map((k) => `<button data-d="${k}" class="${V.disp === k ? "at" : ""}">${k}</button>`).join("")}<button id="pvCheia" style="margin-left:auto">⤢ tela cheia</button></div>
    <div class="prev" id="pvCaixa"><div class="pv-top"><i></i><i></i><i></i>&nbsp;<span>${esc(e.ramo)} · ${esc(e.commit.slice(0, 12))} · ciclo ${e.ciclo}</span></div><div class="moldura" style="width:${W[V.disp] || "100%"}"><iframe sandbox="" title="Prévia fictícia" srcdoc="${esc(paginaFicticia(t, e))}"></iframe></div></div>
    <div class="ver"><span>Testes do agente</span><span class="selo ${e.testes.passou ? "ok" : "no"}">${e.testes.total} passando</span></div>
    <div class="ver"><span>Arquivos</span><span>${e.arquivos.map((a) => `<code>${esc(a)}</code>`).join(" ")}</span></div>
    ${linkSistema() ? `<div class="ver"><span>Sistema publicado</span><span>${linkSistema()}</span></div>` : ""}
    ${reservaD6()}`;
  d.querySelectorAll("[data-d]").forEach((b) => (b.onclick = () => { V.disp = b.dataset.d; guardaV(); abaPrevia(d, t); }));
  $("pvCheia").onclick = () => { const c = $("pvCaixa"); c.classList.toggle("cheia"); if (c.classList.contains("cheia")) c.querySelector(".pv-top").insertAdjacentHTML("beforeend", `<button class="bt l" style="margin-left:auto;padding:3px 10px" id="pvSair">Sair da tela cheia</button>`), $("pvSair").onclick = () => abaPrevia(d, t); };
  ligarD6Botao();
}
function ligarD6Botao() {
  if (!$("btD6")) return;
  $("btD6").onclick = () => window.D6NoEstudio ? window.D6NoEstudio.abrir() : janela(`<h3>Marcar e comparar · D6 (${esc(EncaixeD6.D6.commit)})</h3><p style="font-size:14px">As ferramentas de marcação e comparação são do D6 e não foram copiadas para cá. Na prévia, abra com <code>?d6=1</code>: a aba “Marcar alterações” do próprio D6 aparece neste painel.</p>
    <div class="dep">O plano de ações vem do adaptador do D6 (adaptador-d8.js) e está <b>desligado</b>: pedir ajustes vira pedido de correção; aprovar vira evidência do teste humano, nunca aprovação do commit nem publicação.</div>`);
}
// com a etapa 4 do D6 carregada, a ponte dele abre este link DENTRO do Estúdio (aba "Navegar e capturar"); sem ela, abre em outra aba
const linkSistema = () => (EncaixeD6.situacao.captura && window.E?.projeto?.site) ? `<br><a href="${esc(window.E.projeto.site)}" target="_blank" rel="noopener">Abrir o sistema publicado</a> <small>(sistema fictício do D6)</small>` : "";
let PLANO_D6 = null;
function ligarPonteD6() {
  // as pontes do D6 (marcação e, na etapa 4, "Navegar e capturar") chamam window.bolha("cliente", texto) e depois acrescentam
  // imagens, áudio e hashes ao nó. Aqui isso vira mensagem da fila de saída (com chave: sobrevive a queda e recarga) e as
  // imagens viram anexos de verdade (IndexedDB, SHA-256), em vez de um nó solto que o redesenho apagaria.
  window.bolha = (_quem, texto) => {
    const el = document.createElement("div"); el.className = "m c"; el.textContent = texto; ($("fio") || document.body).appendChild(el);
    const pid = V.projeto;
    if (TD4 && TD4.anexosD6()) return el;   // modo canal: o D6 manda em seguida o pacote sol.anexos-d6/1 (d6:anexos/captura:anexos), que vai inteiro, com áudio
    setTimeout(async () => {
      if (!pid || !pode("conversar", pid)) return;
      const hashes = [...el.querySelectorAll(".d6-sel, .cap-sel")].map((x) => x.textContent.trim()).filter(Boolean);
      const anexos = [];
      for (const [i, im] of [...el.querySelectorAll("img.d6-anexo, img.cap-anexo")].entries()) {
        try { const b = await (await fetch(im.src)).blob(); if (!/^image\/(png|jpeg|webp|gif)$/.test(b.type)) continue;
          anexos.push(await AX.guardar(new File([b], (im.alt || "imagem").replace(/[^\wÀ-ú .-]/g, "").replace(/\.(png|jpe?g|webp|gif)$/i, "") + "-" + (i + 1) + "." + b.type.split("/")[1], { type: b.type }), true)); } catch (_) {}
      }
      const audio = el.querySelector("audio") ? " · com áudio (fica no D6 até haver armazenamento por demanda)" : "";
      await CL.enviar(U, "conversar", { projeto: pid, texto: (texto + (hashes.length ? " · " + hashes.join(" · ") : "") + audio).slice(0, 4000), anexos: anexos.slice(0, 10) });
      atualizar();
    }, 0);
    return el;
  };
  // contexto para a ponte "Navegar e capturar" (etapa 4 do D6): ela lê o estado global E da SOL v11 (E.projeto, E.projetos).
  // Esta tela não tem esse estado, então expõe um equivalente SÓ DE LEITURA, com o endereço do sistema FICTÍCIO do D6.
  if (EncaixeD6.situacao.captura && !("E" in window)) Object.defineProperty(window, "E", { configurable: true, get: () => {
    const conv = (p) => p && { codigo: p.codigo, nome: p.nome, versao: null, site: new URL(EncaixeD6.D6.sistemaExemplo, location.href).href + "?projeto=" + encodeURIComponent(p.id) };
    return { projeto: conv(V.projeto && projetoDe(V.projeto)), projetos: (VIS?.projetos || []).map(conv) };
  } });
  document.addEventListener("d6:pacote", (ev) => {
    const t = V.trabalho && VIS.trabalhos.find((x) => x.id === V.trabalho); if (!t || !window.AdaptadorD8) return;
    try { PLANO_D6 = EncaixeD6.planoNaFila(window.AdaptadorD8.planoD8(ev.detail, { trabalho: t.id, commit: t.entregas.at(-1)?.commit, usuario: U })); aviso("Plano do D6 recebido e mostrado; não executado (aguarda aprovação)."); }
    catch (e) { aviso("Pacote do D6 recusado: " + e.message); }
  });
}
const reservaD6 = () => `<div class="reserva"><b>Marcação e comparação visual (D6 ${esc(EncaixeD6.D6.commit)})</b> · ${EncaixeD6.situacao.carregado ? "ferramentas do D6 carregadas na aba “Marcar alterações”" : "reservado; abre com ?d6=1"}.${PLANO_D6 ? `<div style="font-size:12.5px;margin-top:6px">Último plano do D6 (desligado, não executado): ${PLANO_D6.map((a) => esc(a.acao)).join(", ") || "nenhuma ação"}</div>` : ""}<div class="acoes" style="margin-top:8px"><button class="bt l" id="btD6">Marcar e comparar</button></div></div>`;
function abaCorrecoes(d, t) {
  const podeP = pode("pedir_correcao", t.projeto) && ["aguardando_teste", "testada", "em_revisao"].includes(t.estado);
  d.innerHTML = `<div class="card"><h3>Correções pedidas</h3>${t.correcoes.map((c) => `<div class="ver"><span><b>Ciclo ${c.ciclo}</b> · ${esc(nomeDe(c.por))}: ${esc(c.texto)}${(c.anexos || []).length ? ` · ${c.anexos.length} anexo(s)` : ""}</span><small>${hora(c.em)}</small></div>`).join("") || `<div class="vazio">Nenhuma correção pedida.</div>`}</div>
    ${podeP ? `<div class="card" style="margin-top:12px"><h3>Pedir correção</h3><label class="campo">O que precisa mudar<textarea id="cTxt" placeholder="Descreva o que está errado e como deveria ficar">${esc(localStorage.getItem("sol_integrado_corr:" + U + ":" + t.id) || "")}</textarea></label><div class="acoes" style="margin-top:8px"><button class="bt a" id="cOk">Pedir correção</button></div><div style="font-size:12.5px;color:var(--cinza);margin-top:6px">Os anexos e prints do rascunho da conversa vão junto.</div></div>` : ""}`;
  if (!podeP) return;
  $("cTxt").oninput = () => localStorage.setItem("sol_integrado_corr:" + U + ":" + t.id, $("cTxt").value);
  $("cOk").onclick = async () => { const texto = $("cTxt").value.trim(); if (!texto) return aviso("Descreva a correção."); const ax = CL.lerRascunho(U, t.projeto).anexos || []; localStorage.removeItem("sol_integrado_corr:" + U + ":" + t.id); await CL.enviar(U, "pedirCorrecao", { id: t.id, texto, anexos: ax }); CL.guardarRascunho(U, t.projeto, { ...CL.lerRascunho(U, t.projeto), anexos: [] }); desenharPendentes(t.projeto); atualizar(); };
}
function abaTeste(d, t) {
  const e = t.entregas[t.entregas.length - 1];
  if (t.estado !== "aguardando_teste") { d.innerHTML = `<div class="card"><h3>Testes</h3>${t.testes.map((x) => `<div class="ver"><span>${esc(nomeDe(x.por))} · <code>${esc(x.commit.slice(0, 12))}</code></span><span class="selo ${x.passou ? "ok" : "no"}">${x.passou ? "passou" : "falhou"}</span></div>`).join("") || `<div class="vazio">O teste abre quando o D3 aprovar a entrega.</div>`}</div>`; return; }
  if (!pode("testar", t.projeto)) { d.innerHTML = `<div class="card"><div class="vazio">Seu papel não testa neste projeto.</div></div>`; return; }
  d.innerHTML = `<div class="card"><h3>Testar o commit ${esc(e.commit.slice(0, 12))}</h3><div style="font-size:13px;color:var(--cinza);margin-bottom:8px">Confira cada critério na aba Prévia. Se algo falhar, descreva: vira correção do próximo ciclo.</div>
    ${t.criterios.map((c, i) => `<div class="ver" style="flex-wrap:wrap"><span style="flex:1 1 55%">${esc(c)}</span><select data-i="${i}" class="ia"><option value="">— escolha —</option><option value="ok">Funcionou</option><option value="falhou">Não funcionou</option></select><input data-o="${i}" class="ia" placeholder="Observação" style="flex:1 1 100%;max-width:none"></div>`).join("")}
    <div class="acoes" style="margin-top:12px"><button class="bt v" id="tReg">Registrar teste</button></div></div>`;
  $("tReg").onclick = async () => {
    const itens = t.criterios.map((c, i) => ({ criterio: c, v: d.querySelector(`[data-i="${i}"]`).value, obs: d.querySelector(`[data-o="${i}"]`).value.trim() }));
    if (itens.some((x) => !x.v)) return aviso("Marque todos os critérios.");
    await CL.enviar(U, "registrarTeste", { id: t.id, commit: e.commit, itens: itens.map((x) => ({ criterio: x.criterio, ok: x.v === "ok", obs: x.obs })) }); atualizar();
  };
}
function abaAprovacao(d, t) {
  const e = t.entregas[t.entregas.length - 1], par = t.pareceres[t.pareceres.length - 1], tes = t.testes[t.testes.length - 1];
  const linha = (rot, ok, txt) => `<div class="ver"><span>${rot}</span><span class="selo ${ok ? "ok" : "ag"}">${txt}</span></div>`;
  const pronto = t.estado === "testada" && e && par?.resultado === "aprovado" && par.commit === e.commit && tes?.passou && tes.commit === e.commit;
  d.innerHTML = `<div class="card"><h3>Aprovação do commit</h3>
    ${linha("Entrega conferida", !!e, e ? e.commit.slice(0, 12) : "falta")}${linha("Parecer do D3 do mesmo commit", par?.resultado === "aprovado" && par.commit === e?.commit, par ? par.resultado : "falta")}${linha("Teste humano do mesmo commit", !!(tes?.passou && tes.commit === e?.commit), tes ? (tes.passou ? "passou" : "falhou") : "falta")}
    ${t.aprovacao ? `<div class="faixa ok" style="margin-top:10px;border-radius:10px">Aprovado por ${esc(nomeDe(t.aprovacao.por))} em ${hora(t.aprovacao.em)} · commit <code>${esc(t.aprovacao.commit.slice(0, 12))}</code></div>` : `<div class="acoes" style="margin-top:12px"><button class="bt v" id="apOk" ${pronto && pode("aprovar", t.projeto) ? "" : "disabled"} title="${pode("aprovar", t.projeto) ? "" : "Só o Renato aprova"}">Aprovar este commit (passkey)</button></div>`}
    <div class="reserva">🔒 <b>Publicar</b> não existe nesta tela. Aprovar o commit não publica nada; publicar continua com o Renato, fora do Estúdio, nesta fase.</div></div>`;
  if ($("apOk")) $("apOk").onclick = () => janela(`<h3>Aprovar commit</h3><p style="font-size:14px">Commit <code>${esc(e.commit)}</code> do ramo <code>${esc(e.ramo)}</code>.</p><div class="dep">Ambiente isolado: passkey simulada.</div><div class="acoes"><button class="bt v" id="pkOk">Assinar com a passkey</button><button class="bt c" id="pkNao">Cancelar</button></div>`) || ($("pkNao").onclick = fecharJanela, $("pkOk").onclick = async () => { fecharJanela(); await CL.enviar(U, "aprovar", { id: t.id, commit: e.commit, assinatura: "passkey-ok" }); atualizar(); });
}

/* ---------- simulação de 10 pessoas (só o Renato abre) ---------- */
const PESSOAS10 = Dados10.SEMENTE.usuarios.filter((x) => x.id !== "renato");
const PROJ = (u) => Dados10.SEMENTE.permissoes.find((p) => p.usuario === u && p.papel !== "dono").projeto;
let LOG = [];
VISTAS.simulacao = (c) => {
  c.innerHTML = sec(`<h1>Simulação · 10 pessoas ao mesmo tempo</h1><div class="sub">Cada quadro é uma tela separada, logada como uma pessoa diferente, no próprio projeto. Elas usam o mesmo servidor simulado ao mesmo tempo.</div>
    <div class="acoes" style="margin-bottom:12px"><button class="bt v" id="sRodar">Rodar o roteiro completo</button><button class="bt l" id="sAuto">Participantes automáticos: <b id="sAutoTxt">desligados</b></button><button class="bt l" id="sJ">Joana responde</button><button class="bt l" id="sA">Agentes trabalham</button><button class="bt l" id="sD">D3 revisa</button></div>
    <div class="grade g2" style="margin-bottom:12px"><div class="card"><h3>Verificação ao vivo</h3><div id="sAud" class="vazio">Lendo…</div></div><div class="card"><h3>Roteiro</h3><div class="roteiro" id="sLog">${esc(LOG.join("\n")) || "Aguardando."}</div></div></div>
    <div class="mosaico" id="mos">${PESSOAS10.map((p) => `<div class="q"><header><span class="pi" style="width:22px;height:22px;font-size:10px;background:${esc(Dados10.SEMENTE.projetos.find((x) => x.id === PROJ(p.id)).cor)}">${esc(p.sigla)}</span>${esc(p.nome)}<span class="selo" id="st-${p.id}">—</span></header><iframe id="if-${p.id}" title="${esc(p.nome)}" src="index.html?embutido=1&como=${p.id}&projeto=${PROJ(p.id)}"></iframe></div>`).join("")}</div>`);
  $("sRodar").onclick = rodarRoteiro;
  $("sAuto").onclick = () => { AUTO = !AUTO; $("sAutoTxt").textContent = AUTO ? "ligados" : "desligados"; };
  $("sJ").onclick = () => SRV.simular("joana").then(atualizar); $("sA").onclick = () => SRV.simular("agentes").then(atualizar); $("sD").onclick = () => SRV.simular("d3").then(atualizar);
  pintarSimulacao();
};
let AUTO = false;
setInterval(async () => { if (AUTO && U === "renato") { await SRV.simular("joana"); await SRV.simular("agentes"); await SRV.simular("d3"); } }, 2500);
async function pintarSimulacao() {
  if (!$("sAud")) return;
  const a = await SRV.auditoria();
  const ok = (c) => `<span class="selo ${c ? "ok" : "no"}">${c ? "ok" : "falhou"}</span>`;
  $("sAud").className = ""; $("sAud").innerHTML = `
    <div class="ver"><span>Pessoas conectadas</span><b>${a.conectados}</b></div>
    <div class="ver"><span>Demandas</span><b>${a.trabalhos}</b></div>
    <div class="ver"><span>Estados</span><small>${Object.entries(a.estados).map(([k, n]) => esc(F.ROTULO[k]) + ": " + n).join(" · ") || "—"}</small></div>
    <div class="ver"><span>Sem duplicidade (mesmo envio = 1 demanda)</span>${ok(a.duplicados === 0)}</div>
    <div class="ver"><span>Isolamento (ninguém fora do próprio projeto)</span>${ok(a.cruzados === 0 && a.mensagensCruzadas === 0)}</div>
    <div class="ver"><span>Uma sessão por agente</span>${ok(a.execucaoSimultanea === 0)}</div>
    <div class="ver"><span>Nada publicado</span>${ok(a.publicadas === 0)}</div>
    <div class="ver"><span>Histórico encadeado</span>${ok(a.cadeia.ok)}</div>
    <div class="ver"><span>Ações recebidas (chaves únicas)</span><b>${a.acoesProcessadas}</b></div>`;
  PESSOAS10.forEach((p) => { const el = $("st-" + p.id), w = $("if-" + p.id)?.contentWindow; try { const fila = JSON.parse(localStorage.getItem("sol_integrado_saida:" + p.id) || "[]").length; const caida = sessionStorage.getItem("sol_integrado_rede_caida:" + p.id) === "1"; if (el) { el.textContent = caida ? `sem internet · ${fila} guardada(s)` : fila ? `enviando ${fila}` : "online"; el.className = "selo " + (caida ? "no" : fila ? "ag" : "ok"); } } catch (_) {} });
}
setInterval(() => { if (V.vista === "simulacao") pintarSimulacao(); }, 1200);
function log(t) { LOG.push(new Date().toLocaleTimeString("pt-BR") + "  " + t); const el = $("sLog"); if (el) { el.textContent = LOG.join("\n"); el.scrollTop = 1e9; } }
const mandar = (u, cmd) => $("if-" + u)?.contentWindow.postMessage({ destino: "sol-integrado", ...cmd }, "*");
async function ate(cond, rotulo, max = 60000) { const t0 = Date.now(); for (;;) { const a = await SRV.auditoria(); if (cond(a)) return a; if (Date.now() - t0 > max) throw new Error("tempo esgotado: " + rotulo); await espera(400); } }
async function rodarRoteiro() {
  LOG = []; $("sRodar").disabled = true;
  try {
    const caem = ["func02", "func05", "func08"];
    log("1. Três pessoas ficam sem internet (" + caem.join(", ") + ").");
    caem.forEach((u) => mandar(u, { tipo: "rede", caida: true })); await espera(300);
    log("2. As 10 pessoas escrevem para a Joana ao mesmo tempo (uma com print).");
    PESSOAS10.forEach((p, i) => mandar(p.id, { tipo: "conversar", texto: TEXTOS[i], print: i === 0 })); await espera(1500);
    log("3. Recarrego as telas das três pessoas sem internet: as mensagens seguem guardadas.");
    caem.forEach((u) => { $("if-" + u).src = $("if-" + u).src; }); await espera(2500);
    log("4. A internet volta: o que estava guardado é enviado uma única vez.");
    caem.forEach((u) => mandar(u, { tipo: "rede", caida: false }));
    await ate(() => PESSOAS10.every((p) => JSON.parse(localStorage.getItem("sol_integrado_saida:" + p.id) || "[]").length === 0), "fila de saída vazia");
    await SRV.simular("joana"); log("5. A Joana responde a todas com uma proposta de demanda e protocolo.");
    await espera(1800);
    log("6. Cada pessoa transforma a proposta em demanda (duas clicam duas vezes: não duplica).");
    PESSOAS10.forEach((p, i) => mandar(p.id, { tipo: "demanda", duasVezes: i % 4 === 1 }));
    await ate((a) => a.trabalhos >= 10, "10 demandas");
    await SRV.simular("joana"); await SRV.simular("joana"); log("7. A Joana analisa: as 10 ficam prontas para a ordem.");
    await atualizar(); await ate((a) => (a.estados.pronta_para_ordem || 0) === 10, "10 prontas");
    log("8. O Renato emite as 10 ordens (passkey simulada); agentes em fila, uma sessão por vez.");
    for (const t of VIS.trabalhos.filter((x) => x.estado === "pronta_para_ordem")) { const ag = VIS.agentes.find((a) => a.id === "dev-b" && a.projetos.includes(t.projeto)) ? "dev-b" : "dev1-claude"; await CL.enviar(U, "emitirOrdem", { id: t.id, agente: ag, acionamentos: 2, assinatura: "passkey-ok" }); }
    for (let i = 0; i < 40; i++) { await SRV.simular("agentes"); await SRV.simular("d3"); const a = await SRV.auditoria(); if ((a.estados.aguardando_teste || 0) === 10) break; }
    log("9. Entregas revisadas pelo D3. Cada pessoa testa a própria; a Carla encontra um defeito e pede correção.");
    PESSOAS10.forEach((p) => mandar(p.id, { tipo: "testar", falhar: p.id === "func03" }));
    await ate((a) => (a.estados.testada || 0) === 9 && (a.estados.correcao_solicitada || 0) === 1, "9 testadas e 1 correção");
    await atualizar();
    log("10. O Renato prepara o ciclo 2 da correção e emite a nova ordem.");
    const tc = VIS.trabalhos.find((x) => x.estado === "correcao_solicitada");
    await CL.enviar(U, "prepararNovoCiclo", { id: tc.id }); await CL.enviar(U, "emitirOrdem", { id: tc.id, agente: "dev1-claude", acionamentos: 1, assinatura: "passkey-ok" });
    for (let i = 0; i < 10; i++) { await SRV.simular("agentes"); await SRV.simular("d3"); const a = await SRV.auditoria(); if ((a.estados.aguardando_teste || 0) === 1) break; }
    mandar("func03", { tipo: "testar", falhar: false });
    await ate((a) => (a.estados.testada || 0) === 10, "10 testadas");
    await atualizar();
    log("11. O Renato aprova os 10 commits (passkey simulada). Nada é publicado.");
    for (const t of VIS.trabalhos.filter((x) => x.estado === "testada")) { const e = t.entregas[t.entregas.length - 1]; await CL.enviar(U, "aprovar", { id: t.id, commit: e.commit, assinatura: "passkey-ok" }); }
    const fim = await ate((a) => a.aprovadas === 10, "10 aprovadas");
    log(`FIM: ${fim.aprovadas} aprovadas · duplicadas ${fim.duplicados} · fora do projeto ${fim.cruzados + fim.mensagensCruzadas} · publicadas ${fim.publicadas} · cadeia ${fim.cadeia.ok ? "íntegra" : "QUEBRADA"}.`);
    document.body.dataset.roteiro = "ok";
  } catch (e) { log("PAROU: " + e.message); document.body.dataset.roteiro = "falhou"; }
  $("sRodar").disabled = false; atualizar();
}
const TEXTOS = ["Joana, preciso de um lembrete de consulta 24 h antes. Ele deve permitir confirmar pelo link; não pode enviar para consulta cancelada.",
  "Preciso de alerta de estoque mínimo. Deve avisar por e-mail; não deve alertar produto inativo.",
  "Quero mostrar o prazo de entrega na cotação. Prazo em dias úteis; cotação sem CEP mostra aviso.",
  "Preciso exportar o espelho de ponto em PDF. Deve ter todos os dias do mês; assinatura no rodapé.",
  "Preciso de boletim por aluno. Notas por bimestre; média final destacada.",
  "Quero ordem de serviço com fotos do carro. Até 6 fotos por ordem; foto aparece no orçamento.",
  "Preciso de reserva do salão de festas. Não aceita duas reservas no mesmo dia; morador recebe confirmação.",
  "Quero pedido de encomenda de bolo. Escolher sabor e tamanho; sinal de 30% registrado.",
  "Preciso do controle de troca de óleo da frota. Alerta a cada 10 mil km; histórico por veículo.",
  "Quero venda de ingresso com lugar marcado. Mapa de lugares; lugar vendido fica bloqueado."];
/* comandos recebidos pela tela embutida (cada pessoa da simulação) */
window.addEventListener("message", async (ev) => {
  const m = ev.data; if (!m || m.destino !== "sol-integrado" || !EMBUTIDO || !U) return;
  if (m.tipo === "rede") { sessionStorage.setItem(chaveRede(), m.caida ? "1" : "0"); estadoRede(); if (!m.caida) CL.esvaziar(U).then(atualizar); }
  if (m.tipo === "conversar") {
    const pid = V.projeto; $("txt").value = m.texto; $("txt").oninput();
    if (m.print) { const cv = document.createElement("canvas"); cv.width = 320; cv.height = 200; const g = cv.getContext("2d"); g.fillStyle = "#eef2f8"; g.fillRect(0, 0, 320, 200); g.fillStyle = "#0a2a6b"; g.font = "bold 18px Segoe UI"; g.fillText("Print fictício da tela", 20, 100); const b = await new Promise((ok) => cv.toBlob(ok, "image/png")); await anexarArquivos(pid, [new File([b], "print.png", { type: "image/png" })], true); }
    await enviarMensagem(pid);
  }
  if (m.tipo === "demanda") {
    await atualizar(); const j = VIS.conversas.filter((x) => x.de === "joana" && x.sugestao).pop(); if (!j) return;
    const orig = VIS.conversas.find((x) => x.id === j.responde);
    const pedido_id = pedidoDe(U + "|" + j.id);
    const args = { projeto: V.projeto, pedido_id, ...j.sugestao, prioridade: "media", anexos: orig?.anexos || [] };
    await CL.enviar(U, "criarEEnviar", args); if (m.duasVezes) await CL.enviar(U, "criarEEnviar", args);
  }
  if (m.tipo === "testar") {
    await atualizar(); const t = VIS.trabalhos.find((x) => x.estado === "aguardando_teste"); if (!t) return;
    const e = t.entregas[t.entregas.length - 1];
    await CL.enviar(U, "registrarTeste", { id: t.id, commit: e.commit, itens: t.criterios.map((c, i) => ({ criterio: c, ok: !(m.falhar && i === 0), obs: m.falhar && i === 0 ? "não funcionou como descrito" : "" })) });
  }
  atualizar();
});

/* ---------- início ---------- */
(async () => {
  if (QS.get("novo") === "1" && !EMBUTIDO && TD4) await TD4.zerar();
  if (QS.get("novo") === "1" && !EMBUTIDO) { await SRV.reiniciar(); Object.keys(localStorage).filter((k) => k.startsWith("sol_integrado_")).forEach((k) => localStorage.removeItem(k)); Object.keys(sessionStorage).filter((k) => k.startsWith("sol_integrado_")).forEach((k) => sessionStorage.removeItem(k)); U = null; }
  if (QS.get("como") && !EMBUTIDO) U = QS.get("como");
  if (QS.get("vista") && U) { lerV(); V.vista = QS.get("vista"); if (QS.get("projeto")) V.projeto = QS.get("projeto"); if (QS.get("aba")) V.aba = QS.get("aba"); if (QS.get("trabalho")) V.trabalho = QS.get("trabalho"); guardaV(); }
  if (U) entrar(U); else telaLogin();
})();
