// D7 · assinatura única da delegação de janelas à Joana nativa. Só funções puras: o que a tela mostra e o que ela deixa assinar.
// O texto assinado, os máximos e o formato são do D4 (janelas-delegadas-d4/cliente/delegacao.mjs, ecd1db1). Aqui não se repete nenhuma regra do banco:
// a tela só evita pedir uma assinatura que o banco recusaria ou que prometeria mais do que a Central deixa hoje.
import { LIMITES, NIVEIS, montarTexto, montarCapacidade } from "../janelas-delegadas-d4/cliente/delegacao.mjs";
export { LIMITES, NIVEIS, montarTexto };
export const AGENTES = ["dev1-claude", ...[2, 3, 4, 5, 6, 7, 8].map((n) => "desenvolvedor-" + n)];
export const nome = (a) => (a === "dev1-claude" ? "D1" : String(a).replace("desenvolvedor-", "D"));
export const CAMPOS = [["janela", "Por janela"], ["horas", "Horas por janela"]];
// Ponto de partida ao marcar alguém; a pessoa ajusta. D1 e D3: exemplo da entrega do D4. D4 a D8: 4 por janela e 6 em 24 h, aprovados pelo Renato em 25/12/2026.
const PARTIDA = { "dev1-claude": { janela: 6, dia: 24, horas: 12 }, "desenvolvedor-3": { janela: 2, dia: 6, horas: 12 } }, PADRAO = { janela: 4, dia: 6, horas: 12 };
/** capacidade ligada na Central: acionamentos em 24 h POR DESENVOLVEDOR. Central sem esta parte = 24, o limite dela */
export const nivelAtual = (situacao) => (NIVEIS.includes(situacao?.capacidade?.nivel) ? situacao.capacidade.nivel : 24);
export const niveis = (situacao) => { const n = situacao?.capacidade?.niveis; return Array.isArray(n) ? NIVEIS.filter((x) => n.includes(x)) : []; };
const teto = (nivel) => ({ janela: nivel === 24 ? 12 : nivel, dia: nivel });
const min = (...x) => Math.min(...x.filter((v) => Number.isFinite(v)));

const fmt = (o) => new Intl.DateTimeFormat("pt-BR", { timeZone: "America/Bahia", ...o });
const F_DIA = fmt({ day: "2-digit", month: "2-digit" }), F_HORA = fmt({ hour: "2-digit", minute: "2-digit" }), F_ANO = fmt({ day: "2-digit", month: "2-digit", year: "numeric" });
export function hora(t, agora = Date.now()) { const d = new Date(t); if (Number.isNaN(+d)) return "sem hora"; return F_DIA.format(d) === F_DIA.format(agora) && Math.abs(d - agora) < 864e5 ? F_HORA.format(d) : `${F_DIA.format(d)} às ${F_HORA.format(d)}`; }
export const dataCompleta = (t) => `${F_ANO.format(new Date(t))} às ${F_HORA.format(new Date(t))}`;
/** campo datetime-local ⇄ instante, sempre no horário da Bahia (UTC−3, sem horário de verão), qualquer que seja o fuso do tablet */
export const deCampo = (v) => { const m = /^(\d{4}-\d\d-\d\dT\d\d:\d\d)(:\d\d)?$/.exec(v || ""), d = m ? new Date(m[1] + ":00-03:00") : null; return d && !Number.isNaN(+d) && paraCampo(d) === m[1] ? d : null; };
export const paraCampo = (d) => new Date(+new Date(d) - 3 * 3600e3).toISOString().slice(0, 16);

