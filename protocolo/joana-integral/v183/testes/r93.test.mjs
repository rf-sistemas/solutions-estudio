// r9.3 (TSK-20261225-WR6XAD; ordem da Joana de 26/12, nota 52 do Maestro): falsa dúvida do piloto e IMG-01, na função. Ponta a ponta, com o banco: imagem.test.mjs (IM)
import { test } from "node:test"; import assert from "node:assert/strict";
import { comando, leitura } from "../funcao/intencao.mjs"; import { marcarContexto, embrulharModelo, carregarImagens, anunciaImagem, pedeImagemNova } from "../funcao/imagens.mjs"; import { montarPedido } from "../funcao/nucleo.mjs"; import * as F from "./frases-r93.mjs";
test("R93-01 a frase do piloto e as restrições que só limitam o trabalho são comando direto; veto, condição, data e fala do envio na mesma mensagem continuam segurando", () => {
  for (const t of F.SAI) { assert.equal(comando(t), true, t); assert.equal(leitura(t, { pendentes: [] }), "nenhum", t); } for (const t of F.SEGURA) assert.equal(comando(t), false, t);
});
test("R93-02 a marca das imagens não entra no texto do titular; na chamada ao modelo, imagens e notas chegam na mensagem certa", async () => {
  const ctx = { ligada: true, conversa: [{ seq: 1, autor: "solicitante", tipo: "pedido", texto: "antes" }, { seq: 2, autor: "solicitante", tipo: "mensagem_solicitante", texto: F.PILOTO }], memoria: [], tarefas: [] }, carga = { partes: [{ type: "input_image", image_url: "data:x" }], notas: ["nota"] };
  const c = marcarContexto(ctx, 2, carga); assert.deepEqual(c.conversa.map((h) => h.texto), ["antes", F.PILOTO]); const p = montarPedido(c); let v; for await (const _ of embrulharModelo(async function* (x) { v = x; }, 2, carga)(p)); 
  const u = v.input.filter((i) => Array.isArray(i.content)); assert.equal(u.length, 1); assert.equal(u[0].content[0].text, F.PILOTO); assert.equal(u[0].content.at(-1).type, "input_image"); assert.match(u[0].content[1].text, /nota/); assert.ok(!JSON.stringify(v.input).includes("⟦"));
});
test("R93-03 \"nova tela\" é produto; \"segue o print\" anuncia imagem; a nota ao modelo continua pela regra antiga", () => {
  for (const t of F.TELA_PRODUTO) { assert.equal(anunciaImagem(t), false, t); assert.equal(pedeImagemNova(t), true, t); } for (const t of F.ANUNCIA) assert.equal(anunciaImagem(t), true, t); assert.equal(anunciaImagem(F.PILOTO), false);
});
test("R93-04 cada anexo sai com mensagem, hash e se foi visto; sem acesso ou sem ciência, nenhum foi visto", async () => {
  const a = { sha256: "ab", nome: "a.png", tipo: "image/png", tamanho: 1 }, carga = (r) => carregarImagens({ protocolo: "p", seq: 5 }, { agora: () => 0, segredo: "x", rpc: async () => ({ status: 200, texto: "", max: 4, bytes_max: 9, ...r }), baixar: async () => null });
  for (const r of [{ acesso: false, ciencia: true }, { acesso: true, ciencia: false }, { acesso: true, ciencia: true }]) assert.deepEqual((await carga({ ...r, anexos: [a], anteriores: [{ ...a, seq: 3 }] })).anexos.map((x) => [x.seq, x.sha256, x.vista]), [[5, "ab", false], [3, "ab", false]]);
});
