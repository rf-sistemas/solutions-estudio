// r6 (ORD-20261225-PMC6TCRC; parecer D3 3N7YXV2B): contrato de execução. Sai sem pergunta só o comando explícito; o registro leva a autorização (seq + sha256 do pedido e da
//   mensagem que autoriza) e o banco a confere. Toda mensagem do titular é lida (op 'ler') antes do modelo: veto, desistência ou dúvida alcança o que veio antes, até sem tarefa (I-4).
//   "Prossiga" libera UM pedido, pelo id; havendo mais de um, pergunta qual (I-3).
// r5 (TSK-20261225-WR6XAD; parecer D3 KA0B2JD8): R-2 só o pedido simples oferece a ferramenta; o resto pergunta "Encaminho ao D1?" e só um "sim" sozinho,
//   na mensagem seguinte e ligado àquele pedido, emite. V-1 veto/adiamento sem pedido novo SUSPENDE o pedido parado (banco); só "prossiga" do titular retira.
// r4 (ORD-20261225-67FH8FQG): veto, revisão prévia ou dúvida não encaminham e dizem o motivo; situacaoReal() para afirmação recusada.
// r2 (ORD-20261225-V4HTV0Q6): emissão e disparo passam pela porta, sob a trava da intenção (M-1); cancelamento com o estado da Central (M-4);
//   ordem emitida e nunca acionada é retomada pela mesma cancela do D4, uma vez (M-5).
// v1.8.3: do pedido do titular a UMA tarefa e UMA ordem, com retorno à mesma conversa. O banco decide e guarda; aqui só se orquestra.
import { analisar, comando, temComando, confirmacao, leitura, alvosRetomada, poupados, MARCA_CONFIRMAR, MARCAS, pendencia, libera, liberaData, insiste, insisteData, querComecarDepois, referencia, pareceLiberar } from "./intencao.mjs"; import { motivoDoVeto } from "./veto.mjs";
import { bahia } from "./nucleo.mjs"; import { anunciaImagem } from "./imagens.mjs";
export const FERRAMENTA_ENCAMINHAR = {
  type: "function", name: "encaminhar_desenvolvimento", strict: true,
  description: "Registra o pedido de desenvolvimento DESTA mensagem do titular no Maestro (tarefa) e, se a Central puder, emite a ordem ao D1. Use só quando o titular PEDIU que algo seja desenvolvido, corrigido ou encaminhado. Não use para pergunta, ideia ou consulta. Quem executa, limites e permissões são fixos.",
  parameters: { type: "object", additionalProperties: false, required: ["titulo", "objetivo"], properties: {
    titulo: { type: "string", description: "o que desenvolver, em até 120 caracteres" },
    objetivo: { type: "string", description: "o que deve ficar pronto e como conferir, só com o que o titular disse" } } },
};
const sha = async (t) => [...new Uint8Array(await globalThis.crypto.subtle.digest("SHA-256", new TextEncoder().encode(String(t))))].map((x) => x.toString(16).padStart(2, "0")).join("");
/** r6: o contrato que o banco confere. por = "comando" (a própria mensagem) ou "confirmacao" (o "sim"); textos exatos, como foram analisados */
export const autorizacao = async (por, seq, texto, pedidoTexto = texto) => ({ por, seq: Number(seq), sha256: await sha(texto), pedido_sha256: await sha(pedidoTexto) });
const erro = (e) => String(e?.message || e).slice(0, 200), q = (t) => (bahia(t) ? bahia(t) + " (Bahia)" : "sem hora");
/** r5 R-2: a mensagem é um "sim" à pergunta que o SERVIDOR fez sobre o pedido imediatamente anterior? Devolve esse pedido, ou null.
 *  Exige: nenhuma outra mensagem do titular no meio; a última resposta da Joana termina com a marca daquele pedido; e o pedido, relido agora, ainda é ação. */
export function pedidoConfirmado(msg, conversa = []) { const p = pedidoPerguntado(msg, conversa); return p?.condicao ? null : p; }
/** r9 I-2: o pedido sobre o qual o servidor acabou de perguntar. Condicionado, traz a condição e aceita, entre a pergunta e agora, só respostas que não a resolveram ("sim", "O Bruno aprovou").
 *  r9.2: o mesmo para mais de uma condição e para data solta, cada uma com a sua pergunta; condição e data juntas não têm pergunta: o pedido é reenviado */
