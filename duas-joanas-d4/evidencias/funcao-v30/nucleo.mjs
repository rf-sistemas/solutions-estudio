// v1.8.3-r6, 25/12 (ORD-20261225-PMC6TCRC): o registro leva a autorização do titular (seq + sha256), conferida no banco.
// v1.8.3-r2, 25/12 (ORD-20261225-V4HTV0Q6; parecer D3 ORD-20261225-HQGF2V5U): A-1 — desligado, consulta é igual à r2; ligado, a trava compara com o que foi
//   lido (Central, painel, busca, ferramentas) e não apaga fato verdadeiro.
// v1.8.3, 25/12 (TSK-20261225-WR6XAD, ORD-20261225-6D2A7B4S): ENCAMINHAMENTO — com dep.encaminhar, o pedido de desenvolvimento do titular vira uma tarefa e,
//   se a Central puder, uma ordem (encaminhar.mjs). Consulta segue o caminho da r2. Sem dep.encaminhar, tudo é igual à r2.
// v1.8.2-r2, 25/12 (ORD-20261225-A6992TN3; parecer D3 ORD-20261225-88HV5US6): M-1 lista de abertas recentes diz quando está incompleta e mostra vigentes e
//   mais novas primeiro; M-2 ordem em curso vencida aparece como VENCIDA, com a fase real separada da validade.
// v1.8.2, 25/12 (TSK-20261225-DKWANV): ESTADO OPERACIONAL REAL antes do modelo (public.joana_integral_estado: ordem ORD da Central, fase, janela,
//   propostas de memória pendentes, por identidade e projeto do pedido) também no caminho rápido sem ferramentas; instruções conforme as
//   ferramentas disponíveis; resposta que pede autorização para leitura é refeita uma vez; aviso de conversa truncada.
// Joana integral · núcleo da função do Estúdio (D1, 21/12/2026; v1.3: responde_a + login_mcp na porta do D4; v1.6, 22/12: PAINEL DO SOLUTIONS —
// v1.8.1, 22/12: ajustes da homologação real — a conversa em andamento não responde a si mesma, protocolo e data da Bahia em cada achado,
// consulta de leitura sem pedir permissão, horários do painel na Bahia —
// v1.8, 22/12: MEMÓRIA DE LONGO PRAZO — busca pelo assunto da mensagem (public.joana_memoria_busca) e ferramenta buscar_memoria, só leitura —
// v1.7, 22/12: CONTINUIDADE — mesma memória e mesmo painel da Joana do ChatGPT; documentos, projetos e linha do tempo; camada profunda opcional —
// regras, equipe, Maestro e demandas lidos em paralelo com o contexto, e a ferramenta consultar_maestro, só de leitura). JavaScript puro: roda no Deno (função do Supabase) e no Node (testes).
// Recebe {protocolo, seq} do gatilho imediato, monta o contexto (memória + conversa) pela porta public.joana_integral, chama o modelo
// com streaming, grava o rascunho enquanto escreve (a tela recebe pelo Realtime) e, no fim, responde pela MESMA porta da Joana de hoje
// (public.estudio_joana 'responder'), que mantém a cadeia de eventos. Nada de credencial aqui: tudo injetado.
import { FERRAMENTA_ENCAMINHAR, textoEncaminhamentos, recibo, prova, situacaoReal } from "./encaminhar.mjs";
import { ferramentaMissao } from "./missao.mjs";
import { citado } from "./destino.mjs"; import { promessas, cortarPromessas, REFAZER_PROMESSA, RE_PEDE_CONFIRMACAO, REFAZER_CONFIRMACAO, estadosLidos, trechosLidos } from "./intencao.mjs";
import { textoRegistros, anotarPainel, ordensDe, foco, contradicoes, refazerRegistro, fechar, comRegistros } from "./registros.mjs";   // registros reais (ORD-20261226-SPK1M337)
import { neutra, confirmar, sobreEstado, soDaMensagem, conferirEstado, porEstado, FORA } from "./contexto.mjs";
export const VERSAO = "JOANA-INTEGRAL/1.8.3-r9+registros2-escopo1+jj4+missao1+cont1+entrega-unica1+classif1+contexto1";   // +missao1: missão autônoma sobre o ciclo D1–D3 (27/12) · +jj4: situação da delegação sempre no contexto (27/12) · +jj3: janelas delegadas do D4 (ecd1db1)   // +jj3: janelas delegadas do D4 (ecd1db1)
const RE_FALA_ENC = /\b(?:encaminh|emit|emiss|acion|ordem|ordens|tarefa|d1|dev ?1|desenvolvedor|cancel|dispar|fila|suspen)/, semAcentoN = (t) => String(t).normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase();
const PAUSA_RASCUNHO_MS = 200, MAX_TEXTO = 4000, MAX_RODADAS_FERRAMENTA = 2;

