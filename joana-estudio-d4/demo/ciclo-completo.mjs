// D4 · Demanda nº 20 · 2ª missão — ciclo COMPLETO em laboratório, do pedido à devolução ao solicitante, com dados fictícios.
// Peças desta entrega, todas reais aqui: adaptador sol.canal-joana/1 (no lugar do simJoana do D8) → cliente → rota (com Storage em
// memória) → public.estudio_joana; ferramentas MCP da Joana; guarda do Motor (consumir_motor). Peças que já existem: pts_hml_joana
// ('criar') = pts_criar_tarefa; pts_central('emitir'/'fase') = Maestro; registrar_evento do d3-hml = parecer do D3.
// SIMULADO (e dito na saída): assinatura Ed25519 da ordem (o MCP confere antes; aqui entra como conferida), passkey do Renato, trabalho
// dos agentes (as fases são gravadas como o agente gravaria) e o Storage (um Map). Nenhuma rede, nenhum Motor, nenhuma despesa.
import { banco, JOANA_MCP, ANA, BRUNO, CHAVE_TESTE, linhaEntrega } from "../testes/apoio/banco.mjs";
import { criarCliente } from "../nucleo/cliente-estudio.mjs";
import { rotaEstudioJoana } from "../rota/estudio-joana.ts";
import { criarConferenciaCadastro } from "../rota/conferir-cadastro.ts";
import { ferramentasJoanaEstudio } from "../mcp/joana-estudio.ts";
import { motorPodeReceber } from "../motor/guarda-motor.ts";
import { criarCanalJoanaD4 } from "../adaptador/canal-joana-d4.mjs";
import { randomBytes, createHash } from "node:crypto";

// imagens e áudio FICTÍCIOS (bytes mínimos com a assinatura certa)
const PNG_ORIGINAL = Buffer.concat([Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]), Buffer.from("tela original (ficticia)")]);
const PNG_MARCADA = Buffer.concat([Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]), Buffer.from("tela com circulo vermelho (ficticia)")]);
const WEBM = Buffer.concat([Buffer.from([0x1a, 0x45, 0xdf, 0xa3]), Buffer.from("voz ficticia")]);

