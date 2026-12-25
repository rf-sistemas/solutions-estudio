// D1 · ORD-20261224-A8VZH7ZB (parecer D3, E-4): confere a instalação com os segredos da própria função. Não grava, não emite e não aciona.
// Só roda com ficha pedida no banco. Os motivos vão para o log da função; a resposta diz só se está pronto.
// ORD-20261225-PWAXJT89 (parecer D3, R-1): canal do D3 desligado, emissor vencido ou estado que não veio do banco (sem sql/preflight_r1.sql) = não está pronto.
// deno-lint-ignore-file no-explicit-any
import { registroVigente } from "./guarda.ts";
const FN = "joana-coordenador", D3 = "desenvolvedor-3";
// os mesmos formatos de URL_OK em supabase/functions/pts-hml/central.ts, que não os exporta
const FORMATO: Record<string, RegExp> = { claude_code_api: /^https:\/\/api\.anthropic\.com\/v1\/claude_code\/routines\/[A-Za-z0-9_]+\/fire$/, github_dispatch: /^https:\/\/api\.github\.com\/repos\/rf-sistemas\/[A-Za-z0-9._-]+\/dispatches$/ };
const LEITURAS = [["pts_d1_continuacao", "estado"], ["pts_d4_coordenacao", "ligado"], ["pts_d4_acionamento", "disponibilidade"], ["pts_central", "painel"], ["pts_central_janela", "situacao"]];

export async function preflight(p: any, registro: any[]): Promise<string[]> {
  const falhas: string[] = [], msg = (e: unknown) => String((e as Error)?.message ?? e).slice(0, 200);
  for (const [fn, op] of LEITURAS) try { await p.rpc(fn, op, op === "painel" ? { dias: 1 } : {}); } catch (e) { falhas.push(`banco: ${fn}: ${msg(e)}`); }
  const d = await p.rpc("pts_d1_coordenador", "preflight"), v = registroVigente(registro, d.politica_d3), canal = d.canal_d3?.canal ?? null;
  if (v.d3.startsWith("recusado")) falhas.push("política do D3: " + v.d3);
  if (!canal) falhas.push("canal do D3: " + (d.canal_d3?.motivo ?? "sem canal"));
  // canais.ativo só decide quando a Central aciona o D3; no canal segregado ela não o usa. O emissor decide nos dois: sem ele o D3 não registra fase nem parecer
  if (canal === "central" && d.d3?.ativo !== true) falhas.push("canal do D3 na Central: " + (d.d3?.ativo === false ? "desligado" : "estado não verificado"));
  if (d.d3?.emissor !== "valido") falhas.push("emissor do D3: " + (["vencido", "desligado", "ausente"].includes(d.d3?.emissor) ? d.d3.emissor : "estado não verificado"));
  if (d.url !== `${(Deno.env.get("SUPABASE_URL") ?? "").replace(/\/+$/, "")}/functions/v1/${FN}`) falhas.push("url da campainha: d1_continuacao.url não é o endereço desta função");
  const ativos = v.registro.filter((a) => a.situacao === "ativo"), vistos = new Map<string, string>();
  if (!ativos.length) falhas.push("Registro sem agente ativo");
  for (const a of ativos) {
    // chave, delegação e custódia: assina e confere como numa ordem de verdade. O resultado é descartado aqui e nunca sai da função
    const tipo = a.ordens?.tipos?.includes("executar") ? "executar" : "auditar";
    try { await p.assinar({ para: a.id, tarefa: "TSK-20000101-PREFLT", tipo, texto: "PREFLIGHT: conferência da instalação, sem efeito", classe: "hml_baixo_risco" }, 0.02); } catch (e) { falhas.push(`chave ou delegação para ${a.id}: ${msg(e)}`); }
    if (a.id === D3 && canal !== "central") continue;   // canal segregado: a Central não aciona o D3
    const nome = a.id.toUpperCase().replace(/[^A-Z0-9]/g, "_"), url = Deno.env.get("CENTRAL_FIRE_URL_" + nome) ?? "", token = Deno.env.get("CENTRAL_FIRE_TOKEN_" + nome) ?? "", c = (d.canais ?? []).find((x: any) => x.agente === a.id);
    if (!FORMATO[c?.tipo]?.test(url)) falhas.push(`URL de ${a.id}: ausente ou fora do formato do canal ${c?.tipo ?? "não cadastrado"}`);
    if (!token || /\s/.test(token)) falhas.push(`token de ${a.id}: ausente ou com espaço`);
    for (const [q, x] of [["URL", url], ["token", token]]) if (x) { if (vistos.has(q + x)) falhas.push(`${q} de ${a.id} igual ao de ${vistos.get(q + x)}`); else vistos.set(q + x, a.id); }
  }
  return falhas;
}