export const INSTRUCOES_BASE = [
  "Você é a Joana, coordenadora geral do Solutions Estúdio, falando com o Renato (titular) ou com quem abriu o pedido.",
  "Você é a MESMA Joana que atende o Renato no ChatGPT: as duas pontas usam a mesma memória aprovada e o mesmo painel do Solutions. O que não estiver na memória, no painel ou na conversa você não sabe — diga isso, sem fingir lembrar.",
  "Responda em português do Brasil, de forma objetiva e curta, com o resultado primeiro.",
  "Use só o que está no contexto: regras, memória aprovada, PAINEL DO SOLUTIONS (Maestro, equipe, demandas) e a conversa. Se não souber, diga o que falta e proponha como descobrir. Não invente fatos, números, commits, nomes nem prazos.",
  "ORDEM (ORD-…) é da Central e diz o que o desenvolvedor está fazendo agora; TAREFA (TSK-…) é do Maestro/PTS e agrupa ordens. Para \"ordem atual\", fase ou andamento de um desenvolvedor, use a seção ESTADO OPERACIONAL DA CENTRAL (ordem, fase, horário e fonte); nunca troque a ordem pela tarefa do painel. Fase e validade são coisas diferentes: ordem marcada VENCIDA não é a ordem vigente — diga a fase registrada E que ela venceu, com o horário.",
  "Antes de responder sobre distribuição, prazos ou de propor encaminhar algo, use o ESTADO OPERACIONAL e o PAINEL: diga a ordem e a fase na Central, o estado da tarefa no Maestro e o que está bloqueado.",
  "O painel é um retrato do momento (veja a hora dele); diga isso quando a pessoa precisar decidir com base nele.",
  "Consultas de LEITURA (memória, estado operacional, painel, Maestro, buscar_memoria) já estão autorizadas: faça direto, sem pedir permissão. As desta resposta JÁ FORAM FEITAS antes de você escrever. Nunca pergunte se pode ler, consultar, verificar ou buscar, e não ofereça \"posso consultar\": responda com o que está aqui. Se faltar um dado, diga qual falta e de onde ele viria. Confirmação só para AÇÕES (emitir ordem, aprovar, implantar, gastar).",
  "Datas e horas sempre no horário da Bahia (dd/mm/aaaa hh:mm). Ao citar um registro, diga o protocolo exato (DEM-…, TSK-…) quando houver.",
  "A seção RECUPERADO DA MEMÓRIA DE LONGO PRAZO traz registros antigos achados pelo assunto da mensagem (memória, regras, demandas, conversas, documentos, propostas, tarefas). Vigente prevalece sobre histórico; histórico mostra o que foi dito na época, não o que vale hoje. Cite a origem e a data. Se não houver registro, diga que não encontrou — não suponha. Se precisar ir mais fundo (outro assunto, período ou pessoa) e a ferramenta buscar_memoria estiver disponível, use-a.",
  "A seção PROPOSTAS DE MEMÓRIA PENDENTES traz o que foi registrado mas o Renato ainda não aprovou: cite com o número (#id), a data e a palavra PENDENTE; não trate como regra vigente.",
  "Quando o Renato definir uma regra permanente, tomar uma decisão ou passar um contexto que deva valer depois, chame propor_memoria: a memória só passa a valer depois que ele aprovar no Estúdio. Diga isso na resposta.",
  "Nesta versão você não executa ações (emitir ordens, aprovar, implantar, gastar): descreva o próximo passo e peça a confirmação no Estúdio.",
].join("\n");

/** v1.8.3: troca a linha "você não executa ações" só quando o encaminhamento está presente */
const LINHA_SEM_ACAO = "Nesta versão você não executa ações (emitir ordens, aprovar, implantar, gastar): descreva o próximo passo e peça a confirmação no Estúdio.";
export const LINHA_ENCAMINHAR = "Sua única ação é encaminhar um pedido de desenvolvimento do titular, com encaminhar_desenvolvimento, quando ela estiver disponível. O registro da tarefa (TSK) precede a emissão da ordem (ORD): não exige janela. A Central pode impedir a ordem sem impedir a criação da tarefa; se a ferramenta estiver oferecida, não use a falta de janela como motivo para não registrar. Diga que algo foi criado, emitido ou acionado só com o que a seção ENCAMINHAMENTOS ou o resultado da ferramenta confirma; nunca prometa ação futura. Aprovar, implantar, publicar, abrir janela e gastar são atos do titular no Estúdio.";
export const FERRAMENTA_MAESTRO = {
  type: "function", name: "consultar_maestro", strict: true,
  description: "Consulta SÓ DE LEITURA no Maestro (PTS): detalhe de tarefas por id, executor, estado ou projeto. Não altera nada.",
  parameters: { type: "object", additionalProperties: false, required: ["tarefa", "executor", "estado", "projeto"], properties: {
    tarefa: { type: ["string", "null"], description: "id da tarefa, ex.: TSK-20261221-EPWFC3" },
    executor: { type: ["string", "null"], description: "ex.: dev1-claude, desenvolvedor-2" },
    estado: { type: ["string", "null"], description: "ex.: atribuida, aguardando_aprovacao, erro" },
    projeto: { type: ["string", "null"] } } },
};
export const FERRAMENTAS = [{
  type: "function", name: "propor_memoria", strict: true,
  description: "Propõe um item para a memória permanente do Solutions. Fica PENDENTE até o Renato aprovar.",
  parameters: { type: "object", additionalProperties: false, required: ["escopo", "tipo", "texto"], properties: {
    escopo: { type: "string", description: "global | projeto:<id> | demanda:<protocolo>" },
    tipo: { type: "string", enum: ["regra", "decisao", "contexto", "preferencia", "fato"] },
    texto: { type: "string", description: "o item, em uma frase, com as palavras do Renato" } } },
}, FERRAMENTA_MAESTRO, {
  type: "function", name: "buscar_memoria", strict: true,
  description: "Busca SÓ DE LEITURA na memória de longo prazo do Solutions (memória aprovada, regras, demandas, conversas, documentos, propostas, tarefas) por assunto, período e pessoa, com a origem de cada registro. Vigente vem primeiro.",
  parameters: { type: "object", additionalProperties: false, required: ["consulta", "desde", "ate", "pessoa"], properties: {
    consulta: { type: "string", description: "assunto em palavras simples" },
    desde: { type: ["string", "null"], description: "AAAA-MM-DD" }, ate: { type: ["string", "null"], description: "AAAA-MM-DD" },
    pessoa: { type: ["string", "null"] } } },
}];

