// D4 · a coordenação sobre a P-1, o ritmo (ligado) e o conjunto 2b9e43f do D1, com o D3 no piloto do despertar. Rodar: conjunto/rodar.sh
// Reais: o SQL do D1 e do D4, passkey no banco, coordenador, distribuidor. Simulados: agentes, D3, /fire e a passagem do tempo.
import test from "node:test"; import assert from "node:assert/strict"; import path from "node:path"; import { pathToFileURL } from "node:url";
import { novo as base, item, D, sha1, assinarPasskey, CHAVE_TESTE } from "../lab.mjs"; import { montarInterrupcao } from "../../cliente/interrupcao-cliente.mjs";
import { Ordens as K } from "../../../acionamento-d4/nucleo/pecas.mjs"; import { registroSimulado, agente } from "../../../acionamento-d4/laboratorio/lab.mjs";
const { conferirTodas } = await import(pathToFileURL(path.resolve("custodia/conferir.mjs")).href), J = JSON.stringify, espera = (ms) => new Promise((r) => setTimeout(r, ms));
const PARTES = +(process.env.D4_PARTES ?? 1), PARTE = +(process.env.D4_PARTE ?? 0), D1 = "dev1-claude"; let nc = 0;
const iso = (d) => d.toISOString().replace(/\.\d+Z$/, "Z"), textos = (r) => r.map((x) => x.reason?.message ?? J(x.value));
async function novo() {
  const registro = registroSimulado(); for (const a of registro) if ([D(1), D(3)].includes(a.id)) a.limites = { ...a.limites, teto_24h: 24 };   // o teto do HML desde 24/12
  const l = await base({ base: process.env.JC_BASE ?? "junto", registro });
  const controle = (o, classe) => { const t = new Date(), ord = { versao: "ORD/1", ordem_id: K.novoIdOrdem(t), emissor: "renato.couto", chave_id: "passkey", classe, tarefa: o.tarefa, referencia: o.codigo, texto: classe + " (teste)", emitida_em: iso(t), expira_em: iso(new Date(+t + 36e5)) };
    return J({ ord, assinatura: assinarPasskey(K.canonicoOrdem(ord)), conferida: true, origem: "painel", humano: "renato.couto" }); };
  return Object.assign(l, {
    async partida(its, x) { const c = await l.pronto(its, x); await l.rodar(); await l.janela(c.prp); const r = await l.rodar(); assert.equal(r.acionadas.length, its.length, J(r.esperando)); return c; },
    ult: async (c, n) => (await l.ordens(c.prp)).filter((o) => o.para === D(n)).at(-1), estado: (cod) => l.run(`select estado from pts_hml.ordens where ordem_id = '${cod}'`),
    async recebe(cod) { for (const f of ["recebida", "execucao"]) assert.equal((await l.fase(cod, D1, "sessão de teste", f)).status, 201); },
    fim: (cod) => l.fase(cod, D1, `Pronto.\nENTREGA: repo=rf-sistemas/solutions-estudio ramo=entrega/${cod.toLowerCase()} commit=${sha1(cod)}`),
    async d1(c) { const o = await l.ult(c, 1); await l.recebe(o.codigo); assert.equal((await l.fim(o.codigo)).status, 201); return o; },
    async d3(c, v) { const o = await l.ult(c, 3); assert.equal((await l.direto(o.codigo, "auditando", "recebida")).status, 201); await l.parecer(v); return o; },
    controle: (o, classe) => l.rpc("pts_central", "emitir", JSON.parse(controle(o, classe))),
    /** o cancelamento da Central parado no meio: a tarefa já presa (a FK da ordem de controle), a ordem ainda não */
    cancelaDevagar: (o, seg) => l.run(`begin; select 1 from pts_hml.tarefas where id = '${o.tarefa}' for key share; select pg_sleep(${seg}); select public.pts_central('emitir', $z$${controle(o, "cancelar")}$z$::jsonb); commit`),
    async custodia() { const d = await l.rpc("pts_custodia", "listar", { emissor: "d3-hml" }); return conferirTodas({ ...CHAVE_TESTE, desde: null }, d.decisoes, null, d); } });
}
const caso = (nome, f) => nc++ % PARTES === PARTE && test(nome, async (t) => { const l = await novo(); t.after(() => l.rot.fechar()); await f(l); });

