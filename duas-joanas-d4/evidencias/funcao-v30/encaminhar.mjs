// r6 (ORD-20261225-PMC6TCRC; parecer D3 3N7YXV2B): contrato de execução. Sai sem pergunta só o comando explícito; o registro leva a autorização (seq + sha256 do pedido e da
//   mensagem que autoriza) e o banco a confere. Toda mensagem do titular é lida (op 'ler') antes do modelo: veto, desistência ou dúvida alcança o que veio antes, até sem tarefa (I-4).
//   "Prossiga" libera UM pedido, pelo id; havendo mais de um, pergunta qual (I-3).
// r5 (TSK-20261225-WR6XAD; parecer D3 KA0B2JD8): R-2 só o pedido simples oferece a ferramenta; o resto pergunta "Encaminho ao D1?" e só um "sim" sozinho,
//   na mensagem seguinte e ligado àquele pedido, emite. V-1 veto/adiamento sem pedido novo SUSPENDE o pedido parado (banco); só "prossiga" do titular retira.
// r4 (ORD-20261225-67FH8FQG): veto, revisão prévia ou dúvida não encaminham e dizem o motivo; situacaoReal() para afirmação recusada.
// r2 (ORD-20261225-V4HTV0Q6): emissão e disparo passam pela porta, sob a trava da intenção (M-1); cancelamento com o estado da Central (M-4);
//   ordem emitida e nunca acionada é retomada pela mesma cancela do D4, uma vez (M-5).
// v1.8.3: do pedido do titular a UMA tarefa e UMA ordem, com retorno à mesma conversa. O banco decide e guarda; aqui só se orquestra.
import { analisar, comando, temComando, confirmacao, leitura, alvosRetomada, poupados, MARCA_CONFIRMAR, MARCA_CONDICAO, condicao, libera, insiste, referencia, pareceLiberar } from "./intencao.mjs"; import { motivoDoVeto } from "./veto.mjs";
import { pararMissao, resultadoParada, reciboParada } from "./parada.mjs";   // D2: parada dirigida da missão
import { neutra } from "./contexto.mjs";
import { bahia } from "./nucleo.mjs"; import { aoD2, lido, citado, doD2, nomeDe, agenteDe } from "./destino.mjs";   // D2: pedido por comando explícito
import { reciboJanela } from "./janelas.mjs";
import { pareceMissao, textoMissoes, reciboMissao, LINHA_MISSAO, pediuEntregaUnica, planoEntregaUnica } from "./missao.mjs";   // missão autônoma (27/12); dúvida não segura a etapa de missão, veto segura
/** jj4: com delegação em vigor quem abre e fecha janela é a rotina; o modelo não pode dizer que depende do Renato */
export const REGRA_DELEGACAO = "COM A DELEGAÇÃO EM VIGOR, a abertura de janela é automática: quando há pedido registrado do titular ou auditoria do ciclo esperando, a rotina abre a janela do desenvolvedor no minuto seguinte, dentro dos limites assinados, e fecha quando não há trabalho. Sem janela aberta agora quer dizer só que não há trabalho na fila. Nunca diga que é preciso o Renato abrir uma janela; se nada foi registrado, diga que falta o pedido.";
export const FERRAMENTA_ENCAMINHAR = {
  type: "function", name: "encaminhar_desenvolvimento", strict: true,
  description: "Registra o pedido de desenvolvimento DESTA mensagem do titular no Maestro (tarefa) e, se a Central puder, emite a ordem ao D1 (ou ao D2, se o comando for ao D2). Use só quando o titular PEDIU que algo seja desenvolvido, corrigido ou encaminhado. Não use para pergunta, ideia ou consulta. Quem executa, limites e permissões são fixos.",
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
/** r9 I-2: o pedido sobre o qual o servidor acabou de perguntar. Condicionado, traz a condição e aceita, entre a pergunta e agora, só respostas que não a resolveram ("sim", "O Bruno aprovou") */
export function pedidoPerguntado(msg, conversa = []) {
  const antes = (conversa || []).filter((h) => Number(h.seq) < Number(msg.seq)).sort((a, b) => a.seq - b.seq); let k = antes.length - 1, joana = null;
  while (k >= 0 && antes[k].autor !== "solicitante") { if (!joana && antes[k].autor === "joana") joana = antes[k]; k--; }
  let P = antes[k]; if (!P || !joana) return null; const fim = String(joana.texto || "").trim().split("\n").pop(); let cond = null;
  if (!fim.includes(MARCA_CONFIRMAR(P.seq))) {
    while (k >= 0 && !fim.endsWith(MARCA_CONDICAO(antes[k].seq))) { if (antes[k].autor === "solicitante" && !(insiste(antes[k].texto) || referencia(antes[k].texto))) return null; k--; }
    P = antes[k]; if (!P || P.autor !== "solicitante") return null; }
  if ((cond = condicao(P.texto)) === null ? !fim.includes(MARCA_CONFIRMAR(P.seq)) : !fim.endsWith(MARCA_CONDICAO(P.seq))) return null;   // o pedido condicionado nunca é confirmado pela pergunta comum
  const a = analisar(P.texto); if (!(a.classe === "acao" || (a.veto?.tipo === "duvida" && a.pediaAcao))) return null;
  return { seq: Number(P.seq), texto: String(P.texto || "").slice(0, 1200), integral: String(P.texto || ""), ...(cond ? { condicao: cond } : {}) };
}
/** r9 I-2: o último pedido de ação do titular antes desta mensagem, se ele é condicionado e nada saiu dele */
const condicionadoAntes = (msg, conversa, itens) => { const P = (conversa || []).filter((h) => h.autor === "solicitante" && Number(h.seq) < Number(msg.seq) && !referencia(h.texto) && analisar(h.texto).classe === "acao").sort((a, b) => b.seq - a.seq)[0]; return P && condicao(P.texto) && !itens.some((i) => i.seq === Number(P.seq)) ? P : null; };
const MSG_NOVA = /mensagem nova do titular/;
export function criarEncaminhador({ rpc, emitir, espera = (ms) => new Promise((ok) => setTimeout(ok, ms)), tentativas = 6, janelas = /** @type {any} */ (null) }) {   // D1: tipo explícito; com "= null" o deno check recusa passar as janelas
  const porta = (op, p) => rpc("joana_encaminhar", { op, p }), portaMissao = (op, p) => rpc("joana_missao", { op, p });
  /** a única saída para a Central: cada chamada confere a reserva e a intenção na MESMA transação em que emite ou aciona */
  const portaDe = (id, reserva) => ({ emitir: (emissao) => porta("emitir_ordem", { id, reserva, emissao }), acionar: () => porta("acionar_ordem", { id, reserva }) });
  /** o que ainda depende de alguém: sem ordem, ou com ordem que a Central nunca acionou */
  const parada = (i) => ["aguardando", "emitindo"].includes(i.estado) || (i.estado === "emitida" && !i.ordem?.acionada_em);
  /** r6 I-4: mensagem nova ainda não lida segura a emissão. Quem a lê leva um instante: confere de novo por até 3 s; depois, quem lê a mensagem continua (preparar) */
  async function continuar(id, quem) { if (janelas) await janelas.garantir(agenteDe({ executor: quem }), "pedido do titular");   // D4: dentro da delegação; sem ela, segue como antes. A Central e a r9.1 continuam decidindo a emissão
    for (let k = 1; ; k++) { const i = await tentar(id); if (k >= tentativas || i?.motivo_codigo !== "mensagem_nova" || i.suspensa) return i; await espera(500); } }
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
    const f = () => porta("registrar", { protocolo: msg.protocolo, seq: msg.seq, titulo: String(a?.titulo || "").slice(0, 200), objetivo: String(a?.objetivo || "").slice(0, 2000), autorizacao: msg.autorizacao ?? null });
    const recusa = (e) => /RECUSA_ENCAMINHAR: (.*)/.exec(String(e?.message))?.[1];   // o banco desfez tudo: é recusa certa, não resposta perdida
    let r; try { r = await f(); } catch (e) { const m = recusa(e); if (m) return { recusa: { codigo: "encaminhamento_recusado", motivo: m.slice(0, 300) } }; r = await f(); }   // repetir é seguro: a mesma mensagem devolve a mesma tarefa
    if (r?.item) { try { return { item: await continuar(r.item.id, r.item.executor) }; } catch (e) { return { item: r.item, incerto: erro(e) }; } }
    const uso = r?.codigo === "limite_dia" && /^limite de (\d+) encaminhamentos em 24 h atingido$/.exec(String(r?.erro || ""));   // 7N61AYDE: o número do banco é o USO, não o teto
    return { recusa: { codigo: r?.codigo || "recusado", motivo: uso ? `o teto diário de encaminhamentos da Joana nativa foi atingido (${uso[1]} usados nas últimas 24 h${Number.isFinite(Number(r?.teto)) ? `, teto ${Number(r.teto)}` : ""})` : r?.erro || "recusado" } };
  }
  return {
    portaDe,
    /** antes do modelo: lê a situação, classifica a mensagem e termina o que já estava registrado para ela */
    async preparar(msg, original, conversa = []) {
      const d2 = aoD2(original); let texto = lido(original); conversa = (conversa || []).map((h) => (h.autor === "solicitante" && aoD2(h.texto) ? { ...h, texto: lido(h.texto) } : h));
      let { classe, veto, pedia, pediaAcao } = analisar(texto), s; const per = pedidoPerguntado(msg, conversa), conf = per && (per.condicao ? libera(texto, per.integral) : confirmacao(texto)) ? per : null, falta = per?.condicao && !conf && (insiste(texto) || referencia(texto)) ? per : null;   // r5; r9 I-2: condição pendente só sai com libera()
      try { s = await porta("situacao", { protocolo: msg.protocolo, seq: msg.seq }); } catch (e) { return { classe, indisponivel: erro(e), oferecer: false, itens: [], resultado: classe === "acao" ? { recusa: { codigo: "indisponivel", motivo: "o registro de encaminhamentos não respondeu" } } : null }; }
      if (s?.status !== 200) return { classe, indisponivel: String(s?.erro || s?.status), oferecer: false, itens: [], resultado: null };
      if (classe === "consulta" && !conf && !falta) ({ classe, veto, pedia, pediaAcao } = analisar(texto, { pendentes: (s.itens || []).filter(parada).map((i) => i.titulo) }));   // "prossiga com o filtro"
      if (!d2 && (s.itens || []).some(doD2) && citado(texto) !== texto) { texto = citado(texto); ({ classe, veto, pedia, pediaAcao } = analisar(texto, { pendentes: (s.itens || []).filter(parada).map((i) => i.titulo) })); }   // fala do pedido que é do D2
      const e = { classe, ligado: s.ligado, autorizado: s.autorizado, itens: s.itens || [], oferecer: false, resultado: null };
      if (!s.autorizado) { if (classe === "acao") e.resultado = { recusa: { codigo: "nao_titular", motivo: "só o titular encaminha desenvolvimento por aqui" } }; return e; }
      // r6 I-4: a leitura desta mensagem é gravada ANTES de qualquer outra coisa, haja tarefa ou não. Veto e dúvida suspendem o que está parado; a desistência se grava na própria op
      // missão: a porta da missão diz se está ligada e se o BANCO também lê esta mensagem como missão; sem a porta (banco antigo), nada muda
      let sm = null; try { sm = await portaMissao("situacao", { protocolo: msg.protocolo, seq: msg.seq }); } catch { sm = null; }
      const ehMissao = !d2 && !conf && !falta && sm?.status === 200 && sm.autorizado === true && sm.ligado === true && sm.eh_missao === true && pareceMissao(texto);
      if (sm?.status === 200) e.missoes = textoMissoes(sm);
      const missaoViva = sm?.status === 200 && sm.autorizado === true && (sm.missoes || []).some((m) => !["parada", "cancelada", "concluida"].includes(m.estado));
      const parMis = conf || falta ? null : await pararMissao(rpc, msg, texto); if (parMis?.estado === "parada") { e.resultado = resultadoParada(parMis); return e; }
      const deMissao = sm?.status === 200 ? sm.intencoes_de_missao || [] : [];
      const parados = e.itens.filter((i) => parada(i) && i.seq < msg.seq), efeito = conf || falta || ehMissao ? "nenhum" : leitura(texto, { pendentes: parados.map((i) => i.titulo) }); let tambem = null;
      if (efeito !== "desistencia") {
        const f = async () => { const d = await porta("ler", { protocolo: msg.protocolo, seq: msg.seq, efeito, poupar: efeito === "nenhum" ? [] : [...poupados(texto, parados), ...(efeito === "duvida" ? deMissao : [])] }); if (d?.status !== 200) throw new Error(d?.erro || "sem resposta da porta"); return d; };
        let d = null; try { try { d = await f(); } catch { d = await f(); } } catch (x) { if (efeito !== "nenhum" && (parados.length || missaoViva)) tambem = { incerto: erro(x) }; }   // sem leitura gravada, o banco segura o que veio antes: falha fechada
        if (d) { e.itens = d.itens || e.itens; const novas = efeito === "duvida" || neutra(texto, true) ? (d.suspensas || []).filter((x) => !parados.some((i) => i.id === x.id && i.suspensa)) : d.suspensas; if (novas?.length || (efeito === "veto" && (d.ativas?.length || missaoViva))) tambem = { suspensas: novas, ativas: d.ativas, duvida: efeito === "duvida" }; } }
      if (parMis) { e.resultado = { ...resultadoParada(parMis), ...(tambem ? { tambem: { suspensao: tambem } } : {}) }; return e; }
      const dizer = (x) => { if (d2 && x.confirmar) x = { recusa: { codigo: "d2_so_comando", motivo: `o pedido ao D2 precisa sair limpo${x.confirmar.condicao ? ` e traz uma condição («${x.confirmar.condicao}»)` : x.confirmar.motivo ? " e " + x.confirmar.motivo : ""}; envie de novo começando com "Encaminhe ao D2:", só com o que desenvolver` } }; e.resultado = tambem ? { ...x, tambem: { suspensao: tambem } } : x; };
      // D4 na r9.1: comando de janela só DEPOIS da leitura gravada — veto, dúvida e suspensão desta mensagem já valem; o comando nunca emite pedido
      if (janelas && !conf && !falta) { const j = await janelas.atender(msg, texto, (t) => analisar(t).classe === "acao"); if (j) { dizer({ janela: j }); return e; } }
      if (janelas) e.janelas = await janelas.texto();   // jj4: a situação da delegação vai sempre ao modelo, fale ou não de janela (ordem do Renato, 27/12)
      const trocar = (i) => { e.itens = [i, ...e.itens.filter((x) => x.id !== i.id)]; };
      const seguir = async (i) => { try { const n = await continuar(i.id, i.executor); trocar(n); e.resultado = { item: n }; } catch (x) { e.resultado = { item: i, incerto: erro(x) }; } };
      if (d2 && classe !== "acao" && pareceMissao(texto)) { e.classe = "acao"; dizer({ recusa: { codigo: "d2_so_comando", motivo: 'a missão em etapas é só do D1; para o D2, envie um pedido começando com "Encaminhe ao D2:"' } }); return e; }
      if (ehMissao) {   // a própria mensagem autoriza: o banco confere texto exato, titular, projeto e veto posterior
        e.classe = "missao";
        if (s.ligado !== true) e.resultado = { tipo: "missao", recusa: { codigo: "desligado", motivo: "o encaminhamento pela Joana nativa está desligado" } };
        else if (sm.projeto_ok !== true) e.resultado = { tipo: "missao", recusa: { codigo: "projeto", motivo: `o projeto ${s.projeto} não está liberado para encaminhamento pela Joana nativa` } };
        else if ((sm.missoes || []).some((m) => m.seq === Number(msg.seq))) e.resultado = { tipo: "missao", ja_existia: true, missao: sm.missoes.find((m) => m.seq === Number(msg.seq)) };   // reentrega
        else e.missao = { oferecer: true, unica: pediuEntregaUnica(texto), autorizacao: { por: "missao", seq: Number(msg.seq), sha256: await sha(original) } };
        return e; }
      const desta = e.itens.find((i) => i.seq === msg.seq || (conf && i.seq === conf.seq));   // r5: "sim" repetido não registra outra vez
      if (desta) { if (parada(desta) && !desta.suspensa) await seguir(desta); else e.resultado = { item: desta }; return e; }   // reentrega: não registra outra vez
      if (conf) {   // r5 R-2: o "sim" do titular ao pedido da mensagem anterior
        if (s.ligado !== true) e.resultado = { recusa: { codigo: "desligado", motivo: "o encaminhamento pela Joana nativa está desligado" } };
        else if (s.projeto_ok !== true) e.resultado = { recusa: { codigo: "projeto", motivo: `o projeto ${s.projeto} não está liberado para encaminhamento pela Joana nativa` } };
        else { e.oferecer = true; e.confirmado = conf; e.classe = "acao"; e.autorizacao = await autorizacao(conf.condicao ? "condicao" : "confirmacao", msg.seq, original, conf.integral); if (conf.condicao) conf.resposta = String(texto).slice(0, 200); }
        return e; }
      if (falta) { e.classe = "acao"; e.resultado = s.ligado !== true ? { recusa: { codigo: "desligado", motivo: "o encaminhamento pela Joana nativa está desligado" } } : { confirmar: { seq: falta.seq, condicao: falta.condicao } }; return e; }   // r9 I-2: "sim" não dispensa a condição
      if (s.ligado === true && (referencia(texto) || pareceLiberar(texto))) { const P = condicionadoAntes(msg, conversa, e.itens);   // a conversa já seguiu: não há pergunta aberta a que responder
        if (P) { e.classe = "acao"; dizer({ recusa: { codigo: "condicao_pendente", motivo: `o pedido da mensagem ${P.seq} traz uma condição («${condicao(P.texto)}») e a conversa já seguiu; se ela foi cumprida ou dispensada, envie o pedido de novo com "Encaminhe ao D1:", sem a condição` } }); return e; } }
      if (classe === "desistir") {   // o banco cancela o que não tem ordem e diz o que segue ativo; repetir a mesma mensagem dá o mesmo resultado
        const f = async () => { const d = await porta("desistir", { protocolo: msg.protocolo, seq: msg.seq, poupar: poupados(texto, parados) }); if (d?.status !== 200) throw new Error(d?.erro || "sem resposta da porta"); return d; };
        let d; try { try { d = await f(); } catch { d = await f(); } } catch (x) { e.resultado = { desistencia: { incerto: erro(x) } }; return e; }
        if (!s.ligado && !e.itens.length) return e;
        e.itens = d.itens; e.resultado = { desistencia: { canceladas: d.canceladas, ativas: d.ativas, encerradas: d.encerradas } }; return e; }
      if (classe === "retomar") {   // r6 I-3: um pedido por vez, pelo id. O banco confere que a mensagem é do titular, posterior ao veto, e libera só este
        const agora = e.itens.filter(parada), alvos = alvosRetomada(texto, agora);
        if (agora.length && alvos.length !== 1) { e.resultado = { escolher: { itens: alvos.length ? alvos : agora } }; return e; }
        let p = alvos[0] || e.itens.find((i) => i.estado === "emitida"); if (!p) return e;
        if (parada(p)) { const g = async () => { const r = await porta("liberar", { protocolo: msg.protocolo, seq: msg.seq, id: p.id, sha256: await sha(original) }); if (r?.status !== 200) throw Object.assign(new Error(r?.erro || "sem resposta da porta"), { certa: !!r?.status }); return r.item; };
          try { try { p = await g(); } catch (x) { if (x.certa) throw x; p = await g(); } trocar(p); } catch (x) { e.resultado = x.certa ? { recusa: { codigo: "nao_liberado", motivo: x.message } } : { item: p, incerto: "a retomada não pôde ser registrada (" + erro(x) + ")" }; return e; } }
        await seguir(p); return e; }
      if (classe === "exclusiva") { dizer({ recusa: { codigo: "autorizacao_exclusiva", motivo: "implantar, publicar, aprovar, abrir janela, liberar acesso ou gastar é ato exclusivo do titular no Estúdio (passkey)" } }); return e; }
      // r5 V-1 / r6 I-4: veto, adiamento ou dúvida já gravados acima; aqui só o que a resposta diz. Com pedido novo na mesma mensagem, as duas coisas são ditas
      if (tambem && !(veto && pediaAcao) && classe !== "acao") { e.resultado = { suspensao: tambem }; return e; }
      if (efeito === "veto" && !pediaAcao && s.ligado && !parados.length && !neutra(texto, true)) { e.resultado = { suspensao: { suspensas: [], ativas: [] } }; return e; }
      // r6 I-4: quem esperava só esta leitura continua daqui, sem novo "sim"
      if (efeito === "nenhum") for (const i of e.itens.filter((x) => x.motivo_codigo === "mensagem_nova" && !x.suspensa && x.seq < msg.seq)) { e.seguiu = true; try { trocar(await continuar(i.id, i.executor)); } catch { /* o sinal do banco continua valendo */ } }
      if (veto && pedia && s.ligado) {
        if (veto.tipo === "duvida" && pediaAcao && s.projeto_ok) { dizer({ confirmar: { seq: msg.seq, ...(condicao(texto) ? { condicao: condicao(texto) } : {}), motivo: `não ficou claro se "${veto.trecho.replace(/"/g, "").slice(0, 90)}" descreve o que desenvolver ou pede para não encaminhar` } }); return e; }   // r5: dúvida vira pergunta, não recusa
        dizer({ recusa: { codigo: veto.tipo === "duvida" ? "ambigua" : "veto_do_titular", motivo: motivoDoVeto(veto) } }); return e; }   // r4 R-2: nada sai, e a resposta diz por quê
      const cmd = comando(texto); if (classe !== "acao" && !cmd) return e; e.classe = "acao";
      if (!s.ligado) e.resultado = { recusa: { codigo: "desligado", motivo: "o encaminhamento pela Joana nativa está desligado" } };
      else if (!s.projeto_ok) e.resultado = { recusa: { codigo: "projeto", motivo: `o projeto ${s.projeto} não está liberado para encaminhamento pela Joana nativa` } };
      else if (cmd) { e.oferecer = true; e.destino = d2 ? "D2" : "D1"; e.autorizacao = await autorizacao("comando", msg.seq, original); }   // r6: só o comando explícito sai sem pergunta
      else dizer({ confirmar: { seq: msg.seq, ...(condicao(texto) ? { condicao: condicao(texto) } : temComando(texto) ? { motivo: "o texto do pedido traz ressalva, condição ou fala do próprio envio" } : {}) } });
      return e;
    },
    async missao(msg, a, aut, unica = false) {
      if (unica) { const p = planoEntregaUnica(a?.etapas); if (p.erro) return { tipo: "missao", recusa: { codigo: "plano_unico_invalido", motivo: p.erro } }; a = { ...a, etapas: p.etapas }; }
      const f = () => portaMissao("registrar", { protocolo: msg.protocolo, seq: msg.seq, autorizacao: aut, objetivo: String(a?.objetivo || "").slice(0, 2000), etapas: (Array.isArray(a?.etapas) ? a.etapas : []).slice(0, 12).map((x) => ({ referencia: x?.referencia ?? null, titulo: String(x?.titulo || "").slice(0, 200), objetivo: String(x?.objetivo || "").slice(0, 2000) })) });
      let r; try { try { r = await f(); } catch (e) { if (/RECUSA_MISSAO: /.test(String(e?.message))) return { tipo: "missao", recusa: { codigo: "recusada", motivo: /RECUSA_MISSAO: (.*)/.exec(String(e.message))[1].slice(0, 300) } }; r = await f(); } }   // repetir é seguro: a mesma mensagem devolve a mesma missão
      catch (e) { return { tipo: "missao", incerto: "o registro não respondeu (" + erro(e) + ")" }; }
      if (!r?.missao) return { tipo: "missao", recusa: { codigo: r?.codigo || "recusada", motivo: r?.erro || "recusada" } };
      const out = { tipo: "missao", missao: r.missao, ja_existia: !!r.ja_existia, item: r.item ?? null };
      if (r.item?.id) { try { out.item = await continuar(r.item.id, r.item.executor); } catch (e) { out.itemIncerto = erro(e); } }   // a 1ª etapa sai já, pelas mesmas travas do pedido comum
      return out;
    },
    async executar(msg, a) { try { return await registrar(msg, a); } catch (e) { return { recusa: { codigo: "incerto", motivo: "o registro não respondeu; a conferência falhou (" + erro(e) + ")" } }; } },
    /** retomada pelo SINAL do banco (janela aberta depois, ou resposta perdida). Quem chama é decisão de implantação; nada aqui agenda */
    async retomar() { const r = await porta("retomaveis", {}), feitos = []; for (const i of r?.itens || []) { try { feitos.push(await continuar(i.id, i.executor)); } catch (e) { feitos.push({ id: i.id, erro: erro(e) }); } } return feitos; },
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
  if (e.missoes) L.push(e.missoes);
  if (e.janelas) { L.push(e.janelas); if (/^JANELAS \(lidas agora\)\. Delega/.test(e.janelas)) L.push(REGRA_DELEGACAO); }
  if (e.missao?.oferecer) L.push(LINHA_MISSAO + (e.missao.unica ? " O texto do titular exige UMA entrega: registre EXATAMENTE uma etapa; o D3 audita ao final e não entra como etapa." : ""));
  else if (e.resultado?.tipo === "missao") L.push(`Missão nesta mensagem: ${recibo(e.resultado)} Diga isso com clareza, sem acrescentar.`);
  else if (e.resultado?.janela) L.push(`Comando de janela nesta mensagem: ${recibo(e.resultado)} Diga isso com clareza, sem acrescentar.`);
  else if (e.oferecer && e.confirmado?.condicao) L.push(`O pedido da mensagem ${e.confirmado.seq} trazia uma condição e o titular respondeu que ela está resolvida («${String(e.confirmado.resposta || "").replace(/[«»]/g, "")}»). O pedido: «${e.confirmado.texto.replace(/[«»]/g, "")}». Chame encaminhar_desenvolvimento agora com ESSE pedido (título e objetivo só com o que ele disse), sem pedir outra confirmação.`);
  else if (e.oferecer && e.confirmado) L.push(`O titular respondeu "sim" à sua pergunta sobre o pedido da mensagem ${e.confirmado.seq}: «${e.confirmado.texto.replace(/[«»]/g, "")}». Chame encaminhar_desenvolvimento agora com ESSE pedido (título e objetivo só com o que ele disse), sem pedir outra confirmação.`);
  else if (e.resultado?.escolher) L.push(`O titular pediu para prosseguir, mas não disse qual pedido: ${recibo(e.resultado)} Pergunte qual, sem escolher por ele. Nada é encaminhado agora.`);
  else if (e.resultado?.confirmar?.condicao) L.push(`O pedido da mensagem ${e.resultado.confirmar.seq} traz uma condição («${e.resultado.confirmar.condicao}»): NADA é encaminhado enquanto o titular não disser que ela foi cumprida ou dispensada. Diga isso em uma ou duas frases. A pergunta sobre a condição entra sozinha no fim da resposta; não a repita, não suponha que a condição foi cumprida e não diga que encaminhou.`);
  else if (e.resultado?.confirmar) L.push(`Esta mensagem pede desenvolvimento, mas sem o comando de encaminhar${e.resultado.confirmar.motivo ? " (" + e.resultado.confirmar.motivo + ")" : ""}: NADA é encaminhado agora. Diga em uma ou duas frases o que entendeu do pedido. A pergunta "Encaminho ao D1?" entra sozinha no fim da resposta; não a repita e não diga que encaminhou.`);
  else if (e.resultado?.suspensao) L.push(`Suspensão nesta mensagem: ${recibo(e.resultado)} Diga isso com clareza. Não diga que algo foi cancelado nem que o ${nomeDe(e.itens?.[0])} parou.`);
  else if (e.oferecer) L.push("O titular deu o comando explícito de encaminhar ao " + (e.destino || "D1") + ", já coberto pela delegação: chame encaminhar_desenvolvimento agora, sem pedir confirmação e sem oferecer opções. Se o próprio texto vetar, adiar ou condicionar o envio (revisão, aprovação), o veto prevalece sobre esta instrução: não chame e diga o motivo.");
  else if (e.resultado?.recusa) L.push(`Encaminhamento desta mensagem: ${recibo(e.resultado)} Diga isso com clareza.`);
  else if (e.resultado?.desistencia) L.push(`Desistência nesta mensagem: ${recibo(e.resultado)} Diga isso com clareza. Não diga que uma ordem ativa foi cancelada nem que o ${nomeDe(e.itens?.[0])} parou.`);
  else if (!e.resultado) L.push("Nesta resposta nada será encaminhado. Não prometa encaminhar.");
  return L.join("\n");
}
/** M-4: o que a desistência fez de verdade. Cancelar ordem já emitida exige ordem assinada de cancelamento, que a nativa não emite */
function reciboDesistencia(d) {
  if (d.incerto) return `Registro: cancelamento NÃO confirmado: a conferência falhou (${d.incerto}). Será conferido na próxima mensagem deste pedido.`;
  const L = [];
  for (const i of d.canceladas) L.push(`pedido cancelado; tarefa ${i.tarefa || "—"} sem ordem emitida`);
  for (const i of d.ativas) L.push(`a ordem ${i.ordem.codigo} NÃO foi cancelada: segue ativa na Central (${i.ordem.estado}${i.ordem.acionada_em ? `, ${nomeDe(i)} acionado em ` + q(i.ordem.acionada_em) : ", sem acionamento aceito" + (i.estado === "cancelada" ? "; por aqui ela não será mais acionada" : "")}). Para cancelá-la é preciso uma ordem assinada de cancelamento, pelo painel da Central ou pela Joana do ChatGPT`);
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
  for (const i of d.ativas) L.push(`a ordem ${i.ordem.codigo} NÃO foi suspensa: já está ${i.ordem.estado} na Central${i.ordem.acionada_em ? ` (${nomeDe(i)} acionado em ` + q(i.ordem.acionada_em) + ")" : ""}; para pará-la é preciso uma ordem assinada de cancelamento`);
  return "Registro: " + (L.join("; ") || "não há pedido parado para suspender; o seu \"não\" ficou gravado e vale para tudo o que você autorizou antes desta mensagem e ainda não saiu") + ".";
}
export function recibo(r) {
  if (!r) return null; if (r.tipo === "missao") return reciboMissao(r, recibo); if (r.tambem) return `${recibo(r.tambem)}\n${recibo({ ...r, tambem: null })}`;   // a pergunta, quando houver, fica na última linha
  if (r.paradaMissao) return reciboParada(r.paradaMissao); if (r.escolher) return `Registro: nada foi retomado: há ${r.escolher.itens.length === 1 ? "um pedido parado, e não é o que você citou" : r.escolher.itens.length + " pedidos parados e não ficou claro qual"}. Diga ${r.escolher.itens.map((i) => `${retomeAssim(i)} (${i.titulo})`).join(" ou ")}.`;
  if (r.janela) return reciboJanela(r.janela); if (r.desistencia) return reciboDesistencia(r.desistencia); if (r.suspensao) return reciboSuspensao(r.suspensao);
  if (r.confirmar?.condicao) return `Registro: nada foi encaminhado ainda: o pedido traz uma condição («${r.confirmar.condicao}»). ${MARCA_CONDICAO(r.confirmar.seq)}`;   // r9 I-2
  if (r.confirmar) return `Registro: nada foi encaminhado ainda${r.confirmar.motivo ? " (" + r.confirmar.motivo + ")" : ""}. ${r.confirmar.motivo ? "" : 'Para ir direto, comece com "Encaminhe ao D1:". '}${MARCA_CONFIRMAR(r.confirmar.seq)}`; if (["incerto", "indisponivel"].includes(r.recusa?.codigo)) return `Registro: encaminhamento NÃO confirmado: ${r.recusa.motivo}. Será conferido na próxima mensagem deste pedido.`;
  if (r.recusa) return `Registro: NÃO encaminhado. Motivo: ${r.recusa.motivo}.`;
  const i = r.item; if (r.incerto) return `Registro: tarefa ${i.tarefa} criada; situação da ordem NÃO confirmada (a última conferência falhou). Será conferida na próxima mensagem deste pedido.`;
  if (i.estado === "cancelada") return `Registro: pedido cancelado; tarefa ${i.tarefa || "—"} sem ordem emitida.`;
  if (["cancelada", "recusada", "concluida"].includes(i.ordem?.estado)) return `Registro: tarefa ${i.tarefa}; a ordem ${i.ordem.codigo} está ${i.ordem.estado} na Central.`;
  if (i.suspensa && !i.ordem?.acionada_em) return `Registro: tarefa ${i.tarefa} suspensa pela sua mensagem ${i.suspensa.mensagem}: nada será emitido nem acionado até você dizer ${retomeAssim(i)}.`;   // r6
  if (i.ordem?.acionada_em) return `Registro: tarefa ${i.tarefa}; ordem ${i.ordem.codigo} emitida e ${nomeDe(i)} acionado em ${q(i.ordem.acionada_em)}. O retorno do ${nomeDe(i)} e do D3 aparece nesta conversa.`;
  if (i.ordem) return `Registro: tarefa ${i.tarefa}; ordem ${i.ordem.codigo} emitida, mas o ${nomeDe(i)} ainda NÃO foi acionado. Motivo: ${String(i.motivo || "não informado").replace(/\.$/, "")}.`;
  return `Registro: tarefa ${i.tarefa} criada; NENHUMA ordem emitida. Motivo: ${String(i.motivo || "não informado").replace(/\.$/, "")}.`;
}
export const prova = (r) => ({ tarefa: !!r?.item?.tarefa, ordem: !!r?.item?.ordem?.acionada_em });
