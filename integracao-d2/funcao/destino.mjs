// D2 no Solutions Estúdio: para quem vai o pedido do titular. LABORATÓRIO. Sem rede, sem banco; o banco relê o texto gravado e decide de novo (_enc_destino).
// Só o comando explícito leva ao D2 ("Encaminhe ao D2: …" no começo, ou "… e encaminhe ao D2" no fim), na MESMA gramática do D1. Todo o resto segue para o D1, como antes.
const norm = (t) => String(t ?? "").normalize("NFC").toLowerCase().replace(/[áàâãä]/g, "a").replace(/[éèêë]/g, "e").replace(/[íìîï]/g, "i").replace(/[óòôõö]/g, "o").replace(/[úùûü]/g, "u").replace(/ç/g, "c").replace(/[ \t\r]+/g, " ").replace(/^[ \n]+|[ \n]+$/g, "");
const INICIO = /^((?:(?:oi|ola|bom dia|boa tarde|boa noite|joana|por favor)[,!.]? ?)*(?:encaminhe|mande|envie)(?: (?:isso|este pedido|esse pedido))? (?:ao|para o|pro|pra o) )(?:d2|dev ?2|desenvolvedor 2)(?=(?:,? por favor)? ?(?::|\n))/;
const FIM = /((?:,| e|, e) (?:pode )?(?:encaminhe|encaminhar|mande|mandar|passe|passar|envie|enviar) (?:(?:isso|ele|tudo) )?(?:ao|para o|pro|pra o|pra) )d2(?=[.!]*$)/;
const D2 = "desenvolvedor-2", CITA = /\b(?:d2|dev ?2|desenvolvedor(?: 2|-2))\b/gi;
/** true se a mensagem é um comando ao D2 */
export const aoD2 = (t) => { const n = norm(t); return INICIO.test(n) || FIM.test(n); };
/** o texto como a gramática do D1 o lê. comando: troca só o destinatário; citado: troca toda menção ao D2, para ler veto, desistência e andamento de um pedido que é dele */
export const lido = (t) => { const s = String(t ?? ""); if (!aoD2(s)) return s;
  const i = INICIO.test(norm(s)), l = [...s.matchAll(CITA)], m = i ? l[0] : l[l.length - 1]; return m ? s.slice(0, m.index) + "D1" + s.slice(m.index + m[0].length) : s; };
export const citado = (t) => String(t ?? "").replace(CITA, "D1");
export const doD2 = (i) => i?.executor === D2 || i?.ordem?.para === D2;
export const nomeDe = (i) => (doD2(i) ? "D2" : "D1");
export const agenteDe = (i) => (doD2(i) ? D2 : "dev1-claude");
