// D8 · Demanda 20 · SOL20-BOTAO-01 — ORQUESTRADOR do 1º teste completo de desenvolvimento autônomo pelo Solutions.
//   1. Renato solicita   → solicitar()            (o pedido vira um registro com chave; repetido = o mesmo pedido)
//   2. Joana interpreta  → porta joana            (especificação verificável ou PERGUNTA ao Renato; nada é adivinhado)
//   3. Maestro distribui → porta maestro + central (quem recebe é decisão do Maestro; a Central emite a ordem, uma por chave)
//   4. Desenvolvedor executa → porta desenvolvedor (commit no ramo da própria ordem + linha ENTREGA)
//   5. Auditor verifica  → porta auditor           (independente; PARECER vinculado; CORRIGIR volta ao autor)
//   6. Solutions apresenta a prévia → porta previa (só do commit APROVADO pelo auditor; manifesto com sha256)
//   7. Renato decide     → decidir()               (só vale a decisão ligada à prévia, à ordem aprovada e ao commit, com prova da PTS)
// O orquestrador NÃO decide no lugar de ninguém: ele só leva o resultado de uma porta à seguinte, grava o estado a cada passo
// (retomada depois de queda) e usa uma trava (uma execução por vez). Cada evento do diário diz a ORIGEM: simulado × componente real.
import { readFileSync, writeFileSync, renameSync, existsSync, openSync, closeSync, unlinkSync, statSync, mkdirSync } from "node:fs";
import { join } from "node:path";
import { createHash } from "node:crypto";
import { validarPortas } from "./portas/contrato.mjs";
import { pontas as lerPontas } from "./portas/git-lab.mjs";
import { RENATO } from "./portas/equipe.mjs";

export const VERSAO = "D8-SOL20-FLUXO/1";
const RE_AUDITAR = /AUDITAR ENTREGA: repo=([\w.-]+\/[\w.-]+) ramo=(\S+) commit=([0-9a-f]{40}) execucao=(ORD-\S+)/;
const h = (s, n = 8) => createHash("sha256").update(String(s)).digest("hex").slice(0, n).toUpperCase();
const normal = (t) => String(t || "").toLowerCase().normalize("NFC").replace(/\s+/g, " ").replace(/[.!?\s]+$/, "").trim();
const espera = (ms) => new Promise((r) => setTimeout(r, ms));
export class Interrupcao extends Error {}

