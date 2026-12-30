/* Demanda 20 · prioridade 1 (D7, 20/12/2026): a JOANA na conversa do Estúdio — a VOLTA (respostas dela aparecem aqui).
 *
 * A IDA já existe e não é refeita aqui: é o encaixe do D8 (estudio-integrado/canal-d4/encaixe-sol/sol-canal-joana.js @3589450 = 1c5d140), que usa
 * só o cliente e o adaptador do D4 (joana-estudio-d4/ v4 @9835cf8). O pedido vira demanda com protocolo DEM e a Joana o lê pelo conector
 * MCP DELA (ferramentas estudio_caixa/estudio_pedido/estudio_responder do D4). Este arquivo só mostra, na conversa do projeto aberto,
 * o que a Joana e o Maestro devolveram (SolCanalJoana.novidades), como bolha própria "JOANA · COORDENAÇÃO".
 *
 * Regras (Renato, 22:25Z):
 *  - Nenhuma mensagem da Joana vai ao Claude: este módulo não chama o Motor, não escreve na caixa de texto e não entra no texto de
 *    nenhum pedido; a bolha é só leitura (e "Copiar"). Quem quiser levar algo ao Motor escreve de novo, de propósito.
 *  - Sem imitação da Joana: nada aqui gera, completa ou simula resposta. Sem canal ligado, nada aparece.
 *  - Desligado junto com o encaixe do D8 (sem data-ligado="1" lá, SolCanalJoana.LIGADO = false e este módulo não faz nada).
 *
 * Memória: só nesta aba (sessionStorage "sol_joana_vistos_v1"), apagada no Sair junto com as chaves "sol_joana:" do encaixe.
 * API: EstudioJoana.buscar() (força uma leitura), EstudioJoana.mensagens(projeto), EstudioJoana.INTERVALO_MS.
 * Evento: "estudio:joana-mensagem" {detail:{id, protocolo, tipo, texto, em, projeto}} — para a futura geração de demandas (só leitura).
 */
