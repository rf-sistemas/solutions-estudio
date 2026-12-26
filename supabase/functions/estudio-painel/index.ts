// estudio-painel v1 (SOL v4 · OD 014, 13/12/2026) — gravações da interface principal do Solutions Estúdio.
// Só o operador (tabela operadores, com a sessão do Supabase Auth). NÃO é o motor: não chama IA, não publica, não mexe no
// pts_hml (motor em auditoria) nem nos sistemas dos clientes. Leituras a interface faz direto pelo banco (RLS sou_operador).
//   projeto_salvar   cria ou edita um projeto (sem apagar; "arquivar" = ativo false)
//   anexo_enviar     guarda um arquivo/foto da conversa no balde privado estudio-anexos (até 10 MB, sha256 conferido)
//   anexo_link       link temporário (2 min) para abrir ou baixar um anexo
//   codigo           lê o arquivo principal do projeto no GitHub (só leitura, até 3 MB)
//   entregas         (D7) entregas dos desenvolvedores no projeto; entrega e entrega_arquivo abrem uma delas (ver entrega.ts; só leitura)
//   classificar      separa uma decisão em "do Renato" ou "teste técnico" (somente-acréscimo; não decide nada)
import { createClient } from "npm:@supabase/supabase-js@2.49.4";
import * as entregas from "./entrega.ts";

const VERSAO = "estudio-painel v2";
const sb = createClient(Deno.env.get("SUPABASE_URL")!, Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!, { auth: { persistSession: false } });
const ORIGENS = new Set(["https://rf-sistemas.github.io"]);
function cors(req: Request): Record<string, string> {
  const o = req.headers.get("origin") || "";
  const ok = ORIGENS.has(o) || (Deno.env.get("PTS_CORS_LOCAL") === "1" && /^http:\/\/(127\.0\.0\.1|localhost)(:\d+)?$/.test(o));
  return ok ? { "Access-Control-Allow-Origin": o, Vary: "Origin", "Access-Control-Allow-Headers": "authorization, apikey, content-type", "Access-Control-Allow-Methods": "POST, OPTIONS" } : {};
}
const J = (o: unknown, st = 200) => new Response(JSON.stringify(o), { status: st, headers: { "Content-Type": "application/json" } });
const hex = (b: ArrayBuffer) => [...new Uint8Array(b)].map((x) => x.toString(16).padStart(2, "0")).join("");
const B64 = /^[A-Za-z0-9+/]*={0,2}$/;
const ID = /^[a-z0-9][a-z0-9-]{0,23}$/;

async function operador(req: Request): Promise<string | null> {
  const token = (req.headers.get("authorization") || "").replace(/^Bearer\s+/i, "").trim();
  if (!token || token.length > 4000) return null;
  const { data: u } = await sb.auth.getUser(token);
  const email = u?.user?.email?.toLowerCase() || "";
  if (!email) return null;
  const { data: op } = await sb.from("operadores").select("email").eq("email", email).eq("ativo", true).maybeSingle();
  return op ? email : null;
}

const tokenGitHub = async (): Promise<string> => Deno.env.get("GITHUB_TOKEN") || (await sb.rpc("ler_segredo", { p_nome: "github_token" })).data || "";
/** Só as leituras que o painel já tinha: as mesmas operações do pts-hml e o mesmo token do GitHub. */
function leitura(): entregas.Dep {
  let token: Promise<string> | null = null;
  return {
    rpc: async (nome, args) => { const { data, error } = await sb.rpc(nome, args); if (error) throw new entregas.Recusa(502, "a Central não respondeu: " + error.message.slice(0, 120)); return data; },
    gh: async (caminho, accept) => { const t = await (token ??= tokenGitHub()); return await fetch("https://api.github.com" + caminho, { headers: { ...(t ? { Authorization: "Bearer " + t } : {}), Accept: accept } }); },
  };
}

