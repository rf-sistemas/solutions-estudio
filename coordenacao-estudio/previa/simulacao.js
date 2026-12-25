/* PRÉVIA D7 (simulação). Entra só no pacote de gerar-previa.mjs. Login, banco, Central e passkey fingidos, na memória da página: nada é gravado nem enviado.
 * As respostas têm os campos da rota do D4 @e1ea322 (teste P-01). O cartão, a folha e as regras são os de coordenacao-estudio/, sem mudança. */
(function () {
  "use strict";
  const TOK = "h." + btoa('{"sub":"u-1"}') + ".x", PROT = "DEM-20261222-EXEMPLO1", PRP = "PRP-20261222-5E1F00D1", T1 = "TSK-20261222-EXMP01", T2 = "TSK-20261222-EXMP02";
  sessionStorage.setItem("sol_sessao", JSON.stringify({ access_token: TOK, user: { id: "u-1", email: "renato@exemplo.invalid", user_metadata: { usuario: "renato.couto", nome: "Renato" } } })); localStorage.setItem("sol_projeto", '"sol"');
  const texto = `COORDENACAO/1 ${PRP}\nConversa ${PROT}, mensagem 1, projeto sol\nResumo: Deixar o botão Consultar azul e mais alto, e guardar a cor nova no cadastro.\nLimites: até 8 ordens (execução, auditoria e correção), custo máximo dos acionamentos R$ 0.00 (não inclui o consumo de IA de cada agente), válida por 8 h depois da assinatura\nItem 1: desenvolvedor-6, executar, prioridade 2\n  Título: Ajustar o botão Consultar\n  | Trocar a cor do botão Consultar para #1D4ED8 e a altura de 40 para 48 px.\n  | O campo ao lado continua com 40 px.\nItem 2: desenvolvedor-4, executar, prioridade 3\n  Título: Guardar a cor nova no cadastro\n  | Registrar #1D4ED8 como cor do botão principal, sem apagar a anterior.`;
  const agora = Date.now(), em = (min) => new Date(agora + min * 60e3).toISOString(), ord = (n) => "ORD-20261222-EXMPL00" + n, SHA = (c) => c.repeat(40);
  const S = { etapa: 0, estado: "proposta", motivo: null, ate: null, inter: null, paradas: {}, sha: "", atos: [], mais: 0, falta: false };
  // etapa 0 proposta · 1 espera a janela · 2 execução · 3 entrega · 4 pedido de correção · 5 correção · 6 nova auditoria · 7 aprovado · 8 publicação autorizada · 9 publicação em andamento
  const ULTIMA = 9;
  function ordens(item) {
    const e = S.etapa, L = [], o = (n, para, tipo, finalidade, estado, m) => L.push({ codigo: ord(n), para: "desenvolvedor-" + para, tipo, finalidade, estado, atualizada_em: em(m) });
    if (item === 1) { if (e >= 2) o(1, 6, "executar", "execucao", e >= 3 ? "concluida" : "em_execucao", -52); if (e >= 3) o(3, 3, "auditar", "auditoria-1", e >= 4 ? "concluida" : "em_execucao", -40); if (e >= 5) o(5, 6, "executar", "correcao-1", e >= 6 ? "concluida" : "em_execucao", -26); if (e >= 6) o(6, 3, "auditar", "auditoria-2", e >= 7 ? "concluida" : "recebida", -14); }
    else { if (e >= 2) o(2, 4, "executar", "execucao", e >= 3 ? "concluida" : "recebida", -50); if (e >= 4) o(4, 3, "auditar", "auditoria-1", e >= 5 ? "concluida" : "recebida", -30); }
    const corte = L.findIndex((x) => S.paradas[x.codigo]); if (corte >= 0) { L.length = corte + 1; Object.assign(L[corte], { estado: "cancelada", interrompida: S.paradas[L[corte].codigo], atualizada_em: S.paradas[L[corte].codigo].em }); }
    for (const x of L) x.pode_interromper = !["concluida", "cancelada"].includes(x.estado);
    for (const x of L) if (x.tipo === "auditar" && x.estado === "concluida") { const pediu = item === 1 && x.finalidade === "auditoria-1"; x.parecer = { valido: true, veredito: pediu ? "CORRIGIR" : "APROVADO", commit: item === 2 ? SHA("b70d3f5") : SHA(pediu ? "4c1e9a2" : "d2fb2c4"), parecer: null, sha256: "f".repeat(64) }; }
    return L;
  }
  function eventos() {
    const e = S.etapa, L = []; let seq = 0; const ev = (tipo, autor, texto, m, x = {}) => L.push({ seq: ++seq, tipo, autor, por: autor === "solicitante" ? "Renato" : autor === "joana" ? "joana" : "equipe", texto, em: em(m), ...x }), joana = (t, m, x) => ev("resposta_joana", "joana", t, m, { natureza: "resposta_definitiva", definitiva: true, ...x });
    ev("pedido", "solicitante", "Joana, o botão Consultar está apagado. Quero azul e um pouco mais alto.", -75); joana("Analisei a tela. São duas partes: o **D6** ajusta o botão e o **D4** guarda a cor no cadastro. A proposta está logo abaixo e só anda com a sua assinatura.", -74, { responde_a: 1 });
    const fato = (tipo, n, commit, m) => ev(tipo, tipo === "entrega" ? "maestro" : "revisor", tipo === "entrega" ? "Entrega registrada." : "Revisão registrada.", m, { ordem: ord(n), fase: "conclusao", commit });
    if (e >= 1) joana('Encaminhei à equipe o que você autorizou: D6 com "Ajustar o botão Consultar"; D4 com "Guardar a cor nova no cadastro".', -60);
    if (e >= 3) { fato("entrega", 1, SHA("4c1e9a2"), -45); fato("entrega", 2, SHA("b70d3f5"), -44); joana('D6 entregou "Ajustar o botão Consultar". A entrega vai para a auditoria do D3.\nD4 entregou "Guardar a cor nova no cadastro". A entrega vai para a auditoria do D3.', -43); }
    if (e >= 4) { fato("correcao_solicitada", 3, SHA("4c1e9a2"), -34); joana('O D3 auditou "Ajustar o botão Consultar" e pediu correção.', -33); }
    if (e >= 5) { fato("aprovado", 4, SHA("b70d3f5"), -24); joana('O D3 aprovou "Guardar a cor nova no cadastro". Falta a sua decisão no Estúdio; nada foi publicado.', -23); }
    if (e >= 6) fato("entrega", 5, SHA("d2fb2c4"), -16);
    if (e >= 7) { fato("aprovado", 6, SHA("d2fb2c4"), -8); joana('O D3 aprovou "Ajustar o botão Consultar". Falta a sua decisão no Estúdio; nada foi publicado.', -7); }
    return L;
  }
  const espera = (n) => S.estado !== "autorizada" ? null : S.falta && n === 1 ? "teto de 8 ordens: as 2 que restam estão reservadas para execuções e auditorias já autorizadas; o Renato pode assinar um complemento de ordens" : S.etapa === 1 ? `D${n === 1 ? 6 : 4}: janela fechada ou sem o agente` : S.etapa === 3 && n === 2 ? "especialista ocupado: D3 (respeitar o trabalho em andamento)" : null;
  const abertas = () => [1, 2].flatMap((n) => ordens(n).filter((o) => o.pode_interromper).map((o) => ({ codigo: o.codigo, para: o.para, tipo: o.tipo, estado: o.estado, titulo: n === 1 ? "Ajustar o botão Consultar" : "Guardar a cor nova no cadastro", recebida: true })));
  const avisoAberto = () => abertas().map((o) => o.tipo === "auditar" ? ` Auditoria já emitida e ainda com o D3: ${o.codigo} de "${o.titulo}" (já recebida por ele). O D3 ainda pode receber e concluir; o parecer fica registrado, mas nenhuma correção sai com a proposta suspensa. Para impedir, interrompa a ordem.` : ` Já com desenvolvedores: ${o.codigo} de "${o.titulo}" com D${o.para.slice(-1)} (em andamento). Só param se você interromper a ordem.`).join("");
  const ato = (tipo, motivo = null, m) => S.atos.push({ ato: S.atos.length + 1, tipo, em: m == null ? new Date().toISOString() : em(m), motivo });
  const proposta = () => { const i1 = ordens(1), i2 = ordens(2), res = S.estado !== "autorizada" ? 0 : [4, 2, 2, 2, 1][S.etapa - 1] ?? 0; return { proposta: PRP, estado: S.estado, motivo: S.motivo, texto, texto_sha256: S.sha, protocolo: PROT, projeto: "sol", teto_ordens: 8 + S.mais, custo_max_brl: 0, validade_h: 8, criada_em: em(-74), vence_em: em(1440 - 74), autorizada_ate: S.ate, ordens_usadas: S.estado === "suspensa" ? 0 : i1.length + i2.length, ordens_reservadas: res, custo_usado_brl: 0, custo_reservado_brl: 0, ato: S.atos.length + 1, atos: S.atos.map((x) => ({ ...x })), em_aberto: abertas(), aviso: S.estado === "suspensa" ? avisoAberto().trim() || null : null, complementos: S.atos.filter((x) => x.tipo === "complementar").length,
    itens: [{ n: 1, para: "desenvolvedor-6", titulo: "Ajustar o botão Consultar", tarefa: S.etapa ? T1 : null, esperando: espera(1), ordens: i1, reservas: [], auditoria_a_repetir: [] }, { n: 2, para: "desenvolvedor-4", titulo: "Guardar a cor nova no cadastro", tarefa: S.etapa ? T2 : null, esperando: espera(2), ordens: i2, reservas: [], auditoria_a_repetir: [] }] }; };
  function situacao(t) {
    const pub = t === T1 && S.etapa >= 8, ini = t === T1 && (S.etapa >= 9 || S.inter), estado = !pub ? "nao_aprovada" : S.etapa >= 9 ? "publicacao_iniciada" : "publicacao_autorizada";
    return { estado, tarefa: t, inicios: ini ? [{ inicio: "PUB-" + "7".repeat(32), commit: SHA("d2fb2c4"), autorizacao: 2, origem: "registrado", por: "servico:publicador", em: em(-3), interrompida_em: S.inter?.em ?? null, interrompida_por: S.inter ? "renato.couto" : null, decisao: S.inter ? 3 : null, motivo: S.inter?.texto ?? null }] : [], retiradas: [], publicacao: { estado, aprovada_em: pub ? em(-6) : null, autorizada_em: pub ? em(-5) : null, iniciada_em: estado === "publicacao_iniciada" ? em(-3) : null, incorporada_em: null, publicada_em: null, pode_voltar: estado !== "publicacao_iniciada" } };
  }
  const ok = (corpo, status = 200) => ({ status, corpo }), espere = () => new Promise((r) => setTimeout(r, 250));
  const hash = async (t) => [...new Uint8Array(await crypto.subtle.digest("SHA-256", new TextEncoder().encode(t)))].map((b) => b.toString(16).padStart(2, "0")).join(""); const pronto = hash(texto).then((h) => { S.sha = h; });
  window.COORDENACAO_PORTA = {
    async estudio(metodo, caminho, corpo) {
      await pronto; if (metodo === "GET") return caminho.endsWith("/ordens") ? ok({ ligado: true, canal_d3: { canal: "central" }, propostas: [proposta()] }) : ok({ situacao: "em_conversa", eventos: eventos().filter((e) => e.seq > Number(/desde=(\d+)/.exec(caminho)?.[1] ?? 0)) });
      await espere(); const acao = caminho.split("/").pop();
      if (acao === "interromper") { const c = corpo.ordem.referencia, d = [1, 2].flatMap(ordens).find((o) => o.codigo === c); if (!d?.pode_interromper) return ok({ erro: "a ordem terminou antes da interrupção: nada foi interrompido" }, 409); S.paradas[c] = { por: "renato.couto", em: new Date().toISOString(), motivo: corpo.ordem.texto.split("\nMotivo: ")[1] }; setTimeout(refazer);
        return ok({ codigo: corpo.ordem.ordem_id, interrompida: c, aviso: `D${d.para.slice(-1)} recebe o aviso de parar no próximo contato com a Central. Nenhuma entrega desta ordem é aceita a partir de agora; o que já foi enviado ao ramo de trabalho permanece lá.${d.tipo === "auditar" ? " A entrega auditada continua registrada; outra auditoria pede nova assinatura sua." : " Para refazer este item, peça outra proposta à Joana."} O resto da proposta não muda.` }, 201); }
      let av; if (acao === "complementar") { S.mais += Number(corpo.mais_ordens); S.ate = new Date(Math.max(Date.parse(S.ate), Date.now() + corpo.horas * 36e5)).toISOString(); S.falta = false; ato("complementar"); } else if (acao === "autorizar") { ato("autorizar"); S.mais = 0; S.estado = "autorizada"; S.motivo = null; S.ate = new Date(Date.now() + 8 * 36e5).toISOString(); S.etapa ||= 1; } else { S.estado = acao === "recusar" ? "recusada" : "suspensa"; S.motivo = corpo.motivo; if (acao === "suspender") { ato("suspender", corpo.motivo); av = "Nenhuma ordem nova será emitida ou acionada, e toda assinatura feita antes desta suspensão deixou de valer." + avisoAberto(); } }
      setTimeout(refazer); return ok({ estado: S.estado, ...(av ? { aviso: av } : {}) }, ["autorizar", "complementar"].includes(acao) ? 201 : 200);
    },
    async central(metodo, rota, corpo) {
      if (metodo === "GET") return ok(situacao(new URL(rota, "http://x").searchParams.get("tarefa"))); await espere();
      if (rota.endsWith("apresentar")) { const c = { formato: "RETIRADA-CONTEUDO/1", tipo: "interromper", tarefa: T1, decisao: 3, aprovacao: 1, autorizacao: 2, commit: SHA("d2fb2c4"), inicio: "PUB-" + "7".repeat(32), iniciada_por: "servico:publicador", iniciada_em: em(-3), efeito: "Confirmo que quem publica parou e que não há junção em andamento. O início registrado deixa de valer e nada é publicado por ele. A aprovação e a autorização continuam, se nada mudou; depois disso posso desistir, pedir novo ajuste ou deixar publicar de novo." }, t = JSON.stringify(c);
        return ok({ retirada: "RET-" + "0".repeat(32), decisao: 3, conteudo: c, conteudo_texto: t, conteudo_sha256: await hash(t), passkey: { rp: "simulada", credencial: "simulada" } }, 201); }
      S.inter = { em: new Date().toISOString(), texto: corpo.texto }; S.etapa = 8; setTimeout(painel); return ok({ tipo: "interromper", estado: "publicacao_autorizada" }, 201);
    },
    // no uso real este passo é a tela do próprio Galaxy
    assinar: () => new Promise((sim, nao) => { const d = document.createElement("dialog"); d.id = "simDigital"; d.innerHTML = `<h2>Confirme no aparelho</h2><p><b>Simulação.</b> Aqui o Galaxy ou o notebook pede a sua digital ou o PIN.</p><button class="bt" data-r="1">Digital reconhecida</button><button class="bt l">Cancelar</button>`; document.body.append(d);
      let feito = false; d.addEventListener("close", () => { d.remove(); feito ? sim({ credencial: "simulada", autenticador: "simulada", cliente: "simulada", assinatura: "simulada" }) : nao(Object.assign(new Error("cancelada"), { name: "NotAllowedError" })); }); d.onclick = (e) => { const b = e.target.closest("button"); if (b) { feito = !!b.dataset.r; d.close(); } }; d.showModal(); }),
  };

  // ---------- servidor fingido do Estúdio ----------
  const real = window.fetch.bind(window), J = (x) => new Response(JSON.stringify(x), { status: 200, headers: { "content-type": "application/json" } });
  window.fetch = async (u, o) => {
    const url = new URL(u && u.url || u, location.href); if (!url.hostname.endsWith(".supabase.co")) return real(u, o);
    const m = /\/estudio-joana(\/estudio\/v1\/pedidos(\/.+)?)$/.exec(url.pathname);
    if (m) { if (o?.method && o.method !== "GET") throw new TypeError("a prévia não envia"); return m[2] ? J((await window.COORDENACAO_PORTA.estudio("GET", m[1] + url.search)).corpo) : J({ pedidos: url.searchParams.get("projeto") === "sol" ? [{ protocolo: PROT, projeto: "sol", criado_em: em(-75) }] : [] }); }
    if (url.pathname.startsWith("/rest/v1/projetos")) return J([{ id: "sol", nome: "Solutions Estúdio", codigo: "SOL", sigla: "SO", cor: "#0d4bd1", ativo: true, ordem: 1 }, { id: "outro", nome: "Outro projeto", codigo: "OUT", sigla: "OU", cor: "#475569", ativo: true, ordem: 2 }]);
    return J(url.pathname.startsWith("/rest/") ? [] : url.pathname.endsWith("estudio-motor") ? { pedido: null, mensagens: [], versoes: [] } : {});
  };

  // ---------- barra da simulação ----------
  const CENAS = { proposta: ["Proposta nova", 0, "proposta"], janela: ["Esperando a janela", 1], execucao: ["Em execução", 2], auditoria: ["Entregue, em auditoria", 3], correcao: ["D3 pediu correção", 4], corrigindo: ["Em correção", 5], complemento: ["Precisa de complemento", 4, "autorizada", true], aprovado: ["Aprovado pelo D3", 7], publicando: ["Publicação em andamento", 9], interrompida: ["Publicação interrompida", 8], suspensa: ["Suspensa", 5, "suspensa"], vencida: ["Autorização vencida", 1, "autorizacao_vencida"], recusada: ["Recusada", 0, "recusada"] };
  let barra;
  function painel() { const k = Object.keys(CENAS).find((c) => CENAS[c][1] === S.etapa && (CENAS[c][2] || "autorizada") === S.estado && !!CENAS[c][3] === S.falta && (c === "interrompida") === !!S.inter); barra.querySelector("select").selectedIndex = k ? Object.keys(CENAS).indexOf(k) : -1; barra.querySelector("button").disabled = S.estado !== "autorizada" || Object.keys(S.paradas).length > 0 || S.falta || S.etapa >= ULTIMA; }
  async function refazer() { painel(); await window.EstudioCoordenacao?.atualizar(); }
  /** reabre o projeto: a conversa volta com as mensagens daquela situação */
  async function cena(k) { const [, etapa, estado = "autorizada", falta = false] = CENAS[k]; Object.assign(S, { etapa, paradas: {}, estado, falta, mais: 0, atos: [], motivo: k === "suspensa" ? "Quero rever antes de continuar" : k === "recusada" ? "Prefiro manter o botão como está" : null, ate: k === "vencida" ? em(-10) : em(420), inter: k === "interrompida" ? { em: em(-1), texto: "O serviço de publicação parou" } : null }); if (!["proposta", "recusada"].includes(k)) ato("autorizar", null, -60); if (k === "suspensa") ato("suspender", S.motivo, -5);
    painel(); document.getElementById("coFolha")?.close(); document.querySelector('#listaProj [data-p="outro"]').click(); await new Promise((r) => setTimeout(r, 150)); document.querySelector('#listaProj [data-p="sol"]').click(); }
  addEventListener("DOMContentLoaded", () => {
    const st = document.createElement("style"); st.textContent = `.app{height:calc(100dvh - 60px)!important}#simBarra{position:fixed;left:0;right:0;bottom:0;height:60px;z-index:40;background:#fff4dc;border-top:2px dashed #d99a2b;display:flex;align-items:center;gap:12px;padding:0 14px;font-size:14px;color:#5e3a00}#simBarra select,#simBarra button{min-height:44px;border-radius:10px;border:1.5px solid #d99a2b;background:#fff;padding:0 12px;font-weight:600;color:#3d2600}#simBarra button:disabled{opacity:.5}#simBarra select{min-width:0;flex:0 1 260px}.rod{display:none}
      #simDigital{margin:auto;border:3px dashed #d99a2b;border-radius:18px;padding:22px;width:min(400px,calc(100vw - 32px))}#simDigital[open]{display:grid;gap:12px}#simDigital::backdrop{background:rgba(6,20,51,.4)}#simDigital h2{font-size:20px}#simDigital .bt{min-height:52px;font-size:16px}@media(max-width:620px){#simBarra b{display:none}}`; document.head.append(st);
    barra = document.createElement("div"); barra.id = "simBarra"; barra.innerHTML = `<b>Simulação</b><select aria-label="Situação">${Object.entries(CENAS).map(([k, c]) => `<option value="${k}">${c[0]}</option>`).join("")}</select><button type="button">Avançar o trabalho</button>`; document.body.append(barra); painel();
    barra.querySelector("select").onchange = (e) => cena(e.target.value); barra.querySelector("button").onclick = async () => { S.etapa++; if (S.etapa === 9) S.inter = null; await refazer(); window.EstudioConversa?.atualizar?.(); await window.EstudioJoana?.buscar?.(); };
    const k = location.hash.slice(1); const t = setInterval(() => { if (!document.querySelector('#listaProj [data-p="outro"]') || !window.EstudioCoordenacao) return; clearInterval(t); if (CENAS[k] && k !== "proposta") cena(k); document.documentElement.dataset.pronto = "1"; }, 100);
  });
  window.SIM = { cena, S, proposta, eventos, situacao };
})();
