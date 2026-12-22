// estudio-motor — MOTOR DE IA SOLUTIONS do Estúdio de Desenvolvimento (SOL v1, 10/12/2026; correção OD 014 em 13/12/2026:
//   o ramo de trabalho só é criado quando há alteração a gravar — diagnóstico e perguntas só leem o main, sem precisar de permissão de gravação)
// Só o operador (tabela operadores — hoje só o Renato) chama esta função, com a sessão dele.
// Fluxo do pedido: 1 pedido → 2 análise → 3 desenvolvimento → 4 sua aprovação → 5 publicação.
// TRAVA: o Motor nunca mexe no ramo principal. Ele trabalha numa cópia (ramo estudio/pN) e só publica
// quando o operador toca em "Aprovar e publicar". Se o sistema mudou por fora no meio, a publicação é recusada.
// Segredos (Edge Functions → Secrets ou cofre do banco): ANTHROPIC_API_KEY/anthropic_api_key, GITHUB_TOKEN/github_token (fine-grained, só Contents dos repositórios dos clientes).
import { createClient } from "https://esm.sh/@supabase/supabase-js@2";
import { conferirMotor, consumirMotor, bancoPeloSupabase, conferirContinuacao, vincularMotor } from "../../motor/guarda-motor.ts";   // D4 · Demanda 20: Motor bloqueado por padrão (I-1, M-4, B-2, N-1, N-2)
import { podePublicar, conferirPublicacao, registrarPublicacao, corpoPublicacao } from "../../motor/guarda-publicacao.ts";   // D4 · S20-6: publicar exige a passkey do Renato
import { CHAVE_RENATO } from "../../motor/guarda-motor.ts";

const sb = createClient(Deno.env.get("SUPABASE_URL")!, Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!);
// chaves: segredo da função ou, se não houver, o cofre do banco (vault: anthropic_api_key, github_token)
let CHAVE_IA = Deno.env.get("ANTHROPIC_API_KEY") || "";
let GH = Deno.env.get("GITHUB_TOKEN") || "";
async function carregarChaves() {
  if (!CHAVE_IA) CHAVE_IA = (await sb.rpc("ler_segredo", { p_nome: "anthropic_api_key" })).data || "";
  if (!GH) GH = (await sb.rpc("ler_segredo", { p_nome: "github_token" })).data || "";
}
const MODELO = "claude-sonnet-5-5";
const CORS = { "Access-Control-Allow-Origin": "*", "Access-Control-Allow-Headers": "authorization, apikey, content-type", "Access-Control-Allow-Methods": "POST, OPTIONS" };
const J = (o: unknown, st = 200) => new Response(JSON.stringify(o), { status: st, headers: { ...CORS, "Content-Type": "application/json" } });
const hojeBahia = () => new Date(Date.now() - 3 * 3600e3).toISOString().slice(0, 10);

/* ---------- GitHub ---------- */
async function gh(caminho: string, opt: RequestInit = {}) {
  const r = await fetch("https://api.github.com" + caminho, { ...opt, headers: { Authorization: "Bearer " + GH, Accept: "application/vnd.github+json", "X-GitHub-Api-Version": "2022-11-28", ...(opt.headers || {}) } });
  if (!r.ok) throw new Error(`GitHub ${r.status}: ${(await r.text()).slice(0, 200)}`);
  return r.status === 204 ? null : r.json();
}
const b64 = (t: string) => { const b = new TextEncoder().encode(t); let s = ""; for (let i = 0; i < b.length; i += 0x8000) s += String.fromCharCode(...b.subarray(i, i + 0x8000)); return btoa(s); };
async function lerArquivo(repo: string, arquivo: string, ramo: string) {
  const r = await fetch(`https://api.github.com/repos/${repo}/contents/${arquivo}?ref=${encodeURIComponent(ramo)}`, { headers: { Authorization: "Bearer " + GH, Accept: "application/vnd.github.raw+json" } });
  if (!r.ok) throw new Error(`não consegui ler ${arquivo} (${r.status})`);
  return await r.text();
}
async function shaRamo(repo: string, ramo: string) { return (await gh(`/repos/${repo}/git/ref/heads/${encodeURIComponent(ramo)}`)).object.sha as string; }
async function gravarNoRamo(repo: string, arquivo: string, ramo: string, conteudo: string, msg: string) {
  const atual = await gh(`/repos/${repo}/contents/${arquivo}?ref=${encodeURIComponent(ramo)}`);
  await gh(`/repos/${repo}/contents/${arquivo}`, { method: "PUT", body: JSON.stringify({ message: msg, content: b64(conteudo), sha: atual.sha, branch: ramo }) });
}

