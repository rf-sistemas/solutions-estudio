/* EstudioEntregas 1.1.0 (D7, 26/12/2026, TSK-20261226-VM2QF1; 1.1.0: só o trabalho da própria ordem, R-1 do D5) — prévia, código e arquivos das entregas dos desenvolvedores.
   Antes: as abas liam sempre projetos.repo/index.html. O projeto "teste" aponta para o solutions-tests, que não tem index.html, e as
   entregas dele ficam no solutions-estudio: daí o "GitHub 404". Agora cada entrega é aberta no repositório, ramo e commit que o agente
   registrou na conclusão da ordem. Quem resolve é a função estudio-painel (entrega.ts); esta tela só manda projeto e ordem.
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
    + (r.situacao_ramo === "ramo_apagado" ? `<div class="ent-aviso">O ramo desta entrega não existe mais. Aqui aparece o commit entregue.</div>` : "")
    + (r.de_fora ? `<div class="ent-aviso">O ramo também traz commits de outro trabalho (${r.commits_de_fora.map((c) => esc(curto(c))).join(", ")}). ${r.de_fora} arquivo(s) deles não aparecem aqui.</div>` : "")
    + (r.sem_citacao ? `<div class="ent-aviso">Os commits não citam esta ordem. A separação foi feita só pela hora em que ela foi emitida.</div>` : "")
    + (r.cortada ? `<div class="ent-aviso">Entrega com 300 arquivos ou mais: a lista está incompleta.</div>` : "");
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

  async function previa(d, p, x, r, aqui) {
    if (!r.previas.length) { d.innerHTML = origem(x) + avisos(r) + `<div class="vazio">Esta entrega não tem página HTML. Veja as abas Código e Arquivos.</div>`; return; }
    const k = p.id + " " + x.ordem, c = r.previas.includes(pagina.get(k)) ? pagina.get(k) : r.previas[0];
    d.innerHTML = `${origem(x)}${avisos(r)}${r.previas.length > 1 ? `<div class="ent-linha"><select class="ia" id="entPag" aria-label="Página da entrega">${r.previas.map((q) => `<option ${q === c ? "selected" : ""}>${esc(q)}</option>`).join("")}</select></div>` : ""}
      <div id="entNota"></div><div class="prev"><div class="pv-top"><i></i><i></i><i></i>&nbsp;<span>${esc(c)}</span></div><div id="pvArea"><div class="vazio">Carregando a prévia…</div></div></div>
      <div class="ap-estado">Prévia da entrega, só para ver. Aprovar e publicar continuam nos caminhos de sempre.</div>`;
    if (el("entPag")) el("entPag").onchange = (ev) => { pagina.set(k, ev.target.value); desenharAba(); };
    try {
      const a = await ler(p.id, x.ordem, c); if (!aqui()) return;
      const f = document.createElement("iframe"); f.title = "Prévia da entrega " + x.ordem;
      f.setAttribute("sandbox", "allow-scripts");   // sem allow-same-origin: a página da entrega não alcança a sessão nem os dados do Estúdio
      f.srcdoc = a.conteudo; el("pvArea").replaceChildren(f);
      const soltos = [...new DOMParser().parseFromString(a.conteudo, "text/html").querySelectorAll("script[src],link[rel~=stylesheet][href],img[src]")]
        .map((q) => q.getAttribute("src") || q.getAttribute("href")).filter((u) => !/^([a-z][a-z0-9+.-]*:|\/\/|#)/i.test(u));
      if (soltos.length) el("entNota").innerHTML = `<div class="ent-aviso">Esta página usa ${soltos.length} arquivo(s) à parte (${esc(soltos.slice(0, 3).join(", "))}${soltos.length > 3 ? "…" : ""}), que não carregam aqui. Ela pode aparecer incompleta.</div>`;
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
    c.innerHTML = `<h3>Arquivos da entrega (${r.arquivos.length}${r.cortada ? " ou mais" : ""})</h3>${origem(x, r.base ? ` · mudanças desde ${esc(curto(r.base))}` : "")}${avisos(r)}
      ${r.arquivos.map((a, i) => `<div class="ver ent-arq"><span>${ic(ehImagem(a.caminho) ? "galeria" : "clipe")} ${esc(a.caminho)}</span><span class="selo">${SIT[a.situacao] || esc(a.situacao)}</span>${a.situacao === "removed" ? "" : `<button class="bt l" data-ent="${i}">Abrir</button>`}</div>`).join("")}`;
    c.querySelectorAll("[data-ent]").forEach((b) => (b.onclick = async () => {
      const a = r.arquivos[Number(b.dataset.ent)], k = p.id + " " + x.ordem;
      if (!ehImagem(a.caminho)) { const pv = r.previas.includes(a.caminho); (pv ? pagina : arquivoAtual).set(k, a.caminho); document.querySelector(`#abas [data-a="${pv ? "previa" : "codigo"}"]`)?.click(); return; }
      b.disabled = true;
      try { const q = await ler(p.id, x.ordem, a.caminho); janela(`<h3>${esc(a.caminho.split("/").pop())}</h3><img alt="${esc(a.caminho)}" style="max-width:100%;max-height:70vh;display:block;margin:auto" src="data:${esc(q.mime)};base64,${q.base64}">`); }
      catch (e) { aviso("Não abri o arquivo: " + e.message); } finally { b.disabled = false; }
    }));
  }

  window.EstudioEntregas = { versao: "1.1.0", desenhar, arquivos };
})();
