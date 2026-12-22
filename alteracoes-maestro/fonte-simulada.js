// Fonte SIMULADA (D7): piloto fictício. Só index.html carrega este arquivo.
// Auditoria, nova proposta e publicação são fingidas aqui; nada sai do navegador. As regras vêm de alteracoes-core.js.
window.FonteSimulada = function (P) {
  "use strict";
  const C = window.AlteracoesCore, { PROPS, esc, hex } = window.AlteracoesMedida, $ = (id) => document.getElementById(id), EU = "Renato";
  let e;
  const novo = async () => { const n = await C.criar(P); C.auditar(n, "favoravel"); return n; };   // a demonstração abre pronta para decidir
  const estilo = (qual) => qual === "antes" ? P.anterior : e.propostas.find((p) => p.n === qual).estilo;

  function tela(alvo, s) {
    alvo.innerHTML = `<h3 data-el="Título">Consulta de pedidos</h3><span class="rot" data-el="Rótulo do campo">Número do pedido</span>
      <div class="linha-busca"><div class="campo" data-el="Campo de busca">PED-10</div>
      <div class="botao" data-foco data-el="Botão Consultar" style="background:${s.fundo};height:${s.altura}px">Consultar<span class="dq aro"></span><span class="dq cota"><b>${s.altura} px</b></span><span class="dq cor">${s.fundo}</span></div></div>
      <div class="lista" data-el="Lista de pedidos">${P.linhas.map((l) => `<div data-el="Linha ${esc(l[0])}">${l.map((c) => `<span>${esc(c)}</span>`).join("")}</div>`).join("")}</div>`;
  }
  // As duas telas são medidas em cópias fora da vista, com a mesma largura, para o modo de comparação não interferir.
  function medir(n) {
    const caixas = [estilo("antes"), estilo(n)].map((s) => { const d = document.createElement("div"); d.className = "tela"; d.style.cssText = "position:absolute;left:-9999px;top:0;width:520px"; tela(d, s); document.body.appendChild(d); return d; });
    const [a, b] = caixas.map((d) => [...d.querySelectorAll("[data-el]")]), mudou = [], lugar = [];
    a.forEach((x, i) => {
      const y = b[i], sx = getComputedStyle(x), sy = getComputedStyle(y), el = x.dataset.el;
      for (const p in PROPS) if (sx[p] !== sy[p]) {
        const antes = hex(sx[p]), depois = hex(sy[p]);
        mudou.push({ el, nome: PROPS[p], antes, depois, pedida: el === "Botão Consultar" && (p === "backgroundColor" || p === "height"),
          contraste: p === "backgroundColor" ? [C.contraste(antes, "#FFFFFF"), C.contraste(depois, "#FFFFFF")] : null });
      }
      const dy = Math.round(y.getBoundingClientRect().top - x.getBoundingClientRect().top);
      if (dy && el !== "Botão Consultar" && !el.startsWith("Linha ")) lugar.push(`${el.toLowerCase()} ${dy > 0 ? "desce" : "sobe"} ${Math.abs(dy)} px`);
    });
    caixas.forEach((d) => d.remove());
    return { mudou, total: a.length, efeito: lugar.length ? `Efeito na tela: ${lugar.join(" e ")}.` : "Nada mudou de lugar." };
  }

  return {
    tipo: "simulada", selo: "Prévia com dados fictícios", chave: "sol_alteracoes_maestro_v1:" + P.codigo,
    codigo: P.codigo, titulo: P.titulo, local: "Consulta de pedidos",
    async abrir(salvo) { e = await C.reabrir(salvo, P) || await novo(); },
    guardar: () => e,
    get propostas() { return e.propostas; },
    situacao: () => C.situacao(e), historico: () => e.historico,
    desenhar: (alvo, qual) => tela(alvo, estilo(qual)), medir,
    acoes: {
      aprovar: (d) => C.aprovar(e, { ...d, por: EU }), pedirAjuste: (d) => C.pedirAjuste(e, { ...d, por: EU }),
      autorizar: (d) => C.autorizar(e, { ...d, por: EU }), publicar: (d) => C.publicarSimulado(e, { ...d, por: EU }),
    },
    painel: `<details class="sim" id="sim" open>
      <summary>Simulação, só nesta prévia</summary>
      <label for="simAud">Situação da auditoria</label>
      <select id="simAud"><option value="aguardando">Aguardando auditoria</option><option value="em_auditoria">Em auditoria</option><option value="favoravel">Parecer favorável</option><option value="com_ressalvas">Parecer com ressalvas</option></select>
      <div class="acoes"><button type="button" class="bt l" id="simNova">Entregar nova proposta</button><button type="button" class="bt l" id="simZerar">Recomeçar</button></div>
    </details>`,
    atualizarPainel(s) { $("simAud").value = s.auditoria; $("simAud").disabled = s.publicada; $("simNova").disabled = !s.ajusteAberto; },
    ligar(t) {
      $("simAud").onchange = async (ev) => { $("auConf").checked = false; await t.fazer("auditoria", () => C.auditar(e, ev.target.value)); };
      $("simNova").onclick = () => t.fazer("nova_proposta", async () => { await C.novaProposta(e); t.irParaUltima(); });
      $("simZerar").onclick = async () => { e = await novo(); t.irParaUltima(); t.zerar(); t.desenhar(); };
    },
  };
};
