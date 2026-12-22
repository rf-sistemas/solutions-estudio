// D4 · monta o envio RETIRADA-MAESTRO/1 (novo ajuste, desistência e interrupção de publicação parada). Módulo puro; não envia nada. Contrato: ../CONTRATO-RETIRADA.md
// O DECISAO-MAESTRO/1 fica em decisao-cliente.mjs, sem mudança.
import { corpoDecisao, sha256 } from "./decisao-cliente.mjs";
export const RESULTADO_RETIRADA = { novo_ajuste: "novo_ajuste", desistir: "cancelada", interromper: "publicacao_interrompida" };
/** apresentacao = resposta 201 de /maestro/retirada/apresentar; esperado = a aprovação e o commit que a tela está mostrando */
export async function montarRetirada({ apresentacao: a, tipo, esperado, texto = "", valores, chave, em = new Date().toISOString(), assinar }) {
  if (await sha256(a.conteudo_texto) !== a.conteudo_sha256) throw new Error("pedido alterado no caminho: abra de novo");
  const c = JSON.parse(a.conteudo_texto), resultado = RESULTADO_RETIRADA[tipo];
  if (!resultado || c.tipo !== tipo || c.decisao !== a.decisao || c.aprovacao !== esperado.aprovacao || c.commit !== esperado.commit) throw new Error("o pedido não é da versão que está na tela: abra de novo");
  const txt = (texto.trim() + (valores ? " " + JSON.stringify(valores) : "")).trim(), motivo = `${txt} [conteudo sha256=${a.conteudo_sha256}]`.trimStart();
  return { formato: "RETIRADA-MAESTRO/1", tipo, retirada: a.retirada, aprovacao: c.aprovacao, commit: c.commit, conteudo_sha256: a.conteudo_sha256, chave, ...(texto ? { texto } : {}), ...(valores ? { valores } : {}),
    passkey_em: em, passkey: await assinar(corpoDecisao({ decisao: c.decisao, resultado, motivo, em })) };
}
/** Encaixe no parâmetro "depois" de criarFluxo (tela do D7 @f1644d3). chamar(metodo, rota, corpo) → { status, corpo } é do D8; sem resposta, rejeita.
 *  assinar(texto, passkey, tipo) é o mesmo da aprovação. */
export function ligarDepois({ chamar, tarefa, assinar }) {
  return {
    async ler() {
      const r = await chamar("GET", `/pts/v1/maestro/situacao?tarefa=${encodeURIComponent(tarefa)}`); if (r.status !== 200) throw new Error(r.corpo?.erro ?? "sem situação");
      return { registros: r.corpo.retiradas, iniciada_em: r.corpo.publicacao?.iniciada_em ?? null };
    },
    async assinar({ tipo, aprovacao, commit, texto, valores, chave }) {
      const r = await chamar("POST", "/pts/v1/maestro/retirada/apresentar", { tarefa, tipo }); if (r.status !== 201) throw new Error(r.corpo?.erro ?? "a Central recusou o pedido");
      if (!r.corpo.passkey) throw new Error("a passkey do Renato não está cadastrada");
      return montarRetirada({ apresentacao: r.corpo, tipo, esperado: { aprovacao, commit }, texto, valores, chave, assinar: (t) => assinar(t, r.corpo.passkey, tipo) });
    },
    registrar: (corpo) => chamar("POST", "/pts/v1/maestro/retirada/decisoes", corpo),
  };
}