/* ---------- custo ---------- */
async function ptax(): Promise<number | null> {
  const { data: u } = await sb.from("cotacao_dolar").select("data,ptax_venda").order("data", { ascending: false }).limit(1).maybeSingle();
  if (u && u.data >= hojeBahia()) return +u.ptax_venda;
  try {
    const f = (d: Date) => `${String(d.getUTCMonth() + 1).padStart(2, "0")}-${String(d.getUTCDate()).padStart(2, "0")}-${d.getUTCFullYear()}`;
    const fim = new Date(Date.now() - 3 * 3600e3), ini = new Date(fim.getTime() - 10 * 864e5);
    const r = await fetch(`https://olinda.bcb.gov.br/olinda/servico/PTAX/versao/v1/odata/CotacaoDolarPeriodo(dataInicial=@di,dataFinalCotacao=@df)?@di='${f(ini)}'&@df='${f(fim)}'&$format=json&$orderby=dataHoraCotacao%20desc&$top=1`, { signal: AbortSignal.timeout(8000) });
    const v = r.ok ? (await r.json())?.value?.[0] : null;
    if (v?.cotacaoVenda) { await sb.from("cotacao_dolar").upsert({ data: String(v.dataHoraCotacao).slice(0, 10), ptax_venda: v.cotacaoVenda }); return +v.cotacaoVenda; }
  } catch (_) { /* usa a última */ }
  return u ? +u.ptax_venda : null;
}
async function custo() {
  const { data: pr } = await sb.from("ia_precos").select("*");
  const preco = (m: string) => (pr || []).find((p: any) => p.modelo === m);
  const soma = async (ini: string) => {
    const { data } = await sb.from("uso_ia").select("modelo,tokens_in,tokens_out,tokens_cache_ler,tokens_cache_gravar").gte("em", ini);
    return (data || []).reduce((s: number, u: any) => { const p: any = preco(u.modelo); if (!p) return s;
      return s + (u.tokens_in * +p.entrada + u.tokens_out * +p.saida + u.tokens_cache_ler * +(p.cache_ler ?? p.entrada) + u.tokens_cache_gravar * +(p.cache_gravar ?? p.entrada)) / 1e6; }, 0);
  };
  const c = await ptax(), hoje = hojeBahia();
  const usdHoje = await soma(hoje + "T03:00:00Z"), usdMes = await soma(hoje.slice(0, 7) + "-01T03:00:00Z");
  return { usd_hoje: usdHoje, usd_mes: usdMes, ptax: c, reais_hoje: c ? usdHoje * c : null, reais_mes: c ? usdMes * c : null, sem_preco: !(pr || []).length };
}

