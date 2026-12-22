// D8 · validação da PARTE DO D8 na Joana RC2 do D1 (@a05bed8, ordem de 22/12): o encaixe sol-canal-joana.js da RC2 ganhou
// novaConversa(projeto, pessoa) — C-11 ("+ Nova" esquece as mensagens já entregues nesta página) e o item 5 (grava joana_nova:<pessoa>:<projeto>
// para o adaptador do D4 não reabrir a conversa encerrada). Mesmo laboratório do integrado; o encaixe vem do arquivo da RC2 (D8_ENCAIXE_ARQ).
// O "+ Nova" da página do D7 @ee266bf ainda não chama o encaixe: aqui a chamada é feita como o index.html da RC2 faz (projeto e id da sessão).
import { test, before, after } from "node:test";
import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import { writeFileSync } from "node:fs";
import { join } from "node:path";
import { montar } from "../lab-integrado.mjs";

if (process.env.D8_ENCAIXE !== "novo") throw new Error("rode com D8_ENCAIXE=novo e D8_ENCAIXE_ARQ=<sol-canal-joana.js da RC2>");
const espera = (ms) => new Promise((r) => setTimeout(r, ms));
const marca = () => Date.now().toString(36).toUpperCase() + Math.random().toString(36).slice(2, 5).toUpperCase();
const PNG = "iVBORw0KGgoAAAANSUhEUgAAAAIAAAACCAYAAABytg0kAAAAFklEQVR4nGP8z8Dwn4GBgYGJgYGBAQAh9gIDXb5NAQAAAABJRU5ErkJggg==";
const arq = (nome) => ({ name: nome, mimeType: "image/png", buffer: Buffer.from(PNG, "base64") });
const SHA = createHash("sha256").update(Buffer.from(PNG, "base64")).digest("hex");
let L; const evid = { encaixe: process.env.D8_ENCAIXE_ARQ || "(deste ramo)" };
before(async () => { L = await montar(); await L.ligarIntegral(false); });
after(async () => { await L?.fechar(); writeFileSync(join(process.env.SAIDA_BANCO, "..", "evidencias-rc2-encaixe.json"), JSON.stringify(evid, null, 2) + "\n"); });
async function aguardar(cond, ms = 10000, passo = 200) { const fim = Date.now() + ms; for (;;) { const v = await cond(); if (v) return v; if (Date.now() > fim) return v; await espera(passo); } }
const noServidor = (texto) => L.sql(`select e.seq::int, e.protocolo, coalesce((select array_agg(a.sha256) from estudio_joana.anexos a where a.protocolo = e.protocolo and a.seq_evento = e.seq), '{}') as anexos
  from estudio_joana.eventos e where e.autor = 'solicitante' and e.texto = $1 order by e.seq`, [texto]);
async function tocar(p, texto, arquivo) { if (arquivo) await p.setInputFiles("#fArquivo", arquivo); await p.evaluate(() => { E.ia = "joana"; }); await p.fill("#txt", texto); await p.click("#btEnv"); }
// só a parte do D8 (o encaixe): SolCanalJoana.novaConversa. O resto do "+ Nova" (index e adaptador da RC2) é do D1/D7 e fica fora daqui
// (ver ACEITE-RC2-D8.md, ressalva R-4). D8_NOVA_INDEX=1 imita também o index da RC2 (a05bed8 index.html 861-870), para o ensaio da R-4.
const nova = (p, projeto) => p.evaluate(([pj, idx]) => { const proj = pj ?? E.projeto.id, pessoa = sessao.user.id;
  if (idx) { localStorage.removeItem("sol_joana:joana_conversa:" + pessoa + ":" + proj); sessionStorage.setItem("sol_joana_aba:" + pessoa + ":" + proj, "nova"); }
  SolCanalJoana.novaConversa(proj, pessoa); return { proj, pessoa }; }, [projeto ?? null, process.env.D8_NOVA_INDEX === "1"]);
const guardado = (p) => p.evaluate(() => Object.fromEntries(Object.keys(localStorage).filter((k) => k.startsWith("sol_joana:")).map((k) => [k, localStorage.getItem(k)])));

test("R2-00 o arquivo servido é o encaixe da RC2 (tem novaConversa)", async () => {
  const pg = await L.pagina("ana"); assert.equal(await pg.p.evaluate(() => typeof SolCanalJoana.novaConversa), "function"); await pg.sair();
});

