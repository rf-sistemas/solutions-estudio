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
import { readFileSync, writeFileSync, renameSync, existsSync, openSync, closeSync, unlinkSync, statSync, mkdirSync, utimesSync, writeSync } from "node:fs";
import { hostname } from "node:os";
import { randomUUID } from "node:crypto";
import { execFileSync } from "node:child_process";
import { join } from "node:path";
import { createHash } from "node:crypto";
import { validarPortas } from "./portas/contrato.mjs";
import { pontas as lerPontas } from "./portas/git-lab.mjs";
import { RENATO } from "./portas/equipe.mjs";
import { telaDoCommit } from "./adaptador-previa/adaptador-maestro.mjs";
import { mergeSimulado, implantarSite, conferirSite } from "./portas/publicacao-lab.mjs";

export const VERSAO = "D8-SOL20-FLUXO/3";   // /3: publicação em passos (início, junção simulada, comprovação pela Central do D4, site do laboratório)
// /2:   // /2: decisão pelo DECISAO-MAESTRO/1 do D4 e correções CA-1, CA-3, CA-4, CA-6..CA-10 (parecer D3 9b43b2c)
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
  const NOVO = () => ({ versao: VERSAO, pedidos: [], maestro: null, enviadas: [], decisoes: [], previas: {}, avisos: {}, eventos: [], tentativas: {}, repetidos: { pedidos: 0, decisoes: 0 }, conflitos: [], cliques: {}, publicacoes: [] });
  const ler = () => (existsSync(ARQ) ? { ...NOVO(), ...JSON.parse(readFileSync(ARQ, "utf8")) } : NOVO());
  const D4 = typeof portas.decisao.apresentar === "function";   // decisão pela rota DECISAO-MAESTRO/1 do D4 (senão: a porta simulada do piloto)
  const salvar = (s) => { writeFileSync(ARQ + ".tmp", JSON.stringify(s, null, 1)); renameSync(ARQ + ".tmp", ARQ); };
  const evento = (s, etapa, tipo, porta, texto, dados = {}) => s.eventos.push({ n: s.eventos.length + 1, em: relogio().toISOString(), etapa, tipo,
    origem: porta ? origens[porta].origem : "orquestrador", componente: porta ? origens[porta].componente : "fluxo D8", texto, ...(Object.keys(dados).length ? { dados } : {}) });
  const avisar = (s, para, chave, texto, etapa) => { if (s.avisos[chave]) return false; s.avisos[chave] = { para, texto, em: relogio().toISOString() }; evento(s, etapa, "aviso", null, `aviso a ${para}: ${texto}`); return true; };

  // CA-6: a trava diz de quem é (pid, máquina, ficha) e é renovada a cada 20 s enquanto o processo vive. Só é solta à força se o dono
  // MORREU (mesma máquina: pid inexistente) ou, de outra máquina, se ficou 2 min sem renovar. Ciclo demorado de processo vivo não perde a trava.
  const vivo = (pid) => { try { process.kill(pid, 0); return true; } catch (e) { return e.code === "EPERM"; } };
  const morta = () => { let d = null; try { d = JSON.parse(readFileSync(TRAVA, "utf8")); } catch {}
    const idade = Date.now() - statSync(TRAVA).mtimeMs;
    if (!d?.pid) return idade > 120e3; return d.host === hostname() ? !vivo(d.pid) : idade > 120e3; };
  async function comTrava(fn, { esperarMs = 0 } = {}) {
    const fim = Date.now() + esperarMs, ficha = randomUUID();
    for (;;) {
      try { const fd = openSync(TRAVA, "wx"); writeSync(fd, JSON.stringify({ pid: process.pid, host: hostname(), ficha, desde: new Date().toISOString() })); closeSync(fd); break; }
      catch (e) {
        if (e.code !== "EEXIST") throw e;
        try { if (morta()) { unlinkSync(TRAVA); continue; } } catch { continue; }
        if (Date.now() > fim) return { ocupado: true };
        await espera(50);
      }
    }
    const minha = () => { try { return JSON.parse(readFileSync(TRAVA, "utf8")).ficha === ficha; } catch { return false; } };
    const renovar = setInterval(() => { try { if (minha()) utimesSync(TRAVA, new Date(), new Date()); } catch {} }, 20e3); renovar.unref?.();
    try { return await fn(); } finally { clearInterval(renovar); try { if (minha()) unlinkSync(TRAVA); } catch {} }
  }

  // ---------- etapa 1: Renato solicita ----------
  function solicitar({ texto, chave, por = RENATO, confirmarNovo = false }) {
    return comTrava(async () => {
      const s = ler(), agora = relogio();
      // CA-9: a mesma identificação com OUTRO texto não é repetição: é conflito. O texto novo fica guardado e a Joana é avisada.
      const mesmaChave = chave && s.pedidos.find((p) => p.chave === chave);
      if (mesmaChave && normal(mesmaChave.texto) !== normal(texto)) {
        const c = { chave, pedido: mesmaChave.codigo, texto, por, em: agora.toISOString() }; s.conflitos.push(c);
        evento(s, 1, "mensagem_conflitante", null, `mensagem com a identificação de ${mesmaChave.codigo} e texto diferente: o conteúdo novo foi guardado (conflito ${s.conflitos.length}), nada foi criado nem descartado`);
        avisar(s, "joana", "conflito|" + chave + "|" + s.conflitos.length, `Mensagem do Renato com a mesma identificação de ${mesmaChave.codigo}, mas com texto diferente: "${texto}". Nada foi criado; confirme com ele se é um pedido novo.`, 1);
        salvar(s); return { pedido: mesmaChave, novo: false, conflito: true };
      }
      // repetição: mesma identificação, ou o mesmo texto da mesma pessoa em até 10 min com o pedido aberto (toque repetido)
      const aberto = (p) => p.por === por && normal(p.texto) === normal(texto) && p.situacao !== "encerrado";
      const ja = mesmaChave || s.pedidos.find((p) => aberto(p) && agora - Date.parse(p.em) < 10 * 60e3);
      if (ja) { s.repetidos.pedidos++; evento(s, 1, "pedido_repetido", null, `pedido repetido reconhecido como ${ja.codigo}: nada novo foi criado`); salvar(s); return { pedido: ja, novo: false }; }
      // CA-8: o mesmo pedido, com outra identificação, depois de 10 min e com o primeiro ainda aberto: pergunta antes de abrir outro
      const igual = !confirmarNovo && s.pedidos.find(aberto);
      if (igual) {
        evento(s, 1, "pedido_igual_aberto", null, `pedido igual a ${igual.codigo} (ainda aberto) com outra identificação: nada foi criado; o Renato confirma se é outro`);
        avisar(s, "renato", "igual|" + igual.codigo + "|" + (chave || normal(texto)), `Você já pediu isso em ${igual.codigo}, que ainda está aberto. É um pedido novo? Se for, confirme e eu abro outro.`, 1);
        salvar(s); return { pedido: igual, novo: false, pergunta: true };
      }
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
  const vigentes = (s, dm) => s.decisoes.filter((d) => d.demanda === dm && !d.invalidada && !d.substituida);
  const sha256 = (b) => createHash("sha256").update(b).digest("hex");
  /** CA-1, CA-3 e CA-4 do lado do D8: antes de qualquer decisão (e de publicar), RELÊ tudo pelo código da demanda; nada vem da tela */
  function conferirTudo(s, dm, pv) {
    const ult = dm.entregas?.at(-1), pt = lerPontas(lab);
    if (!ult || ult.commit !== dm.aprovacao.commit) return "a versão aprovada pelo auditor não é a última entrega da demanda";
    if (pt[ult.repo]?.[ult.ramo] !== dm.aprovacao.commit) return `o código mudou depois da auditoria: o ramo ${ult.ramo} está em ${String(pt[ult.repo]?.[ult.ramo]).slice(0, 7)}, a prévia é de ${dm.aprovacao.commit.slice(0, 7)}`;
    if (!pv || pv.commit !== dm.aprovacao.commit) return "a prévia do commit aprovado ainda não foi apresentada";
    // prévia guardada: o manifesto e cada arquivo têm de ser os que foram apresentados
    try { const m = readFileSync(join(pv.dir, "manifesto.json")); if (sha256(m) !== pv.manifesto_sha256) return "a prévia guardada foi alterada (manifesto)";
      for (const [n, x] of Object.entries(JSON.parse(m).arquivos)) if (sha256(readFileSync(join(pv.dir, n))) !== x) return `a prévia guardada foi alterada (${n})`; }
    catch { return "a prévia guardada não pôde ser relida"; }
    // parecer: a conclusão registrada da ordem de auditoria e o arquivo do parecer, relidos agora
    const au = portas.central.painel().ordens.find((o) => o.codigo === dm.aprovacao.ordem), c = au?.atividade.filter((a) => a.fase === "conclusao").pop()?.detalhe || "";
    const m = c.match(/PARECER: (APROVADO|CORRIGIR) ordem=(\S+) commit=([0-9a-f]{40}) parecer=([\w.-]+\/[\w.-]+)@([0-9a-f]{40})\/(\S+) sha256=([0-9a-f]{64})/);
    if (!m || m[1] !== "APROVADO" || m[2] !== dm.aprovacao.ordem || m[3] !== dm.aprovacao.commit) return "o parecer registrado da auditoria não é mais APROVADO deste commit";
    try { if (sha256(execFileSync("git", ["--git-dir", lab.bare(m[4]), "show", `${m[5]}:${m[6]}`], { stdio: ["ignore", "pipe", "ignore"] })) !== m[7]) return "o arquivo do parecer não confere com o sha256 registrado"; }
    catch { return "o arquivo do parecer não existe mais"; }
    return null;
  }
  const RES = { aprovar: "aprovar", rejeitar: "rejeitar", pedir_ajuste: "pedir_ajuste", autorizar_publicacao: "autorizar_publicacao" };
  /** pede à Central do D4 a prévia vigente (selo de 10 min, um uso); confere que é a MESMA tela que o D8 gera do commit (bytes exatos) */
  function apresentar(demanda) {
    return comTrava(async () => {
      const s = ler(), est = s.maestro ? JSON.parse(s.maestro).estado : null, dm = est?.demandas.find((d) => d.id === demanda), pv = s.previas[demanda];
      const recusa = (m, st = 409) => { evento(s, 7, "apresentacao_recusada", null, `prévia não apresentada (${demanda}): ${m}`); salvar(s); return { ok: false, motivo: m, st }; };
      if (!dm?.aprovacao) return recusa("não há aprovação do auditor para esta demanda");
      const m = conferirTudo(s, dm, pv); if (m) return recusa(m);
      if (!D4) return { ok: true, previa: { id: pv.manifesto_sha256, commit: pv.commit } };
      const r = await portas.decisao.apresentar({ tarefa: dm.tarefa, demanda, painel: portas.central.painel() });
      if (r.st !== 201) return recusa(`Central do D4 (${r.st}): ${r.erro}`, r.st);
      if (r.conteudo.commit !== pv.commit || r.conteudo.demanda !== demanda) return recusa("a Central apresentou outra versão ou outra demanda");
      const minha = telaDoCommit(lab, pv.commit); if (sha256(minha) !== r.conteudo.previa.sha256) return recusa("a tela que o D8 gera do commit não é a que a Central apresentou");
      pv.apresentacao = { id: r.apresentacao, decisao: r.decisao, finalidade: r.finalidade, conteudo_sha256: r.conteudo_sha256, vence_em: r.conteudo.vence_em, commit: r.conteudo.commit };
      pv.apresentacoes = { ...(pv.apresentacoes || {}), [r.apresentacao]: pv.apresentacao };   // cada selo vale 10 min e um uso (quem confere é a Central)
      evento(s, 7, "apresentacao", "decisao", `Central do D4 apresentou ${demanda} para ${r.finalidade === "publicacao" ? "AUTORIZAÇÃO de publicação" : "aprovação"} (decisão ${r.decisao}, selo ${r.apresentacao.slice(0, 12)}…, commit ${r.conteudo.commit.slice(0, 7)}, tela ${r.conteudo.previa.sha256.slice(0, 12)})`);
      salvar(s); return { ok: true, previa: { id: r.conteudo_sha256, commit: r.conteudo.commit, manifesto: pv.manifesto_sha256, apresentacao: r } };
    }, { esperarMs: 10000 });
  }
  /**
   * decisão do Renato. Com a porta do D4: tipo aprovar | rejeitar | pedir_ajuste | autorizar_publicacao, citando a prévia que a Central
   * apresentou (previa.apresentacao) ou o envio já montado pela tela (corpo); chave = uma por clique. Sem o D4: a porta simulada do piloto.
   */
  function decidir({ demanda, resultado, tipo, previa, previa_sha256, por = RENATO, motivo = "", texto = motivo, valores, chave, corpo }) {
    return comTrava(async () => {
      let s = ler(); const agora = relogio(), est = s.maestro ? JSON.parse(s.maestro).estado : null;
      const dm = est?.demandas.find((d) => d.id === demanda), pv = s.previas[demanda], t = RES[tipo || resultado];
      const recusa = (m, st = 409, erro = m) => { evento(s, 7, "decisao_recusada", null, `decisão recusada (${demanda}): ${m}`); salvar(s); return { ok: false, motivo: m, st, erro }; };
      if (!t || (!D4 && !["aprovar", "rejeitar"].includes(t))) return recusa(D4 ? "tipo deve ser aprovar, rejeitar, pedir_ajuste ou autorizar_publicacao" : "resultado deve ser aprovar ou rejeitar");
      if (por !== RENATO) return recusa(`só o Renato decide (veio de ${por})`);
      if (!dm || !dm.aprovacao) return recusa("não há aprovação do auditor para esta demanda");
      if (!pv || pv.commit !== dm.aprovacao.commit) return recusa("a prévia do commit aprovado ainda não foi apresentada");
      const id = D4 ? (corpo?.conteudo_sha256 ?? previa?.apresentacao?.conteudo_sha256) : (previa_sha256 ?? previa?.id);
      if (!D4 && id !== pv.manifesto_sha256) return recusa("a decisão cita outra prévia (sha256 diferente da apresentada)");
      if (D4 && previa?.id !== undefined && previa.id !== previa?.apresentacao?.conteudo_sha256) return recusa("a decisão cita outra prévia (o sha256 não é o do conteúdo apresentado)");
      const apr = D4 ? pv.apresentacoes?.[corpo ? corpo.apresentacao : previa?.apresentacao?.apresentacao] : null;
      if (D4 && (!id || !apr || apr.commit !== pv.commit || apr.conteudo_sha256 !== id)) return recusa("a decisão não cita uma prévia que a Central apresentou para esta versão");
      const ch = chave ?? corpo?.chave ?? `${t}|${id}`;
      // repetição do MESMO clique (queda, reenvio): a mesma decisão, nada novo
      const mesma = s.decisoes.find((d) => d.demanda === demanda && d.chave === ch && d.tipo === t);
      if (mesma) { s.repetidos.decisoes++; evento(s, 7, "decisao_repetida", null, `decisão repetida (${demanda}, ${t}): já registrada, nada novo`); salvar(s); return { ok: true, repetida: true, decisao: mesma }; }
      if (s.cliques[ch] && (s.cliques[ch].tipo !== t || s.cliques[ch].demanda !== demanda)) return recusa(`este clique já foi usado para ${s.cliques[ch].tipo} (${s.cliques[ch].demanda}): cada decisão tem o seu`);
      const vale = vigentes(s, demanda), aprovada = vale.find((d) => d.tipo === "aprovar" && d.commit === dm.aprovacao.commit);
      if (t === "autorizar_publicacao") {
        if (!aprovada) return recusa("autorizar a publicação exige a aprovação visual vigente desta versão");
        if (D4 && apr.finalidade !== "publicacao") return recusa("a autorização precisa de uma apresentação própria (outra assinatura), não a da aprovação");
        if (vale.some((d) => d.tipo === "autorizar_publicacao" && d.commit === dm.aprovacao.commit)) return recusa("a publicação desta versão já foi autorizada");
      } else {
        // CA-10: uma decisão por versão; a contrária depois não fica valendo junto (para mudar, nova versão)
        const ja = vale.find((d) => ["aprovar", "rejeitar", "pedir_ajuste"].includes(d.tipo) && d.commit === dm.aprovacao.commit);
        if (ja && ja.tipo !== t) return recusa(`já existe decisão (${ja.tipo}) para esta versão; outra decisão só sobre uma versão nova`);
        if (ja) { s.repetidos.decisoes++; evento(s, 7, "decisao_repetida", null, `decisão repetida (${demanda}, ${t}): já registrada, nada novo`); salvar(s); return { ok: true, repetida: true, decisao: ja }; }
      }
      const m = conferirTudo(s, dm, pv); if (m) return recusa(m);
      let prova, em = agora.toISOString(), res = t, resposta = null;
      if (D4) {
        const r = await portas.decisao.decidir({ apresentacao: previa?.apresentacao, tipo: t, chave: ch, texto, valores, corpo });
        if (r.st !== 201 && r.st !== 200) return recusa(`Central do D4 (${r.st}): ${r.erro}`, r.st, r.erro);
        prova = { tipo: "pts_decisao", id: r.decisao }; res = r.resultado; resposta = r;
      } else { const { linha } = portas.decisao.registrar({ tarefa: dm.tarefa, resultado: t, por, previa_sha256: id, motivo_texto: texto, agora }); prova = { tipo: "pts_decisao", id: linha.id }; em = linha.decidido_em; }
      ponto("apos_decisao_pts");
      s = ler();
      if (s.decisoes.some((d) => d.prova.id === prova.id)) return { ok: true, repetida: true, decisao: s.decisoes.find((d) => d.prova.id === prova.id), resposta };
      const d = { demanda, tipo: t, resultado: t, central: D4 ? (res === "publicada" ? "autorizada" : res) : undefined, referencia: dm.aprovacao.ordem, commit: dm.aprovacao.commit, por: "renato", em, chave: ch,
        previa_sha256: id, prova };
      s.decisoes.push(d); s.cliques[ch] = { tipo: t, demanda };
      const nome = { aprovar: "aprovou", rejeitar: "rejeitou", pedir_ajuste: "pediu ajuste em", autorizar_publicacao: "AUTORIZOU a publicação de (nada foi publicado)" }[t];
      evento(s, 7, "decisao", "decisao", `Renato ${nome} ${demanda} pela prévia ${id.slice(0, 12)} (ordem ${d.referencia}, commit ${d.commit.slice(0, 7)}, prova ${prova.id})`);
      if (t === "pedir_ajuste") avisar(s, "joana", "ajuste|" + demanda + "|" + d.commit, `O Renato pediu ajuste em ${demanda} (versão ${d.commit.slice(0, 7)}): ${texto}`, 7);
      if (t === "autorizar_publicacao") avisar(s, "renato", "autorizada|" + demanda + "|" + d.commit, `Publicação de ${demanda} AUTORIZADA (registro ${prova.id}). Isso não é a publicação: ela é um passo separado e confere tudo de novo.`, 7);
      salvar(s); return { ok: true, decisao: d, resposta };
    }, { esperarMs: 10000 });
  }
  /**
   * item 6 (ordem 13:21Z): autorização registrada NÃO é publicação. Itens 3 e 4 (ordem 15:03Z): publicar é um passo separado, em etapas
   * gravadas uma a uma, cada uma idempotente: (1) INÍCIO da publicação, (2) junção SIMULADA ao main do laboratório, (3) implantação do
   * site do laboratório, (4) COMPROVAÇÃO pela Central do D4 (POST /maestro/publicacao: o commit autorizado está no main?) e (5) conferência
   * do site. Queda em qualquer ponto: chamar de novo (ou o próximo ciclo) continua de onde parou, sem juntar nem registrar duas vezes.
   * merge = "normal" | "squash" (outro commit: a Central não reconhece) | "nenhum"; site = "imediato" | "nenhum" (ainda não implantado).
   */
  function publicar(demanda, { merge = "normal", site = "imediato" } = {}) {
    return comTrava(async () => {
      const s = ler(), est = s.maestro ? JSON.parse(s.maestro).estado : null, dm = est?.demandas.find((d) => d.id === demanda), pv = s.previas[demanda];
      const recusa = (m) => { evento(s, 7, "publicacao_recusada", null, `publicação recusada (${demanda}): ${m}`); salvar(s); return { ok: false, motivo: m }; };
      if (!dm?.aprovacao) return recusa("não há versão aprovada");
      let p = s.publicacoes.find((x) => x.demanda === demanda && x.commit === dm.aprovacao.commit);
      if (p?.site_em) return { ok: true, repetida: true, publicacao: p, estado: estadoPublicacao(s, demanda, p) };
      if (!p) {
        const vale = vigentes(s, demanda), aut = vale.find((d) => d.tipo === "autorizar_publicacao" && d.commit === dm.aprovacao.commit);
        if (!vale.some((d) => d.tipo === "aprovar" && d.commit === dm.aprovacao.commit)) return recusa("sem aprovação visual vigente");
        if (!aut) return recusa("sem autorização de publicação registrada: aprovar a prévia não publica");
        const m = conferirTudo(s, dm, pv); if (m) return recusa(m);
        if (D4) { const c = await portas.decisao.conferir({ tarefa: dm.tarefa }); if (c.st !== 200 || c.vigente !== true) return recusa(`a Central do D4 não confirma a aprovação (${c.st}): ${c.motivo || c.erro || "não vigente"}`); }
        p = { demanda, commit: dm.aprovacao.commit, repo: dm.entregas.at(-1).repo, base: lab.base, autorizacao: aut.prova.id, iniciada_em: relogio().toISOString(), simulada: true, merge: null, implantacao: null, main_em: null, site_em: null };
        s.publicacoes.push(p); evento(s, 7, "publicacao_iniciada", null, `publicação de ${demanda} INICIADA (commit ${p.commit.slice(0, 7)}, autorização ${p.autorizacao}); laboratório: junção e site simulados`);
        salvar(s); ponto("apos_iniciar");
      }
      const r = await continuar(ler(), demanda, { merge, site }); ponto("apos_publicar"); return r;
    }, { esperarMs: 10000 });
  }
  /** a consulta de comprovação (item 3): pergunta à Central do D4 e confere o site do laboratório; não junta nem implanta nada */
  function comprovar(demanda) { return comTrava(async () => continuar(ler(), demanda, { merge: "nenhum", site: "nenhum" }), { esperarMs: 10000 }); }
  async function continuar(s, demanda, { merge, site }) {
    const p = s.publicacoes.filter((x) => x.demanda === demanda).at(-1);
    if (!p) return { ok: false, motivo: "a publicação não foi iniciada" };
    const est = JSON.parse(s.maestro).estado, dm = est.demandas.find((d) => d.id === demanda);
    if (!p.merge && merge !== "nenhum") {
      if (dm.aprovacao.commit !== p.commit) { p.parada = "a versão aprovada mudou depois do início: a junção não foi feita"; salvar(s); return { ok: false, motivo: p.parada, publicacao: p }; }
      const g = mergeSimulado(lab, { repo: p.repo, commit: p.commit, modo: merge }); p.merge = { ...g, em: relogio().toISOString(), simulado: true };
      evento(s, 7, "juncao_simulada", null, `junção SIMULADA de ${p.commit.slice(0, 7)} ao main do laboratório (${g.modo}${g.ja_estava ? ", já estava" : ""}): main ${String(g.main).slice(0, 7)}`); salvar(s); ponto("apos_merge");
    }
    if (p.merge && !p.implantacao && site !== "nenhum") { const i = implantarSite(lab, { repo: p.repo }); p.implantacao = { main: i.main, em: relogio().toISOString(), simulada: true }; evento(s, 7, "site_implantado", null, `site do laboratório implantado a partir do main ${i.main.slice(0, 7)} (simulado)`); salvar(s); }
    // comprovação pela Central do D4: o commit AUTORIZADO está no main, com o conteúdo aprovado? (o D8 não declara isso sozinho)
    if (D4 && p.merge && !p.main_em) {
      const c = await portas.decisao.publicacao({ tarefa: dm.tarefa }); p.comprovacao = { st: c.st, estado: c.publicacao?.estado ?? c.estado ?? null, erro: c.erro ?? null, em: relogio().toISOString() };
      if ((c.st === 201 || c.st === 200) && c.publicacao?.estado === "publicada") { p.main_em = c.publicacao.publicada_em ?? relogio().toISOString(); p.main = c.publicacao.main ?? p.merge.main; evento(s, 7, "publicacao_comprovada", null, `Central do D4 comprovou: ${p.commit.slice(0, 7)} está no main (${String(p.main).slice(0, 7)})`); }
      else evento(s, 7, "publicacao_nao_comprovada", null, `Central do D4 não comprova (${c.st}): ${c.erro || c.publicacao?.estado}`);
      salvar(s);
    }
    if (p.main_em && !p.site_em) {
      const v = conferirSite(lab, { repo: p.repo, commit: p.commit, base: p.base }); p.site = v;
      if (v.ok) { p.site_em = relogio().toISOString(); evento(s, 7, "disponivel_no_site", null, `conteúdo aprovado de ${demanda} disponível no site do laboratório (${v.arquivos.length} arquivo(s) conferidos, simulado)`); avisar(s, "renato", "site|" + demanda + "|" + p.commit, `${demanda} está no main e no site do laboratório (simulado).`, 7); }
      salvar(s);
    }
    return { ok: true, publicacao: p, estado: estadoPublicacao(s, demanda, p) };
  }
  /** item 4 (ordem 15:03Z): os cinco passos separados, a partir do que está gravado no D8 e do que a Central do D4 comprovou */
  function estadoPublicacao(s, demanda, p = s.publicacoes.filter((x) => x.demanda === demanda).at(-1)) {
    const ds = s.decisoes.filter((d) => d.demanda === demanda), ap = ds.filter((d) => d.tipo === "aprovar").at(-1), au = ds.filter((d) => d.tipo === "autorizar_publicacao" && d.commit === ap?.commit).at(-1);
    const passos = { aprovacao: ap && !ap.invalidada ? ap.em : null, autorizacao: au && !au.invalidada ? au.em : null, inicio: p?.iniciada_em ?? null, main: p?.main_em ?? null, site: p?.site_em ?? null };
    const estado = ap?.invalidada && !p?.main_em ? "invalidada" : passos.site ? "disponivel_no_site" : passos.main ? "incorporada_ao_main" : passos.inicio ? "publicacao_iniciada" : passos.autorizacao ? "publicacao_autorizada" : passos.aprovacao ? "aprovada" : "aguardando_aprovacao";
    return { estado, ...passos, commit: p?.commit ?? ap?.commit ?? null, juncao: p?.merge ? { modo: p.merge.modo, main: p.merge.main, simulada: true } : null, comprovacao: p?.comprovacao ?? null, site_conferido: p?.site ?? null };
  }
  /** CA-1 (parte do D8) e recuperação: relê a Central do D4 e o ramo; aprovação que não vale mais cai; decisão gravada lá e perdida aqui volta */
  async function reconciliar(s) {
    if (!D4) return false; let mexeu = false;
    const est = s.maestro ? JSON.parse(s.maestro).estado : null; if (!est) return false;
    const linhas = await portas.decisao.linhas();
    for (const l of linhas) {
      const dm = est.demandas.find((d) => d.tarefa === l.tarefa && !d.origem); if (!dm) continue;
      let d = s.decisoes.find((x) => String(x.prova.id) === String(l.id));
      if (!d) {   // gravada na Central, perdida aqui (queda entre a resposta e o registro): recupera, não decide de novo
        const tipo = l.motivo === "publicacao" ? "autorizar_publicacao" : { aprovada: "aprovar", rejeitada: "rejeitar" }[l.decisao]; if (!tipo) continue;
        d = { demanda: dm.id, tipo, resultado: tipo, central: l.decisao === "publicada" ? "autorizada" : l.decisao, referencia: dm.aprovacao?.ordem, commit: l.commit, por: "renato", em: l.decidido_em, chave: "recuperada|" + l.id, previa_sha256: l.conteudo_sha256, prova: { tipo: "pts_decisao", id: l.id }, recuperada: true };
        s.decisoes.push(d); evento(s, 7, "decisao_recuperada", "decisao", `decisão ${l.id} (${tipo}) estava na Central do D4 e não no fluxo: recuperada, nada foi decidido de novo`); mexeu = true;
      }
      if (l.vigente === false && !d.invalidada) {
        d.invalidada = l.motivo_invalida || "a Central invalidou"; for (const x of s.decisoes) if (x.demanda === d.demanda && x.commit === d.commit && x.tipo === "autorizar_publicacao" && !x.invalidada) x.invalidada = "a aprovação caiu";
        evento(s, 7, "aprovacao_invalidada", "decisao", `aprovação ${l.id} de ${d.demanda} NÃO vale mais: ${d.invalidada}`);
        avisar(s, "renato", "invalida|" + l.id, `A aprovação de ${d.demanda} (versão ${String(d.commit).slice(0, 7)}) deixou de valer: ${d.invalidada}. Nada será publicado com ela.`, 7);
        const p = s.pedidos.find((x) => x.demanda?.id === d.demanda); if (p) p.situacao = "aprovacao_invalidada"; mexeu = true;
      }
    }
    // a Central só percebe commit empurrado por fora quando alguém confere: o D8 confere a cada passo as aprovações vigentes
    for (const d of s.decisoes.filter((x) => x.tipo === "aprovar" && !x.invalidada && !x.substituida)) {
      const dm = est.demandas.find((x) => x.id === d.demanda), c = await portas.decisao.conferir({ tarefa: dm.tarefa });
      if (c.st === 200 && c.vigente === false) {
        d.invalidada = c.motivo || "a Central invalidou na conferência"; for (const x of s.decisoes) if (x.demanda === d.demanda && x.commit === d.commit && x.tipo === "autorizar_publicacao" && !x.invalidada) x.invalidada = "a aprovação caiu";
        evento(s, 7, "aprovacao_invalidada", "decisao", `aprovação ${d.prova.id} de ${d.demanda} NÃO vale mais: ${d.invalidada}`);
        avisar(s, "renato", "invalida|" + d.prova.id, `A aprovação de ${d.demanda} (versão ${String(d.commit).slice(0, 7)}) deixou de valer: ${d.invalidada}. Nada será publicado com ela.`, 7);
        const p = s.pedidos.find((x) => x.demanda?.id === d.demanda); if (p) p.situacao = "aprovacao_invalidada"; mexeu = true;
      }
    }
    // publicação iniciada e não terminada (queda no meio): continua de onde parou; não junta nem registra duas vezes
    for (const p of s.publicacoes.filter((x) => !x.site_em && !x.parada)) { const antes = JSON.stringify(p); await continuar(s, p.demanda, { merge: p.merge?.modo ?? "normal", site: "imediato" }); if (JSON.stringify(p) !== antes) mexeu = true; }
    return mexeu;
  }

  // ---------- etapas 2–6: um passo do ciclo ----------
  async function passo() {
    let s = ler(), agora = relogio(), mexeu = false;
    // 0. CA-1 / recuperação: o que a Central do D4 sabe das decisões (invalidações, decisão gravada lá e perdida aqui)
    if (await reconciliar(s)) { salvar(s); mexeu = true; }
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
    const r = portas.maestro.rodada({ estadoTexto: s.maestro, demandas: novas, painel, conclusoes,
      decisoes: s.decisoes.filter((d) => !d.invalidada && !d.substituida && ["aprovar", "rejeitar"].includes(d.tipo ?? d.resultado)), linhasPTS: await portas.decisao.linhas(), janela: disp,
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
      const vale = !D4 || vigentes(s, d.id).some((x) => x.tipo === "aprovar");   // CA-1: não encerra com aprovação que caiu
      if (p && vale && !["encerrado", "aprovacao_invalidada"].includes(p.situacao)) { p.situacao = "encerrado"; evento(s, 7, "encerrado", "maestro", `${d.id} encerrada: aprovada pelo auditor e pelo Renato`); avisar(s, "renato", "fim|" + d.id, `Concluído: ${d.titulo}. Nada foi publicado: o merge e a publicação continuam com o Renato.`, 7); salvar(s); mexeu = true; }
    }
    return mexeu;
  }
  /** roda passos até nada mudar (ou maxPassos); devolve o resumo; uma execução por vez (trava) */
  const ciclo = ({ esperarMs = 0 } = {}) => comTrava(async () => { let n = 0; while (n < maxPassos && (await passo())) n++; return { passos: n, ...situacao() }; }, { esperarMs });
  function situacao() {
    const s = ler(), est = s.maestro ? JSON.parse(s.maestro).estado : { demandas: [] }, c = portas.central.painel();
    return { pedidos: s.pedidos.map((p) => ({ codigo: p.codigo, situacao: p.situacao, demanda: p.demanda?.id })), demandas: est.demandas.map((d) => ({ id: d.id, situacao: d.situacao, motivo: d.motivo })),
      ordens: c.ordens.map((o) => ({ codigo: o.codigo, para: o.para, tarefa: o.tarefa, tipo: o.tipo, estado: o.estado, finalidade: (o.texto.match(/^\[finalidade: ([^\]]+)\]/) || [])[1] })),
      previas: s.previas, decisoes: s.decisoes, avisos: s.avisos, repetidos: s.repetidos, eventos: s.eventos, conflitos: s.conflitos, publicacoes: s.publicacoes };
  }
  return { solicitar, responder, mensagem, apresentar, decidir, publicar, comprovar, estadoPublicacao: (dm) => estadoPublicacao(ler(), dm), ciclo, situacao, origens, arquivo: ARQ };
}
