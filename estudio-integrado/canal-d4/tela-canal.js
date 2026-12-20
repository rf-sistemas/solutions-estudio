/* D8 · Demanda nº 20 · integração do canal da Joana — a TELA do Estúdio com o canal verdadeiro do D4 (modo ?canal=d4).
 * Script clássico carregado ANTES de estudio-integrado.js; ele usa as funções e o estado de lá (V, VIS, U, CL, AX, $, esc…) só
 * quando é chamado. Sem ?canal=d4, nada daqui roda e a versão integrada é a mesma de antes.
 * O que muda na tela com o canal ligado:
 *  - conversa: o fio vem do banco v3 do D4 (protocolo DEM, situação, respostas da Joana, retornos do Maestro e da revisão em texto
 *    padronizado) + o que está na fila de saída do aparelho + o que foi recusado (nunca "enviado" sem protocolo);
 *  - aba "Joana · DEM": pedidos do projeto, situação, vínculo com a demanda (número AGD-…/TST-…) e pedido de correção;
 *  - anexos do D6 (sol.anexos-d6/1): imagem original, recorte, marcada, áudio e texto vão juntos, com SHA-256 conferido;
 *  - "Automático" = Joana; o Motor pago não existe neste caminho;
 *  - vista "Laboratório do canal": a equipe fictícia (Joana pelas ferramentas MCP do D4, Maestro e revisão pelo banco) e o
 *    percurso completo automático.
 */
