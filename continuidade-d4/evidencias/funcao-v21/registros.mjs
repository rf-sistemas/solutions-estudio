// Registros reais por tarefa (D1, 26/12/2026, ORD-20261226-SPK1M337): o que a Joana nativa diz de uma tarefa sai das ordens da Central E do Maestro, juntos.
// JavaScript puro, sem credencial e sem escrita. A leitura é public.joana_integral_registros; a situação é calculada aqui, nunca pelo modelo.
export const MARCA_REGISTRO = "Registro (lido agora):";   // a mesma marca da linha que a nativa já escreve
const ag = (x) => ({ "dev1-claude": "D1", "desenvolvedor-2": "D2", "desenvolvedor-3": "D3" })[x] || x || "?";
const bahia = (t) => { const d = Date.parse(t); if (!Number.isFinite(d)) return "sem hora"; const x = new Date(d - 3 * 3600e3).toISOString(); return `${x.slice(8, 10)}/${x.slice(5, 7)}/${x.slice(0, 4)} ${x.slice(11, 16)} (Bahia)`; };
const norm = (t) => String(t ?? "").normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase();
const CURSO = ["acionada", "recebida", "em_execucao"], ABERTA = [...CURSO, "pendente", "impedida"], INICIAL = ["criada", "atribuida"], curto = (c) => String(c).slice(0, 7);
export const valido = (r) => r?.status === 200 && r.autorizado === true && Array.isArray(r.tarefas);

/** a situação de UMA tarefa pelas ordens dela. Só o que o registro prova: { texto, entregue, veredito, andamento } */
export function situacao(t) {
  const os = (t.ordens || []).filter((o) => ["executar", "auditar"].includes(o.tipo)), vale = os.find((o) => ABERTA.includes(o.estado) || o.estado === "concluida"), feita = os.find((o) => o.tipo === "executar" && o.estado === "concluida");
  const base = { entregue: !!feita, veredito: null, andamento: null };
  if (!vale) return { ...base, texto: os.length ? `nenhuma ordem vigente: a última, ${os[0].codigo} (${ag(os[0].para)}), está ${os[0].estado}` : t.ordens_total > (t.ordens || []).length ? "as ordens mais recentes não são de execução nem de auditoria; há outras mais antigas que não vieram nesta leitura" : "nenhuma ordem de execução emitida" };
  const quem = `ordem ${vale.codigo} (${ag(vale.para)}, ${vale.tipo}${vale.finalidade ? ", " + vale.finalidade : ""})`, antes = feita && feita !== vale ? `; antes, ${feita.codigo} (D1) concluida em ${bahia(feita.concluida_em)}` : "";
  const outras = os.filter((o) => o !== vale && ABERTA.includes(o.estado)), mais = outras.length ? `; também aberta: ${outras.map((o) => `${o.codigo} (${ag(o.para)}, ${o.estado})`).join(", ")}` : "";
  if (ABERTA.includes(vale.estado)) {
    const fase = vale.ultima_fase ? `, última fase ${vale.ultima_fase.fase} em ${bahia(vale.ultima_fase.em)}` : "", venc = vale.vencida ? `, VENCIDA desde ${bahia(vale.expira_em)} e não encerrada` : "";
    const como = vale.estado === "impedida" ? "IMPEDIDA" : vale.estado === "pendente" ? (vale.acionada_em ? "acionada, sem recebimento registrado" : "emitida, sem acionamento aceito") : "em andamento";
    return { ...base, andamento: CURSO.includes(vale.estado) ? vale.codigo : null, texto: `${quem} · estado na Central: ${vale.estado}, ${como}${fase}${venc}${antes}${mais}` }; }
  if (vale.tipo === "executar") return { ...base, texto: `${quem} · estado na Central: concluida em ${bahia(vale.concluida_em)}${vale.entrega ? `, entrega no commit ${curto(vale.entrega.commit)}` : ", sem linha de entrega legível"}; auditoria do D3 dessa entrega ainda não registrada${mais}` };
  // auditoria concluída: o veredito só vale autenticado, no formato fixo e sobre a entrega mais recente
  const p = vale.parecer, fim = `${quem} · estado na Central: concluida em ${bahia(vale.concluida_em)}`;
  if (!p) return { ...base, veredito: "ilegivel", texto: `${fim}, sem veredito no formato fixo (leia o parecer; não é aprovação nem pedido de correção confirmado)${antes}${mais}` };
  if (!p.autenticado) return { ...base, veredito: "ilegivel", texto: `${fim}, mas o parecer não foi confirmado pelo canal assinado do D3: não vale como veredito${antes}${mais}` };
  if (feita && feita.entrega?.commit !== p.commit) return { ...base, veredito: "outra_entrega", texto: `${fim}: ${p.veredito} sobre o commit ${curto(p.commit)}, que não é o da entrega registrada (${feita.entrega ? curto(feita.entrega.commit) : "sem commit legível"})${antes}${mais}` };
  return { ...base, veredito: p.veredito === "APROVADO" ? "aprovado" : "corrigir", texto: p.veredito === "APROVADO" ? `${fim}: D3 APROVOU a entrega do commit ${curto(p.commit)}${antes}. Homologar, mesclar e publicar continuam sendo decisão do titular${mais}` : `${fim}: D3 pediu CORREÇÃO da entrega do commit ${curto(p.commit)}${antes}; ordem de correção ainda não registrada${mais}` };
}
/** o estado do Maestro dito como ele é: um campo que não acompanha a ordem */
export function maestro(t, s = situacao(t)) { const atras = INICIAL.includes(t.estado_maestro) && (s.entregue || s.andamento || s.veredito); return `estado no Maestro: ${t.estado_maestro}${atras ? " (esse campo não acompanhou as ordens; vale a Central)" : ""}`; }
const linha = (t) => { const s = situacao(t); return `${t.tarefa}${t.titulo ? ` («${String(t.titulo).replace(/[«»\s]+/g, " ").trim().slice(0, 90)}»)` : ""}: ${s.texto} · ${maestro(t, s)}${t.ciclo ? ` · CICLO AUTOMÁTICO EM ESPERA: ${t.ciclo}` : ""}`; };   // L-2: o ciclo preso e como soltar

