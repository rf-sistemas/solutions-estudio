// K4K2A3 · F2 — testes da rota pedido-sol / situacao-sol (Deno). Sem rede, sem banco, sem segredo real: o registro é uma cópia em
// memória das regras de pts_hml.criar_tarefa (idempotência por emissor+chave, id único, escopo do emissor, só homologação);
// selo, canônico e schema são os REAIS (canonico.ts, HMAC-SHA256, pts-1.2.schema.json com ajv 2020).
// Uso (raiz do repositório): deno test -A entregas/k4k2a3-f2/pedido_sol.test.ts
import nodeAssert from "node:assert/strict";
const assert = (c: unknown, m?: string) => (m === undefined ? nodeAssert.ok(c) : nodeAssert.ok(c, m));
const assertEquals = (a: unknown, b: unknown, m?: string) => (m === undefined ? nodeAssert.deepStrictEqual(a, b) : nodeAssert.deepStrictEqual(a, b, m));
import Ajv2020 from "npm:ajv@8.17.1/dist/2020.js";
import addFormats from "npm:ajv-formats@3.0.1";
import schema from "../../supabase/functions/pts-hml/pts-1.2.schema.json" with { type: "json" };
import { canonicoForma, lerPreservando } from "../../supabase/functions/pts-hml/canonico.ts";
import { pedidoSol, situacaoSol, idDoPedido, type Dep } from "../../supabase/functions/pts-hml/pedido_sol.ts";
import { regrasPiloto } from "../../supabase/functions/pts-hml/piloto-sol.mjs";

const ajv = new (Ajv2020 as any)({ allErrors: true, strict: false }); (addFormats as any)(ajv);
const validar = ajv.compile(schema);
const enc = new TextEncoder();
const hex = (b: ArrayBuffer) => [...new Uint8Array(b)].map((x) => x.toString(16).padStart(2, "0")).join("");
const sha256 = async (s: string) => hex(await crypto.subtle.digest("SHA-256", enc.encode(s)));
async function hmac(k: string, m: string) { const c = await crypto.subtle.importKey("raw", enc.encode(k), { name: "HMAC", hash: "SHA-256" }, false, ["sign"]); return hex(await crypto.subtle.sign("HMAC", c, enc.encode(m))); }
function canonico(v: unknown): string { if (v === null || typeof v !== "object") return JSON.stringify(v); if (Array.isArray(v)) return "[" + v.map(canonico).join(",") + "]";
  const o = v as Record<string, unknown>; return "{" + Object.keys(o).filter((k) => o[k] !== undefined).sort().map((k) => JSON.stringify(k) + ":" + canonico(o[k])).join(",") + "}"; }
const SEG = "segredo-de-teste-k1";
const EMISSORES: Record<string, { projetos: string[] }> = { "solutions-estudio": { projetos: ["teste", "iap", "sol"] } };

