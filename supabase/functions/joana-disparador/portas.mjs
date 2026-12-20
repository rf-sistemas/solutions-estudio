// DEV102 · joana-disparador — PORTAS de produção do disparador periódico (D1, 20/12/2026). LABORATÓRIO: não implantado, não agendado.
// Liga a REFERÊNCIA do D4 (autonomia-d4/coordenacao/disparador.mjs → laco.mjs → proximo-passo.mjs, sem cópia) às portas reais da v16:
//   situacao      pts_central_janela('situacao')                  historico   pts_central_d4('historico_tarefa')       (H-2)
//   retomaveis    pts_central_d4('candidatos_retomada')           autenticidade pts_central_d4('parecer_autenticado')  (V-5)
//   emitir        ORD/1 do EMISSOR PRÓPRIO 'joana-disparador' (delegação restrita K-2, assinada pelo Renato) → conferida pelo núcleo único
//                 (ordens-core) → pts_disparador('emitir') no banco (K-3 janela/escopo, K-4 marca pelo emissor) → emitir_unico (D4) → acionar() de
//                 pts-hml/central.ts com centralComTravas (acionar_checar → acionar_seguro): o MESMO caminho do ordem_emitir da v16
//   retomar       0.3.2 (R-1): confere a ORD gravada pela delegação vigente; depois acionar() com a cancela acionar_retomada (quem = joana): o MESMO caminho do ordem_retomar_pendente da v16
//   vez, interruptor, avisar  public.pts_disparador (supabase/disparador/d1_disparador.sql)
// Limites conferidos AQUI, na delegação assinada (K-2) e no banco (K-3/K-4) — três camadas independentes:
//   classe só hml_baixo_risco · destino só dev1-claude ou desenvolvedor-3 · tarefa só do escopo da janela vigente · validade = fim da
//   janela · nunca 'conhecidas' · nunca reabrir/cancelar/janela/credencial · sem chave própria configurada = nada é emitido.
// JS puro (sem import de plataforma): roda na Edge (Deno) e nos testes (Node). Tudo o que toca banco, rede ou segredo chega por deps.
// deno-lint-ignore-file no-explicit-any
import { rodada } from "../../../autonomia-d4/coordenacao/disparador.mjs";
import { tique } from "../../../autonomia-d4/coordenacao/laco.mjs";

export const VERSAO = "joana-disparador 0.3.2 (laboratório DEV102: emissor próprio; EN-a; R-1 retomada confere a assinatura vigente)";
// C-1 (D5 01f9383) / K-1, K-2 (D3 a9ce45f §8): emissor PRÓPRIO com delegação restrita, assinada pela passkey — nunca a delegação da Joana
export const EMISSOR = "joana-disparador", CLASSE = "hml_baixo_risco", AGENTES = ["dev1-claude", "desenvolvedor-3"], VALIDADE_MAX_H = 24;
export const TIPOS = { "dev1-claude": ["executar"], "desenvolvedor-3": ["auditar"] };   // C-4: exatamente o K-2 (o D4 só gera estes)
const RE_TSK = /^TSK-\d{8}-[0-9A-Z]{6}$/;

/**
 * deps = { rpc(fn, args) → data | throw, K (ordens-core), contexto() → ctx da delegação, acionar(rpc, id, extra?) (central.ts),
 *          chave: pkcs8 da chave própria | undefined, chaveId: string | undefined, agora?: () => Date, autoria?: (entrega) → … }
 */
