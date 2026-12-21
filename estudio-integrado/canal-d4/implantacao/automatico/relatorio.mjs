#!/usr/bin/env node
// D8 · teste automático completo — relatório de evidências a partir das saídas de prontidao.sql e acompanhar.sql (somente leitura).
// Aceita o JSON puro (psql/SQL editor exportado) ou o texto devolvido pelo conector Supabase (execute_sql), que traz o JSON dentro.
// Uso: node relatorio.mjs --acompanhar saida-acompanhar.json [--prontidao saida-prontidao.json] [--saida EVIDENCIAS.md]
// Sem rede e sem dependências. Não mostra texto de mensagem nem identificador de pessoa (as consultas já não trazem).
import { readFileSync, writeFileSync } from "node:fs";
import { createHash } from "node:crypto";

export const CENARIOS = [
  ["c1_enviada", "1. Renato envia pelo Solutions"],
  ["c2_evento_chegou", "2. Evento chega à Joana"],
  ["c3_joana_leu", "3. Joana recupera mensagem e contexto"],
  ["c4_respondeu_pelo_conector", "4. Joana responde pelo conector"],
  ["c5_resposta_na_conversa", "5. Resposta na conversa original"],
  ["c6_confirmado_sem_duplicidade", "6. Confirmado sem duplicidade"],
];
export const CODIGOS = {
  "E-SEM-ASSINATURA": "não havia assinatura ativa do evento quando a mensagem foi enviada (passo 3 do D1 pendente ou vencido)",
  "E-NAO-EMITIDO": "passou o prazo de entrega e o ciclo não criou o evento (agenda do passo 4 parada ou com erro)",
  "E-ENTREGA": "o evento foi criado mas não foi aceito pelo ChatGPT no prazo (ver status_http e erro_entrega)",
  "E-NOVA-TENTATIVA": "entregue só depois de nova tentativa (mesmo eventId; não duplica)",
  "J-NAO-LEU": "o evento chegou mas a Joana não chamou nenhuma ferramenta no prazo",
  "J-SEM-RESPOSTA": "não apareceu resposta da Joana na conversa no prazo",
  "J-RESPOSTA-SEM-MCP": "há resposta na conversa sem chamada estudio_responder registrada (resposta por outro caminho)",
  "J-RESPOSTA-ANTES-DO-EVENTO": "a resposta veio antes da entrega do evento (foi a caixa manual, não o recebimento automático)",
  "J-RESPONDER-RECUSADO": "houve chamada estudio_responder recusada (ver mcp_log.erro)",
  "J-SEM-CONFIRMAR": "a Joana respondeu mas não chamou estudio_confirmar com o eventId",
  "D-ASSINATURAS": "mais de uma assinatura ativa do evento (cada mensagem gera um evento por conversa assinada)",
  "D-EVENTO": "mais de um evento para a mesma mensagem",
  "D-RESPOSTA": "mais de uma resposta da Joana para a mesma mensagem",
  "D-CONFIRMACAO": "mais de uma confirmação para a mesma mensagem",
  "T-ENTREGA-LENTA": "entrega acima do prazo (padrão 3 min)",
  "T-RESPOSTA-LENTA": "resposta acima do prazo (padrão 10 min)",
};

/** extrai o primeiro array JSON de objetos de um texto (JSON puro ou resposta do conector) */
export function lerLinhas(texto) {
  const tentar = (t) => { try { return JSON.parse(t); } catch { return undefined; } };
  let v = tentar(texto);
  if (v && !Array.isArray(v) && Array.isArray(v.result)) return v.result;                    // query_logs: {"result":[…]}
  if (v && !Array.isArray(v) && typeof v.result === "string") v = v.result;
  if (Array.isArray(v)) return v;
  const s = typeof v === "string" ? v : texto, i = s.indexOf("[{"), j = s.lastIndexOf("}]");
  if (i < 0 || j < i) { if (/\[\s*\]/.test(s)) return []; throw new Error("nenhuma tabela JSON encontrada na saída"); }
  const r = tentar(s.slice(i, j + 2)); if (!Array.isArray(r)) throw new Error("tabela JSON ilegível");
  return r;
}
const num = (x) => (x === null || x === undefined || x === "" ? null : Number(x));
const mediana = (a) => { const b = [...a].sort((x, y) => x - y); if (!b.length) return null; const m = b.length >> 1; return b.length % 2 ? b[m] : (b[m - 1] + b[m]) / 2; };
const fmt = (x) => (x === null ? "—" : x.toFixed(1).replace(".", ",") + " s");
const ROT = { ok: "ok", falha: "FALHA", aguardando: "aguardando", atencao: "atenção", fora: "fora" };