/* ---------- o Motor (Claude pela API, com ferramentas sobre o arquivo) ---------- */
const FERRAMENTAS = [
  { name: "procurar", description: "Procura um texto ou expressão regular no arquivo e devolve até 40 linhas que batem, com o número da linha.", input_schema: { type: "object", properties: { padrao: { type: "string" }, regex: { type: "boolean" } }, required: ["padrao"] } },
  { name: "ler", description: "Lê um trecho do arquivo pelo número das linhas (no máximo 250 linhas por vez).", input_schema: { type: "object", properties: { de: { type: "integer" }, ate: { type: "integer" } }, required: ["de", "ate"] } },
  { name: "substituir", description: "Troca um trecho EXATO do arquivo por outro. O trecho antigo precisa aparecer uma única vez (inclua linhas vizinhas para ficar único). Para inserir, inclua no novo o trecho antigo mais o que entra.", input_schema: { type: "object", properties: { antigo: { type: "string" }, novo: { type: "string" } }, required: ["antigo", "novo"] } },
  { name: "concluir", description: "Termina o trabalho. titulo: nome curto da versão (ex.: 'Conselho do profissional (CRP)'). resumo: o que mudou, em tópicos curtos. mensagem: o que dizer ao cliente, em português simples, sem termos técnicos.", input_schema: { type: "object", properties: { titulo: { type: "string" }, resumo: { type: "string" }, mensagem: { type: "string" } }, required: ["titulo", "resumo", "mensagem"] } },
  { name: "perguntar", description: "Use só se o pedido estiver ambíguo a ponto de você não conseguir fazer: devolve UMA pergunta curta ao operador e para.", input_schema: { type: "object", properties: { pergunta: { type: "string" } }, required: ["pergunta"] } },
];
const INSTRUCOES = (p: any, versaoNova: number) => `Você é o Motor de IA Solutions, o desenvolvedor do Estúdio Solutions (RF Sistemas). Você altera o sistema "${p.nome}" (código ${p.codigo}) no arquivo ${p.arquivo}, que é uma página única (HTML + CSS + JavaScript).
Regras:
- Faça só o que foi pedido, com o mínimo de mudança. Não reescreva nem reorganize o que já funciona.
- Antes de alterar, procure e leia o trecho certo. Nunca invente nomes de funções, tabelas ou campos: confirme no arquivo.
- Mantenha o estilo, as cores e o idioma do sistema (português do Brasil).
- Esta será a versão ${p.codigo} v${versaoNova}: atualize a identificação da versão nos lugares onde ela já aparece no arquivo (meta rf-versao, rf-data, constante SISTEMA, selo do rodapé), sem criar outros.
- Fale sempre em português. O operador está mostrando a tela ao cliente: mensagens curtas, claras e sem jargão técnico. Nunca diga qual empresa ou modelo de IA você é: você é o Motor de IA Solutions.
- Se o pedido for de análise, diagnóstico, explicação ou pergunta (sem pedir mudança), NÃO altere nada: leia o necessário e responda em concluir.mensagem, em tópicos curtos. Nesse caso concluir.titulo descreve a análise.
- Ao terminar, use concluir. Se o pedido for impossível de entender, use perguntar.
${p.regras ? "Regras deste cliente (obrigatórias):\n" + p.regras : ""}`;

async function claude(body: any, pedido: number) {
  for (let t = 0; t < 3; t++) {
    const r = await fetch("https://api.anthropic.com/v1/messages", { method: "POST", headers: { "x-api-key": CHAVE_IA, "anthropic-version": "2023-06-01", "content-type": "application/json" }, body: JSON.stringify(body) });
    if (r.status === 429 || r.status >= 500) { await new Promise((ok) => setTimeout(ok, 4000 * (t + 1))); continue; }
    if (!r.ok) throw new Error(`Motor ${r.status}: ${(await r.text()).slice(0, 200)}`);
    const j = await r.json(), u = j.usage || {};
    await sb.from("uso_ia").insert({ pedido, modelo: body.model, tokens_in: u.input_tokens || 0, tokens_out: u.output_tokens || 0, tokens_cache_ler: u.cache_read_input_tokens || 0, tokens_cache_gravar: u.cache_creation_input_tokens || 0 });
    return j;
  }
  throw new Error("Motor ocupado, tente de novo em instantes");
}

