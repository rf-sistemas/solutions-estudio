// D4 · S20-6 — peça de TELA (proposta) para o botão "Aprovar e publicar": pede o texto ao servidor, mostra, assina com a passkey e publica.
// Uso no Estúdio (dono da tela decide): const r = await publicarComPasskey({ motor, projeto: E.projeto.id, pedido: E.pedido.id, confirmar });
//   motor(corpo)      a chamada que a tela já usa para o estudio-motor (lança erro com a mensagem do servidor)
//   confirmar(dados)  mostra pedido, versão, repositório e commit; devolve true para seguir. A passkey só abre depois disso.
// Só funciona em https://rf-sistemas.github.io (endereço da passkey). Não guarda nada.
import { deAssercao, desafio } from "./corpos.mjs";
const bytes = (t) => Uint8Array.from(atob(t.replace(/-/g, "+").replace(/_/g, "/")), (c) => c.charCodeAt(0));
export async function publicarComPasskey({ motor, projeto, pedido, confirmar, credenciais = globalThis.navigator?.credentials }) {
  const p = await motor({ acao: "preparar_publicacao", projeto, pedido });
  if (await confirmar(p.dados) !== true) return null;
  const cred = await credenciais.get({ publicKey: { challenge: await desafio(p.corpo), rpId: p.rp, userVerification: "required", timeout: 120000, allowCredentials: [{ type: "public-key", id: bytes(p.credencial) }] } });
  return motor({ acao: "aprovar", projeto, pedido, autorizacao: { corpo: p.corpo, assinatura: deAssercao(cred) } });
}
