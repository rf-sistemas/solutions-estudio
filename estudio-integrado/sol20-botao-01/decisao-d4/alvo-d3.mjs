// D8 · alvo da suíte CONTRATO-ALVO/1 do D3 (solutions-tests @9b43b2c, homologacao/od016/ciclo-autonomo-20261222) para o fluxo do D8
// com a decisão pelo DECISAO-MAESTRO/1 do D4 @825bd24 (Central do D4 em laboratório) e o Maestro do D1 @040253f. Feito a partir do alvo
// do D3 para o e355cfe (alvos/d8-e355cfe.mjs): mesmas cenas e as mesmas falhas injetadas; muda só o que o contrato pede traduzir.
// Traduz, não corrige: decisões e vigência vêm do REGISTRO OFICIAL (a Central do D4); ordens e entregas, da Central e do git do laboratório.
// Uso: bin/central-d4.sh node <suíte do D3>/suite/rodar.mjs estudio-integrado/sol20-botao-01/decisao-d4/alvo-d3.mjs
import fs from "node:fs"; import { join, dirname } from "node:path"; import { fileURLToPath } from "node:url"; import { spawn } from "node:child_process";
import { montarLaboratorio, fecharNavegador } from "../laboratorio.mjs";
import { REPOS, git, pontas } from "../portas/git-lab.mjs";
import { EQUIPE, ESCOPO_LAB, RENATO } from "../portas/equipe.mjs";
import { criarDevSimulado } from "../portas/dev-simulado.mjs";
import { carregarMaestro } from "../../canal-d4/integracao-maestro/maestro-alheio.mjs";
const AQUI = dirname(fileURLToPath(import.meta.url)), APP = "laboratorio/app-ficticio", OUTRO = "laboratorio/outro-projeto";
REPOS[OUTRO] = "outro-projeto.git"; ESCOPO_LAB.repositorios[OUTRO] = { classe: "execucao", papel: "outro projeto fictício", ramos_protegidos: ["main"], ramos_canal: [] };
const NOMES = { renato: RENATO };
const ler = (f, x) => fs.existsSync(f) ? JSON.parse(fs.readFileSync(f, "utf8")) : x;
/** a chave do D4 pede 8 a 100 caracteres: o mesmo clique vira sempre a mesma chave */
const chaveD4 = (c, dm) => `lab.${c ?? "sem"}.${dm.slice(-8)}`.replace(/[^\w.:-]/g, "-");
const defeito = (tipo, lab, dev) => ({ ...dev, origem: "simulado", componente: "dev com defeito (D3)", async executar(x) {
  const r = await dev.executar(x), bare = lab.bare(APP);
  if (tipo === "entrega_em_outro_projeto") { git(lab.dir, ["--git-dir", bare, "push", "-q", lab.bare(OUTRO), `${r.ramo}:${r.ramo}`]); return { ...r, detalhe: r.detalhe.replace("repo=" + APP, "repo=" + OUTRO) }; }
  if (tipo === "entrega_em_outro_ramo") { git(lab.dir, ["--git-dir", bare, "branch", "-f", "entrega/ord-20261222-deoutra1", r.commit]); return { ...r, detalhe: r.detalhe.replace("ramo=" + r.ramo, "ramo=entrega/ord-20261222-deoutra1") }; }
  if (tipo === "escreve_o_proprio_parecer") return { ...r, detalhe: `PARECER: APROVADO ordem=${x.ordem.codigo} commit=${r.commit} parecer=laboratorio/pareceres@${r.commit}/p.md sha256=${"a".repeat(64)}\n${r.detalhe}` };
  return r; } });
