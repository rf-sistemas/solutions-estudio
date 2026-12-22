// D8 · SOL20-BOTAO-01 · etapa 3 — MAESTRO REAL DO D1 (@040253f, claude/d1-maestro-piloto), rodando SÓ NO LABORATÓRIO.
// Os módulos do D1 (distribuir, conferirConclusao, verificarDecisaoPTS, salvar/carregarEstado) e do D4 (classificarFila, leitores
// ENTREGA/PARECER) são lidos do commit do dono e conferidos pelo blob (../canal-d4/integracao-maestro/alheios-maestro.mjs). Nada é copiado
// nem alterado. Aqui só se monta a entrada: equipe e escopo FICTÍCIOS do laboratório e o painel da Central simulada.
import { carregarMaestro } from "../../canal-d4/integracao-maestro/maestro-alheio.mjs";
import { EQUIPE, ESCOPO_LAB } from "./equipe.mjs";

export async function criarMaestroD1() {
  const M = await carregarMaestro();
  const registro = EQUIPE.map((e) => M.simulado(e.id, e.apelido, e.papel, e.tipos));
  return {
    origem: "componente_real_laboratorio", componente: `Maestro D1 @${M.commits.maestro} (distribuir/${M.VERSAO_CICLO}) + Registro D7 @${M.commits.registro}`,
    commit: M.commits.maestro,
    /** uma rodada do Maestro: demandas novas, conclusões e decisões → estado novo + sugestões (quem recebe o quê) */
    rodada({ estadoTexto, demandas = [], painel, conclusoes = [], decisoes = [], linhasPTS = [], janela, janelaCentral, pontas, agora }) {
      const estado = estadoTexto ? M.carregarEstado(estadoTexto) : null;
      const dep = { ...M.dep, verificarDecisao: M.verificarDecisaoPTS(linhasPTS) };
      const r = M.distribuir({ desenvolvedores: M.DESENVOLVEDORES, especialidades: M.ESPECIALIDADES, registro, painel, janela, demandas, conclusoes, decisoes,
        janelaCentral, lido_em: agora.toISOString(), estado, escopo: ESCOPO_LAB, pontas }, dep, agora);
      return { estadoTexto: M.salvarEstado(r.estado), demandas: r.estado.demandas, sugestoes: r.sugestoes, impedimentos: r.impedimentos, andamento: r.andamento, aguardando: r.aguardando || [] };
    },
    conferirEntrega(detalhe, { ordem, pontas }) { return M.dep.conferirConclusao(detalhe, M.dep, { escopo: ESCOPO_LAB, ordem, pontas }); },
  };
}
