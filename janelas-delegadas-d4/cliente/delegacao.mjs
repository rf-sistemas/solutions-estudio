// D4 · monta e lê o texto DELEGACAO-JANELA/1 para a tela (D7). Só funções puras; quem confere a assinatura é o banco.
// A tela assina canonico(ord) com a passkey (o mesmo assinar que já usa para a janela) e envia { ordem, assinatura } à rota do painel.
export const LIMITES = { janela: 200, dia: 200, horas: 24 }, NIVEIS = [24, 50, 100, 200];   // 200 é o máximo do formato; o banco recusa o que passar da capacidade ligada (24 até o Renato assinar outra)
const AG = /^(dev1-claude|desenvolvedor-[2-8])$/, PJ = /^[a-z0-9][a-z0-9_-]{0,39}$/, iso = (d) => new Date(d).toISOString().replace(/\.\d+Z$/, "Z");
export function montarTexto({ agentes, projetos = null, ate = null }) {
  const nomes = Object.keys(agentes || {}).sort(); if (!nomes.length) throw new Error("escolha ao menos um desenvolvedor");
  const l = nomes.map((a) => { const x = agentes[a]; if (!AG.test(a)) throw new Error("desenvolvedor desconhecido: " + a);
    for (const k of ["janela", "dia", "horas"]) if (!Number.isInteger(x[k]) || x[k] < 1 || x[k] > LIMITES[k]) throw new Error(`${a}: ${k} vai de 1 a ${LIMITES[k]}`);
    if (x.janela > x.dia) throw new Error(`${a}: a quantidade por janela não passa da de 24 h`); return `${a} janela=${x.janela} dia=${x.dia} horas=${x.horas}`; });
  if (projetos && (!projetos.length || projetos.length > 20 || projetos.some((p) => !PJ.test(p)))) throw new Error("projetos: de 1 a 20 nomes");
  return ["DELEGACAO-JANELA/1 joana-nativa", ...l, "projetos " + (projetos ? projetos.join(",") : "*"), "custo 0", "ate " + (ate ? iso(ate) : "permanente")].join(" | ");
}
export function montarOrdem(o, { agora = Date.now(), ordem_id }) {
  if (o.ate && !(new Date(o.ate) - agora > 3600e3)) throw new Error("com data final, a delegação vale pelo menos 1 hora");   // sem data final = permanente, até revogar
  return { versao: "ORD/1", ordem_id, emissor: "renato.couto", chave_id: "passkey", classe: "delegacao", texto: montarTexto(o), emitida_em: iso(agora), expira_em: iso(agora + 3600e3) };
}
/** capacidade: "CAPACIDADE-JANELA/1 nivel=100 | dev1-claude janela=50 dia=100 | custo 0" */
export function montarCapacidade({ nivel, agentes }, { agora = Date.now(), ordem_id }) {
  if (!NIVEIS.includes(nivel)) throw new Error("capacidade: 24, 50, 100 ou 200"); const nomes = Object.keys(agentes || {}).sort(); if (!nomes.length) throw new Error("escolha ao menos um desenvolvedor");
  const l = nomes.map((a) => { const x = agentes[a]; if (!AG.test(a)) throw new Error("desenvolvedor desconhecido: " + a);
    if (!Number.isInteger(x.dia) || !Number.isInteger(x.janela) || x.janela < 1 || x.dia > nivel || x.janela > x.dia || (nivel === 24 && x.janela > 12)) throw new Error(`${a}: até ${nivel} em 24 h, e a janela não passa disso${nivel === 24 ? " nem de 12" : ""}`); return `${a} janela=${x.janela} dia=${x.dia}`; });
  return { versao: "ORD/1", ordem_id, emissor: "renato.couto", chave_id: "passkey", classe: "capacidade", texto: [`CAPACIDADE-JANELA/1 nivel=${nivel}`, ...l, "custo 0"].join(" | "), emitida_em: iso(agora), expira_em: iso(agora + 3600e3) };
}
export const canonico = (o) => "{" + Object.keys(o).sort().map((k) => JSON.stringify(k) + ":" + JSON.stringify(o[k])).join(",") + "}";
/** o que o Renato lê antes de assinar */
export function resumo(o) { return [...Object.keys(o.agentes).sort().map((a) => `${a}: até ${o.agentes[a].janela} acionamentos por janela, ${o.agentes[a].dia} em 24 h, janelas de até ${o.agentes[a].horas} h`), "Projetos: " + (o.projetos ? o.projetos.join(", ") : "todos"), "Custo por acionamento permitido: zero", o.ate ? "Vale até " + new Date(o.ate).toLocaleString("pt-BR", { timeZone: "America/Bahia" }) + " (Bahia)" : "Permanente: vale até você revogar ou trocar a passkey", "Você pode revogar a qualquer momento, sem assinatura."]; }
/** rotas do painel (pts-hml), para o D1/D7 encaixarem ao lado de /painel/central/janela. humano vem do LOGIN conferido, nunca do corpo */
export async function rotaDelegacao(metodo, op, corpo, { humano, rpc }) {
  if (humano !== "renato.couto") return { status: 403, erro: "só o Renato" };
  if (metodo === "GET" && op === "situacao") return rpc("situacao", {});
  if (metodo !== "POST" || !["capacidade", "delegar", "revogar", "abrir", "renovar", "encerrar", "pausar", "retomar", "limitar"].includes(op)) return { status: 404, erro: "rota desconhecida" };
  const c = corpo || {}, p = { origem: "painel", humano }; if (op === "delegar" || op === "capacidade") return rpc(op, { ...p, ord: c.ordem, assinatura: c.assinatura });
  if (op === "limitar") { for (const k of Object.keys(c)) if (!["origem", "humano", "ord"].includes(k)) p[k] = c[k] ?? null; return rpc(op, p); }   // L-1: campo vazio ou com nome errado chega ao banco, que recusa (422), em vez de sumir aqui
  for (const k of ["agente", "motivo", "quantidade", "horas", "janela", "dia"]) if (c[k] !== undefined && c[k] !== null) p[k] = c[k]; return rpc(op, p);
}
