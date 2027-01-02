// D4 · Demanda nº 20 · 2ª missão — adaptador REAL do canal Joana para a tela do D8, no contrato `sol.canal-joana/1`
// (estudio-integrado/CONTRATO-VISUAL-D4.md e canal-joana.js do D8 @2bace24). Entra no lugar de `simJoana` sem mudar a tela nem a fila
// de saída do D8. Não altera nenhum arquivo do D8, D6 ou D7. Sem tela, sem credencial: usa a sessão da pessoa pela rota do Estúdio.
//   estado()     → "assincrono" (caminho A: a Joana responde pelo conector, na próxima rodada) ou "indisponivel". Nunca "ao_vivo".
//   enviar(m)    → { protocolo, recebida_em }. A PRIMEIRA mensagem da pessoa no projeto vira pedido (demanda com protocolo DEM-…);
//                  as seguintes entram na conversa desse protocolo. pedido_id/idem são DERIVADOS da `chave` (SHA-256): a mesma chave
//                  nunca gera duas mensagens, nem depois de recarregar a página (sem memória local).
//   novidades(q) → respostas da Joana e retornos do Maestro/revisão (andamento, entrega, impedimento, correção) como mensagens
//                  { id, de: "joana", texto, em, protocolo, tipo }. `tipo` é extensão (o D8 pode ignorar).
//                  v5.4: + natureza/definitiva (resposta_definitiva = true só para a resposta da Joana).
//                  v5.5 (ajuste da Joana): a confirmação técnica NÃO aparece na conversa (fica só no registro interno do canal) e o
//                  texto da Joana chega sem protocolo, registro nem auditoria (a rota já projeta assim; aqui só não se desfaz).
// Anexos do D8 ({nome,tipo,tamanho,sha256,print?}): o conteúdo sai do aparelho (lerAnexo, injetado) para /estudio/v1/anexos e o
// SHA-256 devolvido pelo servidor tem de ser o mesmo. Mensagens do D6 (imagem marcada, áudio): deMensagemD6() transforma em anexos.
// Nada aqui conhece o Motor pago.
// v4 (segurança final, D5 1dacd07 no lado do D4): G-3 a mensagem do D6 no formato que ele entrega à SOL ({mensagem, texto, imagem, audio,
// duracao, hash_marcada}, data URL soltos) também é aceita; imagem/áudio que não dá para ler = 422, NUNCA descarte em silêncio.
// G-10 o SHA-256 dos BYTES é calculado no aparelho e conferido com o que o servidor gravou (409 se diferir). Campo interno (_hash_d6) nunca vai
// ao servidor.
// Etapa 8 (v5): INT-1 (D5 sol-v14) o hash que o D6 manda (`hash`, `hash_marcada`, "sha256:…") é o SHA-256 dos BYTES desde a etapa 6 e é
// conferido contra os BYTES do conteúdo (o critério antigo, sobre o TEXTO do data URL, recusava todo pedido da v14 com 409). Hash que não
// confere com os bytes continua 409, sem nada enviado. Uma conversa por DEMANDA: `enviar`/`novidades`/`ligarTrabalho` aceitam `demanda`
// (DV-001…, a demanda visual do D6) com a `revisao` dela (o D6 numera as demandas por revisão): a conversa fica em
// joana_conversa:<pessoa>:<projeto>:<revisao>:<demanda> e o pedido nasce ligado à demanda no servidor (demanda_visual + revisao_visual), o que
// liga a guarda do Maestro (só encaminha com aprovação registrada no C-2).

export const CONTRATO = "sol.canal-joana/1";
const RE_CHAVE = /^[A-Za-z0-9_-]{8,80}$/;
const TIPOS = ["image/png", "image/jpeg", "image/webp", "image/gif", "application/pdf", "text/plain", "audio/webm", "audio/ogg", "audio/mp4", "audio/mpeg", "audio/wav"];
const hexa = (b) => [...b].map((x) => x.toString(16).padStart(2, "0")).join("");
const sha256txt = async (t) => hexa(new Uint8Array(await crypto.subtle.digest("SHA-256", new TextEncoder().encode(t))));
const falha = (codigo, erro) => Object.assign(new Error(erro), { codigo, ...(codigo === 0 ? { offline: true } : {}) });
const RE_DEMANDA = /^DV-\d{3}$/;
const TEXTO_RETORNO = { aprovacao_visual: "Aprovação visual", andamento: "Andamento", entrega: "Entrega", impedimento: "Impedimento", correcao_solicitada: "Correção pedida pela revisão", encaminhado: "Encaminhado ao Maestro" };

