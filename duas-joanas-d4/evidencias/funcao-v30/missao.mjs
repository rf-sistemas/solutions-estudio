import { comReferencia } from "./referencia.mjs";   // D2: a referência atravessa a entrega única
// Missão autônoma da Joana nativa (D1, 27/12/2026, ordem do Renato 10:05). Sem rede, sem banco: gramática, ferramenta e textos.
// O titular dá a missão; o modelo da PRÓPRIA resposta devolve o plano pela ferramenta planejar_missao (sem chamada extra). Quem confere e decide é o banco (public.joana_missao).
// Cada etapa segue o ciclo D1–D3 já comprovado; a seguinte nasce sozinha quando o D3 aprova a anterior.
const norm = (t) => String(t ?? "").normalize("NFC").toLowerCase().normalize("NFD").replace(/[\u0300-\u036f]/g, "").replace(/[ \t\r]+/g, " ").trim();
// igual a joana_memoria._missao_texto: "Missão: …" ou "(Sua|A|Nossa) missão (de hoje|hoje|desta conversa|agora) é …"; pergunta não é missão
const RE_MISSAO = /^(?:(?:oi|ola|bom dia|boa tarde|boa noite|joana)[,!. ]+)*(?:missao ?:|(?:a |sua |nossa )?missao(?: de hoje| hoje| desta conversa| agora)? (?:e|sera)\b)/;
export const pareceMissao = (texto) => { const n = norm(texto); return RE_MISSAO.test(n) && !/\?\s*$/.test(n); };
export const FERRAMENTA_MISSAO = {
  type: "function", name: "planejar_missao", strict: true,
  description: "Registra a MISSÃO que o titular deu nesta mensagem como um plano de etapas de desenvolvimento, que sai sozinho: cada etapa vira uma tarefa e uma ordem ao D1, auditada pelo D3; quando o D3 aprova uma etapa, a seguinte é emitida automaticamente. Use só com o que o titular pediu. Por padrão, UMA entrega verificável: agrupe código, testes, evidências, documentação e checklist do mesmo resultado. Só divida se houver entregas realmente independentes ou dependências técnicas que exijam aprovação intermediária. Cada etapa já tem auditoria automática do D3; nunca crie uma etapa só de auditoria. Reaproveite trabalhos concluídos, sem repetir ordens. Cada etapa tem de ser algo que o D1 consegue entregar e o D3 consegue conferir em laboratório (código, testes, evidência). Não inclua implantar, publicar, mesclar, produção, gasto ou abrir janela: são atos do titular. Hoje só o D1 executa e só o D3 audita; os outros desenvolvedores não têm canal na Central.",
  parameters: { type: "object", additionalProperties: false, required: ["objetivo", "etapas"], properties: {
    objetivo: { type: "string", description: "o objetivo da missão, nas palavras do titular, em até 400 caracteres" },
    etapas: { type: "array", minItems: 1, maxItems: 6, description: "de 1 a 6 etapas, na ordem em que devem sair; a seguinte só começa depois da aprovação do D3 na anterior",
      items: { type: "object", additionalProperties: false, required: ["titulo", "objetivo", "referencia"], properties: { referencia: { type: ["string", "null"], description: "código TSK-… ou ORD-… que o titular CITOU e mandou aproveitar nesta etapa; null quando a etapa é trabalho novo. Nunca invente nem deduza um código" },
        titulo: { type: "string", description: "o que desenvolver, em até 120 caracteres" },
        objetivo: { type: "string", description: "o que deve ficar pronto e como o D3 confere, só com o que o titular disse ou o que a missão exige" } } } } } },
};

