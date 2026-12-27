/* Mensagens à Joana que ainda não chegaram (D7, 22/12/2026; parecer do D5 701b154: I-1, I-2, I-3, T-12, T-14).
 *
 * O encaixe do D8 guarda e reenvia (fila "sol_joana:envios"). Ele tira da fila, sem deixar rastro, o que o servidor recusa, o que passa de
 * 24 h e o que Sair ou a sessão vencida apagam. Este módulo NÃO envia por conta própria nem escreve na fila: acompanha cada mensagem pela
 * chave dela e mostra, na conversa do projeto em que foi escrita, em que pé ela está:
 *   Enviando… | ✓ Entregue (só com protocolo) | Pendente (guardada; sai da caixa de texto) | Não enviada (recusada, vencida ou sem confirmação).
 *  - nada some sem aviso: a cópia do texto e dos nomes dos anexos fica em "sol_envios_v1:<pessoa>" até a entrega ser confirmada ou a
 *    pessoa editar/descartar. Sair avisa e, confirmado, apaga; a sessão vencida mantém, só para a mesma pessoa. Bytes de anexo, só na memória;
 *  - o projeto vem da mensagem guardada, nunca do que está aberto na tela;
 *  - entregue pelo reenvio: texto e anexos saem da caixa daquele projeto, então não vão de novo;
 *  - o que ficou pendente vai ANTES da mensagem seguinte do mesmo projeto;
 *  - saiu da fila sem notícia (outra aba, prazo): confere no histórico do servidor antes de dizer que não foi.
 * Desligar: tirar a linha deste script (a fila do D8 continua funcionando).
 */