export function criarFluxo({ dir, portas, lab, relogio = () => new Date(), janela, interromperEm = null, maxTentativas = 3, maxPassos = 40 }) {
  mkdirSync(dir, { recursive: true });
  const origens = validarPortas(portas);
  const ARQ = join(dir, "fluxo.json"), TRAVA = join(dir, "fluxo.lock");
  const disp = janela || { "desenvolvedor-7": true, "desenvolvedor-8": true, "desenvolvedor-3": true, "desenvolvedor-5": true };
  let interrompido = false;
  const ponto = (nome) => { if (interromperEm === nome && !interrompido) { interrompido = true; throw new Interrupcao("INTERRUPÇÃO SIMULADA em " + nome); } };
  const ler = () => (existsSync(ARQ) ? JSON.parse(readFileSync(ARQ, "utf8")) : { versao: VERSAO, pedidos: [], maestro: null, enviadas: [], decisoes: [], previas: {}, avisos: {}, eventos: [], tentativas: {}, repetidos: { pedidos: 0, decisoes: 0 } });
  const salvar = (s) => { writeFileSync(ARQ + ".tmp", JSON.stringify(s, null, 1)); renameSync(ARQ + ".tmp", ARQ); };
  const evento = (s, etapa, tipo, porta, texto, dados = {}) => s.eventos.push({ n: s.eventos.length + 1, em: relogio().toISOString(), etapa, tipo,
    origem: porta ? origens[porta].origem : "orquestrador", componente: porta ? origens[porta].componente : "fluxo D8", texto, ...(Object.keys(dados).length ? { dados } : {}) });
  const avisar = (s, para, chave, texto, etapa) => { if (s.avisos[chave]) return false; s.avisos[chave] = { para, texto, em: relogio().toISOString() }; evento(s, etapa, "aviso", null, `aviso a ${para}: ${texto}`); return true; };

  async function comTrava(fn, { esperarMs = 0 } = {}) {
    const fim = Date.now() + esperarMs;
    for (;;) {
      try { closeSync(openSync(TRAVA, "wx")); break; }
      catch (e) {
        if (e.code !== "EEXIST") throw e;
        try { if (Date.now() - statSync(TRAVA).mtimeMs > 120e3) { unlinkSync(TRAVA); continue; } } catch { continue; }   // trava velha (processo morto): solta
        if (Date.now() > fim) return { ocupado: true };
        await espera(50);
      }
    }
    try { return await fn(); } finally { try { unlinkSync(TRAVA); } catch {} }
  }

  // ---------- etapa 1: Renato solicita ----------
  function solicitar({ texto, chave, por = RENATO }) {
    return comTrava(async () => {
      const s = ler(), agora = relogio();
      const ja = s.pedidos.find((p) => (chave && p.chave === chave) || (p.por === por && normal(p.texto) === normal(texto) && p.situacao !== "encerrado" && agora - Date.parse(p.em) < 10 * 60e3));
      if (ja) { s.repetidos.pedidos++; evento(s, 1, "pedido_repetido", null, `pedido repetido reconhecido como ${ja.codigo}: nada novo foi criado`); salvar(s); return { pedido: ja, novo: false }; }
      const codigo = "PED-" + agora.toISOString().slice(0, 10).replace(/-/g, "") + "-" + h(chave || por + "|" + normal(texto) + "|" + agora.toISOString());
      const p = { codigo, chave: chave || codigo, texto, por, em: agora.toISOString(), situacao: "recebido", esclarecimentos: [], perguntas: [] };
      s.pedidos.push(p); evento(s, 1, "pedido", null, `${por} solicitou (${codigo}): ${texto}`); salvar(s); return { pedido: p, novo: true };
    }, { esperarMs: 10000 });
  }
  /** resposta do Renato a uma pergunta da Joana */
  function responder({ pedido, texto }) {
    return comTrava(async () => {
      const s = ler(), p = s.pedidos.find((x) => x.codigo === pedido); if (!p) throw new Error("pedido desconhecido");
      if (p.esclarecimentos.includes(texto)) return { repetido: true };
      p.esclarecimentos.push(texto); if (p.situacao === "aguardando_esclarecimento") p.situacao = "recebido";
      evento(s, 1, "esclarecimento", null, `Renato respondeu (${p.codigo}): ${texto}`); salvar(s); return { ok: true };
    }, { esperarMs: 10000 });
  }
  /** mensagem livre do Renato na conversa: "APROVO" escrito NÃO é decisão (só a decisão ligada à prévia vale) */
  function mensagem({ texto }) {
    return comTrava(async () => {
      const s = ler();
      if (/^\s*aprov[oa]\b/i.test(texto)) {
        evento(s, 7, "aprovo_texto_ignorado", null, `"${texto}" escrito na conversa não encerra nada: a decisão vale só pela prévia (ordem + commit + prévia)`);
        avisar(s, "renato", "aprovo-texto|" + s.eventos.length, "Para aprovar, use o botão Aprovar da prévia: o texto APROVO sozinho não fica vinculado à ordem e ao commit.", 7);
        salvar(s); return { decisao: false };
      }
      evento(s, 1, "mensagem", null, `Renato: ${texto}`); salvar(s); return { decisao: false };
    }, { esperarMs: 10000 });
  }

  // ---------- etapa 7: Renato decide (pela prévia) ----------
  function decidir({ demanda, resultado, previa_sha256, por = RENATO, motivo = "" }) {
    return comTrava(async () => {
      const s = ler(), agora = relogio(), est = s.maestro ? JSON.parse(s.maestro).estado : null;
      const dm = est?.demandas.find((d) => d.id === demanda), pv = s.previas[demanda];
      const recusa = (m) => { evento(s, 7, "decisao_recusada", null, `decisão recusada (${demanda}): ${m}`); salvar(s); return { ok: false, motivo: m }; };
      if (!["aprovar", "rejeitar"].includes(resultado)) return recusa("resultado deve ser aprovar ou rejeitar");
      if (por !== RENATO) return recusa(`só o Renato decide (veio de ${por})`);
      if (!dm || !dm.aprovacao) return recusa("não há aprovação do auditor para esta demanda");
      if (!pv || pv.commit !== dm.aprovacao.commit) return recusa("a prévia do commit aprovado ainda não foi apresentada");
      if (previa_sha256 !== pv.manifesto_sha256) return recusa("a decisão cita outra prévia (sha256 diferente da apresentada)");
      const ja = s.decisoes.find((d) => d.demanda === demanda && d.previa_sha256 === previa_sha256 && d.resultado === resultado);
      if (ja) { s.repetidos.decisoes++; evento(s, 7, "decisao_repetida", null, `decisão repetida (${demanda}, ${resultado}): já registrada, nada novo`); salvar(s); return { ok: true, repetida: true, decisao: ja }; }
      const { linha } = portas.decisao.registrar({ tarefa: dm.tarefa, resultado, por, previa_sha256, motivo_texto: motivo, agora });
      ponto("apos_decisao_pts");
      const d = { demanda, referencia: dm.aprovacao.ordem, commit: dm.aprovacao.commit, resultado, por: "renato", em: linha.decidido_em, previa_sha256, prova: { tipo: "pts_decisao", id: linha.id } };
      s.decisoes.push(d); evento(s, 7, "decisao", "decisao", `Renato decidiu ${resultado} pela prévia ${previa_sha256.slice(0, 12)} (ordem ${d.referencia}, commit ${d.commit.slice(0, 7)}, PTS ${linha.id})`);
      salvar(s); return { ok: true, decisao: d };
    }, { esperarMs: 10000 });
  }

  // ---------- etapas 2–6: um passo do ciclo ----------
  async function passo() {
    let s = ler(), agora = relogio(), mexeu = false;
    // 2. Joana interpreta
    for (const p of s.pedidos.filter((x) => x.situacao === "recebido")) {
      let r;
      try { r = await portas.joana.interpretar(p.texto, { esclarecimentos: p.esclarecimentos }); }
      catch (e) {
        const n = (s.tentativas[p.codigo] = (s.tentativas[p.codigo] || 0) + 1);
        if (!e.transitoria || n >= maxTentativas) { evento(s, 2, "falha", "joana", `${e.message}: o pedido continua guardado; a Joana é avisada`); avisar(s, "joana", "falha-interpretar|" + p.codigo, `Não consegui interpretar ${p.codigo} agora (${e.message}). O pedido continua guardado.`, 2); }
        else { evento(s, 2, "falha_transitoria", "joana", `${e.message} (tentativa ${n} de ${maxTentativas}): o pedido continua guardado e será reinterpretado`); mexeu = true; }
        salvar(s); continue;
      }
      ponto("apos_interpretar");
      if (!r.ok) { p.situacao = "aguardando_esclarecimento"; p.perguntas.push(r.pergunta); evento(s, 2, "pergunta", "joana", `Joana perguntou (${p.codigo}): ${r.pergunta}`); avisar(s, "renato", `pergunta|${p.codigo}|${p.perguntas.length}`, r.pergunta, 2); }
      else {
        const e = r.especificacao; p.especificacao = e; p.situacao = "interpretado";
        p.demanda = { id: "DM-" + p.codigo, titulo: e.titulo, area: e.area, tipo: "executar", prioridade: 3, criada_em: agora.toISOString(), tarefa: "TSK-" + p.codigo.slice(4, 12) + "-" + h(p.codigo, 6), finalidade: "execucao" };
        evento(s, 2, "interpretado", "joana", `Joana interpretou ${p.codigo}: ${e.titulo}`, { especificacao: e });
        avisar(s, "renato", "entendi|" + p.codigo, `Entendi: ${e.titulo}. Vou passar ao Maestro.`, 2);
      }
      salvar(s); mexeu = true;
    }
    // 3. Maestro: rodada (demandas novas, conclusões da Central, decisões do Renato com prova)
    const painel = portas.central.painel(), pt = lerPontas(lab);
    const novas = s.pedidos.filter((p) => p.demanda && !s.enviadas.includes(p.demanda.id)).map((p) => p.demanda);
    const tarefas = new Set(s.pedidos.filter((p) => p.demanda).map((p) => p.demanda.tarefa));
    const conclusoes = painel.ordens.filter((o) => o.estado === "concluida" && tarefas.has(o.tarefa)).map((o) => { const c = o.atividade.filter((a) => a.fase === "conclusao").pop();
      return { ordem: o.codigo, para: o.para, tarefa: o.tarefa, finalidade: (o.texto.match(/^\[finalidade: ([^\]]+)\]/) || [])[1], detalhe: c.detalhe, em: c.em }; });
    const antes = JSON.stringify((s.maestro ? JSON.parse(s.maestro).estado.demandas : []).map((d) => [d.id, d.situacao]));
    const r = portas.maestro.rodada({ estadoTexto: s.maestro, demandas: novas, painel, conclusoes, decisoes: s.decisoes, linhasPTS: portas.decisao.linhas(), janela: disp,
      janelaCentral: { inicio: new Date(agora - 3600e3).toISOString(), fim: new Date(+agora + 4 * 3600e3).toISOString() }, pontas: pt, agora });
    ponto("apos_rodada");
    s.maestro = r.estadoTexto; s.enviadas.push(...novas.map((d) => d.id));
    const depois = JSON.stringify(r.demandas.map((d) => [d.id, d.situacao]));
    if (antes !== depois) { mexeu = true; evento(s, 3, "rodada", "maestro", "Maestro: " + r.demandas.map((d) => `${d.id} ${d.situacao}`).join("; "), { andamento: r.andamento }); }
    for (const i of r.impedimentos) {   // impedimento de demanda vira aviso à Joana; o resto (ex.: dev fora do Registro do laboratório) é só informativo
      if (i.demanda) { if (avisar(s, "joana", `imp|${i.demanda}|${i.tipo}|${i.motivo}`, `Maestro: ${i.demanda} — ${i.motivo}`, 3)) mexeu = true; }
      else if (!s.avisos[`info|${i.tipo}|${i.quem}`]) { s.avisos[`info|${i.tipo}|${i.quem}`] = { para: "registro", texto: `${i.quem}: ${i.motivo}`, em: agora.toISOString() }; evento(s, 3, "informativo", "maestro", `${i.quem}: ${i.motivo}`); }
    }
    for (const d of r.demandas.filter((x) => x.situacao === "em_decisao")) if (avisar(s, "joana", `dec|${d.id}|${d.motivo}`, `Em decisão: ${d.id} — ${d.motivo}`, 3)) mexeu = true;
    salvar(s);
    // 3b. a Central emite a ordem proposta pelo Maestro (uma por chave)
    for (const sg of r.sugestoes) {
      const dm = r.demandas.find((d) => d.id === sg.demanda), origem = dm.origem ? r.demandas.find((d) => d.id === dm.origem) : dm;
      let texto = sg.ordem_proposta.texto;
      if (dm.tipo === "auditar") texto += `\nAUDITAR ENTREGA: repo=${dm.entrega.repo} ramo=${dm.entrega.ramo} commit=${dm.entrega.commit} execucao=${origem.entregas.at(-1).ordem}`;
      const { ordem, nova } = portas.central.emitir(sg.ordem_proposta, { texto, agora });
      ponto("apos_emitir");
      evento(s, dm.tipo === "auditar" ? 5 : 3, nova ? "ordem" : "ordem_repetida", "central", `${nova ? "ordem emitida" : "ordem já existia (não duplicou)"}: ${ordem.codigo} para ${sg.apelido} — ${dm.titulo}`, { motivo: sg.motivo });
      salvar(s); if (nova) mexeu = true;
    }
    // 4–5. executor e auditor trabalham as ordens vivas
    for (const o of portas.central.painel().ordens.filter((x) => ["pendente", "recebida", "em_execucao"].includes(x.estado))) {
      const ped = s.pedidos.find((p) => p.demanda?.tarefa === o.tarefa); if (!ped) continue;
      const porta = o.tipo === "auditar" ? "auditor" : "desenvolvedor", etapa = o.tipo === "auditar" ? 5 : 4;
      if (o.estado === "pendente") portas.central.fase(o.codigo, "recebida", { agora: relogio() });
      if (o.estado !== "em_execucao") portas.central.fase(o.codigo, "em_execucao", { agora: relogio() });
      let res;
      try {
        if (porta === "desenvolvedor") res = await portas.desenvolvedor.executar({ agente: o.para, ordem: o, especificacao: ped.especificacao, base: lab.base });
        else { const m = o.texto.match(RE_AUDITAR); res = await portas.auditor.auditar({ agente: o.para, ordem: o, entrega: { repo: m[1], ramo: m[2], commit: m[3] }, base: lab.base, especificacao: ped.especificacao, pontas: lerPontas(lab) }); }
      } catch (e) {
        const n = (s.tentativas[o.codigo] = (s.tentativas[o.codigo] || 0) + 1);
        if (!e.transitoria || n >= maxTentativas) {   // falha definitiva (ou repetida): ordem impedida, nada é entregue, a Joana decide
          portas.central.fase(o.codigo, "impedida", { detalhe: e.message, agora: relogio() }); evento(s, etapa, "impedida", porta, `${o.codigo} impedida ${e.transitoria ? `após ${n} tentativas` : "(falha definitiva)"}: ${e.message}`); avisar(s, "joana", "impedida|" + o.codigo, `Ordem ${o.codigo} impedida: ${e.message}`, etapa); }
        else evento(s, etapa, "falha_transitoria", porta, `${e.message} — ${o.codigo} continua em execução e será retomada (tentativa ${n} de ${maxTentativas})`);
        salvar(s); mexeu = true; continue;
      }
      ponto(porta === "auditor" ? "apos_auditor" : "apos_dev");
      portas.central.fase(o.codigo, "conclusao", { detalhe: res.detalhe, agora: relogio() });
      evento(s, etapa, porta === "auditor" ? "parecer" : "entrega", porta, porta === "auditor" ? `parecer ${res.veredito} em ${o.codigo}` : `${o.para} entregou ${res.commit.slice(0, 7)} em ${res.ramo}${res.retomada ? " (retomada: commit já existia, nada novo)" : ""}`,
        porta === "auditor" ? { achados: res.achados, medidas: res.medidas } : { commit: res.commit, ramo: res.ramo });
      salvar(s); mexeu = true;
    }
    // 6. prévia do commit aprovado pelo auditor
    s = ler();
    for (const d of (s.maestro ? JSON.parse(s.maestro).estado.demandas : []).filter((x) => !x.origem && x.situacao === "aprovada_pelo_auditor")) {
      if (s.previas[d.id]?.commit === d.aprovacao.commit) continue;
      const ped = s.pedidos.find((p) => p.demanda?.id === d.id);
      let pv;
      try { pv = await portas.previa.gerar({ demanda: d.id, aprovacao: d.aprovacao, base: lab.base, repo: d.entregas.at(-1).repo, especificacao: ped.especificacao }); }
      catch (e) {
        const n = (s.tentativas["previa|" + d.id] = (s.tentativas["previa|" + d.id] || 0) + 1);
        evento(s, 6, "falha_transitoria", "previa", `${e.message} (tentativa ${n}): nada é apresentado ao Renato até a prévia sair`);
        if (!e.transitoria || n >= maxTentativas) avisar(s, "joana", "previa-falhou|" + d.id + "|" + n, `A prévia de ${d.id} não saiu (${e.message}); o Renato ainda não foi chamado a decidir.`, 6); else mexeu = true;
        salvar(s); continue;
      }
      ponto("apos_previa");
      s.previas[d.id] = { commit: d.aprovacao.commit, ordem: d.aprovacao.ordem, manifesto_sha256: pv.manifesto_sha256, dir: pv.dir, medidas: pv.manifesto.medidas };
      evento(s, 6, "previa", "previa", `prévia de ${d.id} pronta: ${pv.manifesto.medidas.antes.cor} ${pv.manifesto.medidas.antes.altura} → ${pv.manifesto.medidas.depois.cor} ${pv.manifesto.medidas.depois.altura} (manifesto ${pv.manifesto_sha256.slice(0, 12)})`);
      avisar(s, "renato", "previa|" + d.id + "|" + d.aprovacao.commit, `Pronto para a sua decisão: ${d.titulo}. Prévia do commit ${d.aprovacao.commit.slice(0, 7)} aprovado pelo auditor (${d.aprovacao.ordem}).`, 6);
      salvar(s); mexeu = true;
    }
    // 7. encerramento (só pelo Maestro, depois da decisão com prova)
    for (const d of (s.maestro ? JSON.parse(s.maestro).estado.demandas : []).filter((x) => !x.origem && x.situacao === "encerrada")) {
      const p = s.pedidos.find((x) => x.demanda?.id === d.id);
      if (p && p.situacao !== "encerrado") { p.situacao = "encerrado"; evento(s, 7, "encerrado", "maestro", `${d.id} encerrada: aprovada pelo auditor e pelo Renato`); avisar(s, "renato", "fim|" + d.id, `Concluído: ${d.titulo}. Nada foi publicado: o merge e a publicação continuam com o Renato.`, 7); salvar(s); mexeu = true; }
    }
    return mexeu;
  }
  /** roda passos até nada mudar (ou maxPassos); devolve o resumo; uma execução por vez (trava) */
  const ciclo = ({ esperarMs = 0 } = {}) => comTrava(async () => { let n = 0; while (n < maxPassos && (await passo())) n++; return { passos: n, ...situacao() }; }, { esperarMs });
  function situacao() {
    const s = ler(), est = s.maestro ? JSON.parse(s.maestro).estado : { demandas: [] }, c = portas.central.painel();
    return { pedidos: s.pedidos.map((p) => ({ codigo: p.codigo, situacao: p.situacao, demanda: p.demanda?.id })), demandas: est.demandas.map((d) => ({ id: d.id, situacao: d.situacao, motivo: d.motivo })),
      ordens: c.ordens.map((o) => ({ codigo: o.codigo, para: o.para, tarefa: o.tarefa, tipo: o.tipo, estado: o.estado, finalidade: (o.texto.match(/^\[finalidade: ([^\]]+)\]/) || [])[1] })),
      previas: s.previas, decisoes: s.decisoes, avisos: s.avisos, repetidos: s.repetidos, eventos: s.eventos };
  }
  return { solicitar, responder, mensagem, decidir, ciclo, situacao, origens, arquivo: ARQ };
}
