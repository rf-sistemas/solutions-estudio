// D4 · Demanda nº 20 · v5.4 — SESSÕES MANUAIS no canal (contrato SESSAO-MANUAL/1 do D6, 6dff85a) e a COMUNICAÇÃO com o D1.
// Papel do D4 pelo contrato (aprovacao-visual/acompanhamento/sessoes/CONTRATO-SESSOES-MANUAIS.md, seção "D4 — canal de conversa"):
//   1. reconhecer a linha que começa com "SESSÃO:" (ou "SESSAO:") e passá-la pelo leitor do D6 (sessoes-manuais.js, cópia LITERAL de
//      6dff85a — o teste confere o SHA-256 contra o commit): nada de regra própria, nada deduzido de mensagem comum;
//   2. se ok, enviar ao D1 (POST /pts/v1/sessoes, dono da gravação) com a credencial do canal e por = "canal-d4:<pessoa>"; se não, devolver
//      os erros do leitor (ex.: "impedimento exige o motivo em texto").
// O canal NÃO grava sessão própria e não duplica o D1: guarda o evento numa CAIXA DE SAÍDA (estudio_joana.sessoes_saida) só até o D1
// confirmar. Rota do D1 fora do ar ou ainda não publicada (0, 404, 408, 429, 5xx) = fica na fila e volta com espera 2^n min; recusa de
// conteúdo do D1 (400/409/422 ou ok:false) = recusada com o motivo, sem nova tentativa. Reenvio idêntico não duplica (chave do contrato).
import * as M from "./sessoes-manuais.js";

/** o leitor do D6: no Node vem pelo module.exports; no Deno/navegador o arquivo se registra em globalThis.SessoesManuais */
export const SessoesManuais = M.default?.lerLinha ? M.default : globalThis.SessoesManuais;
export const FORMATO = "SESSAO-MANUAL/1";
export const RE_LINHA = /^\s*SESS[ÃA]O\s*:/i;
export const ehLinhaDeSessao = (t) => typeof t === "string" && RE_LINHA.test(t);
const RE_POR = /^[A-Za-z0-9._:-]{3,60}$/;

/**
 * Cliente da Central do D1 para as sessões (rotas do contrato do D6). fetch injetado; sem rede nos testes.
 * enviar(evento) → { status, corpo }   (status 0 = rede/tempo esgotado)
 * ler(horas)     → { ok, eventos, erro? }  GET /pts/v1/painel/sessoes?horas=N, só aceita formato SESSAO-MANUAL/1
 */
export function criarClienteSessoesD1({ fetch, base, credencial, timeout_ms = 8000 }) {
  if (typeof fetch !== "function") throw new Error("fetch obrigatório");
  if (!/^https:\/\/[^/\s]+(\/[^\s]*)?$/.test(String(base || "")) && !/^http:\/\/(localhost|127\.0\.0\.1)(:\d+)?(\/[^\s]*)?$/.test(String(base || "")))
    throw new Error("base da Central do D1 precisa ser https");
  if (!credencial) throw new Error("credencial do canal obrigatória (segredo da função; nunca no navegador)");
  const raiz = String(base).replace(/\/+$/, "");
  const chamar = async (metodo, caminho, corpo) => {
    const ctl = typeof AbortController === "function" ? new AbortController() : null;
    const t = ctl ? setTimeout(() => ctl.abort(), timeout_ms) : null;
    try {
      const r = await fetch(raiz + caminho, { method: metodo, headers: { authorization: "Bearer " + credencial, "content-type": "application/json" },
        ...(corpo ? { body: JSON.stringify(corpo) } : {}), ...(ctl ? { signal: ctl.signal } : {}) });
      let j = null; try { j = await r.json(); } catch { j = null; }
      return { status: r.status, corpo: j };
    } catch (e) { return { status: 0, corpo: null, erro: String(e?.message || e) }; }
    finally { if (t) clearTimeout(t); }
  };
  return {
    enviar: (evento) => chamar("POST", "/pts/v1/sessoes", evento),
    async ler(horas = 48) {
      const r = await chamar("GET", "/pts/v1/painel/sessoes?horas=" + Math.max(1, Math.min(720, Number(horas) || 48)));
      if (r.status !== 200 || !r.corpo) return { ok: false, eventos: [], erro: r.erro || "HTTP " + r.status };
      if (r.corpo.formato !== FORMATO || !Array.isArray(r.corpo.eventos)) return { ok: false, eventos: [], erro: "formato não reconhecido (esperado " + FORMATO + ")" };
      return { ok: true, eventos: r.corpo.eventos, lido_em: r.corpo.lido_em };
    },
  };
}