(function () {
  "use strict";
  if (window.EstudioEnvios) return;
  const PREF = "sol_envios_v1:", FILA = "sol_joana:envios", VALIDADE_MS = 24 * 3600e3, ESPERA_MS = 1500, FOLGA_MS = 10e3;
  const g = (f, p) => { try { return f(); } catch (_) { return p; } }, $ = (id) => document.getElementById(id);
  const norm = (t) => String(t || "").trim().replace(/\s+/g, " ");
  const pessoa = () => g(() => pessoaJoana(), null), projeto = () => g(() => E.projeto.id, null);
  const ligado = () => g(() => !demo && SolCanalJoana.LIGADO && joanaAqui() && !!pessoa(), false);
  const aqui = (p) => ligado() && g(() => E.vista === "conversa" && E.projeto.id === p, false) && !!$("fio");
  // o componente de solicitações do D5 (SOL20-BOTAO-01, ainda não integrado) mostra as pendências e recusas da mesma fila nos cartões dele:
  // com ele na página, este módulo cuida só da entrega e da caixa, para a mesma mensagem não aparecer duas vezes
  const cartoesD5 = () => !!window.EstudioSolicitacao;
  const nomes = (r) => (r.anexos || []).map((a) => a.nome), semAnexos = (r) => !(r.anexos || []).length;
  const nova = (r) => bolha("cliente", r.texto, { anexos: (r.anexos || []).map(({ nome, tipo }) => ({ nome, tipo })) });   // o texto sai igual ao enviado; os anexos, em etiquetas, como no histórico
  const sessaoD8 = () => ({ token: sessao.access_token, func: FUNC, anon: CONFIG.anon });

  /* ---------- o que está guardado ---------- */
  let reserva = null;   // só se o aparelho recusar a gravação: vale enquanto a página estiver aberta
  const ler = () => reserva || g(() => JSON.parse(localStorage.getItem(PREF + pessoa()) || "{}"), {}) || {};
  function gravar(R) { try { if (Object.keys(R).length) localStorage.setItem(PREF + pessoa(), JSON.stringify(R)); else localStorage.removeItem(PREF + pessoa()); reserva = null; } catch (_) { reserva = R; } }
  const mudar = (chave, dados) => { const R = ler(); if (dados) R[chave] = { ...R[chave], ...dados }; else delete R[chave]; gravar(R); };
  const memoria = new Map();      // chave → File[] desta página
  const noAr = new Set();         // envios desta página em andamento: { proj, texto, b, antiga }
  const indo = new Set();         // chaves com reenvio pedido pela pessoa em andamento
  const conferindo = new Map();   // chave → tentativas de conferir no servidor

  const filaCrua = () => (g(() => JSON.parse(localStorage.getItem(FILA) || "[]"), []) || []).filter((x) => x && x.chave && x.pessoa === pessoa());
  const vale = (x) => Date.now() - Date.parse(x.em || 0) < VALIDADE_MS;
  const naFila = () => new Set(filaCrua().filter(vale).map((x) => x.chave));
  const doAr = (r) => [...noAr].find((x) => x.proj === r.projeto && x.texto === r.texto);
  /** copia a fila do D8 (só leitura) e percebe o que saiu dela sem notícia */
  function sincronizar() {
    if (!ligado()) return {};
    const R = ler(), fila = filaCrua(), dentro = naFila(); let mudou = false, sumiu = false;
    for (const x of fila) if (!R[x.chave] || (R[x.chave].estado !== "pendente" && dentro.has(x.chave))) {
      R[x.chave] = { chave: x.chave, projeto: x.projeto, texto: String(x.texto || ""), em: x.em, anexos: (x.anexos || []).map(({ nome, tipo }) => ({ nome, tipo })), estado: "pendente" }; mudou = true; }
    for (const r of Object.values(R)) {
      if (r.estado !== "pendente" || dentro.has(r.chave) || doAr(r)) continue;
      // a pessoa mandou o mesmo texto com outro anexo: o encaixe trocou a chave, é a mesma mensagem
      if (fila.some((x) => x.chave !== r.chave && dentro.has(x.chave) && x.projeto === r.projeto && x.texto === r.texto && Date.parse(x.em) >= Date.parse(r.em))) { delete R[r.chave]; mudou = true; } else sumiu = true;
    }
    if (mudou) gravar(R);
    if (sumiu) agendar();
    return R;
  }
  /** envio desta página que já terminou: tira a cópia que a fila deixou */
  function soltar(proj, texto) { const R = ler(), dentro = naFila(); for (const r of Object.values(R)) if (r.estado === "pendente" && r.projeto === proj && r.texto === texto && !dentro.has(r.chave)) delete R[r.chave]; gravar(R); }

  let relogio = null;
  function agendar(ms = ESPERA_MS) { if (!relogio) relogio = setTimeout(() => { relogio = null; conferir(); }, ms); }   // dá tempo ao aviso do encaixe e à outra aba
  async function conferir() {
    const quem = pessoa(), R = sincronizar(), dentro = naFila();
    for (const r of Object.values(R)) {
      if (r.estado !== "pendente" || dentro.has(r.chave) || doAr(r) || indo.has(r.chave) || conferindo.get(r.chave) === true) continue;
      if (cartoesD5()) { mudar(r.chave, null); continue; }
      const vez = Number(conferindo.get(r.chave)) || 0; conferindo.set(r.chave, true); desenhar();
      let prot; try { prot = await EstudioJoanaHistorico.procurar(r.projeto, r.texto, Date.parse(r.em) - FOLGA_MS, nomes(r)); } catch (_) { prot = undefined; }
      conferindo.delete(r.chave);
      if (pessoa() !== quem) return;
      const agora = ler()[r.chave]; if (!agora || agora.estado !== "pendente" || naFila().has(r.chave)) continue;
      if (prot === undefined) { conferindo.set(r.chave, vez + 1); setTimeout(() => agendar(0), Math.min(60e3, 5000 * 2 ** vez)); }   // sem resposta do servidor: continua em conferência
      else if (prot) entregar(agora, prot);
      else recusar(agora, vale(agora) ? "ela saiu da fila deste aparelho e não chegou à Joana" : "passaram 24 horas sem conexão e o reenvio parou");
    }
    desenhar();
  }

  /* ---------- resultados ---------- */
  const REGISTRO = (prot) => `Registrado para a Joana com o protocolo ${prot}. Ela responde por aqui; nada foi enviado ao Motor.`;
  /** tem protocolo: some da lista e da caixa; a bolha pendente vira a mensagem entregue, no mesmo lugar */
  function entregar(r, prot) {
    const arquivos = memoria.get(r.chave) || [], velha = bolhaDe(r.chave);
    mudar(r.chave, null); memoria.delete(r.chave); conferindo.delete(r.chave);
    // a 1ª mensagem depois de "+ Nova" saiu pelo reenvio: esta aba passa a estar nessa conversa, se o adaptador a deixou aberta
    g(() => { if (JSON.parse(localStorage.getItem(CONV_JOANA(pessoa(), r.projeto)) || "null")?.protocolo === prot) lembrarConversaDaAba(prot, r.projeto); });
    if (window.EstudioCaixa) EstudioCaixa.enviado(r.projeto, r.texto.trim(), arquivos);
    if (!aqui(r.projeto)) { velha && velha.remove(); return; }
    // o histórico pode já ter trazido esta mensagem (o servidor recebeu e a resposta se perdeu no caminho)
    const lida = [...$("fio").querySelectorAll(`:scope > .m.c[data-minha-id][data-protocolo="${CSS.escape(prot)}"]`)].find((x) => x.textoEnviado == null && norm(x.querySelector(".corpo").textContent) === norm(r.texto) && Date.parse(x.dataset.em || 0) >= Date.parse(r.em) - FOLGA_MS);
    let b = lida;
    if (b) velha && velha.remove();
    else { b = nova(r); b.textoEnviado = r.texto; b.dataset.protocolo = prot; b.dataset.em = r.em; if (velha) velha.replaceWith(b); }
    marcar(b, "entregue");
    const reg = bolha("motor", REGISTRO(prot), { cls: "registro-joana" }); b.after(reg);
  }
  function recusar(r, motivo) {
    if (cartoesD5()) return mudar(r.chave, null);
    mudar(r.chave, { ...r, estado: "recusada", motivo });
    const onde = r.projeto === projeto() ? "" : ` em ${g(() => E.projetos.find((p) => p.id === r.projeto).nome, r.projeto)}`;
    aviso(`Mensagem não enviada${onde}: “${(r.texto || nomes(r).join(", ")).slice(0, 80)}”. O texto está guardado na conversa, com a opção de enviar de novo.`, 12000);
  }
  const porque = (x) => Number(x.codigo) === 401 ? "a sessão venceu. Atualize a página e entre de novo; a mensagem continua aqui" : String(x.motivo || "o servidor recusou").trim();
  /** respostas do reenvio (evento do encaixe ou retomar pedido por esta tela); a mesma resposta duas vezes não muda nada */
  function processar(lista) {
    if (!ligado()) return;
    const dentro = naFila();
    for (const x of lista || []) {
      const r = x && ler()[x.chave]; if (!r) continue;
      if (x.ok && x.protocolo) entregar(r, x.protocolo);
      else if (!x.ok && !x.guardado && !x.precisa_anexar && Number(x.codigo) !== 410 && !dentro.has(x.chave)) recusar(r, porque(x));
    }
    desenhar();
  }

  /** retomar pedido por esta tela não gera o evento do encaixe: avisa do mesmo jeito, para todos os que o escutam (este módulo inclusive) */
  const avisar = (lista) => { if (lista && lista.length) window.dispatchEvent(new CustomEvent("sol-canal-joana:reenvio", { detail: lista })); };

  /* ---------- envio desta tela (chamado por mandarJoana) ---------- */
  const mesmos = (r, arquivos) => nomes(r).slice().sort().join("|") === arquivos.map((f) => f.name).sort().join("|");
  /** a mensagem que está na caixa é a que já está pendente? (toque repetido, ou o anexo pedido de novo) */
  function repetida(proj, texto, arquivos) {
    const r = Object.values(sincronizar()).find((r) => r.estado === "pendente" && r.projeto === proj && r.texto === texto && (mesmos(r, arquivos) || (arquivos.length && precisaAnexar(r)))); if (!r) return null;
    if (arquivos.length) memoria.set(r.chave, arquivos);
    if (window.EstudioCaixa) EstudioCaixa.enviado(proj, texto, arquivos);
    return enviarAgora(r.chave);
  }
  function comecou({ proj, texto, arquivos, b, antiga }) { const x = { proj, texto, arquivos, b, antiga, em: new Date().toISOString() }; b.dataset.em = x.em; noAr.add(x); marcar(b, "enviando"); desenhar(); return x; }
  /** o que ficou pendente neste projeto vai primeiro: a ordem escrita se mantém e a 1ª mensagem é a que abre a conversa */
  async function anteriores(proj) {
    const falta = () => { const dentro = naFila(); return Object.values(sincronizar()).some((r) => r.projeto === proj && dentro.has(r.chave) && !precisaAnexar(r)); };
    for (let vez = 0; vez < 3 && falta(); vez++) {   // a rede que acabou de voltar ainda falha: tenta de novo antes de deixar a nova passar na frente
      if (vez) await new Promise((ok) => setTimeout(ok, 500));
      conversaDaAba(proj); avisar(await SolCanalJoana.retomar({ projeto: proj, ...sessaoD8() }));
    }
  }
  function entregue(x, prot) {
    noAr.delete(x); const r = Object.values(ler()).find((r) => r.estado === "pendente" && r.projeto === x.proj && r.texto === x.texto && !naFila().has(r.chave));
    if (x.antiga) { mudar(x.antiga, null); memoria.delete(x.antiga); }
    soltar(x.proj, x.texto); if (r) { const v = bolhaDe(r.chave); v && v.remove(); }
    // saiu da conversa e voltou durante o envio: a bolha antiga não está mais na tela
    if (!x.b.isConnected && aqui(x.proj) && ![...$("fio").querySelectorAll(":scope > .m.c[data-minha-id]")].some((b) => b.dataset.protocolo === prot && norm(b.querySelector(".corpo").textContent) === norm(x.texto) && Date.parse(b.dataset.em || 0) >= Date.parse(x.em) - FOLGA_MS)) $("fio").appendChild(x.b);
    marcar(x.b, "entregue"); desenhar();
  }
  function falhou(x, r) {
    noAr.delete(x); x.b.remove();
    const R = sincronizar(), dentro = naFila(), meu = r.guardado && Object.values(R).filter((y) => dentro.has(y.chave) && y.projeto === x.proj && y.texto === x.texto && mesmos(y, x.arquivos)).sort((a, b) => Date.parse(b.em) - Date.parse(a.em))[0];
    if (meu) {   // está na fila de verdade: sai da caixa e fica pendente na conversa
      if (x.arquivos.length) memoria.set(meu.chave, x.arquivos);
      if (x.antiga) { mudar(x.antiga, null); memoria.delete(x.antiga); }
      if (window.EstudioCaixa) EstudioCaixa.enviado(x.proj, x.texto, x.arquivos);
      aviso("Sem conexão agora: a mensagem ficou pendente na conversa e será reenviada." + ((/ (?:O anexo|Os anexos) \(.*$/.exec(r.motivo || "") || [""])[0]), 6000);
    } else {
      soltar(x.proj, x.texto);
      const motivo = r.guardado ? "sem conexão, e este aparelho não conseguiu guardar a mensagem para reenviar" : porque(r);
      if (x.antiga && ler()[x.antiga]) mudar(x.antiga, { motivo });
      else if (!(window.EstudioCaixa && EstudioCaixa.contem(x.proj, x.texto, x.arquivos))) {   // a caixa já tem outra coisa: o texto fica na conversa
        const chave = "local-" + Date.now().toString(36) + Math.random().toString(36).slice(2, 8);
        mudar(chave, { chave, projeto: x.proj, texto: x.texto, em: x.em, anexos: x.arquivos.map((f) => ({ nome: f.name, tipo: f.type })), estado: "recusada", motivo }); if (x.arquivos.length) memoria.set(chave, x.arquivos);
      }
      aviso("Não enviado: " + motivo, 8000);
    }
    desenhar();
  }

  /* ---------- ações da pessoa ---------- */
  const precisaAnexar = (r) => !semAnexos(r) && (g(() => SolCanalJoana.pendentes(r.projeto).find((x) => x.chave === r.chave), null)?.precisa_anexar || !memoria.has(r.chave));
  async function enviarAgora(chave) {
    const r = ler()[chave]; if (!r || indo.has(chave)) return;
    indo.add(chave); desenhar();
    try {
      const arquivos = memoria.get(chave) || []; conversaDaAba(r.projeto);
      if (arquivos.length) {   // com os arquivos na mão: mesmo texto e mesmos bytes usam a MESMA chave no encaixe (não duplica)
        const x = await SolCanalJoana.enviar({ projeto: r.projeto, pessoa: pessoa(), texto: r.texto, arquivos, reenvio: r.estado === "pendente", ...sessaoD8() });
        if (!x.ok && x.guardado) { const outra = Object.values(sincronizar()).find((y) => y.estado === "pendente" && y.projeto === r.projeto && y.texto === r.texto); if (outra) memoria.set(outra.chave, arquivos); }
        processar([{ chave, ...x }]);
      } else avisar(await SolCanalJoana.retomar({ projeto: r.projeto, ...sessaoD8() }));
    } catch (_) { /* continua pendente */ } finally { indo.delete(chave); }
    if (ler()[chave]?.estado === "pendente" && naFila().has(chave)) aviso("Ainda sem conexão. A mensagem continua pendente.");
    desenhar();
  }
  function escolherArquivos(r, depois) {
    const i = document.createElement("input"); i.type = "file"; i.multiple = nomes(r).length > 1; i.className = "ee-arquivo"; i.hidden = true; document.body.appendChild(i);
    i.onchange = () => { const l = [...i.files]; i.remove(); if (l.length < nomes(r).length) return aviso(`Escolha todos os anexos: ${nomes(r).join(", ")}.`, 7000); memoria.set(r.chave, l); depois(); };
    i.oncancel = () => i.remove(); i.click();
  }
  function editar(r) {
    if (($("txt").value || "").trim() || E.pendentes.length) return aviso("A caixa já tem texto ou anexo. Envie ou apague antes de editar esta mensagem.", 6000);
    const arquivos = memoria.get(r.chave) || [];
    if (r.estado === "pendente") g(() => SolCanalJoana.descartar(r.chave));
    mudar(r.chave, null); memoria.delete(r.chave); EstudioCaixa.devolver(r.texto, arquivos); desenhar();
    if (!semAnexos(r) && !arquivos.length) aviso(`Anexe de novo: ${nomes(r).join(", ")}.`, 7000);
  }
  function agir(ev) {
    const bt = ev.target.closest && ev.target.closest("[data-ee]"), m = bt && bt.closest("[data-envio]"), r = m && ler()[m.dataset.envio]; if (!r) return;
    const a = bt.dataset.ee;
    if (a === "agora") enviarAgora(r.chave);
    else if (a === "anexar") escolherArquivos(r, () => (r.estado === "pendente" ? enviarAgora(r.chave) : deNovo(r)));
    else if (a === "denovo") deNovo(r);
    else if (a === "editar") editar(r);
    else if (a === "descartar") { if (bt.dataset.certeza) { if (r.estado === "pendente") g(() => SolCanalJoana.descartar(r.chave)); mudar(r.chave, null); memoria.delete(r.chave); desenhar(); } else { bt.dataset.certeza = "1"; bt.textContent = "Toque de novo para descartar"; setTimeout(() => { if (bt.isConnected) { delete bt.dataset.certeza; bt.textContent = "Descartar"; } }, 5000); } }
  }
  function deNovo(r) { if ($("btEnv").disabled) return aviso("Há um envio em andamento. Aguarde terminar."); mandarJoana({ t: r.texto, arquivos: memoria.get(r.chave) || [], proj: r.projeto, antiga: r.chave }); }

  /* ---------- na conversa ---------- */
  const bolhaDe = (chave) => { const f = $("fio"); return f && f.querySelector(`:scope > [data-envio="${CSS.escape(chave)}"]`); };
  const BOTAO = { agora: "Enviar agora", anexar: "Anexar de novo", denovo: "Enviar de novo", editar: "Editar", descartar: "Descartar" };
  /** estado da mensagem, fora do texto dela (Copiar e o registro não mudam) */
  function marcar(b, estado, texto, botoes = []) {
    const v = estado + "|" + (texto || "") + "|" + botoes; if (b.eeVersao === v && b.querySelector(":scope > .ee-estado")) return; b.eeVersao = v; b.dataset.entrega = estado;
    let s = b.querySelector(":scope > .ee-estado"); if (!s) { s = document.createElement("div"); s.className = "ee-estado"; b.appendChild(s); }
    s.textContent = ""; const t = document.createElement("span"); t.textContent = texto || { enviando: "Enviando…", entregue: "✓ Entregue" }[estado]; s.append(t);
    if (estado !== "entregue") s.setAttribute("role", "status"); else s.removeAttribute("role");
    for (const a of botoes) { const x = document.createElement("button"); x.type = "button"; x.dataset.ee = a; x.textContent = BOTAO[a]; s.append(x); }
  }
  function situacao(r) {
    if (r.estado === "recusada") return ["recusada", `Não enviada: ${String(r.motivo || "").replace(/[.\s]+$/, "")}.`, [semAnexos(r) || memoria.has(r.chave) ? "denovo" : "anexar", "editar", "descartar"]];
    if (indo.has(r.chave) || doAr(r)) return ["enviando"];
    if (!naFila().has(r.chave)) return ["conferindo", "Pendente: conferindo se chegou…"];
    if (precisaAnexar(r)) return memoria.has(r.chave) ? ["pendente", "Pendente: ainda não foi enviada.", ["agora", "editar"]] : ["pendente", `Pendente: falta anexar de novo ${nomes(r).join(", ")}.`, ["anexar", "editar", "descartar"]];
    return ["pendente", "Pendente: será enviada quando a conexão voltar.", ["agora", "editar"]];
  }
  function desenhar() {
    const f = $("fio"), p = projeto(); if (!f) return;
    const lista = aqui(p) && !cartoesD5() && g(() => E.ia, "") !== "iap" ? Object.values(sincronizar()).filter((r) => r.projeto === p && !(doAr(r) && doAr(r).b.isConnected) && ![...noAr].some((x) => x.antiga === r.chave)).sort((a, b) => Date.parse(a.em) - Date.parse(b.em)) : [];
    const ficam = new Set(lista.map((r) => r.chave)), R = ler(); let outra = false;
    for (const b of f.querySelectorAll(":scope > [data-envio]")) if (!ficam.has(b.dataset.envio)) { if (!R[b.dataset.envio] && b.dataset.entrega !== "recusada") outra = true; b.remove(); }
    for (const r of lista) {
      let b = bolhaDe(r.chave); if (!b) { b = nova(r); b.dataset.envio = r.chave; b.dataset.em = r.em; }
      marcar(b, ...situacao(r)); colocar(f, b);
    }
    faixa();
    if (outra && aqui(p)) g(() => EstudioJoanaHistorico.carregar());   // resolvida em outra aba: o histórico do servidor diz o que chegou
  }
  /** a faixa fixa do encaixe cobre os botões da caixa: sai da frente quando tudo o que ela pede já está pedido nesta conversa */
  function faixa() { const el = $("solJoanaReanexar"), l = el ? [...el.querySelectorAll("[data-chave]")] : [], sim = !!l.length && l.every((x) => bolhaDe(x.dataset.chave)); if (document.body.classList.contains("ee-sem-faixa") !== sim) document.body.classList.toggle("ee-sem-faixa", sim); }
  /** no lugar da hora em que foi escrita, sem mexer nas outras */
  function colocar(f, b) {
    const em = Date.parse(b.dataset.em), depois = [...f.querySelectorAll(":scope > .m.c[data-em]")].filter((x) => x !== b);
    const seguinte = depois.find((x) => Date.parse(x.dataset.em) > em), antes = depois.filter((x) => Date.parse(x.dataset.em) <= em).pop();
    const segue = (a, x) => !!(a.compareDocumentPosition(x) & Node.DOCUMENT_POSITION_FOLLOWING);
    if (seguinte ? !segue(b, seguinte) : false) return seguinte.before(b);
    if (antes && segue(b, antes)) { if (seguinte) seguinte.before(b); else f.appendChild(b); }
  }
  function aoMudar(muts) {
    if (muts.some((m) => m.target.id === "solJoanaReanexar" || [...m.addedNodes].some((n) => n.id === "solJoanaReanexar"))) faixa();
    if (!muts.some((m) => m.target.id === "fio" && (m.addedNodes.length || m.removedNodes.length)) || !ligado()) return;
    const f = $("fio"); if (!f) return;
    const novas = [...f.querySelectorAll(":scope > .m.c[data-protocolo]:not([data-envio])")].filter((b) => b.dataset.entrega !== "entregue");
    if (novas.length) { const m = $("msgs"), fim = m && m.scrollHeight - m.scrollTop - m.clientHeight < 80; novas.forEach((b) => marcar(b, "entregue")); if (fim) m.scrollTop = m.scrollHeight; }
    desenhar();
  }

  /* ---------- sair ---------- */
  let avisouEm = 0;
  function segurarSaida() {
    if (cartoesD5()) return false;   // ele avisa
    const n = Object.keys(sincronizar()).length; if (!n || Date.now() - avisouEm < 15000) return false;
    avisouEm = Date.now(); aviso(`${n === 1 ? "Há 1 mensagem à Joana que ainda não foi entregue" : `Há ${n} mensagens à Joana que ainda não foram entregues`}. Para sair mesmo assim, toque em Sair de novo: ao sair, ${n === 1 ? "ela é apagada" : "elas são apagadas"} deste aparelho.`, 12000); return true;
  }
  /** antes de o aparelho ser limpo: a sessão vencida leva a fila do D8 junto, a cópia daqui fica para a mesma pessoa */
  function sair(expirou) { if (!g(() => !demo && !!pessoa(), false)) return; if (expirou) sincronizar(); else { g(() => localStorage.removeItem(PREF + pessoa())); reserva = null; } memoria.clear(); }

  let ligada = false;
  function embrulhar() {
    const orig = window.desenharMsgs; if (ligada || typeof orig !== "function") return; ligada = true;
    window.desenharMsgs = function () { const r = orig.apply(this, arguments); g(desenhar); return r; };
    Object.assign(window.desenharMsgs, orig);
    const st = document.createElement("style");
    st.textContent = ".ee-estado{display:flex;flex-wrap:wrap;align-items:center;gap:6px 8px;margin-top:6px;font-size:12.5px;font-weight:600;line-height:1.35;white-space:normal}.m.c>.ee-estado{color:#cfe0ff}.m.c[data-entrega=entregue]>.ee-estado{text-align:right;font-weight:500}body.ee-sem-faixa #solJoanaReanexar{display:none!important}.m.c[data-entrega=enviando]{opacity:.82}"
      + "#fio .m.c[data-entrega=pendente],#fio .m.c[data-entrega=conferindo]{background:#fff7ed;color:#431407;border:1.5px dashed #c2410c}#fio .m.c[data-entrega=recusada]{background:#fef2f2;color:#450a0a;border:1.5px solid #b91c1c}"
      + "#fio .m.c:is([data-entrega=pendente],[data-entrega=conferindo])>:is(.q,.ee-estado){color:#9a3412}#fio .m.c[data-entrega=recusada]>:is(.q,.ee-estado){color:#991b1b}#fio .m.c:is([data-entrega=pendente],[data-entrega=conferindo],[data-entrega=recusada])>.cop{color:#475569}#fio .m.c:is([data-entrega=pendente],[data-entrega=conferindo],[data-entrega=recusada]) .chip{background:#fff;color:#334155;border:1px solid #cbd5e1}"
      + ".ee-estado>span{flex:1 1 100%}.ee-estado button{min-height:34px;padding:0 12px;border-radius:9px;border:1px solid currentColor;background:#fff;color:inherit;font:inherit;line-height:1;cursor:pointer}.ee-estado button:focus-visible{outline:3px solid #7fb0ff;outline-offset:2px}@media (pointer:coarse){.ee-estado button{min-height:44px;padding:0 16px;font-size:14px}}"
      + "#fio .ec-pendente{display:none!important}";   // a linha do D5 diria o mesmo duas vezes
    document.head.appendChild(st);
    document.addEventListener("click", agir);
    // "Descartar" da faixa do encaixe é decisão da pessoa: não vira "não enviada"
    document.addEventListener("click", (ev) => { const b = ev.target.closest && ev.target.closest("#solJoanaReanexar [data-descartar]"); if (b && ligado()) { mudar(b.dataset.descartar, null); setTimeout(desenhar, 0); } }, true);
    window.addEventListener("sol-canal-joana:reenvio", (ev) => processar(ev && ev.detail));
    window.addEventListener("online", () => { sincronizar(); if (Object.values(ler()).some((r) => r.estado === "pendente")) agendar(); });
    let t = null; window.addEventListener("storage", (ev) => { if (ev.key !== FILA && !(ev.key || "").startsWith(PREF)) return; clearTimeout(t); t = setTimeout(desenhar, ev.key === FILA ? ESPERA_MS : 100); });
    new MutationObserver(aoMudar).observe(document.body, { childList: true, subtree: true });
    desenhar();
  }
  if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", embrulhar); else embrulhar();
  window.EstudioEnvios = { VERSAO: "1.0.0", ligar: embrulhar, marcar, repetida, comecou, anteriores, entregue, falhou, segurarSaida, sair, lista: (p) => Object.values(sincronizar()).filter((r) => !p || r.projeto === p) };
})();
