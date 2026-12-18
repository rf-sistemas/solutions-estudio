// ORD-20261218-802LWDAQ · TSK-20261217-VJFB9R — Piloto SOL: núcleo isolado do primeiro fluxo de programação real do próprio Estúdio.
// Fluxo alvo: pedido na tela (projeto sol) → tarefa PTS no projeto sol (Joana/registro) → ordem assinada para o D1
//            → D1 trabalha só em entrega/ord-* → evidências voltam à tela → aprovação HUMANA (Renato, depois do parecer D3) → publicação.
// Este arquivo é puro (sem rede, sem banco, sem segredo): só decide e confere. Nada aqui publica, faz merge ou muda permissão.
// Ele não está ligado à tela nem às funções; a ligação está descrita no RELATORIO-PILOTO-SOL.txt (passos que dependem do Renato/D3).

export const SOL = Object.freeze({
  projeto: "sol",
  codigo: "SOL",
  ambiente: "homologacao",
  repo: "rf-sistemas/solutions-estudio",
  executor: "dev1-claude",
  revisor: "revisor-auto",
  // menor privilégio: o agente só trabalha em ramo próprio da ordem; publicar é só humano
  nivel_agente: "executar_homologacao",
  ramo: /^entrega\/ord-\d{8}-[0-9a-z]{8}$/,
});

const NIVEIS = ["ler", "registrar", "propor", "executar_rascunho", "executar_homologacao", "publicar"];
const RAMOS_PROIBIDOS = new Set(["main", "od015", "ponte-agentes", "gh-pages"]);
const PROJETOS_HML = new Set(["teste", "sol", "iap"]);   // mr (cliente) fica fora da homologação (E-M8/E-M10)

/** Para onde vai um pedido feito na tela. SOL não passa pelo Motor (API paga + merge direto no main do próprio Estúdio). */
export function rotaDoPedido(projeto) {
  if (projeto?.id === SOL.projeto) return { rota: "registro", motivo: "SOL: pedido vira tarefa PTS e ordem assinada para o D1; publicação só com aprovação humana" };
  return { rota: "motor", motivo: "demais projetos seguem o Motor (sem mudança nesta entrega)" };
}

/** Pedido da tela → envelope PTS 1.2 da tarefa SOL (sem o selo: quem sela é o emissor no servidor). Recusa o que sair do escopo. */
export function tarefaDoPedido(pedido, { id, agora } = {}) {
  const erros = [];
  if (!pedido || typeof pedido !== "object") return { ok: false, erros: ["pedido ausente"] };
  if (pedido.projeto !== SOL.projeto) erros.push(`projeto ${pedido.projeto ?? "—"} fora do piloto SOL`);
  const texto = typeof pedido.texto === "string" ? pedido.texto.trim() : "";
  if (!texto) erros.push("pedido vazio");
  if (texto.length > 4000) erros.push("pedido maior que 4000 caracteres");
  if (pedido.dados_sensiveis) erros.push("R-PTS-04: dado sensível não vai para a camada externa");
  if (pedido.ambiente && pedido.ambiente !== SOL.ambiente) erros.push(`ambiente ${pedido.ambiente} fora da homologação`);
  if (!/^TSK-\d{8}-[0-9A-Z]{6}$/.test(String(id || ""))) erros.push("id de tarefa inválido");
  const em = agora || new Date().toISOString().replace(/\.\d{3}Z$/, "Z");
  if (erros.length) return { ok: false, erros };
  const titulo = texto.split("\n")[0].slice(0, 120);
  return {
    ok: true,
    envelope: {
      protocolo: "PTS/1.2",
      tarefa: { id, tipo: "desenvolvimento", titulo: `SOL — ${titulo}`, criada_em: em, descricao: texto,
        chave_idempotencia: `sol-pedido-${pedido.pedido_id ?? id}` },   // o vínculo pedido↔tarefa vai na chave (o PTS 1.2 não aceita campo extra em tarefa)
      projeto: { id: SOL.projeto, codigo: SOL.codigo, ambiente: SOL.ambiente, dados_sensiveis: false },
      autoria: {
        autor: { id: "joana", tipo: "agente", papel: "operador" },
        revisor: { id: SOL.revisor, tipo: "agente", papel: "revisor" },
        agente_responsavel: { id: SOL.executor, tipo: "agente", papel: "desenvolvedor" },
      },
      execucao: { camada: "externa", modelo: "a-definir", modelos: [], provedor: "solutions", processamento: "nenhum" },
      complexidade: { peso: 3, nivel: 3, risco: "medio" },
      versao: { revisao: 1 },
      permissoes: { nivel: SOL.nivel_agente, concedida_por: "joana" },
      status: { atual: "criada", historico: [{ em, por: "joana", seq: 1, estado: "criada" }] },
      custo: { brl: 0, usd: 0 },
      evidencias: [],
      testes: { resultado: "nao_executado" },
      decisao: { resultado: "pendente" },
    },
  };
}

