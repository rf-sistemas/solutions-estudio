// Coordenação pela Joana no Estúdio (D7): leitura do contrato do D4 @7935869 em termos de tela (D8, 23/12: ato, saldo, complemento, parecer e canal do D3). Puro: sem rede, sem DOM.
export const dev = (id) => (id === "dev1-claude" ? "D1" : /^desenvolvedor-\d$/.test(id ?? "") ? "D" + id.slice(-1) : String(id ?? "?"));

export const ESTADOS = {
  proposta: { rotulo: "Espera a sua assinatura", tom: "ag", acoes: ["autorizar", "recusar"] },
  autorizada: { rotulo: "Autorizada", tom: "ok", acoes: ["suspender", "complementar"] },
  suspensa: { rotulo: "Suspensa", tom: "no", acoes: ["autorizar"] },
  autorizacao_vencida: { rotulo: "Autorização vencida", tom: "ag", acoes: ["autorizar"] },
  vencida: { rotulo: "Proposta vencida", tom: "", acoes: [] },
  recusada: { rotulo: "Recusada", tom: "no", acoes: [] },
  substituida: { rotulo: "Substituída por outra", tom: "", acoes: [] },
};
/** estado que a tela não conhece: mostra e não oferece ação */
export const estadoDe = (p) => ESTADOS[p.estado] ?? { rotulo: String(p.estado), tom: "", acoes: [] };
const VIVAS = ["proposta", "autorizada", "suspensa", "autorizacao_vencida"];
export const viva = (p) => VIVAS.includes(p.estado);

export const origem = (p) => { const m = /^Conversa DEM-\d{8}-[0-9A-Z]{8}, mensagem (\d+), projeto /m.exec(p.texto ?? ""); return m ? Number(m[1]) : null; };

/** Abre o texto COORDENACAO/1 em partes. Qualquer linha fora do formato, ou diferença com os campos soltos, devolve null: a tela
 *  mostra então só o texto original, que é o que vale. */
export function lerTexto(p) {
  const l = String(p.texto ?? "").split("\n"), r = { itens: [] }; let m;
  if (l.shift() !== "COORDENACAO/1 " + p.proposta || !/^Conversa DEM-\d{8}-[0-9A-Z]{8}, mensagem \d+, projeto [a-z0-9-]{1,40}$/.test(l.shift() ?? "")) return null;
  if (/^Conteúdo visual aprovado sha256:[0-9a-f]{64}$/.test(l[0] ?? "")) l.shift();
  if (!(m = /^Resumo: (.+)$/.exec(l.shift() ?? ""))) return null; r.resumo = m[1];
  if (!(m = /^Limites: até (\d{1,2}) ordens \(execução, auditoria e correção\), custo máximo dos acionamentos R\$ (\d+\.\d{2}) \(não inclui o consumo de IA de cada agente\), válida por (\d{1,2}) h depois da assinatura$/.exec(l.shift() ?? ""))) return null;
  r.ordens = Number(m[1]); r.custo = Number(m[2]); r.horas = Number(m[3]);
  while (l.length) {
    if (!(m = /^Item (\d): (\S+), (executar|revisar), prioridade ([1-5])$/.exec(l.shift()))) return null;
    const i = { n: Number(m[1]), para: m[2], tipo: m[3], prioridade: Number(m[4]) };
    if (!(m = /^ {2}Título: (.+)$/.exec(l.shift() ?? ""))) return null; i.titulo = m[1];
    const t = []; while (l[0]?.startsWith("  | ")) t.push(l.shift().slice(4)); if (!t.length) return null;
    i.instrucao = t.join("\n"); r.itens.push(i);
  }
  // com complemento assinado, os totais da rota são a soma dos atos e só podem ser maiores que os do texto
  const soma = p.complementos > 0, bate = (texto, rota) => (soma ? texto <= rota : texto === rota);
  const igual = bate(r.ordens, p.teto_ordens) && bate(r.custo, Number(p.custo_max_brl)) && r.horas === p.validade_h && r.itens.length === p.itens?.length
    && r.itens.every((i, k) => i.n === p.itens[k].n && i.para === p.itens[k].para && i.titulo === p.itens[k].titulo);
  return igual ? r : null;
}

