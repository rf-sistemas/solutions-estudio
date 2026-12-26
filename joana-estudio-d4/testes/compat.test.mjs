// D4 · Demanda nº 20 · complemento de compatibilidade — a entrega fec52f9 contra as versões NOVAS dos outros agentes, usando o
// código DELES sem cópia no repositório (lido do commit com `git show` para um diretório temporário, só leitura):
//   D8 d65ff96 · estudio-integrado/cliente-estudio.js  (fila de saída real da interface integrada)
//   D6 1922bd5 · aprovacao-visual/captura/captura-core.js (montarPedido real: imagem, recorte, marcação e áudio)
// e o banco REAL do laboratório (rota → public.estudio_joana). Sem rede, sem Motor, dados fictícios.
import test from "node:test";
import assert from "node:assert/strict";
import { execSync } from "node:child_process";
import { mkdtempSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { createRequire } from "node:module";
import { createHash } from "node:crypto";
import { banco, ANA, CHAVE_TESTE } from "./apoio/banco.mjs";
import { criarCliente } from "../nucleo/cliente-estudio.mjs";
import { rotaEstudioJoana } from "../rota/estudio-joana.ts";
import { criarConferenciaCadastro } from "../rota/conferir-cadastro.ts";
import { criarCanalJoanaD4, dePedidoCapturaD6 } from "../adaptador/canal-joana-d4.mjs";

const RAIZ = new URL("../../", import.meta.url).pathname;
const tem = (c) => { try { execSync(`git -C ${RAIZ} cat-file -e ${c}`, { stdio: "ignore" }); return true; } catch { return false; } };
const pasta = mkdtempSync(join(tmpdir(), "d4-compat-"));
const carregar = (c, arq) => { const f = join(pasta, c + "-" + arq.split("/").pop().replace(/\.js$/, ".cjs")); writeFileSync(f, execSync(`git -C ${RAIZ} show ${c}:${arq}`)); return createRequire(import.meta.url)(f); };
const falta = !tem("d65ff96") || !tem("1922bd5") ? "commits d65ff96/1922bd5 ausentes (git fetch dos ramos do D8 e do D6)" : false;

const PNG = Buffer.concat([Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]), Buffer.from("print ficticio do sistema")]);
const PNG2 = Buffer.concat([Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]), Buffer.from("recorte marcado ficticio")]);
const WEBM = Buffer.concat([Buffer.from([0x1a, 0x45, 0xdf, 0xa3]), Buffer.from("voz ficticia do pedido")]);
const du = (tipo, b) => `data:${tipo};base64,${b.toString("base64")}`;
const sha = (x) => createHash("sha256").update(x).digest("hex");

function montarAna(b) {
  const armazem = new Map();
  const storage = { gravar: async (c, x) => void armazem.set(c, Uint8Array.from(x)), info: async (c) => (armazem.has(c) ? { tamanho: armazem.get(c).length } : null), ler: async (c) => armazem.get(c) };
  let offline = false;
  const chamar = async (m, cam, corpo) => { if (offline) throw new Error("sem internet"); const r = await rotaEstudioJoana(m, cam, corpo === undefined ? null : JSON.stringify(corpo), { id: ANA, nome: "Ana Fictícia" }, b.rpcAsync, storage, criarConferenciaCadastro(b.rpcAsync, CHAVE_TESTE)); return { status: r.status, j: r.corpo }; };
  const mem = new Map(); const guarda = { ler: (k) => (mem.has(k) ? JSON.parse(mem.get(k)) : null), pôr: (k, v) => (v === null ? mem.delete(k) : mem.set(k, JSON.stringify(v))) };
  guarda.pôr("joana_nova:ana:teste", "2026-01-01T00:00:00.000Z");   // V-2: estes testes abrem um pedido NOVO ("+ Nova"); sem isso, o aparelho vazio continuaria a conversa que a Ana já tem no servidor
  const aparelho = new Map();   // o IndexedDB do D8 (conteúdo dos anexos por SHA-256)
  const canal = criarCanalJoanaD4({ cliente: criarCliente({ chamar, guarda, aleatorio: (n) => new Uint8Array(n).map(() => Math.floor(Math.random() * 256)) }), guarda, lerAnexo: async (h) => aparelho.get(h) || null });
  return { canal, armazem, aparelho, cair: (v) => (offline = v) };
}

