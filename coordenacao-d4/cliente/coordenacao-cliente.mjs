// D4 · coordenação pela Joana — o que a tela do Estúdio usa. O texto mostrado é o texto assinado: a tela recalcula o SHA-256 dele e
// monta o corpo sozinha; se o servidor mandar outro sha, ou se houver algo que a tela não mostra, nada é assinado (C-2).
// Mostrar SEMPRE como texto puro (textContent), nunca como HTML ou Markdown. Só depende de conferencia.mjs; roda no navegador e no Node.
import { invisivel, sha256 } from "../nucleo/conferencia.mjs";
export { sha256 };
const RE_CAB = /^COORDENACAO\/1 (PRP-\d{8}-[0-9A-F]{8})\nConversa (DEM-\d{8}-[0-9A-Z]{8}), mensagem \d+, projeto ([a-z0-9-]{1,40})\n/;
const RE_LIM = /^Limites: até (\d{1,2}) ordens \(execução, auditoria e correção\), custo máximo dos acionamentos R\$ (\d+\.\d{2}) \(não inclui o consumo de IA de cada agente\), válida por (\d{1,2}) h depois da assinatura$/m;

/** p.ato: o próximo ato da proposta, vindo do servidor. Assinatura feita antes de uma suspensão ou de outra assinatura não vale mais: recarregue e assine de novo.
 *  @param {{proposta:string, texto:string, texto_sha256:string, ato:number}} p  devolve o corpo a assinar, montado do TEXTO mostrado */
export async function montarAutorizacao(p, { em = new Date().toISOString() } = {}) {
  const c = p.texto.match(RE_CAB), l = p.texto.match(RE_LIM), sha = await sha256(p.texto);
  if (!c || !l) throw new Error("proposta fora do formato COORDENACAO/1");
  const oculto = invisivel(p.texto); if (oculto) throw new Error("a proposta traz " + oculto + "; não assine");
  if (c[1] !== p.proposta || sha !== p.texto_sha256) throw new Error("o texto mostrado não é o da proposta; atualize a tela");
  if (!Number.isInteger(p.ato) || p.ato < 1) throw new Error("a tela não recebeu o número do ato; atualize a tela");
  return { proposta: c[1], em, corpo: `COORDENA/1 autorizar ${c[1]} ${c[2]} ${c[3]} sha256:${sha} ordens=${l[1]} custo_brl=${l[2]} horas=${l[3]} ato=${p.ato} em=${em}` };
}
/** C-4: complemento da MESMA proposta em vigor. A tela mostra `resumo` e assina `corpo`; os dois saem dos mesmos números.
 *  @param mais { ordens:number, custo_brl:number, horas:number } escolhidos pelo Renato */
export async function montarComplemento(p, mais, { em = new Date().toISOString() } = {}) {
  const base = await montarAutorizacao(p, { em }), c = p.texto.match(RE_CAB), ok = (x, max) => Number.isInteger(x) && x >= 0 && x <= max;
  if (!ok(mais.ordens, 30) || !ok(mais.horas, 24) || !mais.horas || !(mais.custo_brl >= 0 && mais.custo_brl <= 999999) || (!mais.ordens && !mais.custo_brl)) throw new Error("complemento: até 30 ordens, custo a partir de zero e de 1 a 24 horas");
  const n = { mais_ordens: String(mais.ordens), mais_custo_brl: mais.custo_brl.toFixed(2), horas: String(mais.horas) };
  return { proposta: base.proposta, em, ...n, corpo: `COORDENA/1 complementar ${c[1]} ${c[2]} ${c[3]} sha256:${p.texto_sha256} mais_ordens=${n.mais_ordens} mais_custo_brl=${n.mais_custo_brl} horas=${n.horas} ato=${p.ato} em=${em}`,
    resumo: `Complemento da proposta ${c[1]}: mais ${n.mais_ordens} ordens e mais R$ ${n.mais_custo_brl} de acionamentos, válida até ${n.horas} h depois desta assinatura. Os itens e as instruções não mudam.` };
}
/** @param assinar (corpo) => assinatura WebAuthn {credencial, autenticador, cliente, assinatura}; chamar(metodo, caminho, corpo) => {status, ...} */
export async function autorizar(p, { assinar, chamar }) {
  const a = await montarAutorizacao(p); const assinatura = await assinar(a.corpo);
  return chamar("POST", `/estudio/v1/pedidos/${p.protocolo}/ordens/autorizar`, { ...a, assinatura });
}
export async function complementar(p, mais, { assinar, chamar }) {
  const { resumo, ...a } = await montarComplemento(p, mais); const assinatura = await assinar(a.corpo, resumo);
  return chamar("POST", `/estudio/v1/pedidos/${p.protocolo}/ordens/complementar`, { ...a, assinatura });
}
