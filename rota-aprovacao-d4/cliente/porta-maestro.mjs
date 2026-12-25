// D4 · I-2: liga a tela de assinatura do D7 (criarFluxo, f1644d3) às rotas novas da pts-hml. Só comunicação: não desenha nada e não guarda nada.
// Uso, na página publicada em rf-sistemas.github.io (a passkey do Renato só existe nesse endereço):
//   const { porta, depois, assinar } = ligarMaestro({ url: FUNC + "/pts-hml", sessao: () => sessao.access_token, tarefa, assinar: assinarComPasskey });
//   criarFluxo({ porta, depois, assinar, tarefa, demanda, tela, largura });
import { ligarDepois } from "../../decisao-segura-d4/cliente/retirada-cliente.mjs";
const M = "/pts/v1/maestro/";
export function ligarMaestro({ url, sessao, tarefa, assinar, buscar = (...a) => fetch(...a) }) {
  // sem resposta, ou com resposta que não é da Central, rejeita: a tela do D7 trata isso como "sem resposta" e repete o mesmo envio, com a mesma chave
  const chamar = async (metodo, rota, corpo) => {
    const r = await buscar(url + rota, { method: metodo, cache: "no-store", headers: { authorization: "Bearer " + await sessao(), "content-type": "application/json" }, ...(metodo === "GET" ? {} : { body: JSON.stringify(corpo) }) });
    const j = await r.json(); if (!j || typeof j !== "object") throw new Error("resposta inválida"); return { status: r.status, corpo: j };
  };
  return { chamar, assinar, depois: ligarDepois({ chamar, tarefa, assinar }), porta: {
    apresentar: (p) => chamar("POST", M + "apresentar", p), decidir: (corpo) => chamar("POST", M + "decisoes", corpo),
    conferir: (p) => chamar("POST", M + "conferir", p), situacao: (t) => chamar("GET", M + "situacao?tarefa=" + encodeURIComponent(t)) } };
}
/** antes de oferecer a nova aprovação: a rota, a credencial, a passkey e o banco estão prontos? */
export const prontidao = (chamar) => chamar("GET", M + "pronto");
