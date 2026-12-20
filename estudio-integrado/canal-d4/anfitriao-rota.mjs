// D8 · Demanda nº 20 · integração do canal da Joana — ANFITRIÃO AUTENTICADO da rota do D4 (item 3: "preparar a rota autenticada").
// A rota do D4 (rota/estudio-joana.ts @9835cf8, usada sem mudança) recebe tudo injetado e diz: "D8: hospedar a rota (recomendado também
// exigir `operadores` no anfitrião)". Este módulo é esse anfitrião. Roda igual no navegador (prévia, banco PGlite) e no Node (laboratório,
// Postgres 16 descartável). Na instalação real ele vira a entrada de uma função do Estúdio, trocando só as peças injetadas:
//   sessoes.conferir(token) → auth.getUser(token) do Supabase + operador ativo     (aqui: sessões FICTÍCIAS do laboratório)
//   rpc(op, p)              → public.estudio_joana com a chave de serviço, no servidor (aqui: o Postgres descartável)
//   armazem                 → Storage privado, bucket estudio-joana               (aqui: memória/IndexedDB do laboratório)
// O que o anfitrião garante ANTES de a rota rodar:
//   - só caminhos /estudio/v1/… (anexos e pedidos); qualquer outro, inclusive a função do Motor, é 404 — este anfitrião não conhece o Motor;
//   - só GET e POST (405); POST só com Content-Type application/json (415) e corpo até 36 MB (413: 25 MB em base64 + folga);
//   - Origin, quando o navegador manda, tem de ser uma das origens do Estúdio (403); POST sem Origin só de chamador de servidor (aceito
//     apenas se `aceitarSemOrigem`, desligado por padrão);
//   - Authorization: Bearer <token> obrigatório (401); a pessoa vem SEMPRE da sessão conferida, nunca do corpo; pessoa desligada = 403;
//   - resposta sempre JSON com cache-control: no-store e nosniff; erros internos viram 503 sem detalhe;
//   - registro de cada chamada (quando, pessoa, método, caminho, status) — sem corpo, sem token.
export const BASE = "/estudio/v1/";
export const CORPO_MAX = 36 * 1024 * 1024;

export function criarAnfitriao({ rota, sessoes, rpc, armazem, cadastro, origens = [], aceitarSemOrigem = false, registrar = () => {} }) {
  if (typeof rota !== "function" || !sessoes || typeof sessoes.conferir !== "function" || typeof rpc !== "function") throw new Error("anfitrião: rota, sessoes e rpc são obrigatórios");
  const cab = { "content-type": "application/json; charset=utf-8", "cache-control": "no-store", "x-content-type-options": "nosniff" };
  const responder = (status, corpo) => ({ status, cabecalhos: { ...cab }, corpo });
  const ler = (h, k) => { if (!h) return null; if (typeof h.get === "function") return h.get(k); const e = Object.entries(h).find(([n]) => n.toLowerCase() === k); return e ? e[1] : null; };

  return async function atender({ metodo, url, cabecalhos, corpo }) {
    const m = String(metodo || "").toUpperCase(); let caminho = "/";
    try { caminho = new URL(url, "http://anfitriao.local").pathname; } catch (_) { return responder(400, { erro: "endereço inválido" }); }
    let pessoa = null;
    const fim = (r) => { registrar({ em: new Date().toISOString(), pessoa, metodo: m, caminho, status: r.status }); return r; };
    if (!caminho.startsWith(BASE)) return fim(responder(404, { erro: "rota inexistente" }));
    if (m !== "GET" && m !== "POST") return fim(responder(405, { erro: "método não aceito" }));
    const origem = ler(cabecalhos, "origin");
    if (origem && !origens.includes(origem)) return fim(responder(403, { erro: "origem não autorizada" }));
    if (m === "POST" && !origem && !aceitarSemOrigem) return fim(responder(403, { erro: "origem ausente" }));
    const aut = String(ler(cabecalhos, "authorization") || "");
    const token = /^Bearer [A-Za-z0-9._~+/=-]{16,4096}$/.test(aut) ? aut.slice(7) : null;
    if (!token) return fim(responder(401, { erro: "faça o login no Estúdio" }));
    let s = null;
    try { s = await sessoes.conferir(token); } catch (_) { return fim(responder(503, { erro: "login indisponível; tente de novo" })); }
    if (!s || !s.id) return fim(responder(401, { erro: "sessão vencida; entre de novo" }));
    pessoa = s.id;
    if (s.ativo === false) return fim(responder(403, { erro: "pessoa desligada do Estúdio" }));
    let txt = null;
    if (m === "POST") {
      if (!/^application\/json(\s*;|$)/i.test(String(ler(cabecalhos, "content-type") || ""))) return fim(responder(415, { erro: "envie JSON" }));
      txt = typeof corpo === "string" ? corpo : corpo == null ? "" : String(corpo);
      if (txt.length > CORPO_MAX) return fim(responder(413, { erro: "corpo grande demais" }));
    }
    try {
      const r = await rota(m, caminho + (url.includes("?") ? "?" + url.split("?")[1] : ""), txt, { id: s.id, nome: String(s.nome || "").slice(0, 120) }, rpc, armazem, cadastro);   // v4 (B-1): sem `cadastro` a rota do D4 responde 503 (falha fechada)
      return fim(responder(r.status, r.corpo));
    } catch (_) { return fim(responder(503, { erro: "registro indisponível; tente de novo" })); }
  };
}

/** sessões FICTÍCIAS do laboratório: token aleatório por login; nada disso existe na instalação real (lá é o Supabase Auth) */
export function sessoesLaboratorio({ pessoas, aleatorio }) {
  const ativas = new Map(), desligadas = new Set();
  const hex = (b) => [...b].map((x) => x.toString(16).padStart(2, "0")).join("");
  return {
    entrar(id, nome) { if (!pessoas[id]) throw new Error("pessoa fora do laboratório"); const t = "lab-" + hex(aleatorio(24)); ativas.set(t, { id: pessoas[id], nome, chave: id }); return t; },
    sair(token) { ativas.delete(token); },
    desligar(id) { desligadas.add(pessoas[id]); },
    religar(id) { desligadas.delete(pessoas[id]); },
    async conferir(token) { const s = ativas.get(token); return s ? { id: s.id, nome: s.nome, ativo: !desligadas.has(s.id) } : null; },
  };
}

/** armazém do laboratório (o Storage privado): só bytes por caminho <projeto>/<pessoa>/<sha256>; `mapa` pode ser persistente */
export function armazemMemoria(mapa = new Map()) {
  return {
    gravar: async (c, b) => { await mapa.set(c, Uint8Array.from(b)); },
    info: async (c) => { const b = await mapa.get(c); return b ? { tamanho: b.length } : null; },
    ler: async (c) => { const b = await mapa.get(c); if (!b) throw new Error("arquivo ausente"); return b; },
    quantos: async () => (typeof mapa.size === "number" ? mapa.size : (await mapa.keys()).length),
  };
}