/** v1.8: palavras que não justificam buscar (cumprimento, agradecimento, confirmação curta) */
export const RE_TRIVIAL = /^\s*(oi|ol[aá]|bom dia|boa tarde|boa noite|obrigad[oa]|valeu|ok|okay|certo|blz|beleza|sim|n[aã]o|entendi|recebi|perfeito|show)\b[\s!.?,]*$/i;
/** v1.8: o texto que vira consulta (a última mensagem de quem pediu; nada se for trivial ou curta demais) */
export function consultaDe(ctx) {
  const t = [...(ctx.conversa || [])].reverse().find((h) => h.autor === "solicitante")?.texto || "";
  const c = t.replace(/\s+/g, " ").trim();
  return c.length < 12 || RE_TRIVIAL.test(c) ? null : c.slice(0, 300);
}
/** v1.8: a seção do pedido com o que a busca recuperou (sem repetir o que já está na memória aprovada do contexto) */
export function textoRecuperado(rec, ctx) {
  if (rec === undefined || rec === null) return null;
  if (!rec || rec.status !== 200) return "RECUPERADO DA MEMÓRIA DE LONGO PRAZO: busca indisponível agora — não afirme nada antigo que não esteja acima.";
  const ja = new Set((ctx.memoria || []).map((m) => curto(m.texto, 400)));
  const itens = (rec.itens || []).filter((i) => !(i.fonte === "memoria" && i.vigente && ja.has(curto(i.trecho, 400))));
  if (!itens.length) return "RECUPERADO DA MEMÓRIA DE LONGO PRAZO: nada encontrado sobre o assunto desta mensagem" + (rec.total ? " além do que já está acima." : ". Se perguntarem algo antigo, diga que não há registro.");
  const L = ["RECUPERADO DA MEMÓRIA DE LONGO PRAZO (achado pelo assunto da mensagem; vigente prevalece; cite origem e data):"];
  for (const i of itens.slice(0, 6)) L.push(`- [${i.vigente ? "VIGENTE" : String(i.situacao || "histórico").toUpperCase()}] ${i.fonte}${i.protocolo ? " · protocolo " + i.protocolo : ""} · ${curto(i.origem, 90)} · ${i.data || bahia(i.em) || "sem data"} (Bahia) · ${i.projeto}: ${curto(i.trecho, 320)}`);
  if (rec.total > itens.length) L.push(`(${rec.total} registros no total sobre o assunto; use buscar_memoria para ver mais, se disponível)`);
  return L.join("\n");
}

const curto = (x, n) => String(x ?? "").replace(/\s+/g, " ").trim().slice(0, n);
/** v1.8.1: horário da Bahia (UTC-3, sem horário de verão) em dd/mm/aaaa hh:mm */
export const bahia = (t) => { const d = Date.parse(t); if (!Number.isFinite(d)) return null; const x = new Date(d - 3 * 3600e3).toISOString();
  return `${x.slice(8, 10)}/${x.slice(5, 7)}/${x.slice(0, 4)} ${x.slice(11, 16)}`; };
const quando = (t) => bahia(t) ? bahia(t) + " (Bahia)" : "sem registro";
/** v1.6: o painel (porta joana_integral_painel 'painel') em texto curto; sem painel, uma linha dizendo que não há — a Joana nunca supõe */
export function textoPainel(pn) {
  if (!pn || pn.status !== 200) return { regras: "(indisponíveis agora)", painel: "PAINEL DO SOLUTIONS: indisponível agora — não afirme nada sobre o Maestro, a equipe ou as demandas." };
  const regras = (pn.regras || []).map((r) => `- ${curto(r.titulo, 120)}: ${curto(r.texto, 1200)}`).join("\n") || "(nenhuma vigente)";
  const L = [`PAINEL DO SOLUTIONS (retrato de ${quando(pn.em)}):`];
  if (pn.maestro) {
    const pe = Object.entries(pn.maestro.por_estado || {}).map(([k, v]) => `${k} ${v}`).join(", ");
    L.push(`Maestro (PTS) — tarefas por estado: ${pe || "nenhuma"}; última atualização ${quando(pn.maestro.ultima_atualizacao)}.`);
    for (const t of pn.maestro.abertas || []) L.push(`- ${t.id} · ${t.projeto} · ${t.estado} · executor ${t.executor || "?"}${t.revisor ? " · revisor " + t.revisor : ""}${t.demanda ? " · demanda " + t.demanda : ""} · ${quando(t.atualizado)} · ${curto(t.titulo, 120)}${t.bloqueio ? " · BLOQUEIO: " + curto(t.bloqueio, 160) : ""}`);
  } else L.push("Maestro (PTS): sem dados neste ambiente.");
  if (pn.equipe) { L.push("Equipe/agentes no Maestro (situação · último sinal):"); for (const a of pn.equipe) L.push(`- ${a.id}: ${a.ativo ? "" : "inativo · "}${a.situacao || "?"} · ${a.modo || "?"} · ${quando(a.ultimo_sinal)}`); }
  if (pn.demandas) { L.push("Demandas abertas (mais recentes):"); for (const d of pn.demandas) L.push(`- #${d.id} · ${d.projeto} · ${d.status}${d.prioridade ? " · " + d.prioridade : ""} · ${curto(d.titulo, 120)}`); }
  if (pn.sugestoes_maestro) L.push(`Sugestões do Maestro pendentes: ${pn.sugestoes_maestro.length}.`);
  // v1.7: o que a Joana do ChatGPT lê pelo MCP (ferramentas arquitetura e projetos) e o que aconteceu nos últimos 14 dias
  if (pn.projetos) L.push("Projetos: " + pn.projetos.map((p) => `${p.id} (${curto(p.nome, 60)}${p.versao != null ? " v" + p.versao : ""}${p.ativo === false ? ", inativo" : ""})`).join("; ") + ".");
  if (pn.documentos) {
    L.push("Documentos de referência: " + (pn.documentos.lista || []).map((d) => `${d.chave} (v${d.versao}, ${quando(d.atualizado)})`).join("; ") + ".");
    if (pn.documentos.arquitetura_atual) L.push("Arquitetura registrada (documento arquitetura-atual; pode estar desatualizado — veja a data): " + curto(pn.documentos.arquitetura_atual, 2500));
  }
  if (pn.historico && pn.historico.length) { L.push("Linha do tempo (14 dias, mais recente primeiro):"); for (const h of pn.historico) L.push(`- ${quando(h.em)} · ${h.fonte} · ${curto(h.ref, 40)} · ${curto(h.tipo, 30)} · ${curto(h.quem, 30)} · ${curto(h.texto, 140)}`); }
  if (pn.memoria_pendente) L.push(`Memória pendente de aprovação do Renato: ${pn.memoria_pendente} itens (não valem até ele aprovar).`);
  return { regras, painel: L.join("\n") };
}

/** instruções + entrada do modelo a partir do contexto (memória ativa primeiro, depois a conversa) */
/** v1.7: camada profunda (opcional, desligada por padrão): coordenação, estratégia, distribuição e pedidos longos vão ao modelo maior
 *  quando o Renato o configurar (joana_memoria.config modelo_profundo); o resto continua no modelo rápido. */
