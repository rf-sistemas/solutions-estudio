#!/usr/bin/env node
// Registro de Agentes — fase M1: comparação recorrente, SÓ LEITURA (DEV102 etapa 2, entrega 2). PREPARADA, NÃO ATIVADA.
// Junta, numa rodada: validar (com --base), comparar com as fontes atuais, avaliar acionamento (configurado × habilitado × janela ×
// bloqueio) e listar tudo o que está DESCONHECIDO. Com --anterior, diz o que mudou desde a rodada passada.
// Não chama rede, banco nem GitHub; não grava nada além de --saida. Quem agenda é registro-m1.yml (inerte fora de .github/).
//
//   node registro-agentes/m1/m1.mjs --estudio <clone> [--canal <clone do maestro-canal>] [--roteamento <roteamento.ts>] [--hml <leitura REGISTRO-HML/1>]
//        [--base <ref git>] [--janela <arquivo {valor,fonte,conferido_em}>] [--anterior <relatório>] [--saida <relatório>] [--exigir-fontes]
//        [--hml-max-idade-h <h>] [--fontes-obrigatorias estudio,roteamento,hml,canal]
// Saída: 0 sem divergência · 1 registro inválido ou divergência · 2 fonte obrigatória ausente (sempre) ou fonte indisponível (com --exigir-fontes)
import fs from "node:fs"; import path from "node:path"; import { fileURLToPath } from "node:url";
import * as R from "../registro-core.mjs";
import { carregar, validarTudo, comparar } from "../registro.mjs";

const DIR = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
export const VERSAO_M1 = "REGISTRO-M1/1";

/** Fonte → itens do comparador que dependem dela (para as fontes obrigatórias, C-7). */
export const FONTES = { estudio: ["central_politica", "delegacoes.joana"], canal: ["central_prazo_agente"], roteamento: ["roteamento.ALCANCE"], hml: ["hml"] };
export const AVISO_60_DIAS = "Em repositório público, o GitHub desliga workflow agendado após 60 dias sem atividade no repositório. Sinal: nenhum relatório novo em 24 h.";