caso("JC-01 ciclo inteiro com o ritmo ligado: D1 entrega, D3 pede correção, D1 corrige, D3 aprova; cada ordem sai na rodada seguinte, sem esperar 10 ou 30 min", async (l) => {
  const c = await l.partida([item(1)]), passo = async (n) => { const r = await l.rodar(); assert.deepEqual(r.acionadas.map((x) => x.para), [D(n)], J([r.esperando, r.motivos])); };
  await l.d1(c); await passo(3); await l.d3(c, "CORRIGIR"); await passo(1); await l.d1(c); await passo(3); await l.d3(c, "APROVADO"); const r = await l.rodar(); assert.equal(r.emitidas.length, 0); assert.match((await l.avisos(c.prot)).at(-1), /O D3 aprovou .*Falta a sua decisão/);
  assert.equal((await l.ordens(c.prp)).length, 4); assert.equal(await l.conta("pts_hml.acionamentos_central"), 4, "um acionamento por ordem"); const k = await l.custodia(); assert.equal(k.integra, true, J(k.linhas)); });
caso("JC-02 P-1 na coordenação: sem recebimento a entrega é recusada, nada é auditado, e recebendo ela entra", async (l) => {
  const c = await l.partida([item(1)]), o = await l.ult(c, 1); await assert.rejects(l.fim(o.codigo), /P-1.*recebimento/); assert.equal((await l.rodar()).emitidas.length, 0); await l.d1(c); assert.deepEqual((await l.rodar()).acionadas.map((x) => x.para), [D(3)]); });
caso("JC-03 CX-2: cancelamento da Central e entrega do D1 no mesmo instante: sem deadlock; o agente recebe 'pare'", async (l) => {
  const c = await l.partida([item(1)]), o = await l.ult(c, 1); await l.recebe(o.codigo); const r = textos(await Promise.allSettled([l.cancelaDevagar(o, 1), espera(400).then(() => l.fim(o.codigo))])); assert.match(r[0], /201/); assert.equal(r[1], "ordem cancelada: pare"); assert.equal(await l.estado(o.codigo), "cancelada"); });
caso("JC-04 CX-2: o mesmo com D6, pelo acionamento do D4", async (l) => {
  const c = await l.partida([item(6)]), o = await l.ult(c, 6), a = agente(l, l.rot.recebidos.at(-1)); assert.equal((await a.receber()).status, 201); const r = textos(await Promise.allSettled([l.cancelaDevagar(o, 1), espera(400).then(() => a.concluir("Feito.\n" + a.entrega()))])); assert.match(r[0], /201/); assert.match(r[1], /410.*pare|cancelada: pare/); assert.equal(await l.estado(o.codigo), "cancelada"); });
caso("JC-05 interromper pela tela e concluir juntos, 6 vezes, D1 e D6: um só vence e ninguém recebe erro técnico", async (l) => {
  for (let i = 0; i < 6; i++) { const n = i % 2 ? 6 : 1, m = await novo(); try { const c = await m.partida([item(n)]), o = await m.ult(c, n); let fim; if (n === 6) { const a = agente(m, m.rot.recebidos.at(-1)); await a.receber(); fim = () => a.concluir("Feito.\n" + a.entrega()); } else { await m.recebe(o.codigo); fim = () => m.fim(o.codigo); }
    const { proposta, ordem } = montarInterrupcao({ proposta: (await m.http("GET", `/${c.prot}/ordens`)).propostas[0], ordem: o.codigo, motivo: "o pedido mudou" }), env = { proposta, ordem, assinatura: assinarPasskey(K.canonicoOrdem(ordem)) };
    const r = textos(await Promise.allSettled([espera(i * 15).then(() => m.http("POST", `/${c.prot}/ordens/interromper`, env)), espera((5 - i) * 15).then(fim)])), e = await m.estado(o.codigo); assert.doesNotMatch(J(r), /deadlock/); assert.ok(["concluida", "cancelada"].includes(e), e); assert.match(r[0], e === "cancelada" ? /"status":201/ : /terminou antes da interrupção/); assert.match(r[1], e === "cancelada" ? /pare|já encerrada \(cancelada\)/ : /"status":201/); } finally { await m.rot.fechar(); } } });
