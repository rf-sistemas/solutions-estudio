// D8 · carrega o Maestro do D1 e o Registro do D7 dos commits fixados (extraídos por alheios-maestro.mjs). Só importa: nada é reescrito.
import { existsSync, readFileSync, readdirSync } from "node:fs";
import { join } from "node:path";
import { pathToFileURL } from "node:url";
import { extrair, DESTINO_PADRAO, MAESTRO, REGISTRO } from "./alheios-maestro.mjs";

export async function carregarMaestro(destino = DESTINO_PADRAO) {
  if (!existsSync(join(destino, "PROCEDENCIA.json")) || !existsSync(join(destino, MAESTRO.commit)) || !existsSync(join(destino, REGISTRO.commit))) extrair(destino);
  const M = (rel) => import(pathToFileURL(join(destino, MAESTRO.commit, rel)).href);
  const dist = await M("protocolo/maestro/distribuicao/distribuicao.mjs");
  const sug = await M("protocolo/maestro/sugestoes/sugestoes.mjs");
  const cen = await M("protocolo/maestro/distribuicao/cenarios.mjs");
  const est = await M("protocolo/maestro/ciclo/estado.mjs");
  const ent = await M("protocolo/maestro/ciclo/entrega.mjs");
  const cic = await M("protocolo/maestro/ciclo/ciclo.mjs");
  const fila = await M("autonomia-d4/fila/classificar.mjs");
  const coord = await M("autonomia-d4/coordenacao/proximo-passo.mjs");
  const regDir = join(destino, REGISTRO.commit, "registro-agentes");
  const core = await import(pathToFileURL(join(regDir, "registro-core.mjs")).href);
  const registroReal = readdirSync(join(regDir, "agentes")).sort().map((f) => JSON.parse(readFileSync(join(regDir, "agentes", f), "utf8")));
  const escopo = JSON.parse(readFileSync(join(regDir, "escopo.json"), "utf8"));
  // mesmas dependências injetadas que o próprio D1 usa no ciclo-demo (nenhum segundo leitor de ENTREGA ou de PARECER)
  const dep = { avaliarAcionamento: core.avaliarAcionamento, classificarFila: fila.classificarFila, conferirDuplicidade: fila.conferirDuplicidade,
    lerEntrega: coord.lerEntrega, lerParecerVinculado: coord.lerParecerVinculado, conferirConclusao: ent.conferirConclusao, distribuir: dist.distribuir, proximoPasso: coord.proximoPasso };
  return {
    commits: { maestro: MAESTRO.commit, registro: REGISTRO.commit },
    distribuir: dist.distribuir, estadoDosAgentes: sug.estadoDosAgentes, maestroSugestoes: sug.maestroSugestoes, ESTADOS: sug.ESTADOS,
    salvarEstado: est.salvarEstado, carregarEstado: est.carregarEstado, linhaEntrega: ent.linhaEntrega,
    DESENVOLVEDORES: cen.DESENVOLVEDORES, ESPECIALIDADES: cen.ESPECIALIDADES, simulado: cen.simulado, finalidadeDe: fila.finalidadeDe,
    registroReal, escopo, dep,
    // 040253f: FS-6 (passo do D4 conferido pelo padrão ENTREGA) e FS-9 (decisão do Renato só com prova da PTS)
    proximoPasso: coord.proximoPasso, proximoPassoConferido: cic.proximoPassoConferido, verificarDecisaoPTS: cic.verificarDecisaoPTS, VERSAO_CICLO: cic.VERSAO,
  };
}
