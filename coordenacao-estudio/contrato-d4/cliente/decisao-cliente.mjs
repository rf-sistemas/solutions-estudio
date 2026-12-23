// D4 → D8 · monta o envio DECISAO-MAESTRO/1 a partir do que o servidor apresentou. Módulo puro (navegador e Node); não envia nada.
// "assinar(corpo)" é da tela: navigator.credentials.get com challenge = SHA-256(corpo), rpId e credencial de apresentacao.passkey,
// userVerification "required"; devolve { credencial, autenticador, cliente, assinatura } em base64url.
export const RESULTADO = { aprovar: "aprovada", rejeitar: "rejeitada", pedir_ajuste: "ajuste", autorizar_publicacao: "publicada" };
/** mesmo texto que a pts-hml confere (custodia.ts, PTS-DEC-PK/1) */
export const corpoDecisao = ({ decisao, resultado, motivo, em }) => JSON.stringify({ v: "PTS-DEC-PK/1", decisao: Number(decisao), resultado, motivo: motivo || "", em });
export async function sha256(t) { return [...new Uint8Array(await crypto.subtle.digest("SHA-256", new TextEncoder().encode(t)))].map((b) => b.toString(16).padStart(2, "0")).join(""); }
/** confere que as telas recebidas são as do conteúdo e devolve o sha256 calculado AQUI, sobre o que vai ser mostrado */
export async function conferirTelas(a) {
  const p = a.conteudo.previa, s = await sha256(a.telas.proposta);
  if (s !== p.sha256 || (a.telas.anterior === null ? null : await sha256(a.telas.anterior)) !== p.anterior_sha256) throw new Error("prévia alterada no caminho: abra de novo");
  return s;
}
export async function montarDecisao({ apresentacao: a, tipo, texto = "", valores, chave, em = new Date().toISOString(), assinar }) {
  const resultado = RESULTADO[tipo]; if (!resultado) throw new Error("tipo de decisão inválido");
  const visto = await conferirTelas(a), t = (texto.trim() + (valores ? " " + JSON.stringify(valores) : "")).trim();
  const motivo = `${t} [conteudo sha256=${a.conteudo_sha256}]`.trimStart();
  return { formato: "DECISAO-MAESTRO/1", tipo, codigo: a.conteudo.demanda, commit: a.conteudo.commit, sha256: visto, apresentacao: a.apresentacao, conteudo_sha256: a.conteudo_sha256, chave,
    ...(texto ? { texto } : {}), ...(valores ? { valores } : {}), passkey_em: em, passkey: await assinar(corpoDecisao({ decisao: a.decisao, resultado, motivo, em })) };
}