/** A exigência de entrega única vem do texto autêntico do titular, nunca do modelo. */
export function pediuEntregaUnica(texto) {
  const n = norm(texto).replace(/\s+/g, " ");
  return /\b(?:uma|1) (?:unica )?(?:entrega|etapa|ordem|tarefa) (?:unica|consolidada)\b|\b(?:uma|1) (?:unica|so) (?:entrega|etapa|ordem|tarefa)\b|\b(?:em|numa|num) (?:uma |1 )?so (?:entrega|etapa|ordem|tarefa)\b/.test(n)
    && !/\bnao (?:quero|faca|agrupe|consolide|use|limite|reduza|registre|emita) (?:em )?(?:uma|1) (?:unica|so) (?:entrega|etapa|ordem|tarefa)\b/.test(n)
    && !/\b(?:uma|1) (?:unica )?(?:entrega|etapa|ordem|tarefa) (?:unica |consolidada )?por etapa\b/.test(n);
}
/** Não perde requisitos: recusa sem gravar se o plano não couber no limite real do banco. */
function planoEntregaUnicaBase(etapas) {
  if (!Array.isArray(etapas) || !etapas.length || etapas.length > 6) return { erro: "o plano precisa de 1 a 6 etapas válidas" };
  const limpas = etapas.map(x => ({ titulo: String(x?.titulo || "").trim(), objetivo: String(x?.objetivo || "").trim(), referencia: String(x?.referencia || "").trim().toUpperCase() || null }));
  if (limpas.some(x => x.titulo.length < 5 || x.objetivo.length < 10)) return { erro: "cada item deve ter título e objetivo verificáveis" };
  const titulo = limpas[0].titulo.slice(0, 120);
  const objetivo = limpas.length === 1 ? limpas[0].objetivo :
    "Consolidar tudo em uma única tarefa do D1, com testes e evidências. O D3 audita ao final, sem etapa própria de auditoria. Escopo e critérios: " +
    limpas.map(x => x.titulo + ": " + x.objetivo).join(" | ");
  if (objetivo.length > 1500) return { erro: "o plano consolidado ultrapassa 1500 caracteres; resuma sem perder requisitos antes de registrar" };
  return { etapas: [{ titulo, objetivo }] };
}
export function ferramentaMissao(unica) {
  if (!unica) return FERRAMENTA_MISSAO;
  return { ...FERRAMENTA_MISSAO, parameters: { ...FERRAMENTA_MISSAO.parameters, properties: { ...FERRAMENTA_MISSAO.parameters.properties, etapas: { ...FERRAMENTA_MISSAO.parameters.properties.etapas, maxItems: 1, description: "EXATAMENTE uma etapa que consolida código, testes, evidências, checklist e recuperação se pedidos. O D3 audita automaticamente." } } } };
}

export const LINHA_MISSAO = "O titular deu uma MISSÃO nesta mensagem. Planeje e registre agora com planejar_missao. Prefira uma etapa consolidada; só divida quando indispensável e autorizado pelo escopo. Testes, evidências, documentação e checklist do mesmo resultado integram a entrega, e o D3 já audita toda etapa (não crie uma etapa de auditoria). Não repita trabalho aprovado. Se o titular pediu UMA entrega, registre exatamente uma etapa, sem pedir confirmação. Depois diga em poucas frases o plano. Se a missão pede algo que nenhuma etapa pode fazer (atos do titular, desenvolvedores sem canal), diga isso com clareza, sem prometer.";
const ESTADOS = { pendente: "pendente", em_curso: "em curso", concluida: "aprovada pelo D3", parada: "PARADA", cancelada: "cancelada" };
/** seção do pedido ao modelo: as missões deste pedido, como o banco devolveu */
export function textoMissoes(s) {
  if (!s || s.status !== 200 || !s.autorizado || !(s.missoes || []).length) return null;
  const L = ["MISSÕES DESTE PEDIDO (lidas agora; só isto está confirmado):"];
  for (const m of s.missoes) { L.push(`- ${m.codigo} (mensagem ${m.seq}) · ${m.estado}${m.motivo ? ": " + m.motivo : ""} · etapa atual ${m.etapa_atual} de ${m.etapas.length}`);
    for (const e of m.etapas) L.push(`  ${e.n}. ${e.titulo} · ${ESTADOS[e.estado] || e.estado}${e.tarefa ? " · tarefa " + e.tarefa : ""}${e.ordem ? " · ordem " + e.ordem : ""}${e.motivo && e.estado !== "concluida" ? " · " + e.motivo : ""}`); }
  return L.join("\n");
}
/** linha final, escrita pelo servidor */
export function reciboMissao(r, reciboItem) {
  if (r.incerto) return `Registro: missão N\u00c3O confirmada: ${r.incerto}. Será conferida na próxima mensagem.`;
  if (r.recusa) return `Registro: missão N\u00c3O registrada. Motivo: ${String(r.recusa.motivo).replace(/\.$/, "")}.`;
  const m = r.missao, n = m.etapas.length;
  const etapas = m.etapas.map((e) => `${e.n}. ${e.titulo}`).join("; ");
  const primeira = r.item ? reciboItem({ item: r.item, ...(r.itemIncerto ? { incerto: r.itemIncerto } : {}) }).replace(/^Registro: /, "") : `a etapa 1 espera: ${m.etapas[0]?.motivo || "sem detalhe"}`;
  return `Registro: missão ${m.codigo} ${r.ja_existia ? "já registrada" : "registrada"} com ${n} etapa(s): ${etapas}. Etapa 1 — ${primeira} As próximas saem sozinhas, cada uma depois que o D3 aprovar a anterior; um "pare" seu interrompe a missão.`;
}
export const planoEntregaUnica = comReferencia(planoEntregaUnicaBase);
