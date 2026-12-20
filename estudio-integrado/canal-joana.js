/* Canal da Joana · contrato visual com o D4 (Demanda nº 20, 2ª missão, D8).
 * O D4 é o responsável pela comunicação com a Joana. Este arquivo NÃO implementa essa comunicação: ele fixa o
 * CONTRATO que a tela espera (estados, mensagens, protocolo) e traz só um adaptador SIMULADO para a demonstração.
 * O adaptador real do D4 entra no lugar do simulado com a mesma forma (ver CONTRATO-VISUAL-D4.md).
 */
(function (raiz) {
  "use strict";
  // Estados que a tela sabe mostrar (selo no compositor e no cabeçalho da conversa).
  const ESTADOS_CANAL = {
    ao_vivo:      { rotulo: "Joana ao vivo",            cor: "ok", nota: "A Joana responde nesta conversa em instantes." },
    assincrono:   { rotulo: "Joana · resposta agendada", cor: "az", nota: "A mensagem fica registrada com protocolo; a Joana responde na próxima rodada." },
    indisponivel: { rotulo: "Joana indisponível",        cor: "ag", nota: "A mensagem fica guardada e segue quando o canal voltar." },
    simulado:     { rotulo: "Joana simulada",            cor: "",   nota: "Protótipo: as respostas são geradas aqui, sem a Joana real." },
  };
  // Situação de cada mensagem enviada à Joana (bolha do usuário).
  const SITUACAO_MSG = { na_fila: "na fila de saída", recebida: "recebida pela Joana", respondida: "respondida" };

  /* Forma que o adaptador do D4 deve ter (todas as funções devolvem Promise):
   *   estado()                                   -> "ao_vivo" | "assincrono" | "indisponivel"
   *   enviar({ projeto, pessoa, texto, anexos, chave }) -> { protocolo, recebida_em }      (chave = idempotência)
   *   novidades({ projeto, pessoa, desde })      -> [{ id, de:"joana", texto, em, sugestao?:{titulo,descricao,criterios[]}, protocolo? }]
   * Regras: a mesma chave nunca gera duas mensagens; a Joana não emite ordem nem aprova pela tela; a tela não guarda credencial.
   */
  const CONTRATO = { versao: "sol.canal-joana/1", funcoes: ["estado", "enviar", "novidades"], estados: Object.keys(ESTADOS_CANAL).filter((k) => k !== "simulado") };

  // Adaptador simulado: transforma o texto da pessoa numa sugestão de demanda (título, descrição e critérios).
  function sugerir(texto) {
    const t = String(texto || "").replace(/\s+/g, " ").trim();
    const frases = t.split(/(?<=[.?!])\s+/).map((x) => x.replace(/[.?!]+$/, "").trim()).filter(Boolean);
    let titulo = (frases[0] || t).replace(/^(joana,?\s*)?(eu\s+)?(preciso|precisamos|queria|quero|gostaria)( de)?\s*/i, "");
    titulo = titulo.charAt(0).toUpperCase() + titulo.slice(1);
    if (titulo.length > 70) titulo = titulo.slice(0, 67).replace(/\s+\S*$/, "") + "…";
    const criterios = frases.slice(1).flatMap((f) => f.split(/;|,? e (?=[a-zà-ú])/i)).map((x) => x.trim()).filter((x) => x.length > 6).slice(0, 5)
      .map((x) => x.replace(/^(ele|ela|isso|deve|tem que|precisa)\s+(deve\s+)?/i, "").replace(/^./, (c) => c.toUpperCase()));
    return { titulo: titulo || "Nova demanda", descricao: t, criterios: criterios.length ? criterios : ["Funciona como descrito na conversa"] };
  }
  function responder(msg, protocolo) {
    const s = sugerir(msg.texto);
    const nAnexos = (msg.anexos || []).length;
    return {
      texto: `Recebi (protocolo ${protocolo}).${nAnexos ? ` Vi ${nAnexos} anexo(s).` : ""} Montei uma proposta de demanda com ${s.criterios.length} critério(s) de aceite. Confira e, se estiver certo, transforme em demanda: eu analiso assim que chegar.`,
      sugestao: s,
    };
  }
  const API = { ESTADOS_CANAL, SITUACAO_MSG, CONTRATO, JoanaSimulada: { estado: () => "simulado", sugerir, responder } };
  if (typeof module !== "undefined" && module.exports) module.exports = API; else raiz.CanalJoana = API;
})(typeof globalThis !== "undefined" ? globalThis : this);
