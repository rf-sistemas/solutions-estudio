// D4 · Demanda nº 20 · 2ª missão — adaptador REAL do canal Joana para a tela do D8, no contrato `sol.canal-joana/1`
// (estudio-integrado/CONTRATO-VISUAL-D4.md e canal-joana.js do D8 @2bace24). Entra no lugar de `simJoana` sem mudar a tela nem a fila
// de saída do D8. Não altera nenhum arquivo do D8, D6 ou D7. Sem tela, sem credencial: usa a sessão da pessoa pela rota do Estúdio.
//   estado()     → "assincrono" (caminho A: a Joana responde pelo conector, na próxima rodada) ou "indisponivel". Nunca "ao_vivo".
//   enviar(m)    → { protocolo, recebida_em }. A PRIMEIRA mensagem da pessoa no projeto vira pedido (demanda com protocolo DEM-…);
//                  as seguintes entram na conversa desse protocolo. pedido_id/idem são DERIVADOS da `chave` (SHA-256): a mesma chave
//                  nunca gera duas mensagens, nem depois de recarregar a página (sem memória local).
//   novidades(q) → respostas da Joana e retornos do Maestro/revisão (andamento, entrega, impedimento, correção) como mensagens
//                  { id, de: "joana", texto, em, protocolo, tipo }. `tipo` é extensão (o D8 pode ignorar).
// Anexos do D8 ({nome,tipo,tamanho,sha256,print?}): o conteúdo sai do aparelho (lerAnexo, injetado) para /estudio/v1/anexos e o
// SHA-256 devolvido pelo servidor tem de ser o mesmo. Mensagens do D6 (imagem marcada, áudio): deMensagemD6() transforma em anexos.
// Nada aqui conhece o Motor pago.

export const CONTRATO = "sol.canal-joana/1";
const RE_CHAVE = /^[A-Za-z0-9_-]{8,80}$/;
const TIPOS = ["image/png", "image/jpeg", "image/webp", "image/gif", "application/pdf", "text/plain", "audio/webm", "audio/ogg", "audio/mp4", "audio/mpeg", "audio/wav"];
const hexa = (b) => [...b].map((x) => x.toString(16).padStart(2, "0")).join("");
const sha256txt = async (t) => hexa(new Uint8Array(await crypto.subtle.digest("SHA-256", new TextEncoder().encode(t))));
const falha = (codigo, erro) => Object.assign(new Error(erro), { codigo, ...(codigo === 0 ? { offline: true } : {}) });
const TEXTO_RETORNO = { andamento: "Andamento", entrega: "Entrega", impedimento: "Impedimento", correcao_solicitada: "Correção pedida pela revisão", encaminhado: "Encaminhado ao Maestro" };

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
  if (msg.envio) {
    const e = (pacote?.envios || []).find((x) => x.id === msg.envio);
    const d = e && deDataUrl(e.imagem);
    if (!d) throw falha(422, "imagem marcada sem conteúdo (gere o pacote do D6 com imagens)");
    const ho = String(e.hash_original || "").replace(/^sha256:/, "");
    anexos.push({ nome: `marcada-${msg.versao || "versao"}-${String(e.id)}.png`.slice(0, 200), tipo: d.tipo, dados: d.dados, origem: "imagem_marcada", ...( /^[0-9a-f]{64}$/.test(ho) ? { hash_original: ho } : {}) });
  }
  if (msg.audio && typeof msg.audio.dados === "string") {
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
    const ho = String(a.origem?.hash_original || "").replace(/^sha256:/, "");
    return { nome, tipo: d.tipo, dados: d.dados, origem: a.tipo === "marcada" || a.tipo === "regiao" ? "imagem_marcada" : "anexo", ...(/^[0-9a-f]{64}$/.test(ho) ? { hash_original: ho } : {}) };
  });
  const ref = [p.projeto && "projeto " + p.projeto, p.versao && "versão " + p.versao].filter(Boolean).join(", ");
  const texto = (String(p.texto || "").trim() || "Pedido com " + (anexos.some((a) => a.origem === "audio") ? "áudio" : "imagem") + " (captura do D6).") + (ref ? ` [${ref}]` : "");
  return { texto: texto.slice(0, 4000), anexos };
}

/**
 * cliente  = criarCliente(...) do nucleo/cliente-estudio.mjs (já com a rota e a guarda do aparelho)
 * guarda   = {ler, pôr} (localStorage) — só para lembrar a conversa aberta por pessoa e projeto
 * lerAnexo = (sha256) → Promise<string base64 | null> (no D8: Anexos.ler(sha256) → blob → base64)
 */
