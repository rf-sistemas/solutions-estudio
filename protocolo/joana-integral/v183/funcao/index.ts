// Função "joana-integral-tst" (D1, 21/12/2026) — v1.8.3 (25/12, TSK-20261225-WR6XAD: encaminhamento do pedido do titular ao Maestro e à Central; precisa de joana_integral_v1_8_3_encaminhar.sql e nasce desligado), NÃO IMPLANTADA · v1.8.2 (25/12, TSK-20261225-DKWANV: estado operacional real da Central antes do modelo, também sem ferramentas; precisa de joana_integral_v1_8_2_estado.sql), NÃO IMPLANTADA · v1.8.1 (ajustes da homologação real: protocolo, horário da Bahia, leitura sem pedir permissão, sem responder a si mesma) · v1.8 (v1.7 + memória de longo prazo: busca pelo assunto e buscar_memoria, só leitura), NÃO IMPLANTADA · v1.7 (v1.6 + continuidade com a Joana do ChatGPT: mesma memória e painel ampliado; camada profunda opcional), NÃO IMPLANTADA. Substitui a v1.6 só depois de autorizada. Nova função ao lado da "joana-integral" experimental da Joana
// (que fica como está). Chamada só pelo gatilho do banco e pela recuperação (pg_net), com o segredo do Vault (conferido no banco).
// Segredos: OPENAI_API_KEY (já cadastrada). SUPABASE_URL e SUPABASE_SERVICE_ROLE_KEY são do próprio Supabase.
import { createClient } from "npm:@supabase/supabase-js@2.49.1";
import { modeloOpenAI } from "./nucleo.mjs";
import { atender, VERSAO } from "./atender.mjs";
import { criarEncaminhador } from "./encaminhar.mjs";
import { criarEmissor } from "./emissor.mjs";
// o MESMO código fixado que o mcp-estudio v22 usa no ordem_emitir (custódia, janela, travas do D4, roteamento)
import { K, contexto, acionar, ligarJanela } from "https://raw.githubusercontent.com/rf-sistemas/solutions-estudio/916b55facd3a19de0a9e8828d993780d8db20876/supabase/functions/pts-hml/central.ts";
import { ligarRegistro } from "https://raw.githubusercontent.com/rf-sistemas/solutions-estudio/916b55facd3a19de0a9e8828d993780d8db20876/supabase/functions/pts-hml/custodia.ts";
import { centralComTravas } from "https://raw.githubusercontent.com/rf-sistemas/solutions-estudio/916b55facd3a19de0a9e8828d993780d8db20876/autonomia-d4/mcp/central-fila.ts";
import { conferirRoteamento } from "https://raw.githubusercontent.com/rf-sistemas/solutions-estudio/916b55facd3a19de0a9e8828d993780d8db20876/supabase/functions/mcp-estudio-v21/roteamento.ts";

const admin = createClient(Deno.env.get("SUPABASE_URL")!, Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!, { auth: { persistSession: false } });
const sha256hex = async (t: string) => [...new Uint8Array(await crypto.subtle.digest("SHA-256", new TextEncoder().encode(t)))].map((x) => x.toString(16).padStart(2, "0")).join("");

const porta = (fn: string) => async (op: string, p: unknown) => { const { data, error } = await admin.rpc(fn, { op, p }); if (error) throw new Error(error.message); return data as any; };
ligarJanela(porta("pts_central_janela"));
ligarRegistro(async () => { const d = await porta("pts_custodia_chave")("ler", {}); return d?.impressao ? d : null; },
  async (c: any) => { const d = await porta("pts_custodia_chave")("aceitar", { impressao: c.impressao, anterior: c.anterior?.impressao ?? null, chave: { credencial: c.credencial, spki: c.spki, humano: c.humano, desde: c.desde ?? null } });
    if ((d?.status ?? 200) >= 400) throw new Error("CUSTÓDIA: " + d.erro); });
const emitir = criarEmissor({ K, contexto, acionar, centralComTravas, conferirRoteamento, central: porta("pts_central"), centralD4: porta("pts_central_d4"), chave: Deno.env.get("JOANA_ORD_CHAVE"), chaveId: Deno.env.get("JOANA_ORD_CHAVE_ID") || "j1" });

Deno.serve(async (req) => {
  const segredo = req.headers.get("x-joana-segredo") || "";
  if (req.method !== "POST" || !/^[a-f0-9]{64}$/.test(segredo)) return new Response("negado", { status: 403 });
  const m = await req.json().catch(() => null);
  if (!/^DEM-\d{8}-[0-9A-Z]{8}$/.test(m?.protocolo ?? "") || !Number.isInteger(m?.seq) || m.seq < 1) return new Response("parâmetros", { status: 422 });
  const chave = Deno.env.get("OPENAI_API_KEY");
  if (!chave) return new Response("config", { status: 503 });
  const rpc = async (fn: string, args: Record<string, unknown>) => { const r = await admin.rpc(fn, args); if (r.error) throw new Error(r.error.message); return r.data; };
  const baixar = async (caminho: string) => { const r = await admin.storage.from("estudio-joana").download(caminho); if (r.error || !r.data) return null; return new Uint8Array(await r.data.arrayBuffer()); };
  const trabalho = atender({ protocolo: m.protocolo, seq: m.seq }, { rpc, segredo, baixar, modelo: modeloOpenAI(fetch, chave), sha256hex, agora: () => Date.now(), encaminhar: criarEncaminhador({ rpc, emitir }) })
    .then((r: any) => console.log(JSON.stringify({ v: VERSAO, protocolo: m.protocolo, seq: m.seq, feito: r.feito, motivo: r.motivo ?? null, estado: r.estado ?? null, refeita: r.refeita ?? false, encaminhamento: r.encaminhamento ?? null, ms_total: r.ms_total ?? null, imagens: r.imagens ?? 0, imagens_anteriores: r.imagens_anteriores ?? 0, notas_imagens: r.notas_imagens ?? 0, erro_imagens: r.erro_imagens ?? null, ms_imagens: r.ms_imagens ?? 0, antes_ciencia: r.antes_ciencia ?? 0, nova_sem_anexo: r.nova_sem_anexo ?? false })))
    .catch((e) => console.log(JSON.stringify({ v: VERSAO, erro: String(e?.message || e).slice(0, 200) })));
  // @ts-ignore EdgeRuntime existe no Supabase
  if (typeof EdgeRuntime !== "undefined") EdgeRuntime.waitUntil(trabalho); else await trabalho;
  return new Response(JSON.stringify({ aceito: true }), { status: 202, headers: { "content-type": "application/json" } });
});