function registro() {
  const tarefas = new Map<string, any>(); let fila = Promise.resolve();
  // tarefas de outros projetos já existentes (têm de ficar intactas)
  tarefas.set("TSK-20261218-IAP001", { id: "TSK-20261218-IAP001", projeto: "iap", estado: "atribuida", envelope: { tarefa: { chave_idempotencia: "x" } }, emissor: "solutions-estudio", idem: "x" });
  tarefas.set("TSK-20261218-MR0001", { id: "TSK-20261218-MR0001", projeto: "mr", estado: "atribuida", envelope: { tarefa: {} }, emissor: "outro", idem: null });
  const eventos = new Map<string, any[]>();
  const api = (op: string, p: any): Promise<any> => {
    const run = async () => {
      if (op === "criar") {
        const e = EMISSORES[p.emissor]; if (!e) return { status: 403, erro: "emissor inativo" };
        for (const t of tarefas.values()) if (t.emissor === p.emissor && p.idem && t.idem === p.idem)
          return { status: 409, tarefa: t.id, idempotente: t.sha === p.corpo_sha, erro: t.sha === p.corpo_sha ? null : "chave de idempotência já usada com outro conteúdo" };
        const id = p.envelope.tarefa.id; if (tarefas.has(id)) return { status: 409, tarefa: id, erro: "id de tarefa já existe" };
        const pj = p.envelope.projeto.id; if (!e.projetos.includes(pj) || pj === "mr") return { status: 403, erro: "projeto fora do escopo" };
        tarefas.set(id, { id, projeto: pj, estado: p.envelope.status.atual, envelope: p.envelope, emissor: p.emissor, idem: p.idem, sha: p.corpo_sha,
          executor: p.envelope.autoria.agente_responsavel.id, revisor: p.envelope.autoria.revisor.id });
        return { status: 201, tarefa: id, seq: 2, estado: p.envelope.status.atual };
      }
      if (op === "tarefa") { const t = tarefas.get(p.tarefa); if (!t || !p.projetos.includes(t.projeto)) return null;
        return { tarefa: t.id, estado: t.estado, executor: t.executor, revisor: t.revisor, envelope: t.envelope, eventos: eventos.get(t.id) || [] }; }
      throw new Error("op " + op);
    };
    const pr = fila.then(run); fila = pr.then(() => undefined, () => undefined); return pr;   // serializa como o advisory lock do banco
  };
  return { tarefas, eventos, api };
}
async function conferirSelo(corpo: any, emissor: string, txt: string) {
  const i = corpo?.integridade; if (!i || i.emissor !== emissor || i.chave_id !== "k1") return "R-PTS-07: corpo sem selo válido";
  const { integridade: _x, ...resto } = lerPreservando(txt) as any;
  return (await hmac(SEG, canonicoForma(resto, "normalizado"))) === i.assinatura ? null : "R-PTS-07: selo inválido";
}
function dep(reg: ReturnType<typeof registro>, extra: Partial<Dep> = {}): Dep {
  return { api: reg.api, segredoDoEmissor: async (e, k) => (e === "solutions-estudio" && k === "k1" ? SEG : undefined), canonicoForma, hmac, sha256, canonico,
    validarEnvelope: (e) => validar(e), regras: (e) => regrasPiloto(e), conferirSelo, agora: () => new Date("2026-12-18T14:30:00Z"), ...extra };
}
const PED = { projeto: "sol", pedido_id: "ped-20261218-0001", texto: "Mostrar o saldo da janela no topo da Central\nSó leitura." };
const corpo = (o: Record<string, unknown> = {}) => JSON.stringify({ ...PED, ...o });