const quandoLibera = (t, agora) => { const h = hora(t, agora); return h.includes("/") ? "em " + h : "às " + h; };
const maiuscula = (t) => t.charAt(0).toUpperCase() + t.slice(1);
export const porNome = (ids) => [...ids].sort((a, b) => AGENTES.indexOf(a) - AGENTES.indexOf(b)).map(nome);
// as faltas do banco, em palavras da tela; código desconhecido aparece com o texto do banco
const FALTA = { sem_canal: "canal na Central", canal_tipo: "canal por API", credencial: "credencial válida", politica: "limites aprovados", interruptor: "acionamento de D4 a D8 ligado", perfil: "perfil de acionamento", rotina: "rotina dele configurada", ponte: "identidade dele na ponte", ordens_joana: "permissão para a Joana emitir ordens a ele", conector: "conector da Joana aceitando ele" };
// cadastro = canal, identidade, política e perfil na Central. Sem confirmar todos, o agente não entra na assinatura: assinado antes, ele passaria a valer sozinho no dia do cadastro.
// Rotina, ponte e conector são preparo, medidos a cada poucos minutos: a falta deles só avisa
const CADASTRO = ["sem_canal", "canal_tipo", "credencial", "politica", "interruptor", "perfil"];
// quem perdeu o cadastro ou foi recadastrado sai da autorização no banco e vem com `assinado` nulo, no mesmo código de quem nunca entrou: só o texto da falta separa os dois
const NOVA = (f) => f.codigo === "fora_da_delegacao" && /^nova assinatura/.test(f.falta || "");
export const falta = (f) => (FALTA[f.codigo] || f.falta) + (f.conferido === false ? " (sem conferência recente)" : "");

/** uma linha por desenvolvedor. `hoje` = o que a Central permite agora; `saldo` = o que ainda cabe nas últimas 24 h, pela conta da Central (null = sem leitura).
 *  O limite de 24 h é de cada um: 24, 50, 100 ou 200, e um pode ser diferente do outro. Acima do que ele tem hoje, a assinatura da capacidade acerta os limites antes da delegação.
 *  `novaAssinatura` = estava na autorização, mas o cadastro mudou depois: só volta com outra assinatura.
 *  `impede` = por que ele não pode entrar na assinatura (bloqueio, custo ou cadastro incompleto); null = pode */
