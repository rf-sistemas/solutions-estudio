/* Servidor SIMULADO da versão integrada (Demanda nº 20, 2ª missão, D8). Só para o ambiente isolado.
 * Faz o papel do servidor real (pts-hml + estudio-painel) sobre o núcleo fluxo-core.js:
 *  - uma operação por vez (Web Locks no navegador: várias abas/pessoas ao mesmo tempo continuam serializadas);
 *  - estado guardado no armazenamento do navegador (localStorage) ou em memória (Node);
 *  - a Joana, os agentes e o D3 são simulados aqui, nunca chamados de verdade.
 * Nada aqui fala com rede, banco real ou credencial.
 */
(function (raiz) {
  "use strict";
  const noNode = typeof module !== "undefined" && module.exports;
  const F = noNode ? require("../estudio-integral/prototipo/fluxo-core.js") : raiz.FluxoEstudio;
  const D = noNode ? require("./dados-10.js") : raiz.Dados10;
  const J = noNode ? require("./canal-joana.js") : raiz.CanalJoana;
  const CHAVE = "sol_integrado_servidor_v1";

  function criarServidor(opcoes = {}) {
    const memoria = new Map();
    const armaz = opcoes.armazenamento || (noNode || !raiz.localStorage ? { getItem: (k) => memoria.get(k) ?? null, setItem: (k, v) => memoria.set(k, v), removeItem: (k) => memoria.delete(k) } : raiz.localStorage);
    let fila = Promise.resolve();
    const travar = (fn) => (!noNode && raiz.navigator && raiz.navigator.locks)
      ? raiz.navigator.locks.request("sol-integrado-servidor", fn)
      : (fila = fila.then(fn, fn));
    const ler = () => { const t = armaz.getItem(CHAVE); return t ? JSON.parse(t) : null; };
    const gravar = (s) => armaz.setItem(CHAVE, JSON.stringify(s));
    async function op(fn) {
      return travar(async () => {
        const s = ler() || JSON.parse(JSON.stringify(D.SEMENTE));
        await new Promise((r) => setTimeout(r, 0));   // como num banco de verdade, há espera entre ler e gravar: sem a trava, duas pessoas se atropelariam
        const E = F.criarEstudio(s);
        const r = fn(E);
        gravar(E.estado);
        return r === undefined ? null : JSON.parse(JSON.stringify(r));
      });
    }
    const err = (e) => { if (e instanceof F.Recusa) { const x = new Error(e.motivo); x.codigo = e.codigo; x.motivo = e.motivo; throw x; } throw e; };

    // ---------- visão de uma pessoa (só o que ela pode ver) ----------
    function visao(E, u) {
      const s = E.estado;
      const meus = E.projetosDe(u).map((p) => ({ ...p, papel: E.papel(u, p.id) }));
      const ids = new Set(meus.map((p) => p.id));
      const trabalhos = E.trabalhosDe(u);
      const ordensVis = new Set(trabalhos.flatMap((t) => t.ordens.map((o) => o.id)));
      const filas = {};
      Object.entries(s.filas).forEach(([a, l]) => { filas[a] = l.filter((o) => ordensVis.has(o)).map((o) => { const x = E.ordem(o); return { id: x.id, estado: x.estado, trabalho: x.trabalho }; }); });
      const conversas = s.conversas.filter((c) => c.usuario === u && ids.has(c.projeto));
      const eventos = s.eventos.filter((ev) => ev.por === u || (ev.dados && (ids.has(ev.dados.projeto) || (ev.dados.trabalho && ids.has((E.trabalho(ev.dados.trabalho) || {}).projeto))))).slice(-150);
      return { eu: s.usuarios.find((x) => x.id === u), projetos: meus, trabalhos, conversas, filas, custos: E.custos(u), eventos,
        cadeia: E.conferirCadeia(), relogio: s.relogio, conectados: Object.keys(s.sessoes).length, max: F.MAX_USUARIOS_ATIVOS,
        pessoas: u === "renato" ? s.usuarios.map((x) => ({ id: x.id, nome: x.nome, sigla: x.sigla, cargo: x.cargo, ativo: x.ativo, conectado: !!s.sessoes[x.id] })) : null,
        permissoes: u === "renato" ? s.permissoes : null, agentes: s.agentes.map((a) => ({ id: a.id, nome: a.nome, executor: a.executor, projetos: a.projetos.filter((p) => ids.has(p)) })) };
    }

    // ---------- participantes simulados ----------
    function simJoana(E) {
      const s = E.estado; let n = 0;
      // responde as mensagens de cada (pessoa, projeto) que ainda não têm resposta depois delas
      const ultimas = {};
      s.conversas.forEach((c, i) => { ultimas[c.usuario + "|" + c.projeto] = i; });
      Object.entries(ultimas).forEach(([k, i]) => {
        const c = s.conversas[i]; if (c.de === "joana") return;
        const protocolo = "JOA-" + c.id.toUpperCase();
        const r = J.JoanaSimulada.responder(c, protocolo);
        const m = E.respostaJoana(c.usuario, c.projeto, r.texto); m.sugestao = r.sugestao; m.protocolo = protocolo; m.responde = c.id; n++;
      });
      s.trabalhos.forEach((t) => {
        if (t.estado === "enviada") { E.joanaAnalisa(t.id); n++; }
        else if (t.estado === "em_analise") { const ok = t.criterios.length > 0; E.joanaConclui(t.id, { ok, nota: ok ? "Critérios de aceite conferidos. Aguarda a ordem do Renato." : "Faltam critérios de aceite." }); n++; }
      });
      E.avancarRelogio(5); return n;
    }
    function simAgentes(E) {
      const s = E.estado; const feito = [];
      s.agentes.filter((a) => a.executor).forEach((a) => {
        const em = (s.filas[a.id] || []).map((o) => E.ordem(o)).find((o) => o.estado === "em_execucao");
        if (em) {
          const t = E.trabalho(em.trabalho);
          E.agenteEntrega(a.id, em.id, { commit: D.commitFicticio(t.id + "|" + em.id), arquivos: ["src/" + t.projeto + ".js", "src/" + t.projeto + ".html", "teste/" + t.projeto + ".test.js"], testes: { total: 5 + em.ciclo * 2, passou: true } });
          feito.push(a.id + " entregou " + t.id);
        } else { const o = E.agenteInicia(a.id); if (o) feito.push(a.id + " começou " + o.trabalho); }
      });
      E.avancarRelogio(20); return feito;
    }
    function simD3(E) {
      const feitos = [];
      E.estado.trabalhos.filter((t) => t.estado === "em_revisao").forEach((t) => {
        const e = t.entregas[t.entregas.length - 1];
        E.parecerD3("desenvolvedor-3", t.id, { resultado: "aprovado", commit: e.commit, nota: "Sem achados; testes reproduzidos." }); feitos.push(t.id);
      });
      E.avancarRelogio(10); return feitos;
    }

    return {
      CHAVE,
      reiniciar: () => travar(async () => { armaz.removeItem(CHAVE); }),
      entrar: (u) => op((E) => { try { E.entrar(u); } catch (e) { err(e); } return visao(E, u); }),
      sair: (u) => op((E) => { E.sair(u); return true; }),
      ler: (u) => op((E) => { if (!E.estado.sessoes[u]) err(new F.Recusa(401, "sem sessão: faça login")); return visao(E, u); }),
      aplicar: (u, chave, acao, args) => op((E) => { try { return E.aplicar(u, chave, acao, args); } catch (e) { err(e); } }),
      simular: (tipo) => op((E) => tipo === "joana" ? simJoana(E) : tipo === "agentes" ? simAgentes(E) : tipo === "d3" ? simD3(E) : null),
      // só para a verificação da simulação de 10 pessoas (o servidor real não expõe isto)
      auditoria: () => op((E) => {
        const s = E.estado, porPedido = {}, porChave = {};
        s.trabalhos.forEach((t) => { porPedido[t.pedido_id] = (porPedido[t.pedido_id] || 0) + 1; });
        const cruzados = s.trabalhos.filter((t) => !s.permissoes.some((p) => p.usuario === t.autor && p.projeto === t.projeto));
        const execSimult = Object.values(s.filas).filter((l) => l.filter((o) => E.ordem(o).estado === "em_execucao").length > 1).length;
        const msgsCruzadas = s.conversas.filter((c) => c.de !== "joana" && !s.permissoes.some((p) => p.usuario === c.usuario && p.projeto === c.projeto));
        return { trabalhos: s.trabalhos.length, duplicados: Object.values(porPedido).filter((n) => n > 1).length, cruzados: cruzados.length,
          mensagensCruzadas: msgsCruzadas.length, execucaoSimultanea: execSimult, acoesProcessadas: Object.keys(s.processadas || {}).length,
          publicadas: 0, aprovadas: s.trabalhos.filter((t) => t.estado === "aprovada").length, estados: s.trabalhos.reduce((m, t) => (m[t.estado] = (m[t.estado] || 0) + 1, m), {}),
          cadeia: E.conferirCadeia(), conectados: Object.keys(s.sessoes).length };
      }),
    };
  }
  const API = { criarServidor, CHAVE };
  if (noNode) module.exports = API; else raiz.ServidorSimulado = API;
})(typeof globalThis !== "undefined" ? globalThis : this);
