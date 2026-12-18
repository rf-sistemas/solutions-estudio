// K4K2A3 · C4 — aprovação do Renato amarrada ao COMMIT, com passkey conferida pelo SERVIDOR (Deno, sem rede).
// A conferência é a REAL (custodia.ts conferirAssinatura: WebAuthn ES256, origem, rpId, presença+verificação do usuário, desafio =
// SHA-256 do corpo); a "passkey" é uma chave P-256 gerada aqui, que assina exatamente como um autenticador.
import nodeAssert from "node:assert/strict";
import { conferirAssinatura, b64u, ORIGEM, RP_ID, type ChaveFixada } from "../../supabase/functions/pts-hml/custodia.ts";
import { aprovarSol, situacaoSol, corpoAprovacaoSol, APROV, type Dep } from "../../supabase/functions/pts-hml/pedido_sol.ts";
const eq = (a: unknown, b: unknown, m?: string) => (m === undefined ? nodeAssert.deepStrictEqual(a, b) : nodeAssert.deepStrictEqual(a, b, m));
const te = new TextEncoder();
const BS = (x: Uint8Array) => x as unknown as BufferSource;
const sha = async (b: Uint8Array) => new Uint8Array(await crypto.subtle.digest("SHA-256", BS(b)));
function der(raw: Uint8Array) {   // r||s (WebCrypto) → DER (o que o autenticador devolve)
  const int = (x: Uint8Array) => { let i = 0; while (i < x.length - 1 && x[i] === 0) i++; x = x.slice(i); return x[0] & 0x80 ? Uint8Array.of(0, ...x) : x; };
  const r = int(raw.slice(0, 32)), s = int(raw.slice(32));
  return Uint8Array.of(0x30, r.length + s.length + 4, 0x02, r.length, ...r, 0x02, s.length, ...s);
}
async function passkey() {
  const k = await crypto.subtle.generateKey({ name: "ECDSA", namedCurve: "P-256" }, true, ["sign", "verify"]);
  const spki = b64u.enc(new Uint8Array(await crypto.subtle.exportKey("spki", k.publicKey)));
  const credencial = b64u.enc(crypto.getRandomValues(new Uint8Array(16)));
  const chave: ChaveFixada = { v: 1, humano: "renato.couto", credencial, spki, alg: -7, rp: RP_ID, origem: ORIGEM, impressao: "x" };
  const assinar = async (corpo: string, flags = 0x05) => {
    const cliente = te.encode(JSON.stringify({ type: "webauthn.get", challenge: b64u.enc(await sha(te.encode(corpo))), origin: ORIGEM }));
    const aut = new Uint8Array(37); aut.set(await sha(te.encode(RP_ID)), 0); aut[32] = flags;
    const dados = new Uint8Array(aut.length + 32); dados.set(aut); dados.set(await sha(cliente), aut.length);
    const sig = new Uint8Array(await crypto.subtle.sign({ name: "ECDSA", hash: "SHA-256" }, k.privateKey, BS(dados)));
    return { credencial, autenticador: b64u.enc(aut), cliente: b64u.enc(cliente), assinatura: b64u.enc(der(sig)) };
  };
  return { chave, assinar };
}
const TAR = "TSK-20261218-7QK2MD", C1 = "1".repeat(40), C2 = "2".repeat(40), RAMO = "entrega/ord-20261218-abcd1234";
const AGORA = new Date("2026-12-18T16:00:00Z");
function cenario(evs: any[], github: string | null = C1, pk?: Awaited<ReturnType<typeof passkey>>) {
  const eventos = [...evs]; const gravadas: any[] = [];
  const api = async (op: string, p: any) => op === "tarefa" && p.tarefa === TAR && p.projetos.includes("sol")
    ? { tarefa: TAR, estado: "aguardando_aprovacao", executor: "dev1-claude", revisor: "revisor-auto", envelope: {}, eventos } : null;
  const dep: Dep = { api, segredoDoEmissor: async () => undefined, canonicoForma: () => "", hmac: async () => "", sha256: async () => "", canonico: () => "",
    validarEnvelope: () => true, regras: () => [], conferirSelo: async () => null, agora: () => AGORA,
    github: async (r) => (r === RAMO && github ? { commit: github } : null),
    conferirPasskey: async (corpo, a) => (pk ? await conferirAssinatura(pk.chave, corpo, a) : "chave do Renato não fixada"),
    gravarAprovacao: async (tarefa, texto, para) => { gravadas.push({ tarefa, texto, para });
      eventos.push({ seq: 90 + gravadas.length, tipo: "nota", por: "renato.couto", emissor: "solutions-estudio-operador", dados: { canal: "painel", texto, para } }); return { status: 201 }; } };
  return { dep, gravadas, eventos };
}
const ENT = { seq: 4, tipo: "nota", por: "dev1-claude", emissor: "dev1-claude", dados: { entrega: { ramo: RAMO, commit: C1, arquivos: ["index.html"], testes: { passou: true, total: 12 } } } };
const PAR = (commit = C1, resultado = "aprovado", emissor = "d3-hml") => ({ seq: 5, tipo: "nota", por: "desenvolvedor-3", emissor, dados: { parecer: { resultado, commit } } });
const EM = "2026-12-18T15:58:00.000Z";
const pedido = async (pk: any, o: Record<string, unknown> = {}, corpo?: string) => JSON.stringify({ commit: C1, em: EM,
  passkey: await pk.assinar(corpo ?? corpoAprovacaoSol({ tarefa: TAR, ramo: RAMO, commit: C1, em: EM })), ...o });

