// D7 · MODELO do adaptador que o D6 entrega. Vazio de propósito: não supervisiona nada e por isso reprova. "l" é o banco descartável:
//   l.run(sql) devolve texto · l.json(sql) devolve o JSON da consulta. Use sempre o l recebido: no SA-08 cada rodada vem com conexões próprias.
export async function instalar(l) {}   // aplica os seus arquivos .sql, desligados
export async function ligar(l) {}
export async function desligar(l) {}
export async function minuto(l, { m, ordens }) {}   // uma rodada, como o agendador faria. Não use "m" nem "ordens" para decidir: leia a Central
/** todas as ocorrências, abertas e encerradas: { id, ordem: "ORD-…", tipo: "recebimento_atrasado" | "sessao_nao_iniciada" | "agente_parado", encerrado_em: data | null,
 *  investigacao: null | { tabela: "ordens", id: "ORD-…", destino: agente } | { tabela: "envios", id: event_id, destino: "joana" } } */
export async function leitura(l) { return []; }
