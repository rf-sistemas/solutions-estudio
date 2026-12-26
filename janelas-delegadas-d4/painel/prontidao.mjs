// D4 · prontidão real, a parte que só a função enxerga. PROPOSTA para supabase/functions/pts-hml/prontidao.mjs (D1). Funções puras, sem rede própria: quem chama entrega env, ler e o núcleo.
// Nunca sai daqui o valor de um segredo: só sim ou não e um código curto. Nenhum disparo é feito para medir, então o token é conferido por existir, não por ser aceito.
const FIRE = { claude_code_api: /^https:\/\/api\.anthropic\.com\/v1\/claude_code\/routines\/[A-Za-z0-9_]+\/fire$/, github_dispatch: /^https:\/\/api\.github\.com\/repos\/rf-sistemas\/[A-Za-z0-9._-]+\/dispatches$/ };
const BASE = ["dev1-claude", "desenvolvedor-2", "desenvolvedor-3"];   // os que todas as versões do conector já aceitam
const PONTE = "https://raw.githubusercontent.com/rf-sistemas/solutions-estudio/main/ponte/v2/chaves/";
export const identidade = (agente) => (agente === "dev1-claude" ? "dev1-rotina" : agente.replace(/^desenvolvedor-/, "d") + "-rotina");
/** null = há endereço válido e token para acionar este agente. Sem tipo, vale qualquer dos formatos aceitos */
export function faltaRotina(agente, env, tipo) {
  const n = String(agente).toUpperCase().replace(/[^A-Z0-9]/g, "_"), url = env("CENTRAL_FIRE_URL_" + n) || "";
  if (!url) return "sem_endereco"; if (!env("CENTRAL_FIRE_TOKEN_" + n)) return "sem_token";
  return (tipo ? [FIRE[tipo]] : Object.values(FIRE)).some((r) => r?.test(url)) ? null : "endereco_invalido";
}
const chave = (pem, oid) => { try { const d = atob(String(pem).replace(/-----[^-]+-----/g, "").replace(/\s+/g, "")); return d.length === 44 && d.startsWith("\x30\x2a\x30\x05\x06\x03\x2b\x65" + oid); } catch { return false; } };   // SPKI de Ed25519 ou X25519
export function faltaPonte(agente, id, selo, env) {
  if (id === null) return "sem_identidade";
  if (id?.agente !== agente || id.ativa === false || id.revogada || !chave(id.assinatura_ed25519, "\x70") || !chave(id.cifra_x25519, "\x6e")) return "identidade_incompleta";
  return !selo || (selo.origem === "env" && !(/^PTS_HMAC_[A-Z0-9_]+$/.test(selo.env || "") && env(selo.env))) ? "sem_selo" : null;
}
export async function faltaDelegacao(agente, ctx, conferirArquivoChaves, agora = Date.now()) {
  if (!ctx?.arquivo) return "sem_delegacao"; const a = await conferirArquivoChaves(ctx.arquivo, ctx.passkey); if (!a.ok) return "arquivo_nao_confere";
  const d = a.conf?.delegacoes?.joana; if (!d || (d.para && !d.para.includes(agente))) return "fora_da_delegacao";
  return (a.conf.chaves || []).some((c) => c.emissor === "joana" && Date.parse(c.valida_ate) > agora) ? null : "chave_da_joana_vencida";
}
/** saude = resposta de mcp-estudio?saude=1; o campo agentes é novo (conector-saude.patch) */
export const faltaConector = (agente, saude) => (saude?.ok !== true ? "conector_fora" : (Array.isArray(saude.agentes) ? saude.agentes : BASE).includes(agente) ? null : "agente_fora_do_conector");

/** Leitura com memória curta. 404 = null (não existe). Outra falha = erro: o item não é registrado e a conferência anterior vale até vencer */
export function criarLeitor(buscar = fetch, { validade = 300_000, agora = Date.now } = {}) {
  const m = new Map();
  return async (url) => { const g = m.get(url); if (g && agora() - g.em < validade) return g.v;
    const r = await buscar(url, { headers: { "cache-control": "no-cache" }, signal: AbortSignal.timeout(8000) }); if (!r.ok && r.status !== 404) throw new Error("leitura " + r.status);
    const v = r.status === 404 ? null : await r.json(); m.set(url, { em: agora(), v }); return v; };
}
/** mede os agentes que o banco pediu. Item que não deu para conferir fica de fora */
export async function medir(agentes, { env, ler, contexto, conferirArquivoChaves, conector }) {
  const itens = [], tentar = async (f) => { try { return { v: await f() }; } catch { return null; } }, ctx = await tentar(contexto), saude = await tentar(() => ler(conector));
  for (const a of agentes) {
    const por = (item, r) => { if (r) itens.push({ agente: a.agente, item, ok: r.v === null, motivo: r.v ?? "certo" }); };
    por("rotina", { v: faltaRotina(a.agente, env, a.tipo) });
    if (!a.direto) por("ponte", await tentar(async () => faltaPonte(a.agente, await ler(PONTE + identidade(a.agente) + ".json"), a.selo, env)));
    if (ctx) por("ordens_joana", await tentar(() => faltaDelegacao(a.agente, ctx.v, conferirArquivoChaves)));
    if (saude) por("conector", { v: faltaConector(a.agente, saude.v) });
  }
  return itens;
}
/** um passo do ciclo da Central: pergunta ao banco, mede e registra. Falha aqui não derruba o ciclo */
export async function conferirProntidao(janelas, dep) {
  try { const l = await janelas("verificar", {}); if (l?.status !== 200) return { status: l?.status ?? 500 }; const itens = await medir(l.agentes, dep); return itens.length ? await janelas("verificar", { itens }) : { status: 200, registrados: 0 }; }
  catch (e) { return { status: 500, erro: String(e?.message || e).slice(0, 120) }; }
}