test("X01 [D8 d65ff96] a fila de saída REAL do D8 entrega 'conversar' ao canal do D4: queda + recarga + reenvio = 1 pedido; print vira anexo conferido", { skip: falta }, async () => {
  const { criarCliente: criarFilaD8 } = carregar("d65ff96", "estudio-integrado/cliente-estudio.js");
  const b = banco(), ana = montarAna(b);
  const ls = new Map(); const armazenamento = { getItem: (k) => (ls.has(k) ? ls.get(k) : null), setItem: (k, v) => ls.set(k, String(v)), removeItem: (k) => ls.delete(k) };
  // o servidor do D8 chama o adaptador do D4 para a ação "conversar" (no lugar do simJoana); erro offline volta como offline
  const servidor = { aplicar: async (u, chave, acao, args) => {
    if (acao !== "conversar") throw new Error("fora do canal Joana");
    try { return await ana.canal.enviar({ projeto: args.projeto, pessoa: u, texto: args.texto, anexos: args.anexos || [], chave }); }
    catch (e) { if (e.offline) throw Object.assign(new Error("offline"), { offline: true }); throw e; } } };
  const fila = () => criarFilaD8({ servidor, armazenamento });
  const shaPrint = sha(PNG); ana.aparelho.set(shaPrint, PNG.toString("base64"));
  const meta = { sha256: shaPrint, nome: "print.png", tipo: "image/png", tamanho: PNG.length, print: true };   // a forma de Anexos.guardar do D8
  ana.cair(true);
  const r0 = await fila().enviar("ana", "conversar", { projeto: "teste", texto: "O botão Salvar some na tela de agenda (fictício).", anexos: [meta] });
  assert.equal(fila().fila("ana").length, 1);                                         // ficou na fila do aparelho
  ana.cair(false);
  const r1 = await fila().esvaziar("ana");                                             // "recarregou a página": outra instância, mesma fila
  assert.equal(r1.parado, "vazia"); assert.equal(fila().fila("ana").length, 0);
  const resp = fila().respostas("ana").at(-1).resposta; assert.match(resp.protocolo, /^DEM-\d{8}-[0-9A-Z]{8}$/);
  await fila().enviar("ana", "conversar", { projeto: "teste", texto: "Acontece também no tablet.", anexos: [] });
  const c = b.rpc("conversa", { protocolo: resp.protocolo, solicitante: ANA });
  assert.deepEqual(c.eventos.map((e) => e.tipo), ["pedido", "mensagem_solicitante"]);
  assert.equal(c.eventos[0].anexos[0].sha256, shaPrint); assert.equal(ana.armazem.size, 1);
  assert.equal(Number(b.run(`select count(*) from public.demandas where descricao like 'O botão Salvar some%'`)), 1);
  assert.ok(r0.chave);
});

test("X02 [D6 1922bd5] pedido REAL da captura (print, recorte marcado e áudio) chega à Joana: imagem marcada com a original, áudio guardado", { skip: falta }, async () => {
  const K = carregar("1922bd5", "aprovacao-visual/captura/captura-core.js");
  const b = banco(), ana = montarAna(b);
  const img = du("image/png", PNG), rec = du("image/png", PNG2), voz = du("audio/webm", WEBM);
  const p = K.montarPedido({ autor: "ana", texto: "Mudar a cor do botão marcado", confirmado: { projeto: "TESTE", versao: "v1" },
    // v5 · INT-1: desde a etapa 6 o `hash` do D6 é o SHA-256 dos BYTES (o critério do texto do data URL era o da 1922bd5 e foi aposentado)
    anexos: [{ tipo: "print", nome: "Tela", dados: img, hash: "sha256:" + sha(PNG) },
             { tipo: "regiao", nome: "Recorte", dados: rec, hash: "sha256:" + sha(PNG2), origem: { hash_original: "sha256:" + "a".repeat(64), regiao: { x: 1, y: 1, l: 10, a: 10 } } },
             { tipo: "audio", nome: "Áudio", dados: voz, hash: "sha256:" + sha(WEBM), duracao: 4.2 }] });
  assert.equal(p.formato, "sol.captura/1");
  const x = dePedidoCapturaD6(p);
  assert.deepEqual(x.anexos.map((a) => a.origem), ["anexo", "imagem_marcada", "audio"]); assert.equal(x.anexos[1].hash_original, "a".repeat(64));
  assert.equal(x.anexos[2].duracao_s, 5); assert.equal(x.anexos[2].transcricao, undefined);   // sem transcrição: nada é inventado
  const r = await ana.canal.enviar({ projeto: "teste", pessoa: "ana", texto: "", d6: { pedido: p }, chave: "captura-0001" });
  const j = b.rpc("conversa", { protocolo: r.protocolo, leitor: "joana" });
  const ax = j.eventos[0].anexos; assert.equal(ax.length, 3);
  assert.ok(ax.some((a) => a.origem === "imagem_marcada" && a.hash_original === "a".repeat(64) && a.sha256 === sha(PNG2)));
  assert.ok(ax.some((a) => a.origem === "audio" && a.tipo === "audio/webm" && a.duracao_s === 5));
  assert.match(j.eventos[0].texto, /Mudar a cor do botão marcado \[projeto TESTE, versão v1\]/);
  assert.equal(ana.armazem.size, 3);
  assert.equal(b.rpc("anexo", { protocolo: r.protocolo, sha256: sha(WEBM), leitor: "joana" }).caminho, "teste/" + ANA + "/" + sha(WEBM));
  assert.throws(() => dePedidoCapturaD6({ anexos: [{ tipo: "print", dados: "ref:E1" }] }), /sem conteúdo/);
});