export function linhas(situacao, central) {
  const tA = teto(nivelAtual(situacao)), configura = niveis(situacao).length > 0, canais = central?.canais || [], saldos = central?.janela?.saldos || {};
  return AGENTES.map((id) => {
    const s = saldos[id], c = canais.find((x) => x.agente === id), t = (situacao?.agentes || []).find((x) => x.agente === id) || {};
    const politica = s && s.motivo !== "politica" && Number.isFinite(s.max_janela) && Number.isFinite(s.teto_24h), lida = !!(c && politica);
    const hoje = { janela: min(tA.janela, politica ? s.max_janela : NaN, c?.limite_dia), dia: min(tA.dia, politica ? s.teto_24h : NaN) };
    const capacidade = { lida, janela: hoje.janela, dia: configura ? LIMITES.dia : hoje.dia, horas: LIMITES.horas };
    let faltas = (t.faltas || []).filter((f) => !["sem_delegacao", "fora_da_delegacao"].includes(f.codigo));
    if (!t.faltas) { if (!c) faltas.push({ codigo: "sem_canal", falta: "canal na Central", quem: "D1" }); if (!politica) faltas.push({ codigo: "politica", falta: "limites aprovados na Central", quem: "Renato" }); }
    // bloqueio e custo são decisão registrada na política: a tela não oferece contorná-los com esta assinatura
    const trava = s?.bloqueado ? "Bloqueado na Central: " + (s.motivo_bloqueio || "sem motivo registrado") : s?.custo_brl_acionamento > 0 ? "Tem custo por acionamento; esta delegação só cobre custo zero"
      : lida && (hoje.janela < 1 || hoje.dia < 1) ? "A Central está com limite zero para ele" : null;
    if (trava) faltas = faltas.filter((f) => !["bloqueado", "custo"].includes(f.codigo));
    const semCadastro = !lida || faltas.some((f) => CADASTRO.includes(f.codigo)), faltaCadastro = faltas.filter((f) => CADASTRO.includes(f.codigo)).map(falta).join(", ");
    const impede = trava || (semCadastro ? `Sem cadastro completo na Central: não entra na autorização. Falta ${faltaCadastro || "a leitura do canal e dos limites"}` : null);
    const usados = t.limites?.usados_24h ?? s?.usados_24h ?? null, limite = t.limites?.dia ?? (lida ? hoje.dia : null), livre = usados === null || limite === null ? null : Math.max(0, min(limite - usados, s?.saldo_orcamento ?? NaN));
    return { id, nome: nome(id), trava, semCadastro, impede, faltas, hoje, capacidade, configura, pratico: c?.intervalo_min > 0 ? Math.floor(1440 / c.intervalo_min) : null, saldo: livre === null ? null : { livre, usados, limite, libera_em: livre ? null : t.limites?.libera_em ?? s?.libera_em ?? null }, assinado: t.assinado || null, novaAssinatura: !t.assinado && (t.faltas || []).some(NOVA), limites: t.limites || null, janela: t.janela || null, pausa: t.pausa || null, trabalho: t.trabalho || null };
  });
}
/** maior quantidade por janela para o limite de 24 h escolhido: até 24 vale a da Central (no máximo 12); acima, até o próprio limite */
export const tetoJanela = (l, dia) => (dia > 24 ? dia : Math.max(1, min(12, dia, l.hoje.janela)));
export function encaixar(v, l) { const dia = Math.max(1, Math.min(v.dia, l.capacidade.dia)); return { janela: Math.max(1, Math.min(v.janela, tetoJanela(l, dia))), dia, horas: Math.max(1, Math.min(v.horas, l.capacidade.horas)) }; }
const inicial = (l) => l.assinado || PARTIDA[l.id] || PADRAO;
export const partida = (l) => encaixar(inicial(l), l);
/** limites oferecidos a ele: 24, 50, 100 e 200, mais o que já está assinado ou aprovado para ele, se for outro número */
export const opcoes = (l) => [...new Set([...NIVEIS, inicial(l).dia])].filter((n) => n <= l.capacidade.dia).sort((a, b) => a - b);
/** troca o limite de 24 h de um só. Acima de 24, metade por janela (a mesma sugestão da proposta do D4); até 24, a quantidade de partida dele */
export const aoLimite = (l, v, n) => encaixar({ ...v, dia: n, janela: n > 24 ? n / 2 : inicial(l).dia <= 24 ? inicial(l).janela : (PARTIDA[l.id] || PADRAO).janela }, l);
export const faixa = (campo, v, l) => ({ min: 1, max: campo === "janela" ? tetoJanela(l, v.dia) : l.capacidade[campo] });
const dentro = (n, f) => Math.max(f.min, Math.min(f.max, n));
export const digitar = (campo, n, v, l) => ({ ...v, [campo]: dentro(Math.trunc(n) || 1, faixa(campo, v, l)) });
/** botões: de 1 em 1; acima de 24 por janela, de 10 em 10, em dezenas cheias */
export function passo(campo, sinal, v, l) { const f = faixa(campo, v, l), n = v[campo], g = campo === "janela" && f.max > 24 ? 10 : 1; return dentro(sinal > 0 ? (Math.floor(n / g) + 1) * g : (Math.ceil(n / g) - 1) * g, f); }

/** o que ainda impede assinar, na ordem da tela. Lista vazia = pode */
export function pendencias(e, ls, agora = Date.now()) {
  const f = [], ids = Object.keys(e.agentes);
  if (!ids.length) f.push("escolher ao menos um desenvolvedor");
  for (const id of ids) { const l = ls.find((x) => x.id === id), v = e.agentes[id];
    if (!l || l.impede) f.push(`tirar ${nome(id)} (${l?.trava || (l ? "sem cadastro completo na Central" : "desconhecido")})`);
    else if (["janela", "dia", "horas"].some((k) => !Number.isInteger(v[k]) || v[k] < 1 || v[k] > faixa(k, v, l).max)) f.push(`rever os limites do ${nome(id)}`); }
  if (e.projetos === undefined) f.push("dizer em quais projetos vale"); else if (e.projetos && !e.projetos.length) f.push("escolher ao menos um projeto");
  if (e.ate === undefined) f.push("preencher a data final"); else if (e.ate && !(new Date(e.ate) - agora > 3600e3 + 60e3)) f.push("escolher uma data final com mais de 1 hora de prazo");
  if (!f.length) try { montarTexto(e); } catch (x) { f.push(x.message); }
  return f;
}
/** a assinatura de capacidade que precisa vir antes desta delegação, ou null. O contrato do D4 tem um máximo geral (nivel) e um limite por agente (dia): o geral é o maior dos individuais
 *  e nunca desce por aqui, para não mexer em quem não foi escolhido. Reduzir um agente não precisa dela: basta a delegação. Cita só os escolhidos já cadastrados, e nunca reduz um limite que ainda cabe no nível */
