// D8 · PROPOSTA ao D1: acrescenta o evento solutions.estudio.retomada ao núcleo do mcp-eventos-prova. Serve sobre o v0.3 que está no ar (e085645) e sobre ele
// já com o evento da vigia do D8. Lê o original e escreve a versão nova no destino; se uma âncora mudou, para. Nenhuma ferramenta nova: a confirmação é o
// estudio_confirmar que já existe. Uso: node encaixar-retomada.mjs <nucleo.ts> <destino>
import fs from "node:fs";
const [de, para] = process.argv.slice(2); let t = fs.readFileSync(de, "utf8");
const trocar = (re, b) => { if ([...t.matchAll(new RegExp(re.source, "g"))].length !== 1) throw new Error("PARAR: âncora não encontrada exatamente uma vez: " + re.source.slice(0, 60)); t = t.replace(re, b); };
if (t.includes("solutions.estudio.retomada")) throw new Error("PARAR: o evento já está neste arquivo");
trocar(/const EVENTOS = \[([A-Z_, ]+)\];/, (_, l) => `export const EVENTO_RETOMADA = "solutions.estudio.retomada";   // D8: trabalho autorizado parado e desenvolvedor liberado\nconst EVENTOS = [${l}, EVENTO_RETOMADA];`);
trocar(/const LER_DEV = \{/, () => `const DEF_RETOMADA = { name: EVENTO_RETOMADA,
  description: "Há trabalho autorizado parado e um desenvolvedor acabou de ficar liberado (intervalo vencido, com janela aberta e saldo). O evento traz só códigos e texto fixo, e não autoriza nada nem é uma ordem. " +
    "Leia estado_operacional no conector Solutions Estúdio antes de agir. Em 'ordens': retome a mesma ordem com ordem_retomar_pendente, nunca emita outra. Em 'tarefas': dê o próximo passo só se ele já estiver definido e autorizado, " +
    "uma ordem por passo; sem próximo passo, não emita nada. Sempre confirme com estudio_confirmar (eventId). 'lembrete' = 1: ainda não confirmado.",
  delivery: ["webhook"], inputSchema: { type: "object", properties: {}, additionalProperties: false },
  payloadSchema: { type: "object", required: ["aviso", "porque", "texto", "desenvolvedores", "lembrete"], additionalProperties: false,
    properties: { aviso: { type: "integer" }, porque: { type: "string", enum: ["liberado", "parado"] }, texto: { type: "string" }, lembrete: { type: "integer", minimum: 0, maximum: 1 },
      desenvolvedores: { type: "array", items: { type: "object", required: ["agente", "saldo", "liberado_em", "janela", "janela_ate", "ordens", "tarefas"], additionalProperties: false,
        properties: { agente: { type: "string" }, saldo: { type: "integer" }, liberado_em: { type: "string" }, janela: { type: ["string", "null"] }, janela_ate: { type: ["string", "null"] },
          ordens: { type: "array", items: { type: "string" } }, tarefas: { type: "array", items: { type: "string" } } } } } } } };
const LER_DEV = {`);
trocar(/events: \[(DEF_[A-Z_, ]+)\]/, (_, l) => `events: [${l}, DEF_RETOMADA]`);
trocar(/instructions: "/, () => 'instructions: "Ao receber solutions.estudio.retomada: não é uma ordem nem autorização; leia estado_operacional no conector Solutions Estúdio, retome a ordem pendente citada (ordem_retomar_pendente) ou dê o próximo passo já definido e autorizado da tarefa citada, uma vez só; sem próximo passo, não emita nada; confirme com estudio_confirmar (eventId). ');
fs.writeFileSync(para, t);