const ANDANDO = ["acionada", "recebida", "em_execucao"];
const FALA = { pendente: "Ordem emitida, ainda não enviada", acionada: "Ordem enviada", recebida: "Ordem recebida", em_execucao: "Em execução", impedida: "Parou e precisa de decisão", cancelada: "Ordem cancelada", recusada: "Ordem recusada" };
const nomeDe = (f) => { const m = /^(auditoria|correcao)-(\d+)$/.exec(f ?? ""); return m ? (m[1] === "auditoria" ? "Auditoria" : "Correção") + (m[1] === "auditoria" && m[2] === "1" ? "" : " " + m[2]) : f === "revisao" ? "Revisão" : f === "execucao" ? "Execução" : "Ordem"; };

/** Passos de um item, na ordem em que aconteceram. eventos = eventos da conversa (GET /pedidos/{prot}): é deles que saem a versão
 *  entregue e o resultado da auditoria. Ordem concluída sem o evento correspondente NÃO vira entrega nem aprovação. */
export function passosDe(item, eventos = [], canal = null) {
  const ps = (item.ordens ?? []).map((o) => {
    const ev = eventos.filter((e) => e.ordem === o.codigo), aud = o.tipo === "auditar", p = { nome: nomeDe(o.finalidade), quem: dev(o.para), codigo: o.codigo, em: o.atualizada_em, auditoria: aud };
    if (aud && o.estado === "pendente" && canal?.canal === "segregado") return { ...p, icone: "espera", texto: "Emitida. Espera o D3 buscar pela rotina dele", andando: true };
    if (o.estado !== "concluida") {
      const imp = o.estado === "impedida" && ev.filter((e) => e.tipo === "impedimento").pop();
      return { ...p, icone: ANDANDO.includes(o.estado) ? "agora" : o.estado === "pendente" ? "espera" : "alerta", texto: FALA[o.estado] ?? String(o.estado), detalhe: imp?.texto, andando: ANDANDO.includes(o.estado) };
    }
    // o parecer só vale com a assinatura do D3 conferida pelo servidor: sem isso, nunca "aprovou", mesmo que a conversa tenha o evento
    if (aud && o.parecer?.valido !== true) return { ...p, icone: "alerta", texto: "Concluída, mas o parecer não vale", detalhe: o.parecer?.motivo ?? "a Central não informou o parecer" };
    const r = aud ? { tipo: { APROVADO: "aprovado", CORRIGIR: "correcao_solicitada" }[o.parecer.veredito], commit: o.parecer.commit } : ev.filter((e) => e.tipo === "entrega").pop();
    if (aud && !r.tipo) return { ...p, icone: "alerta", texto: "Concluída, sem parecer reconhecido" };
    if (!r) return { ...p, icone: "alerta", texto: o.tipo === "revisar" ? "Concluída" : "Concluída, sem entrega reconhecida", ...(o.tipo === "revisar" ? { icone: "feito" } : {}) };
    return { ...p, commit: r.commit, em: r.em ?? p.em, resultado: r.tipo, icone: r.tipo === "correcao_solicitada" ? "alerta" : "feito", texto: { entrega: "Entregue", aprovado: "Aprovou", correcao_solicitada: "Pediu correção" }[r.tipo] };
  });
  return ps;
}
const RODADA_MS = 180000;
/** o que vem depois do último passo; null = nada a dizer */
export function proximo(p, item, passos, canal) {
  const u = passos.at(-1);
  if (p.estado === "proposta" || !["autorizada", "suspensa", "autorizacao_vencida"].includes(p.estado) || u?.andando || u?.resultado === "aprovado") return null;
  if (p.estado === "suspensa") return { icone: "parado", texto: "Parado: a proposta está suspensa" };
  if (p.estado === "autorizacao_vencida") return { icone: "parado", texto: "Parado: a autorização venceu" };
  // o motivo da espera só muda na próxima rodada: logo depois de assinar o complemento, não pedir outro
  if (/complemento/i.test(item.esperando ?? "") && p.atos?.at(-1)?.tipo === "complementar" && Date.now() - new Date(p.atos.at(-1).em) < RODADA_MS) return { icone: "espera", texto: "Complemento assinado. Espera a próxima rodada" };
  if (/complemento/i.test(item.esperando ?? "")) return { icone: "alerta", texto: item.auditoria_a_repetir?.length ? "A auditoria precisa ser repetida" : "Precisa de um complemento seu", detalhe: item.esperando, complemento: true };
  if (/canal segregado/i.test(item.esperando ?? "")) return u?.auditoria ? null : { icone: "espera", texto: "Vai para a auditoria do D3" };   // o passo da auditoria já diz que espera o D3
  if (item.esperando) return /janela/i.test(item.esperando) ? { icone: "espera", janela: true, texto: `Espera a janela de trabalho do ${/^D\d:/.test(item.esperando) ? item.esperando.slice(0, 2) : dev(item.para)}`, detalhe: item.esperando }
    : { icone: "espera", texto: "Em espera", detalhe: item.esperando };
  if (!u) return { icone: "espera", texto: "Espera a próxima rodada do Maestro" };
  if (u.resultado === "entrega") return canal && !canal.canal ? { icone: "parado", texto: "Auditoria do D3 parada", detalhe: canal.motivo } : { icone: "espera", texto: "Vai para a auditoria do D3" };
  if (u.resultado === "correcao_solicitada") return { icone: "espera", texto: `Volta ao ${dev(item.para)} para correção` };
  return null;
}
export const aprovadoNaAuditoria = (passos) => passos.at(-1)?.resultado === "aprovado";
export const emExecucao = (p) => (p.itens ?? []).flatMap((i) => (i.ordens ?? []).filter((o) => ANDANDO.includes(o.estado)).map((o) => ({ quem: dev(o.para), titulo: i.titulo, codigo: o.codigo })));

