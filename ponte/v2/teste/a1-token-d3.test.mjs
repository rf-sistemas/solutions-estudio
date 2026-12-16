// A-1 (D3 notas 164/166) · ORD-20261216-1NQ52QZN — confirmação SINTÉTICA, sem credencial real, sem acesso ao repositório do D3.
// Pergunta: a central_v511.ts (ramo entrega/ord-20261215-z22cpk2t, commit 6ed7b24) aceita o token da sessão por HTTPS direto,
// no corpo selado da fase, sem pedido cifrado da ponte? E o contrato proposto pelo D3 (GV7B8ULS) se sustenta (T1–T5)?
// Lê as peças do git (6ed7b24 e od015 4b75844) — não copia a v5.11 para este ramo. Rodar: node --test ponte/v2/teste/a1-token-d3.test.mjs
import { test } from "node:test";
import assert from "node:assert/strict";
import crypto from "node:crypto";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { execFileSync } from "node:child_process";

const RAIZ = path.join(path.dirname(new URL(import.meta.url).pathname), "..", "..", "..");
const V511 = "6ed7b24761cd0fbef3960aa2a9e881de1d1354ad", OD015 = "4b75844b5ae74fb86e16d83c930211b8bde3d4c1";
const git = (...a) => execFileSync("git", ["-C", RAIZ, ...a], { encoding: "utf8", maxBuffer: 1 << 26 });
const sha = (t) => crypto.createHash("sha256").update(t).digest("hex");

const fonte511 = git("show", `${V511}:supabase/functions/pts-hml/central_v511.ts`);
const patch = git("show", `${V511}:docs/acionamento/ord-20261215-z22cpk2t-od015.patch`);
const index015 = git("show", `${OD015}:supabase/functions/pts-hml/index.ts`);
const tmp = fs.mkdtempSync(path.join(os.tmpdir(), "a1-")); const arq = path.join(tmp, "central_v511.ts");
fs.writeFileSync(arq, fonte511);
const M = await import(arq);   // Node ≥ 22.18 remove os tipos sozinho

// ---- contrato proposto pelo D3 (nota 166 §3), modelado aqui SÓ para teste: segredo sintético, nunca o real ----
const SEG = "segredo-sintetico-de-teste-nao-e-o-PTS_HML_HMAC";
const derivar = (k, ordem, sessao) => crypto.createHmac("sha256", k).update(`TOKEN/1|${ordem}|${sessao}`).digest("hex");
function montarFase(pedido, k, post) {          // runner do Actions do D3 (modelo): sem sessao → erro antes de qualquer POST
  if (!pedido.sessao || typeof pedido.sessao !== "string") throw new Error("sessao obrigatória no pedido (sem fallback GITHUB_RUN_ID)");
  const corpo = { fase: pedido.fase, detalhe: pedido.detalhe || "", sessao: pedido.sessao, token: derivar(k, pedido.ordem, pedido.sessao) };
  return post(`/pts/v1/ordens/${pedido.ordem}/fase`, corpo);
}
const semVazamento = (evidencia, token) => { if (String(evidencia).includes(token)) throw new Error("token apareceu na evidência"); return true; };

test("fonte: sha256 da central_v511.ts = b470c6f4… (o mesmo citado nas notas 162/164)", () => {
  assert.equal(sha(fonte511), "b470c6f4f6a17d77270c87aec09344d8b1ca09a908ab0e182455da422a32312d");
});