export function rodada({ estudio, canal, roteamento, hml, hmlMaxIdadeH, hmlSha256, confianca, fontesObrigatorias = [], base, janela, anterior, agora } = {}, dir = DIR) {
  const em = agora || new Date().toISOString().replace(/\.\d{3}Z$/, "Z");
  const v = validarTudo(dir, base || null, { agora: em, confianca }), c = comparar({ estudio, canal, roteamento, hml, hmlMaxIdadeH, hmlSha256, agora: em }, dir), { agentes, escopo } = carregar(dir);
  const jan = janela && R.validarEstado(janela, "janela").length === 0 ? janela : { valor: R.DESCONHECIDO, fonte: janela ? "janela informada fora do formato" : "janela da Central não informada a esta rodada", conferido_em: null };
  const acionamento = agentes.map((a) => R.avaliarAcionamento(a, jan));
  const desconhecidos = [];
  if (jan.valor === R.DESCONHECIDO) desconhecidos.push({ item: "janela", fonte: jan.fonte });
  for (const a of agentes) {
    for (const k of a.canais || []) if (k.habilitado?.valor === R.DESCONHECIDO) desconhecidos.push({ item: `${a.id}.canais.${k.id}.habilitado`, fonte: k.habilitado.fonte });
    for (const d of a.identidades || []) if (["nao_declarada", "pendente"].includes(d.estado)) desconhecidos.push({ item: `${a.id}.identidades.${d.nome}`, fonte: `${d.estado}: ${d.fonte}` });
    for (const x of a.alcance || []) if (!x.prova) desconhecidos.push({ item: `${a.id}.alcance.${x.repositorio}`, fonte: "sem prova de alcance" });
  }
  for (const x of c.itens) if (x.situacao === "indisponivel") desconhecidos.push({ item: `fonte.${x.fonte}`, fonte: x.detalhe });
  // registro sem a informação (≠ ausente no HML, que é valor comparado)
  for (const x of c.itens) if (x.situacao === "sem_informacao") desconhecidos.push({ item: x.fonte, fonte: `registro sem a informação; o HML diz ${JSON.stringify(x.detalhe?.hml)}` });
  for (const a of agentes) for (const d of a.identidades || []) if (d.autoridade === "d3-chave-1" && (d.no_hml?.valor ?? R.DESCONHECIDO) === R.DESCONHECIDO) desconhecidos.push({ item: `${a.id}.identidades.${d.nome}.no_hml`, fonte: "registro sem a informação da presença no HML" });
  const divergencias = c.itens.filter((x) => x.situacao === "divergente").map((x) => x.fonte);
  const faltam = fontesObrigatorias.filter((f) => !(f in FONTES) || c.itens.some((x) => x.situacao === "indisponivel" && FONTES[f].includes(x.fonte)));
  const irregulares = [
    ...(escopo.irregularidade_global ? [{ item: "global", fato: escopo.irregularidade_global.fato, tratamento: escopo.irregularidade_global.tratamento }] : []),
    ...agentes.flatMap((a) => (a.alcance_irregular || []).map((x) => ({ item: `${a.id}.alcance_irregular.${x.repositorio}`, ramos: x.ramos, tratamento: x.tratamento }))),
    ...agentes.flatMap((a) => (a.canais || []).filter((k) => k.irregularidade).map((k) => ({ item: `${a.id}.canais.${k.id}`, fato: k.irregularidade }))),
  ];
  const registradas = agentes.flatMap((a) => (a.divergencias || []).map((d) => ({ item: `${a.id}.${d.campo}`, ref: d.ref, decisao: d.decisao })));
  const rel = { versao: VERSAO_M1, em, registro: { ok: v.ok, agentes: v.agentes, base: v.base, erros: v.erros },
    fontes: { obrigatorias: fontesObrigatorias, faltam }, comparacao: { ok: c.ok, divergencias, indisponiveis: c.indisponiveis, itens: c.itens },
    acionamento, desconhecidos, irregulares, divergencias_registradas: registradas, aviso: AVISO_60_DIAS };
  if (anterior) {
    const chave = (l) => new Set(l), antD = chave(anterior.comparacao?.divergencias || []), agoraD = chave(divergencias);
    const estados = (r) => Object.fromEntries((r.acionamento || []).flatMap((a) => (a.canais || []).map((k) => [`${a.agente}/${k.canal}`, k.acionavel])));
    const ea = estados(anterior), eh = estados(rel);
    const antU = new Set((anterior.desconhecidos || []).map((x) => x.item)), agoraU = new Set(desconhecidos.map((x) => x.item));
    rel.novidades = {
      desde: anterior.em || null,
      novas_divergencias: [...agoraD].filter((x) => !antD.has(x)),
      divergencias_resolvidas: [...antD].filter((x) => !agoraD.has(x)),
      acionamento_mudou: Object.keys({ ...ea, ...eh }).filter((k) => ea[k] !== eh[k]).map((k) => ({ canal: k, antes: ea[k] ?? null, agora: eh[k] ?? null })),
      novos_desconhecidos: [...agoraU].filter((x) => !antU.has(x)),
      desconhecidos_resolvidos: [...antU].filter((x) => !agoraU.has(x)),
      registro_passou_a_falhar: anterior.registro?.ok === true && !v.ok,
    };
  }
  rel.codigo = !v.ok || divergencias.length ? 1 : faltam.length || c.indisponiveis ? 2 : 0;
  return rel;
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const arg = (n) => { const i = process.argv.indexOf("--" + n); return i > 0 ? process.argv[i + 1] : null; };
  const lerJ = (p) => (p ? JSON.parse(fs.readFileSync(p, "utf8")) : null);
  const rel = rodada({ estudio: arg("estudio"), canal: arg("canal"), roteamento: arg("roteamento"), hml: arg("hml"), base: arg("base"),
    hmlMaxIdadeH: arg("hml-max-idade-h") ? Number(arg("hml-max-idade-h")) : null, hmlSha256: arg("hml-sha256") || process.env.HML_SHA256 || null, confianca: arg("confianca") || undefined, fontesObrigatorias: (arg("fontes-obrigatorias") || "").split(",").filter(Boolean), janela: lerJ(arg("janela")), anterior: lerJ(arg("anterior")), agora: process.env.M1_AGORA });
  const txt = JSON.stringify(rel, null, 1) + "\n";
  if (arg("saida")) fs.writeFileSync(arg("saida"), txt); else process.stdout.write(txt);
  console.error(`M1 ${rel.em}: registro ${rel.registro.ok ? "ok" : "INVÁLIDO"} · divergências ${rel.comparacao.divergencias.length} · registradas ${rel.divergencias_registradas.length} · indisponíveis ${rel.comparacao.indisponiveis} · obrigatórias faltando ${rel.fontes.faltam.length} · irregulares ${rel.irregulares.length} · desconhecidos ${rel.desconhecidos.length}`);
  // fonte obrigatória ausente SEMPRE falha (C-7); as outras só com --exigir-fontes
  process.exit(rel.codigo === 2 && !rel.fontes.faltam.length && !process.argv.includes("--exigir-fontes") ? 0 : rel.codigo);
}