/** Regras do PTS que o registro aplica (cópia das de pts-hml/index.ts) + as do piloto. Lista vazia = passa. */
export function regrasPiloto(env) {
  const e = [];
  if (env?.complexidade?.peso !== env?.complexidade?.nivel) e.push("R-PTS-11: peso deve ser igual ao nível");
  const ex = env?.autoria?.agente_responsavel?.id, rv = env?.autoria?.revisor?.id;
  if (rv && ex && rv === ex) e.push("R-PTS-02: revisor não pode ser o executor");
  if (env?.projeto?.dados_sensiveis && env?.execucao?.camada === "externa") e.push("R-PTS-04: dado sensível na camada externa");
  if (env?.autoria?.agente_responsavel?.tipo === "agente" && NIVEIS.indexOf(env?.permissoes?.nivel) > NIVEIS.indexOf("executar_homologacao")) e.push("R-PTS-01: agente não recebe permissão publicar");
  if (env?.projeto?.ambiente === "producao") e.push("registro de homologação não aceita ambiente produção");
  if (env?.projeto?.id !== SOL.projeto) e.push("piloto: projeto diferente de sol");
  if (ex !== SOL.executor) e.push(`piloto: executor deve ser ${SOL.executor}`);
  return e;
}

/**
 * Menor privilégio: um emissor de AGENTE pode fazer `op` no projeto? Usado nos testes negativos e como especificação
 * do que o banco deve recusar. emissor = { id, projetos[], agentes[], pode_humano, pode_orquestrar, ativo }.
 * op = { acao: ler|nota|fase|entregar|decidir|publicar|merge|mudar_permissao, projeto, ambiente, nivel?, ramo?, por? }
 */
export function conferirEscopo(emissor, op) {
  const nao = (motivo) => ({ ok: false, motivo });
  if (!emissor || emissor.ativo === false) return nao("emissor inativo ou ausente");
  if (emissor.pode_humano) return nao("emissor de agente não pode ter poder humano");
  if (emissor.pode_orquestrar) return nao("emissor de agente não pode orquestrar");
  if (!op || typeof op !== "object") return nao("operação ausente");
  if (op.ambiente && op.ambiente !== "homologacao") return nao(`ambiente ${op.ambiente} proibido`);
  if (!PROJETOS_HML.has(op.projeto)) return nao(`projeto ${op.projeto} fora da homologação`);
  if (!Array.isArray(emissor.projetos) || !emissor.projetos.includes(op.projeto)) return nao(`projeto ${op.projeto} fora do escopo de ${emissor.id}`);
  if (op.por && !(emissor.agentes || []).includes(op.por)) return nao(`ator ${op.por} não pertence a ${emissor.id}`);
  if (["decidir", "publicar", "merge", "mudar_permissao", "aprovar"].includes(op.acao)) return nao(`ação ${op.acao} é só humana`);
  if (op.nivel && NIVEIS.indexOf(op.nivel) > NIVEIS.indexOf(SOL.nivel_agente)) return nao(`nível ${op.nivel} acima do permitido a agente`);
  if (op.ramo !== undefined) {
    if (RAMOS_PROIBIDOS.has(op.ramo)) return nao(`ramo ${op.ramo} proibido`);
    if (!SOL.ramo.test(op.ramo)) return nao(`ramo ${op.ramo} fora do padrão entrega/ord-*`);
    if (op.ordem && op.ramo !== `entrega/${String(op.ordem).toLowerCase()}`) return nao("ramo de outra ordem");
  }
  if (!["ler", "nota", "fase", "entregar", "relatorio"].includes(op.acao)) return nao(`ação ${op.acao} desconhecida`);
  return { ok: true };
}

