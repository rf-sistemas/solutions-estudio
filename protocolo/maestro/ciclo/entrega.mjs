// Maestro fase 3 · padrão OBRIGATÓRIO da conclusão de desenvolvimento (D1, 21/12/2026).
// A conclusão de toda ordem "executar" (execução ou correção) leva UMA linha, sozinha, no formato:
//     ENTREGA: repo=<dono/nome> ramo=<ramo> commit=<sha de 40 hexadecimais minúsculos>
// O leitor é o do D4 (autonomia-d4/coordenacao/proximo-passo.mjs, lerEntrega — V-1), injetado: sem segundo parser.
// Aqui ficam as conferências que o leitor não faz (falha fechada; cada recusa diz o motivo):
//   E-1 a linha existe e o leitor do D4 a reconhece            E-4 o repositório está no escopo do Registro (D7 escopo.json)
//   E-2 uma só entrega: duas linhas com conteúdos diferentes    E-5 o ramo não é protegido nesse repositório (main, od*, …)
//       são ambíguas (o leitor do D4 pegaria a última)          E-6 o sha tem exatamente 40 hexadecimais minúsculos
//   E-3 nenhuma linha "quase ENTREGA" malformada (inclui espaço     (sha curto ou maiúsculo não é aceito)
//       não ASCII ou caractere de controle na linha)
// Nada aqui escreve: devolve { ok, entrega, erros }.

export const FORMATO = "ENTREGA: repo=<dono/nome> ramo=<ramo> commit=<sha40>";
const RE_SHA = /^[0-9a-f]{40}$/, RE_REPO = /^[\w.-]+\/[\w.-]+$/, RE_RAMO = /^(?!-)[\w./-]{1,200}$/;
const RE_QUASE = /^[ \t]*ENTREGA[ \t]*:/i;   // toda linha que começa com "ENTREGA:" (bem ou mal formada)
// só ASCII imprimível e tabulação: o \s do JS aceita NBSP e outros espaços que o Postgres não aceita (mesma lição do D4, item 6 da v16)
const RE_ASCII = /^[\x20-\x7e\t]*$/;
const glob = (p) => new RegExp("^" + p.replace(/[.+^${}()|[\]\\]/g, "\\$&").replace(/\*/g, ".*") + "$");

/** monta a linha padrão (recusa campo inválido em vez de "consertar") */
export function linhaEntrega({ repo, ramo, commit }) {
  if (!RE_REPO.test(repo ?? "")) throw new Error("repo fora do formato dono/nome");
  if (!RE_RAMO.test(ramo ?? "") || /\s/.test(ramo)) throw new Error("ramo fora do formato");
  if (!RE_SHA.test(commit ?? "")) throw new Error("commit precisa de 40 hexadecimais minúsculos");
  return `ENTREGA: repo=${repo} ramo=${ramo} commit=${commit}`;
}

/**
 * @param {string} detalhe  texto da conclusão
 * @param {{ lerEntrega: (t:string)=>any }} dep  leitor do D4
 * @param {{ escopo?: any }} [opc]  escopo.json do Registro (D7); sem escopo → E-4/E-5 viram erro (falha fechada)
 */
export function conferirConclusao(detalhe, dep, opc = {}) {
  const erros = [], texto = typeof detalhe === "string" ? detalhe : "";
  const linhas = texto.split(/\r?\n/).filter((l) => RE_QUASE.test(l));
  const boas = linhas.map((l) => (RE_ASCII.test(l) ? dep.lerEntrega(l) : null)).filter(Boolean);
  if (!linhas.length) erros.push(`E-1 sem a linha "${FORMATO}"`);
  if (linhas.length > boas.length) erros.push(`E-3 linha ENTREGA malformada (o padrão é "${FORMATO}"; sha de 40 hexadecimais minúsculos)`);
  const distintas = [...new Set(boas.map((e) => `${e.repo} ${e.ramo} ${e.commit}`))];
  if (distintas.length > 1) erros.push(`E-2 ${distintas.length} entregas diferentes na mesma conclusão: ambígua`);
  const e = boas.length ? boas[boas.length - 1] : null;
  if (e) {
    if (!RE_SHA.test(e.commit)) erros.push("E-6 commit fora do padrão de 40 hexadecimais minúsculos");
    const rep = opc.escopo?.repositorios?.[e.repo];
    if (!opc.escopo) erros.push("E-4 sem o escopo do Registro para conferir o repositório");
    else if (!rep) erros.push(`E-4 repositório ${e.repo} fora do escopo do Registro`);
    else if ((rep.ramos_protegidos || []).some((p) => glob(p).test(e.ramo))) erros.push(`E-5 ramo ${e.ramo} é protegido em ${e.repo}: entrega só em ramo isolado`);
  }
  return { ok: erros.length === 0, entrega: erros.length ? null : e, erros };
}