test("R2-01 C-11: sem o '+ Nova', o mesmo texto com o mesmo anexo é toque repetido (1 só); com o '+ Nova', vai de novo, com o anexo", async () => {
  const pg = await L.pagina("ana"), t = `Joana, mesmo texto e mesma imagem (R2-01, ${marca()}).`;
  await L.enviar(pg.p, t, { arquivo: arq("r2-01.png") }); assert.equal((await noServidor(t)).length, 1);
  await tocar(pg.p, t, arq("r2-01.png")); await espera(2500); assert.equal((await noServidor(t)).length, 1, "toque repetido virou outra mensagem");
  const levou = []; pg.p.on("request", (r) => { const b = r.postData() || ""; if (b.includes(t.slice(0, 30)) && b.includes(SHA)) levou.push(r.url()); });
  const q = await nova(pg.p); await tocar(pg.p, t, arq("r2-01.png"));
  const s = await aguardar(async () => { const x = await noServidor(t); return x.length === 2 ? x : null; }, 20000, 300);
  assert.equal(s?.length, 2, "depois do '+ Nova' a mensagem não foi enviada (C-11)"); assert.deepEqual(s[0].anexos, [SHA]);
  // o encaixe ENVIA o anexo de novo (o envio sai com os metadados e os bytes); no MESMO protocolo o D4 guarda a imagem uma vez só
  // (_gravar_anexos: on conflict (protocolo, sha256) do nothing) e ela fica ligada à 1ª mensagem. Em protocolo novo, a 2ª leva o anexo.
  assert.ok(levou.length >= 1, "o 2º envio saiu do aparelho sem o anexo");
  if (s[1].protocolo === s[0].protocolo) assert.deepEqual(s[1].anexos, [], "o D4 mudou: reveja a ressalva R-3"); else assert.deepEqual(s[1].anexos, [SHA], "mensagem sem o anexo");
  evid["R2-01-anexo"] = { mesmo_protocolo: s[1].protocolo === s[0].protocolo, anexos_por_mensagem: s.map((x) => x.anexos.length), segundo_envio_com_anexo: levou.length >= 1 };
  const g = await guardado(pg.p), k = `sol_joana:joana_nova:${q.pessoa}:${q.proj}`;
  assert.ok(g[k] && !Number.isNaN(Date.parse(JSON.parse(g[k]))), "item 5: joana_nova não gravado: " + JSON.stringify(g));
  evid["R2-01"] = { mensagens: s.map((x) => x.protocolo), chave_item5: k.replace(q.pessoa, "<pessoa>"), valor: JSON.parse(g[k]) }; await pg.sair();
});

test("R2-02 o '+ Nova' de OUTRO projeto não libera a repetição deste (continua 1 só)", async () => {
  const pg = await L.pagina("ana"), t = `Joana, não repetir por causa de outro projeto (R2-02, ${marca()}).`;
  await L.enviar(pg.p, t); await nova(pg.p, "00000000-0000-0000-0000-000000000000"); await tocar(pg.p, t); await espera(2500);
  assert.equal((await noServidor(t)).length, 1); await pg.sair();
});

test("R2-03 o '+ Nova' não mexe nos envios guardados (C-7): o que caiu sem rede continua guardado e chega uma vez quando a rede volta", async () => {
  const pg = await L.pagina("ana"); await L.enviar(pg.p, `Joana, abrindo (R2-03, ${marca()}).`);
  const t = `Joana, enviado sem rede antes do '+ Nova' (R2-03, ${marca()}).`;
  L.rede.fora(true); await pg.ctx.setOffline(true); await tocar(pg.p, t); await espera(1200);
  const antes = JSON.parse((await guardado(pg.p))["sol_joana:envios"] || "[]"); assert.equal(antes.filter((x) => x.texto === t).length, 1, "o envio não ficou guardado");
  await nova(pg.p);
  const depois = JSON.parse((await guardado(pg.p))["sol_joana:envios"] || "[]"); assert.deepEqual(depois.map((x) => x.chave), antes.map((x) => x.chave), "o '+ Nova' apagou envio guardado");
  L.rede.fora(false); await pg.ctx.setOffline(false); await pg.p.evaluate(() => window.dispatchEvent(new Event("online")));
  const s = await aguardar(async () => { const x = await noServidor(t); return x.length ? x : null; }, 30000, 500);
  await espera(2000); assert.equal((await noServidor(t)).length, 1, "o guardado não chegou, ou chegou duas vezes"); evid["R2-03"] = { chegou: s?.length ?? 0 }; await pg.sair();
});

test("R2-04 nada além de lembretes no aparelho: joana_nova guarda só a hora; nenhum byte de imagem nem token", async () => {
  const pg = await L.pagina("ana"); await nova(pg.p); const g = await guardado(pg.p);
  for (const [k, v] of Object.entries(g)) { assert.ok(!v.includes(PNG.slice(0, 40)), "bytes da imagem em " + k); assert.ok(!/eyJ[\w-]{10,}\.[\w-]{10,}/.test(v), "token em " + k); }
  evid["R2-04"] = Object.keys(g).map((k) => k.replace(/[0-9a-f-]{36}/g, "<id>")); await pg.sair();
});
