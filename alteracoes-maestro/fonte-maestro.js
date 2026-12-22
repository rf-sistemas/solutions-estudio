// Fonte REAL do Maestro (D7), DESLIGADA: só lê o que um adaptador (do D8) entregar em window.MAESTRO_ADAPTADOR.
//   adaptador = { ler(): Promise<ALTERACAO-MAESTRO/1>, enviar?(decisao DECISAO-MAESTRO/1): Promise }
// Contrato em CONTRATO-DADOS.md. Falha fechada: dado fora do formato, hash que não confere ou leitura velha não abrem decisão.
// Aqui não existe "publicar". A tela nunca marca uma decisão como feita: espera a próxima leitura trazer o registro do Maestro.
(function (raiz) {
  "use strict";
  const FORMATO = "ALTERACAO-MAESTRO/1", DECISAO = "DECISAO-MAESTRO/1", VALIDADE_MS = 10 * 60e3, MAX_HTML = 2e6;   // 10 min: mesma vigência do Maestro (DS-A6)
  const SHA40 = /^[0-9a-f]{40}$/, SHA64 = /^[0-9a-f]{64}$/, CODIGO = /^[A-Z0-9][A-Z0-9-]{2,60}$/;
  // situações do MAESTRO-CICLO/2 (D1) → o que a tela diz
  const CICLO = { pendente: "O Maestro ainda não começou.", em_execucao: "O Maestro está executando a alteração.", entregue_aguardando_auditoria: "Entregue. Falta a auditoria.",
    em_auditoria: "Em auditoria.", em_correcao: "O Maestro está corrigindo o que foi pedido.", aprovada_pelo_auditor: "A auditoria aprovou. Compare e decida.",
    aguardando_renato: "A auditoria aprovou. Compare e decida.", em_decisao: "O Maestro parou e pediu uma decisão da coordenação.", encerrada: "Demanda encerrada." };
  const Recusa = raiz.AlteracoesCore ? raiz.AlteracoesCore.Recusa : class extends Error {};
  const exigir = (ok, m) => { if (!ok) throw new Recusa(m); };
  const texto = (v, max = 300) => typeof v === "string" && v.trim().length > 0 && v.length <= max;
  const data = (v) => typeof v === "string" && Number.isFinite(Date.parse(v));
  async function sha256(t) { const h = new Uint8Array(await crypto.subtle.digest("SHA-256", new TextEncoder().encode(t))); return [...h].map((b) => b.toString(16).padStart(2, "0")).join(""); }

  async function validar(d) {
    exigir(d && typeof d === "object", "leitura vazia");
    exigir(d.formato === FORMATO, "formato desconhecido");
    exigir(d.origem === "maestro", "a origem não é o Maestro");
    exigir(data(d.lido_em), "leitura sem data");
    exigir(CODIGO.test(d.demanda?.codigo ?? "") && texto(d.demanda.titulo) && texto(d.demanda.tela), "demanda incompleta");
    exigir(Object.hasOwn(CICLO, d.ciclo?.situacao ?? ""), "situação do ciclo desconhecida");
    exigir(Array.isArray(d.propostas) && Array.isArray(d.pedido) && Array.isArray(d.historico), "listas ausentes");
    const versao = async (v, nome) => {
      exigir(SHA40.test(v?.commit ?? ""), nome + ": commit inválido");
      exigir(texto(v.html, MAX_HTML) && Number.isInteger(v.largura) && v.largura >= 320 && v.largura <= 2560, nome + ": tela ausente ou largura inválida");
      exigir(SHA64.test(v.sha256 ?? "") && v.sha256 === await sha256(v.html), nome + ": o conteúdo não confere com o SHA-256");
    };
    if (d.propostas.length) await versao(d.anterior, "versão anterior");
    for (const [i, p] of d.propostas.entries()) {
      exigir(p?.n === i + 1, "propostas fora de ordem");
      await versao(p, "proposta " + p.n);
      exigir(p.largura === d.anterior.largura, `proposta ${p.n}: largura diferente da versão anterior`);
    }
    for (const x of d.pedido) exigir(texto(x?.seletor) && texto(x.nome) && Object.hasOwn(raiz.AlteracoesMedida.PROPS, x.propriedade ?? ""), "item do pedido inválido");
    for (const h of d.historico) exigir(data(h?.em) && texto(h.quem, 80) && texto(h.texto, 2000), "histórico inválido");
    if (d.parecer) exigir(["APROVADO", "CORRIGIR"].includes(d.parecer.resultado) && SHA40.test(d.parecer.commit ?? "") && texto(d.parecer.ordem) && data(d.parecer.em), "parecer inválido");
    const registro = (r, tipos, nome) => { if (r) exigir(tipos.includes(r.resultado) && SHA40.test(r.commit ?? "") && texto(r.por, 80) && data(r.em) && r.prova?.tipo === "pts_decisao" && texto(String(r.prova.id ?? "")), nome + " sem prova válida"); };
    registro(d.decisao, ["aprovada", "rejeitada"], "decisão"); registro(d.autorizacao, ["autorizada"], "autorização");
    return d;
  }

  // Traduz a leitura para a mesma forma de AlteracoesCore.situacao(). Parecer, decisão e autorização só contam no commit da última proposta.
  function situacao(d, { agora = Date.now(), podeEnviar = false, enviada = false, falha = null } = {}) {
    const p = d.propostas[d.propostas.length - 1], c = d.ciclo.situacao, doCommit = (r) => r && r.commit === p.commit ? r : null;
    const parecer = doCommit(d.parecer), decisao = doCommit(d.decisao), aut = doCommit(d.autorizacao), nasc = agora - Date.parse(d.lido_em);
    const velha = nasc > VALIDADE_MS || nasc < -60e3;
    const pronta = ["aprovada_pelo_auditor", "aguardando_renato", "encerrada"].includes(c);
    const auditoria = parecer?.resultado === "CORRIGIR" ? "com_ressalvas" : parecer?.resultado === "APROVADO" && pronta ? "favoravel" : c === "em_auditoria" ? "em_auditoria" : "aguardando";
    const depois = (r, base) => !!r && !!base && Date.parse(r.em) >= Date.parse(base.em);   // decisão anterior ao parecer não vale
    const aprovada = auditoria === "favoravel" && decisao?.resultado === "aprovada" && depois(decisao, parecer);
    const rejeitada = decisao?.resultado === "rejeitada" && (!parecer || depois(decisao, parecer));
    const autorizada = aprovada && depois(aut, decisao);
    const parada = falha || (velha ? "A leitura tem mais de 10 minutos. Atualize antes de decidir." : enviada ? "Decisão enviada. Aguardando o registro do Maestro." : !podeEnviar ? "Somente leitura: o registro de decisões ainda não está ligado." : null);
    const livre = !parada && !rejeitada;
    return { sha: p.sha256, auditoria, aprovada, autorizada, publicada: false, ajusteAberto: rejeitada ? { texto: "registrado no Maestro" } : null,
      podeAprovar: livre && auditoria === "favoravel" && !aprovada && c !== "encerrada",
      podeAjustar: livre && !!parecer && !aprovada && c !== "encerrada",
      podeAutorizar: livre && aprovada && !autorizada, podePublicar: false,
      aviso: rejeitada ? "Ajuste pedido. O Maestro vai refazer a proposta." : aprovada ? (autorizada ? "Aprovada e autorizada." : "Aprovada. Nada foi publicado ainda.") : CICLO[c],
      trava: parada || (auditoria !== "favoravel" ? "Falta a auditoria favorável." : !aprovada ? "Falta a sua aprovação." : !autorizada ? "Falta a sua autorização para publicar." : "A publicação não é feita por esta tela.") };
  }

  // Tela entregue pelo Maestro: sem scripts (sandbox), sem rede (CSP) e sem clique.
  const CSP = `<meta http-equiv="Content-Security-Policy" content="default-src 'none'; style-src 'unsafe-inline'; img-src data:; font-src data:">`;
  const quadro = (v) => { const f = document.createElement("iframe"); f.setAttribute("sandbox", "allow-same-origin"); f.tabIndex = -1; f.title = "Tela entregue pelo Maestro"; f.style.width = v.largura + "px"; f.srcdoc = "<!DOCTYPE html>" + CSP + v.html.replace(/^\s*<!doctype[^>]*>/i, ""); return f; };

  function FonteMaestro(adaptador) {
    const M = raiz.AlteracoesMedida, $ = (id) => document.getElementById(id), hora = new Intl.DateTimeFormat("pt-BR", { hour: "2-digit", minute: "2-digit" });
    let d = null, falha = null, enviada = null, t = null, quadros = new Map(), vez = 0;
    const versao = (q) => q === "antes" ? d.anterior : d.propostas.find((p) => p.n === q);

    async function carregar() {
      const minha = ++vez;
      if (!adaptador || typeof adaptador.ler !== "function") { falha = "A ligação com o Maestro ainda não foi feita."; return; }
      try {
        const novo = await validar(structuredClone(await adaptador.ler())), qs = new Map();
        if (novo.propostas.length) for (const v of [novo.anterior, ...novo.propostas]) if (!qs.has(v.sha256)) qs.set(v.sha256, await medirVersao(v));
        if (minha !== vez) return;
        if (enviada && JSON.stringify([novo.decisao, novo.autorizacao, novo.ciclo, novo.propostas.length]) !== enviada) enviada = null;
        d = novo; quadros = qs; falha = null;
      } catch (x) { if (minha === vez) falha = x instanceof Recusa ? `Leitura recusada: ${x.message}.` : "Não consegui ler o Maestro. Tente atualizar."; }
    }
    // Carrega cada tela uma vez fora da vista e guarda as medidas de todos os elementos.
    async function medirVersao(v) {
      const f = quadro(v); f.style.cssText += ";position:absolute;left:-9999px;top:0;height:900px"; f.setAttribute("aria-hidden", "true");
      await new Promise((ok) => { f.onload = ok; document.body.appendChild(f); });
      const doc = f.contentDocument, w = f.contentWindow, els = [...doc.body.querySelectorAll("*")].filter((x) => !/^(STYLE|SCRIPT|META|LINK|TITLE|TEMPLATE)$/.test(x.tagName)).slice(0, 3000);
      const medidas = els.map((x) => { const s = w.getComputedStyle(x), r = x.getBoundingClientRect(), props = {}; for (const p in M.PROPS) props[p] = M.hex(s[p]);
        return { tag: x.tagName, folha: !x.children.length, proprio: [...x.childNodes].filter((n) => n.nodeType === 3).map((n) => n.data.trim()).join(" ").trim(), nome: (x.getAttribute("aria-label") || x.id || x.textContent.trim().slice(0, 40) || x.tagName.toLowerCase()), props, r: { x: r.left, y: r.top + w.scrollY, w: r.width, h: r.height } }; });
      const alvos = new Map(), altura = Math.min(4000, Math.max(120, Math.ceil(Math.max(0, ...medidas.map((m) => m.r.y + m.r.h)) + 20)));
      const indice = (sel) => { if (!alvos.has(sel)) { let a = []; try { a = [...doc.querySelectorAll(sel)]; } catch (_) { /* seletor inválido: tratado como não encontrado */ } alvos.set(sel, a.length === 1 ? els.indexOf(a[0]) : -1); } return alvos.get(sel); };
      return { medidas, indice, altura };
    }
    function comparar(n) {
      const a = quadros.get(d.anterior.sha256), b = quadros.get(versao(n).sha256), mudou = [], realces = [], igual = a.medidas.length === b.medidas.length && a.medidas.every((x, i) => x.tag === b.medidas[i].tag);
      const usados = new Set(), C = raiz.AlteracoesCore;
      const linha = (el, prop, x, y, pedida) => mudou.push({ el, nome: M.PROPS[prop], antes: x.props[prop], depois: y.props[prop], pedida, falta: x.props[prop] === y.props[prop],
        contraste: prop === "backgroundColor" && [x.props.backgroundColor, x.props.color, y.props.backgroundColor, y.props.color].every(M.ehHex) ? [C.contraste(x.props.backgroundColor, x.props.color), C.contraste(y.props.backgroundColor, y.props.color)] : null });
      for (const p of d.pedido) {
        const i = a.indice(p.seletor), j = b.indice(p.seletor);
        if (i < 0 || j < 0) { mudou.push({ el: p.nome, nome: M.PROPS[p.propriedade], antes: i < 0 ? "não encontrado" : a.medidas[i].props[p.propriedade], depois: j < 0 ? "não encontrado" : b.medidas[j].props[p.propriedade], pedida: true, falta: true }); continue; }
        linha(p.nome, p.propriedade, a.medidas[i], b.medidas[j], true); usados.add(j + p.propriedade);
        if (!realces.some((r) => r.j === j)) realces.push({ i, j });
      }
      let lugar = 0;
      if (igual) a.medidas.forEach((x, k) => {
        const y = b.medidas[k];
        if (Math.abs(x.r.y - y.r.y) >= 1 || Math.abs(x.r.x - y.r.x) >= 1) lugar++;
        for (const p in M.PROPS) if (x.props[p] !== y.props[p] && !usados.has(k + p) && (x.folha || !/^(height|width)$/.test(p))) { linha(y.nome, p, x, y, false); if (!realces.some((r) => r.j === k)) realces.push({ i: k, j: k }); }
        if (x.proprio !== y.proprio) { mudou.push({ el: y.nome, nome: "Texto", antes: x.proprio || "vazio", depois: y.proprio || "vazio", pedida: false }); if (!realces.some((r) => r.j === k)) realces.push({ i: k, j: k }); }
      });
      else mudou.push({ el: "Tela", nome: "Elementos na tela", antes: String(a.medidas.length), depois: String(b.medidas.length), pedida: false });
      return { mudou, realces, total: b.medidas.length, efeito: !igual ? "A estrutura da tela mudou: confira também a olho." : lugar ? `${lugar} elementos mudaram de lugar.` : "Nada mudou de lugar." };
    }
    function desenhar(alvo, qual) {
      const v = versao(qual), q = quadros.get(v.sha256), n = qual === "antes" ? Math.max(...d.propostas.map((p) => p.n)) : qual;
      alvo.className = "tela real"; alvo.textContent = "";
      const f = quadro(v); f.style.height = q.altura + "px"; alvo.appendChild(f);
      const esc = Math.min(1, (alvo.clientWidth || v.largura) / v.largura); f.style.transform = `scale(${esc})`; alvo.style.height = Math.round(q.altura * esc) + 2 + "px";
      comparar(n).realces.forEach(({ i, j }, k) => {
        const m = q.medidas[qual === "antes" ? i : j], x = document.createElement("div"); x.className = "realce" + ((m.r.x + m.r.w) * esc + 80 > alvo.clientWidth ? " esq" : "");
        if (!k) x.dataset.foco = "";
        x.style.cssText = `left:${m.r.x * esc}px;top:${m.r.y * esc}px;width:${m.r.w * esc}px;height:${m.r.h * esc}px`;
        x.innerHTML = `<span class="dq aro"></span><span class="dq cota"><b>${Math.round(m.r.h)} px</b></span>${M.ehHex(m.props.backgroundColor) ? `<span class="dq cor">${m.props.backgroundColor}</span>` : ""}`;
        alvo.appendChild(x);
      });
    }
    async function enviar(tipo, sha, extra = {}) {
      const s = estado(), p = d.propostas[d.propostas.length - 1];
      exigir(sha === p.sha256, "A proposta mudou. Confira a versão nova antes de decidir.");
      exigir({ aprovar: s.podeAprovar, pedir_ajuste: s.podeAjustar, autorizar_publicacao: s.podeAutorizar }[tipo], s.trava);
      const marca = JSON.stringify([d.decisao, d.autorizacao, d.ciclo, d.propostas.length]); enviada = marca;   // trava o segundo toque
      try { await adaptador.enviar({ formato: DECISAO, tipo, codigo: d.demanda.codigo, proposta: p.n, commit: p.commit, sha256: p.sha256, chave: crypto.randomUUID(), ...extra }); }
      catch (_) { enviada = null; await carregar(); throw new Recusa("O envio não foi confirmado. Confira a situação antes de tentar de novo."); }
    }
    const estado = () => situacao(d, { podeEnviar: typeof adaptador?.enviar === "function", enviada: !!enviada, falha });
    return {
      tipo: "maestro", get selo() { return d ? "Dados do Maestro" : "Maestro não ligado"; }, chave: "sol_alteracoes_maestro_real_v1",
      get codigo() { return d ? d.demanda.codigo : "Sem demanda"; }, get titulo() { return d ? d.demanda.titulo : "Alterações do Maestro"; }, get local() { return d ? d.demanda.tela : "sem leitura"; },
      abrir: carregar, guardar: () => null,   // nada do Maestro fica guardado no navegador
      get propostas() { return d ? d.propostas.map((p) => ({ n: p.n, sha: p.sha256 })) : []; },
      get motivoVazio() { return falha || CICLO[d.ciclo.situacao]; },
      situacao: estado, historico: () => d.historico, desenhar, medir: comparar,
      acoes: {
        aprovar: ({ sha }) => enviar("aprovar", sha),
        pedirAjuste: ({ sha, texto: tx, valores }) => { tx = String(tx || "").trim(); exigir(tx.length >= 3, "Diga o que precisa mudar."); return enviar("pedir_ajuste", sha, { texto: tx.slice(0, 2000), valores }); },
        autorizar: ({ sha, confirmado }) => { exigir(confirmado === true, "Marque a confirmação para autorizar."); return enviar("autorizar_publicacao", sha); },
        publicar: () => { throw new Recusa("A publicação não é feita por esta tela."); },
      },
      painel: `<div class="leitura"><span id="lido"></span><button type="button" class="bt l" id="btAtualizar">Atualizar</button></div>`,
      atualizarPainel() { $("lido").textContent = "Lido às " + hora.format(new Date(d.lido_em)); },
      ligar(tela) { t = tela; $("btAtualizar").onclick = async () => { await carregar(); t.irParaUltima(); t.desenhar(); }; },
    };
  }
  Object.assign(FonteMaestro, { validar, situacao, FORMATO, DECISAO });
  raiz.FonteMaestro = FonteMaestro;
})(typeof globalThis !== "undefined" ? globalThis : this);