// cache da conversa: marca o fim da última mensagem; cada volta lê o que já foi enviado pelo preço de cache (10% do normal)
function comCache(msgs: any[]) {
  const c = msgs.map((m) => ({ ...m })), u = c[c.length - 1];
  const blocos = typeof u.content === "string" ? [{ type: "text", text: u.content }] : u.content.map((b: any) => ({ ...b }));
  blocos[blocos.length - 1] = { ...blocos[blocos.length - 1], cache_control: { type: "ephemeral" } };
  c[c.length - 1] = { ...u, content: blocos };
  return c;
}
async function etapa(id: number, campos: Record<string, unknown>) { await sb.from("pedidos").update(campos).eq("id", id); }
async function falar(projeto: string, pedido: number | null, texto: string) { await sb.from("mensagens").insert({ projeto, pedido, de: "motor", texto }); }

const INTERNO = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!;
async function salvarEstado(id: number, e: unknown) { await sb.storage.from("previas").upload(`trabalho/p${id}.json`, new Blob([JSON.stringify(e)], { type: "application/json" }), { upsert: true }); }
async function lerEstado(id: number) { const { data } = await sb.storage.from("previas").download(`trabalho/p${id}.json`); return data ? JSON.parse(await data.text()) : null; }
function continuarDepois(id: number) {
  return fetch(Deno.env.get("SUPABASE_URL") + "/functions/v1/estudio-motor", { method: "POST", headers: { "Content-Type": "application/json", Authorization: "Bearer " + INTERNO, "x-interno": INTERNO }, body: JSON.stringify({ acao: "continuar", pedido: id }) }).catch(() => {});
}
class SemPermissao extends Error { constructor(repo: string) { super(`GitHub: sem permissão de gravação em ${repo}`); } }
async function trabalhar(pedidoId: number, retomar = false) {
  const inicio = Date.now();
  const { data: ped } = await sb.from("pedidos").select("*").eq("id", pedidoId).single();
  const { data: p } = await sb.from("projetos").select("*").eq("id", ped.projeto).single();
  try {
    const versaoNova = ped.versao || (p.versao || 0) + 1;
    const ramo = ped.ramo || `estudio/p${ped.id}`;
    const base = ped.base_sha || await shaRamo(p.repo, "main");
    let texto = "", msgs: any[] = [], mexeu = false, fim: any = null, volta = 0;
    const est = retomar ? await lerEstado(ped.id) : null;
    if (est) ({ texto, msgs, mexeu, volta } = est);
    else {
      // OD 014: lê do main (pedido novo) ou do ramo já existente (ajuste); o ramo só nasce quando houver o que gravar
      await etapa(ped.id, { etapa: 2, status: "aberto", versao: versaoNova, base_sha: base, erro: null });
      texto = await lerArquivo(p.repo, p.arquivo, ped.ramo || base);
      const { data: hist } = await sb.from("mensagens").select("de,texto").eq("pedido", ped.id).order("id");
      const pedidoTxt = (hist || []).map((m: any) => (m.de === "cliente" ? "PEDIDO: " : "VOCÊ DISSE: ") + m.texto).join("\n");
      msgs = [{ role: "user", content: `${pedidoTxt}\n\nO arquivo tem ${texto.split("\n").length} linhas. ${ped.ramo ? "Este é um AJUSTE sobre a prévia que você já fez (o arquivo já contém as suas mudanças anteriores)." : ""}` }];
    }
    for (; volta < 60 && !fim; volta++) {
      if (Date.now() - inicio > 270e3) { await salvarEstado(ped.id, { texto, msgs, mexeu, volta }); await continuarDepois(ped.id); return; }   // tempo da função acabando: continua em outra chamada
      const r = await claude({ model: MODELO, max_tokens: 8000, system: [{ type: "text", text: INSTRUCOES(p, versaoNova), cache_control: { type: "ephemeral" } }], tools: FERRAMENTAS, messages: comCache(msgs) }, ped.id);
      msgs.push({ role: "assistant", content: r.content });
      const usos = (r.content || []).filter((c: any) => c.type === "tool_use");
      if (!usos.length) { fim = { pergunta: (r.content || []).map((c: any) => c.text || "").join("").trim() || "Pode detalhar melhor o pedido?" }; break; }
      const res: any[] = [];
      for (const u of usos) {
        const a = u.input || {}; let out = "";
        if (u.name === "procurar") {
          let re: RegExp; try { re = a.regex ? new RegExp(a.padrao, "i") : new RegExp(String(a.padrao).replace(/[.*+?^${}()|[\]\\]/g, "\\$&"), "i"); } catch { re = /$^/; }
          const ls = texto.split("\n"), achou: string[] = [];
          for (let i = 0; i < ls.length && achou.length < 40; i++) if (re.test(ls[i])) achou.push(`${i + 1}: ${ls[i].slice(0, 240)}`);
          out = achou.length ? achou.join("\n") : "nada encontrado";
        } else if (u.name === "ler") {
          const ls = texto.split("\n"), de = Math.max(1, a.de | 0), ate = Math.min(ls.length, Math.max(de, a.ate | 0), de + 249);
          out = ls.slice(de - 1, ate).map((l, i) => `${de + i}: ${l.length > 600 ? l.slice(0, 600) + " …[linha cortada]" : l}`).join("\n");
        } else if (u.name === "substituir") {
          const n = texto.split(a.antigo).length - 1;
          if (!a.antigo || n === 0) out = "ERRO: trecho antigo não encontrado — leia de novo e copie exatamente";
          else if (n > 1) out = `ERRO: o trecho aparece ${n} vezes — inclua mais linhas vizinhas`;
          else { texto = texto.replace(a.antigo, () => a.novo); out = "ok"; if (!mexeu) { mexeu = true; await etapa(ped.id, { etapa: 3 }); } }
        } else if (u.name === "concluir") { fim = a; out = "ok"; }
        else if (u.name === "perguntar") { fim = { pergunta: a.pergunta }; out = "ok"; }
        res.push({ type: "tool_result", tool_use_id: u.id, content: out.slice(0, 30000) });
      }
      msgs.push({ role: "user", content: res });
    }
    if (!fim) throw new Error("o Motor não concluiu o trabalho a tempo");
    if (fim.pergunta) { await falar(p.id, ped.id, fim.pergunta); await etapa(ped.id, { etapa: 1, status: "aberto" }); return; }
    if (!mexeu) { await falar(p.id, ped.id, fim.mensagem || "Não foi preciso alterar nada."); await etapa(ped.id, { etapa: 1, status: "aberto" }); return; }
    if (!ped.ramo) {
      try { await gh(`/repos/${p.repo}/git/refs`, { method: "POST", body: JSON.stringify({ ref: "refs/heads/" + ramo, sha: base }) }); }
      catch (e) { if (/GitHub 40[34]/.test(String((e as Error).message))) throw new SemPermissao(p.repo); throw e; }
      await etapa(ped.id, { ramo });
    }
    await gravarNoRamo(p.repo, p.arquivo, ramo, texto, `${p.codigo} v${versaoNova}: ${fim.titulo} (Estúdio Solutions, pedido ${ped.id})`);
    const caminho = `p${ped.id}/${Date.now()}.html`;
    await sb.storage.from("previas").upload(caminho, new Blob([texto], { type: "text/plain" }), { upsert: true });
    await etapa(ped.id, { etapa: 4, status: "aguardando", titulo: fim.titulo, resumo: fim.resumo, previa_path: caminho });
    await falar(p.id, ped.id, `${fim.mensagem}\n\nPrévia pronta ao lado. Versão ${p.codigo} v${versaoNova} aguardando a sua aprovação.`);
  } catch (e) {
    await etapa(ped.id, { status: "erro", erro: String((e as Error).message).slice(0, 500), etapa: 1 });
    await falar(p.id, ped.id, e instanceof SemPermissao
      ? `A alteração ficou pronta, mas o Motor não tem permissão de gravação no repositório ${p.repo}. Nada foi alterado no sistema. Para liberar, inclua esse repositório na chave do GitHub do Motor (permissão Contents).`
      : "Não consegui concluir este pedido agora. Nada foi alterado no sistema. Tente de novo em instantes.");
  }
}

