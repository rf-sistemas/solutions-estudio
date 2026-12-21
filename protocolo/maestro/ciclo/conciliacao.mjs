// Maestro fase 3 · conciliação das conclusões ANTIGAS sem a linha ENTREGA (D1, 21/12/2026). SÓ CÁLCULO.
// Não altera o histórico (ordens e atividade ficam como estão no banco) e não inventa entrega: só propõe a linha quando o que a
// própria conclusão diz (ramo e commit citados) é confirmado por evidência real coletada do git (coletar-evidencias.mjs).
// Verificações (todas precisam passar para "conciliada"):
//   C-1 a conclusão cita um ramo e um commit ("ramo X" / "commit <sha>")
//   C-2 o commit citado tem 40 hexadecimais (sha curto só vale se for único na evidência; senão "parcial")
//   C-3 o ramo citado existe em exatamente UM repositório do escopo (leitura ls-remote datada)
//   C-4 o commit existe nesse repositório
//   C-5 o commit é a ponta do ramo ou está contido nele
//   C-6 o ramo é o da própria ordem (entrega/<código em minúsculas>): vínculo ordem ↔ entrega
//   C-7 o git não mostra autoria do D3 (a prova de autoria é a V-6 do D4, conferida antes de encaminhar ao D3)
// Resultado por conclusão: conciliada | parcial (há evidência mas algo diverge → decisão humana) | sem_evidencia.
// A linha proposta é "ENTREGA-CONCILIADA: …" (nunca "ENTREGA:"), para nunca se confundir com o que o D1 escreveu na época.
// O Maestro só a usa depois do aceite registrado (Joana/Renato), por uma VISÃO em memória do painel (vistaConciliada).

export const VERSAO = "MAESTRO-CONCILIACAO/1";
const RE_COMMIT = /\bcommit\s+([0-9a-f]{7,40})\b/i, RE_RAMO = /\bramo\s+((?:entrega|claude)\/[\w./-]*[\w-])/i;

/** quais conclusões entram: ordem executar concluída cuja conclusão NÃO passa no padrão */
export function pendentesDeConciliacao(painel, dep, opc = {}) {
  return (painel?.ordens || []).filter((o) => o.tipo === "executar" && o.estado === "concluida")
    .map((o) => ({ o, det: (o.atividade || []).filter((a) => a.fase === "conclusao").map((a) => a.detalhe || "").join("\n") }))
    .filter(({ det }) => !dep.conferirConclusao(det, dep, opc).ok);
}

