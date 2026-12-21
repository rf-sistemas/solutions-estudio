// Gera o "instantâneo" da prévia: os dados REAIS lidos da Central (somente leitura), no formato de entrada do núcleo.
// O arquivo gerado NÃO vai para o repositório (o solutions-estudio é público): só para a prévia privada.
//
// Uso: node gerar-instantaneo.mjs <pasta-dos-dados> <saida.js>
//   <pasta>/central-bruto.json  {lido_em, ordens[+atividade], alertas, canais, agentes, decisoes, tarefas}  (SELECT nas tabelas pts_hml.*)
//   <pasta>/classes.json        [{decisao, classe, id}]                     (public.aprovacoes_classe)
//   <pasta>/demandas.json       [{id, titulo, status, ...}]                  (public.demandas + último demanda_eventos)
//   <pasta>/demandas-eventos.json {lido_em, demandas[], eventos[{demanda, quando, por, texto}]} (public.demandas + public.demanda_eventos; opcional, substitui o anterior)
//   <pasta>/ramos.tsv           repo \t ramo \t sha \t data \t título       (gh api …/commits/<ramo>)
//   <pasta>/registro.json       [{id, apelido, papel, situacao, bloqueado, tipos, canais}] (registro-agentes/agentes/*.json do D7, resumido)
//   <pasta>/sessoes.json        eventos SESSAO-MANUAL/1 (opcional; só quando houver a rota do D1)
//   <pasta>/maestro.json        saída de distribuir() do Maestro do D1 (opcional; SIMULACAO.json cenário A, com "simulado": true)
// Os textos já saem cortados e limpos (mesma regra do núcleo: sem cifra, sem tokens longos).
import { readFileSync, writeFileSync, existsSync } from "node:fs";
import { join } from "node:path";
import { createRequire } from "node:module";
const require = createRequire(import.meta.url);
const Core = require("./acompanhamento-core.js");

const [pasta, saida] = process.argv.slice(2);
if (!pasta || !saida) { console.error("uso: node gerar-instantaneo.mjs <pasta> <saida.js>"); process.exit(2); }
const ler = (n, padrao) => (existsSync(join(pasta, n)) ? JSON.parse(readFileSync(join(pasta, n), "utf8")) : padrao);
const c = ler("central-bruto.json", {});
const limpo = (t, n) => (t == null ? t : Core.limpar(t, n));

const ordens = (c.ordens || []).map((o) => ({
  codigo: o.codigo, para: o.para, tipo: o.tipo, estado: o.estado, prioridade: o.prioridade, origem: o.origem, tarefa: o.tarefa,
  criada_em: o.criada_em, atualizada_em: o.atualizada_em, texto: limpo(o.texto, 180),
  atividade: (o.atividade || []).map((a) => ({ fase: a.fase, em: a.em, por: a.por, detalhe: limpo(a.detalhe, 260) })),
}));
const ramos = existsSync(join(pasta, "ramos.tsv"))
  ? readFileSync(join(pasta, "ramos.tsv"), "utf8").split("\n").filter(Boolean).map((l) => { const [repo, ramo, sha, em, titulo] = l.split("\t"); return { repo: "rf-sistemas/" + repo, ramo, sha, em, titulo: limpo(titulo, 140) }; })
    .filter((r) => Core.devDoRamo(r.ramo))
  : [];

// demandas + histórico (public.demandas + public.demanda_eventos), lidos juntos; os textos saem cortados e limpos
const de = ler("demandas-eventos.json", null);
const demandasLidas = de ? de.demandas.map((d) => ({ ...d, titulo: limpo(d.titulo, 140),
  eventos: de.eventos.filter((e) => e.demanda === d.id).map((e) => ({ quando: e.quando, por: e.por, texto: limpo(e.texto, 220) })) })) : ler("demandas.json", []);
const entrada = {
  agora: de && Date.parse(de.lido_em) > Date.parse(c.lido_em) ? de.lido_em : c.lido_em,   // a leitura mais nova (o painel mede o tempo a partir dela)
  central: { ordens, alertas: (c.alertas || []).map((a) => ({ ...a, detalhe: limpo(a.detalhe, 200) })), canais: (c.canais || []).map(({ agente, tipo, ativo, limite_dia }) => ({ agente, tipo, ativo, limite_dia })) },
  resumo: { agentes: (c.agentes || []).map(({ id, ativo, modo, situacao, ultimo_batimento, prazo_execucao_min }) => ({ id, ativo, modo, situacao, ultimo_batimento, prazo_execucao_min })),
    tarefas: (c.tarefas || []).map((t) => ({ ...t, titulo: limpo(t.titulo, 120) })), decisoes: (c.decisoes || []).map((d) => ({ ...d, titulo: limpo(d.titulo, 120) })) },
  classes: ler("classes.json", []),
  demandas: demandasLidas,
  repositorio: ramos,
  registro: ler("registro.json", []),
  maestro: ler("maestro.json", null),   // saída de distribuir() do Maestro do D1 (SIMULACAO.json, cenário A): marcada como simulação
  fontes: [
    { nome: "Central (ordens, fases, alertas, canais)", situacao: "ok", detalhe: (c.ordens || []).length + " ordens dos últimos 30 dias" },
    { nome: "Registro do PTS (agentes, tarefas, decisões)", situacao: "ok", detalhe: (c.agentes || []).length + " agentes, " + (c.tarefas || []).length + " tarefas" },
    { nome: "Demandas da Joana", situacao: "ok", detalhe: demandasLidas.length + " demandas" + (de ? " e " + de.eventos.length + " registros do histórico (lidos em " + de.lido_em + "; textos resumidos)" : "") },
    { nome: "Registro de Agentes (D7, ramo claude/d7-registro-agentes da249c4)", situacao: "ok", detalhe: ler("registro.json", []).length + " cadastros (preparação; só id, apelido, papel, situação, bloqueio, tipos e canais)" },
    ...(ler("maestro.json", null) ? [{ nome: "Sugestões do Maestro (D1, ramo claude/d1-maestro-distribuicao 31e9626)", situacao: "ok", detalhe: "SIMULAÇÃO · cenário " + (ler("maestro.json", {}).cenario || "?") + " · " + (ler("maestro.json", {}).sugestoes || []).length + " sugestão(ões) · demandas fictícias, Registro real" }] : []),
    { nome: "Repositórios (ramos claude/dN-*)", situacao: "ok", detalhe: ramos.length + " ramos em solutions-estudio e solutions-tests" },
    existsSync(join(pasta, "sessoes.json"))
      ? { nome: "Sessões manuais (D1/D4)", situacao: "ok", detalhe: ler("sessoes.json", []).length + " evento(s)" }
      : { nome: "Sessões manuais (D1/D4)", situacao: "pendente", detalhe: "rota de leitura do D1 ainda não publicada; trabalho fora do Maestro não aparece" },
  ],
  sessoes: ler("sessoes.json", []),   // eventos SESSAO-MANUAL/1 (quando o D1 publicar a rota)
};
writeFileSync(saida, "/* Instantâneo REAL lido em " + c.lido_em + " (somente leitura). Gerado por gerar-instantaneo.mjs; não versionar. */\nwindow.ACOMP_INSTANTANEO = " + JSON.stringify(entrada) + ";\n");
console.log("ok", saida, ordens.length, "ordens,", ramos.length, "ramos");
