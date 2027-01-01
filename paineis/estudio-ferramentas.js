/*
 * "Ferramentas" no menu do Solutions Estúdio (desenho do D7, encaixe do D4, 31/12/2026). Análise de sistemas e Produção publicitária, em demonstração. Uma linha no index.html liga; tirar a linha desfaz.
 *  - Só acrescenta um item no menu de gestão e a tela dele. Não lê nem grava nada, não usa a sessão e não chama a Central.
 *  - Desliga sozinho: pergunta ao próprio site se o arquivo de cada ferramenta existe. Só leitura (GET), pedindo um byte. Sem arquivo, a ferramenta não aparece;
 *    sem nenhuma, o item do menu também não. data-ligado diferente de "1" desliga tudo na hora.
 *  - Cada ferramenta abre em outra aba, sem acesso à aba do Estúdio (rel="noopener").
 */
(function () {
  "use strict";
  if (window.EstudioFerramentas) return;
  const ds = (document.currentScript && document.currentScript.dataset) || {};
  const caixa = (x, y, t) => `<rect x="${x}" y="${y}" width="84" height="46" rx="6" fill="#fff" stroke="#9db4e6"/><rect x="${x}" y="${y}" width="84" height="15" rx="6" fill="#0a2a6b"/><text x="${x + 8}" y="${y + 11}" font-size="8.5" font-weight="700" fill="#fff">${t}</text><path d="M${x + 8} ${y + 25}h52M${x + 8} ${y + 34}h38" stroke="#b9c6dd" stroke-width="3"/>`;
  const FIG = {
    analise: `<svg class="fer-fig" viewBox="0 0 330 130" role="img" aria-label="Desenho com três cadastros ligados"><rect width="330" height="130" fill="#e4edff"/><path d="M106 64h20M210 64h20" stroke="#2f6bff" stroke-width="2"/>${caixa(22, 41, "Clientes")}${caixa(123, 41, "Veículos")}${caixa(224, 41, "Ordens")}</svg>`,
    publicidade: `<svg class="fer-fig" viewBox="0 0 330 130" role="img" aria-label="Quatro cenas de um vídeo em sequência"><rect width="330" height="130" fill="#f4ecdf"/>${[["#1f3d2b", "#e0a030"], ["#fff", "#e0a030"], ["#e0a030", "#1f3d2b"], ["#1f3d2b", "#e0a030"]].map(([f, d], i) => `<g transform="translate(${36 + i * 68} 15)"><rect width="56" height="100" rx="6" fill="${f}"/>${i === 1 ? `<circle cx="30" cy="36" r="18" fill="${d}"/><circle cx="19" cy="44" r="8" fill="#1f3d2b"/><path d="M8 74h38M8 82h26" stroke="#1f3d2b" stroke-width="4"/>` : i === 3 ? `<rect x="7" y="46" width="42" height="16" rx="3" fill="${d}"/>` : `<path d="M8 30h36M8 40h40M8 50h28" stroke="${i === 2 ? d : "#f4ecdf"}" stroke-width="5"/>`}</g>`).join("")}</svg>`,
  };
  const LISTA = [
    { id: "analise", nome: "Análise de sistemas", faz: "Mostra, com um sistema inventado, como a leitura vira telas, regras, um desenho novo e o pedido de desenvolvimento.", sai: "Ainda não lê sistema real. Não use dado de paciente nem de cliente.", arquivo: ds.analise || "ferramentas/analise-de-sistemas.html" },
    { id: "publicidade", nome: "Produção publicitária", faz: "Monta uma campanha de exemplo: marca, roteiro, prévia em vídeo e peças, cena por cena, até a aprovação.", sai: "Não publica nada e não usa IA. Não use dado, imagem nem vídeo de cliente ou de paciente.", arquivo: ds.publicidade || "ferramentas/producao-publicitaria.html" },
  ];
  const CSS = `.fer{max-width:1080px}.fer h1{font-size:24px}.fer .fer-aviso{display:inline-block;background:#fff3dd;color:#6b4000;font-weight:700;font-size:14px;border-radius:8px;padding:6px 11px;margin:6px 0 18px}
.fer-duas{display:grid;grid-template-columns:repeat(auto-fit,minmax(min(100%,320px),1fr));gap:18px}.fer-uma{max-width:560px;background:#fff;border:1px solid #dbe3f2;border-radius:14px;overflow:hidden;display:flex;flex-direction:column}
.fer-fig{display:block;width:100%;height:auto;fill:initial;stroke:initial;stroke-width:initial}.fer-uma>div{padding:18px;display:flex;flex-direction:column;gap:8px;flex:1}.fer-uma h2{font-size:19px;color:#0a2a6b}.fer-uma p{font-size:15.5px;line-height:1.5;color:#0f1b33}.fer-uma p.sai{color:#52627f}
.fer-uma .bt{margin-top:auto;min-height:48px;font-size:16px;text-decoration:none;background:#0d4bd1}.fer-pe{margin-top:16px;color:#52627f;font-size:14.5px}`;
  const html = (lista) => `<div class="fer"><h1>Ferramentas</h1><p class="fer-aviso">Demonstração, não vale como aprovação</p><div class="fer-duas">${lista.map((f) => `<article class="fer-uma">${FIG[f.id]}<div><h2>${f.nome}</h2><p>${f.faz}</p><p class="sai">${f.sai}</p><a class="bt" data-fer="${f.id}" href="${f.arquivo}" target="_blank" rel="noopener">Abrir ${f.nome}</a></div></article>`).join("")}</div><p class="fer-pe">Cada ferramenta abre em outra aba. O Estúdio continua aberto nesta.</p></div>`;
  window.EstudioFerramentas = { html, CSS, LISTA, vivas: [] };
  if (ds.ligado !== "1" || !/^https?:$/.test(location.protocol)) return;
  /* global MENU, VISTAS, I, E, desenharMenu */
  async function ligar() {
    if (typeof MENU === "undefined" || typeof VISTAS === "undefined") return;
    const ha = await Promise.all(LISTA.map((f) => fetch(f.arquivo, { headers: { range: "bytes=0-0" }, cache: "no-store", credentials: "omit" }).then((r) => { if (r.body) r.body.cancel().catch(() => {}); return r.ok; }, () => false)));
    const vivas = (window.EstudioFerramentas.vivas = LISTA.filter((_, i) => ha[i]));
    if (!vivas.length || MENU.some((m) => m[0] === "ferramentas")) return;
    document.head.append(Object.assign(document.createElement("style"), { textContent: CSS }));
    I.ferramentas = '<path d="M14.5 6.5a4 4 0 0 0 5 5L11 20a2.1 2.1 0 0 1-3-3l8.500-8.500"/><path d="M4 4l5 5M4 8V4h4"/>';
    MENU.splice(MENU.findIndex((m) => m[0] === "projetos") + 1, 0, ["ferramentas", "Ferramentas"]);
    VISTAS.ferramentas = async (v) => { v.innerHTML = html(vivas); };
    if (E.projetos && E.projetos.length) desenharMenu();
  }
  document.readyState === "loading" ? document.addEventListener("DOMContentLoaded", ligar) : ligar();
})();