/** seção do pedido ao modelo. undefined = função sem a porta (nada muda); leitura que falhou é dita */
export function textoRegistros(r) {
  if (r === undefined || (r?.status === 200 && !r.autorizado)) return null;
  if (!valido(r)) return "REGISTROS REAIS POR TAREFA: leitura indisponível agora. Não diga que uma tarefa está parada, entregue ou aprovada só pelo estado do Maestro no painel; diga que a leitura falhou.";
  const L = [`REGISTROS REAIS POR TAREFA (Central e Maestro juntos, lidos em ${bahia(r.lido_em)}; valem sobre o estado da tarefa no painel e sobre o que foi dito antes nesta conversa). Para dizer se algo começou, foi entregue, auditado ou aprovado, use só estas linhas; o que não está aqui, diga que não está nesta leitura:`];
  for (const t of r.tarefas) L.push(`- ${t.citada ? "[CITADA] " : t.do_pedido ? "[DESTE PEDIDO] " : ""}${linha(t)}`);
  if (!r.tarefas.length) L.push("- nenhuma tarefa com ordem recente, citada ou deste pedido.");
  if (r.total > r.tarefas.length) L.push(`(LISTA INCOMPLETA: ${r.tarefas.length} de ${r.total} tarefas. Não afirme que outra não existe ou não andou.)`);
  return L.join("\n");
}
/** o painel com o estado do Maestro corrigido pela Central, na própria linha da tarefa. Devolve cópia */
export function anotarPainel(painel, r) {
  if (!valido(r) || !painel?.maestro?.abertas) return painel; const m = new Map(r.tarefas.map((t) => [t.tarefa, t]));
  const resumo = (t) => { const s = situacao(t); return s.andamento ? `ordem ${s.andamento} em andamento` : { aprovado: "entregue e aprovada pelo D3", corrigir: "D3 pediu correção", ilegivel: "auditada, veredito não confirmado", outra_entrega: "parecer de outra entrega" }[s.veredito] || (s.entregue ? "entregue pelo D1" : null); };
  return { ...painel, maestro: { ...painel.maestro, abertas: painel.maestro.abertas.map((a) => { const x = m.get(a.id) && resumo(m.get(a.id)); return x ? { ...a, estado: `${a.estado} no Maestro; na Central: ${x}` } : a; }) } };
}
/** ordens lidas, no formato que a trava de promessas do núcleo já usa */
export const ordensDe = (r) => (valido(r) ? r.tarefas.flatMap((t) => (t.ordens || []).map((o) => ({ codigo: o.codigo, para: o.para, estado: o.estado }))) : []);