export function pedidoPerguntado(msg, conversa = []) {
  const antes = (conversa || []).filter((h) => Number(h.seq) < Number(msg.seq)).sort((a, b) => a.seq - b.seq); let k = antes.length - 1, joana = null;
  while (k >= 0 && antes[k].autor !== "solicitante") { if (!joana && antes[k].autor === "joana") joana = antes[k]; k--; }
  let P = antes[k]; if (!P || !joana) return null; const fim = String(joana.texto || "").trim().split("\n").pop(); let pend = null; const insisteEm = (t, x) => (pendencia(x)?.tipo === "data" ? insisteData(t) : insiste(t)) || referencia(t), marcaDe = (x) => { const m = MARCAS[pendencia(x.texto)?.tipo]; return m ? m(x.seq) : null; };
  if (!fim.includes(MARCA_CONFIRMAR(P.seq))) {
    const meio = []; while (k >= 0 && !(antes[k].autor === "solicitante" && marcaDe(antes[k]) && fim.endsWith(marcaDe(antes[k])))) { if (antes[k].autor === "solicitante") meio.push(antes[k].texto); k--; }
    P = antes[k]; if (!P || !meio.every((t) => insisteEm(t, P.texto))) return null; }
  if ((pend = pendencia(P.texto)) === null ? !fim.includes(MARCA_CONFIRMAR(P.seq)) : !(MARCAS[pend.tipo] && fim.endsWith(marcaDe(P)))) return null;   // o pedido condicionado nunca é confirmado pela pergunta comum
  const a = analisar(P.texto); if (!(a.classe === "acao" || (a.veto?.tipo === "duvida" && a.pediaAcao))) return null;
  return { seq: Number(P.seq), texto: String(P.texto || "").slice(0, 1200), integral: String(P.texto || ""), ...(pend ? { condicao: pend.trecho, tipo: pend.tipo } : {}) };
}
/** r9 I-2: o último pedido de ação do titular antes desta mensagem, se ele é condicionado e nada saiu dele */
const condicionadoAntes = (msg, conversa, itens) => { const P = (conversa || []).filter((h) => h.autor === "solicitante" && Number(h.seq) < Number(msg.seq) && !referencia(h.texto) && analisar(h.texto).classe === "acao").sort((a, b) => b.seq - a.seq)[0]; return P && pendencia(P.texto) && !itens.some((i) => i.seq === Number(P.seq)) ? P : null; };
const DESLIGADO = { recusa: { codigo: "desligado", motivo: "o encaminhamento pela Joana nativa está desligado" } };
/** r9.2: a pergunta certa para este pedido. Condição e data solta juntas: nada se pergunta, o pedido volta sem as duas dúvidas */
const pergunta = (seq, texto, motivo) => { const p = pendencia(texto); return p?.tipo === "ambas" ? { recusa: { codigo: "condicao_e_data", motivo: `o pedido traz condição («${p.trecho}») e uma data que pode ser o prazo ou o dia de começar («${p.data}»). Com a condição resolvida, envie o pedido de novo com "Encaminhe ao D1:", sem a condição e, se houver prazo, escrito "até" a data` } }
  : { confirmar: { seq, ...(p ? { condicao: p.trecho, tipo: p.tipo } : motivo ? { motivo } : {}) } }; };
/** r9.3 (IMG-01): pedido com imagem encaminha, mas nunca às cegas. A Joana escreve o objetivo a partir do que viu: anexo do pedido (ou da mensagem que o confirma) que não chegou a ela segura o envio.
 *  Devolve a recusa ou a pergunta, ou null. im = null: chamada sem o verificador de imagens (só o texto, como antes) */