/** atos numerados: cada autorização, complemento e suspensão, como a rota informa. p.ato = número da PRÓXIMA assinatura */
const ATO = { autorizar: "Autorizada", complementar: "Complemento assinado", suspender: "Suspensa" };
export const atosDe = (p) => (p.atos ?? []).map((a) => ({ n: a.ato, tipo: a.tipo, texto: ATO[a.tipo] ?? String(a.tipo), em: a.em, motivo: a.motivo }));
export const proximoAto = (p) => (Number.isInteger(p.ato) && p.ato > 0 ? p.ato : null);
/** ato da autorização em vigor; null quando nada vale */
export const atoVigente = (p) => (p.estado === "autorizada" ? (p.atos ?? []).filter((a) => a.tipo !== "suspender").at(-1)?.ato ?? null : null);

/** leitura da Central (GET /pts/v1/maestro/situacao) em uma linha; interromper = início que pode ser interrompido com assinatura */
export function publicacaoDe(s) {
  const b = s?.publicacao; if (!b) return null;
  const ini = (s.inicios ?? []).at(-1), parado = ini?.interrompida_em ? { em: ini.interrompida_em, por: ini.interrompida_por, texto: ini.motivo } : null;
  const x = { nao_aprovada: ["espera", "Falta a sua decisão"], aprovada: ["feito", "Aprovada por você. Falta autorizar a publicação", b.aprovada_em], publicacao_autorizada: ["feito", "Publicação autorizada. Ainda não começou", b.autorizada_em],
    publicacao_iniciada: ["agora", "Publicação em andamento", b.iniciada_em], incorporada: ["agora", "Incorporada. Falta aparecer no site", b.incorporada_em], publicada: ["feito", "Publicada", b.publicada_em],
    invalidada: ["alerta", "A sua aprovação perdeu a validade"], cancelada: ["parado", "Encerrada por você"] }[b.estado] ?? ["espera", String(b.estado)];
  return { estado: b.estado, icone: x[0], texto: x[1], em: x[2], parado, decidir: ["nao_aprovada", "aprovada", "invalidada"].includes(b.estado), interromper: b.estado === "publicacao_iniciada" && ini && !ini.interrompida_em ? ini : null };
}
export const quemPublica = (x) => String(x ?? "").replace(/^servico:/, "serviço ").replace(/^renato\.couto$/, "Renato");
