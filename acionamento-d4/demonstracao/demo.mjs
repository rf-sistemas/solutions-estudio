// D4 · SOL20-BOTAO-01 — demonstração: roda o acionamento de verdade no laboratório e grava cada passo em demonstracao/gravacao.json.
import fs from "node:fs"; import { execSync } from "node:child_process"; import assert from "node:assert/strict";
import { montar, rotinas, agente, janelaAgora } from "../laboratorio/lab.mjs"; import { rodada } from "../nucleo/despachante.mjs"; import { registroReal } from "../nucleo/pecas.mjs";
const D = (n) => "desenvolvedor-" + n, T = (n) => "TSK-20261222-DEMO0" + n, nome = (id) => id.replace("desenvolvedor-", "D"), passos = [];
const cria = async (db, o) => { execSync(`${process.env.D4_PSQL} -q -c "create database ${db} template acbase"`); const l = await montar(db, { tarefas: [1, 2, 3, 4, 5].map(T), ...o }); const r = await rotinas(); return Object.assign(l, { rot: r, rodar: () => rodada({ rpc: l.rpc, assinar: l.assinar, disparar: r.disparar }, { registro: l.registro }) }); };
const DEM = [{ id: "DM-1", titulo: "Ajustar consulta da fila", area: "sql", tipo: "executar", tarefa: T(1), finalidade: "execucao" }, { id: "DM-2", titulo: "Validar o painel", area: "validacao", tipo: "revisar", tarefa: T(2), finalidade: "revisao" },
  { id: "DM-3", titulo: "Tela de aprovação", area: "visual", tipo: "executar", tarefa: T(3), finalidade: "execucao" }, { id: "DM-4", titulo: "Aviso de manutenção", tipo: "informar", tarefa: T(4), finalidade: "aviso", para: D(7) }, { id: "DM-5", titulo: "Função de anexos", area: "funcoes", tipo: "executar", tarefa: T(5), finalidade: "execucao" }];
const foto = async (l, titulo, texto, fatos = []) => { const [d, a] = [await l.ac("disponibilidade"), await l.ac("acompanhar")], ds = await l.ac("demandas");
  passos.push({ titulo, texto, fatos, agentes: Object.values(d.agentes).map((x) => ({ apelido: x.apelido, papel: x.papel, tipos: x.tipos, situacao: x.situacao, bloqueio: x.bloqueio, janela: x.janela_individual.de === x.janela_individual.ate ? null : `${x.janela_individual.de} às ${x.janela_individual.ate}` })),
    ordens: a.execucoes.map((e) => ({ codigo: e.codigo, para: nome(e.agente), demanda: ds.find((x) => x.codigo === e.codigo)?.dados.titulo, estado: e.ordem_estado, geracao: e.geracao, acionamentos: e.acionamentos, progresso: e.progresso, sem_sinal: e.sem_sinal })) }); console.log(`\n${passos.length}. ${titulo}\n   ${texto}` + fatos.map((f) => "\n   · " + f).join("")); };

const real = await cria("demo_real", { registro: registroReal }); for (const d of DEM) await real.demanda(d); const r0 = await real.rodar(); assert.equal(r0.acionadas.length, 0);
await foto(real, "Com o Registro de hoje, ninguém é acionado", "D4 a D8 estão propostos e bloqueados no Registro do D7. O despachante roda, não emite ordem e não chama ninguém.", [`ordens emitidas: ${r0.emitidas.length}`, `acionamentos: ${r0.acionadas.length}`]); await real.rot.fechar();

