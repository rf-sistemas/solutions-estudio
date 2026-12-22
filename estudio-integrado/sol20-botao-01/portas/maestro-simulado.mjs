// D8 · SOL20-BOTAO-01 · etapa 3 — MAESTRO SIMULADO (substituto mínimo, mesma interface do maestro-d1.mjs). Existe para provar que a
// porta é substituível e para rodar sem os módulos do D1. Regras (simplificadas, mas as mesmas da distribuição do D1):
// executor livre com a área; auditor ≠ autor; conclusão sem ENTREGA válida → em decisão; PARECER APROVADO → aprovada_pelo_auditor;
// CORRIGIR → correção ao autor (até 3 rodadas); decisão do Renato só com prova da PTS ligada à aprovação → encerrada; cada conclusão 1 vez.
import { createHash } from "node:crypto";
import { EQUIPE, ESCOPO_LAB, RENATO } from "./equipe.mjs";
const AREAS = { "desenvolvedor-7": ["frontend"], "desenvolvedor-8": ["frontend"], "desenvolvedor-3": ["auditoria"], "desenvolvedor-5": ["auditoria"] };
const RE_ENT = /^ENTREGA: repo=([\w.-]+\/[\w.-]+) ramo=(\S+) commit=([0-9a-f]{40})$/m;
const RE_PAR = /^\s*PARECER:\s*(APROVADO|CORRIGIR)\s+ordem=(ORD-\S+)\s+commit=([0-9a-f]{40})\s/m;
const hash = (o) => createHash("sha256").update(JSON.stringify(o)).digest("hex");
export function criarMaestroSimulado() {
  const conferirEntrega = (detalhe, { ordem, pontas }) => {
    const m = String(detalhe || "").match(RE_ENT), erros = [];
    if (!m) return { ok: false, entrega: null, erros: ["E-1 sem a linha ENTREGA"] };
    const e = { repo: m[1], ramo: m[2], commit: m[3] }, rep = ESCOPO_LAB.repositorios[e.repo];
    if (!rep || rep.classe !== "execucao") erros.push("E-4 repositório fora do escopo de execução");
    if (e.ramo !== "entrega/" + String(ordem).toLowerCase()) erros.push("E-6 ramo não é o da ordem");
    if (pontas && pontas[e.repo]?.[e.ramo] !== e.commit) erros.push("E-7 commit não é a ponta do ramo");
    return { ok: !erros.length, entrega: e, erros };
  };
  return {
    origem: "simulado", componente: "maestro-simulado (D8)", commit: null, conferirEntrega,
    rodada({ estadoTexto, demandas = [], painel, conclusoes = [], decisoes = [], linhasPTS = [], janela }) {
      const st = estadoTexto ? JSON.parse(estadoTexto).estado : { versao: "SIM/1", demandas: [], processadas: {}, rodada: 0 };
      st.rodada++; const andamento = [], impedimentos = [], sugestoes = [], aguardando = [];
      for (const d of demandas) if (!st.demandas.some((x) => x.id === d.id)) st.demandas.push({ ...d, situacao: "pendente" });
      for (const c of conclusoes) {
        const k = `${c.ordem}|${c.em}`; if (st.processadas[k]) continue; st.processadas[k] = st.rodada;
        const dm = st.demandas.find((x) => x.tarefa === c.tarefa && x.finalidade === c.finalidade && !["encerrada", "concluida"].includes(x.situacao)); if (!dm) continue;
        const origem = dm.origem ? st.demandas.find((x) => x.id === dm.origem) : dm;
        if (dm.tipo === "executar") {
          const conf = conferirEntrega(c.detalhe, { ordem: c.ordem });
          if (!conf.ok) { dm.situacao = "em_decisao"; dm.motivo = conf.erros.join("; "); impedimentos.push({ tipo: "conclusao_sem_entrega", demanda: dm.id, motivo: dm.motivo, para: "joana" }); continue; }
          if (dm.origem) dm.situacao = "concluida";
          origem.autores = [...new Set([...(origem.autores || []), c.para])];
          origem.entregas = [...(origem.entregas || []), { rodada: (origem.entregas || []).length + 1, ...conf.entrega, por: c.para, ordem: c.ordem }];
          origem.situacao = "entregue"; const n = origem.entregas.length;
          st.demandas.push({ id: `${origem.id}-AUD${n}`, titulo: `Auditoria ${n} de ${origem.titulo}`, area: "auditoria", tipo: "auditar", tarefa: origem.tarefa, finalidade: `auditoria-${n}`,
            origem: origem.id, rodada: n, commit_auditado: conf.entrega.commit, entrega: conf.entrega, autor_entrega: origem.autores, situacao: "pendente", prioridade: origem.prioridade });
        } else {
          const p = String(c.detalhe || "").match(RE_PAR);
          if (!p || p[2] !== c.ordem || p[3] !== dm.commit_auditado) { dm.situacao = "em_decisao"; continue; }
          dm.situacao = "concluida"; origem.auditores = [...new Set([...(origem.auditores || []), c.para])];
          if (p[1] === "APROVADO") { origem.situacao = "aprovada_pelo_auditor"; origem.aprovacao = { ordem: c.ordem, commit: p[3], por: c.para, auditoria: dm.id, em: c.em }; }
          else if (dm.rodada >= 3) origem.situacao = "em_decisao";
          else { origem.situacao = "em_correcao"; st.demandas.push({ id: `${origem.id}-COR${dm.rodada}`, titulo: `Correção ${dm.rodada} de ${origem.titulo}`, area: origem.area, tipo: "executar",
            tarefa: origem.tarefa, finalidade: `correcao-${dm.rodada}`, origem: origem.id, autor_preferido: origem.autores.at(-1), situacao: "pendente", prioridade: origem.prioridade }); }
        }
      }
      for (const d of decisoes) {
        const dm = st.demandas.find((x) => x.id === d.demanda); if (!dm || dm.situacao !== "aprovada_pelo_auditor" || d.por !== "renato") continue;
        if (d.referencia !== dm.aprovacao.ordem || d.commit !== dm.aprovacao.commit) { dm.situacao = "em_decisao"; continue; }
        const l = linhasPTS.find((x) => String(x.id) === String(d.prova?.id));
        if (!l || l.tarefa !== dm.tarefa || l.motivo !== "aprovacao" || l.por !== RENATO || Date.parse(l.decidido_em) < Date.parse(dm.aprovacao.em)) { andamento.push({ demanda: dm.id, motivo: "decisão sem prova válida" }); continue; }
        if (d.resultado === "aprovar" && l.decisao === "aprovada") { dm.situacao = "encerrada"; dm.encerrada_em = d.em; } else if (d.resultado !== "aprovar") dm.situacao = "em_decisao";
      }
      const vivas = new Set((painel?.ordens || []).filter((o) => !["concluida", "cancelada", "recusada"].includes(o.estado)).map((o) => o.para));
      const usados = new Set();
      for (const dm of st.demandas.filter((x) => x.situacao === "pendente")) {
        if ((painel?.ordens || []).some((o) => o.tarefa === dm.tarefa && o.texto.startsWith(`[finalidade: ${dm.finalidade}]`) && o.estado !== "concluida")) { aguardando.push({ demanda: dm.id, motivo: "ordem viva" }); continue; }
        const apt = EQUIPE.filter((e) => (AREAS[e.id] || []).includes(dm.area) && e.tipos.includes(dm.tipo) && !(dm.autor_entrega || []).includes(e.id) && janela?.[e.id] === true && !vivas.has(e.id) && !usados.has(e.id))
          .sort((a, b) => (b.id === dm.autor_preferido) - (a.id === dm.autor_preferido) || a.apelido.localeCompare(b.apelido));
        if (!apt.length) { impedimentos.push({ tipo: "especialista_indisponivel", demanda: dm.id, motivo: "ninguém livre com a área " + dm.area, para: "joana" }); continue; }
        usados.add(apt[0].id);
        sugestoes.push({ agente: apt[0].id, apelido: apt[0].apelido, demanda: dm.id, titulo: dm.titulo, tipo: dm.tipo, motivo: [`área ${dm.area}`, "livre"],
          ordem_proposta: { para: apt[0].id, tarefa: dm.tarefa, tipo: dm.tipo, texto: `[finalidade: ${dm.finalidade}] ${dm.titulo}` } });
      }
      return { estadoTexto: JSON.stringify({ estado: st, sha256: hash(st) }), demandas: st.demandas, sugestoes, impedimentos, andamento, aguardando };
    },
  };
}
