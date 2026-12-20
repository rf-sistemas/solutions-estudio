#!/usr/bin/env node
/* Simulação de 10 funcionários simultâneos em 10 projetos distintos (Demanda nº 20, 2ª missão, D8).
 * Roda em Node, sem navegador, sobre o MESMO servidor simulado e o MESMO cliente (fila de saída) da tela.
 * Em cada semente a ordem das pessoas é embaralhada, as chamadas correm ao mesmo tempo (Promise.all),
 * 3 pessoas perdem a internet, algumas "recarregam" (cliente novo sobre o mesmo armazenamento do aparelho),
 * algumas reenviam a mesma ação e uma cai entre a resposta do servidor e a limpeza da fila.
 * Uso: node bin/simular-10.mjs [sementes=100]
 * Tudo fictício: nenhuma rede, banco, credencial ou despesa.
 */
import { createRequire } from "node:module";
const require = createRequire(import.meta.url);
const { criarServidor } = require("../servidor-simulado.js");
const { criarCliente } = require("../cliente-estudio.js");
const D = require("../dados-10.js");

const rngDe = (semente) => { let x = (semente * 2654435761) >>> 0 || 1; return () => ((x ^= x << 13, x ^= x >>> 17, x ^= x << 5) >>> 0) / 4294967296; };
const embaralhar = (l, r) => { const a = [...l]; for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(r() * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; } return a; };
const aparelho = () => { const m = new Map(); return { getItem: (k) => m.get(k) ?? null, setItem: (k, v) => m.set(k, String(v)), removeItem: (k) => m.delete(k) }; };

