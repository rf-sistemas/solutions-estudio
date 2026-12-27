// D7 · tela de verdade: Central + passkey. Só começa com data-ligado="1".
import { criarPorta, soDelegacao } from "./porta.mjs"; import { criarFluxo } from "./fluxo.mjs"; import { montarTela } from "./tela.mjs"; import { assinarComPasskey } from "./assinador-passkey.mjs";
const raiz = document.getElementById("tela");
if (document.body.dataset.ligado === "1") {
  let s = null; try { s = JSON.parse(sessionStorage.getItem("sol_sessao") || "null"); } catch { /* sem sessão */ }
  if (!s?.access_token) raiz.innerHTML = `<section class="card"><p>Entre primeiro no Painel de Homologação, nesta mesma aba.</p><p><a href="../homologacao.html?voltar=assinatura-delegacao/central.html">Abrir o Painel de Homologação</a></p></section>`;
  else {
    const inteira = criarPorta({ base: "https://lxotkjkthjviuectamtl.supabase.co/functions/v1/pts-hml", token: () => s.access_token }), porta = document.body.dataset.modo === "completo" ? inteira : soDelegacao(inteira);
    const assinar = async (texto) => { const k = await porta.chave(); return assinarComPasskey(texto, { rp: k.rp || "rf-sistemas.github.io", credencial: k.credencial }); };
    montarTela(raiz, { fluxo: criarFluxo({ porta, assinar }) });
  }
}
