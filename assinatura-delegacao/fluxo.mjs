// D7 · os dois atos da tela: assinar e revogar. Sem tela e sem rede próprias: recebe a porta (servidor) e o assinador (passkey).
// Regra que manda aqui: só se afirma o que a Central confirmou. Resposta perdida é conferida lendo de novo; se nem assim der, a tela diz "não confirmado".
import { montarOrdem, canonico } from "../janelas-delegadas-d4/cliente/delegacao.mjs";
import { linhas, pendencias, mensagem } from "./nucleo.mjs";
export function novoId(agora = Date.now()) { const A = "0123456789ABCDEFGHJKLMNPQRSTUVWXYZ", r = [];   // sem viés: descarta o que passa do último múltiplo
  while (r.length < 8) for (const x of crypto.getRandomValues(new Uint8Array(16))) if (x < 238 && r.length < 8) r.push(A[x % 34]);
  return `ORD-${new Date(agora - 3 * 3600e3).toISOString().slice(0, 10).replace(/-/g, "")}-${r.join("")}`; }
const incerta = (r) => !r || r.status >= 500 || r.status === 408 || r.status === 429;
export function criarFluxo({ porta, assinar, agora = () => Date.now(), id = novoId }) {
  const tentar = async (f) => { try { return await f(); } catch { return null; } };
  const situacao = () => tentar(() => porta.situacao());
  async function ler() { const [s, c, projetos] = await Promise.all([situacao(), tentar(() => porta.central()), tentar(() => porta.projetos())]); return { situacao: s, central: c, projetos: projetos || [] }; }
  /** envia uma ordem JÁ assinada. Repetir é seguro: o banco reconhece a mesma ordem e não duplica */
  async function enviar(p) {
    for (let i = 0; i < 2; i++) { const r = await tentar(() => porta.delegar(p)); if (!incerta(r)) return r.status === 201 || r.codigo === "ja_registrada" ? { ok: true, delegacao: r.delegacao } : { ok: false, texto: mensagem(r), codigo: r.codigo }; }
    const s = await situacao(); if (s?.status === 200 && s.delegacao?.codigo === p.ordem.ordem_id) return { ok: true, delegacao: s.delegacao.codigo };
    return { ok: false, incerto: true, pendente: p, texto: "Não sei se a Central registrou a assinatura. Envie de novo: a mesma assinatura vale e não duplica." };
  }
  /** `vista` = código da delegação que estava na tela (null = nenhuma). Se mudou, ou se a capacidade caiu, não se pede a digital */
  async function delegar(escolha, vista) {
    const [s, c] = await Promise.all([situacao(), tentar(() => porta.central())]);
    if (s?.status !== 200 || c?.status !== 200) return { ok: false, texto: s && s.status !== 200 ? mensagem(s) : c && c.status !== 200 ? mensagem(c) : "Sem resposta da Central. Nada foi assinado." };
    if ((s.delegacao?.codigo ?? null) !== (vista ?? null)) return { ok: false, mudou: true, texto: "A delegação mudou enquanto você preenchia. Confira a situação atual antes de assinar. Nada foi assinado." };
    const p = pendencias(escolha, linhas(s, c), agora()); if (p.length) return { ok: false, mudou: true, texto: `A capacidade na Central mudou. Falta ${p.join("; ")}. Nada foi assinado.` };
    const ordem = montarOrdem(escolha, { agora: agora(), ordem_id: id(agora()) });
    let assinatura; try { assinatura = await assinar(canonico(ordem)); } catch (e) { return { ok: false, cancelada: true, texto: e?.name === "NotAllowedError" ? "A assinatura foi cancelada ou o tempo acabou. Nada mudou." : `Não foi possível assinar: ${e?.message || "sem resposta da passkey"}. Nada mudou.` }; }
    return enviar({ ordem, assinatura });
  }
  async function revogar() {
    for (let i = 0; i < 2; i++) {
      const r = await tentar(() => porta.revogar({ motivo: "revogada pelo Renato na tela" }));
      if (r?.status === 200 && r.codigo === "revogada") return { ok: true };
      if (r?.codigo === "sem_delegacao") return { ok: true, ja: true };   // 404 do banco: não há nenhuma em vigor. 404 sem este código é rota ausente, e não revogou nada
      if (!incerta(r)) return { ok: false, texto: mensagem(r) + " A delegação continua valendo." };
    }
    const s = await situacao(); if (s?.status === 200 && !s.delegacao) return { ok: true };
    return { ok: false, incerto: true, texto: "Revogação NÃO confirmada: a Central não respondeu. Considere que a delegação continua valendo e tente de novo." };
  }
  return { ler, situacao, delegar, enviar, revogar };
}