Deno.test("F2-01 pedido válido do Renato vira UMA tarefa sol, selada pelo servidor, atribuída ao D1 com revisor-auto", async () => {
  const reg = registro(); const r = await pedidoSol(dep(reg), "renato.couto", corpo());
  assertEquals(r.status, 201); const t = reg.tarefas.get(r.corpo.tarefa as string);
  assertEquals([t.projeto, t.estado, t.executor, t.revisor, t.idem], ["sol", "atribuida", "dev1-claude", "revisor-auto", "sol-pedido-ped-20261218-0001"]);
  assertEquals(t.envelope.integridade.emissor, "solutions-estudio");
  assertEquals(await conferirSelo(t.envelope, "solutions-estudio", JSON.stringify(t.envelope)), null);   // o registro aceitaria o selo
  assertEquals(validar(t.envelope), true); assertEquals(t.envelope.permissoes.nivel, "executar_homologacao");
  assertEquals(r.corpo.tarefa, await idDoPedido(sha256, PED.pedido_id, "20261218"));
});
Deno.test("F2-02 replay idêntico devolve a MESMA tarefa (200, ja_existia) e não cria outra", async () => {
  const reg = registro(); const a = await pedidoSol(dep(reg), "renato.couto", corpo());
  const b = await pedidoSol(dep(reg, { agora: () => new Date("2026-12-18T14:31:07Z") }), "renato.couto", corpo());   // outra hora, mesmo pedido
  assertEquals([a.status, b.status, b.corpo.ja_existia, b.corpo.tarefa], [201, 200, true, a.corpo.tarefa]);
  assertEquals([...reg.tarefas.values()].filter((t) => t.projeto === "sol").length, 1);
});
Deno.test("F2-03 rajada de 20 pedidos iguais ao mesmo tempo → 1 tarefa; todas as respostas apontam para ela", async () => {
  const reg = registro(); const rs = await Promise.all(Array.from({ length: 20 }, () => pedidoSol(dep(reg), "renato.couto", corpo())));
  assertEquals(new Set(rs.map((x) => x.corpo.tarefa)).size, 1);
  assertEquals(rs.filter((x) => x.status === 201).length, 1); assertEquals(rs.filter((x) => x.status === 200).length, 19);
  assertEquals([...reg.tarefas.values()].filter((t) => t.projeto === "sol").length, 1);
});
Deno.test("F2-04 mesmo pedido_id com OUTRO texto → 409, nada criado", async () => {
  const reg = registro(); await pedidoSol(dep(reg), "renato.couto", corpo());
  const r = await pedidoSol(dep(reg), "renato.couto", corpo({ texto: "outra coisa" }));
  assertEquals(r.status, 409); assertEquals([...reg.tarefas.values()].filter((t) => t.projeto === "sol").length, 1);
});
Deno.test("F2-05 outros projetos: recusados na rota e INTACTOS no registro", async () => {
  const reg = registro(); const antes = JSON.stringify([...reg.tarefas.values()].filter((t) => t.projeto !== "sol"));
  for (const projeto of ["mr", "iap", "teste", undefined]) assertEquals((await pedidoSol(dep(reg), "renato.couto", corpo({ projeto }))).status, 422, String(projeto));
  await pedidoSol(dep(reg), "renato.couto", corpo());
  assertEquals(JSON.stringify([...reg.tarefas.values()].filter((t) => t.projeto !== "sol")), antes);
});
Deno.test("F2-06 sessão: só o Renato pede (outro humano ou agente com nome → 403, nada criado)", async () => {
  const reg = registro();
  for (const h of ["joana", "dev1-claude", "vinicius", "", "renato.couto "]) assertEquals((await pedidoSol(dep(reg), h, corpo())).status, 403, h);
  assertEquals(reg.tarefas.size, 2);
});
Deno.test("F2-07 escopo e ações humanas: produção, campos de decisão/permissão/agente, sensível, pedido_id e texto ruins → 422", async () => {
  const reg = registro();
  for (const o of [{ ambiente: "producao" }, { aprovar: true }, { publicar: true }, { decisao: "aprovada" }, { executor: "desenvolvedor-2" }, { nivel: "publicar" },
    { revisor: "dev1-claude" }, { dados_sensiveis: true }, { pedido_id: "x" }, { pedido_id: "a/b/c/d/e/f" }, { texto: "   " }, { texto: 7 }, { texto: "x".repeat(4001) }])
    assertEquals((await pedidoSol(dep(reg), "renato.couto", corpo(o))).status, 422, JSON.stringify(o).slice(0, 40));
  assertEquals((await pedidoSol(dep(reg), "renato.couto", "[]")).status, 400); assertEquals((await pedidoSol(dep(reg), "renato.couto", "{x")).status, 400);
  assertEquals(reg.tarefas.size, 2);
});
Deno.test("F2-08 selo: sem chave do servidor → 503; selo que não confere → 500; nos dois casos nada é criado", async () => {
  const reg = registro();
  assertEquals((await pedidoSol(dep(reg, { segredoDoEmissor: async () => undefined }), "renato.couto", corpo())).status, 503);
  assertEquals((await pedidoSol(dep(reg, { conferirSelo: async () => "R-PTS-07: selo inválido" }), "renato.couto", corpo())).status, 500);
  assertEquals(reg.tarefas.size, 2);
});
const C1 = "1".repeat(40), C2 = "2".repeat(40), RAMO = "entrega/ord-20261218-abcd1234";
const ENTREGA = { ramo: RAMO, commit: C1, arquivos: ["index.html"], testes: { passou: true, total: 12 } };
async function comTarefa(evs: any[]) { const reg = registro(); const r = await pedidoSol(dep(reg), "renato.couto", corpo()); reg.eventos.set(r.corpo.tarefa as string, evs); return { reg, id: r.corpo.tarefa as string }; }
Deno.test("F2-09 situação: entrega do executor reconferida no GitHub pelo servidor; publicação SEMPRE bloqueada, mesmo com parecer do D3", async () => {
  const { reg, id } = await comTarefa([
    { seq: 3, tipo: "evidencia", por: "dev1-claude", emissor: "dev1-claude", dados: { ref: "pts-hml/x/y.txt", sha256: "a".repeat(64), descricao: "saída" } },
    { seq: 4, tipo: "nota", por: "dev1-claude", emissor: "dev1-claude", dados: { entrega: ENTREGA } },
    { seq: 5, tipo: "nota", por: "desenvolvedor-3", emissor: "d3-hml", dados: { parecer: { resultado: "aprovado", commit: C1 } } }]);
  const r = await situacaoSol(dep(reg, { github: async (ramo) => (ramo === RAMO ? { commit: C1 } : null) }), id);
  const c: any = r.corpo;
  assertEquals([r.status, c.entrega.estado, c.entrega.botao_aprovar, c.entrega.publicacao_bloqueada, c.evidencias.length], [200, "aguardando_auditoria", false, true, 1]);
  assertEquals([c.parecer.emissor, c.parecer.resultado], ["d3-hml", "aprovado"]);
  assertEquals(c.publicacao.pode, false); assertEquals(c.publicacao.bloqueada, true);
  assert(c.publicacao.faltas.some((f: string) => f.includes("Renato")), "sem aprovação humana verificada");
});
Deno.test("F2-10 situação NEGATIVA: GitHub divergente ou fora do ar recusa a entrega; entrega de outro agente e parecer de outro emissor são ignorados", async () => {
  const evs = [{ seq: 4, tipo: "nota", por: "dev1-claude", emissor: "dev1-claude", dados: { entrega: ENTREGA } }];
  let { reg, id } = await comTarefa(evs);
  assertEquals((await situacaoSol(dep(reg, { github: async () => ({ commit: C2 }) }), id) as any).corpo.entrega.ok, false);
  assertEquals((await situacaoSol(dep(reg, { github: async () => null }), id) as any).corpo.entrega.ok, false);
  ({ reg, id } = await comTarefa([{ seq: 4, tipo: "nota", por: "desenvolvedor-2", emissor: "ia-propria", dados: { entrega: ENTREGA } },
    { seq: 5, tipo: "nota", por: "desenvolvedor-3", emissor: "dev1-claude", dados: { parecer: { resultado: "aprovado", commit: C1 } } }]));
  const c: any = (await situacaoSol(dep(reg, { github: async () => ({ commit: C1 }) }), id)).corpo;
  assertEquals([c.entrega, c.parecer], [null, null]);
});
Deno.test("F2-11 situação só enxerga o projeto sol; id inválido → 422", async () => {
  const reg = registro();
  assertEquals((await situacaoSol(dep(reg), "TSK-20261218-IAP001")).status, 404);
  assertEquals((await situacaoSol(dep(reg), "TSK-20261218-MR0001")).status, 404);
  assertEquals((await situacaoSol(dep(reg), "../x")).status, 422);
});
Deno.test("F2-12 defesa em profundidade: produção é barrada já na rota (antes do núcleo); envelope fora do schema → 422 e nada criado", async () => {
  const reg = registro();
  const p = await pedidoSol(dep(reg), "renato.couto", corpo({ ambiente: "producao" }));
  assertEquals([p.status, p.corpo.erro, p.erro], [422, "só homologação", "ambiente"]);
  const s = await pedidoSol(dep(reg, { validarEnvelope: () => false }), "renato.couto", corpo());
  assertEquals([s.status, s.erro], [422, "schema"]); assertEquals(reg.tarefas.size, 2);
});

