// MAESTRO/1 · etapa 2: prova do fluxo  evento real simulado → vigia → Joana (leitura) → plano autorizado.
// NADA aqui escreve na PTS, na ponte ou no registro: cada etapa só lê e devolve dados. A execução do plano NÃO existe neste
// módulo — quem executa continua sendo a ponte v2 com os pedidos assinados do próprio agente, e só depois da confirmação.
//
//  vigia   (papel do ia-vigia do IAP; o D2 segue DESLIGADO): lê o registro durável a partir de um cursor e devolve sinais
//           para a Joana. Não emite evento MAESTRO (M7 recusaria o D2 como emissor) e não grava nada.
//  joana   (leitura): reconfere cada sinal com conferirEvento (o registro pode ter sido adulterado depois de aceito) e propõe
//           a escrita PTS (escritaPts) — proposta, não escrita.
//  plano   : junta as propostas num plano com sha256 do canônico. Só fica "autorizado" com confirmação ASSINADA (Ed25519) pelo
//           Renato sobre ESSE sha, dentro da validade e com chave ativa e não revogada. Plano alterado depois da confirmação
//           perde a autorização. Passos proibidos (publicar, implantar, aprovar, conclusão, banco, segredo, canal) NUNCA entram:
//           o plano é recusado inteiro — não há como "contornar" a confirmação incluindo um passo a mais.
//
// Correções da auditoria D3 (nota 139, ORD-20261216-NWVPCRKW):
//  E2-02 dois passos de nota com o mesmo (tarefa, seq_esperada) recusam o plano inteiro (a 2ª seria gravação sobre leitura velha).
//  E2-09 passo com "para" (ou qualquer campo fora da lista) recusa o plano: nota com destinatário vira ordem na central.
//  E2-10 confirmação: expira_em > em, validade ≤ CONFIRMACAO_MAX_MS, e USO ÚNICO — a confirmação é consumida de forma atômica
//        num registro de usadas (O_EXCL, um arquivo por confirmação); a 2ª autorização com a mesma confirmação é recusada.
import fs from "node:fs";
import path from "node:path";
import { conferirEvento, escritaPts, canon, sha256hex, conferirAssinatura, impressaoDe, instanteMs } from "../maestro-core.mjs";

export const VERSAO_PLANO = "PLANO-MAESTRO/1";
export const ACOES_PERMITIDAS = Object.freeze(["nota", "fase"]);
export const FASES_PERMITIDAS = Object.freeze(["impedimento"]); // conclusão, publicação e aprovação são do Renato/D3, fora do plano automático
export const CAMPOS_PASSO = Object.freeze({ nota: ["acao", "tarefa", "seq_esperada", "texto", "origem"], fase: ["acao", "codigo", "fase", "detalhe", "origem"] });
export const CONFIRMACAO_MAX_MS = 60 * 60_000;   // E2-10: a confirmação do Renato vale no máximo 1 h

/** E2-10: registro de confirmações já usadas. consumir(id) é atômico (O_EXCL): true só para o PRIMEIRO que consumir. */
export function usadasEmPasta(pasta) {
  fs.mkdirSync(pasta, { recursive: true });
  const arq = (id) => { if (!/^[0-9a-f]{64}$/.test(id)) throw new Error("id de confirmação inválido"); return path.join(pasta, id + ".usada"); };
  return {
    usada: (id) => fs.existsSync(arq(id)),
    consumir(id) {
      try { const fd = fs.openSync(arq(id), "wx", 0o600); fs.writeSync(fd, new Date().toISOString()); fs.fsyncSync(fd); fs.closeSync(fd); return true; }
      catch (e) { if (e.code === "EEXIST") return false; throw e; }
    },
  };
}
export const idConfirmacao = (c) => sha256hex(canon(c));

export function vigiar(registro, cursor = 0) {
  const evs = registro.ler().filter((x) => x.seq > cursor);
  return {
    cursor: evs.length ? evs[evs.length - 1].seq : cursor,
    sinais: evs.map((x) => ({ para: "joana", seq: x.seq, id: x.id, hash: x.hash, tipo: x.ev.tipo, ordem: x.ev.ordem, tarefa: x.ev.tarefa, ev: x.ev })),
  };
}

/** ctxDe(ev) → contexto de conferência (o mesmo que o registro usou). Devolve leituras; nenhuma escrita. */
export async function joanaLer(sinais, ctxDe) {
  const out = [];
  for (const s of sinais) {
    const r = await conferirEvento(s.ev, ctxDe(s.ev));
    out.push({ id: s.id, tipo: s.tipo, ordem: s.ordem, ok: r.ok, erros: r.erros, avisos: r.avisos, proposta: r.ok ? escritaPts(s.ev) : [] });
  }
  return out;
}

