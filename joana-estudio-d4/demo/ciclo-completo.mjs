// D4 · Demanda nº 20 — demonstração do ciclo COMPLETO com dados fictícios, no Postgres descartável (D4_PSQL).
// Peças reais desta entrega: cliente do Estúdio → rota → public.estudio_joana; ferramentas MCP da Joana (módulo opcional);
// guarda do Motor. Peças reais já existentes: pts_hml_joana('criar') = pts_criar_tarefa; pts_central('emitir'/'fase') = Maestro.
// Simulado (e dito na saída): a assinatura Ed25519 da ordem (o MCP confere antes; aqui entra como conferida), a passkey do Renato
// e o trabalho do agente (as fases são gravadas como o agente gravaria). Nenhuma rede, nenhum Motor, nenhuma despesa.
import { banco, ANA } from "../testes/apoio/banco.mjs";
import { criarCliente } from "../nucleo/cliente-estudio.mjs";
import { rotaEstudioJoana } from "../rota/estudio-joana.ts";
import { ferramentasJoanaEstudio } from "../mcp/joana-estudio.ts";
import { motorPodeReceber } from "../motor/guarda-motor.ts";
import { randomBytes } from "node:crypto";

export async function executarCiclo(log = console.log, db = process.env.D4_DB || "d4") {
  const b = banco(db);
  const ana = { id: ANA, nome: "Ana Fictícia" };
  let redeCai = 0, chamadasRota = 0;
  const chamar = async (metodo, caminho, corpo) => {           // o navegador falando com a rota (com a sessão da Ana)
    chamadasRota++;
    if (redeCai > 0) { redeCai--; throw new Error("conexão perdida"); }
    const r = await rotaEstudioJoana(metodo, caminho, corpo === undefined ? null : JSON.stringify(corpo), ana, b.rpcAsync);
    return { status: r.status, j: r.corpo };
  };
  const mem = new Map(); const guarda = { ler: (k) => (mem.has(k) ? JSON.parse(mem.get(k)) : null), pôr: (k, v) => (v === null ? mem.delete(k) : mem.set(k, JSON.stringify(v))) };
  const novoCliente = () => criarCliente({ chamar, guarda, aleatorio: (n) => new Uint8Array(randomBytes(n)) });
  const zf = new Proxy({}, { get: () => () => zf });   // só a forma do zod; o MCP real valida com zod 3.25.76
  const joana = {}; ferramentasJoanaEstudio((nome, _d, _s, fn) => (joana[nome] = fn), zf, b.rpcAsync);
  const fase = (c, f, d = "") => { const r = b.fase(c, f, d); if (r.status !== 201) throw new Error(`fase ${f} recusada: ${JSON.stringify(r)}`); };
  const linha = (quem, txt) => log(`[${quem}] ${txt}`);
  const verTela = async (cli, prot) => { const c = await cli.acompanhar(prot); return c; };

  log("== CICLO COMPLETO · dados fictícios · Postgres 16 descartável · nada real ==");
  // 1. pedido no Estúdio, com a rede caindo no primeiro envio e a página recarregada
  let cli = novoCliente();
  const texto = "Quero um relatório semanal de entregas do projeto de teste, com total por agente.";
  redeCai = 1;
  const r1 = await cli.enviarPedido({ projeto: "teste", texto });
  linha("Estúdio · Ana", `envia o pedido; a conexão cai → ${r1.erro} (pendente guardado: ${r1.pendente})`);
  cli = novoCliente();                                                    // F5: página recarregada
  const r2 = await cli.retomar("teste");
  linha("Estúdio · Ana", `recarrega a página → pedido retomado com o mesmo pedido_id → protocolo ${r2.protocolo} (${r2.status})`);
  const [r3, r4] = await Promise.all([cli.enviarPedido({ projeto: "teste", texto }), cli.enviarPedido({ projeto: "teste", texto })]);
  linha("Estúdio · Ana", `toca duas vezes em Enviar → ${r3.protocolo} / ${r4.protocolo} (ja_existia=${r3.ja_existia}); demandas com este texto no banco: ${b.run(`select count(*) from public.demandas where descricao = $$${texto}$$`)}`);
  const prot = r2.protocolo, demanda = b.rpc("conversa", { protocolo: prot, leitor: "joana" }).demanda;

  // 2. a Joana vê na caixa e responde (idempotente)
  const caixa = await joana.estudio_caixa({ desde: 0 });
  linha("Joana · MCP", `estudio_caixa → ${caixa.itens.filter((i) => i.protocolo === prot).map((i) => i.tipo).join(", ")} (demanda nº ${demanda}, projeto teste)`);
  await joana.estudio_responder({ protocolo: prot, texto: "Recebido, Ana. Vou encaminhar ao Maestro: relatório semanal com total por agente." });
  await joana.estudio_responder({ protocolo: prot, texto: "Recebido, Ana. Vou encaminhar ao Maestro: relatório semanal com total por agente." });
  linha("Joana · MCP", "estudio_responder (repetido pelo ChatGPT) → 1 resposta só na conversa da Ana");
  await cli.enviarMensagem(prot, "Pode incluir também o total do mês?");
  b.comentarDemanda(demanda, "Incluído o total do mês no pedido.");      // a Joana também pode usar o comentar_demanda de hoje
  linha("Estúdio · Ana", "manda um detalhe; a Joana responde pelo comentar_demanda (ferramenta de hoje)");

  // 3. encaminhamento ao Maestro com as ferramentas que já existem
  const t = b.criarTarefa(demanda);
  linha("Joana · MCP", `pts_criar_tarefa(demanda=${demanda}) → ${t.tarefa} (executor dev1-claude, revisor revisor-auto)`);
  const o1 = b.emitir(t.tarefa);
  linha("Joana · MCP", `ordem_emitir → ${o1.codigo} (assinatura Ed25519 SIMULADA como conferida; sem janela aberta, fica pendente)`);
  for (const f of ["recebida", "sessao_iniciada", "execucao"]) fase(o1.codigo, f);
  let tela = await verTela(cli, prot); linha("Estúdio · Ana", `vê: ${tela.situacao} · tarefas ${tela.tarefas.join(", ")}`);
  fase(o1.codigo, "impedimento", "o agente não tem acesso ao repositório de teste (fictício)");
  tela = await verTela(cli, prot); linha("Maestro → Estúdio", `impedimento: "${tela.eventos.at(-1).texto}" → situação ${tela.situacao}`);
  const o2 = b.emitir(t.tarefa, "dev1-claude", "executar", "retomar com acesso (fictício)");
  for (const f of ["recebida", "sessao_iniciada", "execucao"]) fase(o2.codigo, f);
  const commit1 = "1".repeat(40);
  fase(o2.codigo, "conclusao", `entregue em entrega/ord-ficticia, commit ${commit1}`);
  tela = await verTela(cli, prot); linha("Maestro → Estúdio", `entrega pela ${tela.eventos.at(-1).ordem} → situação ${tela.situacao}`);

  // 4. correção: pelo revisor (D3) e pelo solicitante
  b.parecerD3(t.tarefa, "reprovado", commit1);
  tela = await verTela(cli, prot); linha("D3 → Estúdio", `parecer reprovado do commit ${commit1.slice(0, 7)} → ${tela.situacao}`);
  const c1 = await cli.pedirCorrecao(prot, "O total por agente está somando a semana anterior.");
  const c2 = await cli.pedirCorrecao(prot, "O total por agente está somando a semana anterior.");
  linha("Estúdio · Ana", `pede correção (dois toques) → ${c1.status}/${c2.status}; a Joana vê na caixa: ${(await joana.estudio_caixa({ desde: caixa.agora })).itens.filter((i) => i.tipo === "correcao_solicitada").length} correção(ões)`);
  const o3 = b.emitir(t.tarefa, "dev1-claude", "executar", "corrigir o total (fictício)");
  for (const f of ["recebida", "sessao_iniciada", "execucao"]) fase(o3.codigo, f);
  fase(o3.codigo, "conclusao", `corrigido, commit ${"2".repeat(40)}`);
  tela = await verTela(cli, prot); linha("Maestro → Estúdio", `nova entrega pela ${tela.eventos.at(-1).ordem} → ${tela.situacao}`);

  // 5. Motor pago: bloqueado até o Renato autorizar explicitamente
  const podeMotor = async (p) => b.rpc("pode_motor", { protocolo: p });
  const m1 = await motorPodeReceber({ projeto: "teste", texto, protocolo: prot }, podeMotor);
  const m2 = await motorPodeReceber({ projeto: "teste", texto }, podeMotor);
  linha("Motor (guarda)", `pedido com o protocolo → ${m1.status} "${m1.erro}"; pedido direto sem confirmação → ${m2.status}`);
  const aj = b.rpc("autorizar_motor", { protocolo: prot, humano: "joana", passkey_conferida: true, corpo: "ESTUDIO-MOTOR-AUTORIZA/1 " + prot });
  const ar = b.rpc("autorizar_motor", { protocolo: prot, humano: "renato.couto", passkey_conferida: true, corpo: "ESTUDIO-MOTOR-AUTORIZA/1 " + prot });
  const m3 = await motorPodeReceber({ projeto: "teste", texto, protocolo: prot }, podeMotor);
  linha("Renato", `Joana tenta autorizar → ${aj.status}; Renato autoriza com passkey (SIMULADA como conferida) → ${ar.status}; guarda agora → ${m3.ok ? "liberaria" : "bloqueia"} (nenhuma chamada ao Motor foi feita)`);

  // 6. fechamento
  tela = await verTela(cli, prot);
  const cadeia = b.rpc("conferir_cadeia");
  log("== LINHA DO TEMPO QUE A ANA VÊ ==");
  for (const e of tela.eventos) log(`  #${e.seq} ${e.tipo.padEnd(20)} ${e.autor.padEnd(11)} ${(e.ordem || e.tarefa || "").padEnd(22)} ${String(e.texto || "").replace(/\s+/g, " ").slice(0, 70)}`);
  const pedidosMotor = Number(b.run("select count(*) from public.pedidos"));
  log(`== cadeia SHA-256: ${cadeia.ok ? "íntegra" : "QUEBRADA"} (${cadeia.eventos} eventos) · chamadas à rota: ${chamadasRota} · pedidos do Motor pago no banco: ${pedidosMotor} ==`);
  return { prot, demanda, tarefa: t.tarefa, tela, pedidosMotor, cadeia, r1, r2, r3, r4, c1, c2, m1, m2, m3, aj, ar,
    duplicadas: Number(b.run(`select count(*) from public.demandas where descricao = $$${texto}$$`)) };
}

if (import.meta.url === `file://${process.argv[1]}`) executarCiclo().catch((e) => { console.error(e); process.exit(1); });
