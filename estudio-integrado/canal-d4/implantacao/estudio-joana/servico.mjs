// D8 · Demanda nº 20 · PASSO 5 do ROTEIRO v4 do D4 — serviço HTTP da função `estudio-joana` (NÃO IMPLANTADO).
// Liga o anfitrião do D8 (../../anfitriao-rota.mjs, o mesmo testado no laboratório) às peças REAIS do Supabase:
//   sessoes.conferir(token) → sb.auth.getUser(token) + operador ativo (tabela public.operadores, pelo e-mail)
//   rpc(op, p)              → sb.rpc("estudio_joana", { op, p }) com a chave de serviço (só no servidor)
//   armazem                 → Storage privado, bucket `estudio-joana` (passo 3 do D4)
//   cadastro                → criarConferenciaCadastro(rpc) do D4, com a chave FIXADA do Renato (B-1)
// Não conhece o Motor: não importa, não chama e não tem caminho para o estudio-motor.
// Sem dependência de Deno aqui dentro: roda igual no Node (teste) com um `sb` simulado.
import { criarAnfitriao } from "../../anfitriao-rota.mjs";

export const FUNCAO = "estudio-joana";
export const ORIGENS_PADRAO = ["https://rf-sistemas.github.io"];
export const BUCKET_PADRAO = "estudio-joana";

export function rpcSupabase(sb) {
  return async (op, p) => { const { data, error } = await sb.rpc("estudio_joana", { op, p }); if (error) throw new Error("rpc"); return data; };
}

export function sessoesSupabase(sb, { exigirOperador = true } = {}) {
  return {
    async conferir(token) {
      const { data, error } = await sb.auth.getUser(token);
      const u = data && data.user;
      if (error || !u || !u.id) return null;                                     // 401
      const email = String(u.email || "").toLowerCase();
      let ativo = true;
      if (exigirOperador) {
        const { data: op, error: e2 } = email ? await sb.from("operadores").select("email").eq("email", email).eq("ativo", true).maybeSingle() : { data: null, error: null };
        if (e2) throw new Error("operadores");                                   // 503 (falha fechada)
        ativo = !!op;                                                            // fora de operadores = 403
      }
      const nome = String((u.user_metadata && (u.user_metadata.nome || u.user_metadata.name)) || email.split("@")[0] || "").slice(0, 120);
      return { id: u.id, nome, ativo };
    },
  };
}

export function armazemSupabase(sb, bucket = BUCKET_PADRAO) {
  const b = () => sb.storage.from(bucket);
  const partes = (c) => { const i = c.lastIndexOf("/"); return [c.slice(0, i), c.slice(i + 1)]; };
  return {
    async gravar(caminho, bytes, tipo) {
      const { error } = await b().upload(caminho, bytes, { contentType: tipo || "application/octet-stream", upsert: false });
      if (error && !/exists|duplicate/i.test(String(error.message || ""))) throw new Error("armazém");   // mesmo sha = mesmo arquivo
    },
    async info(caminho) {
      const [dir, nome] = partes(caminho);
      const { data, error } = await b().list(dir, { search: nome, limit: 10 });
      if (error) throw new Error("armazém");
      const f = (data || []).find((x) => x.name === nome);
      return f ? { tamanho: Number((f.metadata && f.metadata.size) ?? 0) } : null;
    },
    async ler(caminho) {
      const { data, error } = await b().download(caminho);
      if (error || !data) throw new Error("arquivo ausente");
      return new Uint8Array(await data.arrayBuffer());
    },
  };
}

/** devolve (Request) => Response; `rota` e `criarConferenciaCadastro` vêm do D4 sem mudança */
export function criarServico({ sb, rota, criarConferenciaCadastro, chave = null, origens = ORIGENS_PADRAO, bucket = BUCKET_PADRAO, exigirOperador = true, semCadastro = false, registrar = (_r) => {} }) {
  const rpc = rpcSupabase(sb);
  const cadastro = semCadastro ? undefined : (chave ? criarConferenciaCadastro(rpc, chave) : criarConferenciaCadastro(rpc));
  const atender = criarAnfitriao({ rota, sessoes: sessoesSupabase(sb, { exigirOperador }), rpc, armazem: armazemSupabase(sb, bucket), cadastro, origens, registrar });
  const cors = (origem) => (origem && origens.includes(origem)
    ? { "access-control-allow-origin": origem, "access-control-allow-headers": "authorization, apikey, content-type", "access-control-allow-methods": "GET, POST, OPTIONS", "access-control-max-age": "600", vary: "Origin" }
    : { vary: "Origin" });
  return async function servir(req) {
    const origem = req.headers.get("origin");
    if (req.method === "OPTIONS") return new Response(null, { status: origem && origens.includes(origem) ? 204 : 403, headers: cors(origem) });
    const u = new URL(req.url);
    const i = u.pathname.indexOf("/estudio/v1/");                               // /functions/v1/estudio-joana/estudio/v1/… → /estudio/v1/…
    const url = (i >= 0 ? u.pathname.slice(i) : "/fora") + u.search;
    const corpo = req.method === "POST" ? await req.text() : null;
    const r = await atender({ metodo: req.method, url, cabecalhos: req.headers, corpo });
    return new Response(JSON.stringify(r.corpo), { status: r.status, headers: { ...r.cabecalhos, ...cors(origem) } });
  };
}