test("A-1 leitura: a função não conhece a cifra da ponte — autentica por Bearer (emissor) + selo; a cifra fica só entre agente e Actions", () => {
  assert.doesNotMatch(fonte511, /cifr(a|ado)\b.*(exig|confer)/i, "central_v511.ts não exige pedido cifrado");
  // no patch, a rota fase/sinal exige o selo e passa o emissor já autenticado pelo token de serviço — nada sobre a ponte
  assert.match(patch, /if \(req\.method === "POST"\) \{ const r0 = await exigirSelo\(\); if \(r0\) return await fim\(r0\); \}\n\+\s+const r511 = await rotaAgenteV511\(req\.method, rota, corpo, emissor!, central511\);/);
  // emissor vem do Bearer (api "inicio" com sha256 do token de serviço) antes de qualquer rota de agente
  assert.match(index015, /const tok = \(req\.headers\.get\("authorization"\)/);
  assert.match(index015, /emissor = em\.id;/);
  assert.doesNotMatch(index015, /x-ponte|cifra_pedido|ponte-agentes/i);
});

test("T1: derivação estável, distinta por ordem e por sessão, e no formato que a v5.11 aceita (64 hex minúsculo)", () => {
  const a = derivar(SEG, "ORD-20261216-AAAAAAAA", "sess-1");
  assert.equal(a, derivar(SEG, "ORD-20261216-AAAAAAAA", "sess-1"));
  assert.notEqual(a, derivar(SEG, "ORD-20261216-BBBBBBBB", "sess-1"));
  assert.notEqual(a, derivar(SEG, "ORD-20261216-AAAAAAAA", "sess-2"));
  assert.notEqual(a, derivar(SEG + "x", "ORD-20261216-AAAAAAAA", "sess-1"));
  assert.match(a, M.TOKEN_OK); assert.equal(a.length, 64);
  // separador: "TOKEN/1|A|B|C" não colide entre (A, "B|C") e ("A|B", C)? colide — por isso ordem é validada (sem "|") antes
  assert.equal(M.CODIGO_OK.test("ORD-X|Y"), false, "CODIGO_OK impede '|' na ordem → derivação sem ambiguidade");
});

test("T2: pedido sem sessao → erro e ZERO POST", () => {
  let posts = 0;
  assert.throws(() => montarFase({ ordem: "ORD-20261216-AAAAAAAA", fase: "recebida" }, SEG, () => { posts++; }), /sessao obrigatória/);
  assert.throws(() => montarFase({ ordem: "ORD-20261216-AAAAAAAA", fase: "recebida", sessao: "" }, SEG, () => { posts++; }), /sessao obrigatória/);
  assert.equal(posts, 0);
});

test("T3 (camada da rota v5.11, rpc falso): HTTPS direto com token no corpo → chega ao banco; ausente/maiúsculo/curto → 422 sem rpc", async () => {
  const chamadas = []; const rpc = async (op, p) => { chamadas.push({ op, p }); return { status: 201, codigo: p.codigo }; };
  const ordem = "ORD-20261216-AAAAAAAA", sessao = "sess-d3-1";
  let corpo = null; const r = await montarFase({ ordem, fase: "recebida", sessao }, SEG, (rota, c) => { corpo = c; return M.rotaAgenteV511("POST", rota, c, "d3-hml", rpc); });
  assert.equal(r.status, 201); assert.equal(chamadas.length, 1);
  assert.equal(chamadas[0].op, "fase"); assert.equal(chamadas[0].p.emissor, "d3-hml"); assert.equal(chamadas[0].p.token, corpo.token); assert.equal(chamadas[0].p.sessao, sessao);
  for (const ruim of [undefined, "", corpo.token.toUpperCase(), "ab".repeat(15), "zz".repeat(32)]) {
    const r2 = await M.rotaAgenteV511("POST", `/pts/v1/ordens/${ordem}/fase`, { fase: "execucao", sessao, token: ruim }, "d3-hml", rpc);
    assert.equal(r2.status, 422, String(ruim)); }
  assert.equal(chamadas.length, 1, "nenhum rpc nas recusas");
  // repetição / outro token / reaproveitado (200/409/403) são decididos no SQL v5.11 — ver supabase/testes/v5_11 no 6ed7b24 (D3 d12 F-02); aqui só a rota.
});

test("T4: v5.10 (od015 4b75844) — a rota fase ignora o campo token (só fase, detalhe, sessao vão ao banco)", () => {
  const linha = index015.split("\n").find((l) => l.includes('central("fase"') || l.includes("central('fase'"));
  assert.ok(linha, "rota fase do od015 encontrada"); assert.doesNotMatch(linha, /token/);
});

test("T5: sem vazamento — a resposta da rota não traz o token e a checagem de evidência falha se ele aparecer", async () => {
  const tok = derivar(SEG, "ORD-20261216-AAAAAAAA", "s");
  const r = await M.rotaAgenteV511("POST", "/pts/v1/ordens/ORD-20261216-AAAAAAAA/fase", { fase: "conclusao", sessao: "s", token: tok }, "d3-hml", async () => ({ status: 201 }));
  assert.ok(!JSON.stringify(r).includes(tok));
  assert.ok(semVazamento("conclusão: sessão s, commit abc", tok));
  assert.throws(() => semVazamento(`log: token=${tok}`, tok), /token apareceu/);
});
