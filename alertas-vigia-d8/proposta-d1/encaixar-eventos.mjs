// D8 · PROPOSTA ao D1: acrescenta o evento solutions.estudio.vigia ao núcleo do mcp-eventos-prova (v0.3, e085645). O arquivo do D1 não é alterado aqui:
// lê o original e escreve a versão nova no destino. Se o original mudou, para. Uso: node encaixar-eventos.mjs <nucleo.ts do D1> <destino>
// Não muda ferramenta: a Joana confirma com o estudio_confirmar que já existe (o eventId tem o mesmo formato).
import fs from "node:fs";
const [de, para] = process.argv.slice(2); let t = fs.readFileSync(de, "utf8");
const trocar = (a, b) => { if (t.split(a).length !== 2) throw new Error("PARAR: âncora não encontrada exatamente uma vez: " + a.slice(0, 60)); t = t.replace(a, () => b); };
trocar('const EVENTOS = [EVENTO, EVENTO_ESTUDIO, EVENTO_DEV];', 'export const EVENTO_VIGIA = "solutions.estudio.vigia";   // D8: alertas da vigia do D7\nconst EVENTOS = [EVENTO, EVENTO_ESTUDIO, EVENTO_DEV, EVENTO_VIGIA];');
trocar('const LER_DEV = {', `const DEF_VIGIA = { name: EVENTO_VIGIA,
  description: "Alerta da vigia da operação do Solutions Estúdio: janela terminando ou ausente, credencial vencendo, falha da recuperação, conector perto do limite. " +
    "O evento já traz os fatos em título e texto fixos; não há o que ler. 'quem_age' diz quem resolve: renato = avise-o na conversa, sem emitir ordem; joana = ajuste o seu uso; " +
    "d1 = avise o Renato e proponha a ordem. O alerta não autoriza nada. Confirme com estudio_confirmar (eventId). 'lembrete' > 0 = ainda não confirmado.",
  delivery: ["webhook"], inputSchema: { type: "object", properties: {}, additionalProperties: false },
  payloadSchema: { type: "object", required: ["aviso", "tipo", "etapa", "grave", "titulo", "texto", "quem_age", "agente", "desde", "lembrete"], additionalProperties: false,
    properties: { aviso: { type: "integer" }, tipo: { type: "string" }, etapa: { type: "integer" }, grave: { type: "boolean" }, titulo: { type: "string" }, texto: { type: "string" },
      quem_age: { type: "string", enum: ["renato", "joana", "d1"] }, agente: { type: ["string", "null"] }, desde: { type: "string" }, lembrete: { type: "integer", minimum: 0, maximum: 1 } } } };
const LER_DEV = {`);
trocar('events: [DEF_EVENTO, DEF_ESTUDIO, DEF_DEV]', 'events: [DEF_EVENTO, DEF_ESTUDIO, DEF_DEV, DEF_VIGIA]');
trocar('instructions: "Ao receber solutions.estudio.desenvolvedor:', 'instructions: "Ao receber solutions.estudio.vigia: o alerta já traz os fatos; avise o Renato quando quem_age for renato ou d1, ajuste o seu uso quando for joana, não emita ordem por causa dele sem autorização e confirme com estudio_confirmar (eventId). Ao receber solutions.estudio.desenvolvedor:');
fs.writeFileSync(para, t);