const bytesDe64 = (b64) => { const t = atob(b64); const u = new Uint8Array(t.length); for (let i = 0; i < t.length; i++) u[i] = t.charCodeAt(i); return u; };
/** SHA-256 (hex) dos BYTES de um conteúdo em base64 — o mesmo que o servidor calcula e grava (G-10) */
export const hashDosBytes = async (b64) => hexa(new Uint8Array(await crypto.subtle.digest("SHA-256", bytesDe64(b64))));
const hashD6 = (h) => { const x = String(h || "").replace(/^sha256:/, ""); return /^[0-9a-f]{64}$/.test(x) ? x : null; };

/** data URL → { tipo, dados(base64) } */
export function deDataUrl(u) {
  const m = /^data:([a-z]+\/[a-z0-9.+-]+)(;[^,]*)?,(.*)$/i.exec(String(u || ""));
  if (!m || !/;base64/i.test(m[2] || "")) return null;
  return { tipo: m[1].toLowerCase(), dados: m[3] };
}

/**
 * Mensagem da conversa do D6 (`sol.aprovacao-visual/1`: {id, autor, texto, envio, versao, audio:{hash,duracao,tipo,dados}}) → texto +
 * anexos prontos para subir. A imagem marcada vem de pacote.envios (pacote gerado COM imagens); o hash da original do D6
 * ("sha256:" sobre o data URL) vai como hash_original. O áudio vai como áudio, com a transcrição do navegador se houver.
 */
export function deMensagemD6(msg, pacote, { transcricao } = {}) {
  if (!msg || typeof msg !== "object") throw falha(422, "mensagem do D6 ilegível");
  const anexos = [];
  // G-3 (v4): formato que o D6 entrega à SOL (prototipo avisarHost("mensagem", …)): imagem e áudio como data URL soltos
  if (typeof msg.imagem === "string" || msg.imagem != null && !msg.envio) {
    const d = deDataUrl(msg.imagem);
    if (!d) throw falha(422, "imagem marcada do D6 ilegível (data URL esperado); nada foi enviado");
    const ho = hashD6(msg.hash_original), hm = hashD6(msg.hash_marcada);
    anexos.push({ nome: `marcada-${msg.versao || "versao"}-${String(msg.mensagem || msg.id || "d6")}.${d.tipo.split("/")[1]}`.replace(/[^\wÀ-ú .-]/g, "").slice(0, 200), tipo: d.tipo, dados: d.dados,
      origem: "imagem_marcada", ...(ho ? { hash_original: ho } : {}), ...(hm ? { _hash_d6: hm } : {}) });
  }
  if (typeof msg.audio === "string") {
    const d = deDataUrl(msg.audio);
    if (!d) throw falha(422, "áudio do D6 ilegível (data URL esperado); nada foi enviado");
    anexos.push({ nome: `audio-${String(msg.mensagem || msg.id || "d6")}.${d.tipo.split("/")[1]}`.replace(/[^\wÀ-ú .-]/g, "").slice(0, 200), tipo: d.tipo, dados: d.dados, origem: "audio",
      duracao_s: Math.max(1, Math.min(600, Math.ceil(Number(msg.duracao) || 1))), ...(transcricao ? { transcricao: String(transcricao).slice(0, 4000) } : {}) });
  }
  if (msg.audio != null && typeof msg.audio !== "string" && (typeof msg.audio !== "object" || typeof msg.audio.dados !== "string"))
    throw falha(422, "áudio do D6 sem conteúdo (ref: sem dados); nada foi enviado");   // G-3: nunca some em silêncio
  if (msg.envio) {
    const e = (pacote?.envios || []).find((x) => x.id === msg.envio);
    const d = e && deDataUrl(e.imagem);
    if (!d) throw falha(422, "imagem marcada sem conteúdo (gere o pacote do D6 com imagens)");
    const ho = String(e.hash_original || "").replace(/^sha256:/, "");
    const hm = hashD6(e.hash_marcada);
    anexos.push({ nome: `marcada-${msg.versao || "versao"}-${String(e.id)}.png`.slice(0, 200), tipo: d.tipo, dados: d.dados, origem: "imagem_marcada", ...( /^[0-9a-f]{64}$/.test(ho) ? { hash_original: ho } : {}),
      ...(hm ? { _hash_d6: hm } : {}) });
  }
  if (msg.audio && typeof msg.audio === "object" && typeof msg.audio.dados === "string") {
    const d = deDataUrl(msg.audio.dados);
    if (!d) throw falha(422, "áudio do D6 ilegível (ref: sem dados)");
    anexos.push({ nome: `audio-${String(msg.id)}.${d.tipo.split("/")[1]}`, tipo: d.tipo, dados: d.dados, origem: "audio",
      duracao_s: Math.max(1, Math.min(600, Math.ceil(Number(msg.audio.duracao) || 1))), ...(transcricao ? { transcricao: String(transcricao).slice(0, 4000) } : {}) });
  }
  const texto = String(msg.texto || "").trim() || (msg.envio ? "Imagem marcada (D6)." : msg.audio ? "Mensagem de voz." : "");
  return { texto, anexos };
}