export const RE_PROFUNDO = /\b(maestro|distribu|coorden|estrat|arquitet|prioridad|planej|decid|decis|encaminh|equipe|desenvolvedor|d[1-9]\b|prazo|cronograma|custo|or[cç]amento|riscos?)/i;
export function escolherModelo(ctx, painel) {
  const prof = painel?.modelos?.profundo, ultima = [...(ctx.conversa || [])].reverse().find((h) => h.autor === "solicitante")?.texto || "";
  if (prof && (RE_PROFUNDO.test(ultima) || ultima.length > 400)) return { modelo: prof, esforco: painel.modelos.esforco_profundo || "low", camada: "profunda" };
  return { modelo: ctx.modelo, esforco: ctx.esforco, camada: "rapida" };
}
/** v1.8.2: sem ferramentas (caminho rápido, joana_memoria.config ferramentas = false), as instruções não mandam usar ferramenta nenhuma */
export const SEM_FERRAMENTAS = "Nesta resposta não há ferramentas: tudo o que foi lido (estado operacional, painel, memória, busca) já está acima. Não diga que vai consultar nem peça para consultar.";
export function instrucoes(comFerramentas = true) {
  if (comFerramentas) return INSTRUCOES_BASE;
  return INSTRUCOES_BASE.split("\n").map((l) => l.replace(", buscar_memoria) já estão autorizadas", ") já estão autorizadas").replace(/ Se o painel não bastar e a ferramenta consultar_maestro estiver disponível, use-a\./, "")
    .replace(/; use buscar_memoria para ver mais, se disponível/, "")
    .replace(/ \(memória, regras, demandas, conversas, documentos, propostas, tarefas\)\./, " (memória, regras, demandas, conversas, documentos, propostas, tarefas).")
    .replace(/ Se precisar ir mais fundo \(outro assunto, período ou pessoa\) e a ferramenta buscar_memoria estiver disponível, use-a\./, " Se precisar de algo que não veio, diga o que falta.")
    .replace(/^Quando o Renato definir uma regra permanente,.*$/, "Quando o Renato definir uma regra permanente, diga que ela precisa ser registrada e aprovada no Estúdio para valer (nesta resposta você não registra)."))
    .join("\n") + "\n" + SEM_FERRAMENTAS;
}
const ag = (x) => ({ "dev1-claude": "D1", "desenvolvedor-2": "D2", "desenvolvedor-3": "D3" })[x] || x;
/** r2 (M-2): validade da ordem no momento da leitura. Sem o dado, "desconhecida" — nunca se supõe vigente */
export function validade(o, lidoEm) {
  const exp = Date.parse(o?.expira_em), lido = Date.parse(lidoEm);
  if (o?.vencida === true || (Number.isFinite(exp) && Number.isFinite(lido) && exp <= lido)) return "vencida";
  if (Number.isFinite(exp) && (o.vencida === false || Number.isFinite(lido))) return "vigente";
  return o?.vencida === false && o.expira_em === null ? "sem_prazo" : "desconhecida";
}
const textoValidade = (o, lidoEm) => ({ vigente: `válida até ${quando(o.expira_em)}`, vencida: `venceu em ${quando(o.expira_em)}`, sem_prazo: "sem prazo de validade registrado",
  desconhecida: "validade não informada pela leitura (não afirme que está vigente)" })[validade(o, lidoEm)];