export function planoCapacidade(e, ls, situacao) {
  const atual = nivelAtual(situacao), dias = Object.values(e.agentes).map((v) => v.dia), nivel = NIVEIS.find((n) => n >= Math.max(atual, ...dias)) ?? 200, t = teto(nivel), citados = Object.keys(e.agentes).map((id) => ls.find((l) => l.id === id)).filter((l) => l?.capacidade.lida);
  if (!citados.some((l) => e.agentes[l.id].dia > l.hoje.dia || e.agentes[l.id].janela > l.hoje.janela)) return null;
  return { nivel, agentes: Object.fromEntries(citados.map((l) => { const v = e.agentes[l.id], dia = Math.max(v.dia, Math.min(l.hoje.dia, t.dia)); return [l.id, { janela: Math.max(v.janela, Math.min(l.hoje.janela, t.janela, dia)), dia }]; })) };
}
export const textoCapacidade = (plano) => montarCapacidade(plano, { ordem_id: "" }).texto;
/** o que impede assinar a capacidade agora, além das pendências da delegação */
export function pendenciasCapacidade(plano, ls, agora = Date.now()) {
  const suas = ls.filter((l) => l.janela && !l.janela.delegada && new Date(l.janela.fim) > agora).map((l) => l.nome);
  return suas.length ? [`encerrar a janela que você mesmo assinou (${suas.join(", ")}): com ela aberta, a Central não muda a capacidade`] : [];
}
export const total24h = (e) => Object.values(e.agentes).reduce((s, v) => s + v.dia, 0);

const ATIVA = { acionada: "Chamado", recebida: "Recebeu", em_execucao: "Trabalhando" };
/** ordens abertas na Central. Pendente cujo prazo passou não é fila: a Central não a solta mais */
export function ordens(central, agora = Date.now()) {
  const r = { andamento: [], fila: [], impedidas: [], vencidas: 0 };
  for (const o of central?.ordens || []) { if (o.tipo === "controle") continue; const x = { codigo: o.codigo, id: o.para, nome: nome(o.para), tarefa: o.tarefa || "", texto: String(o.texto || "").replace(/^(\s*\[[^\]]*\])+\s*/, ""), desde: o.atualizada_em || o.criada_em };
    if (ATIVA[o.estado]) r.andamento.push({ ...x, estado: ATIVA[o.estado] }); else if (o.estado === "impedida") r.impedidas.push({ ...x, estado: "Impedida" }); else if (o.estado === "pendente") { if (o.expira_em && new Date(o.expira_em) <= agora) r.vencidas++; else r.fila.push({ ...x, estado: "Na fila" }); } }
  return r;
}
/** pode receber trabalho agora? É a situação do agente; a da janela é outra coisa (estadoJanela) */
export function disponibilidade(l, abertas) {
  const curso = abertas.andamento.filter((o) => o.id === l.id).length;
  if (l.trava) return { tom: "alerta", titulo: "Bloqueado" }; if (l.semCadastro) return { tom: "neutro", titulo: "Sem cadastro" };
  if (curso) return { tom: "espera", titulo: "Trabalhando" }; if (l.novaAssinatura) return { tom: "alerta", titulo: "Falta assinar" }; if (l.pausa) return { tom: "alerta", titulo: "Pausado" }; if (l.faltas.length) return { tom: "alerta", titulo: "Falta preparar" };
  if (!l.saldo) return { tom: "neutro", titulo: "Sem leitura do saldo" }; return l.saldo.livre ? { tom: "ok", titulo: "Disponível", livre: true } : { tom: "espera", titulo: "Sem saldo" };
}