export function montarPortas(deps) {
  const { rpc, K, contexto, acionar, chave, chaveId, autoria } = deps;
  const agora = deps.agora ?? (() => new Date());
  const op = (fn) => (o, p = {}) => rpc(fn, { op: o, p });
  const cen = op("pts_central"), d4 = op("pts_central_d4"), jan = op("pts_central_janela"), disp = op("pts_disparador");
  const centralT = (o, p) => (o === "emitir" ? d4("emitir_unico", p) : o === "acionar_checar" ? d4("acionar_seguro", p) : cen(o, p));   // = centralComTravas
  const recusa = (motivo) => ({ status: 403, recusado: true, erro: motivo });
  const iso = (d) => d.toISOString().replace(/\.\d+Z$/, "Z");
  return {
    interruptor: async () => (await disp("interruptor"))?.ligado === true,
    vez: { tomar: async (dono, ttl) => (await disp("tomar", { dono, ttl }))?.vez === true, soltar: async (dono) => { await disp("soltar", { dono }); } },
    situacao: () => jan("situacao", {}),
    historico: (t) => d4("historico_tarefa", { tarefa: t }),
    retomaveis: async () => (await disp("retomaveis"))?.candidatos ?? [],   // só as ordens do próprio emissor (acionar_retomada exige quem = emissor)
    autenticidade: (c) => d4("parecer_autenticado", { codigo: c }),
    ...(typeof autoria === "function" ? { autoria } : {}),
    avisar: (itens) => disp("avisar", { itens }),
    emitir: async (o) => {
      if (!chave || !chaveId) return recusa("chave própria do disparador não configurada: nada foi emitido");
      if (!o || typeof o !== "object") return recusa("ordem ausente");
      if (o.conhecidas !== undefined) return recusa("o disparador nunca usa a exceção de ordens conhecidas");
      if (o.classe !== undefined && o.classe !== CLASSE) return recusa(`classe ${o.classe} fora do disparador`);
      if (!AGENTES.includes(o.para)) return recusa(`destino ${o.para} fora do disparador`);
      if (!TIPOS[o.para].includes(o.tipo)) return recusa(`tipo ${o.tipo} não vai a ${o.para} pelo disparador`);
      if (!RE_TSK.test(String(o.tarefa)) || typeof o.texto !== "string") return recusa("tarefa ou texto fora do formato");
      const ab = (await jan("situacao", {}))?.aberta, t = agora();
      // o destino NÃO precisa estar na janela: ordem ao D3 bloqueado fica pendente para a rotina dele (D4 C-1); quem decide acionar é a Central
      if (!ab?.fim || !(new Date(ab.fim) > t) || !Array.isArray(ab.escopo) || !ab.escopo.includes(o.tarefa))
        return recusa("fora da janela vigente (fim ou escopo)");
      const fim = Math.min(new Date(ab.fim).getTime(), t.getTime() + VALIDADE_MAX_H * 3600e3);   // K-2: até 24 h e nunca além da janela
      const ordem = { versao: "ORD/1", ordem_id: K.novoIdOrdem(t), emissor: EMISSOR, chave_id: chaveId, classe: CLASSE, para: o.para, tipo: o.tipo,
        tarefa: o.tarefa, texto: o.texto, emitida_em: iso(t), expira_em: iso(new Date(Math.floor(fim / 1000) * 1000)) };
      const assinatura = await K.assinarEd25519(ordem, chave);
      const v = await K.conferirOrdem(ordem, assinatura, await contexto());
      if (!v.ok) return recusa("ordem recusada na conferência: " + v.motivo);
      // K-3/K-4 no BANCO: pts_disparador('emitir') confere janela e escopo, deriva a marca e o humano do emissor e chama emitir_unico (D4)
      const r = await disp("emitir", { ord: ordem, assinatura });
      if (r?.status !== 201) return { ...r, codigo: ordem.ordem_id, acionamento: null };
      return { ...r, codigo: ordem.ordem_id, acionamento: r.acionar ? await acionar(centralT, r.id) : null };
    },
    // R-1 (D3 98ab274, Q5): revogar a chave tem de alcançar a ordem já emitida. Antes de retomar, a ORD gravada é conferida de novo pela
    // delegação VIGENTE (mesma conferência da emissão e do reacionamento da Central). Não confere = nada acionado e aviso ao Renato.
    retomar: async (id) => {
      const g = await disp("para_retomar", { id });
      if (!g?.ord || typeof g.assinatura !== "string") return { acionado: false, recusado: true, erro: "ordem do disparador não encontrada" };
      const v = await K.conferirOrdem(g.ord, g.assinatura, await contexto());
      if (!v.ok) {
        await disp("avisar", { itens: [{ acao: "levar_ao_renato", etapa: "revogacao", tarefa: g.ord.tarefa, referencia: g.ord.ordem_id }] });
        return { acionado: false, recusado: true, erro: "ordem não confere mais (chave revogada ou delegação mudou): não retomada" };
      }
      return acionar((o, p) => (o === "acionar_checar" ? d4("acionar_retomada", { ...p, quem: EMISSOR }) : cen(o, p)), id);
    },
  };
}

/** Uma rodada completa (interruptor → janela → vez → tique → avisos → soltar). opc vai direto à rodada do D4. */
export const rodar = (deps, opc = {}) => rodada(montarPortas(deps), { dono: "joana_disparador", ...opc });