const l = await cria("demo_lab", { janelas: { [D(6)]: janelaAgora(20, 400) } }), j = await l.abrirJanela(); assert.equal(j.status, 201);
for (const d of DEM) await l.demanda(d);
await foto(l, "Laboratório: cinco demandas na fila", "Aqui D4 a D8 são simulados como ativos. A janela da Central foi aberta com uma passkey de teste. O horário individual do D6 ainda não começou.", ["5 demandas, nenhuma ordem"]);
const r1 = await l.rodar(); assert.equal(r1.acionadas.length, 4);
await foto(l, "Um clique distribui e aciona", "Cada demanda vai ao desenvolvedor com a especialidade, a permissão e o horário certos. A ordem é assinada antes de entrar na Central.", [...r1.acionadas.map((x) => `${nome(x.para)} acionado (${x.codigo}), canal respondeu ${x.status}`), "D6 espera o próprio horário"]);
const ag = Object.fromEntries(l.rot.recebidos.map((x) => [nome(x.agente), agente(l, x)])); for (const a of Object.values(ag)) assert.equal((await a.receber()).status, 201);
const intruso = await agente(l, { ...ag.D8, sessao: "sessao-repetida-d8" }).receber(); assert.equal(intruso.status, 409);
await foto(l, "Cada sessão recebe a sua ordem, uma só vez", "A sessão confere a assinatura e toma a ordem. Uma segunda sessão do D8 tentou pegar a mesma ordem e foi recusada.", [`segunda sessão do D8: ${intruso.status}, ${intruso.erro}`]);
await ag.D4.sinal("2 de 3 etapas"); await ag.D5.sinal("lendo a entrega"); await ag.D8.sinal("1 de 4 etapas", { etapa: 1 });
await foto(l, "O andamento aparece na Central", "Cada sinal de vida leva o progresso e o ponto de retomada, e renova o prazo da sessão.", ["prazo sem sinal: 30 minutos"]);
await ag.D4.concluir("Feito.\n" + ag.D4.entrega()); await ag.D5.concluir("Revisão concluída."); await ag.D7.concluir("Ciente.");
await foto(l, "D4, D5 e D7 concluem; a sessão do D8 cai", "A conclusão só vale se vier da sessão que tem a ordem. O D8 parou de dar sinal na etapa 1.", ["3 ordens concluídas"]);
const jj = janelaAgora(); await l.passar(31); await l.run(`update pts_hml.d4_ac_perfis set hora_ini='${jj.de}', hora_fim='${jj.ate}' where agente='${D(6)}'`);
const antes = l.rot.recebidos.length, r2 = await l.rodar(); assert.equal(r2.recuperacao.voltaram_a_fila, 1); assert.deepEqual(r2.acionadas.map((x) => nome(x.para)).sort(), ["D6", "D8"]);
await foto(l, "31 minutos depois, a Central recupera o D8 e aciona o D6", "A mesma ordem do D8 volta à fila, sem gerar outra. O horário do D6 começou, então ele também é acionado. O tempo foi simulado.", r2.acionadas.map((x) => `${nome(x.para)} acionado (${x.codigo})`));
const nov = Object.fromEntries(l.rot.recebidos.slice(antes).map((x) => [nome(x.agente), agente(l, x)])); const rec = await nov.D8.receber(); assert.equal(rec.geracao, 2); await nov.D6.receber();
const velho = await ag.D8.concluir("Feito.\n" + ag.D8.entrega()); assert.equal(velho.status, 409);
await foto(l, "A sessão antiga do D8 volta e é recusada", "A nova sessão continua do ponto salvo. A antiga tentou concluir e já não tem direito sobre a ordem.", [`nova sessão: continua da etapa ${rec.ponto.etapa}`, `sessão antiga: ${velho.status}, ${velho.erro}`]);
await nov.D8.concluir("Feito.\n" + nov.D8.entrega()); await nov.D6.concluir("Feito.\n" + nov.D6.entrega()); const r3 = await l.rodar(); assert.equal(r3.emitidas.length + r3.acionadas.length, 0);
const n = async (q) => Number(await l.run("select count(*) from " + q)), fim = { demandas: 5, ordens: await n("pts_hml.d4_ac_execucoes"), conclusoes: await n("pts_hml.ordem_atividade where fase='conclusao' and agente ~ '-[4-8]$'"), acionamentos: await n("pts_hml.acionamentos_central") };
assert.deepEqual(fim, { demandas: 5, ordens: 5, conclusoes: 5, acionamentos: 6 });
await foto(l, "Tudo concluído, uma execução válida por ordem", "Rodar de novo não emite nem aciona nada. As três entregas de código esperam a auditoria do D3, que segue bloqueado na Central.", [`${fim.demandas} demandas, ${fim.ordens} ordens, ${fim.conclusoes} conclusões`, `${fim.acionamentos} acionamentos (um a mais, da recuperação do D8)`]);
await l.rot.fechar(); fs.writeFileSync(new URL("./gravacao.json", import.meta.url), JSON.stringify({ gravado_em: new Date().toISOString(), passos }, null, 1)); console.log("\nDEMONSTRAÇÃO CONCLUÍDA");