export function criarCanalJoanaD4({ cliente, guarda, lerAnexo }) {
  const kConversa = (pessoa, projeto) => `joana_conversa:${pessoa}:${projeto}`;

  async function estado() {
    const r = await cliente.meusPedidos();
    return r.ok ? "assincrono" : "indisponivel";
  }

  async function subir(projeto, a) {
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
    return r.anexo;
  }

  /** m = { projeto, pessoa, texto, anexos[], chave } (+ opcional d6: { mensagem, pacote, transcricao }) */
  async function enviar(m) {
    if (!m || !RE_CHAVE.test(String(m.chave || ""))) throw falha(422, "chave de idempotência inválida");
    if (!m.projeto || !m.pessoa) throw falha(422, "projeto e pessoa obrigatórios");
    let texto = String(m.texto || "").trim(), brutos = [...(m.anexos || [])];
    if (m.d6) {   // mensagem da aprovação visual ({mensagem, pacote}) ou pedido da captura ({pedido}) do D6
      const x = m.d6.pedido ? dePedidoCapturaD6(m.d6.pedido, { transcricao: m.d6.transcricao }) : deMensagemD6(m.d6.mensagem, m.d6.pacote, { transcricao: m.d6.transcricao });
      texto = texto || x.texto; brutos = brutos.concat(x.anexos);
    }
    if (brutos.length > 10) throw falha(422, "no máximo 10 anexos por mensagem");
    const sem = await sha256txt(`${CONTRATO}\n${m.pessoa}\n${m.projeto}\n${m.chave}`);
    const kFeito = "joana_chave:" + sem.slice(0, 32);
    const feito = guarda.ler(kFeito);
    if (feito && feito.protocolo) return feito;   // a fila do D8 reenviou uma chave já aceita (mesmo armazenamento do aparelho que a fila)
    const k = kConversa(m.pessoa, m.projeto);
    const anexos = [];
    for (const a of brutos) anexos.push(await subir(m.projeto, a));
    const aceito = (protocolo) => { const v = { protocolo, recebida_em: new Date().toISOString() }; guarda.pôr(kFeito, v); return v; };
    const aberto = guarda.ler(k);
    if (aberto && aberto.protocolo) {
      // `repetir`: no D8 a chave já separa o segundo toque (mesma chave) da mensagem repetida de propósito (outra chave)
      const r = await cliente.enviarMensagem(aberto.protocolo, texto, { idem: "msg-" + sem.slice(0, 24), repetir: true, ...(anexos.length ? { anexos } : {}) });
      if (r.ok) return aceito(aberto.protocolo);
      if (r.status !== 403 && r.status !== 404) throw falha(r.status, r.erro);
      guarda.pôr(k, null);   // pedido inacessível (saiu do projeto, por ex.): a próxima conversa abre outro pedido
      throw falha(r.status, r.erro);
    }
    if (texto.length < 10) throw falha(422, "a primeira mensagem para a Joana precisa de pelo menos 10 caracteres (ela vira o pedido)");
    const r = await cliente.enviarPedido({ projeto: m.projeto, texto, pedido_id: "ped-" + sem.slice(0, 24), ...(anexos.length ? { anexos } : {}) });
    if (!r.ok) throw falha(r.status, r.erro);
    guarda.pôr(k, { protocolo: r.protocolo, desde: new Date().toISOString() });
    return aceito(r.protocolo);
  }

  /** q = { projeto, pessoa, desde } — desde = hora ISO (só o que veio depois) ou vazio (tudo) */
  async function novidades(q) {
    if (!q || !q.projeto) throw falha(422, "projeto obrigatório");
    const lista = await cliente.meusPedidos(q.projeto);
    if (!lista.ok) throw falha(lista.status, lista.erro);
    const desde = q.desde ? Date.parse(q.desde) : NaN;
    const out = [];
    for (const p of lista.pedidos || []) {
      const c = await cliente.acompanhar(p.protocolo);
      if (!c.ok) continue;
      for (const e of c.eventos || []) {
        if (!Number.isNaN(desde) && Date.parse(e.em) <= desde) continue;
        if (e.autor === "solicitante" || e.autor === "sistema" || e.autor === "renato") continue;   // o que a própria pessoa escreveu ela já vê
        const texto = e.tipo === "resposta_joana" ? e.texto : `${TEXTO_RETORNO[e.tipo] || e.tipo}: ${e.texto || ""}`.trim();
        out.push({ id: `${p.protocolo}#${e.seq}`, de: "joana", texto, em: e.em, protocolo: p.protocolo, tipo: e.tipo });
      }
    }
    return out.sort((a, b) => Date.parse(a.em) - Date.parse(b.em) || a.id.localeCompare(b.id));
  }

  /** "Transformar em demanda" no D8 → liga o trabalho (AGD-…) ao protocolo aberto (A-14) */
  async function ligarTrabalho({ projeto, pessoa, trabalho }) {
    const aberto = guarda.ler(kConversa(pessoa, projeto));
    if (!aberto?.protocolo) throw falha(409, "não há conversa aberta com a Joana neste projeto");
    const r = await cliente.ligarTrabalho(aberto.protocolo, trabalho);
    if (!r.ok) throw falha(r.status, r.erro);
    return { protocolo: aberto.protocolo, trabalho };
  }

  return { versao: CONTRATO, estado, enviar, novidades, ligarTrabalho };
}
