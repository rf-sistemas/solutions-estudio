// D8 · SOL20-BOTAO-01 · etapa 2 — JOANA SIMULADA: interpreta o pedido do Renato numa ESPECIFICAÇÃO verificável.
// Regras explícitas (sem modelo, sem custo): alvo = "botão <Nome>"; cor = um #RRGGBB; altura = "de N para M px".
// Falta algo → não inventa: devolve uma PERGUNTA ao Renato (o fluxo para em "aguardando_esclarecimento").
const CORES = { cinza: "#9ca3af", azul: "#1d4ed8" };
export function criarJoanaSimulada({ falhas = {} } = {}) {
  let chamadas = 0;
  return {
    origem: "simulado", componente: "joana-simulada (D8)",
    async interpretar(texto, { esclarecimentos = [] } = {}) {
      chamadas++;
      if (falhas.indisponivel && chamadas <= falhas.indisponivel) throw Object.assign(new Error("Joana indisponível (falha simulada)"), { transitoria: true });
      const t = [texto, ...esclarecimentos].join("\n");
      const alvo = t.match(/bot[aã]o\s+["“]?([A-ZÁÉÍÓÚÂÊÔÃÕÇ][\wÁÉÍÓÚÂÊÔÃÕÇáéíóúâêôãõç]*)/);
      const cor = t.match(/#([0-9a-f]{6})\b/i);
      const alt = t.match(/altura[^0-9]{0,40}(\d{2,3})\s*(?:px)?\s*para\s*(\d{2,3})\s*px/i);
      const faltam = [];
      if (!alvo) faltam.push("qual botão (o texto escrito nele)");
      if (!cor) faltam.push("a cor nova em hexadecimal (ex.: #1D4ED8)");
      if (!alt) faltam.push("a altura atual e a nova em px (ex.: de 40 para 48 px)");
      if (faltam.length) return { ok: false, pergunta: `Para fazer sem adivinhar, preciso de: ${faltam.join("; ")}.`, faltam };
      const corDe = /de\s+(cinza|azul)/i.exec(t)?.[1]?.toLowerCase();
      return { ok: true, especificacao: {
        alvo: { tipo: "botao", texto: alvo[1] },
        mudancas: [
          { propriedade: "background-color", de: corDe ? CORES[corDe] : null, para: "#" + cor[1].toLowerCase(), esperado_computado: rgb(cor[1]) },
          { propriedade: "height", de: alt[1] + "px", para: alt[2] + "px", esperado_computado: alt[2] + "px" },
        ],
        preservar: "todo o resto da tela (outros elementos, textos, cores e tamanhos)",
        area: "frontend", titulo: `Botão ${alvo[1]}: cor #${cor[1].toUpperCase()} e altura ${alt[1]}→${alt[2]} px`,
      } };
    },
  };
}
export const rgb = (h) => { const n = parseInt(h.replace("#", ""), 16); return `rgb(${(n >> 16) & 255}, ${(n >> 8) & 255}, ${n & 255})`; };
