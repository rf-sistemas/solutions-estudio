/* EstudioEntregas 1.0.0 (D7, 26/12/2026, TSK-20261226-VM2QF1) — prévia, código e arquivos das entregas dos desenvolvedores.
   Antes: as abas liam sempre projetos.repo/index.html. O projeto "teste" aponta para o solutions-tests, que não tem index.html, e as
   entregas dele ficam no solutions-estudio: daí o "GitHub 404". Agora cada entrega é aberta no repositório, ramo e commit que o agente
   registrou na conclusão da ordem. Quem resolve é a função estudio-painel (entrega.ts); esta tela só manda projeto e ordem.
   1.0.1 (D4, 30/12, testes do Renato: prévia do editor de vídeo): a página é aberta num quadro isolado, que não tem de onde buscar os arquivos dela.
   Agora o CSS, o JavaScript e as imagens que fazem parte da MESMA entrega (mesmo commit, pela mesma leitura "entrega_arquivo") entram dentro
   da página. O quadro continua isolado (só allow-scripts). Se a página tem regra de segurança (CSP) própria, ela é mantida e recebe só a soma
   SHA-256 de cada arquivo embutido. Endereço de fora não é buscado, e o que não é da entrega é avisado na tela.
   Só leitura: não aprova, não publica, não grava nada. Sem este arquivo (ou com a função antiga) o Estúdio fica como era. */
