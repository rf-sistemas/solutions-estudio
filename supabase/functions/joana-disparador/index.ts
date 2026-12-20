// DEV102 · joana-disparador — Edge do disparador periódico da Joana (D1, 20/12/2026). LABORATÓRIO: não implantada, não agendada.
// Especificação: autonomia-d4/DISPARADOR-JOANA.md (D4). Lógica: autonomia-d4/coordenacao (D4, sem cópia). Portas: ./portas.mjs.
// Quem chama: só o agendador (pg_cron + pg_net, supabase/disparador/d1_disparador_agenda.sql), com o segredo DISPARADOR_CHAMADA no cabeçalho.
// Segredos da função (criados pelo Renato, nunca no banco, log, resposta ou repositório):
//   DISPARADOR_CHAMADA       quem pode chamar a rota (comparação em tempo constante)
//   DISPARADOR_ORD_CHAVE     chave Ed25519 PRÓPRIA do disparador (pkcs8), nunca a da Joana da conversa
//   DISPARADOR_ORD_CHAVE_ID  o chave_id dela na delegação (custodia/chaves-ordens.json, assinada pela passkey do Renato)
//   DISPARADOR_ESTRITO_ED25519  "nao" só durante a transição (T0–T3): aceita parecer sem o canal direto, e APROVADO continua indo só ao Renato
// 0.3.1 (EN-a): pedido validado antes de tudo (./pedido.mjs); inválido = 400 sem leitura nem escrita. Corpo vazio ou {} = rodada (contrato do agendador).
// Modo ensaio (0.2): POST {"ensaio": true, "tarefas"?: [...], "estrito"?: bool} → só leitura (sem chave, sem vez, sem aviso, sem /fire).
// Desligado de fábrica: config.d4_disparador = {"ligado": false}. Ausente, ilegível ou erro = desligado.
// deno-lint-ignore-file no-explicit-any
import { createClient } from "npm:@supabase/supabase-js@2.49.4";
import { K, contexto, acionar, ligarJanela } from "../pts-hml/central.ts";
import { portaAutoriaGitHub } from "../../../autonomia-d4/coordenacao/autoria-github.mjs";
import { rodar, resumo, ensaio, VERSAO } from "./portas.mjs";
import { validarPedido, lerCorpo } from "./pedido.mjs";   // 0.3.1 · EN-a: pedido validado antes de tudo

const admin = createClient(Deno.env.get("SUPABASE_URL")!, Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!, { auth: { persistSession: false } });
const rpc = async (fn: string, args: Record<string, unknown>) => { const { data, error } = await admin.rpc(fn, args); if (error) throw new Error(error.message); return data; };
ligarJanela((op: string, p: unknown) => rpc("pts_central_janela", { op, p }));   // T2-3: a JANELA/2 avalia antes de cada /fire, como na pts-hml e no MCP

const te = new TextEncoder();
async function igual(a: string, b: string) {   // tempo constante: compara os hashes
  const [x, y] = await Promise.all([a, b].map(async (s) => new Uint8Array(await crypto.subtle.digest("SHA-256", te.encode(s)))));
  let d = 0; for (let i = 0; i < x.length; i++) d |= x[i] ^ y[i]; return d === 0;
}
const json = (o: unknown, status = 200) => new Response(JSON.stringify(o), { status, headers: { "content-type": "application/json" } });

Deno.serve(async (req) => {
  const esperado = Deno.env.get("DISPARADOR_CHAMADA") ?? "";
  if (esperado.length < 32 || !(await igual(req.headers.get("x-disparador") ?? "", esperado))) return json({ erro: "não autorizado" }, 401);
  if (req.method !== "POST") return json({ erro: "use POST" }, 405);
  // EN-a (nota 410): entrada inválida ou longa = 400 AQUI, antes da autoria, da leitura, do interruptor e de qualquer escrita ou /fire
  let v: any; try { const t = await lerCorpo(req); v = t === null ? { ok: false, status: 400, erro: "pedido grande demais" } : validarPedido(t); }
  catch { v = { ok: false, status: 400, erro: "pedido ilegível" }; }
  if (!v.ok) return json({ versao: VERSAO, executou: false, escreveu: false, erro: v.erro }, 400);
  const autoria = (() => { try { return portaAutoriaGitHub({ token: Deno.env.get("D4_AUTORIA_GITHUB_LEITURA") ?? undefined,
    identidades: JSON.parse(Deno.env.get("D4_AUTORIA_IDENTIDADES_D3") ?? "null") } as any); } catch { return undefined; } })();
  // MODO ENSAIO (somente leitura, vale com o interruptor desligado): {"ensaio": true, "tarefas"?: [TSK…] (até 5), "estrito"?: true|false}
  if (v.modo === "ensaio") {
    try {
      return json({ versao: VERSAO, ...(await ensaio({ rpc, K, contexto, acionar, autoria, chave: undefined, chaveId: undefined },
        { tarefas: v.tarefas, aceitarSemEd25519: v.estrito === false })) });
    } catch (_) { return json({ versao: VERSAO, ensaio: true, escreveu: false, erro: "ensaio interrompido (o detalhe não sai aqui)" }, 500); }
  }
  try {
    const r = await rodar({ rpc, K, contexto, acionar, autoria, chave: Deno.env.get("DISPARADOR_ORD_CHAVE"), chaveId: Deno.env.get("DISPARADOR_ORD_CHAVE_ID") },
      { corpo: () => "conforme a tarefa e o histórico na Central", aceitarSemEd25519: Deno.env.get("DISPARADOR_ESTRITO_ED25519") === "nao" });
    return json({ versao: VERSAO, ...resumo(r) });
  } catch (_) {
    return json({ versao: VERSAO, executou: false, erro: "rodada interrompida (o detalhe não sai aqui); a próxima rodada recomeça do banco" }, 500);
  }
});
