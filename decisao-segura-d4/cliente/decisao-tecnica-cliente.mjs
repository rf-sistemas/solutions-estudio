// D4 · monta o envio DECISAO-TECNICA/1 (tarefa sem prévia visual). Módulo puro; não envia nada. O DECISAO-MAESTRO/1 fica em decisao-cliente.mjs, sem mudança.
import { corpoDecisao, sha256 } from "./decisao-cliente.mjs";
export const RESULTADO_TECNICO = { aprovar: "aprovada", rejeitar: "rejeitada", pedir_ajuste: "ajuste", autorizar_publicacao: "publicacao_autorizada" };
/** a tela mostra a.relatorio.texto exatamente como veio; o hash é calculado AQUI, sobre o que vai ser mostrado */
export async function montarDecisaoTecnica({ apresentacao: a, tipo, texto = "", chave, em = new Date().toISOString(), assinar }) {
  const resultado = RESULTADO_TECNICO[tipo]; if (!resultado) throw new Error("tipo de decisão inválido");
  const visto = await sha256(a.relatorio.texto); if (visto !== a.conteudo.relatorio.apresentado_sha256) throw new Error("relatório alterado no caminho: abra de novo");
  const motivo = `${texto.trim()} [conteudo sha256=${a.conteudo_sha256}]`.trimStart();
  return { formato: "DECISAO-TECNICA/1", tipo, codigo: a.conteudo.demanda, commit: a.conteudo.commit, sha256: visto, apresentacao: a.apresentacao, conteudo_sha256: a.conteudo_sha256, chave,
    ...(texto ? { texto } : {}), passkey_em: em, passkey: await assinar(corpoDecisao({ decisao: a.decisao, resultado, motivo, em })) };
}
