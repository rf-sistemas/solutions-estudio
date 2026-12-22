// D8 · SOL20-BOTAO-01 · CENTRAL SIMULADA (no lugar de pts_central/ordem_emitir): ordens com código ORD-AAAAMMDD-XXXXXXXX, fases
// recebida → em_execucao → conclusao (concluida). Guardada em arquivo próprio (sobrevive à queda do orquestrador).
// Emitir é IDEMPOTENTE pela chave da Central (para | tarefa | finalidade): a mesma ordem proposta duas vezes devolve a MESMA ordem.
import { readFileSync, writeFileSync, renameSync, existsSync } from "node:fs";
import { createHash } from "node:crypto";
const FIN = /^\s*\[finalidade:\s*([a-z0-9][a-z0-9_-]*)\s*\]/i;
export function criarCentralSimulada(arquivo) {
  const ler = () => (existsSync(arquivo) ? JSON.parse(readFileSync(arquivo, "utf8")) : { ordens: [], emissoes_repetidas: 0 });
  const gravar = (s) => { writeFileSync(arquivo + ".tmp", JSON.stringify(s, null, 1)); renameSync(arquivo + ".tmp", arquivo); };
  const chave = (o) => `${o.para}|${o.tarefa}|${(o.texto.match(FIN) || [])[1] || o.tipo}`;
  return {
    origem: "simulado", componente: "central-simulada (D8)",
    emitir(proposta, { texto, agora }) {
      const s = ler(), nova = { ...proposta, texto: texto || proposta.texto }, k = chave(nova);
      const ja = s.ordens.find((o) => chave(o) === k && o.estado !== "cancelada");
      if (ja) { s.emissoes_repetidas++; gravar(s); return { ordem: ja, nova: false }; }
      const cod = "ORD-" + agora.toISOString().slice(0, 10).replace(/-/g, "") + "-" + createHash("sha256").update(k).digest("hex").slice(0, 8).toUpperCase().replace(/[^0-9A-Z]/g, "X");
      const o = { id: s.ordens.length + 1, codigo: cod, ...nova, estado: "pendente", criada_em: agora.toISOString(), expira_em: new Date(agora.getTime() + 24 * 3600e3).toISOString(), atividade: [] };
      s.ordens.push(o); gravar(s); return { ordem: o, nova: true };
    },
    fase(codigo, fase, { detalhe = "", agora }) {
      const s = ler(), o = s.ordens.find((x) => x.codigo === codigo); if (!o) throw new Error("ordem desconhecida " + codigo);
      if (o.estado === "concluida") return o;   // fase depois de concluída: ignorada (conclusão chega uma vez)
      o.atividade.push({ fase, detalhe, em: agora.toISOString() });
      o.estado = fase === "conclusao" ? "concluida" : fase === "impedida" ? "impedida" : fase;
      gravar(s); return o;
    },
    painel() { return { ordens: ler().ordens, canais: [] }; },
    estatisticas() { const s = ler(); return { ordens: s.ordens.length, emissoes_repetidas: s.emissoes_repetidas }; },
  };
}