caso("JC-06 A-1: ordem do D1 que vence em execução: a entrega é recusada, o ciclo do D1 a impede uma vez, a conversa avisa, nada é reemitido e a proposta segue parada até decisão", async (l) => {
  const c = await l.partida([item(1)]), o = await l.ult(c, 1); await l.recebe(o.codigo); await l.run(`set session_replication_role = replica; update pts_hml.ordens set expira_em = now() - interval '11 min' where ordem_id = '${o.codigo}'`); await assert.rejects(l.fim(o.codigo), /P-1.*venceu/);
  assert.equal(await l.run("select pts_hml.d1_vencida_ciclo()"), "1"); assert.equal(await l.run("select pts_hml.d1_vencida_ciclo()"), "0"); const r = await l.rodar(); assert.equal(r.emitidas.length, 0); assert.match(J(r.motivos), /impedida/); assert.match((await l.avisos(c.prot)).at(-1), /parou com D1 e precisa de decisão/); assert.equal((await l.ordens(c.prp)).length, 1); });
caso("JC-07 CX-4: auditoria parada: o ciclo do D3 a impede, a conversa avisa uma vez, e reabrir assinado leva ao parecer", async (l) => {
  const c = await l.partida([item(1)]); await l.d1(c); await l.rodar(); const a = await l.ult(c, 3); await l.direto(a.codigo, "auditando", "recebida"); await l.passar(50); assert.equal(await l.run("select pts_hml.d3_parada_ciclo()"), "1"); await l.rodar(); await l.rodar();
  const av = (await l.avisos(c.prot)).filter((t) => /A auditoria de "Ajustar o botão Consultar" parou com D3 e precisa de decisão/.test(t)); assert.equal(av.length, 1); assert.equal((await l.controle(a, "reabrir")).status, 201); await l.passar(31); const r = await l.rodar(); assert.deepEqual(r.acionadas.map((x) => x.codigo), [a.codigo], J(r.esperando)); await l.d3(c, "APROVADO"); await l.rodar(); assert.match((await l.avisos(c.prot)).at(-1), /O D3 aprovou/); });
caso("JC-08 CX-3: com menos validade do que o despertar do D3 exige, a auditoria não sai para ficar parada; com o complemento assinado, sai e aciona", async (l) => {
  const c = await l.partida([item(1)]); await l.d1(c); await l.run("set session_replication_role = replica; update pts_hml.d4_co_propostas set autorizada_ate = now() + interval '45 min'"); let r = await l.rodar(); assert.equal(r.emitidas.length, 0, J(r.emitidas)); assert.match(J(r.motivos), /precisa de pelo menos 65 min/);
  assert.equal((await l.complementar(c.prot, { ordens: 1, custo_brl: 0, horas: 8 })).status, 201); r = await l.rodar(); assert.deepEqual(r.acionadas.map((x) => x.para), [D(3)], J([r.motivos, r.esperando])); });
caso("JC-09 dois itens entregues juntos: o D3 audita um de cada vez, a segunda auditoria sai logo depois do primeiro parecer e as duas não se seguram", async (l) => {
  const c = await l.partida([item(6), item(1, "Guardar a cor nova no cadastro")]); await l.entrega(); await l.d1(c); let r = await l.rodar(); assert.equal(r.acionadas.length, 1); assert.match(J(r.motivos), /ocupado: D3/); await l.d3(c, "APROVADO"); r = await l.rodar(); assert.deepEqual(r.acionadas.map((x) => x.para), [D(3)], J([r.motivos, r.esperando])); await l.d3(c, "APROVADO"); await l.rodar(); assert.equal((await l.avisos(c.prot)).join("\n").match(/O D3 aprovou/g).length, 2); });
caso("JC-10 A-3b ligado (decisão pendente do Renato): ordem impedida do D1 só volta com reabertura assinada, e a coordenação segue dali", async (l) => {
  await l.run("update pts_hml.config set valor = 'true' where chave = 'd1_impedida_exige_reabertura'"); const c = await l.partida([item(1)]), o = await l.ult(c, 1); await l.recebe(o.codigo); await l.fase(o.codigo, D1, "falta acesso", "impedimento"); await assert.rejects(l.fase(o.codigo, D1, "de novo", "recebida"), /A-3/);
  assert.equal((await l.controle(o, "reabrir")).status, 201); await l.passar(11); assert.deepEqual((await l.rodar()).acionadas.map((x) => x.codigo), [o.codigo]); await l.d1(c); await l.passar(31); assert.deepEqual((await l.rodar()).acionadas.map((x) => x.para), [D(3)]); });
