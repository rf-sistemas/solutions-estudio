/* Canal da Joana · contrato visual com o D4 (Demanda nº 20, D8). Atualizado na integração do canal (G-8 do parecer D5 1dacd07).
 * O D4 é o responsável pela comunicação com a Joana. Este arquivo NÃO implementa essa comunicação: ele fixa o CONTRATO que a tela
 * espera (estados do canal, situação de cada mensagem, situação do pedido) e traz só a Joana SIMULADA da demonstração antiga.
 * O canal verdadeiro é o adaptador do D4 (sol.canal-joana/1 sobre estudio.joana/2 2.2.0 + banco estudio_joana/4, @9835cf8),
 * ligado pela fila de saída em canal-d4/ (modo ?canal=d4). G-8: o estado "ao_vivo" saiu (o D4 nunca o devolve: a Joana responde
 * pelo conector, de forma assíncrona) e a situação do pedido no banco v4 tem um estado correspondente no núcleo do D8.
 */
(function (raiz) {
  "use strict";
  // Estados que a tela sabe mostrar (selo no compositor e no cabeçalho da conversa).
  const ESTADOS_CANAL = {
    assincrono:   { rotulo: "Joana · resposta agendada", cor: "az", nota: "A mensagem fica registrada com protocolo; a Joana responde na próxima rodada." },
    indisponivel: { rotulo: "Joana indisponível",        cor: "ag", nota: "A mensagem fica guardada e segue quando o canal voltar." },
    simulado:     { rotulo: "Joana simulada",            cor: "",   nota: "Protótipo: as respostas são geradas aqui, sem a Joana real." },
  };
  // Situação de cada mensagem enviada à Joana (bolha do usuário).
  const SITUACAO_MSG = { na_fila: "na fila de saída", recebida: "recebida pela Joana", respondida: "respondida", recusada: "não enviada (recusada)" };
  // Situação do pedido no banco v4 do D4 (estudio_joana._situacao) → estado do trabalho no núcleo do D8 (fluxo-core.js).
  // "aprovado" é o parecer da REVISÃO: na tela é informação; a aprovação do commit continua só do Renato (V-1/C-4 do parecer D3 966e5eb).
  const SITUACAO_D4 = { recebido: "enviada", aguardando_joana: "enviada", em_conversa: "em_analise", encaminhado: "pronta_para_ordem",
    em_execucao: "em_execucao", impedido: "impedida", entregue: "entregue", em_revisao: "em_revisao", correcao_solicitada: "correcao_solicitada", aprovado: "aguardando_teste" };   // D3 966e5eb (V-1/C-4): revisão aprovada é informação; o teste e a aprovação do Renato continuam
  const ROTULO_SITUACAO_D4 = { recebido: "Recebido", aguardando_joana: "Aguardando a Joana", em_conversa: "Em conversa com a Joana", encaminhado: "Encaminhado ao Maestro",
    em_execucao: "Em execução", impedido: "Impedido", entregue: "Entregue", em_revisao: "Em revisão", correcao_solicitada: "Correção pedida", aprovado: "Aprovado pela revisão" };

  /* Forma do adaptador do D4 (canal-joana-d4.mjs @9835cf8; todas as funções devolvem Promise):
   *   estado()                                          -> "assincrono" | "indisponivel"
   *   enviar({ projeto, pessoa, texto, anexos, chave, d6? }) -> { protocolo: "DEM-AAAAMMDD-XXXXXXXX", recebida_em }   (chave = idempotência)
   *   novidades({ projeto, pessoa, desde })             -> [{ id, de:"joana", texto, em, protocolo, tipo }]
   *   ligarTrabalho({ projeto, pessoa, trabalho })       -> { protocolo, trabalho }   (trabalho = número do núcleo do D8, ex.: AGD-20261221-0001)
   * Regras: a mesma chave nunca gera duas mensagens; a Joana não emite ordem nem aprova pela tela; a tela não guarda credencial;
   * o canal nunca chama o Motor pago; recusa (4xx) nunca aparece como enviada.
   */
  const CONTRATO = { versao: "sol.canal-joana/1", funcoes: ["estado", "enviar", "novidades", "ligarTrabalho"], estados: Object.keys(ESTADOS_CANAL).filter((k) => k !== "simulado"),
    d4: { contrato: "estudio.joana/2", versao: "2.2.0", banco: "estudio_joana/4", commit: "9835cf8", ramo: "claude/d4-joana-estudio-maestro" } };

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
  const API = { ESTADOS_CANAL, SITUACAO_MSG, SITUACAO_D4, ROTULO_SITUACAO_D4, CONTRATO, JoanaSimulada: { estado: () => "simulado", sugerir, responder } };
  if (typeof module !== "undefined" && module.exports) module.exports = API; else raiz.CanalJoana = API;
})(typeof globalThis !== "undefined" ? globalThis : this);