(function () {
  "use strict";
  const INTERNOS = ["sol", "teste", "iap"], ABAS = ["previa", "codigo", "arquivos"], VALIDADE = 60000, LINHAS = 8000;
  const NOMES = { "dev1-claude": "D1", "dev2-claude": "D2", "desenvolvedor-3": "D3" };
  const listas = new Map(), abertas = new Map(), escolha = new Map(), pagina = new Map(), arquivoAtual = new Map();
  let vez = 0, semServidor = false;
  const el = (id) => document.getElementById(id);
  const quem = (a) => NOMES[a] || (/^dev(\d)-/.exec(a || "") ? "D" + /^dev(\d)-/.exec(a)[1] : a || "—");
  const curto = (c) => c.slice(0, 7);
  const vale = (aba) => !semServidor && !demo && E.projeto && INTERNOS.includes(E.projeto.id) && ABAS.includes(aba);
  const motorOcupado = () => !!E.pedido && E.pedido.etapa >= 2 && E.pedido.etapa <= 4;   // há prévia ou trabalho do Motor: ele continua sendo o padrão

  const st = document.createElement("style");
  st.textContent = `#entBar{display:flex;flex-wrap:wrap;gap:8px;align-items:center;padding:8px 12px;background:#fff;border-bottom:1px solid var(--borda);font-size:13px}
    #entBar label{font-weight:700;color:var(--marinho)}#entBar select{flex:1;min-width:0;max-width:none;margin:0;min-height:40px}
    body.d6-ativo #entBar,body.cap-ativo #entBar,body.em-sistema #entBar{display:none}
    .ent-orig{font-size:12px;color:var(--cinza);margin:0 0 8px;overflow-wrap:anywhere}.ent-orig b{color:var(--marinho)}
    .ent-aviso{font-size:13px;background:var(--ambarf);color:var(--ambar);border-radius:10px;padding:8px 10px;margin:0 0 8px}
    .ent-linha{display:flex;gap:8px;margin-bottom:10px}.ent-linha .ia{flex:1;min-width:0;max-width:none;margin:0;min-height:40px}
    .ent-arq>span:first-child{overflow-wrap:anywhere}`;
  document.head.appendChild(st);

  async function lista(projeto) {
    const g = listas.get(projeto); if (g && Date.now() - g.em < VALIDADE) return g.itens;
    try {
      const r = await painelF({ acao: "entregas", projeto }); listas.set(projeto, { em: Date.now(), itens: r.entregas || [], erro: "" });
    } catch (e) {
      if (e.status === 400) { semServidor = true; return []; }   // função antiga ("ação desconhecida"): tudo como era
      listas.set(projeto, { em: Date.now(), itens: g ? g.itens : [], erro: e.message });
    }
    return listas.get(projeto).itens;
  }
  /** a entrega é imutável (commit fixo): aberta uma vez, fica guardada até recarregar a página */
  function abrir(projeto, ordem) {
    const k = projeto + " " + ordem;
    if (!abertas.has(k)) abertas.set(k, painelF({ acao: "entrega", projeto, ordem }).catch((e) => { abertas.delete(k); throw e; }));
    return abertas.get(k);
  }
  const ler = (projeto, ordem, caminho) => painelF({ acao: "entrega_arquivo", projeto, ordem, caminho });
  function atual() {
    const p = E.projeto.id, itens = listas.get(p)?.itens || [], e = escolha.get(p);
    if (e === "projeto" || (!e && motorOcupado())) return null;
    return itens.find((x) => x.ordem === e) || (e ? null : itens[0]) || null;
  }

  function barra(aba) {
    const velha = el("entBar"), d = el("devc"), g = E.projeto && listas.get(E.projeto.id);
    if (!vale(aba) || !d || !g || (!g.itens.length && !g.erro)) { if (velha) velha.remove(); return; }
    const b = velha || document.createElement("div"), a = atual(); b.id = "entBar";
    b.innerHTML = g.itens.length ? `<label for="entSel">Mostrar</label><select class="ia" id="entSel">
        ${g.itens.map((x) => `<option value="${esc(x.ordem)}" ${a?.ordem === x.ordem ? "selected" : ""}>${esc(quem(x.agente))} · ${esc(quando(x.em))} · ${esc(x.titulo.slice(0, 90))} · ${esc(x.ordem)}</option>`).join("")}
        <option value="projeto" ${a ? "" : "selected"}>Projeto ${esc(E.projeto.codigo)} (Motor e versão oficial)</option></select>`
      : `<span>Não consegui listar as entregas: ${esc(g.erro)}</span><button class="bt l" id="entDeNovo">Tentar de novo</button>`;
    if (!velha) d.before(b);
    if (el("entSel")) el("entSel").onchange = (ev) => { escolha.set(E.projeto.id, ev.target.value); desenharAba(); };
    if (el("entDeNovo")) el("entDeNovo").onclick = () => { listas.delete(E.projeto.id); desenharAba(); };
  }
  const origem = (x, extra = "") => `<div class="ent-orig"><b>${esc(x.ordem)}</b> · ${esc(quem(x.agente))} · ${esc(x.tarefa)}<br>${esc(x.repo)} · ramo ${esc(x.ramo)} · commit <b title="${esc(x.commit)}">${esc(curto(x.commit))}</b>${extra}</div>`;
  const avisos = (r) => (r.situacao_ramo === "ramo_avancou" ? `<div class="ent-aviso">O ramo recebeu commits depois desta entrega. Aqui aparece o commit entregue.</div>` : "")
    + (r.situacao_ramo === "ramo_apagado" ? `<div class="ent-aviso">O ramo desta entrega não existe mais. Aqui aparece o commit entregue.</div>` : "");
  const falha = (e) => `<div class="vazio">Não consegui abrir a entrega: ${esc(e.message)}</div>`;

  /** true = a aba foi desenhada aqui; false = o Estúdio desenha como sempre */
  async function desenhar(aba, d) {
    const n = ++vez, p = E.projeto, aqui = () => n === vez && E.projeto === p && E.aba === aba && d.isConnected;
    if (!vale(aba)) { barra(aba); return false; }
    if (motorOcupado() && !escolha.has(p.id)) { barra(aba); lista(p.id).then(() => { if (aqui()) barra(aba); }); return false; }   // não atrasa a prévia do Motor
    if (!listas.has(p.id)) d.innerHTML = `<div class="vazio">Procurando as entregas…</div>`;
    await lista(p.id); if (!aqui()) return true;
    barra(aba); const x = atual();
    if (!x || aba === "arquivos") return false;
    d.innerHTML = `${origem(x)}<div class="vazio">Abrindo a entrega…</div>`;
    let r; try { r = await abrir(p.id, x.ordem); } catch (e) { if (aqui()) d.innerHTML = origem(x) + falha(e); return true; }
    if (aqui()) await (aba === "previa" ? previa : codigo)(d, p, x, r, aqui);
    return true;
  }

  /* ---------- página com arquivos à parte (1.0.1) ---------- */
  const MAX_JUNTOS = 40, SOLTOS = "script[src],link[rel~=stylesheet][href],img[src]", local = (u) => !/^([a-z][a-z0-9+.-]*:|\/\/|#)/i.test(u);
  const enderecoDe = (q) => (q.getAttribute(q.localName === "link" ? "href" : "src") || "").trim();
  /** "editor/index.html" + "../a/b.js?v=2" → "a/b.js"; nulo se sair do repositório ou não der para ler */
  function caminhoDe(pagina, u) {
    try {
      const partes = u.startsWith("/") ? [] : pagina.split("/").slice(0, -1);
      for (const s of decodeURIComponent(u.replace(/[?#].*$/, "")).split("/")) { if (s === "..") { if (!partes.length) return null; partes.pop(); } else if (s && s !== ".") partes.push(s); }
      return partes.join("/") || null;
    } catch (_) { return null; }
  }
  async function soma(texto) { const b = new Uint8Array(await crypto.subtle.digest("SHA-256", new TextEncoder().encode(texto))); return "'sha256-" + btoa(String.fromCharCode(...b)) + "'"; }
  /** acrescenta uma fonte à regra da própria página; diretiva ausente herda default-src; sem nenhuma das duas, a página já permite */
  function permitir(regra, diretiva, fonte) {
    const ds = regra.split(";").map((s) => s.trim().split(/\s+/)).filter((s) => s[0]), acha = (n) => ds.find((s) => s[0].toLowerCase() === n);
    let a = acha(diretiva + "-elem") || acha(diretiva); const base = acha("default-src");
    if (!a) { if (!base) return regra; a = [diretiva, ...base.slice(1)]; ds.push(a); }
    const tem = (re) => a.slice(1).some((s) => re.test(s));
    // 'unsafe-inline' já permite; acrescentar uma soma o anularia para o resto da página. Só vale se não houver soma nem nonce, que já o anulam
    if (a.includes(fonte) || (/^'sha256-/.test(fonte) && tem(/^'unsafe-inline'$/i) && !tem(/^'(nonce-|sha\d+-)/i))) return regra;
    const novas = a.slice(1).filter((s) => !/^'none'$/i.test(s)).concat(fonte); a.length = 1; a.push(...novas);
    return ds.map((s) => s.join(" ")).join("; ");
  }
  /** devolve { html, faltam }: o que é da entrega entra na página; o resto fica como está e é avisado */
  async function montar(p, x, r, pagina, html) {
    const doc = new DOMParser().parseFromString(html, "text/html"), soltos = [...doc.querySelectorAll(SOLTOS)].filter((q) => local(enderecoDe(q)));
    if (!soltos.length) return { html, faltam: [] };
    const daEntrega = new Set(r.arquivos.filter((a) => a.situacao !== "removed").map((a) => a.caminho)), lidos = new Map(), faltam = [], regras = [...doc.querySelectorAll('meta[http-equiv="Content-Security-Policy" i]')];
    // D3: aqui a página é lida sem JavaScript; um <noscript> com imagem no cabeçalho empurra a regra para o corpo, onde o navegador a ignora. Ela volta para o começo do cabeçalho
    regras.filter((m) => !doc.head.contains(m)).reverse().forEach((m) => doc.head.prepend(m));
    const liberar = (dir, fonte) => regras.forEach((m) => m.setAttribute("content", permitir(m.getAttribute("content") || "", dir, fonte)));
    const temBase = !!doc.querySelector("base[href]");
    for (const q of soltos) { const c = temBase ? null : caminhoDe(pagina, enderecoDe(q)); if (c && daEntrega.has(c) && lidos.size < MAX_JUNTOS) lidos.set(c, null); }
    await Promise.all([...lidos.keys()].map(async (c) => { try { lidos.set(c, await ler(p.id, x.ordem, c)); } catch (_) { /* fica como falta */ } }));
    const adiados = [];
    for (const q of soltos) {
      const u = enderecoDe(q), a = temBase ? null : lidos.get(caminhoDe(pagina, u)), txt = a && typeof a.conteudo === "string" ? a.conteudo.replace(/^\uFEFF/, "").replace(/\r\n?/g, "\n") : null;
      if (q.localName === "img" && a && a.base64) { q.setAttribute("src", `data:${a.mime};base64,${a.base64}`); q.removeAttribute("srcset"); liberar("img-src", "data:"); continue; }
      // módulo com import de outro arquivo não funciona embutido: fica avisado, em vez de falhar calado
      if (txt === null || q.localName === "img" || (q.localName === "script" && /^module$/i.test(q.type) && /(^|[\s;}])(import|export)\b(?:[^\n]*|[\w$*{},\s]*\bfrom\s*)["']\.{0,2}\//.test(txt))) { faltam.push(u); continue; }
      const n = doc.createElement(q.localName === "script" ? "script" : "style");
      for (const at of [...q.attributes]) if (!/^(src|href|rel|defer|async|integrity|crossorigin|as|referrerpolicy)$/i.test(at.name) && !(n.localName === "style" && /^type$/i.test(at.name))) n.setAttribute(at.name, at.value);
      n.textContent = n.localName === "script" ? txt.replace(/<\/(script)/gi, "<\\/$1").replace(/<!--/g, "\\x3c!--") : txt.replace(/<\/(style)/gi, "<\\/$1");
      liberar(n.localName + "-src", await soma(n.textContent));
      if (q.localName === "script" && q.hasAttribute("defer") && !/^module$/i.test(q.type)) { q.remove(); adiados.push(n); } else q.replaceWith(n);
    }
    adiados.forEach((n) => doc.body.appendChild(n));   // defer = depois de a página ser lida, na ordem
    return { html: (doc.doctype ? "<!doctype html>\n" : "") + doc.documentElement.outerHTML, faltam };
  }

  async function previa(d, p, x, r, aqui) {
    if (!r.previas.length) { d.innerHTML = origem(x) + avisos(r) + `<div class="vazio">Esta entrega não tem página HTML. Veja as abas Código e Arquivos.</div>`; return; }
    const k = p.id + " " + x.ordem, c = r.previas.includes(pagina.get(k)) ? pagina.get(k) : r.previas[0];
    d.innerHTML = `${origem(x)}${avisos(r)}${r.previas.length > 1 ? `<div class="ent-linha"><select class="ia" id="entPag" aria-label="Página da entrega">${r.previas.map((q) => `<option ${q === c ? "selected" : ""}>${esc(q)}</option>`).join("")}</select></div>` : ""}
      <div id="entNota"></div><div class="prev"><div class="pv-top"><i></i><i></i><i></i>&nbsp;<span>${esc(c)}</span></div><div id="pvArea"><div class="vazio">Carregando a prévia…</div></div></div>
      <div class="ap-estado">Prévia da entrega, só para ver. Aprovar e publicar continuam nos caminhos de sempre.</div>`;
    if (el("entPag")) el("entPag").onchange = (ev) => { pagina.set(k, ev.target.value); desenharAba(); };
    try {
      const a = await ler(p.id, x.ordem, c); if (!aqui()) return;
      const { html, faltam } = await montar(p, x, r, c, a.conteudo); if (!aqui()) return;
      const f = document.createElement("iframe"); f.title = "Prévia da entrega " + x.ordem;
      f.setAttribute("sandbox", "allow-scripts");   // sem allow-same-origin: a página da entrega não alcança a sessão nem os dados do Estúdio
      f.srcdoc = html; el("pvArea").replaceChildren(f);
      if (faltam.length) el("entNota").innerHTML = `<div class="ent-aviso">${faltam.length} arquivo(s) desta página não carregam aqui (${esc(faltam.slice(0, 3).join(", "))}${faltam.length > 3 ? "…" : ""}). Ela pode aparecer incompleta.</div>`;
    } catch (e) { if (aqui()) el("pvArea").innerHTML = falha(e); }
  }

  const ehImagem = (c) => /\.(png|jpe?g|gif|webp|svg)$/i.test(c);
  async function codigo(d, p, x, r, aqui) {
    const fs = r.arquivos.filter((a) => a.situacao !== "removed" && (!ehImagem(a.caminho) || /\.svg$/i.test(a.caminho))).map((a) => a.caminho), k = p.id + " " + x.ordem;
    if (!fs.length) { d.innerHTML = origem(x) + avisos(r) + `<div class="vazio">Esta entrega não tem arquivo de texto. Veja a aba Arquivos.</div>`; return; }
    const c = fs.includes(arquivoAtual.get(k)) ? arquivoAtual.get(k) : r.previas[0] || fs[0];
    d.innerHTML = `${origem(x)}${avisos(r)}<div class="ent-linha"><select class="ia" id="entArq" aria-label="Arquivo da entrega">${fs.map((q) => `<option ${q === c ? "selected" : ""}>${esc(q)}</option>`).join("")}</select></div>
      <div class="ent-linha"><input class="ia" id="cBusca" placeholder="Procurar no código"><button class="bt l" id="cBaixar" disabled>${ic("baixar")}Baixar</button></div><div id="cArea"><div class="vazio">Lendo ${esc(c)}…</div></div>`;
    el("entArq").onchange = (ev) => { arquivoAtual.set(k, ev.target.value); desenharAba(); };
    try {
      const a = await ler(p.id, x.ordem, c); if (!aqui()) return;
      const texto = a.base64 ? new TextDecoder().decode(Uint8Array.from(atob(a.base64), (q) => q.charCodeAt(0))) : a.conteudo;
      if (a.binario) { el("cArea").innerHTML = `<div class="vazio">Este arquivo não é texto (${(a.bytes / 1024).toFixed(0)} KB).</div>`; return; }
      const ls = texto.split("\n");
      el("cArea").innerHTML = `<div class="ent-orig">${ls.length.toLocaleString("pt-BR")} linhas${ls.length > LINHAS ? ` (mostrando ${LINHAS.toLocaleString("pt-BR")}; use Baixar para o arquivo inteiro)` : ""}</div><div class="cod" id="cod">${ls.slice(0, LINHAS).map((l) => `<div>${esc(l) || " "}</div>`).join("")}</div>`;
      el("cBaixar").disabled = false; el("cBaixar").onclick = () => baixar(c.split("/").pop(), texto, "text/plain");
      el("cBusca").onkeydown = (ev) => { if (ev.key !== "Enter") return; const q = ev.target.value.toLowerCase(), ds = [...el("cod").children], ach = q ? ds.filter((n) => n.textContent.toLowerCase().includes(q)) : [];
        ds.forEach((n) => n.classList.toggle("ach", ach.includes(n))); if (ach[0]) ach[0].scrollIntoView({ block: "center" }); aviso(`${ach.length} linha(s) encontrada(s).`); };
    } catch (e) { if (aqui()) el("cArea").innerHTML = falha(e); }
  }

  const SIT = { added: "novo", modified: "alterado", removed: "apagado", renamed: "renomeado" };
  /** aba Arquivos: o cartão da entrega entra acima dos anexos e documentos, que continuam iguais */
  async function arquivos(d) {
    const p = E.projeto, n = vez; if (E.aba !== "arquivos" || !vale("arquivos")) return; const x = atual(); if (!x) return;
    const c = document.createElement("div"); c.className = "card"; c.id = "entArqs"; c.style.marginBottom = "12px"; c.innerHTML = `<h3>Arquivos da entrega</h3>${origem(x)}<div class="vazio">Abrindo a entrega…</div>`; d.prepend(c);
    let r; try { r = await abrir(p.id, x.ordem); } catch (e) { c.innerHTML = `<h3>Arquivos da entrega</h3>${origem(x)}${falha(e)}`; return; }
    if (n !== vez || !c.isConnected) return;
    c.innerHTML = `<h3>Arquivos da entrega (${r.arquivos.length}${r.cortada ? " ou mais" : ""})</h3>${origem(x, r.origem === "commit" ? " · já incorporada: arquivos do próprio commit" : "")}${avisos(r)}
      ${r.arquivos.map((a, i) => `<div class="ver ent-arq"><span>${ic(ehImagem(a.caminho) ? "galeria" : "clipe")} ${esc(a.caminho)}</span><span class="selo">${SIT[a.situacao] || esc(a.situacao)}</span>${a.situacao === "removed" ? "" : `<button class="bt l" data-ent="${i}">Abrir</button>`}</div>`).join("")}`;
    c.querySelectorAll("[data-ent]").forEach((b) => (b.onclick = async () => {
      const a = r.arquivos[Number(b.dataset.ent)], k = p.id + " " + x.ordem;
      if (!ehImagem(a.caminho)) { const pv = r.previas.includes(a.caminho); (pv ? pagina : arquivoAtual).set(k, a.caminho); document.querySelector(`#abas [data-a="${pv ? "previa" : "codigo"}"]`)?.click(); return; }
      b.disabled = true;
      try { const q = await ler(p.id, x.ordem, a.caminho); janela(`<h3>${esc(a.caminho.split("/").pop())}</h3><img alt="${esc(a.caminho)}" style="max-width:100%;max-height:70vh;display:block;margin:auto" src="data:${esc(q.mime)};base64,${q.base64}">`); }
      catch (e) { aviso("Não abri o arquivo: " + e.message); } finally { b.disabled = false; }
    }));
  }

  window.EstudioEntregas = { versao: "1.0.1", desenhar, arquivos };
})();