const RE_ANDAMENTO = /\b(?:andamento|status|situacao|estado|pront[oa]s?|parecer|audit\w*|aprov(?:ou|ad[oa]s?)|termin(?:ou|aram|ad[oa]s?)|conclu(?:iu|iram|id[oa]s?)|entreg(?:ou|aram|ue|ues|a)|comec(?:ou|aram)|inici(?:ou|aram)|corrig(?:iu|ido|ida)|parad[oa]|novidades?|d1|d3|ordem|ordens|tarefas?)\b|\bcomo (?:esta|estao|ficou|anda|vai)\b|\be (?:o|a) pedido\b/;
/** de que tarefas o titular está falando: as citadas; sem citação, as deste pedido quando a pergunta é de andamento */
export function foco(r, pergunta) { if (!valido(r)) return []; const c = r.tarefas.filter((t) => t.citada); return (c.length ? c : RE_ANDAMENTO.test(norm(pergunta)) ? r.tarefas.filter((t) => t.do_pedido) : []).slice(0, 3); }

const NEG = /\b(?:nao|nem|nunca|sem|falta\w*|aguard\w*|espera\w*|quando|se|caso|apos|depois|antes|ate|precisa\w*|deve\w*|vai|sera|podera?|para)\b/;
const RE_FEITO = /\b(?:concluid[oa]|concluiu|terminou|finalizad[oa]|entregou|foi entregue|esta entregue|esta pront[oa])\b/, RE_PARADO = /\bnao (?:foi |esta |ha |houve |tem |teve )?(?:\w+ )?(?:entreg\w*|conclu\w*|termin\w*|inici\w*|comec\w*|execut\w*)|\b(?:aguarda\w*|esperando|falta) (?:o |a )?(?:inicio|execucao|entrega|d1 (?:comecar|iniciar|entregar))\b|\b(?:esta|segue|continua|permanece|so|apenas|ainda) (?:\w+ )?atribuida\b/;
const RE_APROVOU = /\b(?:aprovou|aprovad[oa]|apto|apta)\b/, frases = (t) => String(t).split(/(?<=[.!?;])(?=\s)|(?=\n)/);
const codigos = (f) => [...new Set(f.toUpperCase().match(/\b(?:TSK-\d{8}-[0-9A-Z]{6}|ORD-\d{8}-[0-9A-Z]{8})\b/g) || [])];
const afirma = (s, re) => { const m = re.exec(s); return !!m && !NEG.test(s.slice(0, m.index)); };
function desmente(f, t, ordem) {
  const s = norm(f), k = situacao(t), doMaestro = /\b(?:maestro|pts|registro)\b/.test(s);
  if (ordem) return ordem.estado === "concluida" ? RE_PARADO.test(s) || afirma(s, /\bem (?:andamento|execucao)\b/) : afirma(s, RE_FEITO);
  if (k.entregue && !k.andamento && RE_PARADO.test(s) && !doMaestro) return true;
  if (!k.entregue && afirma(s, RE_FEITO) && !/\baudit/.test(s)) return true;
  return k.veredito !== "aprovado" && /\b(?:d3|auditoria|auditor|parecer)\b/.test(s) && afirma(s, RE_APROVOU);
}
/** frases do modelo que o registro desmente. certas = citam um só código lido (podem sair do texto); as sem código só pedem que ele refaça */
export function contradicoes(texto, r, alvo = []) {
  if (!valido(r)) return []; const saida = [];
  for (const f of frases(texto)) { const c = codigos(f), donos = c.map((x) => r.tarefas.find((t) => t.tarefa === x || (t.ordens || []).some((o) => o.codigo === x)));
    if (donos.some((d) => !d) || new Set(donos).size > 1 || c.filter((x) => x.startsWith("ORD-")).length > 1) continue;   // código fora da leitura, ou mais de um assunto na frase: não julga
    const t = donos[0] ?? (alvo.length === 1 ? alvo[0] : null); if (!t) continue;
    const cod = c.find((x) => x.startsWith("ORD-")); if (desmente(f, t, cod && t.ordens.find((o) => o.codigo === cod))) saida.push({ frase: f, certa: c.length > 0 }); }
  return saida;
}
export const refazerRegistro = (r, alvo) => `A resposta anterior contradiz o registro da Central. Refaça dizendo só o que o registro mostra${alvo.length ? ": " + alvo.map(linha).join("; ") : " na seção REGISTROS REAIS POR TAREFA"}.`;
/** o fim da resposta a uma consulta: sai a frase desmentida e entra o registro, escrito pelo servidor. itens = encaminhamentos já lidos (a linha deles só sai se esta diz tudo) */
export function fechar(texto, r, pergunta, { itens = [], max = 4000 } = {}) {
  const citou = codigos(String(pergunta)).length > 0;
  if (r !== undefined && r?.status !== 200) return citou ? `${texto.slice(0, max - 160).trim()}\n\n${MARCA_REGISTRO} a leitura falhou agora; não é possível confirmar a situação do que você citou.`.trim() : texto;
  if (!valido(r)) return texto; const alvo = foco(r, pergunta), fora = contradicoes(texto, r, alvo).filter((x) => x.certa).map((x) => x.frase);
  if (!alvo.length && !fora.length) return texto;
  let t = frases(texto).filter((f) => !fora.includes(f)).join("");
  const ditas = alvo.length ? alvo : r.tarefas.filter((x) => fora.some((f) => codigos(f).some((c) => c === x.tarefa || x.ordens.some((o) => o.codigo === c)))).slice(0, 3);
  if (itens.length && itens.every((i) => i.tarefa && !i.suspensa && i.ordem?.acionada_em && i.estado !== "cancelada" && ditas.some((x) => x.tarefa === i.tarefa))) t = t.replace(/\n*Registro \(lido agora\): [^\n]*\s*$/, "");
  const reg = `${MARCA_REGISTRO} ${ditas.map(linha).join("; ")}.`;
  return (t.replace(/\n{3,}/g, "\n\n").slice(0, max - reg.length - 2).trim() + "\n\n" + reg).trim();
}
/** consultar_maestro (só no caminho com ferramentas): cada tarefa devolvida leva a situação da Central */
export async function comRegistros(saida, ler) {
  if (saida?.status !== 200 || !saida.tarefas?.length) return saida; const r = await ler(saida.tarefas.map((t) => t.id)).catch(() => null);
  if (!valido(r)) return { ...saida, aviso: "a Central não respondeu: 'estado' é só o do Maestro e não diz se a ordem andou" };
  const m = new Map(r.tarefas.map((t) => [t.tarefa, t])); return { ...saida, tarefas: saida.tarefas.map((t) => (m.has(t.id) ? { ...t, na_central: situacao(m.get(t.id)).texto } : { ...t, na_central: "não lida nesta consulta" })) };
}
