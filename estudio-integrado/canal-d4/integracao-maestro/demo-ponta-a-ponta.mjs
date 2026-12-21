// D8 · DEMONSTRAÇÃO da integração ponta a ponta (laboratório isolado): os 8 passos pedidos pela coordenação, com a evidência de cada um.
// Rodar: bash estudio-integrado/canal-d4/integracao-maestro/bin/rodar-integracao.sh --demo [saida.md]
// Simulado (e dito na saída): autorizações do D1 e do D3 (Registro, canal, janela), assinatura da ordem, trabalho dos agentes e commits.
import { writeFileSync, mkdirSync } from "node:fs";
import { dirname } from "node:path";
import { bancoPsql } from "../teste/apoio.mjs";
import { laboratorioMaestro } from "./laboratorio-maestro.mjs";

const saida = process.argv[2] || null, t0 = Date.now(), linhas = [], seg = () => ((Date.now() - t0) / 1000).toFixed(1);
const X = await laboratorioMaestro(bancoPsql());
const passo = (n, quem, oque, evidencia) => { linhas.push({ n, quem, oque, evidencia, s: seg() }); console.log(`${n}. [${quem}] ${oque} — ${evidencia}`); };
const a = X.L.aba("renato");

// 1 · Renato envia a demanda pelo Estúdio (mesmo cliente/adaptador do D4 que a tela v17 usa; a prova na tela é o teste T-01..T-05)
a.fila.enfileirar(a.u, "conversar", { projeto: "teste", texto: "Preciso de um relatório semanal de entregas do projeto de teste, com o total por agente.", anexos: [] });
await a.fila.esvaziar(a.u);
const prot = a.fila.respostas(a.u).at(-1).resposta.protocolo;
passo(1, "Renato", "envia a demanda pela conversa do Estúdio (destino Joana)", `protocolo ${prot} pela rota do D4 v4; Motor: ${await X.L.equipe.pedidosMotor()} pedidos`);

// 2–5 · um ciclo da ponte
const r1 = await X.ponte.ciclo();
const id = r1.novas[0];
passo(2, "Joana", "recebe na caixa (estudio_caixa) e identifica a demanda", `área ${id.area} (${id.regra}); título "${id.titulo}"`);
const disp = r1.agentes.map((x) => `${x.dev}: ${x.rotulo}`).join(" · ");
passo(3, "Joana → Maestro", "consulta a disponibilidade (estadoDosAgentes do D1 sobre painel, janela, tarefas, decisões e Registro D7)", disp);
const e1 = r1.emitidas[0];
passo(4, "Maestro", "identifica o desenvolvedor habilitado e disponível", `${e1.apelido}: ${e1.motivo.join("; ")}`);
passo(5, "Maestro → Joana", "encaminha a atividade (simulação: emissão da ordem proposta pelo Maestro)", `tarefa ${e1.tarefa} ligada ao pedido (estudio_encaminhar) · ordem ${e1.ordem} (executar) para ${e1.agente}`);

// 6 · desenvolvedor registra início e conclusão
await X.dev.iniciar(e1.ordem);
const { commit, linha } = await X.dev.concluir(e1.ordem);
passo(6, "D1 (simulado)", "registra início (recebida, sessão, execução) e conclusão com a linha ENTREGA", linha);

// 7 · auditor recebe a entrega
const r2 = await X.ponte.ciclo();
const aud = r2.emitidas.find((x) => x.tipo === "auditar");
await X.dev.auditar(aud.ordem, "APROVADO", commit);
const r3 = await X.ponte.ciclo();
const dm = r3.demandas.find((d) => d.protocolo === prot);
passo(7, "Maestro → D3 (simulado)", "reconhece a entrega, abre a auditoria independente; o D3 aprova vinculado à ordem e ao commit",
  `${r2.andamento.filter((x) => x.situacao === "aberta").map((x) => x.motivo).join("; ")} · ordem ${aud.ordem} · demanda ${dm.situacao}`);

