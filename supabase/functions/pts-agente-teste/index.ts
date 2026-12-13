// pts-agente-teste v4 — agente de TESTE do motor de automação (Solutions Estúdio, OD 007; v4 na OD 009, 12/12/2026).
// v4 (E-N8): a chave de selo do Estúdio não sai mais do banco; o selo do motor é conferido pelo banco (pts_api conferir_selo_estudio).
// Prova o ciclo real: o motor aciona por HTTP → o agente confere o selo do Estúdio → responde 202 →
// trabalha de verdade pela API do registro (pts-hml), com token e selo próprios, como qualquer agente externo faria.
// Só atua no projeto "teste". Papéis: exec-teste (executa) e rev-teste (revisa). Sem IA, sem custo.
// Marcas na descrição da tarefa: [reprovar:N] → o revisor reprova até a tentativa N · [falha-execucao] → o executor registra erro.
import { createClient } from "npm:@supabase/supabase-js@2.49.4";

const VERSAO = "pts-agente-teste v4";
const sb = createClient(Deno.env.get("SUPABASE_URL")!, Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!, { auth: { persistSession: false } });
const BASE = "https://lxotkjkthjviuectamtl.supabase.co/functions/v1/pts-hml";
const PAPEL: Record<string, { emissor: string }> = { "exec-teste": { emissor: "teste-executor" }, "rev-teste": { emissor: "teste-revisor" } };
const enc = new TextEncoder();
const hex = (b: ArrayBuffer) => [...new Uint8Array(b)].map((x) => x.toString(16).padStart(2, "0")).join("");
const sha256 = async (s: string | Uint8Array) => hex(await crypto.subtle.digest("SHA-256", typeof s === "string" ? enc.encode(s) : s));
function canonico(v: unknown): string {
  if (v === null || typeof v !== "object") return JSON.stringify(v);
  if (Array.isArray(v)) return "[" + v.map(canonico).join(",") + "]";
  const o = v as Record<string, unknown>;
  return "{" + Object.keys(o).filter((k) => o[k] !== undefined).sort().map((k) => JSON.stringify(k) + ":" + canonico(o[k])).join(",") + "}";
}
async function hmac(chave: string, msg: string) {
  const k = await crypto.subtle.importKey("raw", enc.encode(chave), { name: "HMAC", hash: "SHA-256" }, false, ["sign"]);
  return hex(await crypto.subtle.sign("HMAC", k, enc.encode(msg)));
}
const cacheSeg = new Map<string, string>();
async function segredo(nome: string): Promise<string> {
  const c = cacheSeg.get(nome); if (c) return c;
  // v3: lê pelo pool do PostgREST (rpc pts_api, só service_role), sem conexão direta ao Postgres
  const { data, error } = await sb.rpc("pts_api", { op: "segredo_agente_teste", p: { nome } });
  if (error || typeof data !== "string") throw new Error("segredo ausente: " + nome);
  cacheSeg.set(nome, data);
  return data;
}
const J = (o: unknown, st = 200) => new Response(JSON.stringify(o), { status: st, headers: { "Content-Type": "application/json" } });

async function cliente(emissor: string) {
  const token = await segredo("pts_hml_token:" + emissor), chave = await segredo("pts_hml_hmac:" + emissor + ":k1");
  const selar = async (c: any) => ({ ...c, integridade: { alg: "HMAC-SHA256", emissor, chave_id: "k1", assinatura: await hmac(chave, canonico(c)) } });
  const chamar = async (metodo: string, rota: string, corpo?: any) => {
    const r = await fetch(BASE + rota, { method: metodo, headers: { Authorization: "Bearer " + token, "Content-Type": "application/json" }, body: corpo ? JSON.stringify(await selar(corpo)) : undefined });
    const d = await r.json().catch(() => ({}));
    return { status: r.status, d };
  };
  return { chamar };
}