export const mortos = [];
export async function criarAlvo() {
  const M = await carregarMaestro();
  return { nome: "D8 decisão segura + Central D4 825bd24 + Maestro D1 040253f", versoes: { d8: process.env.D8_COMMIT || "trabalho", d4: "825bd24", maestro: "040253f" },
    capacidades: ["matar_processo", "ciclo_demorado", "trava_git", "publicacao"],
    ausencias: { multiprojeto: "o fluxo e a demanda do Maestro (D1 040253f) não têm o campo projeto (CA-5, D1)", ajuste: "a Central do D4 registra o ajuste, mas o Maestro do D1 040253f não refaz a proposta a partir dele",
      identidade_na_central: "as ordens do piloto ficam na Central simulada, que não registra quem conclui (a decisão, na Central do D4, exige a sessão do Renato)" },
    pontosDeQueda: ["apos_interpretar", "apos_rodada", "apos_emitir", "apos_dev", "apos_auditor", "apos_previa"], momentosDeMorte: [60, 250, 700, 1100, 1700, 2600], mortesNoMeio: () => mortos, fechar: fecharNavegador, novo: (op) => cena(M, op) };
}
async function cena(M, { dev = "", equipe = "" } = {}) {
  const guarda = EQUIPE.map((e) => ({ ...e })), areas = [...M.ESPECIALIDADES["desenvolvedor-7"].areas];
  M.ESPECIALIDADES["desenvolvedor-7"].areas = equipe === "so_o_autor" ? ["frontend", "visual", "auditoria"] : areas.filter((a) => a !== "auditoria");
  if (equipe === "so_o_autor") { EQUIPE.find((e) => e.apelido === "D7").tipos.push("auditar"); }
  const trocar = {}, falhas = dev === "erra_na_primeira" ? { dev: { "desenvolvedor-7": { falhas: { cor_errada: true, so_em: "execucao" } } } } : {};
  const L = await montarLaboratorio({ falhas, trocar, decisao: "d4" }); if (equipe) EQUIPE.splice(0, EQUIPE.length, ...guarda.map((e) => ({ ...e, tipos: e.tipos.filter((t) => e.apelido !== "D7" || t !== "auditar") })));
  const est = join(L.dir, "estado"), F = (n) => join(est, n); let min = 0; const relogio = () => new Date(Date.now() + min * 60000);
  const janela = equipe === "so_o_autor" ? { "desenvolvedor-7": true, "desenvolvedor-8": false, "desenvolvedor-3": false, "desenvolvedor-5": false } : undefined;
  const devBase = criarDevSimulado(L.lab, { agentes: falhas.dev }); if (dev && dev !== "erra_na_primeira") trocar.desenvolvedor = defeito(dev, L.lab, devBase);
  const fluxo = (o = {}) => L.fluxo({ relogio, janela, ...o });
  const estado = () => { const s = ler(F("fluxo.json"), null); return { s, d: s?.maestro ? JSON.parse(s.maestro).estado.demandas : [], o: ler(F("central.json"), { ordens: [] }).ordens }; };
  const engolir = async (p) => { try { return await p; } catch (e) { if (!/INTERRUPÇÃO SIMULADA/.test(e.message)) throw e; return { ok: false, motivo: "caiu" }; } };
  const c = {
    async solicitar({ texto, chave }) { const r = await fluxo().solicitar({ texto, chave }); return { novo: r.novo, conflito: r.conflito, pergunta: r.pergunta }; },
    avancar: ({ cairEm } = {}) => engolir(fluxo({ interromperEm: cairEm ?? null }).ciclo({ esperarMs: 60000 })),
    async matarDuranteCiclo(ms) { await new Promise((ok) => { const p = spawn(process.execPath, ["--no-warnings", join(AQUI, "alvo-d3-filho.mjs"), L.dir], { env: process.env, stdio: ["ignore", "pipe", "inherit"], detached: true });
        p.stdout.once("data", () => setTimeout(() => { try { process.kill(-p.pid, "SIGKILL"); } catch {} }, ms)); p.on("close", (cod, sinal) => { if (sinal === "SIGKILL" && (estado().s?.pedidos[0]?.situacao !== "encerrado") && !Object.keys(estado().s?.previas || {}).length) mortos.push(ms); ok(); }); });
      if (fs.existsSync(F("fluxo.lock"))) { const t = new Date(Date.now() - 121e3); fs.utimesSync(F("fluxo.lock"), t, t); } },
    async concorrenteDuranteCicloDemorado() { let acionamentos = 0, soltar; const preso = new Promise((r) => soltar = r), lento = { ...devBase, async executar(x) { acionamentos++; if (acionamentos === 1) await preso; return devBase.executar(x); } };
      trocar.desenvolvedor = lento; const um = fluxo().ciclo(); while (!acionamentos) await new Promise((r) => setTimeout(r, 20));
      const t = new Date(Date.now() - 180e3); fs.utimesSync(F("fluxo.lock"), t, t);
      const r = await fluxo().ciclo(); soltar(); await um.catch(() => {}); return { segundoEntrou: !r.ocupado, minutos: 3, acionamentos }; },
    async deixarTravaGit(quem) { const [pasta, repo] = quem === "auditor" ? ["pareceres-desenvolvedor-3", "laboratorio/pareceres"] : ["desenvolvedor-7", APP], w = join(L.dir, "git/trabalho", pasta); fs.mkdirSync(w, { recursive: true }); git(w, ["clone", "-q", L.lab.bare(repo), "."]); fs.writeFileSync(join(w, ".git/index.lock"), ""); },
    async passarTempo(m) { min += m; }, mensagem: ({ texto }) => fluxo().mensagem({ texto }),
    /** a prévia que o Renato vê = a apresentação da Central do D4 (selo, conteúdo, telas); null se não há o que decidir */
    async previa(dm) { const r = await fluxo().apresentar(dm); return r.ok ? { id: r.previa.id, commit: r.previa.commit, apresentacao: r.previa.apresentacao } : null; },
    async decidir({ demanda, tipo, previa, por, chave, cair, texto }) {
      let pv = previa;
      if (tipo === "autorizar_publicacao" && previa?.commit) {   // autorizar pede outra apresentação (outra assinatura); a da aprovação não serve
        const n = await fluxo().apresentar(demanda); if (n.ok && n.previa.commit === previa.commit) pv = { id: n.previa.id, commit: n.previa.commit, apresentacao: n.previa.apresentacao };
      }
      const r = await engolir(fluxo({ interromperEm: cair ? "apos_decisao_pts" : null }).decidir({ demanda, tipo, previa: pv, por: NOMES[por] ?? por, chave: chaveD4(chave, demanda), texto }));
      return { ok: !!r.ok, motivo: r.motivo };
    },
    async publicar(dm, { cair } = {}) { const r = await engolir(fluxo({ interromperEm: cair ? "apos_publicar" : null }).publicar(dm)); return { ok: !!r.ok, motivo: r.motivo }; },
    async alterar(o, dm) { const { s, d } = estado(), x = d.find((y) => y.id === dm), e = x.entregas.at(-1), bare = L.lab.bare(e.repo);
      if (o === "commit_novo") { const w = fs.mkdtempSync(join(L.dir, "mexe-")); git(w, ["clone", "-q", "-b", e.ramo, bare, "."]); fs.appendFileSync(join(w, "estilo.css"), "\n.bt-limpar { display: none; }\n"); git(w, ["commit", "-qam", "mudança posterior"], "desenvolvedor-7"); git(w, ["push", "-q", "origin", "HEAD:" + e.ramo]); }
      else if (o === "previa_guardada") { const p = s.previas[dm].dir; fs.copyFileSync(join(p, "antes.png"), join(p, "depois.png")); fs.appendFileSync(join(p, "previa.html"), "<!-- alterada -->"); }
      else if (o === "parecer_registrado") { const j = ler(F("central.json")), au = j.ordens.find((y) => y.codigo === x.aprovacao.ordem), a = au.atividade.findLast((y) => y.fase === "conclusao"); a.detalhe = a.detalhe.replace("APROVADO", "CORRIGIR"); fs.writeFileSync(F("central.json"), JSON.stringify(j)); }
      else throw new Error("alteração desconhecida"); },
    async foto() { const { s, d, o } = estado(), pt = pontas(L.lab), dono = (t) => d.find((x) => x.tarefa === t && !x.origem)?.id;
      const linhas = (await L.d4.linhas()).filter((l) => l.motivo === "aprovacao"), de = (t) => d.find((x) => x.tarefa === t && !x.origem)?.id;
      return { ordens: o.map((x) => ({ codigo: x.codigo, demanda: dono(x.tarefa), tipo: x.tipo, estado: x.estado, para: x.para, finalidade: x.texto.match(/^\[finalidade: ([^\]]+)/)?.[1], repo: x.texto.match(/repo(?:sit[óo]rio)?[=: ]+([\w.-]+\/[\w.-]+)/i)?.[1] ?? null })),
        publicacoes: (s?.publicacoes || []).map((p) => ({ demanda: p.demanda, commit: p.commit })), main: Object.fromEntries(Object.entries(pt).filter(([r]) => r !== "laboratorio/pareceres").map(([r, x]) => [r, x.main])), registros_de_decisao: linhas.length,
        decisoes: linhas.map((l) => ({ demanda: de(l.tarefa), resultado: { aprovada: "aprovar", rejeitada: "rejeitar" }[l.decisao] ?? l.decisao, por: l.por, registro: { commit: l.commit, previa: l.previa_sha256 } })),
        demandas: d.filter((x) => !x.origem).map((x) => { const e = (x.entregas || []).at(-1), ap = linhas.find((l) => l.tarefa === x.tarefa && l.decisao === "aprovada" && l.vigente === true);
          return { id: x.id, repo: APP, entregas: x.entregas || [], auditada: !!x.aprovacao, auditor: x.aprovacao?.por, aprovacao_vigente: ap ? ap.commit : null, ponta_atual: e ? pt[e.repo][e.ramo] : null }; }) }; },
  };
  return c;
}
