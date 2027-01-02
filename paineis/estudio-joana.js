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
  let ocupado = false, outra = false;
  const lidos = new Map();   // pessoa|projeto → { protocolo: até onde já li }. Só nesta página: ao abrir de novo, lê tudo uma vez
  /* AVISO PULADO (D4, 01/01/2027): a tela pedia "o que tem hora maior que a da última vista". A hora é a de ORIGEM do fato, e um aviso pode ser gravado
   * depois com hora de origem anterior (caso real: a mensagem 703, de 29/12, com hora de 26/12): esse nunca aparecia. Agora vale o NÚMERO da mensagem,
   * único no banco: entra toda mensagem que a tela ainda não tem. `piso` = o maior número que já saiu da memória (GUARDA), para não voltar. */
  const GUARDA = 200, numero = (id) => Number((/#([1-9][0-9]*)$/.exec(String(id)) || [])[1] || NaN);
  const aparar = (ja) => {
    ja.lista.sort((a, b) => numero(a.id) - numero(b.id));   // número igual ou sem número: fica na ordem em que chegou
    const sai = ja.lista.splice(0, Math.max(0, ja.lista.length - GUARDA)).map((x) => numero(x.id)).filter(Number.isFinite);
    ja.piso = Math.max(ja.piso || 0, ...sai);
  };

  function desenhar(m) {
    const fio = document.getElementById("fio");
    if (!fio || fio.querySelector(`[data-joana-id="${CSS.escape(m.id)}"]`)) return null;
    const d = bolha("joana", m.texto, { cls: "joana", rota: m.protocolo });   // bolha() do Estúdio: o texto passa por esc()
    d.dataset.joanaId = m.id; d.dataset.origem = "joana"; if (m.em) d.dataset.em = m.em;
    return d;
  }
  /** lê as novidades do projeto aberto (só o que a Joana/Maestro escreveram) e desenha as que faltam */
  async function buscar() {
    if (!ligado()) return []; if (ocupado) { outra = true; return []; }   // uma volta por vez; pedida no meio, sai assim que esta acabar
    const p = projeto(); if (!p) return [];
    ocupado = true;
    try {
      const k = chave(p), entraram = [];
      if (!lidos.has(k)) lidos.set(k, {});
      const guardar = (novas, fim = false) => {   // cada conversa é desenhada assim que chega, sem esperar as outras; a memória só é aparada no fim da volta
        if (chave(projeto()) !== k) throw new Error("trocou de conversa no meio");   // não mistura, e o que não foi desenhado é lido de novo
        const memo = ler(), ja = memo[k] || { piso: 0, lista: [] };
        if (ja.piso == null) ja.piso = ja.lista.length < GUARDA ? 0 : Math.min(...ja.lista.map((x) => numero(x.id)).filter(Number.isFinite)) - 1;   // memória da versão anterior, ainda aberta na aba
        const ids = new Set(ja.lista.map((x) => x.id)), agora = [];
        for (const m of novas || []) {
          if (!m || m.de !== "joana" || ids.has(String(m.id)) || numero(m.id) <= ja.piso) continue;
          // CJ-4 (D5): trecho da resposta e confirmação de recebimento não são resposta: a conversa do D5 mostra como estado, não como bolha
          const natureza = String(m.natureza || (m.dados && m.dados.natureza) || "");
          if (natureza === "trecho" || natureza === "recebimento" || m.tipo === "recebimento_confirmado") continue;
          const x = { id: String(m.id), protocolo: String(m.protocolo || ""), tipo: String(m.tipo || ""), texto: String(m.texto || ""), em: String(m.em || "") };
          ja.lista.push(x); ids.add(x.id); agora.push(x);
        }
        if (fim) aparar(ja); delete ja.ate; memo[k] = ja; pôr(memo);
        entraram.push(...agora);
        for (const x of agora) if (desenhar(x)) document.dispatchEvent(new CustomEvent("estudio:joana-mensagem", { detail: { ...x, projeto: p } }));
        if (agora.length) document.dispatchEvent(new CustomEvent("estudio:joana-lista"));   // a lista mudou, mesmo quando a bolha já estava desenhada: o Hoje conta de novo
      };
      const novas = await SolCanalJoana.novidades({ projeto: p, pessoa: pessoa(), token: sessao.access_token, func: FUNC, anon: CONFIG.anon, lidos: lidos.get(k), aoChegar: guardar });
      if (chave(projeto()) === k) guardar(novas, true);   // canal sem entrega por partes: o mesmo de antes; com ela, não sobra nada
      return entraram;
    } catch (e) { return []; }
    finally { ocupado = false; if (outra) { outra = false; setTimeout(buscar, 0); } }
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