export function montarPlano(leituras, { ordem, criado_em }) {
  const passos = [], recusados = [];
  for (const l of leituras) {
    if (!l.ok) { recusados.push({ id: l.id, erros: l.erros }); continue; }
    for (const p of l.proposta) passos.push({ origem: l.id, ...p });
  }
  const seqs = new Set();
  for (const p of passos) {
    if (!ACOES_PERMITIDAS.includes(p.acao)) throw new Error("plano: ação proibida no plano automático: " + p.acao);
    if ("para" in p) throw new Error("plano: passo com 'para' vira ordem na central (acionamento indireto, E2-09)");
    const fora = Object.keys(p).filter((k) => !CAMPOS_PASSO[p.acao].includes(k));
    if (fora.length) throw new Error("plano: campo não permitido no passo: " + fora.join(", "));
    if (p.acao === "fase" && !FASES_PERMITIDAS.includes(p.fase)) throw new Error("plano: fase reservada (só o Renato/D3): " + p.fase);
    if (p.acao === "nota" && !Number.isInteger(p.seq_esperada)) throw new Error("plano: nota sem seq_esperada (P0.3)");
    if (p.acao === "nota") {
      const k = p.tarefa + "#" + p.seq_esperada;
      if (seqs.has(k)) throw new Error("plano: duas notas sobre a mesma leitura (tarefa " + p.tarefa + ", seq " + p.seq_esperada + ") — E2-02");
      seqs.add(k);
    }
  }
  const corpo = { versao: VERSAO_PLANO, ordem, criado_em, passos, recusados };
  return { ...corpo, sha256: sha256hex(canon(corpo)), estado: "aguardando_confirmacao" };
}

/**
 * confirmacao = { plano_sha256, por: "renato", em, expira_em, identidade, assinatura }  (assinatura Ed25519 sobre o canônico sem `assinatura`)
 * chaves = { <identidade>: { agente, assinatura_ed25519, impressao, ativa, revogada_em? } }
 * usadas = usadasEmPasta(...) (obrigatório, E2-10): a confirmação só autoriza UMA vez.
 * Devolve { estado: "autorizado" | "aguardando_confirmacao", motivos[] }. Nunca executa nada.
 */
export async function autorizarPlano(plano, confirmacao, { chaves, agora, usadas }) {
  const motivos = [];
  const { sha256, estado, ...corpo } = plano;
  if (sha256hex(canon(corpo)) !== sha256) motivos.push("plano alterado depois de montado");
  if (!confirmacao) motivos.push("sem confirmação do Renato");
  else {
    const { assinatura, ...semAss } = confirmacao;
    if (confirmacao.plano_sha256 !== sha256) motivos.push("confirmação é de outro plano");
    if (confirmacao.por !== "renato") motivos.push("confirmação só do Renato");
    const em = instanteMs(confirmacao.em), exp = instanteMs(confirmacao.expira_em);
    if (!Number.isFinite(agora) || !Number.isFinite(em) || !Number.isFinite(exp)) motivos.push("instante inválido na confirmação (fail-closed)");
    else {
      if (agora > exp) motivos.push("confirmação vencida");
      if (em > agora + 60_000) motivos.push("confirmação no futuro");
      if (exp <= em) motivos.push("confirmação com expira_em não posterior a em");
      else if (exp - em > CONFIRMACAO_MAX_MS) motivos.push("confirmação com validade acima do máximo (" + CONFIRMACAO_MAX_MS / 60_000 + " min)");
    }
    const k = chaves?.[confirmacao.identidade];
    if (!k || k.agente !== "renato" || k.ativa !== true) motivos.push("chave do Renato ausente ou inativa");
    else if (k.revogada_em != null && !(Number.isFinite(instanteMs(k.revogada_em)) && agora < instanteMs(k.revogada_em))) motivos.push("chave do Renato revogada");
    else if (impressaoDe(k.assinatura_ed25519) !== k.impressao || !(await conferirAssinatura(k.assinatura_ed25519, canon(semAss), String(assinatura || "")))) motivos.push("assinatura da confirmação não confere");
  }
  if (!usadas || typeof usadas.consumir !== "function") motivos.push("sem registro de confirmações usadas (uso único, fail-closed)");
  else if (confirmacao && usadas.usada(idConfirmacao(confirmacao))) motivos.push("confirmação já usada");
  // consome só quando tudo confere; O_EXCL garante que, em corrida, só um autoriza
  if (!motivos.length && !usadas.consumir(idConfirmacao(confirmacao))) motivos.push("confirmação já usada");
  return { estado: motivos.length ? "aguardando_confirmacao" : "autorizado", motivos };
}
