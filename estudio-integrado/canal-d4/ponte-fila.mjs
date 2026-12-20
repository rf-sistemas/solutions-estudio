// D8 · Demanda nº 20 · integração do canal da Joana — liga a FILA DE SAÍDA do D8 (cliente-estudio.js, sem mudança) ao canal VERDADEIRO
// do D4 (adaptador sol.canal-joana/1 + cliente + rota @be0b5be). É o único ponto em que a tela decide para onde vai cada ação:
//   conversar            → canal.enviar (1ª mensagem = pedido com protocolo DEM; as seguintes entram na conversa do protocolo)
//   ligarTrabalho        → canal.ligarTrabalho (vínculo do protocolo DEM com o trabalho AGD-… do mesmo projeto, A-14/G-8)
//   pedirCorrecaoJoana   → cliente.pedirCorrecao (correção do solicitante depois de uma entrega)
//   qualquer outra ação  → o núcleo do Estúdio (servidor simulado nesta prévia), como antes
// Nada aqui chama o Motor: a escolha de canal é a do D4 (escolherCanal) e "Automático" é sempre a Joana.
// Regras da fila (item 6 e 7 da missão):
//   - a chave da fila é a chave de idempotência do D4 (pedido_id/idem derivados dela): reenviar, recarregar ou duas abas = UM envio;
//   - sem conexão (status 0) ou servidor fora (5xx): o item FICA na fila e é reenviado com a mesma chave;
//   - recusa definitiva (4xx): o item sai da fila com a resposta { ok:false, codigo, motivo } — nunca vira "enviado"; o texto e os anexos
//     voltam para o rascunho da pessoa (nada some);
//   - só há "enviado" com o protocolo devolvido pelo servidor.
const RE_CHAVE = /^[A-Za-z0-9_-]{8,80}$/;
const hexa = (b) => [...b].map((x) => x.toString(16).padStart(2, "0")).join("");
const sha256txt = async (t) => hexa(new Uint8Array(await crypto.subtle.digest("SHA-256", new TextEncoder().encode(t))));
const B64 = (u8) => { let s = ""; for (let i = 0; i < u8.length; i += 0x8000) s += String.fromCharCode(...u8.subarray(i, i + 0x8000)); return btoa(s); };

// A tabela situação do D4 → estado do D8 (G-8) fica no contrato da tela: canal-joana.js (SITUACAO_D4, ROTULO_SITUACAO_D4).

export function criarPonteFila({ canal, cliente, outro, pessoaDe = (u) => u, lerArquivo }) {
  const falhaRede = (e) => e && (e.offline || e.codigo === 0 || !e.codigo || e.codigo >= 500);
  const recusa = (e) => ({ ok: false, codigo: e.codigo, motivo: e.message });
  async function d6ComDados(d6) {   // o pedido do D6 fica na fila SEM os bytes (cabem no IndexedDB, não no localStorage); aqui voltam
    const anexos = [];
    for (const a of d6.pedido.anexos || []) {
      const b = await lerArquivo(a.sha256);
      if (!b) throw Object.assign(new Error("o anexo " + a.nome + " não está mais neste aparelho"), { codigo: 422 });
      const { sha256: _s, ...resto } = a;
      anexos.push({ ...resto, dados: `data:${a.mime};base64,` + B64(b) });
    }
    return { ...d6, pedido: { ...d6.pedido, anexos } };
  }
  async function aplicar(u, chave, acao, args) {
    if (!["conversar", "ligarTrabalho", "pedirCorrecaoJoana"].includes(acao)) return outro.aplicar(u, chave, acao, args);
    if (!RE_CHAVE.test(String(chave))) return { ok: false, codigo: 422, motivo: "chave de idempotência inválida" };
    const pessoa = pessoaDe(u);
    try {
      if (acao === "conversar") {
        const m = { projeto: args.projeto, pessoa, texto: args.texto || "", anexos: args.d6 ? [] : (args.anexos || []), chave };
        if (args.d6) m.d6 = await d6ComDados(args.d6);
        const r = await canal.enviar(m);
        return { ok: true, protocolo: r.protocolo, recebida_em: r.recebida_em };
      }
      if (acao === "ligarTrabalho") {
        if (!/^[A-Z]{3}-\d{8}-\d{4,6}$/.test(String(args.trabalho))) return { ok: false, codigo: 422, motivo: "número do trabalho fora do formato" };
        const r = await canal.ligarTrabalho({ projeto: args.projeto, pessoa, trabalho: args.trabalho });
        return { ok: true, ...r };
      }
      const idem = "cor-" + (await sha256txt("cor\n" + chave)).slice(0, 24);
      const r = await cliente.pedirCorrecao(args.protocolo, args.texto, { idem, repetir: true });
      if (r.ok) return { ok: true, protocolo: args.protocolo, situacao: r.situacao };
      throw Object.assign(new Error(r.erro), { codigo: r.status, offline: r.status === 0 });
    } catch (e) {
      if (falhaRede(e)) { const x = new Error(e.message); if (e.offline || e.codigo === 0) x.offline = true; throw x; }
      return recusa(e);
    }
  }
  return { aplicar };
}