/**
 * Pedido da CAPTURA do D6 (1922bd5/a8471a0, `captura-core.js` montarPedido → postMessage "pedido"): {texto, projeto, versao, url,
 * anexos:[{tipo: captura|regiao|marcada|print|imagem|audio, nome, hash:"sha256:…", dados: data URL, duracao, origem?}]} → texto + anexos.
 * marcada/regiao → imagem_marcada (com hash_original quando o D6 informa a tela original); áudio → áudio com duração; o resto → anexo.
 */
export function dePedidoCapturaD6(p, { transcricao } = {}) {
  if (!p || typeof p !== "object" || !Array.isArray(p.anexos || [])) throw falha(422, "pedido da captura do D6 ilegível");
  const anexos = (p.anexos || []).map((a, i) => {
    const d = deDataUrl(a.dados);
    if (!d) throw falha(422, "anexo " + (i + 1) + " do D6 sem conteúdo");
    const ext = d.tipo.split("/")[1];
    const nome = (String(a.nome || a.tipo || "anexo").replace(/[^\wÀ-ú .-]/g, "").slice(0, 150) || "anexo") + "-" + (i + 1) + "." + ext;
    if (a.tipo === "audio") return { nome, tipo: d.tipo, dados: d.dados, origem: "audio", duracao_s: Math.max(1, Math.min(600, Math.ceil(Number(a.duracao) || 1))),
      ...(transcricao ? { transcricao: String(transcricao).slice(0, 4000) } : {}) };
    const ho = String(a.origem?.hash_original || "").replace(/^sha256:/, ""), h6 = hashD6(a.hash);
    return { nome, tipo: d.tipo, dados: d.dados, origem: a.tipo === "marcada" || a.tipo === "regiao" ? "imagem_marcada" : "anexo", ...(/^[0-9a-f]{64}$/.test(ho) ? { hash_original: ho } : {}),
      ...(h6 ? { _hash_d6: h6 } : {}) };
  });
  const ref = [p.projeto && "projeto " + p.projeto, p.versao && "versão " + p.versao].filter(Boolean).join(", ");
  const texto = (String(p.texto || "").trim() || "Pedido com " + (anexos.some((a) => a.origem === "audio") ? "áudio" : "imagem") + " (captura do D6).") + (ref ? ` [${ref}]` : "");
  return { texto: texto.slice(0, 4000), anexos };
}

/**
 * cliente  = criarCliente(...) do nucleo/cliente-estudio.mjs (já com a rota e a guarda do aparelho)
 * guarda   = {ler, pôr} (localStorage) — lembra a conversa aberta por pessoa e projeto; sem lembrança, ela vem do servidor (V-2)
 * lerAnexo = (sha256) → Promise<string base64 | null> (no D8: Anexos.ler(sha256) → blob → base64)
 */
