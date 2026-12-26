// D7 · os atos da tela: assinar a capacidade (só quando ela muda), assinar a delegação e revogar. Sem tela e sem rede próprias: recebe a porta (servidor) e o assinador (passkey).
// Regra que manda aqui: só se afirma o que a Central confirmou. Resposta perdida é conferida lendo de novo; se nem assim der, a tela diz "não confirmado".
import { montarOrdem, montarCapacidade, canonico } from "../janelas-delegadas-d4/cliente/delegacao.mjs";
import { linhas, pendencias, planoCapacidade, pendenciasCapacidade, nivelAtual, mensagem } from "./nucleo.mjs";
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
  async function digital(ordem) { try { return { assinatura: await assinar(canonico(ordem)) }; } catch (e) { return { falha: { ok: false, cancelada: true, texto: e?.name === "NotAllowedError" ? "A assinatura foi cancelada ou o tempo acabou. Nada mudou." : `Não foi possível assinar: ${e?.message || "sem resposta da passkey"}. Nada mudou.` } }; } }
  /** relê a Central antes de qualquer digital */
  async function conferir(vista) {
    const [s, c] = await Promise.all([situacao(), tentar(() => porta.central())]);
    if (s?.status !== 200 || c?.status !== 200) return { falha: { ok: false, texto: s && s.status !== 200 ? mensagem(s) : c && c.status !== 200 ? mensagem(c) : "Sem resposta da Central. Nada foi assinado." } };
    if ((s.delegacao?.codigo ?? null) !== (vista ?? null)) return { falha: { ok: false, mudou: true, texto: "A delegação mudou enquanto você preenchia. Confira a situação atual antes de assinar. Nada foi assinado." } };
    return { s, c };
  }
  async function enviarCapacidade(p) {
    const nivel = p.nivel;
    for (let i = 0; i < 2; i++) { const r = await tentar(() => porta.capacidade(p.corpo)); if (!incerta(r)) return r.status === 201 || r.codigo === "ja_registrada" ? { ok: true, nivel } : { ok: false, texto: mensagem(r), codigo: r.codigo }; }
    const s = await situacao(); if (s?.status === 200 && (s.eventos || []).some((x) => x.tipo === "capacidade" && x.delegacao === p.corpo.ordem.ordem_id)) return { ok: true, nivel };   // o registro desta assinatura, e não só o nível igual
    return { ok: false, incerto: true, pendente: p, texto: "Não sei se a Central registrou a capacidade. Envie de novo: a mesma assinatura vale e não duplica." };
  }
  /** primeira assinatura, só quando a capacidade muda. `mostrado` = o plano que estava na tela: se o que vale agora é outro, não se pede a digital */
  async function capacidade(escolha, vista, mostrado) {
    const { falha, s, c } = await conferir(vista); if (falha) return falha;
    const l = linhas(s, c, escolha.nivel ?? nivelAtual(s)), plano = planoCapacidade(escolha, l, s); if (!plano) return { ok: true, ja: true, nivel: nivelAtual(s) };
    const p = [...pendencias(escolha, l, agora()), ...pendenciasCapacidade(plano, l, agora())]; if (p.length) return { ok: false, mudou: true, texto: `A situação na Central mudou. Falta ${p.join("; ")}. Nada foi assinado.` };
    if (JSON.stringify(plano) !== JSON.stringify(mostrado)) return { ok: false, mudou: true, texto: "Os limites na Central mudaram enquanto você preenchia. Confira antes de assinar. Nada foi assinado." };
    const ordem = montarCapacidade(plano, { agora: agora(), ordem_id: id(agora()) }), d = await digital(ordem); if (d.falha) return d.falha;
    return enviarCapacidade({ etapa: "capacidade", nivel: plano.nivel, corpo: { ordem, assinatura: d.assinatura } });
  }
  /** `vista` = código da delegação que estava na tela (null = nenhuma). Se mudou, ou se a capacidade caiu, não se pede a digital */
  async function delegar(escolha, vista) {
    const { falha, s, c } = await conferir(vista); if (falha) return falha;
    const l = linhas(s, c, escolha.nivel ?? nivelAtual(s)), p = pendencias(escolha, l, agora()); if (!p.length && planoCapacidade(escolha, l, s)) p.push("assinar antes a capacidade");
    if (p.length) return { ok: false, mudou: true, texto: `A capacidade na Central mudou. Falta ${p.join("; ")}. Nada foi assinado.` };
    const ordem = montarOrdem(escolha, { agora: agora(), ordem_id: id(agora()) }), d = await digital(ordem); if (d.falha) return d.falha;
    return enviar({ ordem, assinatura: d.assinatura });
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
  return { ler, situacao, capacidade, delegar, enviar: (p) => (p.etapa === "capacidade" ? enviarCapacidade(p) : enviar(p)), revogar };
}