export async function executarCiclo(log = console.log, db = process.env.D4_DB || "d4") {
  const b = banco(db);
  const armazem = new Map();
  const storage = { gravar: async (c, x) => void armazem.set(c, Uint8Array.from(x)), info: async (c) => (armazem.has(c) ? { tamanho: armazem.get(c).length } : null), ler: async (c) => armazem.get(c) };
  const pessoa = (id, nome) => {
    let redeCai = 0, chamadas = 0;
    const chamar = async (metodo, caminho, corpo) => {
      chamadas++;
      if (redeCai > 0) { redeCai--; throw new Error("conexão perdida"); }
      const r = await rotaEstudioJoana(metodo, caminho, corpo === undefined ? null : JSON.stringify(corpo), { id, nome }, b.rpcAsync, storage, criarConferenciaCadastro(b.rpcAsync, CHAVE_TESTE));
      return { status: r.status, j: r.corpo };
    };
    const mem = new Map(); const guarda = { ler: (k) => (mem.has(k) ? JSON.parse(mem.get(k)) : null), pôr: (k, v) => (v === null ? mem.delete(k) : mem.set(k, JSON.stringify(v))) };
    const cliente = criarCliente({ chamar, guarda, aleatorio: (n) => new Uint8Array(randomBytes(n)) });
    return { cliente, guarda, cair: (n) => (redeCai = n), chamadas: () => chamadas };
  };
  const ana = pessoa(ANA, "Ana Fictícia"), bruno = pessoa(BRUNO, "Bruno Fictício");
  const anexosAparelho = new Map();   // o IndexedDB do D8 (conteúdo dos anexos no aparelho)
  const canal = criarCanalJoanaD4({ cliente: ana.cliente, guarda: ana.guarda, lerAnexo: async (sha) => anexosAparelho.get(sha) || null });
  const zf = new Proxy({}, { get: () => () => zf });   // só a forma do zod; o MCP real valida com zod 3.25.76
  const joana = {};
  ferramentasJoanaEstudio((nome, _d, _s, fn) => (joana[nome] = fn), zf, b.rpcAsync, { loginMcp: JOANA_MCP,   // v5.1 · CV-2: o login próprio da Joana no MCP
    criarTarefa: async (p) => b.js(`select public.pts_hml_joana('criar', $j$${JSON.stringify(p).replace(/\$j\$/g, "$ j$")}$j$::jsonb)`),
    lerAnexo: async (c) => armazem.get(c), regBruto: (nome, _d, _s, fn) => (joana[nome] = fn) });
  const fase = (c, f, d = "") => { const r = b.fase(c, f, d); if (r.status !== 201) throw new Error(`fase ${f} recusada: ${JSON.stringify(r)}`); };
  const linha = (quem, txt) => log(`[${quem}] ${txt}`);
  const sha = (x) => createHash("sha256").update(x).digest("hex");

  log(`== CICLO COMPLETO · dados fictícios · Postgres 16 descartável (${db}) · nada real ==`);
  // 1. pedido pela tela do D8 (adaptador), com a rede caindo no primeiro envio; a fila do D8 reenvia a MESMA chave
  const texto = "Quero um relatório semanal de entregas do projeto de teste, com total por agente.";
  ana.cair(1);
  let e1; try { await canal.enviar({ projeto: "teste", pessoa: "ana", texto, anexos: [], chave: "fila-ana-0001" }); } catch (e) { e1 = e; }
  linha("Estúdio · Ana", `envia pela conversa do D8; a conexão cai → ${e1?.offline ? "fila de saída guarda (offline)" : "?"}`);
  const r1 = await canal.enviar({ projeto: "teste", pessoa: "ana", texto, anexos: [], chave: "fila-ana-0001" });
  const r1b = await canal.enviar({ projeto: "teste", pessoa: "ana", texto, anexos: [], chave: "fila-ana-0001" });   // a fila reenviou de novo
  const prot = r1.protocolo;
  linha("Estúdio · Ana", `a fila reenvia a mesma chave (2×) → protocolo ${prot} / ${r1b.protocolo}; demandas com este texto: ${b.run(`select count(*) from public.demandas where descricao = $$${texto}$$`)}`);
  // 2. imagem marcada no D6 + áudio, como anexos
  const pacoteD6 = { formato: "sol.aprovacao-visual/1", envios: [{ id: "E1", versao: "V2", hash_original: "sha256:" + sha("data:image/png;base64," + PNG_ORIGINAL.toString("base64")), imagem: "data:image/png;base64," + PNG_MARCADA.toString("base64") }] };
  const msgD6 = { id: "G1", texto: "O total aparece fora do quadro, veja o círculo.", envio: "E1", versao: "V2", audio: { dados: "data:audio/webm;codecs=opus;base64," + WEBM.toString("base64"), hash: "sha256:x", duracao: 6.2 } };
  await canal.enviar({ projeto: "teste", pessoa: "ana", texto: "", d6: { mensagem: msgD6, pacote: pacoteD6, transcricao: "o total tem que ficar dentro do quadro" }, chave: "fila-ana-0002" });
  linha("Estúdio · Ana", `manda imagem marcada no D6 + áudio (transcrito no navegador) → ${armazem.size} arquivo(s) no Storage privado do projeto, por SHA-256`);
  const invasor = await bruno.cliente.acompanhar(prot);
  linha("Estúdio · Bruno", `tenta abrir o protocolo da Ana → ${invasor.status} (${invasor.erro})`);

  // 3. a Joana: caixa, pedido, anexo (vê a imagem), resposta idempotente
  const caixa = await joana.estudio_caixa({ desde: 0 });
  linha("Joana · MCP", `estudio_caixa → ${caixa.itens.filter((i) => i.protocolo === prot).map((i) => i.tipo).join(", ")}`);
  const ped = await joana.estudio_pedido({ protocolo: prot });
  const anexos = ped.eventos.flatMap((e) => e.anexos || []);
  const img = await joana.estudio_anexo({ protocolo: prot, sha256: anexos.find((a) => a.origem === "imagem_marcada").sha256 });
  const voz = await joana.estudio_anexo({ protocolo: prot, sha256: anexos.find((a) => a.origem === "audio").sha256 });
  linha("Joana · MCP", `estudio_anexo → imagem marcada como ${img.content[1]?.type} (${img.content[1]?.mimeType}); áudio → só a transcrição: "${JSON.parse(voz.content[0].text).transcricao}"`);
  const resp = "Recebido, Ana. Vou encaminhar ao Maestro: relatório semanal com total por agente, dentro do quadro.";
  await joana.estudio_responder({ protocolo: prot, texto: resp }); await joana.estudio_responder({ protocolo: prot, texto: resp });
  const nov = await canal.novidades({ projeto: "teste", pessoa: "ana" });
  linha("Estúdio · Ana", `novidades na conversa do D8 → ${nov.filter((n) => n.tipo === "resposta_joana").length} resposta da Joana (o ChatGPT repetiu a chamada)`);
  const trab = "AGD-20261221-" + String(1000 + (randomBytes(2).readUInt16BE() % 9000));
  await canal.ligarTrabalho({ projeto: "teste", pessoa: "ana", trabalho: trab });
  linha("Estúdio · Ana", `"Transformar em demanda" no D8 → trabalho ${trab} ligado ao protocolo ${prot}`);

  // 4. encaminhamento ao Maestro (A-1: tarefa com o protocolo, vínculo explícito) — repetido não cria outra tarefa
  const enc = await joana.estudio_encaminhar({ protocolo: prot, titulo: "Relatório semanal de entregas", descricao: "Total por agente, dentro do quadro (ver imagem marcada).", executor: "dev1-claude", revisor: "revisor-auto" });
  const enc2 = await joana.estudio_encaminhar({ protocolo: prot, titulo: "Relatório semanal de entregas", executor: "dev1-claude", revisor: "revisor-auto" });
  linha("Joana · MCP", `estudio_encaminhar → ${enc.tarefa}; repetido → ja_encaminhado=${enc2.ja_encaminhado} (tarefas: ${enc2.tarefas.length})`);
  const o1 = b.emitir(enc.tarefa, "dev1-claude", "executar", "[finalidade: executar] executar o pedido do Estúdio (fictício)");
  linha("Joana · MCP", `ordem_emitir → ${o1.codigo} (assinatura Ed25519 SIMULADA como conferida)`);
  for (const f of ["recebida", "sessao_iniciada", "execucao"]) fase(o1.codigo, f);
  fase(o1.codigo, "impedimento", "o agente não tem acesso ao repositório de teste (fictício)");
  let tela = await ana.cliente.acompanhar(prot); linha("Maestro → Estúdio", `impedimento: "${tela.eventos.at(-1).texto}" → ${tela.situacao}`);
  const o2 = b.emitir(enc.tarefa, "dev1-claude", "executar", "[finalidade: retomar] retomar com acesso (fictício)");
  for (const f of ["recebida", "sessao_iniciada", "execucao"]) fase(o2.codigo, f);
  const commit1 = "1".repeat(40);
  fase(o2.codigo, "conclusao", `entregue em entrega/ord-ficticia\n${linhaEntrega(commit1)}`);
  tela = await ana.cliente.acompanhar(prot); linha("Maestro → Estúdio", `entrega pela ${tela.eventos.at(-1).ordem} → ${tela.situacao}`);

  // 5. correção: revisão (D3) e solicitante (dois toques = uma)
  b.parecerD3(enc.tarefa, "reprovado", commit1);
  tela = await ana.cliente.acompanhar(prot); linha("D3 → Estúdio", `parecer reprovado do commit ${commit1.slice(0, 7)} → ${tela.situacao}`);
  const [c1, c2] = await Promise.all([ana.cliente.pedirCorrecao(prot, "O total por agente está somando a semana anterior."), ana.cliente.pedirCorrecao(prot, "O total por agente está somando a semana anterior.")]);
  const c3 = await ana.cliente.pedirCorrecao(prot, "O total por agente está somando a semana anterior.");
  linha("Estúdio · Ana", `pede correção (toque duplo + 3º toque) → ${c1.status}/${c2.status}/${c3.status}${c3.confirmar ? " (aviso: confirmar para repetir)" : ""}`);
  const o3 = b.emitir(enc.tarefa, "dev1-claude", "executar", "[finalidade: corrigir] corrigir o total (fictício)");
  for (const f of ["recebida", "sessao_iniciada", "execucao"]) fase(o3.codigo, f);
  fase(o3.codigo, "conclusao", `corrigido\n${linhaEntrega("2".repeat(40))}`);
  const devolucao = await canal.novidades({ projeto: "teste", pessoa: "ana" });
  linha("Maestro → Estúdio · Ana", `DEVOLUÇÃO: ${devolucao.at(-1).texto} (${devolucao.filter((n) => n.tipo === "entrega").length} entregas na conversa do D8)`);

  // 6. Motor pago: bloqueado; autorização do Renato é individual (protocolo + projeto + texto), limitada (1 uso) e rastreável
  const consumir = b.bancoMotor;   // guarda v3 (3ª missão): pode_motor com texto + consumir_motor por autorização; passkey de TESTE no lugar da do Renato
  const textoMotor = "Gerar o gráfico do relatório semanal (fictício)";
  const m0 = await motorPodeReceber({ acao: "pedido", projeto: "teste", texto: textoMotor, autorizacao_motor: "explicita" }, consumir, CHAVE_TESTE);
  const m1 = await motorPodeReceber({ acao: "pedido", projeto: "teste", texto: textoMotor, protocolo: prot }, consumir, CHAVE_TESTE);
  const aj = b.autorizarMotor(prot, "teste", textoMotor, { humano: "joana" });
  const ar = b.autorizarMotor(prot, "teste", textoMotor, { usos: 1, horas: 1 });
  const mOutro = await motorPodeReceber({ acao: "pedido", projeto: "teste", texto: "outro texto qualquer", protocolo: prot }, consumir, CHAVE_TESTE);
  const m2 = await motorPodeReceber({ acao: "pedido", projeto: "teste", texto: textoMotor, protocolo: prot, uso: "tentativa-0001" }, consumir, CHAVE_TESTE);
  const m2r = await motorPodeReceber({ acao: "pedido", projeto: "teste", texto: textoMotor, protocolo: prot, uso: "tentativa-0001" }, consumir, CHAVE_TESTE);
  const m3 = await motorPodeReceber({ acao: "pedido", projeto: "teste", texto: textoMotor, protocolo: prot }, consumir, CHAVE_TESTE);
  linha("Motor (guarda)", `sem protocolo ('explicita') → ${m0.status}; com protocolo sem autorização → ${m1.status}; Joana autoriza → ${aj.status}; Renato autoriza 1 uso (passkey FICTÍCIA de teste, assinatura conferida pela guarda) → ${ar.status}`);
  linha("Motor (guarda)", `outro texto → ${mOutro.status}; texto autorizado → ${m2.ok ? "liberaria" : m2.status}; retentativa do mesmo uso depois de gasto → ${m2r.ok ? "liberaria de novo" : m2r.status}; 2º uso → ${m3.status} (nenhuma chamada ao Motor foi feita)`);

  // 7. fechamento
  tela = await ana.cliente.acompanhar(prot);
  const cadeia = b.rpc("conferir_cadeia");
  log("== LINHA DO TEMPO QUE A ANA VÊ (por hora de origem) ==");
  for (const e of tela.eventos) log(`  #${String(e.seq).padEnd(4)} ${e.tipo.padEnd(20)} ${e.autor.padEnd(11)} ${(e.ordem || e.tarefa || "").padEnd(22)} ${(e.anexos ? "[" + e.anexos.map((a) => a.origem).join("+") + "] " : "") + String(e.texto || "").replace(/\s+/g, " ").slice(0, 64)}`);
  const pedidosMotor = Number(b.run("select count(*) from public.pedidos"));
  log(`== cadeia SHA-256: ${cadeia.ok ? "íntegra" : "QUEBRADA"} (${cadeia.eventos} eventos) · chamadas da Ana à rota: ${ana.chamadas()} · pedidos do Motor pago no banco: ${pedidosMotor} ==`);
  return { prot, trab, tarefa: enc.tarefa, enc2, tela, devolucao, nov, invasor, img, voz, pedidosMotor, cadeia, r1, r1b, e1, c1, c2, c3, m0, m1, aj, ar, mOutro, m2, m2r, m3,
    duplicadas: Number(b.run(`select count(*) from public.demandas where descricao = $$${texto}$$`)), arquivos: armazem.size };
}

if (import.meta.url === `file://${process.argv[1]}`) executarCiclo().catch((e) => { console.error(e); process.exit(1); });
