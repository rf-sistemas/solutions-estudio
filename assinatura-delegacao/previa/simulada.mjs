// D7 · SÓ PRÉVIA: uma Central de mentira, com o formato das respostas do D4 (69eb3e6). Não confere assinatura: quem confere é o banco real.
import { lerTexto } from "./ler-texto.mjs";
const D1 = "dev1-claude", D3 = "desenvolvedor-3", h = 3600e3;
export const CENAS = [["vazia", "Primeira assinatura"], ["vigente", "Em vigor, janelas abertas"], ["atencao", "Em vigor, com pendências"], ["refeito", "Agente recadastrado"], ["prazo", "Validade no fim"], ["desligada", "Assinada, ainda desligada"], ["cem", "Limites diferentes, em vigor"], ["suajanela", "Janela sua aberta"], ["perdida", "Resposta perdida ao assinar"], ["semrede", "Sem resposta ao revogar"], ["fora", "Central fora do ar"]];
export function criarSimulada(cena, { agora = () => Date.now(), espera = 350 } = {}) {
  // capacidade FICTÍCIA, só para mostrar os casos: liberado, bloqueado, limite menor e sem cadastro (D4 a D8)
  const pol = { [D1]: { max_janela: 12, teto_24h: 24, limite: 12, usados: 5, intervalo: 10 }, "desenvolvedor-2": { max_janela: 12, teto_24h: 12, limite: 12, usados: 0, intervalo: 10, bloqueado: true, motivo: "exemplo de bloqueio" }, [D3]: { max_janela: 6, teto_24h: 24, limite: 6, usados: 1, intervalo: 30 } };
  if (cena === "atencao") pol["desenvolvedor-6"] = { max_janela: 4, teto_24h: 6, limite: 4, usados: 0, intervalo: 30, conector: false };   // cadastrado, com preparo pendente
  let nivel = 24, dl = null, eventos = [], n = 0; const iso = (t) => new Date(t).toISOString(), jan = {}, pausa = {}, trabalho = {};
  const ev = (tipo, detalhe, agente = null, t = agora(), delegacao = null) => eventos.unshift({ id: ++n, em: iso(t), tipo, agente, delegacao, detalhe });
  const abrir = (a, usados, resta, q, delegada = true) => { jan[a] = { codigo: "ORD-20261225-LAB0000" + ++n, inicio: iso(agora() - 2 * h), fim: iso(agora() + resta), quantidade: q, usados, delegada }; };
  const registrar = (c, codigo, t) => { dl = { ...c, codigo, em: iso(t) }; ev("delegada", "delegação " + (c.ate ? "com data final" : "permanente, até ser revogada"), null, t); };
  const base = { agentes: { [D1]: { janela: 6, dia: 24, horas: 12 }, [D3]: { janela: 2, dia: 6, horas: 12 } }, projetos: null, ate: null };
  if (!["vazia", "perdida", "fora", "suajanela"].includes(cena)) registrar(cena === "atencao" ? { ...base, agentes: { ...base.agentes, "desenvolvedor-6": { janela: 4, dia: 6, horas: 12 } } } : cena === "prazo" ? { ...base, ate: iso(agora() + 30 * h) } : cena === "cem" ? { ...base, agentes: { [D1]: { janela: 50, dia: 100, horas: 12 }, [D3]: { janela: 20, dia: 50, horas: 12 } } } : base, "ORD-20261225-LAB00000", agora() - 26 * h);
  const aplicar = (c) => { nivel = c.nivel; for (const a in pol) { const p = pol[a], x = c.agentes[a] || { dia: Math.min(p.teto_24h, nivel), janela: Math.min(p.max_janela, nivel === 24 ? 12 : nivel) }; p.teto_24h = x.dia; p.max_janela = p.limite = x.janela; } };
  if (cena === "cem") { aplicar({ nivel: 100, agentes: dl.agentes }); pol[D1].usados = 38; abrir(D1, 21, 6 * h, 50); ev("aberta", "ordem pendente; 50 acionamento(s)", D1, agora() - 2 * h); }
  if (cena === "suajanela") abrir(D1, 1, 5 * h, 4, false);
  if (["vigente", "semrede", "prazo", "refeito"].includes(cena)) { abrir(D1, 2, 7.4 * h, 6); ev("aberta", "ordem pendente; 6 acionamento(s)", D1, agora() - 2 * h); ev("despachada", "próxima ordem liberada", D1, agora() - 1.2 * h); }
  if (cena === "vigente") { abrir(D3, 1, 3.1 * h, 2); ev("aberta", "ordem pendente; 2 acionamento(s)", D3, agora() - 1 * h); }
  if (cena === "atencao") { pausa[D1] = { em: iso(agora() - h), por: "protecao", motivo: "os últimos 3 acionamentos falharam" }; ev("pausada", "os últimos 3 acionamentos falharam", D1, agora() - h); pol[D3].usados = 6; trabalho[D3] = "ordem pendente"; ev("recusada", "já usou 6 de 6 acionamentos nas últimas 24 h", D3, agora() - 0.5 * h); }
  let refeito = cena === "refeito" ? [D3] : [];   // recadastrado depois da assinatura: sai da autorização até a próxima
  // ordens FICTÍCIAS
  const od = (id, para, estado, texto, tarefa, min, x = {}) => ({ id, codigo: "ORD-20261225-EXEMPL0" + id, para, tipo: "executar", estado, tarefa: "TSK-20261225-" + tarefa, texto: "[finalidade: desenvolvimento] " + texto, criada_em: iso(agora() - min * 6e4), atualizada_em: iso(agora() - min * 6e4), expira_em: iso(agora() + 6 * h), ...x });
  const curso = jan[D1] ? [od(4, D1, "em_execucao", "Ajustar a tela de exemplo", "EXEMP4", 25)] : [];
  const ordens = [...curso, od(3, D3, "pendente", "Auditar a entrega de exemplo", "EXEMP3", 40), ...(cena === "atencao" ? [od(2, D1, "impedida", "Corrigir o relatório de exemplo", "EXEMP2", 70)] : []), od(1, D1, "pendente", "Ordem antiga de exemplo", "EXEMP1", 900, { expira_em: iso(agora() - h) }), od(0, D1, "concluida", "Ordem encerrada", "EXEMP0", 1000)];
  let perder = cena === "perdida" ? 2 : 0;
  const ir = async (v) => { await new Promise((r) => setTimeout(r, espera)); if (cena === "fora") throw new Error("sem rede"); return structuredClone(v); };
  const situacao = () => ({ status: 200, ligado: cena !== "desligada", capacidade: { nivel, janela: nivel === 24 ? 12 : nivel, niveis: [24, 50, 100, 200] }, delegacao: dl && { codigo: dl.codigo, permanente: !dl.ate, ate: dl.ate, projetos: dl.projetos, registrada_em: dl.em }, eventos: eventos.slice(0, 20),
    agentes: [...new Set([...Object.keys(pol), ...Object.keys(dl?.agentes || {})])].sort().map((a) => { const p = pol[a], fora = refeito.includes(a), w = fora ? null : dl?.agentes[a], f = [];
      if (!dl) f.push({ codigo: "sem_delegacao", falta: "delegação assinada em vigor", quem: "Renato" }); else if (!w) f.push({ codigo: "fora_da_delegacao", falta: fora ? `nova assinatura: o cadastro de ${a} caiu ou foi refeito depois da delegação` : a + " não está na delegação assinada", quem: "Renato" });
      if (!p) f.push({ codigo: "sem_canal", falta: "canal na Central", quem: "D1" }, { codigo: "politica", falta: "política válida (teto, máximo por janela, custo, orçamento)", quem: "Renato" }); else if (p.bloqueado) f.push({ codigo: "bloqueado", falta: "agente bloqueado pela política: " + p.motivo, quem: "Renato" }); else if (p.conector === false) f.push({ codigo: "conector", falta: "conector da Joana aceitando o agente", quem: "D1", conferido: true });
      const dia = w && p && Math.min(w.dia, p.teto_24h), janela = w && p && Math.min(w.janela, p.max_janela, p.limite);
      return { agente: a, pronto: !f.length, faltas: f, assinado: w || null, limites: w && p ? { janela, dia, horas: w.horas, usados_24h: p.usados, pratico: Math.min(dia, 1440 / p.intervalo), cabe: Math.max(0, Math.min(janela, dia - p.usados)), libera_em: dia > p.usados ? null : iso(agora() + 2.5 * h) } : null, janela: jan[a] || null, pausa: pausa[a] || null, trabalho: trabalho[a] || null }; }) });
  return {
    situacao: () => ir(situacao()), projetos: () => ir(["exemplo", "sol", "teste"]),
    central: () => ir({ status: 200, ordens, canais: Object.entries(pol).map(([agente, p]) => ({ agente, tipo: "claude_code_api", ativo: false, limite_dia: p.limite, intervalo_min: p.intervalo })), janela: { saldos: Object.fromEntries(Object.entries(pol).map(([a, p]) => [a, { agente: a, bloqueado: !!p.bloqueado, motivo_bloqueio: p.motivo, motivo: p.bloqueado ? "bloqueado" : "sem_janela", max_janela: p.max_janela, teto_24h: p.teto_24h, usados_24h: p.usados, saldo_24h: Math.max(0, p.teto_24h - p.usados), libera_em: null, custo_brl_acionamento: 0 }])) } }),
    async capacidade({ ordem }) {
      if (Object.values(jan).some((j) => !j.delegada)) return ir({ status: 409, codigo: "janela_do_renato", erro: "há janela assinada pelo Renato aberta" });
      const c = lerTexto(ordem.texto); aplicar(c); ev("capacidade", `até ${c.nivel} em 24 h`, null, agora(), ordem.ordem_id); return ir({ status: 201, codigo: "capacidade", nivel }); },
    async delegar({ ordem }) {
      if (perder > 0) { perder--; await ir(0); throw new Error("resposta perdida"); }
      if (dl?.codigo === ordem.ordem_id) return ir({ status: 200, codigo: "ja_registrada", delegacao: dl.codigo });
      refeito = []; registrar(lerTexto(ordem.texto), ordem.ordem_id, agora()); for (const a of Object.keys(jan)) if (jan[a].delegada && !dl.agentes[a]) delete jan[a]; return ir({ status: 201, codigo: "delegada", delegacao: dl.codigo }); },
    async revogar() { if (cena === "semrede") { await ir(0); throw new Error("sem rede"); } if (!dl) return ir({ status: 404, codigo: "sem_delegacao" });
      const c = dl.codigo; dl = null; for (const a of Object.keys(jan)) if (jan[a].delegada) delete jan[a]; ev("revogada", "revogada pelo Renato na tela"); return ir({ status: 200, codigo: "revogada", delegacao: c }); },
  };
}