/** situação da janela de um desenvolvedor, em uma frase. tom: ok | espera | alerta | neutro */
export function estadoJanela(l, { ligado, vigente }, agora = Date.now()) {
  if (l.janela && new Date(l.janela.fim) > agora) return { tom: "ok", titulo: `Aberta até ${hora(l.janela.fim, agora)}`, detalhe: `${l.janela.usados ?? 0} de ${l.janela.quantidade} acionamentos usados` + (l.janela.delegada ? "" : ". Assinada por você: a Joana não mexe nela"), usados: l.janela.usados ?? 0, quantidade: l.janela.quantidade, delegada: !!l.janela.delegada };
  if (vigente && l.novaAssinatura) return { tom: "alerta", titulo: "Não abre", detalhe: l.semCadastro ? "Perdeu o cadastro depois da autorização. Complete o cadastro e assine outra" : "O cadastro dele mudou depois da autorização. Só volta com nova assinatura sua" };
  if (!vigente || !l.assinado) return { tom: "neutro", titulo: "Fora da delegação", detalhe: "" };
  if (l.pausa) return { tom: "alerta", titulo: "Pausada", detalhe: `${maiuscula(l.pausa.motivo || "sem motivo registrado")}. Só volta quando você pedir à Joana para retomar` };
  if (l.trava) return { tom: "alerta", titulo: "Não abre", detalhe: l.trava };
  if (l.faltas.length) return { tom: "alerta", titulo: "Ainda não abre", detalhe: "Falta: " + l.faltas.map((f) => falta(f) + (f.quem ? `, com ${f.quem === "Renato" ? "você" : "o " + f.quem}` : "")).join("; ") };
  if (!ligado) return { tom: "neutro", titulo: "Fechada", detalhe: "Janelas delegadas desligadas na Central" };
  if (l.limites && l.limites.cabe === 0) return { tom: "espera", titulo: "Limite de 24 h usado", detalhe: l.limites.libera_em ? `Libera ${quandoLibera(l.limites.libera_em, agora)}` : "Espera o limite liberar" };
  if (l.trabalho) return { tom: "espera", titulo: "Vai abrir", detalhe: "Há trabalho esperando" };
  return { tom: "neutro", titulo: "Fechada", detalhe: "Abre quando houver trabalho" };
}
const EV = { delegada: "Delegação assinada", revogada: "Delegação revogada", delegacao_vencida: "Delegação venceu", aberta: "Janela aberta", renovada: "Janela renovada", encerrada: "Janela encerrada", pausada: "Janelas pausadas", retomada: "Janelas retomadas", recusada: "Janela não abriu", despachada: "Próxima ordem liberada", limites: "Limites ajustados", nativa_chamada: "Joana chamada", capacidade: "Capacidade mudou", prontidao: "Prontidão mudou" };
export const evento = (e, agora) => ({ quando: hora(e.em, agora), titulo: (EV[e.tipo] || e.tipo) + (e.agente ? " · " + nome(e.agente) : ""), detalhe: e.detalhe || "" });

const ERRO = { assinatura: "A Central não reconheceu a assinatura. Nada mudou.", assinatura_vencida: "A assinatura chegou fora do prazo. Confira a data e a hora deste aparelho e assine de novo.",
  assinatura_antiga: "Esta assinatura é anterior à última mudança registrada. Confira a hora deste aparelho e assine de novo.", encerrada: "Esta delegação já foi encerrada. Assine uma nova.", prazo: "A data final precisa ter mais de 1 hora de prazo.",
  janela_do_renato: "Há uma janela que você mesmo assinou aberta. Encerre essa janela, ou espere ela acabar, e assine a capacidade de novo. Nada mudou.", agente: "Um dos desenvolvedores ainda não tem cadastro completo na Central e não pode entrar. Nada mudou." };
export const mensagem = (r) => ERRO[r?.codigo] || (r?.status === 401 ? "Sua entrada venceu. Entre de novo pelo Painel de Homologação." : r?.status === 403 ? "Este login não pode decidir. Entre com o seu." : r?.status === 404 ? "A Central ainda não tem esta função instalada." : `A Central não aceitou: ${r?.erro || "resposta " + (r?.status ?? "vazia")}.`);