Deno.test("A01 aprovação válida: passkey real sobre tarefa+ramo+commit → 201, gravada no painel; a situação re-confere e cumpre as condições; publicação SEGUE bloqueada", async () => {
  const pk = await passkey(); const { dep, gravadas } = cenario([ENT, PAR()], C1, pk);
  const r = await aprovarSol(dep, "renato.couto", TAR, await pedido(pk));
  eq([r.status, (r.corpo as any).aprovada, (r.corpo as any).publicacao.pode], [201, true, false]);
  eq([gravadas.length, gravadas[0].para, gravadas[0].texto.startsWith(APROV + " ")], [1, "dev1-claude", true]);
  const s: any = (await situacaoSol(dep, TAR)).corpo;
  eq([s.aprovacao?.commit, s.aprovacao?.passkey_conferida, s.publicacao.condicoes_cumpridas, s.publicacao.pode, s.publicacao.bloqueada], [C1, true, true, false, true]);
});
Deno.test("A02 replay da mesma aprovação → 200 ja_aprovada, sem segunda gravação", async () => {
  const pk = await passkey(); const { dep, gravadas } = cenario([ENT, PAR()], C1, pk); const b = await pedido(pk);
  await aprovarSol(dep, "renato.couto", TAR, b); const r = await aprovarSol(dep, "renato.couto", TAR, b);
  eq([r.status, (r.corpo as any).ja_aprovada, gravadas.length], [200, true, 1]);
});
Deno.test("A03 NEGATIVOS de portão: outro humano, sem conferência de passkey, campos extras, commit curto, hora fora da janela", async () => {
  const pk = await passkey(); const { dep, gravadas } = cenario([ENT, PAR()], C1, pk);
  eq((await aprovarSol(dep, "joana", TAR, await pedido(pk))).status, 403);
  eq((await aprovarSol({ ...dep, conferirPasskey: undefined }, "renato.couto", TAR, await pedido(pk))).status, 503);
  eq((await aprovarSol(dep, "renato.couto", TAR, await pedido(pk, { publicar: true }))).status, 422);
  eq((await aprovarSol(dep, "renato.couto", TAR, await pedido(pk, { commit: "abc" }))).status, 422);
  for (const em of ["2026-12-18T15:40:00.000Z", "2026-12-18T16:20:00.000Z", "ontem"]) eq((await aprovarSol(dep, "renato.couto", TAR, await pedido(pk, { em }))).status, 422, em);
  eq(gravadas.length, 0);
});
Deno.test("A04 NEGATIVOS de conteúdo: commit ≠ entrega, GitHub divergente, sem parecer, parecer de outro commit/emissor ou reprovado → 409", async () => {
  const pk = await passkey();
  const casos: [any[], string | null, string, string][] = [
    [[ENT, PAR()], C1, C2, "commit"], [[ENT, PAR()], C2, C1, "GitHub"], [[ENT], C1, C1, "parecer"], [[ENT, PAR(C2)], C1, C1, "parecer"],
    [[ENT, PAR(C1, "aprovado", "dev1-claude")], C1, C1, "parecer"], [[ENT, PAR(C1, "reprovado")], C1, C1, "parecer"],
    [[ENT, PAR(C2)], C1, C2, "commit assinado ≠ entrega, mesmo com parecer desse outro commit"]];
  for (const [evs, gh, commit, nome] of casos) {
    const { dep, gravadas } = cenario(evs, gh, pk);
    const r = await aprovarSol(dep, "renato.couto", TAR, await pedido(pk, { commit }, corpoAprovacaoSol({ tarefa: TAR, ramo: RAMO, commit, em: EM })));
    eq([r.status, gravadas.length], [409, 0], nome);
  }
});
Deno.test("A05 passkey NEGATIVA: assinou outro commit, outra tarefa, outra chave, sem verificação do usuário, assinatura adulterada → 403", async () => {
  const pk = await passkey(), outra = await passkey();
  const { dep, gravadas } = cenario([ENT, PAR()], C1, pk);
  const corpos = [corpoAprovacaoSol({ tarefa: TAR, ramo: RAMO, commit: C2, em: EM }), corpoAprovacaoSol({ tarefa: "TSK-20261218-OUTRAA", ramo: RAMO, commit: C1, em: EM })];
  for (const c of corpos) eq((await aprovarSol(dep, "renato.couto", TAR, await pedido(pk, {}, c))).status, 403);
  eq((await aprovarSol(dep, "renato.couto", TAR, await pedido(outra))).status, 403);
  const semUV = await pk.assinar(corpoAprovacaoSol({ tarefa: TAR, ramo: RAMO, commit: C1, em: EM }), 0x01);
  eq((await aprovarSol(dep, "renato.couto", TAR, JSON.stringify({ commit: C1, em: EM, passkey: semUV }))).status, 403);
  const a = await pk.assinar(corpoAprovacaoSol({ tarefa: TAR, ramo: RAMO, commit: C1, em: EM })); a.assinatura = a.assinatura.slice(0, -4) + "AAAA";
  eq((await aprovarSol(dep, "renato.couto", TAR, JSON.stringify({ commit: C1, em: EM, passkey: a }))).status, 403);
  eq(gravadas.length, 0);
});
Deno.test("A06 a situação NÃO confia no que está gravado: nota adulterada (commit trocado), de outro ator ou de outro canal não vale", async () => {
  const pk = await passkey(); const { dep, eventos } = cenario([ENT, PAR()], C1, pk);
  await aprovarSol(dep, "renato.couto", TAR, await pedido(pk));
  const boa = eventos.at(-1); const x = JSON.parse(boa.dados.texto.slice(APROV.length + 1));
  const adulterada = { ...boa, dados: { ...boa.dados, texto: APROV + " " + JSON.stringify({ ...x, corpo: x.corpo.replace(C1, C2) }) } };
  for (const ev of [adulterada, { ...boa, por: "joana" }, { ...boa, dados: { ...boa.dados, canal: "mcp" } }]) {
    const { dep: d2 } = cenario([ENT, PAR(), ev], C1, pk);
    eq((await situacaoSol(d2, TAR)).corpo.aprovacao, null);
  }
  const { dep: d3 } = cenario([ENT, PAR(), boa], C1, await passkey());   // chave fixada trocada: a aprovação antiga deixa de valer
  eq((await situacaoSol(d3, TAR)).corpo.aprovacao, null);
});