// D4 · S20-6: b.acao "preparar_publicacao" só lê e devolve o texto que o Renato assina; "aprovar" exige esse texto assinado
async function publicar(b: any, operador: string): Promise<Response | null> {
  const { data: ped } = await sb.from("pedidos").select("*").eq("id", Number(b.pedido)).maybeSingle();
  const nega = podePublicar(b, ped); if (nega) return J({ erro: nega.erro }, nega.status);
  const { data: p } = await sb.from("projetos").select("*").eq("id", ped.projeto).single();
  const atual = await shaRamo(p.repo, "main");
  if (atual !== ped.base_sha) throw new Error("o sistema foi atualizado por fora depois desta prévia. Peça um ajuste para o Motor refazer em cima da versão atual");
  const alvo = { pedido: ped.id, projeto: p.id, repo: p.repo, versao: ped.versao, commit: await shaRamo(p.repo, ped.ramo), base: atual };
  if (b.acao === "preparar_publicacao") {
    const corpo = corpoPublicacao(alvo, new Date().toISOString()); if (!corpo) return J({ erro: "pedido sem os dados para publicar" }, 409);
    return J({ corpo, dados: { ...alvo, titulo: ped.titulo }, credencial: CHAVE_RENATO.credencial, rp: CHAVE_RENATO.rp });
  }
  const au = await conferirPublicacao(b, alvo); if (!au.ok) return J({ erro: au.erro }, au.status);
  const prova = await registrarPublicacao(sb, au, operador); if (!prova.ok) return J({ erro: prova.erro }, prova.status);
  await gh(`/repos/${p.repo}/merges`, { method: "POST", body: JSON.stringify({ base: "main", head: alvo.commit, commit_message: `${p.codigo} v${ped.versao}: ${ped.titulo} (aprovado no Estúdio Solutions, autorização ${prova.prova})` }) });
  await gh(`/repos/${p.repo}/git/refs/heads/${encodeURIComponent(ped.ramo)}`, { method: "DELETE" }).catch(() => {});
  await sb.from("pedidos").update({ etapa: 5, status: "publicado", publicado_em: new Date().toISOString() }).eq("id", ped.id);
  await sb.from("projetos").update({ versao: ped.versao }).eq("id", p.id);
  await falar(p.id, ped.id, `Versão ${p.codigo} v${ped.versao} publicada. Em até 2 minutos ela aparece para todos os usuários.`);
  return null;
}