export function conciliar(painel, evid, dep, opc = {}) {
  const itens = pendentesDeConciliacao(painel, dep, opc).sort((a, b) => a.o.id - b.o.id).map(({ o, det }) => {
    const v = [], ok = (id, cond, fato) => { v.push({ id, ok: !!cond, fato }); return !!cond; };
    const mc = det.match(RE_COMMIT), mr = det.match(RE_RAMO);
    const temCitacao = ok("C-1", mc && mr, mc && mr ? `cita ramo ${mr[1]} e commit ${mc[1]}` : "a conclusão não cita ramo e commit");
    if (!temCitacao) return { codigo: o.codigo, tarefa: o.tarefa, situacao: "sem_evidencia", verificacoes: v };
    let sha = mc[1].toLowerCase(); const ramo = mr[1];
    if (sha.length < 40) {
      const cand = Object.keys(evid.commits || {}).filter((k) => k.startsWith(sha));
      ok("C-2", cand.length === 1, cand.length === 1 ? `sha curto ${sha} → ${cand[0]} (único na evidência)` : `sha curto ${sha}: ${cand.length} candidatos`);
      if (cand.length === 1) sha = cand[0];
    } else ok("C-2", true, "sha completo (40)");
    const repos = Object.entries(evid.ramos || {}).filter(([, rs]) => ramo in rs).map(([r]) => r);
    ok("C-3", repos.length === 1, repos.length === 1 ? `ramo ${ramo} existe em ${repos[0]} (ls-remote ${evid.lido_em})` : repos.length ? `ramo em ${repos.length} repositórios: ${repos.join(", ")}` : `ramo ${ramo} não existe em nenhum repositório do escopo (ls-remote ${evid.lido_em})`);
    const repo = repos.length === 1 ? repos[0] : null, c = evid.commits?.[sha];
    ok("C-4", c && c.existe && c.repo === repo, c?.existe ? `commit ${sha.slice(0, 7)} existe em ${c.repo}` : `commit ${sha.slice(0, 7)} não encontrado`);
    const ponta = repo ? evid.ramos[repo][ramo] : null;
    ok("C-5", ponta === sha || (c?.contido_em || []).includes(ramo), ponta === sha ? `é a ponta atual de ${ramo}` : (c?.contido_em || []).includes(ramo) ? `está contido em ${ramo} (ponta ${ponta?.slice(0, 7)})` : `não está em ${ramo}`);
    const esperado = "entrega/" + String(o.codigo).toLowerCase();
    ok("C-6", ramo === esperado, ramo === esperado ? "ramo é o da própria ordem" : `ramo citado ${ramo} ≠ ramo da ordem ${esperado}`);
    // C-7 não decide aqui: o nome no git ("Claude") não distingue D1 de D3. A autoria é conferida pela porta do D4 (V-6) antes de
    // encaminhar ao D3; aqui só se recusa quando o git JÁ mostra o D3.
    if (c?.d3) ok("C-7", false, `autoria do D3 no git (${c.autor})`);
    const todas = v.every((x) => x.ok);
    const r = { codigo: o.codigo, tarefa: o.tarefa, situacao: todas ? "conciliada" : (c?.existe ? "parcial" : "sem_evidencia"), verificacoes: v };
    if (todas) r.proposta = `ENTREGA-CONCILIADA: repo=${repo} ramo=${ramo} commit=${sha} ordem=${o.codigo} evidencia=${evid.sha256 ?? "?"}`;
    if (todas) { r.entrega = { repo, ramo, commit: sha }; r.autoria = `a conferir pela V-6 (porta de autoria do D4); git mostra ${c.autor}`; }
    return r;
  });
  const por = {}; for (const i of itens) por[i.situacao] = (por[i.situacao] || 0) + 1;
  return { versao: VERSAO, evidencia: { lido_em: evid.lido_em, sha256: evid.sha256 ?? null }, total: itens.length, resumo: por, itens,
    aviso: "proposta: o histórico do banco não foi alterado; a linha conciliada só vale depois do aceite (Joana/Renato) e é usada numa visão em memória" };
}

/**
 * Visão em memória do painel com as conclusões conciliadas e ACEITAS: acrescenta a linha ENTREGA à conclusão, precedida de uma
 * marca explícita. O painel original não é tocado (cópia profunda). Item sem aceite, não conciliado ou de outra ordem é ignorado.
 * @param aceites  [{ codigo, commit, por: "joana"|"renato", em }]  — o commit do aceite precisa ser o da conciliação
 */
export function vistaConciliada(painel, conciliacao, aceites = []) {
  const copia = JSON.parse(JSON.stringify(painel ?? { ordens: [] }));
  const porCodigo = new Map(conciliacao.itens.filter((i) => i.situacao === "conciliada").map((i) => [i.codigo, i]));
  const usados = [];
  for (const a of aceites) {
    const i = porCodigo.get(a.codigo); if (!i || i.entrega.commit !== a.commit || !["joana", "renato"].includes(a.por)) continue;
    const o = copia.ordens.find((x) => x.codigo === a.codigo); if (!o) continue;
    const conc = (o.atividade || []).filter((x) => x.fase === "conclusao").pop(); if (!conc) continue;
    conc.detalhe = `${conc.detalhe ?? ""}\n[conciliação ${VERSAO}, aceita por ${a.por} em ${a.em}; evidência ${conciliacao.evidencia.sha256}]\nENTREGA: repo=${i.entrega.repo} ramo=${i.entrega.ramo} commit=${i.entrega.commit}`;
    conc.conciliada = true; usados.push(a.codigo);
  }
  return { painel: copia, conciliadas: usados };
}