async function tratar(req: Request): Promise<Response> {
  if (req.method !== "POST") return J({ ok: true, servidor: VERSAO });
  const quem = await operador(req);
  if (!quem) return J({ erro: "acesso só do operador do Estúdio" }, 401);
  let b: any; try { b = JSON.parse(await req.text()); } catch { return J({ erro: "JSON inválido" }, 400); }
  const por = quem.split("@")[0];

  if (b.acao === "projeto_salvar") {
    const p = b.projeto || {};
    if (!ID.test(String(p.id || ""))) return J({ erro: "código do projeto: letras minúsculas, números e hífen (até 24)" }, 422);
    if (!/^[A-Z0-9]{2}$/.test(String(p.sigla || "")) || !/^[A-Z]{3}$/.test(String(p.codigo || ""))) return J({ erro: "sigla com 2 caracteres e código com 3 letras maiúsculas" }, 422);
    if (!String(p.nome || "").trim() || String(p.nome).length > 80) return J({ erro: "nome obrigatório (até 80)" }, 422);
    if (p.repo && !/^[A-Za-z0-9_.-]+\/[A-Za-z0-9_.-]+$/.test(p.repo)) return J({ erro: "repositório no formato dono/nome" }, 422);
    if (p.site && !/^https:\/\/[^\s]+$/.test(p.site)) return J({ erro: "site precisa começar com https://" }, 422);
    const linha: Record<string, unknown> = { id: p.id, sigla: p.sigla, codigo: p.codigo, nome: String(p.nome).trim(), sub: p.sub ? String(p.sub).slice(0, 80) : null,
      cor: /^(#[0-9a-fA-F]{6}|linear-gradient\([#0-9a-fA-F,\s%a-z()]+\))$/.test(String(p.cor || "")) ? p.cor : "#2f6bff",
      repo: p.repo || "", arquivo: /^[\w./-]{1,120}$/.test(String(p.arquivo || "")) ? p.arquivo : "index.html", site: p.site || null,
      ordem: Number.isInteger(p.ordem) ? p.ordem : 50, ativo: p.ativo !== false };
    const { data, error } = await sb.from("projetos").upsert(linha, { onConflict: "id" }).select("id,nome,ativo").single();
    if (error) return J({ erro: error.message }, 422);
    return J({ ok: true, projeto: data }, 201);
  }

  if (b.acao === "anexo_enviar") {
    const { projeto, nome, tipo, origem, conteudo_base64, sha256 } = b;
    if (!ID.test(String(projeto || "")) || typeof nome !== "string" || !nome || nome.length > 200 || typeof conteudo_base64 !== "string") return J({ erro: "faltam projeto, nome ou conteúdo" }, 422);
    const b64 = conteudo_base64.replace(/\s+/g, "");
    if (b64.length % 4 !== 0 || !B64.test(b64)) return J({ erro: "conteúdo inválido" }, 422);
    const bytes = Uint8Array.from(atob(b64), (c) => c.charCodeAt(0));
    if (!bytes.length || bytes.length > 10 * 1024 * 1024) return J({ erro: "o arquivo tem de ter até 10 MB" }, 413);
    const real = hex(await crypto.subtle.digest("SHA-256", bytes));
    if (sha256 && sha256 !== real) return J({ erro: "sha256 não confere com o conteúdo" }, 422);
    const { data: pj } = await sb.from("projetos").select("id").eq("id", projeto).maybeSingle();
    if (!pj) return J({ erro: "projeto não encontrado" }, 404);
    const caminho = `${projeto}/${new Date().toISOString().slice(0, 7)}/${real.slice(0, 16)}-${nome.replace(/[^\w.\-]/g, "_").slice(0, 80)}`;
    const up = await sb.storage.from("estudio-anexos").upload(caminho, bytes, { upsert: false, contentType: String(tipo || "application/octet-stream").slice(0, 100) });
    if (up.error && !/exists/i.test(up.error.message)) return J({ erro: "armazenamento indisponível, tente de novo" }, 503);
    const ped = Number.isInteger(b.pedido) ? b.pedido : null;
    const { data, error } = await sb.from("anexos").upsert({ projeto, pedido: ped, nome, tipo: String(tipo || "application/octet-stream").slice(0, 100), bytes: bytes.length, sha256: real,
      caminho, origem: ["arquivo", "camera", "galeria", "voz"].includes(origem) ? origem : "arquivo", por }, { onConflict: "caminho" }).select("id,nome,bytes,sha256,tipo,origem,em").single();
    if (error) return J({ erro: error.message }, 422);
    return J({ ok: true, anexo: data }, 201);
  }

  if (b.acao === "anexo_link") {
    const { data: a } = await sb.from("anexos").select("caminho,nome").eq("id", Number(b.id)).maybeSingle();
    if (!a) return J({ erro: "anexo não encontrado" }, 404);
    const { data, error } = await sb.storage.from("estudio-anexos").createSignedUrl(a.caminho, 120, b.baixar ? { download: a.nome } : undefined);
    if (error) return J({ erro: "armazenamento indisponível" }, 503);
    return J({ url: data.signedUrl, nome: a.nome });
  }

  if (b.acao === "codigo") {
    const { data: pj } = await sb.from("projetos").select("repo,arquivo").eq("id", String(b.projeto || "")).maybeSingle();
    if (!pj?.repo) return J({ erro: "projeto sem repositório cadastrado" }, 404);
    const ramo = /^[\w./-]{1,100}$/.test(String(b.ramo || "")) ? b.ramo : "main";
    const gh = await tokenGitHub();
    const r = await fetch(`https://api.github.com/repos/${pj.repo}/contents/${pj.arquivo || "index.html"}?ref=${encodeURIComponent(ramo)}`,
      { headers: { ...(gh ? { Authorization: "Bearer " + gh } : {}), Accept: "application/vnd.github.raw+json" } });
    if (!r.ok) return J({ erro: r.status === 404 ? `GitHub 404: não há ${pj.arquivo || "index.html"} no ramo ${ramo} de ${pj.repo} (ou a leitura não alcança esse repositório)` : `GitHub ${r.status} ao ler ${pj.repo}` }, 502);
    const txt = await r.text();
    if (txt.length > 3_000_000) return J({ erro: "arquivo grande demais para visualizar" }, 413);
    return J({ repo: pj.repo, arquivo: pj.arquivo, ramo, bytes: txt.length, conteudo: txt });
  }

  if (["entregas", "entrega", "entrega_arquivo"].includes(b.acao)) {
    const projeto = String(b.projeto || ""), ordem = String(b.ordem || "");
    if (!ID.test(projeto)) return J({ erro: "projeto inválido" }, 422);
    try {
      if (b.acao === "entregas") return J({ projeto, entregas: await entregas.listar(leitura(), projeto) });
      if (b.acao === "entrega") return J(await entregas.abrir(leitura(), projeto, ordem));
      return J(await entregas.arquivo(leitura(), projeto, ordem, String(b.caminho || "")));
    } catch (e) { if (e instanceof entregas.Recusa) return J({ erro: e.message }, e.status); throw e; }
  }

  if (b.acao === "classificar") {
    const decisao = Number(b.decisao);
    if (!Number.isInteger(decisao) || decisao < 1) return J({ erro: "decisão inválida" }, 422);
    if (!["renato", "teste_tecnico"].includes(b.classe)) return J({ erro: "classe tem de ser renato ou teste_tecnico" }, 422);
    const motivo = String(b.motivo || "").trim().slice(0, 500);
    if (motivo.length < 3) return J({ erro: "diga o motivo (mínimo 3 letras)" }, 422);
    const { data, error } = await sb.from("aprovacoes_classe").insert({ decisao, classe: b.classe, motivo, por }).select("id,decisao,classe,motivo,por,em").single();
    if (error) return J({ erro: error.message }, 422);
    return J({ ok: true, classificacao: data }, 201);
  }
  return J({ erro: "ação desconhecida" }, 400);
}

Deno.serve(async (req) => {
  const h = cors(req);
  if (req.method === "OPTIONS") return new Response(null, { status: Object.keys(h).length ? 204 : 403, headers: h });
  let r: Response;
  try { r = await tratar(req); } catch (e) { r = J({ erro: "falha interna: " + String((e as Error)?.message || e).slice(0, 160) }, 500); }
  for (const [k, v] of Object.entries(h)) r.headers.set(k, v);
  return r;
});