/**
 * Sessões no canal. rpc = public.estudio_joana (service_role, no servidor); clienteD1 = criarClienteSessoesD1(...) ou null (rota do D1
 * ainda não publicada: tudo fica na fila, nada se perde).
 */
export function criarSessoesCanal({ rpc, clienteD1 = null, agora = () => new Date().toISOString() }) {
  if (typeof rpc !== "function") throw new Error("rpc obrigatório");
  if (!SessoesManuais?.lerLinha) throw new Error("leitor SESSAO-MANUAL/1 do D6 indisponível");

  /** manda UMA sessão da caixa ao D1 e grava o resultado */
  async function entregar(chave, evento) {
    if (!clienteD1) return { situacao: "na_fila", motivo: "rota de sessões do D1 não configurada" };
    const r = await clienteD1.enviar(evento);
    const g = await rpc("sessao_resultado", { chave, status_http: r.status, ...(r.corpo ? { resposta: r.corpo } : {}), ...(r.erro ? { erro: r.erro } : {}) });
    return { situacao: g?.situacao ?? "na_fila", ...(g?.erro ? { erro: g.erro } : {}), status_d1: r.status, ...(r.corpo?.sessao_id ? { sessao_id_d1: r.corpo.sessao_id } : {}) };
  }

  /** um evento já montado (ex.: botão "Sessão manual"): valida pelo leitor do D6, guarda na caixa, tenta entregar já */
  async function registrarEvento(evento, { por }) {
    if (!RE_POR.test(String(por || ""))) return { status: 422, erro: "por inválido" };
    const v = SessoesManuais.validar({ ...evento, por });
    if (!v.ok) return { status: 422, erro: "sessão fora do contrato " + FORMATO, erros: v.erros };
    const g = await rpc("sessao_registrar", { evento: v.evento, por });
    if (!g || (g.status !== 201 && g.status !== 200)) return { status: g?.status ?? 503, erro: g?.erro ?? "caixa de saída indisponível" };
    if (g.situacao !== "na_fila") return { status: 200, chave: g.chave, repetido: true, situacao: g.situacao, evento: v.evento };
    const e = await entregar(g.chave, v.evento);
    return { status: e.situacao === "recusada" ? 422 : 202, chave: g.chave, repetido: g.repetido, evento: v.evento, ...e };
  }

  /** a linha "SESSÃO: …" escrita na conversa */
  async function registrarLinha(linha, { por }) {
    if (!ehLinhaDeSessao(linha)) return { status: 422, erro: "a linha não começa com SESSÃO:" };
    const v = SessoesManuais.lerLinha(linha, { agora: agora(), por });
    if (!v.ok) return { status: 422, erro: "sessão fora do contrato " + FORMATO, erros: v.erros };
    return registrarEvento(v.evento, { por });
  }

  /** o despachante (agenda do canal ou o laço): reenvia o que ficou na fila, na vez de cada um */
  async function despachar({ limite = 20 } = {}) {
    const r = { tentadas: 0, enviadas: 0, recusadas: 0, na_fila: 0 };
    if (!clienteD1) return { ...r, motivo: "rota de sessões do D1 não configurada" };
    const p = await rpc("sessao_pendentes", { limite });
    for (const it of p?.itens ?? []) {
      r.tentadas++;
      const e = await entregar(it.chave, it.evento);
      if (e.situacao === "enviada") r.enviadas++; else if (e.situacao === "recusada") r.recusadas++; else r.na_fila++;
    }
    return r;
  }

  return { registrarLinha, registrarEvento, despachar, situacao: () => rpc("sessoes_situacao", {}) };
}