export function criarCanalJoanaD4({ cliente, guarda, lerAnexo }) {
  const kConversa = (pessoa, projeto, demanda, revisao) => `joana_conversa:${pessoa}:${projeto}` + (demanda ? ":" + revisao + ":" + demanda : "");

  async function estado() {
    const r = await cliente.meusPedidos();
    return r.ok ? "assincrono" : "indisponivel";
  }

  async function subir(projeto, a0) {
    const { _hash_d6, ...a } = a0;   // G-10: campo interno não vai ao servidor
    const local = a.dados ? await hashDosBytes(a.dados).catch(() => null) : null;
    if (a.dados && !local) throw falha(422, "conteúdo de " + a.nome + " ilegível (base64)");
    // INT-1 (v5): o hash do D6 é o SHA-256 dos BYTES (etapa 6 em diante) — conferido contra os bytes, nunca contra o texto do data URL
    if (_hash_d6 && _hash_d6 !== local) throw falha(409, "o conteúdo de " + a.nome + " não confere com o hash do D6 (SHA-256 dos bytes); nada foi enviado");
    let corpo = a;
    if (!a.dados) {   // anexo do D8: o conteúdo está no aparelho
      if (!TIPOS.includes(a.tipo)) throw falha(415, "tipo de anexo não aceito: " + a.tipo);
      const dados = lerAnexo ? await lerAnexo(a.sha256) : null;
      if (!dados) throw falha(422, "anexo " + a.nome + " não está mais no aparelho");
      corpo = { nome: a.nome, tipo: a.tipo, dados, origem: a.tipo.startsWith("audio/") ? "audio" : "anexo" };
    }
    const r = await cliente.enviarAnexo({ projeto, ...corpo });
    if (!r.ok) throw falha(r.status, r.erro);
    if (a.sha256 && r.anexo.sha256 !== a.sha256) throw falha(409, "o servidor calculou outro SHA-256 para " + a.nome + "; nada foi enviado");
    if (local && r.anexo.sha256 !== local) throw falha(409, "o servidor gravou outro SHA-256 (bytes) para " + a.nome + "; a mensagem não foi enviada");
    return r.anexo;
  }

  // V-2 (D3 d9f3e1f): a conversa aberta era lembrada só neste navegador; em outro aparelho a mensagem abria outro pedido e perdia o vínculo.
  // Sem conversa lembrada, quem diz qual é a conversa é o SERVIDOR (meus_pedidos só traz os pedidos do próprio login):
  //  - demanda visual: o pedido da mesma demanda e revisão (antes o servidor devolvia o protocolo, mas o texto da mensagem não era gravado);
  //  - conversa comum: aquela em que a pessoa escreveu por último (seq da cadeia, única entre os protocolos).
  // Não recupera depois de "+ Nova" neste aparelho nem para a chave que já saiu como pedido. Sem resposta do servidor, a mensagem não sai
  // (a fila do aparelho reenvia com a mesma chave): nunca se abre outra conversa por falta de resposta.
  const kNova = (m) => "joana_nova:" + m.pessoa + ":" + m.projeto;
  const LOTE = 6;
  async function recuperar(m, k) {
    if (!m.demanda && guarda.ler(kNova(m))) return;
    const lista = await cliente.meusPedidos(m.projeto);
    if (!lista.ok) throw falha(lista.status, lista.erro);
    const meus = (lista.pedidos || []).filter((p) => p.projeto === m.projeto && (m.demanda ? p.demanda_visual === m.demanda && p.revisao_visual === m.revisao : !p.demanda_visual));
    let achado = meus[0], ultima = -1;
    for (let i = 0; meus.length > 1 && i < meus.length; i += LOTE) {
      const lote = meus.slice(i, i + LOTE), lidos = await Promise.all(lote.map((p) => cliente.acompanhar(p.protocolo)));
      lidos.forEach((c, j) => {
        if (!c.ok) { if (c.status === 403 || c.status === 404) return; throw falha(c.status, c.erro); }
        const seq = Math.max(-1, ...(c.eventos || []).filter((e) => e.autor === "solicitante").map((e) => Number(e.seq)));
        if (seq > ultima) { ultima = seq; achado = lote[j]; }
      });
    }
    // enquanto o servidor respondia, outra aba pode ter aberto conversa ou tocado "+ Nova": o que está no aparelho vale
    if (achado && !guarda.ler(k)?.protocolo && (m.demanda || !guarda.ler(kNova(m)))) guarda.pôr(k, { protocolo: achado.protocolo, desde: new Date().toISOString() });
  }

  /** m = { projeto, pessoa, texto, anexos[], chave, demanda?, revisao? } (+ opcional d6: { mensagem | pedido, pacote, transcricao })
   *  demanda = DV-001… e revisao = a revisão do D6 (etapa 8): uma conversa (um pedido) por demanda visual; sem elas, uma conversa por
   *  pessoa e projeto, como antes */
  // RC2 · A-2 (proposta do D5 6627da0, refeita à mão): enquanto a conversa não existe, um envio por vez — o 1º vira o pedido e os
  // seguintes entram nele (antes: primeiras mensagens juntas abriam uma conversa cada)
  const vez = new Map();
  async function enviar(m) {
    const k = m && m.pessoa && m.projeto ? kConversa(m.pessoa, m.projeto, m.demanda, m.revisao) : null;
    if (!k || guarda.ler(k)?.protocolo) return enviarUm(m);
    const p = (vez.get(k) || Promise.resolve()).catch(() => {}).then(() => enviarUm(m));
    vez.set(k, p); p.finally(() => { if (vez.get(k) === p) vez.delete(k); }).catch(() => {});
    return p;
  }
  async function enviarUm(m) {
    if (!m || !RE_CHAVE.test(String(m.chave || ""))) throw falha(422, "chave de idempotência inválida");
    if (!m.projeto || !m.pessoa) throw falha(422, "projeto e pessoa obrigatórios");
    if (m.demanda !== undefined && m.demanda !== null && !RE_DEMANDA.test(String(m.demanda))) throw falha(422, "demanda inválida (DV-001…)");
    if (m.demanda && !(typeof m.revisao === "string" && m.revisao.length >= 1 && m.revisao.length <= 120)) throw falha(422, "demanda visual sem a revisão do D6");
    let texto = String(m.texto || "").trim(), brutos = [...(m.anexos || [])];
    if (m.d6) {   // mensagem da aprovação visual ({mensagem, pacote}) ou pedido da captura ({pedido}) do D6
      const x = m.d6.pedido ? dePedidoCapturaD6(m.d6.pedido, { transcricao: m.d6.transcricao }) : deMensagemD6(m.d6.mensagem, m.d6.pacote, { transcricao: m.d6.transcricao });
      texto = texto || x.texto; brutos = brutos.concat(x.anexos);
    }
    if (brutos.length > 10) throw falha(422, "no máximo 10 anexos por mensagem");
    // C-10 (consolidação D1): imagem/arquivo SEM texto (o servidor exige texto): a mensagem vai com um texto fixo que diz isso, em vez de
    // ser recusada (422) e sumir da conversa. Áudio continua com o texto do D6 ("Mensagem de voz.").
    if (!texto && brutos.length) texto = brutos.some((a) => String(a.tipo || "").startsWith("image/")) ? "Imagem enviada sem texto." : "Arquivo enviado sem texto.";
    const sem = await sha256txt(`${CONTRATO}\n${m.pessoa}\n${m.projeto}\n${m.chave}` + (m.demanda ? "\n" + m.revisao + "\n" + m.demanda : ""));
    const kFeito = "joana_chave:" + sem.slice(0, 32);
    const feito = guarda.ler(kFeito);
    if (feito && feito.protocolo) return feito;   // a fila do D8 reenviou uma chave já aceita (mesmo armazenamento do aparelho que a fila)
    const k = kConversa(m.pessoa, m.projeto, m.demanda, m.revisao), kPedido = "joana_como_pedido:" + sem.slice(0, 32);
    if (!guarda.ler(k)?.protocolo && !guarda.ler(kPedido)) await recuperar(m, k);   // V-2
    const anexos = [];
    for (const a of brutos) anexos.push(await subir(m.projeto, a));
    const aceito = (protocolo) => { const v = { protocolo, recebida_em: new Date().toISOString() }; guarda.pôr(kFeito, v); return v; };
    // RC2 · A-1 (proposta do D5): a chave já tentada como PEDIDO (resposta perdida) repete como PEDIDO — o servidor devolve o mesmo protocolo
    // pelo pedido_id —, nunca como mensagem de outra conversa (antes: a 1ª mensagem era gravada de novo em outro protocolo)
    const aberto = guarda.ler(k), tentado = guarda.ler(kPedido);
    if (aberto && aberto.protocolo && !tentado) {
      // `repetir`: no D8 a chave já separa o segundo toque (mesma chave) da mensagem repetida de propósito (outra chave)
      const r = await cliente.enviarMensagem(aberto.protocolo, texto, { idem: "msg-" + sem.slice(0, 24), repetir: true, ...(anexos.length ? { anexos } : {}) });
      if (r.ok) return aceito(aberto.protocolo);
      if (r.status !== 403 && r.status !== 404) throw falha(r.status, r.erro);
      guarda.pôr(k, null);   // pedido inacessível (saiu do projeto, por ex.): a próxima conversa abre outro pedido
      if (!m.demanda) guarda.pôr(kNova(m), new Date().toISOString());   // V-2: e não volta a ser recuperado do servidor
      throw falha(r.status, r.erro);
    }
    if (texto.length < 10) throw falha(422, "a primeira mensagem para a Joana precisa de pelo menos 10 caracteres (ela vira o pedido)");
    const inicio = tentado?.em || new Date().toISOString();   // R-1 (D4): vale também para a 1ª tentativa, ainda em curso quando o "+ Nova" é tocado
    if (!tentado) guarda.pôr(kPedido, { em: inicio });
    // C-8 (consolidação D1): sem conversa aberta aqui, este envio É uma conversa nova (1º envio ou "+ Nova"); o pedido_id vem da chave, então o
    // segundo toque/recarga continua idempotente pelo pedido_id — o servidor não junta pelo texto (antes: "+ Nova" com o mesmo texto voltava ao
    // protocolo antigo e os anexos da nova se perdiam)
    const pedido = { projeto: m.projeto, texto, pedido_id: "ped-" + sem.slice(0, 24), ...(anexos.length ? { anexos } : {}),
      ...(m.demanda ? { demanda_visual: m.demanda, revisao_visual: m.revisao } : {}) };
    let r = await cliente.enviarPedido(m.demanda ? pedido : { ...pedido, nova_conversa: true });
    // rota que ainda não conhece o campo (canal v4 de hoje responde 422 "campos aceitos: …" sem nova_conversa): o MESMO pedido sem ele
    if (!r.ok && r.status === 422 && !m.demanda && /^campos aceitos/.test(String(r.erro || "")) && !/nova_conversa/.test(String(r.erro || ""))) r = await cliente.enviarPedido(pedido);
    if (r.ok || (r.status >= 400 && r.status < 500)) guarda.pôr(kPedido, null);
    if (!r.ok) throw falha(r.status, r.erro);
    // RC2 · item 5: a resposta do reenvio pela chave original é reconhecida (mesmo protocolo, nada duplica), mas só vira a conversa ABERTA
    // se nenhuma outra foi aberta nem houve "+ Nova" depois da 1ª tentativa — conversa encerrada pelo "+ Nova" nunca é reaberta
    const nova = guarda.ler(kNova(m));
    const encerrada = nova && Date.parse(nova) >= Date.parse(inicio);
    if (!guarda.ler(k)?.protocolo && !encerrada) guarda.pôr(k, { protocolo: r.protocolo, desde: new Date().toISOString() });
    return aceito(r.protocolo);
  }

  /** q = { projeto, pessoa, desde, demanda?, revisao? } — desde = hora ISO (só o que veio depois) ou vazio (tudo); demanda = só a conversa dela */
  async function novidades(q) {
    if (!q || !q.projeto) throw falha(422, "projeto obrigatório");
    const lista = await cliente.meusPedidos(q.projeto);
    if (!lista.ok) throw falha(lista.status, lista.erro);
    const desde = q.desde ? Date.parse(q.desde) : NaN;
    const out = [], lidos = q.lidos || null, atual = (await guarda.ler(kConversa(q.pessoa, q.projeto, q.demanda, q.revisao)))?.protocolo;
    const meus = (lista.pedidos || []).filter((p) => !(q.demanda && (p.demanda_visual !== q.demanda || (q.revisao && p.revisao_visual !== q.revisao))));
    // D4, 02/01/2027 (a tela demorava 11 a 13 s por volta): a conversa em uso vem primeiro e é entregue na hora; das outras, e das próximas vezes, só o que é novo
    const fila = [...meus.filter((p) => p.protocolo === atual), ...meus.filter((p) => p.protocolo !== atual)];
    const ler = async (p) => {
      // o ponto de leitura só anda 2 minutos depois: um número menor pode ser gravado depois de um maior (AP-2), e assim ele ainda é pego
      const l = lidos?.[p.protocolo] || { de: 0, ate: 0, em: 0 }, c = await cliente.acompanhar(p.protocolo, l.de), desta = [];
      if (!c.ok) return;
      let ate = l.ate, segura = false;
      for (const e of c.eventos || []) {
        // `fala` vazia = o banco disse para não mostrar. Recente ainda pode mudar (espera longa que não virou ordem): a próxima volta lê de novo daqui
        if (e.fala === "" && Date.now() - Date.parse(e.em) < 5 * 60e3) segura = true;
        if (!segura) ate = Math.max(ate, Number(e.seq) || 0);
        if (!Number.isNaN(desde) && Date.parse(e.em) <= desde) continue;
        // v5.5 · item 1: mensagem automática (confirmação técnica, de banco antigo) nunca vira mensagem na conversa
        if (e.tipo === "recebimento_confirmado") continue;
        if (e.autor === "solicitante" || e.autor === "sistema" || e.autor === "renato") continue;   // o que a própria pessoa escreveu ela já vê
        if (e.fala === "" && e.tipo !== "resposta_joana") continue;
        const texto = e.fala ? e.fala : e.tipo === "resposta_joana" ? e.texto : `${TEXTO_RETORNO[e.tipo] || e.tipo}: ${e.texto || ""}`.trim();
        desta.push({ id: `${p.protocolo}#${e.seq}`, de: "joana", texto, em: e.em, protocolo: p.protocolo, tipo: e.tipo,
          ...(e.responde_a != null ? { responde_a: Number(e.responde_a) } : {}),   // RC2 · A-5: a qual mensagem a Joana respondeu
          natureza: e.tipo === "resposta_joana" ? "resposta_definitiva" : "retorno_do_fluxo", definitiva: e.tipo === "resposta_joana" });
      }
      out.push(...desta);
      if (desta.length && q.aoChegar) q.aoChegar(emOrdem(desta));
      if (lidos) lidos[p.protocolo] = Date.now() - l.em >= 120e3 ? { de: l.ate, ate, em: Date.now() } : { ...l, ate };   // só depois de entregue: se a tela falhar no meio, lê de novo
    };
    const emOrdem = (l) => l.sort((a, b) => Date.parse(a.em) - Date.parse(b.em) || a.id.localeCompare(b.id));
    if (fila.length) await ler(fila[0]);
    for (let i = 1; i < fila.length; i += 4) await Promise.all(fila.slice(i, i + 4).map(ler));
    return emOrdem(out);
  }

  /** "Transformar em demanda" no D8 → liga o trabalho (AGD-…) ao protocolo aberto (A-14) */
  async function ligarTrabalho({ projeto, pessoa, trabalho, demanda, revisao }) {
    const aberto = guarda.ler(kConversa(pessoa, projeto, demanda, revisao));
    if (!aberto?.protocolo) throw falha(409, "não há conversa aberta com a Joana neste projeto");
    const r = await cliente.ligarTrabalho(aberto.protocolo, trabalho);
    if (!r.ok) throw falha(r.status, r.erro);
    return { protocolo: aberto.protocolo, trabalho };
  }

  return { versao: CONTRATO, estado, enviar, novidades, ligarTrabalho };
}