function semVer(im, msg, texto, conf, conversa) {
  if (!im) return null; const seq = conf?.seq ?? Number(msg.seq), recusa = (codigo, motivo) => ({ recusa: { codigo, motivo } }), DENOVO = 'envie o pedido de novo com "Encaminhe ao D1:"';
  if (im.falhou) return recusa("anexos_nao_verificados", `não consegui verificar se este pedido tem imagens; ${DENOVO}`);
  const cegos = im.anexos.filter((a) => [seq, Number(msg.seq)].includes(Number(a.seq)) && !a.vista);
  if (cegos.length) return recusa("anexo_nao_visto", `não consegui ver ${cegos.slice(0, 3).map((a) => a.nome).join(", ")}${cegos.length > 3 ? ` e mais ${cegos.length - 3}` : ""}, da mensagem ${[...new Set(cegos.map((a) => a.seq))].join(" e ")}; ${DENOVO} e a imagem em PNG, JPG ou WEBP, ou sem o anexo`);
  const temImagem = im.anexos.some((a) => Number(a.seq) === seq), anunciou = !temImagem && anunciaImagem(conf ? conf.integral : texto);
  if (!conf) return anunciou ? { confirmar: { seq, motivo: SEM_IMAGEM } } : null;
  // a consulta alcança as 2 mensagens anteriores do titular; pedido mais antigo que isso, numa conversa com imagem antiga, não dá para conferir
  if (im.antigas > 0 && !im.anexos.some((a) => Number(a.seq) <= seq) && conversa.filter((h) => h.autor === "solicitante" && Number(h.seq) > seq && Number(h.seq) < Number(msg.seq)).length > 1) return recusa("anexos_nao_verificados", `o pedido da mensagem ${seq} ficou para trás e não consegui conferir se ele tinha imagem; ${DENOVO}`);
  return anunciou && conf.condicao ? recusa("imagem_nao_chegou", `o pedido da mensagem ${seq} fala de uma imagem que não chegou; ${DENOVO} e a imagem`) : null;   // na pergunta comum, a falta da imagem já foi dita
}
const SEM_IMAGEM = "a mensagem fala de uma imagem, mas nenhuma chegou com ela";
/** as imagens do pedido, para quem executa achar: mensagem e hash conferido. Sem o nome do arquivo, que é texto de fora */
const linhaImagens = (L) => { const S = [...new Set(L.map((a) => a.seq))]; return S.map((s) => { const h = [...new Set(L.filter((a) => a.seq === s).map((a) => a.sha256.slice(0, 16)))]; return `IMAGENS DO PEDIDO (vistas pela Joana): ${h.length} na mensagem ${s} do Estúdio, sha256 iniciado em ${h.join(", ")}`; }).join("\n"); };
const MSG_NOVA = /mensagem nova do titular/;
export function criarEncaminhador({ rpc, emitir, espera = (ms) => new Promise((ok) => setTimeout(ok, ms)), tentativas = 6 }) {
  const porta = (op, p) => rpc("joana_encaminhar", { op, p });
  /** a única saída para a Central: cada chamada confere a reserva e a intenção na MESMA transação em que emite ou aciona */
  const portaDe = (id, reserva) => ({ emitir: (emissao) => porta("emitir_ordem", { id, reserva, emissao }), acionar: () => porta("acionar_ordem", { id, reserva }) });
  /** o que ainda depende de alguém: sem ordem, ou com ordem que a Central nunca acionou */
  const parada = (i) => ["aguardando", "emitindo"].includes(i.estado) || (i.estado === "emitida" && !i.ordem?.acionada_em);
  /** r6 I-4: mensagem nova ainda não lida segura a emissão. Quem a lê leva um instante: confere de novo por até 3 s; depois, quem lê a mensagem continua (preparar) */
  async function continuar(id) { for (let k = 1; ; k++) { const i = await tentar(id); if (k >= tentativas || i?.motivo_codigo !== "mensagem_nova" || i.suspensa) return i; await espera(500); } }
  /** tenta emitir a ordem da intenção; resposta perdida em qualquer ponto é reconciliada pelo que a Central tem */
  async function tentar(id) {
    const s = await porta("reservar_ordem", { id }); if (s?.status !== 200 && !s?.item) throw new Error(s?.erro || "sem resposta da porta"); if (!s.pode && !s.acionar) return s.item;
    const p = portaDe(id, s.reserva);
    let motivo = null; try { motivo = (s.acionar ? (emitir.retomar ? await emitir.retomar(s.acionar, p) : { motivo: "a retomada não está disponível nesta função" }) : await emitir(s.ordem, p))?.motivo ?? null; } catch (e) { motivo = "falha na emissão: " + erro(e); }
    const f = () => porta("concluir_ordem", { id, reserva: s.reserva, motivo });
    let c; try { c = await f(); } catch { c = await f(); }
    if (!c?.item) throw new Error(c?.erro || "resultado não gravado"); return c.item;
  }
  async function registrar(msg, a) {
    const im = msg.imagens?.length ? "\n\n" + linhaImagens(msg.imagens) : "", objetivo = im ? String(a?.objetivo || "").slice(0, 1490 - im.length) + im : String(a?.objetivo || "").slice(0, 2000);   // o banco guarda até 1500
    const f = () => porta("registrar", { protocolo: msg.protocolo, seq: msg.seq, titulo: String(a?.titulo || "").slice(0, 200), objetivo, autorizacao: msg.autorizacao ?? null });
    const recusa = (e) => /RECUSA_ENCAMINHAR: (.*)/.exec(String(e?.message))?.[1];   // o banco desfez tudo: é recusa certa, não resposta perdida
    let r; try { r = await f(); } catch (e) { const m = recusa(e); if (m) return { recusa: { codigo: "encaminhamento_recusado", motivo: m.slice(0, 300) } }; r = await f(); }   // repetir é seguro: a mesma mensagem devolve a mesma tarefa
    if (r?.item) { try { return { item: await continuar(r.item.id) }; } catch (e) { return { item: r.item, incerto: erro(e) }; } }
    return { recusa: { codigo: r?.codigo || "recusado", motivo: r?.erro || "recusado" } };
  }
  return {
    portaDe,
    /** antes do modelo: lê a situação, classifica a mensagem e termina o que já estava registrado para ela */
    async preparar(msg, texto, conversa = [], imagens = null) {
      let { classe, veto, pedia, pediaAcao } = analisar(texto), s; const per = pedidoPerguntado(msg, conversa), conf = per && (per.tipo === "data" ? liberaData(texto, per.integral) : per.condicao ? libera(texto, per.integral) : confirmacao(texto)) ? per : null, falta = per?.condicao && !conf && ((per.tipo === "data" ? insisteData(texto) : insiste(texto)) || referencia(texto)) ? per : null, depois = per?.tipo === "data" && !conf && !falta && !comando(texto) && querComecarDepois(texto) ? per : null;   // r5; r9 I-2: condição pendente só sai com libera()
      try { s = await porta("situacao", { protocolo: msg.protocolo, seq: msg.seq }); } catch (e) { return { classe, indisponivel: erro(e), oferecer: false, itens: [], resultado: classe === "acao" ? { recusa: { codigo: "indisponivel", motivo: "o registro de encaminhamentos não respondeu" } } : null }; }
      if (s?.status !== 200) return { classe, indisponivel: String(s?.erro || s?.status), oferecer: false, itens: [], resultado: null };
      if (classe === "consulta" && !conf && !falta && !depois) ({ classe, veto, pedia, pediaAcao } = analisar(texto, { pendentes: (s.itens || []).filter(parada).map((i) => i.titulo) }));   // "prossiga com o filtro"
      const e = { classe, ligado: s.ligado, autorizado: s.autorizado, itens: s.itens || [], oferecer: false, resultado: null };
      if (!s.autorizado) { if (classe === "acao") e.resultado = { recusa: { codigo: "nao_titular", motivo: "só o titular encaminha desenvolvimento por aqui" } }; return e; }
      // r6 I-4: a leitura desta mensagem é gravada ANTES de qualquer outra coisa, haja tarefa ou não. Veto e dúvida suspendem o que está parado; a desistência se grava na própria op
      const parados = e.itens.filter((i) => parada(i) && i.seq < msg.seq), efeito = conf || falta || depois ? "nenhum" : leitura(texto, { pendentes: parados.map((i) => i.titulo) }); let tambem = null;
      if (efeito !== "desistencia") {
        const f = async () => { const d = await porta("ler", { protocolo: msg.protocolo, seq: msg.seq, efeito, poupar: efeito === "nenhum" ? [] : poupados(texto, parados) }); if (d?.status !== 200) throw new Error(d?.erro || "sem resposta da porta"); return d; };
        let d = null; try { try { d = await f(); } catch { d = await f(); } } catch (x) { if (efeito !== "nenhum" && parados.length) tambem = { incerto: erro(x) }; }   // sem leitura gravada, o banco segura o que veio antes: falha fechada
        if (d) { e.itens = d.itens || e.itens; if (d.suspensas?.length || (efeito === "veto" && d.ativas?.length)) tambem = { suspensas: d.suspensas, ativas: d.ativas, duvida: efeito === "duvida" }; } }
      const dizer = (x) => { e.resultado = tambem ? { ...x, tambem: { suspensao: tambem } } : x; };
      /** r9.3: a única porta para oferecer a ferramenta; anexo não conferido segura aqui */
      const oferecer = (aut) => { const x = semVer(imagens, msg, texto, conf, conversa); if (x) return dizer(x); e.oferecer = true; e.autorizacao = aut; e.imagens = (imagens?.anexos || []).filter((a) => a.vista && [conf?.seq, Number(msg.seq)].includes(Number(a.seq))); };
      const trocar = (i) => { e.itens = [i, ...e.itens.filter((x) => x.id !== i.id)]; };
      const seguir = async (i) => { try { const n = await continuar(i.id); trocar(n); e.resultado = { item: n }; } catch (x) { e.resultado = { item: i, incerto: erro(x) }; } };
      const desta = e.itens.find((i) => i.seq === msg.seq || (conf && i.seq === conf.seq));   // r5: "sim" repetido não registra outra vez
      if (desta) { if (parada(desta) && !desta.suspensa) await seguir(desta); else e.resultado = { item: desta }; return e; }   // reentrega: não registra outra vez
      if (conf) {   // r5 R-2: o "sim" do titular ao pedido da mensagem anterior
        if (s.ligado !== true) e.resultado = DESLIGADO;
        else if (s.projeto_ok !== true) e.resultado = { recusa: { codigo: "projeto", motivo: `o projeto ${s.projeto} não está liberado para encaminhamento pela Joana nativa` } };
        else { e.classe = "acao"; oferecer(await autorizacao(conf.condicao ? "condicao" : "confirmacao", msg.seq, texto, conf.integral)); if (e.oferecer) e.confirmado = conf; if (conf.condicao) conf.resposta = String(texto).slice(0, 200); }
        return e; }
      if (falta) { e.classe = "acao"; e.resultado = s.ligado !== true ? DESLIGADO : { confirmar: { seq: falta.seq, condicao: falta.condicao, tipo: falta.tipo } }; return e; }   // r9 I-2: "sim" não dispensa a condição; r9.2: nem todas elas, nem a dúvida da data
      if (depois) { e.classe = "acao"; e.resultado = s.ligado !== true ? DESLIGADO : { recusa: { codigo: "data_de_inicio", motivo: `a data do pedido da mensagem ${depois.seq} («${depois.condicao}») é a de começar, e a Joana não agenda início. No dia, envie o pedido de novo com "Encaminhe ao D1:", sem a data` } }; return e; }
      if (s.ligado !== true && (temComando(texto) || referencia(texto) || pareceLiberar(texto))) { e.classe = "acao"; e.resultado = DESLIGADO; return e; }   // r9.2: manda encaminhar, em qualquer forma: só o texto fixo
      if (s.ligado === true && (referencia(texto) || pareceLiberar(texto))) { const P = condicionadoAntes(msg, conversa, e.itens);   // a conversa já seguiu: não há pergunta aberta a que responder
        if (P) { e.classe = "acao"; dizer({ recusa: { codigo: "condicao_pendente", motivo: pendencia(P.texto).tipo === "data" ? `o pedido da mensagem ${P.seq} traz uma data que pode ser o prazo ou o dia de começar («${pendencia(P.texto).trecho}») e a conversa já seguiu; envie o pedido de novo com "Encaminhe ao D1:" e o prazo escrito "até" a data, ou sem a data` : `o pedido da mensagem ${P.seq} traz uma condição («${pendencia(P.texto).trecho}») e a conversa já seguiu; se ela foi cumprida ou dispensada, envie o pedido de novo com "Encaminhe ao D1:", sem a condição` } }); return e; } }
      if (classe === "desistir") {   // o banco cancela o que não tem ordem e diz o que segue ativo; repetir a mesma mensagem dá o mesmo resultado
        const f = async () => { const d = await porta("desistir", { protocolo: msg.protocolo, seq: msg.seq, poupar: poupados(texto, parados) }); if (d?.status !== 200) throw new Error(d?.erro || "sem resposta da porta"); return d; };
        let d; try { try { d = await f(); } catch { d = await f(); } } catch (x) { e.resultado = { desistencia: { incerto: erro(x) } }; return e; }
        if (!s.ligado && !e.itens.length) return e;
        e.itens = d.itens; e.resultado = { desistencia: { canceladas: d.canceladas, ativas: d.ativas, encerradas: d.encerradas } }; return e; }
      if (classe === "retomar") {   // r6 I-3: um pedido por vez, pelo id. O banco confere que a mensagem é do titular, posterior ao veto, e libera só este
        const agora = e.itens.filter(parada), alvos = alvosRetomada(texto, agora);
        if (agora.length && alvos.length !== 1) { e.resultado = { escolher: { itens: alvos.length ? alvos : agora } }; return e; }
        let p = alvos[0] || e.itens.find((i) => i.estado === "emitida"); if (!p) return e;
        if (parada(p)) { const g = async () => { const r = await porta("liberar", { protocolo: msg.protocolo, seq: msg.seq, id: p.id, sha256: await sha(texto) }); if (r?.status !== 200) throw Object.assign(new Error(r?.erro || "sem resposta da porta"), { certa: !!r?.status }); return r.item; };
          try { try { p = await g(); } catch (x) { if (x.certa) throw x; p = await g(); } trocar(p); } catch (x) { e.resultado = x.certa ? { recusa: { codigo: "nao_liberado", motivo: x.message } } : { item: p, incerto: "a retomada não pôde ser registrada (" + erro(x) + ")" }; return e; } }
        await seguir(p); return e; }
      if (classe === "exclusiva") { dizer({ recusa: { codigo: "autorizacao_exclusiva", motivo: "implantar, publicar, aprovar, abrir janela, liberar acesso ou gastar é ato exclusivo do titular no Estúdio (passkey)" } }); return e; }
      // r5 V-1 / r6 I-4: veto, adiamento ou dúvida já gravados acima; aqui só o que a resposta diz. Com pedido novo na mesma mensagem, as duas coisas são ditas
      if (tambem && !(veto && pediaAcao) && classe !== "acao") { e.resultado = { suspensao: tambem }; return e; }
      if (efeito === "veto" && !pediaAcao && s.ligado && !parados.length) { e.resultado = { suspensao: { suspensas: [], ativas: [] } }; return e; }
      // r6 I-4: quem esperava só esta leitura continua daqui, sem novo "sim"
      if (efeito === "nenhum") for (const i of e.itens.filter((x) => x.motivo_codigo === "mensagem_nova" && !x.suspensa && x.seq < msg.seq)) { try { trocar(await continuar(i.id)); } catch { /* o sinal do banco continua valendo */ } }
      if (veto && pedia && !s.ligado) { e.classe = "acao"; e.resultado = DESLIGADO; return e; }   // r9.2: desligado, nem a recusa por veto promete depois
      if (veto && pedia && s.ligado) {
        if (veto.tipo === "duvida" && pediaAcao && s.projeto_ok) { dizer(pergunta(msg.seq, texto, `não ficou claro se "${veto.trecho.replace(/"/g, "").slice(0, 90)}" descreve o que desenvolver ou pede para não encaminhar`)); return e; }   // r5: dúvida vira pergunta, não recusa
        dizer({ recusa: { codigo: veto.tipo === "duvida" ? "ambigua" : "veto_do_titular", motivo: motivoDoVeto(veto) } }); return e; }   // r4 R-2: nada sai, e a resposta diz por quê
      const cmd = comando(texto); if (classe !== "acao" && !cmd) return e; e.classe = "acao";
      if (!s.ligado) e.resultado = DESLIGADO;
      else if (!s.projeto_ok) e.resultado = { recusa: { codigo: "projeto", motivo: `o projeto ${s.projeto} não está liberado para encaminhamento pela Joana nativa` } };
      else if (cmd) oferecer(await autorizacao("comando", msg.seq, texto));   // r6: só o comando explícito sai sem pergunta
      else dizer(pergunta(msg.seq, texto, imagens && !imagens.falhou && !imagens.anexos.some((a) => Number(a.seq) === Number(msg.seq)) && anunciaImagem(texto) ? SEM_IMAGEM : temComando(texto) ? "o texto do pedido traz ressalva, condição ou fala do próprio envio" : null));
      return e;
    },
    async executar(msg, a) { try { return await registrar(msg, a); } catch (e) { return { recusa: { codigo: "incerto", motivo: "o registro não respondeu; a conferência falhou (" + erro(e) + ")" } }; } },
    /** retomada pelo SINAL do banco (janela aberta depois, ou resposta perdida). Quem chama é decisão de implantação; nada aqui agenda */
    async retomar() { const r = await porta("retomaveis", {}), feitos = []; for (const i of r?.itens || []) { try { feitos.push(await continuar(i.id)); } catch (e) { feitos.push({ id: i.id, erro: erro(e) }); } } return feitos; },
  };
}
const aberta = (i) => ["pendente", "acionada", "recebida", "em_execucao", "impedida"].includes(i?.ordem?.estado);
const linha = (i) => `mensagem ${i.seq} · ${i.tarefa ? "tarefa " + i.tarefa : "sem tarefa"} · ` + (i.ordem ? `ordem ${i.ordem.codigo} (${i.ordem.para}) · estado na Central: ${i.ordem.estado}${i.ordem.acionada_em ? " · acionada em " + q(i.ordem.acionada_em) : " · sem acionamento aceito"}${i.ordem.ultima_fase ? ` · última fase ${i.ordem.ultima_fase.fase} em ${q(i.ordem.ultima_fase.em)}` : ""}` : "NENHUMA ordem emitida")
  + (i.retorno ? ` · retorno: ${i.retorno.tipo} em ${q(i.retorno.em)}` : "") + (i.motivo ? ` · motivo: ${i.motivo}` : "") + (i.suspensa ? ` · SUSPENSO pelo titular na mensagem ${i.suspensa.mensagem} (só "prossiga" retoma)` : "") + (i.estado === "cancelada" ? (aberta(i) ? " · o titular desistiu, mas a ordem NÃO está cancelada na Central" : " · CANCELADO pelo titular") : "");