(function (raiz) {
  "use strict";
  const QS = new URLSearchParams(location.search);
  const ativo = QS.get("canal") === "d4";
  if (!ativo) { raiz.TelaCanalD4 = { ativo: false }; return; }
  const PL = raiz.PessoasLaboratorio, CJ = raiz.CanalJoana;
  const ACOES = ["conversar", "ligarTrabalho", "pedirCorrecaoJoana"];
  const PREF = "d4:";
  const armazenamento = { getItem: (k) => localStorage.getItem(PREF + k), setItem: (k, v) => localStorage.setItem(PREF + k, v), removeItem: (k) => localStorage.removeItem(PREF + k) };
  let LIG = null, ligando = null, ST = { pedidos: [], eventos: {}, em: null }, ultimoST = "", sincronizando = false;
  const TIPO = { pedido: "PEDIDO", mensagem_solicitante: "VOCÊ", resposta_joana: "JOANA · COORDENAÇÃO", encaminhado: "JOANA · ENCAMINHOU AO MAESTRO", andamento: "EQUIPE · ANDAMENTO",
    entrega: "EQUIPE · ENTREGA", impedimento: "EQUIPE · IMPEDIMENTO", correcao_solicitada: "CORREÇÃO", revisao: "REVISÃO", aprovado: "REVISÃO · APROVADO" };
  const lerJ = (k, d) => { try { const v = armazenamento.getItem(k); return v == null ? d : JSON.parse(v); } catch (_) { return d; } };

  /* ---------- ligação (módulo ESM) ---------- */
  const SCRIPT = document.currentScript;
  const urlModulo = (f) => new URL(f, SCRIPT ? SCRIPT.src : location.href).href;
  function ligar() {
    if (ligando) return ligando;
    ligando = import(urlModulo("ligacao-canal.mjs"))
      .then((m) => m.ligar({ rede: () => online(), aoMudar: () => { if (VIS) { redesenhar(); seloENota(); } } }))
      .then((l) => (LIG = l))
      .catch((e) => (LIG = { estado: { banco: "erro", erro: String((e && e.message) || e), registro: [] }, pessoa: async () => null, equipe: () => null }));
    return ligando;
  }

  const guardaDe = (u) => ({ ler: (k) => lerJ("canal:" + u + ":" + k, null), pôr: (k, v) => (v === null ? armazenamento.removeItem("canal:" + u + ":" + k) : armazenamento.setItem("canal:" + u + ":" + k, JSON.stringify(v))) });
  const lerArquivo = async (sha) => { const r = await AX.ler(sha).catch(() => null); return r ? new Uint8Array(await r.blob.arrayBuffer()) : null; };
  let BASE = null;
  async function canal(u = U) {
    await ligar();
    if (!LIG || !u) return null;
    return LIG.pessoa(u, (VIS && VIS.eu && VIS.eu.nome) || u, { lerArquivo, outro: BASE, guarda: guardaDe(u) });
  }
  const estadoCanal = () => !LIG ? "indisponivel" : (LIG.estado.dono && online() && !["erro", "outra_aba"].includes(LIG.estado.banco)) ? "assincrono" : "indisponivel";

  /* ---------- servidor da fila: as 3 ações do canal vão ao D4; o resto ao núcleo, como antes ---------- */
  function servidor(base) {
    BASE = base;
    return { aplicar: async (u, k, acao, args) => {
      if (!ACOES.includes(acao)) return base.aplicar(u, k, acao, args);
      if (acao === "ligarTrabalho" && !args.trabalho && args.trabalhoId) {   // o número (AGD-…/TST-…) é o que o núcleo deu à demanda
        const v = await chamar(() => SRV.ler(u)), t = v.trabalhos.find((x) => x.id === args.trabalhoId);
        if (!t) return { ok: false, codigo: 404, motivo: "demanda não encontrada no Estúdio" };
        if (t.projeto !== args.projeto) return { ok: false, codigo: 409, motivo: "a demanda é de outro projeto" };
        args = { ...args, trabalho: t.protocolo };
      }
      const p = await canal(u);
      if (!p) { const e = new Error(LIG && LIG.estado.banco === "outra_aba" ? "o laboratório está aberto em outra aba" : "canal da Joana indisponível"); e.offline = true; throw e; }
      const r = await p.ponte.aplicar(u, k, acao, args);
      setTimeout(sincronizar, 50);
      return r;
    } };
  }

  /* ---------- sincronização com o banco do D4 ---------- */
  async function sincronizar() {
    if (!U || !VIS || sincronizando || !online()) return;
    const p = await canal(); if (!p) return;
    sincronizando = true;
    try {
      const l = await p.cliente.meusPedidos(); if (!l.ok) return;
      const novo = { pedidos: l.pedidos || [], eventos: { ...ST.eventos }, em: new Date().toISOString() };
      const alvo = novo.pedidos.filter((x) => x.projeto === V.projeto || V.vista !== "projeto");
      for (const x of alvo.slice(0, 12)) { const c = await p.cliente.acompanhar(x.protocolo); if (c.ok) novo.eventos[x.protocolo] = c.eventos; }
      ST = novo; armazenamento.setItem("canal_estado:" + U, JSON.stringify(ST));
      const j = JSON.stringify([ST.pedidos, ST.eventos]);
      if (j !== ultimoST) { ultimoST = j; redesenharCanal(); }
    } catch (_) { /* tenta no próximo ciclo */ } finally { sincronizando = false; }
  }
  function redesenharCanal() {
    if (V.vista === "projeto" && $("fio")) { desenharFio(); desenharCabecalho(); if (["joana", "demanda", "lista"].includes(V.aba)) desenharAba(); }
    else if (V.vista === "laboratorio" && $("labLista")) pintarLaboratorio();
    else if (V.vista === "demandas") montar();
    seloENota();
  }
  function seloENota() {
    const s = $("canalSelo"); if (s) s.outerHTML = seloCanal();
    const n = document.querySelector(".compor .aviso-ia"); if (n) n.textContent = notaCanal() + " O que você digita fica guardado neste aparelho, mesmo se a internet cair ou a página recarregar.";
  }
  setInterval(() => { if (U && VIS && ["projeto", "laboratorio", "demandas"].includes(V.vista)) sincronizar(); }, 2500);

  /* ---------- ganchos chamados por estudio-integrado.js ---------- */
  function prepararSemente() { PL.ampliarSemente(Dados10.SEMENTE); }
  function aoEntrar() { ST = lerJ("canal_estado:" + U, { pedidos: [], eventos: {} }); ultimoST = ""; ligar().then(() => { canal(); sincronizar(); }); carregarIntegridadeD6(); }
  function aoMudarFila(tipo, x) {
    if (tipo !== "resposta") return;
    // demanda criada a partir de uma conversa com protocolo DEM → o vínculo segue pela fila (sobrevive a queda e recarga)
    if (x.item.acao === "criarEEnviar" && x.item.args.dem && x.resposta && x.resposta.ok && x.resposta.id)
      CL.enfileirar(U, "ligarTrabalho", { projeto: x.item.args.projeto, trabalhoId: x.resposta.id, dem: x.item.args.dem });
    if (ACOES.includes(x.item.acao) && x.resposta && x.resposta.ok === false && x.item.acao === "conversar") {
      // recusa definitiva: o texto e os anexos voltam para o rascunho (nada some) e a bolha mostra "não enviada"
      const r = CL.lerRascunho(U, x.item.args.projeto);
      if (!r.texto && !(r.anexos || []).length) CL.guardarRascunho(U, x.item.args.projeto, { texto: x.item.args.texto || "", anexos: x.item.args.anexos || [] });
      if (V.vista === "projeto" && V.projeto === x.item.args.projeto && $("txt") && !$("txt").value) { $("txt").value = x.item.args.texto || ""; $("txt").oninput(); desenharPendentes(V.projeto); }
    }
    if (x.item.acao === "ligarTrabalho" && x.resposta && x.resposta.ok) aviso(`Demanda ${x.resposta.trabalho} ligada ao protocolo ${x.resposta.protocolo}.`);
  }
  const seloCanal = () => { const e = CJ.ESTADOS_CANAL[estadoCanal()]; return `<span class="canal" id="canalSelo"><span class="selo ${e.cor}">${esc(e.rotulo)}</span><span class="destino" title="O D4 escolhe o caminho (escolherCanal): Automático vai à Joana; o Motor pago não é chamado por esta conversa.">Automático → Joana</span></span>`; };
  const notaCanal = () => (CJ.ESTADOS_CANAL[estadoCanal()].nota + (LIG && LIG.estado.banco === "outra_aba" ? " (O laboratório está aberto em outra aba deste navegador: esta aba guarda e espera.)" : ""));

  /* ---------- o fio da conversa ---------- */
  function eventosDoProjeto(pid) {
    const out = [];
    for (const p of ST.pedidos.filter((x) => x.projeto === pid)) for (const e of ST.eventos[p.protocolo] || []) out.push({ ...e, protocolo: p.protocolo, situacao: p.situacao });
    return out.sort((a, b) => Date.parse(a.em) - Date.parse(b.em) || a.seq - b.seq);
  }
  function bolha({ minha, titulo, texto, anexos, em, rodape, extra, cls }) {
    const ax = (anexos || []).map((a) => `<span class="chip" data-ax="${esc(a.sha256)}" title="${esc(a.nome)} · SHA-256 ${esc(String(a.sha256).slice(0, 12))}…${a.origem ? " · " + esc(a.origem) : ""}">${String(a.tipo || "").startsWith("image/") ? `<img data-mini="${esc(a.sha256)}" alt="">` : ic("clipe")}<span>${esc(a.nome)}${a.duracao_s ? " · " + a.duracao_s + " s" : ""}</span></span>`).join("");
    return `<div class="m ${minha ? "c" : "s"} ${cls || ""}"><div class="q">${titulo} · ${hora(em)}</div>${esc(texto)}${ax ? `<div class="anx">${ax}</div>` : ""}${extra || ""}${rodape ? `<span class="sit">${rodape}</span>` : ""}</div>`;
  }
  function desenharFioCanal() {
    const fio = $("fio"); if (!fio) return;
    const pid = V.projeto, evs = eventosDoProjeto(pid);
    const naFila = CL.fila(U).filter((x) => ACOES.includes(x.acao) && x.args.projeto === pid && x.acao === "conversar");
    const recusadas = CL.respostas(U).filter((r) => r.acao === "conversar" && r.resposta && r.resposta.ok === false && Date.now() - Date.parse(r.em) < 10 * 60e3);
    const ultimaSit = {}; ST.pedidos.forEach((p) => (ultimaSit[p.protocolo] = p.situacao));
    const html = evs.map((e) => {
      const minha = e.autor === "solicitante";
      const sit = `<span class="protocolo">${esc(e.protocolo)}</span> · ${esc(CJ.ROTULO_SITUACAO_D4[ultimaSit[e.protocolo]] || "")}`;
      const extra = e.tipo === "resposta_joana" && pode("criar_demanda", pid) ? `<div class="sug"><b>Resposta da Joana</b> pelo canal (assíncrono). Se o pedido estiver claro, transforme em demanda: ela fica ligada a este protocolo.<div class="acoes" style="margin-top:6px"><button class="bt v" data-dem="${esc(e.protocolo)}">Transformar em demanda</button></div></div>` : "";
      const titulo = minha ? (e.tipo === "pedido" ? "VOCÊ · PEDIDO" : e.tipo === "correcao_solicitada" ? "VOCÊ · CORREÇÃO" : "VOCÊ") : (TIPO[e.tipo] || e.tipo.toUpperCase());
      return bolha({ minha, titulo, texto: e.texto || "", anexos: e.anexos, em: e.em, rodape: minha ? sit + " · recebida" : sit, extra, cls: "d4-" + e.tipo });
    }).join("") +
      recusadas.filter((r) => (r.resposta && CL.fila(U).every((f) => f.chave !== r.chave))).slice(-3).map((r) => bolha({ minha: true, titulo: "VOCÊ", texto: "(mensagem devolvida ao rascunho)", em: r.em, rodape: `${CJ.SITUACAO_MSG.recusada}: ${esc(r.resposta.motivo)} (${r.resposta.codigo})`, cls: "recusada" })).join("") +
      naFila.map((x) => bolha({ minha: true, titulo: "VOCÊ", texto: x.args.texto || x.args.d6?.pedido?.texto || "", anexos: x.args.anexos, em: x.criado_em, rodape: CJ.SITUACAO_MSG.na_fila + (x.tentativas ? ` · ${x.tentativas} tentativa(s)` : ""), cls: "nafila" })).join("");
    fio.innerHTML = html || `<div class="vazio">Escreva para a Joana o que este sistema precisa. A primeira mensagem vira um pedido com protocolo DEM; a Joana responde aqui, pelo canal (não é instantâneo). Prints, imagens marcadas e áudio vão juntos.</div>`;
    fio.querySelectorAll("[data-ax]").forEach((b) => (b.onclick = () => verAnexo(b.dataset.ax)));
    fio.querySelectorAll("[data-dem]").forEach((b) => (b.onclick = () => transformar(b.dataset.dem)));
    miniaturas(fio); $("msgs").scrollTop = 1e9;
  }
  function transformar(prot) {
    const evs = ST.eventos[prot] || [], ped = evs.find((e) => e.tipo === "pedido");
    const texto = (ped && ped.texto) || "";
    const frase = (texto.split(/(?<=[.?!])\s+/)[0] || texto).replace(/^(joana,?\s*)?(eu\s+)?(preciso|precisamos|queria|quero|gostaria)( de)?\s*/i, "");
    const anexos = evs.filter((e) => e.autor === "solicitante").flatMap((e) => e.anexos || []).map((a) => ({ sha256: a.sha256, nome: a.nome, tipo: a.tipo, tamanho: a.tamanho, print: false }));
    formDemanda({ titulo: (frase.charAt(0).toUpperCase() + frase.slice(1)).slice(0, 110), descricao: texto + "\n\nConversa com a Joana: protocolo " + prot + ".", criterios: [], anexos, de: "dem:" + prot, dem: prot });
  }

  /* ---------- aba "Joana · DEM" ---------- */
  function abaJoana(d) {
    const pid = V.projeto, ps = ST.pedidos.filter((x) => x.projeto === pid);
    const meus = VIS.trabalhos.filter((t) => t.projeto === pid && t.autor === U);
    const ligados = new Set(ps.map((p) => p.trabalho).filter(Boolean));
    d.innerHTML = `<div class="card"><h3>Pedidos à Joana neste projeto</h3>${ps.map((p) => `<div class="ver" style="flex-wrap:wrap"><span><span class="protocolo">${esc(p.protocolo)}</span> <small style="color:var(--cinza)">${hora(p.criado_em)}</small></span><span class="selo ${seloD4(p.situacao)}">${esc(CJ.ROTULO_SITUACAO_D4[p.situacao] || p.situacao)}</span>
        <div style="flex:1 1 100%;font-size:12.5px;color:var(--cinza)">${p.trabalho ? `Ligado à demanda <span class="protocolo">${esc(p.trabalho)}</span>` : "Sem demanda ligada"} · estado no Estúdio: ${esc(F.ROTULO[CJ.SITUACAO_D4[p.situacao]] || "—")}</div></div>`).join("") || `<div class="vazio">Nenhum pedido ainda. Escreva na conversa.</div>`}
      ${ps.length && meus.some((t) => !ligados.has(t.protocolo)) && ps.some((p) => !p.trabalho) ? `<div class="acoes" style="margin-top:10px"><select class="ia" id="jTrab">${meus.filter((t) => !ligados.has(t.protocolo)).map((t) => `<option value="${esc(t.protocolo)}">${esc(t.protocolo)} · ${esc(t.titulo)}</option>`).join("")}</select><button class="bt l" id="jLigar">Ligar ao pedido aberto</button></div>` : ""}</div>
      ${ps.map((p) => { const evs = ST.eventos[p.protocolo] || []; const entregou = evs.some((e) => e.tipo === "entrega");
        return `<div class="card" style="margin-top:12px"><h3>Linha do tempo · <span class="protocolo">${esc(p.protocolo)}</span></h3><div class="tl">${evs.slice().reverse().map((e) => `<div>${hora(e.em)} · <b>${esc(TIPO[e.tipo] || e.tipo)}</b>${e.por ? " (" + esc(e.por === "equipe" ? "equipe" : e.autor === "solicitante" ? "você" : e.por) + ")" : ""}: ${esc(String(e.texto || "").slice(0, 160))}</div>`).join("") || "<div>Sem eventos.</div>"}</div>
          ${p.situacao === "aprovado" ? `<div class="dep" style="margin-top:8px"><b>Aprovado pela revisão</b> é informação do D4. A aprovação do commit continua só do Renato (passkey), na aba Aprovação; nada é publicado.</div>` : ""}
          ${entregou && pode("pedir_correcao", pid) ? `<label class="campo" style="margin-top:10px">Pedir correção desta entrega<textarea data-corr="${esc(p.protocolo)}" placeholder="O que está errado e como deveria ficar">${esc(localStorage.getItem("d4:corr:" + U + ":" + p.protocolo) || "")}</textarea></label><div class="acoes" style="margin-top:6px"><button class="bt a" data-corrok="${esc(p.protocolo)}">Pedir correção à equipe</button></div>` : ""}</div>`; }).join("")}`;
    if ($("jLigar")) $("jLigar").onclick = async () => { await CL.enviar(U, "ligarTrabalho", { projeto: pid, trabalho: $("jTrab").value }); sincronizar(); };
    d.querySelectorAll("[data-corr]").forEach((t) => (t.oninput = () => localStorage.setItem("d4:corr:" + U + ":" + t.dataset.corr, t.value)));
    d.querySelectorAll("[data-corrok]").forEach((b) => (b.onclick = async () => {
      const prot = b.dataset.corrok, txt = d.querySelector(`[data-corr="${prot}"]`).value.trim();
      if (txt.length < 3) return aviso("Descreva a correção.");
      localStorage.removeItem("d4:corr:" + U + ":" + prot); b.disabled = true;
      await CL.enviar(U, "pedirCorrecaoJoana", { projeto: pid, protocolo: prot, texto: txt }); sincronizar();
    }));
  }
  const seloD4 = (s) => ({ entregue: "ok", aprovado: "ok", impedido: "no", correcao_solicitada: "ag", em_execucao: "az", em_revisao: "az", encaminhado: "az" })[s] || "";
  function cardTrabalho(t) {
    const p = ST.pedidos.find((x) => x.trabalho === t.protocolo);
    if (!p) return "";
    return `<div class="card" style="margin-top:12px"><h3>Canal da Joana (D4)</h3><div class="ver"><span>Protocolo</span><span class="protocolo">${esc(p.protocolo)}</span></div><div class="ver"><span>Situação no canal</span><span class="selo ${seloD4(p.situacao)}">${esc(CJ.ROTULO_SITUACAO_D4[p.situacao])}</span></div><div style="font-size:12.5px;color:var(--cinza)">Vínculo pelo número da demanda <b>${esc(t.protocolo)}</b> (mesmo projeto). Veja a aba “Joana · DEM”.</div></div>`;
  }
  const situacaoDoTrabalho = (t) => { const p = ST.pedidos.find((x) => x.trabalho === t.protocolo); return p ? CJ.SITUACAO_D4[p.situacao] : null; };

  /* ---------- anexos do D6 (sol.anexos-d6/1) ---------- */
  function carregarIntegridadeD6() {
    if (raiz.IntegridadeAnexosD6 || document.querySelector("script[data-integridade-d6]")) return;
    const s = document.createElement("script"); s.src = "../aprovacao-visual/anexos/integridade-anexos.js"; s.dataset.integridadeD6 = "1"; document.head.appendChild(s);
  }
  const anexosD6 = () => !!raiz.IntegridadeAnexosD6;
  async function aoPacoteD6(ev) {
    const I = raiz.IntegridadeAnexosD6, pacote = ev.detail, pid = V.projeto;
    if (!I || !U || !pid || !pode("conversar", pid)) return;
    const c = await I.conferirPacote(pacote);
    if (!c.ok) return aviso("Anexos do D6 alterados no caminho; nada foi enviado.", 6000);
    if (!pacote.completo) aviso(I.resumoAvisos(pacote), 8000);
    for (const parte of I.dividir(pacote)) {
      const metas = await I.entregarD8(AX, parte);                         // grava no aparelho e confere SHA-256 e tamanho (409 se não bater)
      const ped = I.paraPedidoD4(parte);
      ped.anexos = ped.anexos.map(({ dados, ...x }, i) => ({ ...x, mime: parte.anexos[i].tipo }));   // na fila vai sem os bytes
      CL.enfileirar(U, "conversar", { projeto: pid, texto: "", anexos: metas, d6: { pedido: ped } });
    }
    desenharFio(); await CL.esvaziar(U);
  }
  document.addEventListener("d6:anexos", aoPacoteD6);
  document.addEventListener("captura:anexos", aoPacoteD6);

  /* ---------- vista do laboratório (equipe fictícia + percurso completo) ---------- */
  let LOGL = [];
  const logL = (t) => { LOGL.push(new Date().toLocaleTimeString("pt-BR") + "  " + t); const el = $("labLog"); if (el) { el.textContent = LOGL.join("\n"); el.scrollTop = 1e9; } };
  function vista(c) {
    const est = LIG ? LIG.estado : { banco: "abrindo" };
    c.innerHTML = sec(`<h1>Laboratório do canal da Joana</h1><div class="sub">Canal verdadeiro do D4 (@be0b5be) em laboratório: banco v3 ${est.modo === "servidor" ? "no Postgres 16 descartável do servidor do laboratório" : "no PGlite deste navegador (descartável)"}, rota do D4 atrás do anfitrião autenticado do D8. A equipe é FICTÍCIA: a Joana usa as ferramentas MCP do D4; Maestro e revisão gravam as fases como o agente gravaria. Nenhum Motor, nenhuma despesa, nada publicado.</div>
      <div class="acoes" style="margin-bottom:12px"><button class="bt v" id="labPerc" ${["func01", "func02", "func03", "renato"].includes(U) ? "" : "disabled title='Entre como Ana, Bruno, Carla ou Renato (projeto teste)'"}>Percurso completo (projeto teste)</button><button class="bt l" id="labAtual">Atualizar</button><button class="bt c" id="labZerar">Zerar laboratório</button></div>
      <div class="grade g2" style="margin-bottom:12px"><div class="card"><h3>Situação</h3><div id="labSit" class="vazio">Lendo…</div></div><div class="card"><h3>Percurso</h3><div class="roteiro" id="labLog">${esc(LOGL.join("\n")) || "Aguardando."}</div></div></div>
      <div class="card"><h3>Pedidos no banco (visão da equipe)</h3><div id="labLista" class="vazio">Lendo…</div></div>
      <div class="card" style="margin-top:12px"><h3>Chamadas recebidas pela rota autenticada (anfitrião)</h3><div id="labReg" class="vazio">—</div></div>`);
    $("labPerc").onclick = percurso; $("labAtual").onclick = pintarLaboratorio;
    $("labZerar").onclick = () => janela(`<h3>Zerar o laboratório</h3><p style="font-size:14px">Apaga o banco do laboratório e os arquivos dele neste navegador, e a fila e os rascunhos do modo canal. Só dados fictícios.</p><div class="acoes"><button class="bt a" id="zOk">Zerar</button><button class="bt c" id="zNao">Cancelar</button></div>`) || ($("zNao").onclick = fecharJanela, $("zOk").onclick = () => { location.href = location.pathname + "?canal=d4&novo=1" + (QS.get("d6") ? "&d6=1" : ""); });
    pintarLaboratorio();
  }
  async function pintarLaboratorio() {
    await ligar(); const eq = LIG.equipe && LIG.equipe(); const est = LIG.estado;
    const ok = (c) => `<span class="selo ${c ? "ok" : "no"}">${c ? "ok" : "falhou"}</span>`;
    if (!eq) { if ($("labSit")) $("labSit").innerHTML = `<div class="dep">Banco do laboratório: ${esc(est.banco === "outra_aba" ? "aberto em outra aba deste navegador (feche-a ou use aquela)" : est.erro || est.banco)}</div>`; return; }
    try {
      await eq.caixa(0);
      const [lista, cad, motor] = await Promise.all([eq.listar(), eq.cadeia(), eq.pedidosMotor()]);
      if (!$("labSit")) return;
      $("labSit").className = ""; $("labSit").innerHTML = `<div class="ver"><span>Banco</span><b>${esc(est.modo === "servidor" ? "Postgres 16 (servidor do laboratório)" : "PGlite · " + est.banco)}</b></div>
        <div class="ver"><span>Contrato</span><code>${esc(CJ.CONTRATO.d4.contrato)} ${esc(CJ.CONTRATO.d4.versao)} · banco ${esc(CJ.CONTRATO.d4.banco)}</code></div>
        <div class="ver"><span>Pedidos (DEM)</span><b>${lista.length}</b></div><div class="ver"><span>Histórico encadeado (SHA-256)</span>${ok(cad.ok)}</div>
        <div class="ver"><span>Pedidos ao Motor pago</span>${motor === 0 ? `<span class="selo ok">0</span>` : `<span class="selo no">${motor}</span>`}</div>`;
      $("labLista").className = ""; $("labLista").innerHTML = lista.length ? `<table class="tab"><tr><th>Protocolo</th><th>Projeto</th><th>Quem</th><th>Situação</th><th>Demanda</th><th>Equipe (fictícia)</th></tr>${lista.map((p) => `<tr><td><span class="protocolo">${esc(p.protocolo)}</span></td><td>${esc(p.projeto)}</td><td>${esc(p.nome)}</td><td><span class="selo ${seloD4(p.situacao)}">${esc(CJ.ROTULO_SITUACAO_D4[p.situacao] || p.situacao)}</span></td><td>${p.trabalho ? `<span class="protocolo">${esc(p.trabalho)}</span>` : "—"}</td>
        <td class="labAcoes" style="white-space:normal"><button class="bt l" data-eq="responder" data-p="${esc(p.protocolo)}">Joana responde</button>${p.projeto === "teste" ? `<button class="bt l" data-eq="encaminhar" data-p="${esc(p.protocolo)}" ${p.tarefa ? "disabled" : ""}>Encaminhar</button><button class="bt l" data-eq="executar" data-p="${esc(p.protocolo)}" ${p.tarefa ? "" : "disabled"}>Executar</button><button class="bt l" data-eq="impedimento" data-p="${esc(p.protocolo)}" ${p.tarefa ? "" : "disabled"}>Impedimento</button><button class="bt l" data-eq="entregar" data-p="${esc(p.protocolo)}" ${p.tarefa ? "" : "disabled"}>Entregar</button><button class="bt l" data-eq="corrigir" data-p="${esc(p.protocolo)}" ${p.situacao === "entregue" ? "" : "disabled"}>Revisão: corrigir</button><button class="bt l" data-eq="aprovar" data-p="${esc(p.protocolo)}" ${p.situacao === "entregue" ? "" : "disabled"}>Revisão: aprova</button>` : `<small style="color:var(--cinza)"> encaminhar ao Maestro: só no projeto teste (regra do PTS na homologação)</small>`}</td></tr>`).join("")}</table>` : `<div class="vazio">Nenhum pedido ainda.</div>`;
      $("labLista").querySelectorAll("[data-eq]").forEach((b) => (b.onclick = async () => { b.disabled = true; try { await acaoEquipe(b.dataset.eq, b.dataset.p); } catch (e) { aviso(e.message, 6000); } pintarLaboratorio(); sincronizar(); }));
      const reg = (est.registro || []).slice(-14).reverse();
      $("labReg").className = ""; $("labReg").innerHTML = reg.length ? `<table class="tab"><tr><th>Quando</th><th>Pessoa (login)</th><th>Método</th><th>Caminho</th><th>Status</th></tr>${reg.map((r) => `<tr><td>${hora(r.em)}</td><td>${esc(PL.pessoaDoUuid(r.pessoa) || r.pessoa || "—")}</td><td>${esc(r.metodo)}</td><td><code>${esc(r.caminho)}</code></td><td><span class="selo ${r.status < 300 ? "ok" : r.status < 500 ? "ag" : "no"}">${r.status}</span></td></tr>`).join("")}</table>` : (est.modo === "servidor" ? "No servidor do laboratório o registro fica no console do servidor." : "—");
    } catch (e) { if ($("labSit")) $("labSit").innerHTML = `<div class="dep">${esc(e.message)}</div>`; }
  }
  async function acaoEquipe(acao, prot) {
    const eq = LIG.equipe();
    if (acao === "responder") return eq.responder(prot, "Recebido. Entendi o pedido e vou encaminhar ao Maestro; aviso por aqui a cada etapa.");
    if (acao === "encaminhar") { const ped = await eq.pedido(prot); const t = (ped.eventos || []).find((e) => e.tipo === "pedido"); return eq.encaminhar(prot, ("Pedido do Estúdio: " + String(t ? t.texto : prot)).slice(0, 190), "Ver a conversa do protocolo " + prot + "."); }
    if (acao === "executar") return eq.executar(prot);
    if (acao === "impedimento") return eq.impedimento(prot);
    if (acao === "entregar") return eq.entregar(prot);
    if (acao === "corrigir") return eq.revisar(prot, "CORRIGIR");
    if (acao === "aprovar") return eq.revisar(prot, "APROVADO");
  }
  async function esperar(cond, rot, max = 20000) { const t0 = Date.now(); for (;;) { await sincronizar(); if (cond()) return; if (Date.now() - t0 > max) throw new Error("tempo esgotado: " + rot); await new Promise((r) => setTimeout(r, 400)); } }
  async function percurso() {
    LOGL = []; const bt = $("labPerc"); if (bt) bt.disabled = true;
    const pid = "teste", eq = LIG.equipe(), dif = (antes) => ST.pedidos.find((p) => p.projeto === pid && !antes.has(p.protocolo));
    const sit = (prot) => (ST.pedidos.find((p) => p.protocolo === prot) || {}).situacao;
    try {
      await sincronizar(); const antes = new Set(ST.pedidos.map((p) => p.protocolo));
      // começa uma conversa nova no projeto teste (a guarda do D4 lembra a conversa aberta por pessoa e projeto)
      guardaDe(U).pôr(`joana_conversa:${U}:${pid}`, null);
      const cv = document.createElement("canvas"); cv.width = 360; cv.height = 200; const g = cv.getContext("2d");
      g.fillStyle = "#eef2f8"; g.fillRect(0, 0, 360, 200); g.fillStyle = "#0a2a6b"; g.font = "bold 18px Segoe UI, Arial"; g.fillText("Relatório semanal (fictício)", 18, 60); g.strokeStyle = "#e53935"; g.lineWidth = 4; g.beginPath(); g.ellipse(250, 130, 70, 32, 0, 0, 7); g.stroke();
      const meta = await AX.guardar(new File([await new Promise((ok) => cv.toBlob(ok, "image/png"))], "print-relatorio.png", { type: "image/png" }), true);
      logL("1. PEDIDO · " + nomeDe(U) + " escreve à Joana no projeto teste, com um print marcado (vai pela fila de saída).");
      CL.enfileirar(U, "conversar", { projeto: pid, texto: "Quero um relatório semanal de entregas do projeto de teste, com total por agente. O total deve ficar dentro do quadro (ver print).", anexos: [meta] });
      await CL.esvaziar(U); await esperar(() => dif(antes), "protocolo DEM");
      const prot = dif(antes).protocolo; logL(`   → protocolo ${prot} · ${CJ.ROTULO_SITUACAO_D4[sit(prot)]}`);
      logL("2. RECEBIMENTO · a Joana vê na caixa dela (estudio_caixa), abre o print (estudio_anexo) e responde (estudio_responder).");
      const cx = await eq.caixa(0); const ped = await eq.pedido(prot); const ax = (ped.eventos || []).flatMap((e) => e.anexos || []);
      if (ax[0]) await eq.anexo(prot, ax[0].sha256);
      await eq.responder(prot, "Recebido. Vou encaminhar ao Maestro: relatório semanal com total por agente, dentro do quadro.");
      await esperar(() => sit(prot) === "em_conversa", "resposta da Joana"); logL(`   → caixa com ${cx.itens.length} item(ns); ${ax.length} anexo(s) conferido(s) · ${CJ.ROTULO_SITUACAO_D4[sit(prot)]}`);
      logL("3. VÍNCULO · a resposta vira demanda do Estúdio e o número dela fica ligado ao protocolo (ligarTrabalho).");
      const ped2 = (ST.eventos[prot] || []).find((e) => e.tipo === "pedido");
      CL.enfileirar(U, "criarEEnviar", { projeto: pid, pedido_id: pedidoDe(U + "|dem:" + prot), titulo: "Relatório semanal de entregas", descricao: (ped2 ? ped2.texto : "") + "\n\nProtocolo " + prot + ".", criterios: ["Total por agente", "Total dentro do quadro"], prioridade: "media", anexos: [meta], dem: prot });
      await CL.esvaziar(U); await atualizar();
      await esperar(() => (ST.pedidos.find((p) => p.protocolo === prot) || {}).trabalho, "vínculo");
      logL(`   → demanda ${(ST.pedidos.find((p) => p.protocolo === prot)).trabalho} ligada a ${prot}`);
      logL("4. ACOMPANHAMENTO · a Joana encaminha ao Maestro (estudio_encaminhar); ordem EXECUTAR emitida; o agente começa.");
      await acaoEquipe("encaminhar", prot); await eq.executar(prot); await esperar(() => sit(prot) === "em_execucao", "em execução"); logL("   → " + CJ.ROTULO_SITUACAO_D4[sit(prot)]);
      logL("5. IMPEDIMENTO · o agente registra um impedimento; o solicitante lê texto padronizado.");
      await eq.impedimento(prot); await esperar(() => sit(prot) === "impedido", "impedido"); logL("   → " + CJ.ROTULO_SITUACAO_D4[sit(prot)]);
      logL("6. DEVOLUÇÃO · nova ordem, entrega formal (linha ENTREGA:).");
      await eq.entregar(prot); await esperar(() => sit(prot) === "entregue", "entregue"); logL("   → " + CJ.ROTULO_SITUACAO_D4[sit(prot)]);
      logL("7. REVISÃO · o D3 pede correção; o solicitante também pede, pela fila.");
      await eq.revisar(prot, "CORRIGIR"); await esperar(() => sit(prot) === "correcao_solicitada", "correção");
      CL.enfileirar(U, "pedirCorrecaoJoana", { projeto: pid, protocolo: prot, texto: "O total por agente está somando a semana anterior." }); await CL.esvaziar(U);
      logL("   → " + CJ.ROTULO_SITUACAO_D4[sit(prot)]);
      logL("8. NOVA ENTREGA e revisão aprovada.");
      await eq.entregar(prot); await esperar(() => sit(prot) === "entregue", "nova entrega");
      await eq.revisar(prot, "APROVADO"); await esperar(() => sit(prot) === "aprovado", "aprovado");
      const [cad, motor] = await Promise.all([eq.cadeia(), eq.pedidosMotor()]);
      logL(`FIM: ${prot} · ${CJ.ROTULO_SITUACAO_D4[sit(prot)]} (informação: a aprovação do commit continua com o Renato) · cadeia ${cad.ok ? "íntegra" : "QUEBRADA"} · pedidos ao Motor: ${motor}.`);
      document.body.dataset.percurso = "ok"; document.body.dataset.percursoProtocolo = prot;
    } catch (e) { logL("PAROU: " + e.message); document.body.dataset.percurso = "falhou"; }
    if (bt) bt.disabled = false; pintarLaboratorio();
  }
  async function zerar() {   // antes de ligar (?novo=1): apaga sem abrir, para esta aba ficar com o banco novo
    try { await (await import(urlModulo("ligacao-canal.mjs"))).zerarLaboratorio(); } catch (_) {}
    Object.keys(localStorage).filter((k) => k.startsWith(PREF)).forEach((k) => localStorage.removeItem(k));
  }
  function cardConfig() {
    const est = LIG ? LIG.estado : { banco: "abrindo" };
    return `<div class="card"><h3>Canal da Joana · D4 (${esc(CJ.CONTRATO.d4.commit)})</h3><div class="ver"><span>Contrato da tela</span><code>${esc(CJ.CONTRATO.versao)}</code></div><div class="ver"><span>Contrato do D4</span><code>${esc(CJ.CONTRATO.d4.contrato)} ${esc(CJ.CONTRATO.d4.versao)}</code></div><div class="ver"><span>Banco</span><code>${esc(CJ.CONTRATO.d4.banco)}</code></div>
      <div class="ver"><span>Adaptador nesta tela</span><span class="selo ok">verdadeiro (laboratório)</span></div><div class="ver"><span>Banco do laboratório</span><span class="selo">${esc(est.modo === "servidor" ? "Postgres 16" : "PGlite · " + est.banco)}</span></div>
      <div style="font-size:12.5px;color:var(--cinza);margin-top:8px">Estados do canal: ${Object.entries(CJ.ESTADOS_CANAL).filter(([k]) => k !== "simulado").map(([, x]) => esc(x.rotulo)).join(" · ")}. “Automático” vai à Joana; o Motor pago não é chamado.</div></div>`;
  }

  raiz.TelaCanalD4 = { ativo, armazenamento, prepararSemente, servidor, aoEntrar, aoMudarFila, desenharFio: desenharFioCanal, abaJoana, cardTrabalho, situacaoDoTrabalho,
    seloCanal, notaCanal, anexosD6, vista, zerar, cardConfig, sincronizar, estado: () => ({ LIG, ST }) };
})(typeof globalThis !== "undefined" ? globalThis : this);
