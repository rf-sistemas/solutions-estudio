// D8 · ligação da tela de ASSINATURA do D7 (@f1644d3, assinatura-maestro/) ao servidor do D4 (DECISAO-MAESTRO/1 @f977c0e), no LABORATÓRIO.
// A tela do D7 importa "./simulacao.mjs"; o servidor de laboratório do D8 entrega ESTE arquivo nesse endereço. Nenhum arquivo do D7 muda.
// Mesma forma que a simulação do D7 exporta (criarSimulacao, PEDIDO, LARGURA), mas:
//   - porta.{apresentar, decidir, conferir, situacao} vão ao servidor do D8 (/lab/d4/*), que relê tudo (fluxo.mjs) e leva à Central do D4;
//   - assinar(texto, passkey) pede a assinatura à passkey FICTÍCIA de laboratório (chave de teste do D4), depois da folha "Confirme no tablet";
//   - SEM "depois": Novo ajuste e Desistir ficam ocultos até o contrato complementar do D4 (item 5 da ordem; A-11 do D7);
//   - o painel "Simulação" do D7 fica escondido e os cenários por endereço (#aprovada, #concluida…) ficam desligados: aqui nada é fingido
//     pela página, e nenhum cenário assina sozinho.
// O que a Central não diz à tela (início da publicação, site) o D8 devolve à parte em situacao.d8_publicacao; a tela do D7 ignora o campo.
const cfg = await (await fetch("/lab/config", { cache: "no-store" })).json();
export const PEDIDO = cfg.pedido, LARGURA = cfg.largura;

// nenhum cenário da prévia do D7 por endereço: o hash some antes de a tela ler, e mudanças de hash não chegam à tela
if (location.hash) history.replaceState(null, "", location.pathname + location.search);
addEventListener("hashchange", (ev) => ev.stopImmediatePropagation(), true);
document.querySelector("details.sim")?.setAttribute("hidden", "");
for (const el of document.querySelectorAll(".ficticio")) el.textContent = "Laboratório · Central do D4 · passkey fictícia";

const pedir = async (rota, corpo) => {
  const r = await fetch("/lab/d4/" + rota, { method: corpo === undefined ? "GET" : "POST", headers: { "content-type": "application/json" }, body: corpo === undefined ? undefined : JSON.stringify(corpo), cache: "no-store" });
  const t = await r.text(); let j = null; try { j = JSON.parse(t); } catch { /* sem corpo */ }
  if (!j || !Number.isInteger(j.status)) throw new Error("sem resposta do servidor do laboratório");
  return { status: j.status, corpo: j.corpo };
};
let atraso = 0;   // relógio da TELA (só para o teste de prazo vencido do laboratório); o servidor tem o seu
export function criarSimulacao() {
  const s = {
    tarefa: cfg.tarefa, demanda: cfg.demanda, tela: cfg.tela, laboratorio: true,
    porta: {
      apresentar: (p) => pedir("apresentar", p),
      decidir: (b) => pedir("decidir", b),
      conferir: (p) => pedir("conferir", p),
      situacao: (t) => pedir("situacao?tarefa=" + encodeURIComponent(t)),
    },
    depois: undefined,
    agora: () => Date.now() + atraso,
    async assinar(texto) { const r = await fetch("/lab/passkey", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ corpo: texto }) }); const j = await r.json(); if (!j.assinatura) throw new Error(j.erro || "passkey"); return j.assinatura; },
    // chamadas que só a simulação do D7 atende: aqui não fazem nada (o painel está escondido)
    zerar() {}, versaoNova() {}, cancelarNaCentral() {}, iniciar() {}, publicar() {}, vencer() { atraso += 10 * 60e3 + 1000; },
    set proxima(x) { if (x === "recusada") s._recusar = true; }, get proxima() { return null; },
  };
  // a tela chama assinar depois da folha "Confirme no tablet"; "Assinatura que a Central recusa" estraga a assinatura (a Central recusa de verdade)
  const assinarBom = s.assinar; s.assinar = async (texto, passkey) => { const a = await assinarBom(texto, passkey); if (s._recusar) { s._recusar = false; return { ...a, assinatura: a.assinatura.slice(0, -4) + (a.assinatura.endsWith("AAAA") ? "BBBB" : "AAAA") }; } return a; };
  window.D8_LAB = { avancarRelogio: (ms) => { atraso += ms; }, config: cfg };
  return s;
}
