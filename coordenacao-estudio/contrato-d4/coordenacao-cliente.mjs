// D4 · coordenação pela Joana — o que a tela do Estúdio usa. O texto mostrado é o texto assinado: a tela recalcula o SHA-256 dele e
// monta o corpo sozinha; se o servidor mandar outro sha, nada é assinado. Sem dependências; roda no navegador e no Node.
const hexa = (b) => [...new Uint8Array(b)].map((x) => x.toString(16).padStart(2, "0")).join("");
export const sha256 = async (t) => hexa(await crypto.subtle.digest("SHA-256", new TextEncoder().encode(t)));
const RE_CAB = /^COORDENACAO\/1 (PRP-\d{8}-[0-9A-F]{8})\nConversa (DEM-\d{8}-[0-9A-Z]{8}), mensagem \d+, projeto ([a-z0-9-]{1,40})\n/;
const RE_LIM = /^Limites: até (\d{1,2}) ordens \(execução, auditoria e correção\), custo máximo R\$ (\d+\.\d{2}), válida por (\d{1,2}) h depois da assinatura$/m;

/** @param {{proposta:string, texto:string, texto_sha256:string}} p  devolve o corpo a assinar, montado do TEXTO mostrado */
export async function montarAutorizacao(p, { em = new Date().toISOString() } = {}) {
  const c = p.texto.match(RE_CAB), l = p.texto.match(RE_LIM), sha = await sha256(p.texto);
  if (!c || !l) throw new Error("proposta fora do formato COORDENACAO/1");
  if (c[1] !== p.proposta || sha !== p.texto_sha256) throw new Error("o texto mostrado não é o da proposta; atualize a tela");
  return { proposta: c[1], em, corpo: `COORDENA/1 autorizar ${c[1]} ${c[2]} ${c[3]} sha256:${sha} ordens=${l[1]} custo_brl=${l[2]} horas=${l[3]} em=${em}` };
}
/** @param assinar (corpo) => assinatura WebAuthn {credencial, autenticador, cliente, assinatura}; chamar(metodo, caminho, corpo) => {status, ...} */
export async function autorizar(p, { assinar, chamar }) {
  const a = await montarAutorizacao(p); const assinatura = await assinar(a.corpo);
  return chamar("POST", `/estudio/v1/pedidos/${p.protocolo}/ordens/autorizar`, { ...a, assinatura });
}