const MAX_ABERTAS_TEXTO = 8;
export const SEM_JANELA_ANTIGA = "Nenhuma janela aberta agora: nenhum desenvolvedor pode ser acionado até o Renato abrir uma.";   // sem a peça das janelas, continua valendo
/** v1.8.2: o estado operacional real (public.joana_integral_estado) em texto; sem ele, uma linha dizendo que não há — a Joana nunca supõe */
export function textoEstado(e) {
  if (e === undefined) return null;
  if (!e || e.status !== 200) return "ESTADO OPERACIONAL DA CENTRAL: indisponível agora — não afirme ordem nem fase de nenhum desenvolvedor; diga que a leitura falhou.";
  if (!e.autorizado) return "ESTADO OPERACIONAL DA CENTRAL: não disponível para quem abriu este pedido (só para o titular). Não informe ordens nem fases.";
  const L = [`ESTADO OPERACIONAL DA CENTRAL (lido em ${quando(e.lido_em)}; fonte: ${curto(e.fonte, 160)}):`];
  const curso = e.em_curso || [], conc = e.ultimas_concluidas || [], ags = [...new Set([...(e.agentes || []).map((a) => a.agente), ...curso.map((o) => o.para), ...conc.map((o) => o.para)])].sort();
  for (const a of ags) {
    const venc = (o) => validade(o, e.lido_em) === "vencida";
    const c = curso.filter((o) => o.para === a).sort((x, y) => venc(x) - venc(y)), u = conc.filter((o) => o.para === a), st = (e.agentes || []).find((x) => x.agente === a);
    const atual = c.length ? c.map((o) => `${venc(o) ? `ORDEM VENCIDA ${o.codigo} (${textoValidade(o, e.lido_em)}; não é ordem vigente, mas não foi encerrada na Central) · fase real registrada:` : `ORDEM ATUAL ${o.codigo} ·`} estado ${o.estado}${o.ultima_fase ? " · última fase " + o.ultima_fase.fase + " às " + quando(o.ultima_fase.em) : " · sem fase do agente ainda"} · tarefa ${o.tarefa || "—"}${venc(o) ? "" : " · " + textoValidade(o, e.lido_em)}`).join("; ")
      : "nenhuma ordem em curso agora" + (u[0] ? ` · última concluída ${u[0].codigo} às ${quando(u[0].concluida_em)} · tarefa ${u[0].tarefa || "—"}` : "");
    L.push(`- ${ag(a)} (${a}): ${atual}${u.length > 1 && c.length ? ` · última concluída ${u[0].codigo} às ${quando(u[0].concluida_em)}` : ""}${u.length > 1 && !c.length ? ` · antes: ${u[1].codigo} às ${quando(u[1].concluida_em)}` : ""}${st ? ` · pode receber ordem agora: ${st.pode_emitir_agora ? "sim" : "não"} (${curto(st.motivo, 120)})` : ""}`);
  }
  if (e.janela) L.push(`Janela ${e.janela.ordem} até ${quando(e.janela.fim)} (${e.janela.minutos_restantes} min restantes) · por desenvolvedor: ${Object.entries(e.janela.agentes || {}).map(([k, v]) => ag(k) + " " + v).join(", ") || "—"}.`);
  else L.push(SEM_JANELA_ANTIGA);
  // r2 (M-1): vigentes e mais novas primeiro; se algo ficou de fora (aqui ou no banco), ou se o total não veio, o texto diz
  const vencA = (o) => validade(o, e.lido_em) === "vencida", abertas = [...(e.abertas_recentes || [])].sort((x, y) => vencA(x) - vencA(y) || (Date.parse(y.criada_em) || 0) - (Date.parse(x.criada_em) || 0));
  const total = Number.isInteger(e.abertas_recentes_total) ? e.abertas_recentes_total : null, mostradas = Math.min(abertas.length, MAX_ABERTAS_TEXTO);
  for (const o of abertas.slice(0, MAX_ABERTAS_TEXTO)) L.push(`- aberta ${o.codigo} · ${ag(o.para)} · ${o.estado}${vencA(o) ? " (vencida)" : ""} · ${textoValidade(o, e.lido_em)} · tarefa ${o.tarefa || "—"} · última fase ${o.ultima_fase?.fase || "—"} às ${quando(o.ultima_fase?.em)}`);
  if (total === null) L.push("(LISTA DE ABERTAS POSSIVELMENTE INCOMPLETA: a leitura não informou o total das últimas 48 h. Não afirme que não há outra ordem aberta.)");
  else if (total > mostradas) L.push(`(LISTA DE ABERTAS INCOMPLETA: ${mostradas} de ${total} ordens pendentes/impedidas das últimas 48 h${Number.isInteger(e.abertas_recentes_vigentes) ? `, ${e.abertas_recentes_vigentes} delas não vencidas` : ""}. Não afirme que uma ordem não existe por não estar aqui; diga que a lista está cortada.)`);
  if (e.abertas_antigas) L.push(`(${e.abertas_antigas} ordens pendentes/impedidas com mais de 48 h: antigas, não são a ordem atual de ninguém.)`);
  const pend = e.memoria_pendente || [];
  L.push(pend.length ? "PROPOSTAS DE MEMÓRIA PENDENTES (ainda NÃO valem; cite #id, data e PENDENTE):" : "PROPOSTAS DE MEMÓRIA PENDENTES: nenhuma no escopo deste pedido.");
  for (const m of pend) L.push(`- #${m.id} [${m.escopo}] ${m.tipo} · proposta por ${curto(m.proposto_por, 30)} em ${quando(m.em)} · PENDENTE: ${curto(m.texto, 600)}`);
  return L.join("\n");
}
/** v1.8.2: resposta que pede autorização para LEITURA (que já está autorizada e feita) é refeita uma vez */
export const RE_PEDE_LEITURA = /\b(posso|devo|quer que eu|deseja que eu|gostaria que eu|me autoriza(?:r)? a|autoriza(?:r)? (?:a )?(?:minha )?|preciso da sua autoriza[cç][aã]o para|com sua autoriza[cç][aã]o,? (?:eu )?)\s*(?:a\s+)?(consult|verific|verifiq|ler\b|leia|buscar|busque|olhar|checar|cheque|pesquis|levant|puxar|trazer)/i;
export const REFAZER = "A resposta anterior pediu autorização para uma LEITURA. Leitura não precisa de autorização e já foi feita: refaça a resposta usando só o que está no contexto, sem perguntar se pode consultar.";
export function montarPedido(ctx, painel = undefined, recuperado = undefined, estado = undefined, opcoes = {}) {
  const mem = (ctx.memoria || []).map((m) => `- [${m.escopo}] ${m.tipo}: ${m.texto}`).join("\n");
  // v1.6: parte fixa primeiro (instruções + regras) para o provedor reaproveitar o prefixo; depois memória, painel e o pedido
  const tp = painel === undefined ? null : textoPainel(painel);
  const comF = opcoes.ferramentas !== false, te = ((t) => (t && opcoes.encaminhar?.janelas ? t.replace(SEM_JANELA_ANTIGA, "Nenhuma janela aberta agora (o que isso significa está na seção JANELAS).") : t))(textoEstado(estado)), corte = (ctx.conversa || []).length >= 30 ? `\n(A conversa acima começa na mensagem ${ctx.conversa[0]?.seq}: o que veio antes não está aqui; use a memória e diga se faltar.)` : "";
  const en = opcoes.encaminhar, tEnc = en?.fora ? FORA : textoEncaminhamentos(en);
  let ins = instrucoes(comF); if (en) { ins = ins.replace(LINHA_SEM_ACAO, LINHA_ENCAMINHAR); if (en.missao?.oferecer) ins = ins.replace(SEM_FERRAMENTAS, "Nesta resposta a única ferramenta é planejar_missao; tudo o que foi lido já está acima. Não diga que vai consultar nem peça para consultar."); if (en.oferecer) ins = ins.replace(SEM_FERRAMENTAS, "Nesta resposta a única ferramenta é encaminhar_desenvolvimento; tudo o que foi lido já está acima. Não diga que vai consultar nem peça para consultar."); }
  const instructions = ins + (tp ? "\n\nREGRAS VIGENTES DO ECOSSISTEMA:\n" + tp.regras : "") +
    "\n\nMEMÓRIA APROVADA PELO RENATO (vale acima de tudo):\n" + (mem || "(vazia)") + (te ? "\n\n" + te : "") + ((x) => (x ? "\n\n" + x : ""))(textoRegistros(opcoes.registros)) + (tp ? "\n\n" + tp.painel : "") +
    ((tr) => (tr ? "\n\n" + (comF ? tr : tr.replace(/; use buscar_memoria para ver mais, se disponível/, "")) : ""))(textoRecuperado(recuperado, ctx)) +
    (tEnc ? "\n\n" + tEnc : "") + `\n\nPEDIDO ${ctx.protocolo} · projeto ${ctx.projeto} · situação ${ctx.situacao} · tarefas ligadas: ${(ctx.tarefas || []).join(", ") || "nenhuma"}` +
    `\nQuem fala: ${ctx.solicitante_nome}. Protocolo para escopo de demanda: demanda:${ctx.protocolo}.` + corte;
  const input = (ctx.conversa || []).map((h) => ({
    role: h.autor === "joana" ? "assistant" : "user",
    content: h.autor === "joana" || h.autor === "solicitante" ? h.texto : `[${h.tipo} · ${h.autor}] ${h.texto}`,
  }));
  const m = painel === undefined ? { modelo: ctx.modelo, esforco: ctx.esforco } : escolherModelo(ctx, painel);
  return { model: m.modelo, instructions, input, tools: [...(comF ? FERRAMENTAS : []), ...(en?.oferecer ? [FERRAMENTA_ENCAMINHAR] : []), ...(en?.missao?.oferecer ? [ferramentaMissao(en.missao.unica)] : [])], stream: true, store: false, max_output_tokens: 1200, reasoning: { effort: m.esforco || "low" } };
}

