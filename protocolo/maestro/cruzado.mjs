// MAESTRO/1 · etapa 2: validação CRUZADA de esquema MAESTRO/1 × PTS 1.2 (protocolo/pts-1.2.schema.json).
// Duas conferências:
//  X1 estrutural: todo campo e todo valor de enum dos blocos evidencia/testes/custo do MAESTRO/1 existe na PTS 1.2
//     (exceto os campos próprios do MAESTRO declarados em EXTRAS_MAESTRO, que NÃO vão para a PTS);
//  X2 por evento: paraPts(ev) gera os blocos da PTS 1.2 e eles passam no schema da PTS (validador do núcleo, com
//     "format: date-time" conferido por instanteMs — o mesmo critério fail-closed do D3-M1).
import { validarSchema, instanteMs } from "./maestro-core.mjs";

export const EXTRAS_MAESTRO = Object.freeze({ custo: ["medicao", "fonte", "sessoes"], testes: ["comando"], evidencia: [] });
const BLOCOS = [["evidencia", (p) => p.properties.evidencias.items], ["testes", (p) => p.properties.testes], ["custo", (p) => p.properties.custo]];

/** schema PTS sem "format" (o validador do núcleo recusa palavra desconhecida); devolve também os caminhos date-time */
function semFormato(s, cam = "$", datas = []) {
  if (Array.isArray(s)) return [s.map((x, i) => semFormato(x, cam + "[" + i + "]", datas)[0]), datas];
  if (!s || typeof s !== "object") return [s, datas];
  const o = {};
  for (const [k, v] of Object.entries(s)) {
    if (k === "format") { if (v === "date-time") datas.push(cam); continue; }
    o[k] = semFormato(v, k === "properties" ? cam : k === "items" ? cam + "[]" : cam + "." + k, datas)[0];
  }
  return [o, datas];
}

export function compararBlocos(maestro, pts) {
  const dif = [];
  for (const [nome, sub] of BLOCOS) {
    const m = maestro.$defs[nome], p = sub(pts);
    for (const [campo, def] of Object.entries(m.properties)) {
      if ((EXTRAS_MAESTRO[nome] || []).includes(campo)) continue;
      const pd = p.properties[campo];
      if (!pd) { dif.push(`X1: ${nome}.${campo} não existe na PTS 1.2`); continue; }
      if (def.enum && pd.enum) for (const v of def.enum) if (!pd.enum.includes(v)) dif.push(`X1: ${nome}.${campo} = ${v} não existe na PTS 1.2`);
      const itM = def.items?.properties, itP = pd.items?.properties;
      if (itM && itP) for (const [c2, d2] of Object.entries(itM)) {
        if (!itP[c2]) dif.push(`X1: ${nome}.${campo}[].${c2} não existe na PTS 1.2`);
        else if (d2.enum && itP[c2].enum) for (const v of d2.enum) if (!itP[c2].enum.includes(v)) dif.push(`X1: ${nome}.${campo}[].${c2} = ${v} não existe na PTS 1.2`);
      }
    }
    for (const r of p.required || []) if (!(r in m.properties)) dif.push(`X1: PTS 1.2 exige ${nome}.${r}, ausente no MAESTRO/1`);
  }
  return dif;
}

const tira = (o, ks) => Object.fromEntries(Object.entries(o).filter(([k]) => !ks.includes(k)));
/** Blocos PTS 1.2 que o evento gera. Custo: PTS exige brl; com usd = 0 e sem brl, brl = 0 (sem conversão); com usd > 0 e sem brl, não converte (erro). */
export function paraPts(ev) {
  const ent = ev.tipo === "entrega" ? ev.corpo : ev.tipo === "correcao" ? ev.corpo.entrega : null;
  const erros = [];
  const c = tira(ev.custo, EXTRAS_MAESTRO.custo);
  if (c.brl == null) { if (c.usd === 0) c.brl = 0; else erros.push("X2: custo em US$ sem R$/PTAX não converte para PTS 1.2 (R-PTS-06)"); }
  let testes = null, evidencias = [];
  if (ent) { testes = tira(ent.testes, EXTRAS_MAESTRO.testes); evidencias = ent.evidencias; }
  if (ev.tipo === "parecer") {
    const p = ev.corpo;
    testes = {
      resultado: p.veredito === "reprovado" ? "reprovado" : "aprovado",
      origem: "auditoria_independente",
      suite: { repositorio: p.suite.repositorio, commit: p.suite.commit, execucao_url: null },
      itens: p.achados.map((a) => ({ nome: `${a.id} ${a.titulo}`.slice(0, 200), resultado: a.correcao_exigida ? "falha" : "alerta", ...(a.detalhe ? { detalhe: a.detalhe } : {}) })),
    };
    evidencias = p.evidencias;
  }
  return { custo: c, testes, evidencias, erros };
}

export function validarCruzado(pts, ev) {
  const { custo, testes, evidencias, erros } = paraPts(ev);
  const out = [...erros];
  const checar = (nome, sub, v) => {
    const [s, datas] = semFormato(sub);
    for (const x of validarSchema({ ...s, $defs: {} }, v)) out.push(`X2: ${nome}${x.slice(1)}`);
    if (datas.length && v && typeof v === "object") for (const k of ["em"]) if (k in v && !Number.isFinite(instanteMs(v[k]))) out.push(`X2: ${nome}.${k} não é date-time válido`);
  };
  checar("custo", pts.properties.custo, custo);
  if (testes) checar("testes", pts.properties.testes, testes);
  evidencias.forEach((e, i) => checar(`evidencias[${i}]`, pts.properties.evidencias.items, e));
  return out;
}
