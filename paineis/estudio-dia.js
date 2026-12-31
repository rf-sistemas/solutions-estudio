/* D5 · Usabilidade do dia a dia na SOL v15 (proposta, 21/12/2026). Componente "Hoje": NÃO faz parte da SOL publicada.
 *
 * O que faz (tudo por fora, sem recriar nenhum nó do Estúdio, do D6, do D7 ou do D8):
 *  1. Botão "Hoje" na barra de cima, com o número do que espera pelo Renato. Abre a Central do dia:
 *     - Precisa de você: prévias na etapa "Sua aprovação" (1 toque abre a prévia certa) e decisões do registro.
 *     - Joana: respostas ainda não vistas, de qualquer projeto (EstudioJoana / evento "estudio:joana-mensagem" do D7).
 *     - Falhas e envios parados: envios guardados sem protocolo DEM (SolCanalJoana.pendentes do D8) com "Reenviar agora"
 *       (SolCanalJoana.retomar: mesma chave, o D4 não duplica) e os avisos de erro do Estúdio, que hoje somem em 4 s.
 *     - Em andamento: pedidos em análise/desenvolvimento e os publicados recentes.
 *  2. "Para quem vai" na caixa de texto (v2, pedido do Renato 21/12 03:34Z): Joana é o destino PADRÃO quando disponível; com a Joana
 *     escolhida o seletor de IA some; o Motor é opção separada marcada "pago", com o aviso de consumo e o estado da autorização ANTES
 *     de enviar. Só mexe no seletor que já existe (#tIa); o envio continua sendo o do Estúdio/D8 (a guarda do D4 decide).
 *     Estado do canal (Automático ativo · Manual · Indisponível · Desconhecido) e as confirmações Enviado → Recebido → Respondido vêm
 *     SÓ dos registros da rota do D4 (GET /estudio/v1/pedidos e /{protocolo}); sem registro, aparece "desconhecido" ou "aguardando".
 *  3. Faixa de pendências acima da conversa (só quando há algo) e barra inferior no celular (Conversa · Hoje · Prévia · Menu).
 *  2.2.0 (pedido da Joana 21/12 16:24Z): com os MESMOS registros do D4, a Central identifica o que espera e há quanto tempo —
 *     resumo no topo (aguardando resposta · falhas · aprovações · maior espera), "Aguardando resposta da Joana há X" em cada envio,
 *     entregas sem aprovação em "Precisa de você", impedimento/recusas do canal em "Falhas", tudo do mais antigo para o mais novo.
 *     Nível da espera: normal < 4 h ≤ atenção < 24 h ≤ atraso. Sem hora no registro, nenhuma espera é mostrada.
 *  2.3.0 (Joana 21/12 16:54Z, com o achado do D8 6ff32c6): confirmação de recebimento ≠ resposta definitiva. "Aguardando" só termina
 *     com resposta_joana NÃO marcada como parcial (parcial / natureza "recebimento"); a confirmação aparece como passo à parte.
 *     Dados antigos: sem leitura completa há mais de 10 min (o mesmo padrão do Acompanhamento D1–D8 do D6), a Central avisa e
 *     oferece "Atualizar agora"; o subtítulo mostra "lido às HH:MM".
 *  2.5.0 (D7, 23/12, PIL-03): anexar(seção) põe na Central um bloco de outro componente, com o nó dele (que sobrevive ao redesenho de 30 s) e a
 *     contagem dele no número do "Hoje". Fica DEPOIS de "Precisa de você": o que chega nunca empurra um botão de aprovação.
 *  2.8.0 (Renato, 30/12 22h59, "se teve, eu não vi"): o aviso de resposta nova não some com um toque qualquer. Fica em barra própria até ele tocar em "Ler", responder ou abrir a conversa de novo.
 *  2.7.1 (fotos do Renato, 30/12 20h21 a 20h27): ao abrir, sem a lista inteira, o botão mostra "…" (ou "3+" se a leitura falhou), nunca um número menor como certo;
 *        resposta que esperou enquanto ele estava fora avisa logo na volta.
 *  2.7.0 (fotos do Renato, 30/12 20h16): "para aprovar" só conta aprovações; alertas têm nome e bloco próprios; a faixa mostra tudo o que o botão soma; mensagem a caminho não é falha.
 *  2.6.1 (D8 792d5be): o histórico avisa resposta por resposta; a leitura é uma só, 250 ms depois da última (eram 733 com 200 respostas).
 *  2.6.0 (D4, 30/12, testes do Renato no tablet): o número do "Hoje" conta só o que pede ação dele (aprovação, decisão, entrega, falha, envio
 *     parado). Antes, toda resposta da Joana não aberta PELO painel naquela aba contava: aba nova = histórico inteiro (até 200, o limite da
 *     lista do estudio-joana.js). Resposta nova agora é aviso à parte: some quando a pessoa toca, rola ou digita na conversa dela, e a marca fica neste aparelho
 *     (localStorage, só pessoa, projeto e hora). O que já existia na 1ª abertura não é "novo". Nenhum registro é apagado.
 *     "Dados antigos" só quando a leitura falhou: "a Joana respondeu…" (canal no ar) era lido como erro e travava o "lido às".
 *     Resposta que chega e abrir a Central leem os registros na hora, sem usar a leitura guardada de até 25 s.
 *  4. Alvos de toque de 44 px no Galaxy Tab/celular (ponteiro grosso). Atalho Alt+H abre/fecha a Central; Esc fecha.
 *
 * Só leitura: usa rest() (SELECT com a sessão do operador), E, ir(), joanaAqui(), guarda — todos do script do Estúdio —
 * e as APIs públicas do D7 (EstudioJoana) e do D8 (SolCanalJoana). Não grava no banco, não chama o Motor, não fala pela Joana.
 * Memória: localStorage "sol_dia_lidas_v1:<pessoa>" (até que hora as respostas da Joana foram vistas, por projeto).
 * Reversão na hora: EstudioDia.desligar() devolve a tela como era (teste U-12).
 * Prévia: EstudioDia.iniciar({ fontes }) aceita fontes de demonstração (ver ferramentas/gerar-previas.mjs). Sem fontes, usa as reais.
 */