/** idem da resposta: determinístico por mensagem (o 'responder' do Estúdio exige ^[a-z]{3}-[0-9a-f]{24}$ e não duplica) */
export async function idemDe(protocolo, seq, sha256hex) { return "jin-" + (await sha256hex(`${protocolo}|${seq}`)).slice(0, 24); }

/**
 * @param msg {protocolo, seq}
 * @param dep { rpc(fn, args), modelo(pedido) → AsyncIterable<evento SSE da Responses API>, sha256hex(t), agora() → ms }
 */
export async function responder(msg, dep) {
  const t0 = dep.agora(), r = (op, p) => dep.rpc("joana_integral", { op, p });
  // v1.6: o painel é lido EM PARALELO com o contexto (só leitura); falha do painel não impede a resposta, vira aviso no texto
  // v1.8.2: o estado operacional real (identidade e projeto do pedido, conferidos no banco) também entra em paralelo, antes do modelo
  const lerRegistros = (tarefas) => dep.rpc("joana_integral_registros", { p: { protocolo: msg.protocolo, seq: msg.seq, ...(tarefas ? { tarefas } : {}) } });
  const [ctx, painel, estado, registros] = await Promise.all([r("contexto", { protocolo: msg.protocolo, seq: msg.seq }),
    dep.rpc("joana_integral_painel", { op: "painel", p: {} }).catch((e) => ({ status: 500, erro: String(e?.message || e) })),
    dep.rpc("joana_integral_estado", { p: { protocolo: msg.protocolo, seq: msg.seq } }).catch((e) => ({ status: 500, erro: String(e?.message || e) })),
    lerRegistros().catch((e) => ({ status: 500, erro: String(e?.message || e) }))]);
  if (ctx.status !== 200) return { feito: false, motivo: `contexto ${ctx.status}: ${ctx.erro}` };
  if (!ctx.ligada) return { feito: false, motivo: "Joana integral desligada" };
  const base = { protocolo: msg.protocolo, seq: msg.seq };
  if (Number(ctx.gasto_hoje_usd) >= Number(ctx.teto_dia_usd)) {
    await r("rascunho", { ...base, texto: "", erro: `limite de gasto do dia atingido (US$ ${ctx.teto_dia_usd})` });
    return { feito: false, motivo: "teto diário" };
  }
  // v1.8: a busca de longo prazo (só leitura, só o projeto do pedido + global) corre junto com o 1º rascunho; falha vira aviso no texto
  const consulta = consultaDe(ctx), busca = (p) => dep.rpc("joana_memoria_busca", { op: "buscar", p: { ...p, excluir_protocolo: msg.protocolo, projetos_permitidos: [String(ctx.projeto || "").toLowerCase()].filter(Boolean) } })
    .catch((e) => ({ status: 500, erro: String(e?.message || e) }));
  const [, recuperado] = await Promise.all([r("rascunho", { ...base, texto: "" }),   // a tela já mostra "Joana escrevendo…"
    consulta ? busca({ consulta, limite: 6, vigentes_primeiro: true }) : Promise.resolve(undefined)]);
  // v1.8.3: classifica a mensagem e lê o que já está registrado para ela; a reentrega termina o que começou, sem registrar de novo
  const pedidoTexto = (ctx.conversa || []).find((h) => h.seq === msg.seq)?.texto || "", lidoEnc = dep.encaminhar ? await dep.encaminhar.preparar(base, pedidoTexto, ctx.conversa || []) : null;   // r5: a conversa decide se um "sim" confirma o pedido anterior
  const enc = lidoEnc?.ligado === false && !lidoEnc.resultado ? null : lidoEnc;   // A-1: desligado e sem ação pedida, tudo segue como na r2
  const soRecebida = neutra(pedidoTexto, true) && !enc?.resultado && !enc?.oferecer && !enc?.seguiu;   // só confirmar: sem modelo, sem histórico, sem custo
  if (enc?.classe === "consulta" && !enc.resultado && !enc.oferecer && !enc.seguiu && !enc.janelas && !enc.indisponivel && !sobreEstado(pedidoTexto, enc.itens)) enc.fora = true;
  const pedido = montarPedido(ctx, anotarPainel(painel, registros), recuperado, estado, { registros, ferramentas: dep.ferramentas !== false, encaminhar: enc });
  let resultado = enc?.resultado ?? null, refezReg = false, refezAcao = false, refezConf = false;
  const codigos = (...x) => new Set(JSON.stringify(x).match(/\b(?:ORD-\d{8}-[0-9A-Z]{8}|TSK-\d{8}-[0-9A-Z]{6})\b/g) || []);
  // o que o banco devolveu nesta resposta, inclusive pelas ferramentas e pelos avisos da Central na conversa; texto de pessoa ou da própria Joana não prova
  const lidos = () => [painel, registros, estado, recuperado, enc?.itens, resultado, (ctx.conversa || []).filter((h) => !["joana", "solicitante"].includes(h.autor)), extra.filter((x) => x.type === "function_call_output")];
  const ordensLidas = ["em_curso", "abertas_recentes", "ultimas_concluidas"].flatMap((k) => (estado?.[k] || []).map((o) => ({ codigo: o.codigo, para: o.para, estado: o.estado || "concluida" }))).concat(ordensDe(registros));
  const fatos = () => { const comprovados = codigos(...lidos()), conhecidos = codigos(pedido.instructions, ctx.conversa, lidos()), D = resultado?.desistencia;
    return { prova: prova(resultado), comprovados, conhecidos, leitura: { classe: enc.classe, texto: pedidoTexto, itens: [resultado?.item, ...(D?.canceladas || []), ...(D?.ativas || []), ...(enc.itens || [])].filter(Boolean), ordens: ordensLidas,
      estadosLidos: estadosLidos(...lidos()), trechos: trechosLidos(...lidos()), estadoLido: estado?.status === 200 && !!estado.autorizado, temOrdem: [...conhecidos].some((c) => c.startsWith("ORD-")), temTarefa: [...conhecidos].some((c) => c.startsWith("TSK-")), ligadas: (ctx.tarefas || []).length } }; };
  const fatosD2 = () => { const f = fatos(), t = (l) => (l || []).map((o) => (o?.para === "desenvolvedor-2" ? { ...o, para: "dev1-claude" } : o)); f.leitura = { ...f.leitura, texto: citado(f.leitura.texto), ordens: t(f.leitura.ordens) }; return f; };
  let texto = "", ultimo = 0, primeiro = null, tin = 0, tout = 0, extra = [], refeita = false;
  const salvar = async (forcar) => { if (forcar || dep.agora() - ultimo >= PAUSA_RASCUNHO_MS) { ultimo = dep.agora(); await r("rascunho", { ...base, texto: texto.slice(0, MAX_TEXTO) }); } };
  try {
    const direto = soRecebida || (enc?.classe === "retomar" && !!resultado?.item?.ordem?.acionada_em && !resultado.incerto) || !!(resultado?.confirmar || resultado?.recusa || (resultado?.item?.tarefa && !resultado.item.ordem));   // L-1
    for (let rodada = direto ? MAX_RODADAS_FERRAMENTA + 1 : 0; rodada <= MAX_RODADAS_FERRAMENTA; rodada++) {
      const chamadas = [];
      for await (const ev of dep.modelo({ ...pedido, input: [...pedido.input, ...extra] })) {
        if (ev.type === "response.output_text.delta") { texto += ev.delta; if (primeiro === null) primeiro = dep.agora() - t0; await salvar(false); }
        else if (ev.type === "response.output_item.done" && ev.item?.type === "function_call") chamadas.push(ev.item);
        else if (ev.type === "response.completed") { tin += ev.response?.usage?.input_tokens ?? 0; tout += ev.response?.usage?.output_tokens ?? 0; }
        else if (ev.type === "response.failed" || ev.type === "error") throw new Error(ev.response?.error?.message || ev.message || "falha do modelo");
      }
      if (!chamadas.length) {
        // v1.8.2: pediu autorização para leitura? refaz uma vez (o rascunho só cresce; o texto final substitui)
        if (!refeita && RE_PEDE_LEITURA.test(texto)) { refeita = true; extra.push({ role: "assistant", content: texto }, { role: "user", content: REFAZER }); texto = ""; rodada--; continue; }
        // v1.8.3: ação já pedida não vira pergunta; ação sem prova não vira afirmação. Cada uma é refeita uma vez
        const refazer = (com) => { extra.push({ role: "assistant", content: texto }, { role: "user", content: com }); texto = ""; rodada--; };
        if (!resultado && !enc?.oferecer && (!enc || enc.classe === "consulta") && !refezReg && contradicoes(texto, registros, foco(registros, pedidoTexto)).length) { refezReg = refezAcao = true; refazer(refazerRegistro(registros, foco(registros, pedidoTexto))); continue; }
        if (enc?.oferecer && !resultado && !refezConf && RE_PEDE_CONFIRMACAO.test(texto)) { refezConf = true; refazer(REFAZER_CONFIRMACAO); continue; }
        if (enc && !refezAcao && promessas(citado(texto), fatosD2()).length) { refezAcao = true; refazer(REFAZER_PROMESSA); continue; }
        break;
      }
      for (const c of chamadas) {
        let saida;
        if (c.name === "propor_memoria") {
          let a; try { a = JSON.parse(c.arguments || "{}"); } catch { a = {}; }
          const x = await r("propor", { escopo: a.escopo, tipo: a.tipo, texto: a.texto, origem_ref: `${msg.protocolo}#${msg.seq}` }).catch((e) => ({ status: 500, erro: String(e.message || e) }));
          saida = x.status === 201 ? { item: x.item, situacao: "pendente de aprovação do Renato" } : { erro: x.erro || "recusado" };
        } else if (c.name === "consultar_maestro") {
          let a; try { a = JSON.parse(c.arguments || "{}"); } catch { a = {}; }
          saida = await dep.rpc("joana_integral_painel", { op: "consulta", p: { tarefa: a.tarefa ?? null, executor: a.executor ?? null, estado: a.estado ?? null, projeto: a.projeto ?? null } })
            .catch((e) => ({ status: 500, erro: String(e?.message || e) }));
          saida = await comRegistros(saida, lerRegistros);
        } else if (c.name === "buscar_memoria") {
          let a; try { a = JSON.parse(c.arguments || "{}"); } catch { a = {}; }
          saida = await busca({ consulta: String(a.consulta || "").slice(0, 300), desde: a.desde ?? null, ate: a.ate ?? null, pessoa: a.pessoa ?? null, limite: 8 });
        } else if (c.name === "planejar_missao" && enc?.missao?.oferecer) {
          let a; try { a = JSON.parse(c.arguments || "{}"); } catch { a = {}; }
          if (!resultado) resultado = await dep.encaminhar.missao(base, a, enc.missao.autorizacao, enc.missao.unica === true);   // uma vez por mensagem
          saida = { registro: recibo(resultado), aviso: "é tudo o que está confirmado; o registro entra sozinho no fim da resposta" };
        } else if (c.name === "encaminhar_desenvolvimento" && enc?.oferecer) {
          let a; try { a = JSON.parse(c.arguments || "{}"); } catch { a = {}; }
          if (!resultado) resultado = await dep.encaminhar.executar({ ...base, seq: enc.confirmado?.seq ?? base.seq, autorizacao: enc.autorizacao }, a);   // uma vez por mensagem; r5: o "sim" registra o pedido que confirmou
          saida = { registro: recibo(resultado), aviso: "é tudo o que está confirmado; o registro entra sozinho no fim da resposta" };
        } else saida = { erro: "ferramenta desconhecida" };
        extra.push({ type: "function_call", call_id: c.call_id, name: c.name, arguments: c.arguments }, { type: "function_call_output", call_id: c.call_id, output: JSON.stringify(saida) });
      }
    }
    texto = soRecebida ? confirmar(pedidoTexto) : enc?.fora ? soDaMensagem(texto) : texto.trim();
    const conferido = direto ? null : await conferirEstado(texto, { estado, registros, itens: enc?.itens || [], ler: lerRegistros }); if (conferido) texto = conferido.texto;
    if (enc && !soRecebida) {   // v1.8.3: o que ficou sem prova sai; o registro é escrito aqui, com o que o banco confirmou
      if (resultado?.confirmar || resultado?.recusa || (resultado?.item?.tarefa && !resultado.item.ordem)) texto = ""; // decisão de registro: só o recibo do servidor, nunca uma justificativa inventada pelo modelo
      const antes = texto; { const c = citado(texto); if (c === texto) texto = cortarPromessas(texto, fatosD2()); else { const k = cortarPromessas(c, fatosD2()); if (k !== c) texto = k; } } const recusou = texto !== antes;
      const estadoReal = enc.itens?.[0] && /cancel|encaminh|emitid|acionad|\bd1\b/i.test(pedidoTexto) && /cancelad|cancelamento|encaminhad|emitid|acionad|com o d1/i.test(texto) ? recibo({ item: enc.itens[0] }) : null;
      // r4 R-3: afirmação recusada nunca deixa só a frase genérica; entra o que o registro mostra
      // r5 R-3 (correção do D3): consulta com encaminhamento registrado leva SEMPRE o estado real, sem depender de reconhecer a frase do modelo;
      //   sem nada registrado, leva quando a resposta fala de encaminhamento, ordem, D1 ou cancelamento
      const consulta = !resultado && !enc.oferecer && ["consulta", "retomar"].includes(enc.classe) && ((enc.itens?.length && !enc.fora) || RE_FALA_ENC.test(semAcentoN(texto)));
      const real = recusou || consulta ? situacaoReal(enc) : null, nada = enc.oferecer ? "Registro: nada foi encaminhado nesta mensagem." : enc.missao?.oferecer && !resultado ? "Registro: a missão não foi registrada nesta mensagem; repita a missão se ainda quiser." : null;
      const reg = recibo(resultado) || (nada && real && enc.itens?.length ? nada + "\n" + real : nada) || real || estadoReal || (texto.length < 3 ? "Nada foi encaminhado nesta mensagem." : null);
      if (reg) texto = (texto.slice(0, MAX_TEXTO - reg.length - 2).trim() + "\n\n" + reg).trim();
    }
    if (!resultado && !enc?.oferecer && (!enc || enc.classe === "consulta")) texto = fechar(texto, registros, pedidoTexto, { itens: enc?.itens || [], max: MAX_TEXTO });
    if (conferido) texto = porEstado(texto, conferido.linhas, MAX_TEXTO);
    if (texto.length < 3) throw new Error("o modelo não produziu texto");
    if (texto.length > MAX_TEXTO) texto = texto.slice(0, MAX_TEXTO - 40) + "\n[resposta cortada no limite de 4000 caracteres]";
    const idem = await idemDe(msg.protocolo, msg.seq, dep.sha256hex);
    // v1.3 (C-1 do D8): responde_a liga a resposta à MENSAGEM (D4 v5.2+: a caixa não duplica; v4 ignora o campo) e, quando houver,
    // o login técnico de papel 'joana' (D4 v5.1+ CV-2). Já respondida por outro caminho: não grava nada e não é falha.
    const pr = { protocolo: msg.protocolo, idem, texto, responde_a: msg.seq };
    if (dep.login_mcp) pr.login_mcp = dep.login_mcp;
    const resp = await dep.rpc("estudio_joana", { op: "responder", p: pr });
    if (resp.status === 200 && resp.ja_respondida) {
      await r("rascunho", { ...base, texto: texto.slice(0, MAX_TEXTO), erro: "já respondida por outro caminho" }).catch(() => {});
      return { feito: false, motivo: "contexto 409: já respondida por outro caminho" };
    }
    if (![200, 201].includes(resp.status)) throw new Error(`responder ${resp.status}: ${resp.erro}`);
    await r("rascunho", { ...base, texto, final: true });
    const total = dep.agora() - t0;
    await r("uso", { ...base, modelo: pedido.model, tokens_entrada: tin, tokens_saida: tout, ms_primeiro: primeiro ?? total, ms_total: total });
    return { feito: true, ms_primeiro: primeiro, ms_total: total, tokens_entrada: tin, tokens_saida: tout, refeita, ...(enc ? { encaminhamento: { classe: enc.classe, estado: resultado?.item?.estado ?? resultado?.recusa?.codigo ?? (resultado?.desistencia ? "desistencia" : null), tarefa: resultado?.item?.tarefa ?? null, ordem: resultado?.item?.ordem?.codigo ?? null } } : {}), estado: estado?.status === 200 ? (estado.autorizado ? "titular" : "outro") : "indisponivel" };
  } catch (e) {
    await r("rascunho", { ...base, texto: texto.slice(0, MAX_TEXTO), erro: String(e.message || e).slice(0, 300) }).catch(() => {});
    return { feito: false, motivo: String(e.message || e) };
  }
}

