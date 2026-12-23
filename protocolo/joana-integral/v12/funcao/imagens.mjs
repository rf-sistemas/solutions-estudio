// Joana integral v1.2 · prints e imagens da MENSAGEM que está sendo respondida (D1, 21/12/2026). Núcleo e trava sem mudança.
// 1) pergunta ao banco quais imagens estão vinculadas a ESTA mensagem (joana_integral_imagens: pedido, solicitante, seq e ciência);
// 2) baixa do Storage privado e confere o SHA-256 dos bytes; 3) entrega ao modelo como input_image (data URL, nada de link público).
// Tudo o que não puder ser aberto vira uma NOTA explícita para a Joana dizer que não viu — ela não adivinha conteúdo de imagem.
export const TIPOS = new Set(["image/png", "image/jpeg", "image/webp"]);
const MARCA = (seq) => `⟦imagens:${seq}⟧`;
export const REGRAS = [
  "IMAGENS: quando a mensagem trouxer imagens (prints), olhe cada uma antes de responder.",
  "Leia os textos visíveis, inclusive mensagens de erro, números e rótulos de botões.",
  "Aponte as marcações do Renato (círculos, setas, sublinhados, destaques, rabiscos) e diga exatamente o que cada uma marca.",
  "Descreva só o que está visível. Se algo estiver ilegível, cortado ou ambíguo, diga isso e pergunte; não complete com suposição.",
  "Se houver nota de imagem que não pôde ser aberta, diga que não conseguiu ver aquela imagem e peça para reenviar. Nunca descreva o conteúdo de uma imagem que você não recebeu.",
].join("\n");

const b64 = (u8) => { let s = ""; for (let i = 0; i < u8.length; i += 0x8000) s += String.fromCharCode(...u8.subarray(i, i + 0x8000)); return btoa(s); };
const hex = (buf) => [...new Uint8Array(buf)].map((x) => x.toString(16).padStart(2, "0")).join("");

/** @returns {Promise<{partes: object[], notas: string[], ms: number, enviadas: number}>} */
export async function carregarImagens(msg, dep) {
  const t0 = dep.agora(), partes = [], notas = [];
  const r = await dep.rpc("joana_integral_imagens", { p: { protocolo: msg.protocolo, seq: msg.seq, segredo: dep.segredo } });
  if (!r || r.status !== 200) return { partes, notas, ms: dep.agora() - t0, enviadas: 0 };
  const anexos = r.anexos || [];
  if (!anexos.length) return { partes, notas, ms: dep.agora() - t0, enviadas: 0 };
  const imgs = anexos.filter((a) => a.tipo?.startsWith("image/")), outros = anexos.filter((a) => !a.tipo?.startsWith("image/"));
  for (const o of outros) notas.push(`O anexo "${o.nome}" (${o.tipo}) não é imagem e não foi aberto nesta conversa rápida.`);
  if (!r.ciencia) {
    if (imgs.length) notas.push(`Esta mensagem tem ${imgs.length} imagem(ns), mas o envio de imagens ao provedor de IA ainda não tem a ciência do Renato para este projeto: você NÃO recebeu essas imagens.`);
    return { partes, notas, ms: dep.agora() - t0, enviadas: 0 };
  }
  const escolhidas = imgs.slice(0, r.max);
  for (const a of imgs.slice(r.max)) notas.push(`A imagem "${a.nome}" passou do limite de ${r.max} por mensagem e não foi enviada a você.`);
  const lidas = await Promise.all(escolhidas.map(async (a, i) => {
    if (!TIPOS.has(a.tipo)) return { nota: `A imagem "${a.nome}" (${a.tipo}) é de um formato que não abro aqui (aceito PNG, JPG e WEBP).` };
    if (Number(a.tamanho) > r.bytes_max) return { nota: `A imagem "${a.nome}" passa de ${Math.round(r.bytes_max / 1048576)} MB e não foi enviada a você.` };
    let bytes = null;
    for (let t = 0; t < 3 && !bytes; t++) {     // o arquivo pode estar terminando de subir
      try { bytes = await dep.baixar(a.caminho); } catch { bytes = null; }
      if (!bytes && t < 2) await new Promise((x) => setTimeout(x, 300));
    }
    if (!bytes) return { nota: `A imagem "${a.nome}" não pôde ser aberta (arquivo indisponível).` };
    if (hex(await crypto.subtle.digest("SHA-256", bytes)) !== a.sha256) return { nota: `A imagem "${a.nome}" não confere com o arquivo registrado e não foi enviada a você.` };
    return { parte: [{ type: "input_text", text: `Imagem ${i + 1}: "${a.nome}"${a.origem === "imagem_marcada" ? " (marcada pelo Renato no Estúdio)" : ""}` },
                     { type: "input_image", image_url: `data:${a.tipo};base64,${b64(bytes)}`, detail: r.detalhe || "high" }] };
  }));
  for (const l of lidas) l.parte ? partes.push(...l.parte) : notas.push(l.nota);
  return { partes, notas, ms: dep.agora() - t0, enviadas: lidas.filter((l) => l.parte).length };
}

/** marca a mensagem certa no contexto (pelo seq) para o embrulho do modelo achar onde pôr as imagens */
export function marcarContexto(ctx, seq, carga) {
  if (!ctx || !Array.isArray(ctx.conversa) || (!carga.partes.length && !carga.notas.length)) return ctx;
  return { ...ctx, conversa: ctx.conversa.map((h) => Number(h.seq) === Number(seq) && h.autor === "solicitante" ? { ...h, texto: `${h.texto}\n${MARCA(seq)}` } : h) };
}
/** troca a mensagem marcada por texto + notas + imagens; acrescenta as regras de leitura às instruções */
export function embrulharModelo(modelo, seq, carga) {
  if (!carga.partes.length && !carga.notas.length) return modelo;
  const m = MARCA(seq);
  return async function* (p) {
    const input = p.input.map((it) => typeof it.content === "string" && it.role === "user" && it.content.includes(m)
      ? { role: "user", content: [{ type: "input_text", text: it.content.replace("\n" + m, "") + (carga.notas.length ? "\n\n[Notas do sistema sobre os anexos]\n- " + carga.notas.join("\n- ") : "") }, ...carga.partes] }
      : it);
    yield* modelo({ ...p, instructions: p.instructions + "\n\n" + REGRAS, input });
  };
}
