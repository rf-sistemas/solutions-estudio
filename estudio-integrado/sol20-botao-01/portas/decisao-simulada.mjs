// D8 · SOL20-BOTAO-01 · etapa 7 — DECISÃO DO RENATO, simulada como as linhas de pts_hml.decisoes (só o formato que o FS-9 do D1 lê:
// id, tarefa, motivo, decisao, por, decidido_em) + o sha256 da prévia que ele viu. Guardada em arquivo próprio; registrar é idempotente
// (a mesma decisão sobre a mesma prévia não vira segunda linha).
import { readFileSync, writeFileSync, renameSync, existsSync } from "node:fs";
export function criarDecisaoSimulada(arquivo) {
  const ler = () => (existsSync(arquivo) ? JSON.parse(readFileSync(arquivo, "utf8")) : []);
  const gravar = (l) => { writeFileSync(arquivo + ".tmp", JSON.stringify(l, null, 1)); renameSync(arquivo + ".tmp", arquivo); };
  return {
    origem: "simulado", componente: "decisões PTS simuladas (D8)",
    registrar({ tarefa, resultado, por, previa_sha256, motivo_texto = "", agora }) {
      const l = ler(), decisao = resultado === "aprovar" ? "aprovada" : "rejeitada";
      const ja = l.find((x) => x.tarefa === tarefa && x.previa_sha256 === previa_sha256 && x.decisao === decisao && x.por === por);
      if (ja) return { linha: ja, nova: false };
      const linha = { id: 9000 + l.length + 1, tarefa, motivo: "aprovacao", decisao, por, decidido_em: agora.toISOString(), previa_sha256, observacao: motivo_texto, simulado: true };
      l.push(linha); gravar(l); return { linha, nova: true };
    },
    linhas: () => ler(),
  };
}