/**
 * Proposta de menor privilégio para o piloto: dado o escopo ATUAL dos emissores, devolve só o acréscimo mínimo
 * (projeto sol) — nunca agentes novos, poder humano, orquestração ou projeto de cliente. Recusa se o estado atual não é o esperado.
 */
export function propostaEscopo(atual) {
  const saida = [];
  for (const id of [SOL.executor, SOL.revisor]) {
    const e = atual?.[id];
    if (!e) { saida.push({ id, acao: "nenhuma", motivo: "emissor não encontrado — conferir no banco antes (só leitura)" }); continue; }
    if (e.pode_humano || e.pode_orquestrar) { saida.push({ id, acao: "recusar", motivo: "estado atual tem poder além do de agente; corrigir antes" }); continue; }
    const fora = (e.projetos || []).filter((p) => !PROJETOS_HML.has(p));
    if (fora.length) { saida.push({ id, acao: "recusar", motivo: `projetos fora da homologação: ${fora.join(",")}` }); continue; }
    if ((e.projetos || []).includes(SOL.projeto)) { saida.push({ id, acao: "nenhuma", motivo: "já tem sol" }); continue; }
    saida.push({ id, acao: "acrescentar", projetos_antes: [...e.projetos], projetos_depois: [...e.projetos, SOL.projeto], agentes: [...(e.agentes || [])] });
  }
  return saida;
}

/** Entrega do D1 (resposta da ponte/registro) → o que a tela mostra. Nunca marca publicado; só "aguardando aprovação humana". */
export function entregaParaTela(ent, ordem) {
  const erros = [];
  const cod = String(ordem || "");
  if (!/^ORD-\d{8}-[0-9A-Z]{8}$/.test(cod)) erros.push("ordem inválida");
  if (ent?.ramo !== `entrega/${cod.toLowerCase()}`) erros.push("ramo não é o da ordem");
  if (!/^[0-9a-f]{40}$/.test(String(ent?.commit || ""))) erros.push("commit precisa ter 40 caracteres hexadecimais");
  if (ent?.commit_remoto !== undefined && ent.commit_remoto !== ent.commit) erros.push("commit do GitHub diferente do informado");
  if (!Array.isArray(ent?.arquivos) || !ent.arquivos.length) erros.push("lista de arquivos vazia");
  if (!ent?.testes || typeof ent.testes.passou !== "boolean") erros.push("resultado dos testes ausente");
  if (ent?.publicado || ent?.merge) erros.push("agente não publica nem faz merge");
  if (erros.length) return { ok: false, erros };
  return {
    ok: true,
    tela: {
      estado: ent.testes.passou ? "aguardando_auditoria" : "testes_falharam",
      ramo: ent.ramo, commit: ent.commit, arquivos: ent.arquivos, testes: ent.testes,
      previa: `https://github.com/${SOL.repo}/compare/main...${ent.ramo}`,
      botao_aprovar: false,   // só liga com parecer D3 + Renato (podePublicar)
    },
  };
}

/** Publicar só com: testes passando, parecer independente (D3) aprovando o MESMO commit e aprovação humana do Renato. */
export function podePublicar({ entrega, parecer, aprovacao } = {}) {
  if (!entrega?.testes?.passou) return { ok: false, motivo: "testes não passaram" };
  if (!parecer || parecer.por !== "desenvolvedor-3" || parecer.resultado !== "aprovado") return { ok: false, motivo: "falta parecer independente (D3) aprovando" };
  if (parecer.commit !== entrega.commit) return { ok: false, motivo: "parecer é de outro commit" };
  if (!aprovacao || aprovacao.tipo !== "humano" || aprovacao.por !== "renato.couto" || !aprovacao.passkey) return { ok: false, motivo: "falta aprovação humana do Renato (passkey)" };
  if (aprovacao.commit !== entrega.commit) return { ok: false, motivo: "aprovação é de outro commit" };
  return { ok: true };
}