/** seção do pedido ao modelo */
export function textoEncaminhamentos(e) {
  if (!e) return null; if (e.indisponivel) return "ENCAMINHAMENTOS DESTE PEDIDO: indisponíveis agora — não afirme que algo foi ou não foi encaminhado.";
  if (!e.autorizado) return "ENCAMINHAMENTOS: só o titular encaminha desenvolvimento por aqui. Não encaminhe nem prometa.";
  const L = [e.itens.length ? "ENCAMINHAMENTOS DESTE PEDIDO (lidos agora na Central; só isto está confirmado):" : "ENCAMINHAMENTOS DESTE PEDIDO: nenhum."]; for (const i of e.itens) L.push(`- ${i.titulo} · ${linha(i)}`);
  if (e.oferecer && e.confirmado?.tipo === "data") L.push(`O pedido da mensagem ${e.confirmado.seq} trazia uma data em dúvida («${e.confirmado.condicao}») e o titular esclareceu: «${String(e.confirmado.resposta || "").replace(/[«»]/g, "")}». O pedido: «${e.confirmado.texto.replace(/[«»]/g, "")}». Chame encaminhar_desenvolvimento agora com ESSE pedido (título e objetivo só com o que ele disse, com a data como ele esclareceu), sem pedir outra confirmação.`);
  else if (e.oferecer && e.confirmado?.condicao) L.push(`O pedido da mensagem ${e.confirmado.seq} trazia uma condição e o titular respondeu que ela está resolvida («${String(e.confirmado.resposta || "").replace(/[«»]/g, "")}»). O pedido: «${e.confirmado.texto.replace(/[«»]/g, "")}». Chame encaminhar_desenvolvimento agora com ESSE pedido (título e objetivo só com o que ele disse), sem pedir outra confirmação.`);
  else if (e.oferecer && e.confirmado) L.push(`O titular respondeu "sim" à sua pergunta sobre o pedido da mensagem ${e.confirmado.seq}: «${e.confirmado.texto.replace(/[«»]/g, "")}». Chame encaminhar_desenvolvimento agora com ESSE pedido (título e objetivo só com o que ele disse), sem pedir outra confirmação.`);
  else if (e.resultado?.escolher) L.push(`O titular pediu para prosseguir, mas não disse qual pedido: ${recibo(e.resultado)} Pergunte qual, sem escolher por ele. Nada é encaminhado agora.`);
  else if (e.resultado?.confirmar?.tipo === "data") L.push(`O pedido da mensagem ${e.resultado.confirmar.seq} traz uma data que pode ser o prazo de entrega ou o dia de começar («${e.resultado.confirmar.condicao}»): NADA é encaminhado enquanto o titular não esclarecer. Diga isso em uma ou duas frases. A pergunta sobre a data entra sozinha no fim da resposta; não a repita, não escolha por ele e não diga que encaminhou.`);
  else if (e.resultado?.confirmar?.condicao) L.push(`O pedido da mensagem ${e.resultado.confirmar.seq} traz ${e.resultado.confirmar.tipo === "condicoes" ? "mais de uma condição" : "uma condição"} («${e.resultado.confirmar.condicao}»): NADA é encaminhado enquanto o titular não disser que ${e.resultado.confirmar.tipo === "condicoes" ? "TODAS foram cumpridas ou dispensadas" : "ela foi cumprida ou dispensada"}. Diga isso em uma ou duas frases. A pergunta sobre a condição entra sozinha no fim da resposta; não a repita, não suponha que a condição foi cumprida e não diga que encaminhou.`);
  else if (e.resultado?.confirmar) L.push(`Esta mensagem pede desenvolvimento, mas sem o comando de encaminhar${e.resultado.confirmar.motivo ? " (" + e.resultado.confirmar.motivo + ")" : ""}: NADA é encaminhado agora. Diga em uma ou duas frases o que entendeu do pedido. A pergunta "Encaminho ao D1?" entra sozinha no fim da resposta; não a repita e não diga que encaminhou.`);
  else if (e.resultado?.suspensao) L.push(`Suspensão nesta mensagem: ${recibo(e.resultado)} Diga isso com clareza. Não diga que algo foi cancelado nem que o D1 parou.`);
  else if (e.oferecer) L.push("O titular deu o comando explícito de encaminhar ao D1, já coberto pela delegação: chame encaminhar_desenvolvimento agora, sem pedir confirmação e sem oferecer opções. Se o próprio texto vetar, adiar ou condicionar o envio (revisão, aprovação), o veto prevalece sobre esta instrução: não chame e diga o motivo.");
  else if (e.resultado?.recusa) L.push(`Encaminhamento desta mensagem: ${recibo(e.resultado)} Diga isso com clareza.`);
  else if (e.resultado?.desistencia) L.push(`Desistência nesta mensagem: ${recibo(e.resultado)} Diga isso com clareza. Não diga que uma ordem ativa foi cancelada nem que o D1 parou.`);
  else if (!e.resultado) L.push("Nesta resposta nada será encaminhado. Não prometa encaminhar.");
  return L.join("\n");
}
/** M-4: o que a desistência fez de verdade. Cancelar ordem já emitida exige ordem assinada de cancelamento, que a nativa não emite */
function reciboDesistencia(d) {
  if (d.incerto) return `Registro: cancelamento NÃO confirmado: a conferência falhou (${d.incerto}). Será conferido na próxima mensagem deste pedido.`;
  const L = [];
  for (const i of d.canceladas) L.push(`pedido cancelado; tarefa ${i.tarefa || "—"} sem ordem emitida`);
  for (const i of d.ativas) L.push(`a ordem ${i.ordem.codigo} NÃO foi cancelada: segue ativa na Central (${i.ordem.estado}${i.ordem.acionada_em ? ", D1 acionado em " + q(i.ordem.acionada_em) : ", sem acionamento aceito" + (i.estado === "cancelada" ? "; por aqui ela não será mais acionada" : "")}). Para cancelá-la é preciso uma ordem assinada de cancelamento, pelo painel da Central ou pela Joana do ChatGPT`);
  if (!L.length) for (const i of d.encerradas) L.push(`nada a cancelar: a ordem ${i.ordem.codigo} já está ${i.ordem.estado} na Central`);
  return "Registro: " + (L.join("; ") || "não há encaminhamento ativo neste pedido para cancelar") + ".";
}
/** r4 R-3: o que o registro mostra de verdade, para quando uma afirmação foi recusada. Só leitura; tema = o assunto da pergunta */
export function situacaoReal(e) {
  if (!e || e.indisponivel) return "Registro: a situação dos encaminhamentos não pôde ser lida agora; não é possível confirmar.";
  if (!e.autorizado) return "Registro: a situação dos encaminhamentos só é informada ao titular.";
  if (!e.itens.length) return "Registro: não há tarefa nem ordem registrada pela Joana nativa neste pedido.";
  const L = e.itens.slice(0, 3).map((i) => `${i.titulo}: ${linha(i)}`); return `Registro (lido agora): ${L.join("; ")}${e.itens.length > 3 ? `; e mais ${e.itens.length - 3}` : ""}.`.replace(/\.\.$/, ".");
}
/** linha final da resposta, escrita pelo servidor e não pelo modelo */
/** r5 V-1: o que a suspensão fez de verdade. r6: por id, com a frase que retoma cada um */
const retomeAssim = (i) => `"prossiga com o pedido da mensagem ${i.seq}"`;
function reciboSuspensao(d) {
  if (d.incerto) return `Registro: suspensão NÃO confirmada: a conferência falhou (${d.incerto}). Nada foi emitido por esta mensagem; será conferido na próxima.`;
  const L = d.suspensas.map((i) => (d.duvida ? `não ficou claro se a sua mensagem muda o pedido parado «${i.titulo}»; por segurança, a ` : "") + `tarefa ${i.tarefa || "—"} suspensa: nada será emitido nem acionado até você dizer "prossiga"` + (i.seq ? ` (${retomeAssim(i)})` : ""));
  for (const i of d.ativas) L.push(`a ordem ${i.ordem.codigo} NÃO foi suspensa: já está ${i.ordem.estado} na Central${i.ordem.acionada_em ? " (D1 acionado em " + q(i.ordem.acionada_em) + ")" : ""}; para pará-la é preciso uma ordem assinada de cancelamento`);
  return "Registro: " + (L.join("; ") || "não há pedido parado para suspender; o seu \"não\" ficou gravado e vale para tudo o que você autorizou antes desta mensagem e ainda não saiu") + ".";
}
export function recibo(r) {
  if (!r) return null; if (r.tambem) return `${recibo(r.tambem)}\n${recibo({ ...r, tambem: null })}`;   // a pergunta, quando houver, fica na última linha
  if (r.escolher) return `Registro: nada foi retomado: há ${r.escolher.itens.length === 1 ? "um pedido parado, e não é o que você citou" : r.escolher.itens.length + " pedidos parados e não ficou claro qual"}. Diga ${r.escolher.itens.map((i) => `${retomeAssim(i)} (${i.titulo})`).join(" ou ")}.`;
  if (r.desistencia) return reciboDesistencia(r.desistencia); if (r.suspensao) return reciboSuspensao(r.suspensao);
  if (r.confirmar?.condicao) { const t = r.confirmar.tipo || "condicao"; return `Registro: nada foi encaminhado ainda: o pedido traz ${{ condicao: "uma condição", condicoes: "mais de uma condição, ou texto junto dela", data: "uma data em dúvida" }[t]} («${r.confirmar.condicao}»). ${MARCAS[t](r.confirmar.seq)}`; }   // r9 I-2; r9.2
  if (r.confirmar) return `Registro: nada foi encaminhado ainda${r.confirmar.motivo ? " (" + r.confirmar.motivo + ")" : ""}. Para ir direto, comece com "Encaminhe ao D1:". ${MARCA_CONFIRMAR(r.confirmar.seq)}`; if (["incerto", "indisponivel"].includes(r.recusa?.codigo)) return `Registro: encaminhamento NÃO confirmado: ${r.recusa.motivo}. Será conferido na próxima mensagem deste pedido.`;
  if (r.recusa) return `Registro: NÃO encaminhado. Motivo: ${r.recusa.motivo}.`;
  const i = r.item; if (r.incerto) return `Registro: tarefa ${i.tarefa} criada; situação da ordem NÃO confirmada (a última conferência falhou). Será conferida na próxima mensagem deste pedido.`;
  if (i.estado === "cancelada") return `Registro: pedido cancelado; tarefa ${i.tarefa || "—"} sem ordem emitida.`;
  if (["cancelada", "recusada", "concluida"].includes(i.ordem?.estado)) return `Registro: tarefa ${i.tarefa}; a ordem ${i.ordem.codigo} está ${i.ordem.estado} na Central.`;
  if (i.suspensa && !i.ordem?.acionada_em) return `Registro: tarefa ${i.tarefa} suspensa pela sua mensagem ${i.suspensa.mensagem}: nada será emitido nem acionado até você dizer ${retomeAssim(i)}.`;   // r6
  if (i.ordem?.acionada_em) return `Registro: tarefa ${i.tarefa}; ordem ${i.ordem.codigo} emitida e D1 acionado em ${q(i.ordem.acionada_em)}. O retorno do D1 e do D3 aparece nesta conversa.`;
  if (i.ordem) return `Registro: tarefa ${i.tarefa}; ordem ${i.ordem.codigo} emitida, mas o D1 ainda NÃO foi acionado. Motivo: ${String(i.motivo || "não informado").replace(/\.$/, "")}.`;
  return `Registro: tarefa ${i.tarefa} criada; NENHUMA ordem emitida. Motivo: ${String(i.motivo || "não informado").replace(/\.$/, "")}.`;
}
export const prova = (r) => ({ tarefa: !!r?.item?.tarefa, ordem: !!r?.item?.ordem?.acionada_em });
