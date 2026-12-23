/*
 * SIMULAÇÃO (etapa 8, D6): IA própria (transcrição e roteamento) e Joana (organização da solicitação).
 * Nada aqui chama rede, servidor, IA paga ou a IA própria de verdade. Respostas determinísticas, só com dados fictícios.
 * A forma das chamadas segue o que a proposta da etapa 7 (PROPOSTA-IA-AUDIO.md) previu para a IAP: transcrever, rotear;
 * a da Joana segue o canal do D4 (ela responde ao pedido com a solicitação organizada).
 */
(function (raiz) {
  "use strict";
  const NODE = typeof module === "object" && module.exports;

  // ---------------- IA própria (simulada) ----------------
  // transcricoes: { "sha256:…": "texto" } (áudios fictícios conhecidos); sem entrada, devolve uma frase genérica marcada como simulada.
  // teto: nº máximo de minutos de áudio por dia neste aparelho (o controle de custos do D4 decide o valor real; aqui custo = 0).
  function criarIAPSimulada({ transcricoes = {}, tetoMinutosDia = 30, disponivel = true } = {}) {
    let usados = 0;
    const st = { chamadas: [] };
    async function transcrever({ audio, local = true, consentimento = null }) {
      st.chamadas.push({ tipo: "transcrever", audio: audio && audio.hash, local });
      if (!disponivel) return { ok: false, status: 503, erro: "IA própria indisponível (simulação): escreva a orientação" };
      if (!consentimento) return { ok: false, status: 403, erro: "sem consentimento: nada foi enviado à IA" };
      if (!local && consentimento.escopo !== "servidor") return { ok: false, status: 403, erro: "consentimento só no aparelho" };
      const min = Math.ceil((audio.duracao || 1) / 60);
      if (usados + min > tetoMinutosDia) return { ok: false, status: 429, erro: `teto diário de ${tetoMinutosDia} min de transcrição atingido (simulação do controle de custos do D4)` };
      usados += min;
      const texto = transcricoes[audio.hash] || "Transcrição simulada: o botão marcado precisa voltar ao padrão do sistema.";
      return { ok: true, texto, de_audio: audio.hash, local, motor: local ? "iap-simulada (aparelho)" : "iap-simulada (servidor de teste)", custo: 0, minutos: min };
    }
    // mesma ideia do IAP.rotear: sugere o desenvolvedor e diz o motivo
    function rotear(texto) {
      const t = String(texto || "").toLowerCase();
      const R = [[/\b(painel|painéis|aba|abas|navega|menu do estúdio)/, "D7", "painéis e navegação do Estúdio"],
        [/\b(fila|ordem|fluxo de trabalho|status da demanda)/, "D8", "fluxo e fila do Estúdio integral"],
        [/\b(joana|canal|transcri|ia própria|maestro)/, "D4", "canal, Joana e IA"]];
      for (const [re, d, m] of R) if (re.test(t)) return { destino: d, motivo: m };
      return { destino: "D6", motivo: "interface e aprovação visual (cor, posição, texto ou botão na tela)" };
    }
    return { transcrever, rotear, st, get usadosMin() { return usados; } };
  }

  // ---------------- Joana (simulada) ----------------
  const frases = (t) => String(t || "").replace(/\s+/g, " ").split(/(?<=[.!?;])\s+|\s+e depois\s+/i).map((x) => x.trim().replace(/[.;]+$/, "")).filter((x) => x.length > 3);
  const maiuscula = (t) => t.charAt(0).toUpperCase() + t.slice(1);
  const TIPO = { retangulo: "região", circulo: "região", seta: "ponto indicado", caneta: "traço", texto: "nota na tela" };
  /**
   * entrada: { orientacao, transcricao, observacoes:[{n,tipo,caixa}], rotear } → solicitação organizada
   * (título, descrição, critérios de aceite, prioridade, destino e motivo). Sem texto: devolve null (a pessoa escreve).
   */
  function organizarSimulada({ orientacao, transcricao, observacoes = [], rotear }) {
    const fonte = [orientacao, transcricao].filter(Boolean).join(". ");
    const fs = frases(fonte); if (!fs.length) return null;
    const titulo = maiuscula(fs[0]).slice(0, 110);
    const locais = observacoes.map((o) => `nº ${o.n} (${TIPO[o.tipo] || "marcação"} em x ${Math.round(o.caixa.x0)}–${Math.round(o.caixa.x1)}, y ${Math.round(o.caixa.y0)}–${Math.round(o.caixa.y1)})`);
    // frase que diz que algo está certo vira critério de MANTER (não é pedido de mudança)
    const criterios = fs.map((f) => (/\b(está cert[ao]|está ok|está bom|manter|não mexer)\b/i.test(f) ? "Manter: " + f.replace(/^e\s+/i, "") : maiuscula(f.replace(/^e\s+/i, "")))).slice(0, 6);
    criterios.push("Fora das regiões marcadas, a tela continua igual à versão analisada");
    const urg = /\b(urgente|bloqueia|não funciona|parado|erro grave)\b/i.test(fonte), alta = /\b(importante|logo|hoje|prioridade)\b/i.test(fonte);
    const r = rotear ? rotear(fonte) : { destino: "D6", motivo: "interface" };
    return { titulo: titulo.length >= 5 ? titulo : "Ajuste visual na tela marcada", descricao: `Pedido do Renato sobre as observações ${locais.join("; ")}. ${maiuscula(fontesResumo(orientacao, transcricao))}`.slice(0, 3900),
      criterios, prioridade: urg ? "urgente" : alta ? "alta" : "normal", destino: r.destino, motivo_destino: r.motivo };
  }
  const fontesResumo = (o, t) => [o ? "Escrito: “" + o + "”." : "", t ? "Falado (transcrição): “" + t + "”." : ""].filter(Boolean).join(" ");

  const api = { criarIAPSimulada, organizarSimulada };
  if (NODE) module.exports = api; else raiz.SimulacaoIAJoana = api;
})(typeof globalThis !== "undefined" ? globalThis : this);