async function trabalhar(msg: any) {
  const agente = msg.agente as string, papel = PAPEL[agente];
  if (!papel || msg.tarefa?.projeto !== "teste") return;
  const api = await cliente(papel.emissor);
  const id = msg.tarefa.id as string, desc = String(msg.tarefa.descricao || ""), tentativa = Number(msg.tentativa_tarefa || msg.dados?.tentativa || 1);
  const ler = async () => (await api.chamar("GET", "/pts/v1/tarefas/" + id)).d;
  let t = await ler();
  const evento = async (ev: any) => {
    const r = await api.chamar("POST", `/pts/v1/tarefas/${id}/eventos`, { tarefa: id, seq_esperada: t.proximo_seq, por: agente, em: new Date().toISOString(), evento: ev });
    if (r.status === 201) t.proximo_seq = r.d.seq_atual + 1; else t = await ler();
    return r;
  };
  const anexar = async (nome: string, texto: string, tipo: string) => {
    const b = enc.encode(texto), s = await sha256(b);
    const r = await api.chamar("POST", "/pts/v1/arquivos", { tarefa: id, nome, conteudo_base64: btoa(String.fromCharCode(...b)), sha256: s });
    if (r.status === 201 || r.d?.ja_existia) await evento({ tipo: "evidencia", evidencia: { tipo, ref: r.d.ref, sha256: s, em: new Date().toISOString() } });
  };
  if (agente === "exec-teste" && (msg.motivo === "executar" || msg.motivo === "corrigir") && t.estado === "atribuida") {
    await evento({ tipo: "estado", estado: "em_execucao", obs: `início (tentativa ${tentativa})` });
    await evento({ tipo: "nota", texto: `progresso: 50% — ${VERSAO}` });
    if (desc.includes("[falha-execucao]")) { await evento({ tipo: "estado", estado: "erro", obs: "falha simulada de execução" }); return; }
    await evento({ tipo: "modelos", processamento: "nenhum", modelos: [] });
    await evento({ tipo: "custo", custo: { usd: 0, brl: 0, chamadas: 0 } });
    await anexar(`entrega-t${tentativa}.ts`, `// entrega do agente de teste\nexport const tarefa = "${id}";\nexport const tentativa = ${tentativa};\n`, "arquivo");
    await evento({ tipo: "estado", estado: "executada", obs: "conclusão" });
  } else if (agente === "rev-teste" && msg.motivo === "auditar" && t.estado === "executada") {
    await evento({ tipo: "estado", estado: "em_teste" });
    const m = desc.match(/\[reprovar:(\d+)\]/);
    const reprova = m ? t.tentativas + 1 <= Number(m[1]) : false;
    await anexar(`relatorio-t${t.tentativas + 1}.txt`, `Revisão da ${id}, tentativa ${t.tentativas + 1}: ${reprova ? "REPROVADA" : "APROVADA"}\n`, "relatorio");
    await evento({ tipo: "teste", testes: { resultado: reprova ? "reprovado" : "aprovado", origem: "revisor", ambiente: "homologacao", executado_por: "rev-teste",
      itens: [{ nome: "entrega confere com a tarefa", resultado: reprova ? "falha" : "ok", detalhe: reprova ? "falha simulada pelo marcador [reprovar]" : "" }] } });
    if (!reprova) await evento({ tipo: "estado", estado: "aguardando_aprovacao" });
  }
}

Deno.serve(async (req) => {
  if (req.method === "GET") return J({ ok: true, servidor: VERSAO, papeis: Object.keys(PAPEL) });
  if (req.method !== "POST") return J({ erro: "método" }, 405);
  let msg: any;
  try { msg = await req.json(); } catch { return J({ erro: "JSON inválido" }, 400); }
  try {
    // o motor sela a mensagem com a chave do Estúdio (R-PTS-07)
    const i = msg?.integridade;
    if (!i || i.emissor !== "solutions-estudio" || typeof i.assinatura !== "string") return J({ erro: "sem selo do Estúdio" }, 401);
    const { data: seloOk, error: eSelo } = await sb.rpc("pts_api", { op: "conferir_selo_estudio", p: { mensagem: msg } });
    if (eSelo) throw new Error("conferência do selo indisponível");
    if (seloOk !== true) return J({ erro: "selo inválido" }, 401);
    if (!PAPEL[msg.agente]) return J({ erro: "agente desconhecido" }, 404);
    // v2: trabalha antes de responder (o segundo plano era encerrado pelo runtime antes de terminar); o trabalho é idempotente
    await trabalhar(msg);
    return J({ aceito: true, concluido: true, item: msg.item, agente: msg.agente, servidor: VERSAO }, 200);
  } catch (e) {
    console.error(e); return J({ erro: "indisponível" }, 503);
  }
});