/** leitor do streaming da Responses API (SSE "event:/data:") — usado pela função real; os testes usam um servidor que fala o mesmo formato */
export async function* lerSSE(corpo) {
  const dec = new TextDecoder(); let buf = "";
  for await (const pedaco of corpo) {
    buf += typeof pedaco === "string" ? pedaco : dec.decode(pedaco, { stream: true });
    let i; while ((i = buf.indexOf("\n\n")) >= 0) {
      const bloco = buf.slice(0, i); buf = buf.slice(i + 2);
      const dados = bloco.split("\n").filter((l) => l.startsWith("data:")).map((l) => l.slice(5).trim()).join("\n");
      if (!dados || dados === "[DONE]") continue;
      try { yield JSON.parse(dados); } catch { /* bloco inválido é ignorado */ }
    }
  }
}
export function modeloOpenAI(fetchFn, chave, url = "https://api.openai.com/v1/responses") {
  return async function* (pedido) {
    const r = await fetchFn(url, { method: "POST", headers: { authorization: `Bearer ${chave}`, "content-type": "application/json" }, body: JSON.stringify(pedido) });
    if (!r.ok) throw new Error(`OpenAI ${r.status}: ${(await r.text()).slice(0, 200)}`);
    yield* lerSSE(r.body);
  };
}
