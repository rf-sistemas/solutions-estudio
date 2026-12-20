// Apoio aos testes: uma "passkey" de TESTE (P-256 gerada na hora) que assina como o WebAuthn, para provar o caminho positivo da
// autorização verificável (C-4). A passkey real do Renato (custodia/renato-passkey.json) nunca assina nada nos testes.
import crypto from "node:crypto";
import * as R from "../registro-core.mjs";
const sha = (b) => crypto.createHash("sha256").update(b).digest();
export function passkeyDeTeste() {
  const { publicKey, privateKey } = crypto.generateKeyPairSync("ec", { namedCurve: "P-256" });
  const chave = { credencial: "credencial-de-teste", spki: publicKey.export({ type: "spki", format: "der" }).toString("base64url"), rp: "rf-sistemas.github.io", origem: "https://rf-sistemas.github.io" };
  const assinar = (corpo, { origem = chave.origem, rp = chave.rp, flags = 0x05, credencial = chave.credencial } = {}) => {
    const cliente = Buffer.from(JSON.stringify({ type: "webauthn.get", challenge: sha(Buffer.from(corpo, "utf8")).toString("base64url"), origin: origem, crossOrigin: false }));
    const aut = Buffer.concat([sha(rp), Buffer.from([flags]), Buffer.from([0, 0, 0, 1])]);
    const assinatura = crypto.sign("sha256", Buffer.concat([aut, sha(cliente)]), privateKey); // DER, como o WebAuthn
    return { credencial, autenticador: aut.toString("base64url"), cliente: cliente.toString("base64url"), assinatura: assinatura.toString("base64url") };
  };
  /** Acrescenta ao cadastro um evento com autorização passkey sobre o estado FINAL do cadastro (assine depois de todas as mudanças). */
  const autorizar = (a, acao, em, opcoes) => {
    const ev = { seq: a.historico.length + 1, em, acao, por: "Renato (passkey de teste)", ref: "teste", autorizacao: { tipo: "passkey" } };
    a.historico.push(ev); ev.autorizacao.passkey = assinar(R.corpoAutorizacaoRegistro(a, ev), opcoes); return ev;
  };
  return { chave, assinar, autorizar };
}
/** Tira de um cadastro copiado a observação do HML (ela descreve o agente original, não a variação do teste). */
export const semObservacao = (a) => { delete a.observado_hml; delete a.divergencias; return a; };