/** Resposta da Edge: só contagens e códigos (nenhum texto livre de banco, agente ou parecer sai daqui). */
export function resumo(r) {
  const RE_ORD = /^ORD-\d{8}-[0-9A-Z]{8}$/;
  return { executou: !!r?.executou, motivo: r?.executou ? null : String(r?.motivo ?? "").slice(0, 120),
    feitos: (r?.feitos ?? []).map((f) => ({ tarefa: RE_TSK.test(f.tarefa) ? f.tarefa : "?", acao: String(f.acao).slice(0, 30),
      codigo: RE_ORD.test(f?.resultado?.codigo ?? "") ? f.resultado.codigo : null, acionado: f?.resultado?.acionamento?.acionado ?? f?.resultado?.acionado ?? null })),
    para_humano: (r?.paraHumano ?? []).length, recusadas: (r?.recusadas ?? []).length };
}

/**
 * MODO ENSAIO (somente leitura) — para o 1º ensaio no HML com o INTERRUPTOR DESLIGADO e para o ensaio V-5:
 * o mesmo cálculo da rodada (tique do laço do D4 sobre o histórico real da tarefa), mas emitir e retomar viram INTENÇÕES registradas
 * na resposta; não toma a vez, não grava aviso, não assina, não aciona, não escreve nada. A conferência V-5 (parecer_autenticado) é a
 * leitura REAL e o resultado sai por ordem. Funciona com ou sem janela (sem janela, as tarefas vêm do pedido, no máximo 5).
 * Saída só com campos tipados (códigos, ações, etapas do D4, booleanos) — nenhum texto livre do banco, do agente ou do parecer.
 */
/** @param {any} deps @param {{ tarefas?: string[], aceitarSemEd25519?: boolean, agora?: () => Date }} [opc] */
export async function ensaio(deps, opc = {}) {
  const { tarefas, aceitarSemEd25519 = false, agora } = opc;
  const p = montarPortas(deps), intencoes = [], v5 = [];
  const RE_ORD = /^ORD-\d{8}-[0-9A-Z]{8}$/, RE_ETAPA = /^[a-z0-9-]{1,40}$/, RE_FIN = /^\[finalidade: ([a-z0-9_-]{1,40})\]/;
  const ro = {
    situacao: p.situacao, historico: p.historico, retomaveis: p.retomaveis, ...(p.autoria ? { autoria: p.autoria } : {}),
    autenticidade: async (c) => { const r = await p.autenticidade(c);
      v5.push({ codigo: RE_ORD.test(c) ? c : null, autenticado: r?.autenticado === true, so_ed25519: typeof r?.so_ed25519 === "boolean" ? r.so_ed25519 : null }); return r; },
    emitir: async (o) => { intencoes.push({ acao: "emitir", para: AGENTES.includes(o?.para) ? o.para : "?", tipo: String(o?.tipo ?? "").slice(0, 20),
      tarefa: RE_TSK.test(o?.tarefa) ? o.tarefa : "?", finalidade: (String(o?.texto ?? "").match(RE_FIN) || [])[1] ?? null }); return { simulado: true }; },
    retomar: async (id, codigo) => { intencoes.push({ acao: "retomar", codigo: RE_ORD.test(codigo) ? codigo : null }); return { simulado: true }; },
  };
  let ligado = false; try { ligado = await p.interruptor(); } catch { ligado = false; }
  const sit = await p.situacao(), escopo = Array.isArray(sit?.aberta?.escopo) ? sit.aberta.escopo : [];
  const lista = (Array.isArray(tarefas) && tarefas.length ? tarefas : escopo).filter((t) => RE_TSK.test(t)).slice(0, 5);
  const r = await tique(ro, lista, { corpo: () => "ensaio", aceitarSemEd25519: aceitarSemEd25519 === true, agora });
  const passo = (x) => ({ tarefa: x.tarefa, acao: String(x.acao).slice(0, 30), etapa: RE_ETAPA.test(x.etapa ?? "") ? x.etapa : null, referencia: RE_ORD.test(x.referencia ?? "") ? x.referencia : null });
  return { ensaio: true, escreveu: false, interruptor_ligado: ligado, janela: RE_ORD.test(sit?.aberta?.janela ?? "") ? sit.aberta.janela : null,
    modo_v5: aceitarSemEd25519 === true ? "transicao" : "estrito", tarefas: lista, intencoes, v5, para_humano: r.paraHumano.map(passo),
    aguardando: r.feitos.filter((f) => !["emitir", "retomar"].includes(f.acao)).map(passo) };
}