// 8 · Renato recebe o resultado; "APROVO" na conversa não encerra (FS-9); a aprovação na PTS (prova) encerra
const conv = await a.cliente.acompanhar(prot);
const aviso = conv.eventos.filter((e) => e.tipo === "resposta_joana").at(-1).texto;
a.fila.enfileirar(a.u, "conversar", { projeto: "teste", texto: `APROVO ${commit.slice(0, 7)}`, anexos: [] }); await a.fila.esvaziar(a.u);
const r4 = await X.ponte.ciclo();
passo("8a", "Renato", "escreve APROVO <versão> na conversa", `não encerra (FS-9): demanda ${r4.demandas.find((d) => d.protocolo === prot).situacao}; a Joana explica que a aprovação é na Central (PTS)`);
const idDec = await X.pts.decidir(dm.tarefa);
const r5 = await X.ponte.ciclo();
const fim = r5.demandas.find((d) => d.protocolo === prot);
passo("8b", "Renato", "recebe o resultado e aprova a tarefa na Central (PTS) — SIMULADO: a linha que pts_hml.decidir grava",
  `aviso: "${aviso}" → decisão PTS ${idDec} (renato.couto, motivo aprovacao) conferida pelo verificarDecisaoPTS do D1 → ${fim.situacao} (ordem ${fim.aprovacao.ordem}, commit ${fim.aprovacao.commit.slice(0, 7)})`);

const conversa = (await a.cliente.acompanhar(prot)).eventos.map((e) => `- ${e.autor === "solicitante" ? "Renato" : e.autor === "joana" ? "Joana" : e.autor} (${e.tipo}): ${String(e.texto).replace(/\n/g, " ")}`);
const ordens = (await X.ler.painel()).ordens.map((o) => `- ${o.codigo} · ${o.tipo} · ${o.para} · ${o.estado} · ${o.texto}`);
const md = ["# Demonstração · integração ponta a ponta (Joana × Estúdio × Maestro) — laboratório isolado", "",
  `Gerado em ${new Date().toISOString().slice(0, 19)}Z, em ${seg()} s. Maestro do D1 @${X.M.commits.maestro} (${X.M.VERSAO_CICLO}), Registro do D7 @${X.M.commits.registro}, canal do D4 v4 @9835cf8, ponte ${(await import("./ponte-maestro.mjs")).VERSAO} (banco estudio_joana/4 no Postgres 16 descartável).`,
  "**Simulado:** autorização do D1 e do D3 (Registro ativo, canal ligado, janela aberta), assinatura da ordem, o trabalho dos agentes, os commits e o \"git remoto\" (evidência E-7), e a linha da decisão na PTS (no real só a rota de decisão com o login do Renato a grava). Nada sai da máquina; Motor não chamado.", "",
  "| Passo | Quem | O que aconteceu | Evidência | s |", "|---|---|---|---|---|",
  ...linhas.map((l) => `| ${l.n} | ${l.quem} | ${l.oque} | ${String(l.evidencia).replace(/\|/g, "/").replace(/\n/g, " ")} | ${l.s} |`), "",
  "## O que o Renato viu na conversa (textos do D4 + avisos da ponte)", "", ...conversa, "",
  "## Ordens na Central do laboratório", "", ...ordens, "",
  `Estado do Maestro salvo pela ponte (JSON + sha256 do D1): rodada ${X.ponte.estado().rodada}, ${X.ponte.estado().demandas.length} demandas (${X.ponte.estado().demandas.map((d) => d.id + "=" + d.situacao).join(", ")}).`, ""];
if (saida) { mkdirSync(dirname(saida), { recursive: true }); writeFileSync(saida, md.join("\n")); writeFileSync(saida.replace(/\.md$/, ".json"), JSON.stringify({ passos: linhas, conversa, ordens, registro: X.registro }, null, 1)); }
