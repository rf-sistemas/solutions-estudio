#!/usr/bin/env node
// Divergências entre o acesso DECLARADO (registro-agentes, entrega 4, sem alteração) e o acesso COMPROVADO (inventario.json)
// e EFETIVO (permissão real da conta usada pelas sessões). Só leitura.
//   node divergencias.mjs --inventario <inventario.json> --registro <dir registro-agentes> [--saida <arquivo>]
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { casa, DESENVOLVEDORES, EQUIPE, agenteDoAutor } from "./inventario.mjs";

// entrega 5 (P-4): o mapa id → D vem da equipe do escopo (D1 a D8), não de lista fixa
export const ID_PARA_D = Object.fromEntries(Object.entries(EQUIPE).map(([d, x]) => [x.agente, d]));
const lerJ = (p) => JSON.parse(fs.readFileSync(p, "utf8"));

export function declarado(registroDir) {
  const out = Object.fromEntries(DESENVOLVEDORES.map((d) => [d, { cadastrado: false, papel: null, situacao: null, escrita: [], irregular: [], negado: [] }]));
  for (const f of fs.readdirSync(path.join(registroDir, "agentes")).filter((f) => f.endsWith(".json"))) {
    const a = lerJ(path.join(registroDir, "agentes", f)), d = ID_PARA_D[a.id]; if (!d) continue;
    Object.assign(out[d], { cadastrado: true, id: a.id, papel: a.papel, situacao: a.situacao });
    for (const x of a.alcance || []) for (const p of [...(x.escrita_ramos || []), ...(x.canal_ramos || [])]) out[d].escrita.push({ repositorio: x.repositorio, padrao: p, identidades: x.identidades || null });
    for (const x of a.alcance_irregular || []) for (const p of x.ramos || []) out[d].irregular.push({ repositorio: x.repositorio, padrao: p });
    for (const x of a.alcance_negado || []) out[d].negado.push({ repositorio: x.repositorio, identidades: x.identidades || null });
  }
  return out;
}