export async function simular(semente) {
  const r = rngDe(semente);
  const srv = criarServidor();
  const pessoas = D.SEMENTE.permissoes.filter((p) => p.usuario.startsWith("func")).map((p) => ({ u: p.usuario, projeto: p.projeto }));
  let n = 0; const chave = () => "s" + semente + "k" + (++n).toString(36).padStart(6, "0");
  const ap = {}, rede = {}, cli = {};
  const novoCliente = (u) => (cli[u] = criarCliente({ servidor: srv, armazenamento: ap[u], online: () => rede[u], gerarChave: chave }));
  for (const { u } of pessoas) { ap[u] = aparelho(); rede[u] = true; novoCliente(u); }
  ap.renato = aparelho(); rede.renato = true; novoCliente("renato");
  const notas = [];
  const execSimult = async () => (await srv.auditoria()).execucaoSimultanea;
  let maxExec = 0;

  await Promise.all(["renato", ...embaralhar(pessoas.map((p) => p.u), r)].map((u) => srv.entrar(u)));

  // 1. três pessoas sem internet; todas escrevem para a Joana ao mesmo tempo
  const caidas = embaralhar(pessoas, r).slice(0, 3).map((p) => p.u);
  caidas.forEach((u) => (rede[u] = false));
  await Promise.all(embaralhar(pessoas, r).map(({ u, projeto }) => cli[u].enviar(u, "conversar", { projeto, texto: `Preciso de um relatório do ${projeto}. Deve mostrar o total do mês; não mostra registros cancelados.`, anexos: [] })));
  for (const u of caidas) if (cli[u].fila(u).length !== 1) throw new Error(`${u}: mensagem sem internet não ficou na fila`);

  // 2. as caídas recarregam (cliente novo sobre o mesmo aparelho) e a internet volta
  caidas.forEach((u) => { novoCliente(u); rede[u] = true; });
  await Promise.all(caidas.map((u) => cli[u].esvaziar(u)));
  await srv.simular("joana");

  // 3. cada pessoa transforma a proposta em demanda; algumas reenviam; uma "cai" entre a resposta e a limpeza da fila
  const reenviam = new Set(embaralhar(pessoas, r).slice(0, 4).map((p) => p.u));
  const quedaNoMeio = embaralhar(pessoas, r)[0].u;
  await Promise.all(embaralhar(pessoas, r).map(async ({ u, projeto }) => {
    const v = await srv.ler(u);
    const j = [...v.conversas].reverse().find((c) => c.de === "joana" && c.sugestao);
    if (!j) throw new Error(`${u}: sem proposta da Joana`);
    const args = { projeto, pedido_id: "ped-" + (u + "j" + j.id).toLowerCase().replace(/[^a-z0-9]/g, ""), ...j.sugestao, prioridade: "media", anexos: [] };
    if (u === quedaNoMeio) {
      const item = cli[u].enfileirar(u, "criarEEnviar", args);
      await srv.aplicar(u, item.chave, item.acao, item.args);   // o servidor executou, mas a página caiu antes de limpar a fila
      novoCliente(u); await cli[u].esvaziar(u);                   // recarga: reenvia a MESMA chave
      const resp = cli[u].respostas(u).at(-1).resposta; if (!resp.repetida) throw new Error("reenvio da mesma chave não foi reconhecido");
    } else await cli[u].enviar(u, "criarEEnviar", args);
    if (reenviam.has(u)) await cli[u].enviar(u, "criarEEnviar", args);   // clicou de novo: outra chave, mesmo pedido_id
  }));
  await srv.simular("joana"); await srv.simular("joana");

  // 4. Renato emite as 10 ordens (dev-b nos projetos dele)
  const vr = await srv.ler("renato");
  const agentes = vr.agentes;
  for (const t of vr.trabalhos.filter((x) => x.estado === "pronta_para_ordem")) {
    const ag = agentes.find((a) => a.id === "dev-b" && a.projetos.includes(t.projeto)) ? "dev-b" : "dev1-claude";
    await cli.renato.enviar("renato", "emitirOrdem", { id: t.id, agente: ag, acionamentos: 2, assinatura: "passkey-ok" });
  }
  const rodarAgentes = async (alvo) => {
    for (let i = 0; i < 60; i++) {
      const v = await srv.ler("renato"); if (v.trabalhos.every(alvo)) return;
      await srv.simular(r() < 0.5 ? "agentes" : "d3"); maxExec = Math.max(maxExec, await execSimult());
    }
    throw new Error("agentes não concluíram");
  };
  await rodarAgentes((t) => t.estado === "aguardando_teste");

  // 5. cada pessoa testa o próprio projeto; uma reprova (o teste reprovado já abre a correção) e vai para o ciclo 2
  const reprova = embaralhar(pessoas, r)[0].u;
  await Promise.all(embaralhar(pessoas, r).map(async ({ u }) => {
    const t = (await srv.ler(u)).trabalhos[0]; const e = t.entregas.at(-1);
    await cli[u].enviar(u, "registrarTeste", { id: t.id, commit: e.commit, itens: t.criterios.map((c, i) => ({ criterio: c, ok: !(u === reprova && i === 0), obs: "" })) });
  }));
  const tc = (await srv.ler(reprova)).trabalhos[0];
  await cli.renato.enviar("renato", "prepararNovoCiclo", { id: tc.id });
  await cli.renato.enviar("renato", "emitirOrdem", { id: tc.id, agente: "dev1-claude", acionamentos: 1, assinatura: "passkey-ok" });
  await rodarAgentes((t) => t.estado === "testada" || t.estado === "aguardando_teste");
  { const t = (await srv.ler(reprova)).trabalhos[0]; const e = t.entregas.at(-1);
    await cli[reprova].enviar(reprova, "registrarTeste", { id: t.id, commit: e.commit, itens: t.criterios.map((c) => ({ criterio: c, ok: true, obs: "" })) }); }

  // 6. Renato aprova os 10 commits testados
  for (const t of (await srv.ler("renato")).trabalhos.filter((x) => x.estado === "testada")) {
    await cli.renato.enviar("renato", "aprovar", { id: t.id, commit: t.entregas.at(-1).commit, assinatura: "passkey-ok" });
  }

  // 7. verificação
  const a = await srv.auditoria();
  const filasPendentes = Object.keys(cli).reduce((s, u) => s + cli[u].fila(u).length, 0);
  const recusas = Object.keys(cli).flatMap((u) => cli[u].respostas(u).filter((x) => x.resposta.ok === false).map((x) => u + ":" + x.acao + ":" + x.resposta.motivo));
  const visoesOk = (await Promise.all(pessoas.map(async ({ u, projeto }) => { const v = await srv.ler(u); return v.projetos.length === 1 && v.projetos[0].id === projeto && v.trabalhos.every((t) => t.projeto === projeto) && v.conversas.every((c) => c.projeto === projeto); }))).every(Boolean);
  const res = { semente, aprovadas: a.aprovadas, trabalhos: a.trabalhos, duplicados: a.duplicados, cruzados: a.cruzados, mensagensCruzadas: a.mensagensCruzadas,
    agentesComDuasOrdensExecutando: maxExec, cadeia: a.cadeia.ok, filasPendentes, recusas, visoesIsoladas: visoesOk, publicadas: a.publicadas, caidas, reenviam: [...reenviam], quedaNoMeio, reprova, notas };
  res.ok = res.aprovadas === 10 && res.trabalhos === 10 && !res.duplicados && !res.cruzados && !res.mensagensCruzadas && maxExec === 0 && res.cadeia && !filasPendentes && !recusas.length && visoesOk && res.publicadas === 0;
  return res;
}

if (import.meta.url === `file://${process.argv[1]}`) {
  const N = Number(process.argv[2] || 100); const t0 = Date.now(); let falhas = 0;
  for (let s = 1; s <= N; s++) {
    let r; try { r = await simular(s); } catch (e) { r = { semente: s, ok: false, erro: e.message }; }
    if (!r.ok) { falhas++; console.log("FALHOU", JSON.stringify(r)); }
    else if (s === 1) console.log("semente 1:", JSON.stringify({ ...r, notas: undefined }));
  }
  console.log(`${N - falhas}/${N} sementes ok · 10 pessoas em 10 projetos, ao mesmo tempo, com quedas, recargas e reenvios · ${((Date.now() - t0) / 1000).toFixed(1)} s`);
  process.exit(falhas ? 1 : 0);
}