(function () {
  "use strict";
  const INTERVALO_MS = 20000, CHAVE = "sol_joana_vistos_v1";
  const ler = () => { try { return JSON.parse(sessionStorage.getItem(CHAVE) || "{}"); } catch (_) { return {}; } };
  const pôr = (m) => { try { sessionStorage.setItem(CHAVE, JSON.stringify(m)); } catch (_) {} };
  const g = (f, padrao) => { try { return f(); } catch (_) { return padrao; } };   // E, sessao, demo, FUNC e CONFIG são do script clássico do Estúdio
  const ligadoBase = () => !!(window.SolCanalJoana && SolCanalJoana.LIGADO) && !g(() => demo, true) && !!g(() => sessao && sessao.access_token, null);
  const ligado = () => ligadoBase() && (typeof window.solJoanaAqui !== "function" || !!window.solJoanaAqui());   // só quem está no teste (data-pessoas)
  const projeto = () => g(() => E.projeto && E.projeto.id, null);
  const sub = (t) => g(() => JSON.parse(atob(String(t).split(".")[1].replace(/-/g, "+").replace(/_/g, "/"))).sub || null, null);
  const pessoa = () => g(() => (sessao.user && sessao.user.id) || sub(sessao.access_token), null);   // o mesmo critério do encaixe do D8
  const chave = (p) => (pessoa() || "sessao") + "|" + p;
  let ocupado = false;
  /* D4 (30/12): aviso da rotina, em português, para a pessoa ler. "espera": algo está esperando e pode depender dela; "parado": precisa da decisão dela.
   * O título e a cor são só do CSS: o texto registrado, o copiar e o histórico não mudam. */
  const AVISOS = ["espera", "parado"];
  const estilo = document.createElement("style");
  estilo.textContent = `#fio>.m.joana[data-aviso]{background:#fff8e6;border-color:#e0a100;border-left-width:4px}#fio>.m.joana[data-aviso=parado]{background:#fdeeee;border-color:#c62828}
#fio>.m.joana[data-aviso]>.corpo::before{content:"Trabalho esperando";display:block;font-weight:700;margin-bottom:4px;color:#7a5200}#fio>.m.joana[data-aviso=parado]>.corpo::before{content:"Trabalho parado: precisa da sua decisão";color:#b01c1c}`;
  document.head.appendChild(estilo);

  function desenhar(m) {
    const fio = document.getElementById("fio");
    if (!fio || fio.querySelector(`[data-joana-id="${CSS.escape(m.id)}"]`)) return null;
    const d = bolha("joana", m.texto, { cls: "joana", rota: m.protocolo });   // bolha() do Estúdio: o texto passa por esc()
    d.dataset.joanaId = m.id; d.dataset.origem = "joana"; if (m.em) d.dataset.em = m.em; if (AVISOS.includes(m.aviso)) d.dataset.aviso = m.aviso;
    return d;
  }
  /** lê as novidades do projeto aberto (só o que a Joana/Maestro escreveram) e desenha as que faltam */
  async function buscar() {
    if (!ligado() || ocupado) return [];
    const p = projeto(); if (!p) return [];
    ocupado = true;
    try {
      const memo = ler(), k = chave(p), ja = memo[k] || { ate: null, lista: [] };
      const novas = await SolCanalJoana.novidades({ projeto: p, pessoa: pessoa(), token: sessao.access_token, func: FUNC, anon: CONFIG.anon, desde: ja.ate });
      if (projeto() !== p) return [];                                           // trocou de projeto no meio: não mistura conversas
      const ids = new Set(ja.lista.map((x) => x.id)), entraram = [];
      for (const m of novas || []) {
        if (!m || m.de !== "joana" || ids.has(m.id)) continue;
        // CJ-4 (D5): trecho da resposta e confirmação de recebimento não são resposta: a conversa do D5 mostra como estado, não como bolha
        const natureza = String(m.natureza || (m.dados && m.dados.natureza) || "");
        if (natureza === "trecho" || natureza === "recebimento" || m.tipo === "recebimento_confirmado") continue;
        const x = { id: String(m.id), protocolo: String(m.protocolo || ""), tipo: String(m.tipo || ""), texto: String(m.texto || ""), em: String(m.em || ""), ...(AVISOS.includes(m.aviso) ? { aviso: m.aviso } : {}) };
        ja.lista.push(x); ids.add(x.id); entraram.push(x);
        if (!ja.ate || Date.parse(x.em) > Date.parse(ja.ate)) ja.ate = x.em;
      }
      ja.lista = ja.lista.slice(-200); memo[k] = ja; pôr(memo);
      for (const x of entraram) if (desenhar(x)) document.dispatchEvent(new CustomEvent("estudio:joana-mensagem", { detail: { ...x, projeto: p } }));
      return entraram;
    } catch (e) { return []; }
    finally { ocupado = false; }
  }
  /** ao redesenhar a conversa (abrir projeto, Motor terminou), as mensagens da Joana já vistas voltam ao fio */
  function redesenhar() { if (!ligado()) return; const p = projeto(); if (!p) return; (ler()[chave(p)]?.lista || []).forEach(desenhar); buscar(); }

  // carregado antes do script principal (como os outros de paineis/): desenharMsgs só existe depois dele
  function embrulhar() {
    if (typeof window.desenharMsgs !== "function" || window.desenharMsgs.__joana) return;
    const orig = window.desenharMsgs;
    window.desenharMsgs = function () { const r = orig.apply(this, arguments); try { redesenhar(); } catch (_) {} return r; };
    window.desenharMsgs.__joana = true;
  }
  if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", embrulhar); else embrulhar();
  setInterval(() => { if (document.visibilityState === "visible" && g(() => E.vista, null) === "conversa") buscar(); }, INTERVALO_MS);
  document.addEventListener("visibilitychange", () => { if (document.visibilityState === "visible") buscar(); });

  window.EstudioJoana = { INTERVALO_MS, buscar, mensagens: (p) => (ler()[chave(p || projeto())]?.lista || []).slice(), CHAVE };
})();