/** veredito do teste: precisa de ≥1 pedido e ≥1 mensagem_solicitante cobertos pela assinatura, todos os cenários ok */
export function avaliar(linhas) {
  const dentro = linhas.filter((l) => l.c2_evento_chegou !== "fora");
  const estados = dentro.flatMap((l) => CENARIOS.map(([k]) => l[k]));
  const codigos = [...new Set(linhas.flatMap((l) => (Array.isArray(l.codigos) ? l.codigos : String(l.codigos || "").replace(/[{}]/g, "").split(",").filter(Boolean))))];
  const tipos = new Set(dentro.map((l) => l.tipo));
  let veredito;
  if (estados.includes("falha")) veredito = "REPROVADO";
  else if (estados.includes("aguardando")) veredito = "EM ANDAMENTO";
  else if (!tipos.has("pedido") || !tipos.has("mensagem_solicitante")) veredito = "INCOMPLETO";
  else if (estados.includes("atencao")) veredito = "APROVADO COM RESSALVAS";
  else veredito = "APROVADO";
  const tempos = Object.fromEntries(["s_entrega", "s_leitura", "s_resposta", "s_confirmacao"].map((k) => {
    const a = dentro.map((l) => num(l[k])).filter((x) => x !== null);
    return [k, { n: a.length, min: a.length ? Math.min(...a) : null, mediana: mediana(a), max: a.length ? Math.max(...a) : null }];
  }));
  return { veredito, dentro: dentro.length, fora: linhas.length - dentro.length, codigos, tempos };
}

export function montar({ acompanhar, prontidao = null, origem = {} }) {
  const a = avaliar(acompanhar), L = [];
  L.push("# Evidências · teste automático completo Renato ↔ Joana (D8)", "");
  L.push(`**Veredito: ${a.veredito}** · mensagens no teste: ${a.dentro} · anteriores à assinatura (não contam): ${a.fora}`, "");
  L.push("F2 (outro login → 403) segue **pendente de login real**; não faz parte deste veredito.", "");
  if (prontidao) {
    L.push("## Prontidão (antes do teste)", "", "| # | item | valor | situação |", "|---|---|---|---|");
    for (const p of prontidao) L.push(`| ${p.ordem} | ${p.item} | ${String(p.valor).replace(/\|/g, "/")} | ${p.situacao} |`);
    L.push("");
  }
  L.push("## Por mensagem", "", "| protocolo | seq | tipo | entrega | leitura | resposta | confirmação | " + CENARIOS.map(([, n]) => n.split(" ")[0]).join(" | ") + " | códigos |",
    "|---|---|---|---|---|---|---|" + CENARIOS.map(() => "---|").join("") + "---|");
  for (const l of acompanhar) {
    const cod = Array.isArray(l.codigos) ? l.codigos.join(", ") : String(l.codigos || "").replace(/[{}]/g, "");
    L.push(`| ${l.protocolo} | ${l.seq} | ${l.tipo} | ${fmt(num(l.s_entrega))} | ${fmt(num(l.s_leitura))} | ${fmt(num(l.s_resposta))} | ${fmt(num(l.s_confirmacao))} | ` +
      CENARIOS.map(([k]) => ROT[l[k]] || l[k]).join(" | ") + ` | ${cod || "—"} |`);
  }
  L.push("", "Tempos contados a partir da mensagem gravada no canal (t0). Leitura = 1ª ferramenta da Joana depois da entrega (ou estudio_pedido/estudio_caixa).", "");
  L.push("## Tempo de resposta (mensagens no teste)", "", "| etapa | n | mínimo | mediana | máximo |", "|---|---|---|---|---|");
  for (const [k, t] of Object.entries(a.tempos)) L.push(`| ${k.slice(2)} | ${t.n} | ${fmt(t.min)} | ${fmt(t.mediana)} | ${fmt(t.max)} |`);
  L.push("", "Referência do 1º teste real (caixa manual, 21/12 03:00Z): resposta em 41,8 s (pedido) e 45,0 s (mensagem).", "");
  if (a.codigos.length) {
    L.push("## Códigos encontrados", "");
    for (const c of a.codigos) L.push(`- **${c}**: ${CODIGOS[c] || "código desconhecido"}`);
    L.push("");
  }
  L.push("## Origem das evidências", "");
  for (const [k, v] of Object.entries(origem)) L.push(`- ${k}: ${v}`);
  return { texto: L.join("\n") + "\n", ...a };
}

if (import.meta.url === `file://${process.argv[1]}`) {
  const arg = (n) => { const i = process.argv.indexOf(n); return i > 0 ? process.argv[i + 1] : null; };
  const fa = arg("--acompanhar"); if (!fa) { console.error("uso: node relatorio.mjs --acompanhar arquivo [--prontidao arquivo] [--saida arquivo.md]"); process.exit(2); }
  const fp = arg("--prontidao"), sha = (f) => createHash("sha256").update(readFileSync(f)).digest("hex");
  const origem = { [fa]: "sha256 " + sha(fa) }; if (fp) origem[fp] = "sha256 " + sha(fp);
  const r = montar({ acompanhar: lerLinhas(readFileSync(fa, "utf8")), prontidao: fp ? lerLinhas(readFileSync(fp, "utf8")) : null, origem });
  if (arg("--saida")) writeFileSync(arg("--saida"), r.texto); else process.stdout.write(r.texto);
  console.error(`veredito: ${r.veredito}`);
  process.exit(r.veredito === "REPROVADO" ? 1 : 0);
}