async function abrir(projeto: string) {
  const { data: peds } = await sb.from("pedidos").select("*").eq("projeto", projeto).order("id", { ascending: false }).limit(30);
  const aberto = (peds || []).find((x: any) => ["aberto", "aguardando", "erro"].includes(x.status) && x.etapa < 5) || null;
  let previa = null;
  if (aberto?.etapa === 4 && aberto.previa_path) { const { data } = await sb.storage.from("previas").createSignedUrl(aberto.previa_path, 600); previa = data?.signedUrl || null; }
  const { data: ms } = aberto ? await sb.from("mensagens").select("de,texto").eq("pedido", aberto.id).order("id") : { data: [] };
  const versoes = (peds || []).filter((x: any) => x.versao && x.titulo).map((x: any) => ({ v: x.versao, titulo: x.titulo, status: x.status === "publicado" ? "publicada" : x.status === "aguardando" ? "aguardando" : "ajuste" }));
  return { pedido: aberto && { id: aberto.id, etapa: aberto.etapa, versao: aberto.versao, titulo: aberto.titulo, previa_url: previa, status: aberto.status }, mensagens: ms || [], versoes, custo: await custo() };
}

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response(null, { headers: CORS });
  try {
    await carregarChaves();
    // continuação interna de um trabalho longo (só a própria função, com a chave de serviço)
    if (req.headers.get("x-interno") === INTERNO) { const c = await conferirContinuacao(await req.clone().json().catch(() => null), bancoPeloSupabase(sb), async (id) => (await lerEstado(id).catch(() => null)) !== null); if (!c.ok) return J({ erro: c.erro }, c.status); }   // D4 · Demanda 20 (N-1): continuar só com uso ligado, estado salvo e passkey
    if (req.headers.get("x-interno") === INTERNO) { const b = await req.json(); if (b.acao === "continuar") { // @ts-ignore
        EdgeRuntime.waitUntil(trabalhar(Number(b.pedido), true)); return J({ ok: true }); } return J({ erro: "?" }, 400); }
    // só o operador
    const token = (req.headers.get("authorization") || "").replace(/^Bearer\s+/i, "");
    const { data: u } = await sb.auth.getUser(token);
    const email = u?.user?.email?.toLowerCase() || "";
    const { data: op } = email ? await sb.from("operadores").select("email").eq("email", email).eq("ativo", true).maybeSingle() : { data: null };
    if (!op) return J({ erro: "acesso só do operador do Estúdio" }, 401);
    const b = await req.json();
    if (b.acao === "abrir") return J(await abrir(b.projeto));
    if (b.acao === "pedido") {
      const banco = bancoPeloSupabase(sb);
      const au = await conferirMotor(b, banco);   // D4 · Demanda 20: protocolo + autorização do Renato com passkey conferida (chave fixada); NÃO consome
      if (!au.ok) return J({ erro: au.erro }, au.status);
      if (!CHAVE_IA || !GH) return J({ erro: "Motor ainda não ligado (faltam as chaves)" }, 400);
      const texto = String(b.texto || "").trim().slice(0, 4000); if (!texto) return J({ erro: "pedido vazio" }, 400);
      // pedido em aberto no projeto: a nova mensagem vira AJUSTE dele; senão abre um novo
      const { data: ab } = await sb.from("pedidos").select("id,etapa,status").eq("projeto", b.projeto).in("status", ["aberto", "aguardando", "erro"]).lt("etapa", 5).order("id", { ascending: false }).limit(1).maybeSingle();
      if (ab && [2, 3].includes(ab.etapa) && ab.status === "aberto") return J({ erro: "o Motor ainda está trabalhando no pedido anterior" }, 409);
      const uso = await consumirMotor(au, banco);   // D4 · Demanda 20 (B-2): só agora gasta 1 uso, da MESMA autorização conferida, logo antes do trabalho pago
      if (!uso.ok) return J({ erro: uso.erro }, uso.status);
      const id = ab?.id ?? (await sb.from("pedidos").insert({ projeto: b.projeto, texto }).select("id").single()).data!.id;
      const vin = await vincularMotor(uso, id, banco); if (!vin.ok) return J({ erro: vin.erro }, vin.status);   // D4 · Demanda 20 (N-1): só este pedido do Motor pode ser continuado
      await sb.from("mensagens").insert({ projeto: b.projeto, pedido: id, de: "cliente", texto });
      await etapa(id, { etapa: 2, status: "aberto" });
      // @ts-ignore EdgeRuntime existe no Supabase
      EdgeRuntime.waitUntil(trabalhar(id));
      return J({ ok: true, pedido: { id, etapa: 2 } });
    }
    if (b.acao === "aprovar" || b.acao === "preparar_publicacao") return (await publicar(b, email)) ?? J(await abrir(b.projeto));
    if (b.acao === "custo") return J(await custo());
    return J({ erro: "ação desconhecida" }, 400);
  } catch (e) { return J({ erro: String((e as Error).message) }, 500); }
});