export function divergencias(inv, registroDir) {
  const dec = declarado(registroDir), escopo = lerJ(path.join(registroDir, "escopo.json"));
  const protegido = (repo, ramo) => (escopo.repositorios[repo]?.ramos_protegidos || []).some((p) => casa(p, ramo)) || /^(marco\/|correcoes\/)/.test(ramo);
  const lista = [];
  const add = (x) => lista.push({ n: `V-${String(lista.length + 1).padStart(2, "0")}`, ...x });
  // 1. efetivo × declarado: a conta é uma só e é administradora em todos os repositórios
  const repos = inv.repositorios.map((r) => r.repositorio);
  const admin = repos.filter((r) => inv.alcance_efetivo.D1.por_repositorio[r]?.admin === true);
  add({ classe: "efetivo_maior_que_declarado", gravidade: "alta", desenvolvedores: DESENVOLVEDORES,
    fato: `Todas as sessões agem como a conta ${inv.alcance_efetivo.D1.conta_github}, que é administradora em ${admin.length} de ${repos.length} repositórios do escopo (${admin.join(", ")}). O alcance efetivo de cada desenvolvedor é o mesmo e é total; o declarado é por ramo.`,
    prova: "evidencias/github-leitura.json (GET repos/*: permissions.admin = true)" });
  // 2. assinatura: uma chave só
  const chaves = {}; for (const r of inv.repositorios) for (const [k, autores] of Object.entries(r.chaves_de_assinatura)) if (k.startsWith("SHA256:")) for (const [a, n] of Object.entries(autores)) (chaves[k] ||= {})[agenteDoAutor(a)] = ((chaves[k] ||= {})[agenteDoAutor(a)] || 0) + n;
  for (const [k, por] of Object.entries(chaves)) if (Object.keys(por).length > 1)
    add({ classe: "assinatura_compartilhada", gravidade: "alta", desenvolvedores: Object.keys(por).filter((x) => DESENVOLVEDORES.includes(x)),
      fato: `A mesma chave ${k} assina commits atribuídos a ${Object.entries(por).map(([d, n]) => `${d} (${n})`).join(", ")}. A assinatura prova que o commit saiu de uma sessão da conta, não de qual desenvolvedor.`,
      prova: "evidencias/inventario.json (repositorios[].chaves_de_assinatura)" });
  // 3. comprovado fora do declarado
  for (const d of DESENVOLVEDORES) {
    const D = dec[d], vistos = new Map();
    for (const r of inv.repositorios) for (const b of r.ramos) {
      if (b.ramo === r.ramo_padrao) continue;
      const pelo = b.agente_pelo_ramo === d && b.commits_proprios > 0, autor = b.agentes_pelos_autores.includes(d);
      if (!pelo && !autor) continue;
      if (protegido(r.repositorio, b.ramo) && !pelo) continue; // ramo da direção/protegido: autoria histórica, tratado na classe 6
      const coberto = D.escrita.some((x) => x.repositorio === r.repositorio && casa(x.padrao, b.ramo));
      const irregular = D.irregular.some((x) => x.repositorio === r.repositorio && casa(x.padrao, b.ramo));
      if (coberto) continue;
      const chave = `${r.repositorio}|${irregular ? "irregular" : "nova"}`;
      if (!vistos.has(chave)) vistos.set(chave, { repositorio: r.repositorio, ja_registrada: irregular, ramos: [], evidencia: new Set() });
      const v = vistos.get(chave); v.ramos.push(b.ramo); v.evidencia.add(pelo && autor ? "nome do ramo e autor" : pelo ? "nome do ramo" : "nome do autor");
    }
    for (const v of vistos.values())
      add({ classe: v.ja_registrada ? "comprovado_fora_do_declarado_ja_registrado" : "comprovado_fora_do_declarado", gravidade: v.ja_registrada ? "media" : "alta", desenvolvedores: [d],
        fato: `${d}${D.cadastrado ? "" : " (sem cadastro)"} tem commits atribuídos a ele em ${v.repositorio}, em ${v.ramos.length} ramo(s) fora do alcance declarado${v.ja_registrada ? " (já está em alcance_irregular)" : ""}: ${v.ramos.slice(0, 6).join(", ")}${v.ramos.length > 6 ? ", …" : ""}.`,
        prova: `evidencias/inventario.json; atribuição por ${[...v.evidencia].join(" / ")} (declarada, não assinada por chave própria)` });
  }
  // 4. declarado sem comprovação
  for (const d of DESENVOLVEDORES) for (const x of dec[d].escrita) {
    const r = inv.repositorios.find((y) => y.repositorio === x.repositorio);
    const usado = r?.ramos.some((b) => b.ramo !== r.ramo_padrao && casa(x.padrao, b.ramo));
    if (!usado) add({ classe: "declarado_sem_uso", gravidade: "baixa", desenvolvedores: [d], fato: `${d} declara ${x.padrao} em ${x.repositorio} e não há ramo assim hoje.`, prova: "evidencias/inventario.json" });
  }
  // 5. ramos sem dono identificável
  for (const r of inv.repositorios) {
    const sem = r.ramos.filter((b) => b.ramo !== r.ramo_padrao && !b.agente_pelo_ramo && !protegido(r.repositorio, b.ramo) && b.agentes_pelos_autores.every((x) => !DESENVOLVEDORES.includes(x)));
    if (sem.length) add({ classe: "ramo_sem_dono", gravidade: "media", desenvolvedores: [], fato: `${r.repositorio}: ${sem.length} ramo(s) sem desenvolvedor identificável, só com autor genérico da conta: ${sem.map((b) => b.ramo).join(", ")}.`, prova: "evidencias/inventario.json" });
  }
  // 6. autoria de desenvolvedor em ramos protegidos ou da direção (informativo)
  for (const r of inv.repositorios) {
    const pr = r.ramos.filter((b) => b.ramo !== r.ramo_padrao && protegido(r.repositorio, b.ramo) && b.agentes_pelos_autores.some((x) => DESENVOLVEDORES.includes(x)));
    if (pr.length) add({ classe: "autoria_em_ramo_protegido", gravidade: "baixa", desenvolvedores: [...new Set(pr.flatMap((b) => b.agentes_pelos_autores.filter((x) => DESENVOLVEDORES.includes(x))))],
      fato: `${r.repositorio}: ${pr.length} ramo(s) protegidos ou da direção contêm commits de desenvolvedor (em geral, histórico trazido por PR aceito): ${pr.slice(0, 5).map((b) => b.ramo).join(", ")}${pr.length > 5 ? ", …" : ""}. Não prova escrita direta; sem assinatura por desenvolvedor, não dá para separar.`, prova: "evidencias/inventario.json" });
  }
  // 7. desenvolvedores sem cadastro e sem rastro
  for (const d of DESENVOLVEDORES) if (!dec[d].cadastrado) {
    const c = inv.alcance_comprovado[d], rastro = c.ramos_com_escrita.length + c.autoria_declarada_em.length;
    add({ classe: rastro ? "sem_cadastro_com_rastro" : "sem_cadastro_sem_rastro", gravidade: rastro ? "alta" : "media", desenvolvedores: [d],
      fato: rastro ? `${d} não tem cadastro no registro, mas tem rastro em ${rastro} ramo(s).` : `${d} não tem cadastro, ramo, autor nem emissor no HML. Se existir, hoje teria o alcance efetivo total da conta comum.`,
      prova: "registro-agentes/agentes/, evidencias/inventario.json" });
  }
  // 8. regras de proteção nos privados: efeito depende do plano
  for (const r of inv.repositorios) { const g = r.github; if (g?.visibilidade === "private" && Array.isArray(g.rulesets) && g.rulesets.length)
    add({ classe: "protecao_nao_comprovada", gravidade: "media", desenvolvedores: [], fato: `${r.repositorio} é privado e tem ${g.rulesets.length} ruleset(s) ativos (${g.rulesets.map((x) => x.nome).join(", ")}). No plano Free, rulesets em privados não valem; o plano não é legível por esta sessão, então o efeito não está comprovado.`, prova: "evidencias/github-leitura.json; docs.github.com, About rulesets" }); }
  return { versao: "DIVERGENCIAS-ALCANCE/1", lido_em: inv.lido_em, total: lista.length, por_classe: lista.reduce((o, x) => ((o[x.classe] = (o[x.classe] || 0) + 1), o), {}), divergencias: lista };
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const arg = (n) => { const i = process.argv.indexOf("--" + n); return i > 0 ? process.argv[i + 1] : null; };
  const out = divergencias(lerJ(arg("inventario")), arg("registro"));
  const txt = JSON.stringify(out, null, 1) + "\n";
  if (arg("saida")) fs.writeFileSync(arg("saida"), txt); else process.stdout.write(txt);
}