Deno.test("F2-13 C4-1: parecer do D3 lido da 1ª linha do texto (formato PARECER/1), só de d3-hml + desenvolvedor-3; formato errado ou outro emissor ignorados", async () => {
  const { lerParecerD3 } = await import("../../supabase/functions/pts-hml/pedido_sol.ts");
  const C = "b".repeat(40);
  assertEquals(lerParecerD3({ texto: `[D3] PARECER/1 aprovado ${C} · ordem ORD-20261218-AUDSOL01` }), { resultado: "aprovado", commit: C });
  assertEquals(lerParecerD3({ texto: `[D3] PARECER/1 reprovado ${C}` }), { resultado: "reprovado", commit: C });
  for (const t of [`[D3] PARECER/1 apto ${C}`, `[D3] PARECER/1 aprovado ${C}x`, `x [D3] PARECER/1 aprovado ${C}`, `[D3] PARECER/1 aprovado ${C.slice(1)}`, `[D3] parecer aprovado ${C}`])
    assertEquals(lerParecerD3({ texto: t }), null, t);
  assertEquals(lerParecerD3({ parecer: { resultado: "aprovado", commit: C } }), { resultado: "aprovado", commit: C });
  assertEquals(lerParecerD3({ parecer: { resultado: "ok", commit: C } }), null);
});
