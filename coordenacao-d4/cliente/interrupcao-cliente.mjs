// D4 · interromper UMA ordem em aberto (Renato, 23/12/2026) — o que a tela do Estúdio usa. É a ordem ORD/1 da classe cancelar, que a Central já
// reconhece: nada novo. A tela mostra `texto` como texto puro e assina `corpo`, que é a ordem inteira em JSON canônico (o mesmo canonicoOrdem
// do D1) e contém esse texto. Só depende de conferencia.mjs; roda no navegador e no Node.
import { invisivel } from "../nucleo/conferencia.mjs";
const apelido = (id) => (id === "dev1-claude" ? "D1" : "D" + String(id).slice(-1)), A = "0123456789ABCDEFGHJKLMNPQRSTUVWXYZ";
/** @param proposta como veio do servidor; ordem = codigo de itens[].ordens[] com pode_interromper; motivo = 3 a 500 caracteres, vira uma linha */
export function montarInterrupcao({ proposta: p, ordem: codigo, motivo }, { agora = new Date() } = {}) {
  const i = (p.itens ?? []).find((x) => x.ordens?.some((o) => o.codigo === codigo)), o = i?.ordens.find((x) => x.codigo === codigo), mot = String(motivo ?? "").replace(/\s+/g, " ").trim();
  if (!o || !i.tarefa) throw new Error("a ordem não está nesta proposta; atualize a tela");
  if (o.pode_interromper !== true) throw new Error("esta ordem não está em aberto; atualize a tela");
  if (mot.length < 3 || [...mot].length > 500) throw new Error("diga o motivo (3 a 500 caracteres)");
  const texto = `Interromper a ordem ${codigo} da proposta ${p.proposta}, com ${apelido(o.para)}, "${i.titulo}".\nMotivo: ${mot}`, oculto = invisivel(texto);
  if (oculto) throw new Error("o texto traz " + oculto + "; não assine");
  const al = [...crypto.getRandomValues(new Uint8Array(8))].map((x) => A[x % A.length]).join("");
  const ordem = { chave_id: "passkey", classe: "cancelar", emissor: "renato.couto", emitida_em: agora.toISOString(), expira_em: new Date(agora.getTime() + 15 * 6e4).toISOString(),
    ordem_id: `ORD-${agora.toISOString().slice(0, 10).replace(/-/g, "")}-${al}`, referencia: codigo, tarefa: i.tarefa, texto, versao: "ORD/1" };   // chaves em ordem alfabética: JSON.stringify já é o canônico
  return { proposta: p.proposta, ordem, texto, corpo: JSON.stringify(ordem) };
}
/** @param assinar (corpo, texto) => assinatura WebAuthn; chamar(metodo, caminho, corpo). Sem resposta: repita o MESMO envio, sem assinar de novo. */
export async function interromper(p, codigo, motivo, { assinar, chamar }) {
  const { proposta, ordem, texto, corpo } = montarInterrupcao({ proposta: p, ordem: codigo, motivo }), assinatura = await assinar(corpo, texto);
  return chamar("POST", `/estudio/v1/pedidos/${p.protocolo}/ordens/interromper`, { proposta, ordem, assinatura });
}