(function () {
  "use strict";
  if (window.EstudioDia) return;   // carregado duas vezes (index integrado + prévia): vale o primeiro
  const VERSAO = "2.8.0", ENVIO_PARADO_MS = 30e3, INTEGRAL_ESPERA_MS = 2 * 60e3, ANTIGO_MS = 10 * 60e3, ATUAL_MS = 15 * 60e3, VISTAS = "sol_dia_vistas_v1", LIDAS = "sol_dia_lidas_v1:", ESCOLHA = "sol_dia_destino_v1", INTERVALO_MS = 30000, DIA_MS = 864e5;
  const g = (f, p) => { try { return f(); } catch (_) { return p; } };
  const $ = (id) => document.getElementById(id);
  const esc = (s) => String(s ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
  const IC = {
    hoje: '<path d="M4 6h16M4 12h10M4 18h7"/><circle cx="18" cy="16" r="3"/>',
    conversa: '<path d="M4 5h16v11H8l-4 4z"/>',
    previa: '<rect x="3" y="4" width="18" height="16" rx="2"/><path d="M15 4v16"/>',
    menu: '<path d="M4 7h16M4 12h16M4 17h16"/>',
    joana: '<circle cx="12" cy="8" r="4"/><path d="M4 20c1.5-4 4.5-6 8-6s6.5 2 8 6"/>',
    motor: '<path d="m8 9-3 3 3 3M16 9l3 3-3 3M13 6l-2 12"/>',
    fechar: '<path d="M6 6l12 12M18 6 6 18"/>',
  };
  const ic = (n) => `<svg viewBox="0 0 24 24" aria-hidden="true">${IC[n]}</svg>`;

  /* ---------- canal da Joana: estado e confirmações SÓ a partir dos registros da rota do D4 (GET, leitura) ---------- */
  const ROTULO = { automatico: "Recebimento automático ativo", manual: "Recebimento manual", indisponivel: "Indisponível", desconhecido: "Estado desconhecido" };
  const RE_ROTINA = /disparador|rotina|autom/i;
  const hora = (s) => g(() => new Date(s).toLocaleString("pt-BR", { day: "2-digit", month: "2-digit", hour: "2-digit", minute: "2-digit" }), "");
  /** tempo de espera: texto curto e nível (normal < 4 h ≤ atencao < 24 h ≤ atraso). Hora inválida = null (nunca inventa espera). */
  const ATENCAO_MS = 4 * 36e5;
  function espera(desde, agora = Date.now()) {
    const t = Date.parse(desde); if (!desde || !Number.isFinite(t)) return null;
    const ms = Math.max(0, agora - t), min = Math.floor(ms / 6e4), h = Math.floor(min / 60), d = Math.floor(h / 24);
    const texto = min < 1 ? "agora há pouco" : min < 60 ? `há ${min} min` : h < 24 ? `há ${h} h${min % 60 ? ` ${min % 60} min` : ""}` : `há ${d} ${d === 1 ? "dia" : "dias"}${h % 24 ? ` ${h % 24} h` : ""}`;
    return { ms, texto, nivel: ms >= DIA_MS ? "atraso" : ms >= ATENCAO_MS ? "atencao" : "normal" };
  }
  /* tipos de evento do D4 (estudio_joana.eventos): o que é falha, o que é progresso e o que fecha uma entrega */
  const APROVA = ["aprovacao", "publicacao", "impedimento"];   // motivos do registro que esperam uma resposta dele; os outros são alertas. "impedimento" só nasce quando a Joana pede uma decisão ao Renato (pts_hml_joana: "Joana pede: …")
  const EV_FALHA = ["impedimento", "motor_recusado", "vinculo_recusado"];
  const EV_PROGRESSO = ["encaminhado", "andamento", "entrega", "resposta_joana", "revisao", "aprovado", "aprovacao_visual", "motor_autorizado", "motor_uso"];
  const EV_FECHA_ENTREGA = ["aprovado", "aprovacao_visual", "correcao_solicitada", "revisao"];
  const NOME_FALHA = { impedimento: "Impedimento registrado", motor_recusado: "Motor recusado", vinculo_recusado: "Vínculo recusado" };
  /** registro do pedido (GET /estudio/v1/pedidos/{protocolo}) → envio, recebimento e resposta com a hora de cada um, ou null se não houver registro.
   *  2.2.0: também o que está ESPERANDO, desde quando, só pelos eventos:
   *   aguardando_desde  = 1ª mensagem sua (pedido/mensagem_solicitante) depois do último evento da própria Joana; null se ela já tratou
   *   falha             = último evento de falha (impedimento, motor_recusado, vinculo_recusado) sem progresso depois
   *   aprovacao_desde   = entrega sem aprovação, correção ou revisão depois */
  function resumirPedido(p, d) {
    const ev = ((d && d.eventos) || []).slice().sort((a, b) => Date.parse(a.em) - Date.parse(b.em));
    // leitura pela Joana: SÓ evento de autoria da própria Joana (responder, encaminhar ou um registro de leitura dela). Maestro, revisão e a
    // "situação" do pedido não comprovam que ela leu.
    const deles = ev.filter((e) => e.autor === "joana");
    const situacao = (d && d.situacao) || p.situacao || "";
    // 2.3.0 (achado do D8, 6ff32c6): confirmação de recebimento NÃO é resposta definitiva. Resposta marcada como parcial
    // (parcial / natureza "recebimento", convenção do D8 e saída proposta ao D4) conta como recebimento confirmado, nunca como resposta.
    const resp = ev.filter((e) => e.tipo === "resposta_joana" && !parcial(e)).pop() || null;
    const conf = ev.filter((e) => e.tipo === "resposta_joana" && parcial(e)).pop() || null;
    return { protocolo: p.protocolo, projeto: p.projeto, situacao,
      enviado_em: p.criado_em || (ev.find((e) => e.tipo === "pedido") || {}).em || null,
      recebido_em: deles.length ? deles[0].em : null, recebido: !!deles.length,
      respondido_em: resp ? resp.em : null, confirmado_em: conf ? conf.em : null, motor: (d && d.motor) || null,
      joana: ev.filter((e) => e.autor === "joana").map((e) => ({ em: e.em, por: e.por || "", tipo: e.tipo })),
      ...esperas(ev, d) };
  }
  function parcial(e) {
    const n = (o) => !!o && (o.parcial === true || o.natureza === "recebimento");
    return n(e) || n(e && e.dados);
  }
  function esperas(ev, d) {
    if (!d) return { aguardando_desde: null, falha: null, aprovacao_desde: null, registro: false };
    // espera termina SÓ com resposta definitiva da Joana (M3 do D8): encaminhar, confirmar recebimento ou o Maestro não encerram
    const ultJoana = ev.filter((e) => e.autor === "joana" && e.tipo === "resposta_joana" && !parcial(e)).pop();
    const meus = ev.filter((e) => (e.tipo === "pedido" || e.tipo === "mensagem_solicitante") && (!ultJoana || Date.parse(e.em) > Date.parse(ultJoana.em)));
    const marcos = ev.filter((e) => EV_FALHA.includes(e.tipo) || EV_PROGRESSO.includes(e.tipo)), ult = marcos[marcos.length - 1];
    const falha = ult && EV_FALHA.includes(ult.tipo) ? { tipo: ult.tipo, nome: NOME_FALHA[ult.tipo], em: ult.em, texto: String(ult.texto || "").slice(0, 160) } : null;
    const ent = ev.filter((e) => e.tipo === "entrega" || EV_FECHA_ENTREGA.includes(e.tipo)).pop();
    return { aguardando_desde: meus.length ? meus[0].em : null, falha, aprovacao_desde: ent && ent.tipo === "entrega" ? ent.em : null, registro: true };
  }
  /** evidência ATUAL da rotina de recebimento: assinatura válida, agenda ativa e funcionamento (última execução com sucesso), cada uma
   *  observada há no máximo 15 min. Formato (contrato proposto ao D4/D1; hoje nenhuma rota fornece, então é sempre null):
   *  { assinatura:{valida, em}, agenda:{ativa, proxima, em}, funcionamento:{ok, ultima} } */
  function rotinaAtual(r, agora) {
    const rec = (t) => !!t && Number.isFinite(Date.parse(t)) && agora - Date.parse(t) <= ATUAL_MS && Date.parse(t) <= agora + 60e3;
    const ev = { assinatura: !!(r && r.assinatura && r.assinatura.valida === true && rec(r.assinatura.em)),
      agenda: !!(r && r.agenda && r.agenda.ativa === true && rec(r.agenda.em) && (!r.agenda.proxima || Date.parse(r.agenda.proxima) >= agora - 60e3)),
      funcionamento: !!(r && r.funcionamento && r.funcionamento.ok === true && rec(r.funcionamento.ultima)) };
    return { ...ev, todas: ev.assinatura && ev.agenda && ev.funcionamento };
  }
  /** estado do canal: nunca supõe.
   *  Automático ativo = assinatura + agenda + funcionamento atuais (rotinaAtual). Resposta automática antiga = só histórico.
   *  Manual = resposta da Joana sem marca de rotina nas últimas 24 h. Sem evidência suficiente = desconhecido. */
  function classificar({ disponivel, motivo, pedidos = [], rotina = null, agora = Date.now() }) {
    const evid = rotinaAtual(rotina, agora);
    if (!disponivel) return { estado: "indisponivel", motivo: motivo || "canal da Joana desligado", pedidos, historico: [], evidencias: evid };
    const ev = pedidos.flatMap((p) => p.joana || []).sort((a, b) => Date.parse(b.em) - Date.parse(a.em));
    const auto = ev.find((e) => RE_ROTINA.test(e.por)), man = ev.find((e) => !RE_ROTINA.test(e.por));
    const historico = auto ? [`Última resposta automática em ${hora(auto.em)} (histórico: não comprova que a rotina está ativa agora)`] : [];
    if (evid.todas) return { estado: "automatico", motivo: `assinatura, agenda e funcionamento conferidos; última execução em ${hora(rotina.funcionamento.ultima)}`, pedidos, historico, evidencias: evid };
    // 2.4.0 (D1, achado da homologação física da RC5): a Joana integral responde pela rotina (por = rotina:joana-integral). Se a resposta MAIS
    // RECENTE da Joana é dela, é mais nova que qualquer resposta manual e nenhuma mensagem espera há mais de INTEGRAL_ESPERA_MS, o recebimento
    // é automático pela integral — antes ficava "manual" por 24 h só porque houve uma resposta manual mais antiga no dia.
    const espera = pedidos.map((p) => p.aguardando_desde).filter(Boolean).map((t) => agora - Date.parse(t)).filter(Number.isFinite);
    const atrasada = espera.some((ms) => ms > INTEGRAL_ESPERA_MS);
    if (auto && /joana-integral/i.test(auto.por) && (!man || Date.parse(auto.em) >= Date.parse(man.em)) && agora - Date.parse(auto.em) <= DIA_MS && !atrasada)
      return { estado: "automatico", motivo: `a Joana integral respondeu sozinha em ${hora(auto.em)}; nenhuma mensagem esperando há mais de ${INTEGRAL_ESPERA_MS / 60e3} min`, pedidos, historico: [], evidencias: evid, fonte: "joana-integral" };
    if (man && agora - Date.parse(man.em) <= DIA_MS) return { estado: "manual", motivo: `a Joana respondeu pela conversa dela em ${hora(man.em)}`, pedidos, historico, evidencias: evid };
    const falta = ["assinatura", "agenda", "funcionamento"].filter((k) => !evid[k]);
    return { estado: "desconhecido", motivo: `sem evidência atual da rotina (${falta.join(", ")}) e sem resposta manual da Joana nas últimas 24 h`, pedidos, historico, evidencias: evid };
  }
  function motivoDesligado() {
    if (!(window.SolCanalJoana && SolCanalJoana.LIGADO)) return "canal desligado nesta versão";
    if (g(() => demo, false)) return "modo demonstração (sem login)";
    if (!g(() => sessao && sessao.access_token, null)) return "sem login";
    return "este login não está no teste do canal";
  }
  let canalCache = null, canalEm = 0;
  async function canalReal() {
    if (!REAIS.joanaDisponivel()) return classificar({ disponivel: false, motivo: motivoDesligado() });
    if (canalCache && Date.now() - canalEm < 25000) return canalCache;
    const rota = (document.querySelector("script[data-rota]") || {}).dataset?.rota || "estudio-joana";
    const base = g(() => FUNC.replace(/\/$/, ""), "") + "/" + rota + "/estudio/v1/pedidos";
    const h = { apikey: g(() => CONFIG.anon, ""), Authorization: "Bearer " + g(() => sessao.access_token, "") };
    let r;
    try {
      const x = await fetch(base, { headers: h });
      if (!x.ok) r = classificar({ disponivel: false, motivo: `a rota da Joana respondeu ${x.status}` });
      else {
        const lista = ((await x.json()).pedidos || []).sort((a, b) => String(b.criado_em).localeCompare(String(a.criado_em))).slice(0, 6);
        const det = await Promise.all(lista.map((p) => fetch(base + "/" + encodeURIComponent(p.protocolo) + "?desde=0", { headers: h }).then((y) => (y.ok ? y.json() : null)).catch(() => null)));
        let rot = null; try { rot = await F.rotina(); } catch (_) { rot = null; }
        r = classificar({ disponivel: true, rotina: rot, pedidos: lista.map((p, i) => resumirPedido(p, det[i])) });
      }
    } catch (_) { r = classificar({ disponivel: false, motivo: "sem conexão com a rota da Joana" }); }
    canalCache = r; canalEm = Date.now(); return r;
  }

  /* A lista da homologação (E.resumo) é lida pelo Estúdio, sem o Hoje esperar por ela. "lendo": ainda não chegou; "falhou": a leitura terminou sem lista; "ok" */
  const REGISTRO_MS = 12e3; let registroDesde = 0, semAcesso = false, recuperando = false, relRegistro = null, pedidosLidos = false;
  const estadoRegistro = () => g(() => (E.resumo || semAcesso ? "ok" : (E.cont && "aprovacoes" in E.cont) || Date.now() - registroDesde > REGISTRO_MS ? "falhou" : "lendo"), "ok");
  // D3: 403 = pessoa sem acesso ao registro (sem aviso), mas segue perguntando a cada leitura do Hoje: uma recusa passageira não vira "nada pendente" até recarregar. 404 = rota fora do ar: é falha
  const semLista = () => semAcesso && !g(() => E.resumo, null);
  /** acompanha a leitura sem prender o Hoje: conta de novo assim que ela chega; se falhou, pede outra vez a cada leitura do Hoje */
  function acompanharRegistro(estado) {
    clearTimeout(relRegistro); if (!ligado) return;
    if (estado === "lendo") relRegistro = setTimeout(() => { const e = F.registro(); if (e === "lendo") acompanharRegistro(e); else atualizar(); }, 300);
    else if ((estado === "falhou" || semLista()) && !recuperando) {
      const antes = semLista(); recuperando = true; const fim = () => { if (recuperando) { recuperando = false; if (ligado && F.registro() === "ok" && !(antes && semLista())) atualizar(); } }, limite = setTimeout(fim, 20e3);
      Promise.resolve().then(() => pts("/pts/v1/painel/resumo")).then((r) => { if (r.status === 200) return contadores(); if (r.status === 403) semAcesso = true; })
        .catch(() => {}).finally(() => { clearTimeout(limite); fim(); });
    }
  }

  /* ---------- fontes (reais por padrão; a prévia troca por dados de exemplo) ---------- */
  const REAIS = {
    joanaDisponivel: () => g(() => typeof joanaAqui === "function" && joanaAqui(), false),
    projetos: () => g(() => E.projetos.slice(), []),
    pedidos: () => g(() => rest("pedidos?select=id,projeto,titulo,versao,etapa,status,criado_em,publicado_em&order=id.desc&limit=40"), Promise.resolve([])),
    decisoes: () => g(() => {
      const cls = E.classes || {};
      return (E.resumo?.decisoes || []).filter((d) => (cls[d.id] || "a_classificar") !== "teste_tecnico");
    }, []),
    registro: () => estadoRegistro(),
    mensagensJoana: (p) => g(() => (window.EstudioJoana ? EstudioJoana.mensagens(p) : []), []),
    envios: () => g(() => (window.SolCanalJoana && SolCanalJoana.LIGADO ? SolCanalJoana.pendentes() : []), []),
    canal: () => canalReal(),
    rotina: () => null,   // nenhuma rota atual (v15/v16, D4 v4–v5.1) expõe assinatura, agenda e funcionamento da rotina: sem evidência
    reenviar: (projeto) => g(() => SolCanalJoana.retomar({ projeto, token: sessao.access_token, func: FUNC, anon: CONFIG.anon }), Promise.reject(new Error("canal da Joana indisponível"))),
  };
  /* falhas: os avisos de erro do próprio Estúdio (#aviso) somem em 4 s; aqui ficam listados até a pessoa dispensar (só nesta aba) */
  const RE_FALHA = /não respondeu|não consegui|não enviado|sem conexão|não subiram|não registrado|não carregar|falhou|erro/i;
  const RE_PENDENTE = /^Sem conexão agora: (a mensagem ficou pendente|o pedido ficou guardado)/;   // (D8, R-03) a mensagem está guardada: quem conta é a lista de envios (30 s), uma vez só, e ela some quando a mensagem sai
  let falhas = [];
  let lidoEm = 0, falhaLeitura = "";
  const horaCurta = (t) => g(() => new Date(t).toLocaleTimeString("pt-BR", { hour: "2-digit", minute: "2-digit" }), "");
  let F = REAIS, obsAviso = null, ligado = false, aberta = false, timer = null, obs = null, pedidosCache = [], ultimo = null;
  /* até que hora as respostas da Joana de cada projeto foram vistas, por pessoa, neste aparelho */
  const chaveLidas = () => LIDAS + (g(() => sessao.user.id || sessao.user.email, "") || "sessao");
  let lidasMem = {};   // sem localStorage (bloqueado ou cheio), vale enquanto a página estiver aberta
  const lidas = { ler: () => ({ ...(lidasMem[chaveLidas()] || {}), ...g(() => JSON.parse(localStorage.getItem(chaveLidas()) || "{}"), {}) }),
    pôr: (m) => { lidasMem[chaveLidas()] = m; g(() => localStorage.setItem(chaveLidas(), JSON.stringify(m))); } };
  const instante = (t) => { const n = Date.parse(t); return Number.isFinite(n) ? n : 0; };
  /** a conversa deste projeto está à vista agora? (com "Nova resposta da Joana ↓" na tela, a pessoa ainda não viu) */
  const naTela = (id) => !aberta && document.visibilityState === "visible" && g(() => E.vista === "conversa" && E.projeto.id === id, false) && !document.querySelector("#msgs .ec-nova");
  /* 2.6.1 (D8, P-08): conversa aberta não prova que alguém leu (tablet ligado na mesa). Só é vista a resposta que já estava aqui quando a pessoa
   *  tocou, rolou ou digitou na conversa, ou veio de outra tela ou projeto para abri-la. */
  const GESTO = "#msgs,.compor", AVISAR_MS = 60e3, chegadas = new Map(); let gesto = 0, telaAntes, lendoGesto = false;   // chegadas: id → quando apareceu nesta página
  /* 2.8.0: um toque só vale como leitura se a resposta já estava na tela, com o Estúdio aberto, há 5 s. Depois que o aviso aparece, toque nenhum na conversa o tira. */
  const LER_MS = 5e3, avisadas = new Map(); let visivelDesde = Date.now();   // avisadas: projeto → hora da resposta avisada mais nova
  const bolhas = (cls) => [...document.querySelectorAll("#fio > .m" + cls + "[data-em]")];
  const deuParaLer = (id, em) => Date.now() - Math.max(visivelDesde, chegadas.get(id) ?? instante(em)) >= LER_MS;
  const passouDaHora = (id, em, t = Date.now()) => t - Math.min(chegadas.get(id) ?? Infinity, instante(em) || Infinity) >= AVISAR_MS;   // (D8) com 1 min o aviso já é devido: se a rede lenta o atrasa, o toque não o apaga antes de aparecer
  const avisado = (p) => (avisadas.get(p) || 0) > (lidas.ler()[p] || 0);
  /* (D3) a hora em que a pessoa abriu esta conversa (veio de outra tela ou projeto), anotada quando acontece: a leitura do Hoje pode vir até 30 s depois,
   *  e a resposta que chega nesse meio tempo não estava lá quando ela abriu */
  let abertaEm = 0;
  function anotarTela() { const t = g(() => (E.vista === "conversa" ? E.projeto.id : E.vista), null); if (telaAntes !== undefined && t !== telaAntes) abertaEm = Date.now(); telaAntes = t; }
  function aoGesto(e) {
    anotarTela(); if (!(e.target.closest && e.target.closest(GESTO))) return; gesto = Date.now();
    // grava na hora o que está desenhado na conversa: a lista de respostas pode demorar até 20 s, e a pessoa pode recarregar ou sair antes
    const id = g(() => E.projeto.id, null); if (!id || !naTela(id) || avisado(id)) return;
    const l = lidas.ler(), ult = Math.max(0, ...bolhas(".joana").filter((b) => deuParaLer(b.dataset.joanaId, b.dataset.em) && !passouDaHora(b.dataset.joanaId, b.dataset.em)).map((b) => instante(b.dataset.em)));
    if (id in l && ult > l[id]) { l[id] = ult; lidas.pôr(l); }
    if (!lendoGesto && ultimo && ultimo.joana.some((m) => naTela(m.projeto))) { lendoGesto = true; atualizar().finally(() => { lendoGesto = false; }); }   // rolar ou digitar são muitos gestos: uma leitura por vez
  }
  const GESTOS = ["pointerdown", "wheel", "keydown"];
  /** respostas novas da Joana: as que chegaram depois da última vista. 1ª vez neste aparelho: o que já existe é histórico. */
  function novasDaJoana(projs) {
    const l = lidas.ler(), novas = []; let mudou = false; anotarTela();
    for (const p of projs) {
      const ms = F.mensagensJoana(p.id) || [], ultima = (l) => Math.max(0, ...l.map((m) => instante(m.em)));
      for (const m of ms) if (!chegadas.has(m.id)) chegadas.set(m.id, Date.now());
      if (!(p.id in l)) { l[p.id] = Math.max(ultima(ms), Date.now()); mudou = true; }
      else if (naTela(p.id)) {
        const minha = Math.max(0, ...bolhas(".c").map((b) => instante(b.dataset.em)));   // respondeu depois dela: leu
        const ult = ultima(ms.filter((m) => instante(m.em) < abertaEm || instante(m.em) < minha || (!avisado(p.id) && Math.max(visivelDesde, chegadas.get(m.id)) + LER_MS <= gesto && !passouDaHora(m.id, m.em, gesto)))); if (ult > l[p.id]) { l[p.id] = ult; mudou = true; } }
      for (const m of ms) if (instante(m.em) > l[p.id]) novas.push({ ...m, projeto: p.id, nome: p.nome });
    }
    if (mudou) lidas.pôr(l);
    return novas.sort((a, b) => String(b.em).localeCompare(String(a.em)));
  }

  /* ---------- dados da Central ---------- */
  async function coletar() {
    const projs = F.projetos(), nome = (id) => (projs.find((p) => p.id === id) || {}).nome || id, cod = (id) => (projs.find((p) => p.id === id) || {}).codigo || "";
    let peds = []; try { peds = (await F.pedidos()) || []; pedidosLidos = true; } catch (_) { peds = pedidosCache; }
    pedidosCache = peds;
    const aprovar = peds.filter((p) => p.etapa === 4 && p.status !== "publicado").map((p) => ({ ...p, nome: nome(p.projeto), codigo: cod(p.projeto) }));
    const andamento = peds.filter((p) => [1, 2, 3].includes(p.etapa)).map((p) => ({ ...p, nome: nome(p.projeto) }));
    const recentes = peds.filter((p) => p.etapa === 5 || p.status === "publicado").slice(0, 3).map((p) => ({ ...p, nome: nome(p.projeto), codigo: cod(p.projeto) }));
    const joana = novasDaJoana(projs);
    // a mensagem que acabou de sair fica guardada até o servidor confirmar: isso é envio no caminho, não falha. Parado = 30 s sem confirmação, ou falta anexar de novo
    const envios = (F.envios() || []).filter((x) => x.precisa_anexar || !(Math.abs(Date.now() - Date.parse(x.em)) < ENVIO_PARADO_MS)).map((x) => ({ ...x, nome: nome(x.projeto) }));
    // 2.7.0 (Renato, tablet, 30/12): no registro de homologação, "Agente parado" e limites são alertas, não aprovações
    const registro0 = F.registro(), registro = F.decisoes() || [], decisoes = registro.filter((d) => APROVA.includes(d.motivo)), alertas = registro.filter((d) => !APROVA.includes(d.motivo));
    let canal; try { canal = (await F.canal()) || classificar({ disponivel: false }); } catch (_) { canal = classificar({ disponivel: false, motivo: "estado do canal ilegível" }); }
    const agora = Date.now(), ms = (t) => (espera(t, agora) || { ms: -1 }).ms, maisAntigo = (k) => (a, b) => ms(b[k]) - ms(a[k]);
    canal.pedidos = (canal.pedidos || []).map((x) => ({ ...x, nome: nome(x.projeto) })).sort((a, b) => ms(b.aguardando_desde) - ms(a.aguardando_desde));
    // comunicação (registros do D4): mais antigo primeiro, para o que espera há mais tempo aparecer no topo
    const aguardando = canal.pedidos.filter((x) => x.aguardando_desde).sort(maisAntigo("aguardando_desde"));
    const entregas = canal.pedidos.filter((x) => x.aprovacao_desde).sort(maisAntigo("aprovacao_desde"));
    const falhasCanal = canal.pedidos.filter((x) => x.falha).map((x) => ({ ...x, falha_em: x.falha.em })).sort(maisAntigo("falha_em"));
    const maior = [...aguardando.map((x) => x.aguardando_desde), ...entregas.map((x) => x.aprovacao_desde), ...falhasCanal.map((x) => x.falha_em)]
      .map((t) => espera(t, agora)).filter(Boolean).sort((a, b) => b.ms - a.ms)[0] || null;
    const total = aprovar.length + decisoes.length + alertas.length + entregas.length + envios.length + falhas.length + falhasCanal.length;
    return (ultimo = { aprovar, decisoes, alertas, entregas, joana, envios, falhas: falhas.slice(), registro: registro0, falta: registro0 === "lendo" ? "lendo" : registro0 !== "ok" || !pedidosLidos ? "falhou" : "", falhasCanal, aguardando, maior, agora, andamento, recentes, total, canal });
  }

  /* ---------- ações (sempre pelos caminhos que o Estúdio já tem) ---------- */
  function abrirProjeto(id, previa) {
    const p = g(() => E.projetos.find((x) => x.id === id), null); if (!p) return;
    fecharCentral();
    g(() => { E.projeto = p; guarda.pôr("projeto", p.id); E.conversaAtual = null; if (previa) { E.aba = "previa"; guarda.pôr("semdev", false); } });
    g(() => ir("conversa"));
  }
  function marcarVistas(lista) { const l = lidas.ler(); lista.forEach((m) => (l[m.projeto] = Math.max(l[m.projeto] || 0, instante(m.em)))); lidas.pôr(l); }
  async function reenviar(projeto, botao) {
    botao.disabled = true; botao.textContent = "Reenviando…";
    try {
      const r = await F.reenviar(projeto) || [];
      const ok = r.filter((x) => x.ok).length, falhou = r.length - ok;
      g(() => aviso(ok ? `${ok} envio(s) chegaram à Joana${falhou ? `; ${falhou} ainda sem conexão` : ""}.` : "Ainda sem conexão: o envio continua guardado.", 5000));
    } catch (e) { g(() => aviso("Não reenviado: " + e.message, 5000)); }
    atualizar();
  }
  function destinoAtual() {
    const ia = g(() => E.ia, "auto");
    if (ia === "joana") return "joana";
    if (ia === "auto") return F.joanaDisponivel() ? "joana" : "motor";
    return ia === "motor" ? "motor" : "outra";
  }
  function escolher(dest, explicito = true) {
    const s = $("tIa"); if (!s) return;
    if (explicito) g(() => sessionStorage.setItem(ESCOLHA, dest));
    s.value = dest; if (s.value !== dest) return;   // opção ausente: não força nada
    s.dispatchEvent(new Event("change", { bubbles: true }));
    ajustarComposer();
    if (explicito) $("txt")?.focus();
  }

  /* ---------- seções de outros componentes (2.5.0) ---------- */
  let secoes = [];   // { id, titulo, vazio, no, contar(), sub(n), aoDesligar() }
  const totalSecoes = () => secoes.reduce((n, s) => n + (g(() => s.contar(), 0) || 0), 0);
  function anexar(s) {
    secoes = secoes.filter((x) => x.id !== s.id).concat(s);
    if (aberta && ultimo) desenharCentral(ultimo); contar();
    return { mudou: () => { contar(); pintarSecoes(); }, soltar: () => { secoes = secoes.filter((x) => x !== s); s.no.remove(); if (aberta && ultimo) desenharCentral(ultimo); contar(); } };
  }
  function contar() { if (!ligado) return; const n = (ultimo ? ultimo.total : 0) + totalSecoes(), falta = ultimo ? ultimo.falta : "lendo"; contador($("edHojeN"), n, falta); contador($("edBarraN"), n, falta); if (ultimo) { subtitulo(ultimo); faixa(ultimo); } }
  const blocoSecao = (s) => `<div class="ed-bloco" data-secao="${esc(s.id)}"><h3>${esc(s.titulo)} <span class="ed-q" hidden></span></h3><div class="ed-vazio">${esc(s.vazio)}</div></div>`;
  /** o nó da seção é sempre o mesmo: volta para o bloco depois de cada redesenho, sem perder o que a pessoa estava usando */
  function pintarSecoes() {
    for (const s of secoes) {
      const b = $("edCorpo")?.querySelector(`[data-secao="${s.id}"]`); if (!b) continue;
      const n = g(() => s.contar(), 0) || 0, q = b.querySelector("h3 .ed-q"); q.hidden = !n; q.textContent = n; b.querySelector(".ed-vazio").hidden = !!n;
      if (s.no.parentNode !== b) b.appendChild(s.no);
    }
  }
  function subtitulo(d) {
    const el = $("edSub"); if (!el) return;
    const nj = d.joana.length, na = d.alertas.length, pede = d.total - na, extra = (na ? ` · ${plural(na, "alerta", "alertas")}` : "") + (nj ? ` · ${nj} ${nj === 1 ? "resposta nova" : "respostas novas"} da Joana` : "") + secoes.map((s) => { const n = g(() => s.contar(), 0) || 0; return n ? s.sub(n) : ""; }).filter(Boolean).map((t) => " · " + t).join("");
    el.textContent = (d.falta ? (d.falta === "lendo" ? "Carregando a lista completa…" : "Lista incompleta, tentando de novo") + (pede ? ` · ${pede} até agora` : "") : pede ? `${pede} ${pede === 1 ? "item precisa" : "itens precisam"} de você` : nj ? "Leia a conversa" : na ? "Nada para aprovar" : "Nada pendente") + extra + (lidoEm ? ` · lido às ${horaCurta(lidoEm)}` : "");
  }

  /* ---------- desenho ---------- */
  function garantirTopo() {
    if ($("edHoje")) return;
    const b = document.createElement("button");
    b.className = "tbtn ed-hoje"; b.id = "edHoje"; b.type = "button"; b.title = "Hoje: o que precisa de você, Joana, falhas e andamento (Alt+H)";
    b.setAttribute("aria-haspopup", "dialog"); b.setAttribute("aria-controls", "edCentral");
    b.innerHTML = `${ic("hoje")}<span class="txt">Hoje</span><span class="ed-n" id="edHojeN" hidden></span>`;
    b.onclick = () => (aberta ? fecharCentral() : abrirCentral());
    const ref = $("btHml"); (ref ? ref.parentNode.insertBefore(b, ref) : document.querySelector(".topo, header")?.appendChild(b));
  }
  function garantirCentral() {
    if ($("edCentral")) return;
    const d = document.createElement("div");
    d.id = "edCentral"; d.className = "ed-central"; d.hidden = true; d.setAttribute("role", "dialog"); d.setAttribute("aria-label", "Hoje");
    d.innerHTML = `<div class="ed-fundo" data-fechar></div><section class="ed-gaveta"><header><h2>Hoje</h2><span class="ed-sub" id="edSub"></span><button class="ed-x" data-fechar title="Fechar (Esc)">${ic("fechar")}</button></header><div class="ed-corpo" id="edCorpo"></div></section>`;
    d.querySelectorAll("[data-fechar]").forEach((x) => (x.onclick = fecharCentral));
    document.body.appendChild(d);
  }
  function garantirBarraCelular() {
    if ($("edBarra")) return;
    const n = document.createElement("nav");
    n.id = "edBarra"; n.className = "ed-barra"; n.setAttribute("aria-label", "Navegação rápida");
    n.innerHTML = [["conversa", "Conversa"], ["hoje", "Hoje"], ["previa", "Prévia"], ["menu", "Menu"]]
      .map(([k, t]) => `<button type="button" data-ed="${k}">${ic(k)}<span>${t}</span>${k === "hoje" ? '<span class="ed-n" id="edBarraN" hidden></span>' : ""}</button>`).join("");
    n.querySelector('[data-ed="conversa"]').onclick = () => { fecharCentral(); g(() => (E.vista === "conversa" ? null : ir("conversa"))); };
    n.querySelector('[data-ed="hoje"]').onclick = () => (aberta ? fecharCentral() : abrirCentral());
    n.querySelector('[data-ed="previa"]').onclick = () => { fecharCentral(); g(() => { if (E.vista !== "conversa") { E.aba = "previa"; guarda.pôr("semdev", false); return ir("conversa"); } $("btDev")?.click(); }); };
    n.querySelector('[data-ed="menu"]').onclick = () => { fecharCentral(); $("btMenu")?.click(); };
    document.body.appendChild(n);
  }
  const plural = (n, um, varios) => `${n} ${n === 1 ? um : varios}`;
  /** "26 agente parado · 1 impedimento": os nomes são os da tela Aprovações */
  function porMotivo(l) { const m = new Map(); for (const d of l) m.set(d.motivo, (m.get(d.motivo) || 0) + 1); return [...m].sort((a, b) => b[1] - a[1]).map(([k, n]) => `${n} ${esc(String(g(() => MOTIVO[k], "") || k || "sem motivo").toLowerCase())}`).join(" · "); }
  function contador(el, n, falta) {
    if (!el) return; el.hidden = !n && !falta; el.textContent = falta === "lendo" ? "…" : falta ? (n > 99 ? "99+" : n ? n + "+" : "?") : n > 99 ? "99+" : String(n);
    el.title = FALTA[falta] || "";
  }
  const FALTA = { lendo: "carregando o resto…", falhou: "lista incompleta, tentando de novo" };

  function item({ titulo, sub, acao, rotulo, cls = "", extra = "", estilo = "l" }) {
    return `<div class="ed-item ${cls}"><div class="ed-tx"><b>${titulo}</b>${sub ? `<small>${sub}</small>` : ""}</div><div class="ed-ac">${extra}${acao ? `<button class="bt ${estilo}" data-acao="${esc(acao)}">${esc(rotulo)}</button>` : ""}</div></div>`;
  }
  function bloco(titulo, n, html, vazio) {
    return `<div class="ed-bloco"><h3>${titulo}${n ? ` <span class="ed-q">${n}</span>` : ""}</h3>${html || `<div class="ed-vazio">${vazio}</div>`}</div>`;
  }
  function desenharCentral(d) {
    const c = $("edCorpo"); if (!c) return;
    subtitulo(d);
    const quando = (s) => g(() => new Date(s).toLocaleString("pt-BR", { day: "2-digit", month: "2-digit", hour: "2-digit", minute: "2-digit" }), "");
    const pilula = (t, rot) => { const e = espera(t, d.agora); return e ? `<span class="ed-espera ed-${e.nivel}" data-espera="${e.ms}">${esc(rot)} ${esc(e.texto)}</span>` : ""; };
    const nAp = d.aprovar.length + d.decisoes.length + d.entregas.length, nFa = d.envios.length + d.falhas.length + d.falhasCanal.length;
    const resumo = `<div class="ed-resumo${d.alertas.length ? " ed-cinco" : ""}" id="edResumo" role="group" aria-label="Resumo da comunicação">`
      + `<span class="ed-r ${d.aguardando.length ? "on" : ""}" data-k="aguardando"><b>${d.aguardando.length}</b> aguardando resposta</span>`
      + `<span class="ed-r ${nFa ? "on alerta" : ""}" data-k="falhas"><b>${nFa}</b> ${nFa === 1 ? "falha" : "falhas"}</span>`
      + `<span class="ed-r ${nAp ? "on" : ""}" data-k="aprovacoes"><b>${d.falta === "lendo" ? "…" : d.falta ? nAp + "+" : nAp}</b> ${nAp === 1 ? "aprovação" : "aprovações"}</span>`
      + (d.alertas.length ? `<span class="ed-r on" data-k="alertas"><b>${d.alertas.length}</b> ${d.alertas.length === 1 ? "alerta" : "alertas"}</span>` : "")
      + `<span class="ed-r ${d.maior ? "ed-" + d.maior.nivel : ""}" data-k="espera">${d.maior ? `Maior espera <b>${esc(d.maior.texto)}</b>` : "Sem espera registrada"}</span></div>`;
    const ap = d.entregas.map((x) => item({ titulo: `${esc(x.nome)} · ${esc(x.protocolo)}`, sub: `Entrega registrada pela equipe, aguardando sua aprovação ${pilula(x.aprovacao_desde, "esperando")}`, acao: "joana:" + x.projeto, rotulo: "Abrir conversa", cls: "ed-entrega" })).join("")
      + d.aprovar.map((p) => item({ titulo: `${esc(p.nome)} · ${esc(p.codigo)} v${esc(p.versao)}`, sub: esc(p.titulo), acao: "previa:" + p.projeto, rotulo: "Ver prévia e aprovar", estilo: "v" })).join("")
      + (d.decisoes.length ? item({ titulo: `${plural(d.decisoes.length, "item", "itens")} no registro de homologação`, sub: d.decisoes.slice(0, 2).map((x) => esc(x.titulo)).join(" · "), acao: "ir:aprovacoes", rotulo: "Abrir Aprovações" }) : "");
    const al = d.alertas.length ? item({ titulo: porMotivo(d.alertas), sub: "Trabalhos que pararam ou bateram num limite. Não são aprovações; alguns esperam você liberar ou cancelar. Mais recentes: " + d.alertas.slice().sort((a, b) => Number(b.id) - Number(a.id)).slice(0, 2).map((x) => esc(x.titulo || x.tarefa)).join(" · "), acao: "ir:aprovacoes", rotulo: "Ver a lista", cls: "ed-alerta" }) : "";
    const jo = d.joana.slice(0, 6).map((m) => item({ titulo: `${esc(m.nome)}${m.protocolo ? ` · ${esc(m.protocolo)}` : ""}`, sub: esc(String(m.texto).slice(0, 140)) + (String(m.texto).length > 140 ? "…" : "") + (m.em ? ` <i>${esc(quando(m.em))}</i>` : ""), acao: "joana:" + m.projeto, rotulo: "Abrir conversa" })).join("");
    const disp = F.joanaDisponivel(), cn = d.canal;
    const passo = (ok, txt) => `<span class="ed-passo ${ok ? "ok" : ""}">${ok ? "✓" : "○"} ${txt}</span>`;
    const envs = (cn.pedidos || []).slice(0, 5).map((x) => `<div class="ed-envio${x.aguardando_desde ? " ed-aguarda" : ""}"><b>${esc(x.protocolo)} · ${esc(x.nome)}</b>${x.aguardando_desde ? pilula(x.aguardando_desde, "Aguardando resposta definitiva da Joana") : ""}<div class="ed-passos">`
      + passo(!!x.enviado_em, x.enviado_em ? "Enviado " + esc(hora(x.enviado_em)) : "Enviado")
      + passo(x.recebido, x.recebido ? "Recebido pela Joana " + esc(hora(x.recebido_em)) : "Recebimento pela Joana: desconhecido (sem registro de leitura dela)")
      + (x.confirmado_em && (!x.respondido_em || x.aguardando_desde) ? passo(true, "Recebimento confirmado " + esc(hora(x.confirmado_em)) + " (não é a resposta)") : "")
      + passo(!!x.respondido_em && !x.aguardando_desde, x.aguardando_desde ? (x.respondido_em ? "Sem resposta definitiva à última mensagem" : "Sem resposta definitiva ainda") : x.respondido_em ? "Resposta definitiva " + esc(hora(x.respondido_em)) : "Sem resposta ainda") + `</div></div>`).join("");
    const ev3 = cn.evidencias || {}, marca = (k, t) => `<span class="ed-passo ${ev3[k] ? "ok" : ""}">${ev3[k] ? "✓" : "○"} ${t}</span>`;
    const estadoJoana = `<div class="ed-canal ed-${cn.estado}" id="edCanalCentral"><i></i><b>${ROTULO[cn.estado]}</b><small>${esc(cn.motivo || "")}</small></div>`
      + (cn.estado === "indisponivel" ? "" : `<div class="ed-passos ed-evid" id="edEvidencias"><small class="ed-leg">Rotina de recebimento:</small>${marca("assinatura", "Assinatura")}${marca("agenda", "Agenda")}${marca("funcionamento", "Funcionamento")}</div>`)
      + (cn.historico || []).map((t) => `<div class="ed-hist" data-historico>${esc(t)}</div>`).join("")
      + (envs ? `<div class="ed-envios"><small class="ed-leg">Seus envios (registros da rota da Joana)</small>${envs}</div>` : "");
    const joanaRodape = `<div class="ed-linha"><button class="bt l" data-acao="escrever:joana" ${disp ? "" : "disabled"}>${ic("joana")}Escrever à Joana</button>${disp ? "" : `<small>Canal da Joana desligado neste login (o encaixe do D8 só liga para quem está no teste).</small>`}</div>`;
    const fa = d.falhasCanal.map((x) => item({ titulo: `${esc(x.falha.nome)} · ${esc(x.protocolo)}`, sub: `${esc(x.nome)}${x.falha.texto ? ` · “${esc(x.falha.texto)}”` : ""} ${pilula(x.falha.em, "registrado")}`, acao: "joana:" + x.projeto, rotulo: "Abrir conversa", cls: "alerta ed-falha-canal" })).join("")
      + d.envios.map((x) => item({ titulo: `Envio sem protocolo · ${esc(x.nome)}`, sub: `“${esc(String(x.texto).slice(0, 100))}” · guardado ${esc(quando(x.em))}${x.anexos?.length ? " · os anexos não ficam no aparelho: reanexe" : ""} ${pilula(x.em, "parado")}`, acao: "reenviar:" + x.projeto, rotulo: "Reenviar agora", cls: "alerta", estilo: "" })).join("")
      + d.falhas.map((x, i) => item({ titulo: esc(x.texto), sub: `${esc(x.onde)} · ${esc(quando(x.em))} ${pilula(x.em, "")}`, acao: "dispensar:" + i, rotulo: "Dispensar", cls: "alerta" })).join("");
    const an = d.andamento.map((p) => item({ titulo: `${esc(p.nome)} · ${esc(p.titulo)}`, sub: ["", "Pedido recebido", "Em análise", "Em desenvolvimento"][p.etapa] || "", acao: "abrir:" + p.projeto, rotulo: "Abrir" })).join("")
      + d.recentes.map((p) => item({ titulo: `${esc(p.nome)} · ${esc(p.codigo)} v${esc(p.versao)}`, sub: `Publicada${p.publicado_em ? " em " + esc(quando(p.publicado_em)) : ""} · ${esc(p.titulo)}`, cls: "ok" })).join("");
    const antigo = lidoEm && Date.now() - lidoEm > ANTIGO_MS;
    const aviso = antigo || falhaLeitura ? `<div class="ed-antigo" id="edAntigo" role="status"><b>Dados antigos.</b> ${lidoEm ? `Última leitura completa às ${esc(horaCurta(lidoEm))}` : "Nenhuma leitura completa ainda"}${falhaLeitura ? ` · a última tentativa falhou (${esc(falhaLeitura)})` : ""}. <button class="bt l" data-acao="atualizar:agora">Atualizar agora</button></div>` : "";
    const foco = secoes.some((s) => s.no.contains(document.activeElement)) ? document.activeElement : null;
    c.innerHTML = aviso + resumo + bloco("Precisa de você", nAp, ap, d.falta === "lendo" ? "Carregando as aprovações…" : d.falta ? "Não consegui ler todas as aprovações. Tentando de novo." : "Nenhuma aprovação esperando.") + (al ? bloco("Alertas dos trabalhos", d.alertas.length, al) : "") + secoes.map(blocoSecao).join("")
      + bloco("Joana", d.joana.length, estadoJoana + jo, "Nenhuma resposta nova da Joana.").replace(/<\/div>$/, joanaRodape + "</div>")
      + bloco("Falhas e envios parados", nFa, fa, "Nenhuma falha.")
      + bloco("Em andamento e entregas", 0, an, "Nada em andamento.");
    pintarSecoes(); if (foco) foco.focus({ preventScroll: true });
    c.querySelectorAll("[data-acao]").forEach((b) => (b.onclick = () => acao(b.dataset.acao, b)));
  }
  function acao(a, b) {
    const [k, v] = [a.slice(0, a.indexOf(":")), a.slice(a.indexOf(":") + 1)];
    if (k === "previa") return abrirProjeto(v, true);
    if (k === "abrir") return abrirProjeto(v, false);
    if (k === "ir") { const f = b.closest(".ed-alerta") ? "alertas" : ""; fecharCentral(); return g(() => ir(v, { f })); }
    if (k === "joana") { marcarVistas((ultimo?.joana || []).filter((m) => m.projeto === v)); abrirProjeto(v, false); return atualizar(); }
    if (k === "reenviar") return reenviar(v, b);
    if (k === "atualizar") { canalCache = null; return atualizar(); }
    if (k === "dispensar") { falhas.splice(Number(v), 1); return atualizar(); }
    if (k === "escrever") { fecharCentral(); const ir2 = () => { escolher("joana"); }; if (g(() => E.vista, "") !== "conversa") { g(() => ir("conversa")); setTimeout(ir2, 50); } else ir2(); }
  }

  /** barra "resposta nova": fica até a pessoa tocar nela, responder ou abrir a conversa de novo */
  function barraNova(l, fio) {
    clearInterval(relNova); let b = $("edNova"); if (!l.length) { b?.remove(); return; }
    // com a barra na tela, responder a tira logo, sem esperar a próxima leitura de 30 s
    const depois = Math.max(...l.map((m) => instante(m.em))); relNova = setInterval(() => { if (bolhas(".c").some((x) => instante(x.dataset.em) > depois)) { clearInterval(relNova); atualizar(); } }, 1000);
    for (const m of l) avisadas.set(m.projeto, Math.max(avisadas.get(m.projeto) || 0, instante(m.em)));
    if (!b) {
      b = document.createElement("button"); b.id = "edNova"; b.type = "button"; b.className = "ed-faixa ed-nova"; b.setAttribute("aria-live", "polite"); fio.parentNode.insertBefore(b, fio);
      b.onclick = () => {
        const novas = (ultimo?.joana || []).filter((m) => naTela(m.projeto)), alvo = bolhas(".joana").find((x) => novas.some((m) => m.id === x.dataset.joanaId)); marcarVistas(novas); b.remove(); atualizar();
        if (alvo) { alvo.scrollIntoView({ block: "start" }); alvo.classList.add("ed-lida"); setTimeout(() => alvo.classList.remove("ed-lida"), 2500); }
      };
    }
    const h = `<b>${l.length === 1 ? "1 resposta nova" : l.length + " respostas novas"} da Joana</b> <span>Ler</span>`; if (b.escrito !== h) { b.innerHTML = h; b.escrito = h; }
  }
  let relFaixa = null, relNova = null;
  function faixa(d) {
    const fio = $("msgs"); if (!fio) return;
    let f = $("edFaixa");
    const nAp = d.aprovar.length + d.decisoes.length + d.entregas.length, nFa = d.envios.length + d.falhas.length + d.falhasCanal.length;
    // na conversa aberta, a faixa só avisa depois de 1 min sem gesto: quem está conversando não vê aviso a cada resposta
    // o minuto conta desde a hora da resposta: quem volta de outro aplicativo, ou recarrega, vê o aviso na hora
    const esperou = (m) => Date.now() - Math.min(chegadas.get(m.id) || 0, instante(m.em) || Infinity), espera1 = d.joana.filter((m) => naTela(m.projeto) && esperou(m) < AVISAR_MS), aqui = d.joana.filter((m) => naTela(m.projeto) && esperou(m) >= AVISAR_MS), nJ = d.joana.length - espera1.length - aqui.length;
    barraNova(aqui, fio);
    clearTimeout(relFaixa); if (espera1.length) relFaixa = setTimeout(contar, Math.max(200, AVISAR_MS - Math.max(...espera1.map(esperou)) + 100));
    // primeiro o que o botão "Hoje" soma, na mesma conta; depois o que é só informação
    const partes = [nAp && `${nAp} para aprovar`, d.alertas.length && plural(d.alertas.length, "alerta", "alertas"), nFa && plural(nFa, "falha", "falhas"), ...secoes.map((s) => { const n = g(() => s.contar(), 0) || 0; return n ? esc(s.sub(n)) : ""; }), nJ && `${nJ} ${nJ === 1 ? "resposta nova" : "respostas novas"} da Joana`, d.aguardando.length && `${d.aguardando.length} aguardando resposta${d.maior ? " (" + d.maior.texto + ")" : ""}`, FALTA[d.falta]].filter(Boolean);
    if (!partes.length) { f?.remove(); return; }
    if (!f) { f = document.createElement("button"); f.id = "edFaixa"; f.type = "button"; f.className = "ed-faixa"; f.onclick = abrirCentral; fio.parentNode.insertBefore(f, fio); }
    f.classList.toggle("alerta", !!(nFa || (d.maior && d.maior.nivel === "atraso")));
    const h = `<b>Hoje:</b> ${partes.join(" · ")} <span>Ver</span>`; if (f.escrito !== h) { f.innerHTML = h; f.escrito = h; }
  }

  function ajustarComposer() {
    const caixa = document.querySelector(".compor .caixa"), txt = $("txt"); if (!caixa || !txt) return;
    let s = $("edDestino");
    if (!s) {
      s = document.createElement("div"); s.id = "edDestino"; s.className = "ed-destino"; s.setAttribute("role", "radiogroup"); s.setAttribute("aria-label", "Para quem vai");
      s.innerHTML = `<span class="ed-rot">Para:</span><button type="button" role="radio" data-d="joana">${ic("joana")}<span>Joana <small>coordenação</small></span></button><button type="button" role="radio" data-d="motor">${ic("motor")}<span>Motor <small>pago</small></span></button><span class="ed-nota" id="edNota"></span><div class="ed-estado" id="edEstado" aria-live="polite"></div>`;
      s.querySelectorAll("[data-d]").forEach((b) => (b.onclick = () => escolher(b.dataset.d)));
      caixa.insertBefore(s, caixa.firstChild);
    }
    const disp = F.joanaDisponivel();
    // 1. Joana é o destino padrão quando disponível; uma escolha explícita (Motor ou outra IA) vale até fechar a aba
    if (disp && g(() => E.ia, "auto") !== "joana" && !g(() => sessionStorage.getItem(ESCOLHA), null) && $("tIa")?.querySelector('option[value="joana"]:not([disabled])')) escolher("joana", false);
    const dest = destinoAtual();
    // 2. com a Joana escolhida, o seletor de IA some (volta ao escolher o Motor)
    if ($("tIa")) $("tIa").style.display = dest === "joana" ? "none" : "";
    s.querySelectorAll("[data-d]").forEach((b) => { const sim = b.dataset.d === dest; b.classList.toggle("at", sim); b.setAttribute("aria-checked", String(sim)); });
    const bj = s.querySelector('[data-d="joana"]'); bj.disabled = !disp; bj.title = disp ? "A Joana recebe com protocolo DEM e responde aqui. Nada vai ao Motor." : "Canal da Joana desligado neste login";
    $("edNota").textContent = dest === "outra" ? "Outra IA escolhida no seletor" : "";
    if ($("avisoIa")) $("avisoIa").style.display = dest === "joana" ? "none" : "";   // a linha de estado do canal substitui a nota do seletor
    const env = $("btEnv")?.querySelector("span");
    if (env) env.textContent = dest === "joana" ? "Enviar à Joana" : dest === "motor" ? "Enviar ao Motor (pago)" : "Enviar";
    const est = $("edEstado"), cn = ultimo && ultimo.canal;
    if (est) {
      if (dest === "joana" || (dest !== "motor" && cn)) est.innerHTML = cn ? `<span class="ed-canal ed-${cn.estado}"><i></i><b>${ROTULO[cn.estado]}</b><small>${esc(cn.motivo || "")}</small></span>` : `<span class="ed-canal ed-desconhecido"><i></i><b>${ROTULO.desconhecido}</b><small>lendo os registros…</small></span>`;
      else if (dest === "motor") {
        const pid = g(() => E.projeto.id, null), pr = ((cn && cn.pedidos) || []).find((x) => x.projeto === pid && x.motor && x.motor.autorizado);   // qualquer protocolo autorizado do projeto, não o 1º da lista
        const aut = pr && pr.motor && pr.motor.autorizado;
        est.innerHTML = `<span class="ed-motor"><b>Motor pago:</b> pode consumir crédito de IA (Claude). Só segue com protocolo DEM autorizado pelo Renato com a passkey. `
          + (aut ? `Autorizado para ${esc(pr.protocolo)}: ${esc(pr.motor.restante)} uso(s)${pr.motor.expira_em ? " até " + esc(hora(pr.motor.expira_em)) : ""}.` : `Sem autorização registrada para este projeto: o envio será recusado antes de qualquer consumo.`) + `</span>`;
      } else est.innerHTML = "";
    }
    txt.placeholder = dest === "joana" ? "Escreva para a Joana (coordenação)…" : "Escreva o pedido de desenvolvimento…";
  }

  /* ---------- ciclo ---------- */
  async function atualizar() {
    if (!ligado) return null;
    garantirTopo(); garantirBarraCelular();
    let d;
    try { d = await coletar(); } catch (e) { falhaLeitura = String((e && e.message) || e).slice(0, 80); if (ultimo && aberta) desenharCentral(ultimo); return ultimo; }
    // leitura completa = o canal respondeu (ou está desligado de propósito); rota fora do ar mantém o horário antigo e avisa
    if (d.canal && d.canal.estado === "indisponivel" && /respondeu|sem conexão|ilegível/.test(d.canal.motivo || "")) falhaLeitura = d.canal.motivo; else { falhaLeitura = ""; lidoEm = Date.now(); }
    contar(); const reg = F.registro(); acompanharRegistro(reg === "ok" && d.registro !== "ok" ? "lendo" : reg);   // chegou no meio desta conta: conta outra vez
    ajustarComposer();
    if (aberta) desenharCentral(d);
    return d;
  }
  function abrirCentral() { if (!ligado) return; garantirCentral(); aberta = true; $("edCentral").hidden = false; document.body.classList.add("ed-aberta"); $("edHoje")?.setAttribute("aria-expanded", "true"); if (ultimo) desenharCentral(ultimo); canalCache = null; atualizar(); setTimeout(() => $("edCentral")?.querySelector(".ed-x")?.focus(), 0); }
  function fecharCentral() { aberta = false; const c = $("edCentral"); if (c) c.hidden = true; document.body.classList.remove("ed-aberta"); $("edHoje")?.setAttribute("aria-expanded", "false"); }
  function tecla(e) {
    if (e.altKey && !e.ctrlKey && !e.metaKey && (e.key === "h" || e.key === "H")) { e.preventDefault(); aberta ? fecharCentral() : abrirCentral(); }
    else if (e.key === "Escape" && aberta) { e.preventDefault(); e.stopImmediatePropagation(); fecharCentral(); }
  }
  // o histórico chega como uma rajada de avisos (um por resposta, até 200): uma leitura só, depois do último
  let esperaJoana = null;
  const aoJoana = (e) => { const id = e && e.detail && e.detail.id; if (id && !chegadas.has(id)) chegadas.set(id, Date.now()); clearTimeout(esperaJoana); esperaJoana = setTimeout(() => { canalCache = null; atualizar(); }, 250); };
  const aoVisivel = () => { if (document.visibilityState === "visible") { visivelDesde = Date.now(); if (ultimo) faixa(ultimo); atualizar(); } };

  function iniciar(opts = {}) {
    if (ligado) return api;
    registroDesde = visivelDesde = Date.now(); semAcesso = false; pedidosLidos = false;
    F = { ...REAIS, ...(opts.fontes && opts.fontes.decisoes ? { registro: () => "ok" } : {}), ...(opts.fontes || {}) }; ligado = true;
    document.body.classList.add("ed-ativo");
    garantirTopo(); garantirBarraCelular();
    let pendente = false;
    obs = new MutationObserver(() => { if (pendente) return; pendente = true; requestAnimationFrame(() => { pendente = false; if (!ligado) return; anotarTela(); ajustarComposer(); if (ultimo) faixa(ultimo); if (ultimo && ultimo.joana.some((m) => naTela(m.projeto))) atualizar(); }); });
    const alvo = $("conteudo"); if (alvo) obs.observe(alvo, { childList: true, subtree: false });
    obsAviso = new MutationObserver(() => { const t = ($("aviso")?.textContent || "").trim(); if (!t || !RE_FALHA.test(t) || RE_PENDENTE.test(t) || falhas[0]?.texto === t) return;
      falhas.unshift({ texto: t.slice(0, 200), em: new Date().toISOString(), onde: g(() => (E.vista === "conversa" ? E.projeto?.nome : E.vista), "") || "Estúdio" }); falhas = falhas.slice(0, 10); atualizar(); });
    $("aviso") && obsAviso.observe($("aviso"), { childList: true, characterData: true, subtree: true });
    $("tIa") && $("tIa").addEventListener("change", ajustarComposer);
    document.addEventListener("change", aoSelect, true);
    document.addEventListener("keydown", tecla, true);
    document.addEventListener("estudio:joana-mensagem", aoJoana); document.addEventListener("estudio:joana-lista", aoJoana);
    document.addEventListener("visibilitychange", aoVisivel); GESTOS.forEach((t) => document.addEventListener(t, aoGesto, { capture: true, passive: true }));
    timer = setInterval(() => { if (document.visibilityState === "visible") atualizar(); }, opts.intervalo || INTERVALO_MS);
    atualizar();
    return api;
  }
  function aoSelect(e) { if (e.target && e.target.id === "tIa") setTimeout(ajustarComposer, 0); }
  function desligar() {
    secoes.slice().forEach((s) => g(() => s.aoDesligar && s.aoDesligar())); secoes = [];
    ligado = false; fecharCentral(); clearInterval(timer); obs && obs.disconnect(); obsAviso && obsAviso.disconnect(); falhas = []; lidoEm = 0; falhaLeitura = "";
    document.removeEventListener("change", aoSelect, true); document.removeEventListener("keydown", tecla, true);
    clearTimeout(relRegistro); clearTimeout(relFaixa); clearInterval(relNova); document.removeEventListener("estudio:joana-lista", aoJoana); document.removeEventListener("estudio:joana-mensagem", aoJoana); clearTimeout(esperaJoana); document.removeEventListener("visibilitychange", aoVisivel); GESTOS.forEach((t) => document.removeEventListener(t, aoGesto, true)); chegadas.clear(); avisadas.clear(); gesto = abertaEm = 0; telaAntes = undefined;
    ["edHoje", "edCentral", "edBarra", "edFaixa", "edNova", "edDestino"].forEach((id) => $(id)?.remove());
    document.body.classList.remove("ed-ativo", "ed-aberta");
    const env = $("btEnv")?.querySelector("span"); if (env) env.textContent = "Enviar";
    if ($("txt")) $("txt").placeholder = "Escreva o pedido de melhoria…";
    if ($("tIa")) $("tIa").style.display = "";
    if ($("avisoIa")) $("avisoIa").style.display = "";
    canalCache = null;
    F = REAIS; ultimo = null;
  }
  /** Sair do Estúdio: apaga o que o componente guardou na aba (respostas vistas e escolha de destino) */
  function limpar() { lidasMem = {}; g(() => { sessionStorage.removeItem(VISTAS); sessionStorage.removeItem(ESCOLHA); }); }
  const api = { VERSAO, APROVA, ROTULO, ATUAL_MS, ANTIGO_MS, parcial, lido: () => ({ em: lidoEm, falha: falhaLeitura }), classificar, resumirPedido, espera, rotinaAtual, limpar, anexar, iniciar, desligar, atualizar, abrir: abrirCentral, fechar: fecharCentral, estado: () => ({ ligado, aberta, destino: ligado ? destinoAtual() : null, ultimo }) };
  window.EstudioDia = api;
})();
