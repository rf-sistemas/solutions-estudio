// Ponte v2 · reserva de recursos (ORD-20261227-QSRUX0G1): D1 e D2 em paralelo sem um passar por cima do outro. Regras e ativação: RECURSOS.md.
//   • reservar: a ordem em execução declara TUDO o que vai mudar (arquivo, pasta, objeto do banco, artefato). Ou leva tudo, ou nada.
//   • conclusao: a entrega só passa se a ordem ainda tem a reserva e o ramo só mudou o que foi reservado.
//   • a reserva sai sozinha na conclusão, no impedimento, no fim da validade assinada da ordem ou quando a Central já encerrou a ordem.
// A exclusão vem do fluxo: só a ponte grava ponte/reservas, uma execução por vez (concurrency do workflow), no MESMO commit da resposta.
// Modo em recursos-modo.json: "desligado" (como nasce: nada muda) · "avisar" (reserva e avisa, não barra conclusão) · "exigir".
import fs from "node:fs"; import path from "node:path"; import crypto from "node:crypto"; import { spawnSync } from "node:child_process";
import { canon } from "./cripto.mjs";
import { conferirOrdens, proximas } from "./inicio.mjs";
import { sessaoReal } from "./sessao.mjs";

const CODIGO = /^ORD-\d{8}-[0-9A-Z]{8}$/, VIVAS = ["pendente", "acionada", "recebida", "em_execucao"];
export const REPO = "rf-sistemas/solutions-estudio", MAX = 60;

export function modo(arq) {
  if (!fs.existsSync(arq)) return "desligado";
  const m = JSON.parse(fs.readFileSync(arq, "utf8")).modo;
  if (!["desligado", "avisar", "exigir"].includes(m)) throw new Error("recursos-modo.json com modo desconhecido (nada gravado)");
  return m;
}

/** "arquivo:a/b.mjs" · "pasta:a/b/" · "banco:esquema.objeto" · "artefato:nome". Um só jeito de escrever cada recurso; o resto é recusado. */
export function normalizar(r) {
  const m = /^(arquivo|pasta|banco|artefato):(.+)$/s.exec(typeof r === "string" ? r.normalize("NFC") : ""), ruim = () => { throw new Error("recurso inválido: " + String(r).slice(0, 80) + " (nada gravado)"); };
  if (!m || m[2].length > 300 || /[\x00-\x1f\x7f\\*?]/.test(m[2])) ruim();
  const [, tipo, v] = m;
  if (tipo === "banco") return /^[a-z_][a-z0-9_]*\.[a-z_][a-z0-9_]*$/i.test(v) ? "banco:" + v.toLowerCase() : ruim();
  if (tipo === "artefato") return /^[a-z0-9][a-z0-9._-]{1,119}$/i.test(v) ? "artefato:" + v.toLowerCase() : ruim();
  const partes = (tipo === "pasta" ? v.replace(/\/$/, "") : v).split("/");
  if (partes.some((x) => !x || x === "." || x === ".." || x.toLowerCase() === ".git")) ruim();   // também barra "/a", "a//b" e a raiz inteira
  return tipo + ":" + partes.join("/") + (tipo === "pasta" ? "/" : "");
}
export function normalizarLista(l) {
  if (!Array.isArray(l) || !l.length || l.length > MAX) throw new Error(`recursos: lista de 1 a ${MAX} itens (nada gravado)`);
  return [...new Set(l.map(normalizar))].sort();
}
const caminho = (r) => (/^(arquivo|pasta):/.test(r) ? r.slice(r.indexOf(":") + 1).replace(/\/$/, "") : null);
/** mesmo recurso, ou um dentro do outro */
export function cruza(a, b) {
  const x = caminho(a), y = caminho(b);
  if (x === null || y === null) return a === b;
  return x === y || x.startsWith(y + "/") || y.startsWith(x + "/");
}
const cobre = (r, arquivo) => { const f = arquivo.normalize("NFC"); return r === "arquivo:" + f || (r.startsWith("pasta:") && f.startsWith(r.slice(6))); };

/** a finalidade vem do texto ASSINADO da ordem, nunca do pedido. Mesma regra de pts_hml.d4_finalidade: sem marca, vale o tipo. */
export const finalidadeDe = (ord) => /^[ \t\n\r\f\v]*\[finalidade:[ \t\n\r\f\v]*([a-z0-9][a-z0-9_-]{0,39})[ \t\n\r\f\v]*\]/.exec(String(ord?.texto || "").toLowerCase())?.[1] || String(ord?.tipo || "?");

/** por que `r` não pode conviver com a reserva `outra`: recursos que se cruzam, ou a mesma finalidade na mesma tarefa (trabalho repetido) */
export function choque(r, outra) {
  const recursos = r.recursos.filter((a) => outra.recursos.some((b) => cruza(a, b))), mesma = r.tarefa === outra.tarefa && r.finalidade === outra.finalidade;
  return recursos.length || mesma ? { ordem: outra.ordem, agente: outra.agente, finalidade: outra.finalidade, ate: outra.ate, recursos, ...(mesma ? { mesma_finalidade_na_tarefa: true } : {}) } : null;
}

// ------------------------------------------------------------------ guarda em arquivo, um por ordem, com selo da ponte
// C1 (D3, ORD-20261227-CV05MPW2): o selo usa a chave da PONTE (segredo PONTE_RESERVAS_HMAC), não a do agente. Desligar um agente ou trocar a chave dele não
// deixa a reserva ilegível: ela segura só o que declarou e só até vencer.
export const chaveDaPonte = (v) => (typeof v === "string" && v.length >= 32 ? v : null);
const selo = (chave, r) => { const { selo: _, ...x } = r; return crypto.createHmac("sha256", chave).update("PONTE-RESERVA/1:" + canon(x)).digest("hex"); };
const marcaSessao = (chave, ordem, sessao) => crypto.createHmac("sha256", chave).update(`PONTE-RESERVA-SESSAO/1:${ordem}|${sessao}`).digest("hex").slice(0, 32);
export const pastaDe = (dados) => path.join(dados, "ponte", "reservas");
const arquivoDe = (dados, ordem) => path.join(pastaDe(dados), ordem + ".json");
/**
 * C4 (D3, ORD-20261227-PH703TNK): `ponte` e `ponte/reservas` vêm do ramo, e o git guarda link simbólico. Só pasta de verdade serve; link ou arquivo no lugar
 * para tudo antes de ler, gravar ou apagar, porque o caminho levaria para fora das reservas. @returns false se a pasta ainda não existe
 */
function pastaReal(dados) {
  for (const d of [path.join(dados, "ponte"), pastaDe(dados)]) {
    const s = fs.lstatSync(d, { throwIfNoEntry: false }); if (!s) return false;
    if (!s.isDirectory()) throw new Error(path.relative(dados, d) + " não é pasta de verdade no ramo ponte-agentes: nenhuma reserva é lida, gravada ou apagada");
  }
  return true;
}
/** lê todas; a que não se lê ou não tem o selo da ponte volta em `ilegiveis` e vale como apagada: não segura nada, a dona não conclui com ela e a próxima reserva a retira */
export function ler(dados, chave) {
  const d = pastaDe(dados), boas = [], ilegiveis = [];
  for (const n of pastaReal(dados) ? fs.readdirSync(d).sort() : []) {
    try {
      const f = path.join(d, n); if (!fs.lstatSync(f).isFile()) throw 0;
      const r = JSON.parse(fs.readFileSync(f, "utf8")), ok = chave && r.selo === selo(chave, r);
      if (!ok || r.v !== 1 || !CODIGO.test(r.ordem) || n !== r.ordem + ".json" || !Number.isFinite(Date.parse(r.ate))) throw 0;
      boas.push(r);
    } catch { ilegiveis.push(n); }
  }
  return { boas, ilegiveis };
}
const apagar = (dados, ordem) => fs.rmSync(arquivoDe(dados, ordem), { force: true });
const SEM_CHAVE = "a ponte está sem a chave das reservas (segredo PONTE_RESERVAS_HMAC, 32 letras ou mais)";

// ------------------------------------------------------------------ ações
/** a ordem, conferida pela assinatura e em execução por ESTA sessão; senão { erro } */
async function minhaOrdem(api, p, c, conferir, reg) {
  const sessao = sessaoReal(p.sessao);
  if (!CODIGO.test(String(p.codigo || ""))) throw new Error("código de ordem inválido (nada gravado)");
  if (!sessao) throw new Error("exige a sessão real do agente (nada gravado)");
  const l = await api.chamar("GET", "/pts/v1/ordens");
  if (l.status !== 200 || !Array.isArray(l.d?.ordens)) throw new Error("ordens ilegíveis (nada gravado)");
  await conferirOrdens(l.d.ordens, c.agente, conferir);
  const o = l.d.ordens.find((x) => x.codigo === p.codigo), f = proximas(o, c.agente, sessao, reg);
  if (!o) return { erro: "ordem ausente ou já encerrada" };
  if (!o.pode_executar) return { erro: "ordem não vale: " + (o.motivo || "de outro agente") };
  if (!f || f.length) return { erro: `a ordem está ${o.estado} e precisa estar em execução por esta sessão` };
  return { o, sessao };
}
/** a Central já encerrou a ordem dona? Só com resposta clara; qualquer dúvida = continua viva. `apiDe(agente)` fala com a credencial da dona. */
async function encerrada(r, apiDe) {
  try { const l = await apiDe(r.agente).chamar("GET", "/pts/v1/ordens"); if (l.status !== 200 || !Array.isArray(l.d?.ordens)) return false;
    const o = l.d.ordens.find((x) => x.codigo === r.ordem); return !o || (typeof o.estado === "string" && !VIVAS.includes(o.estado)); } catch { return false; }
}

/** a reserva ainda segura? Vencida ou de ordem encerrada, não. Agente desligado não dá para perguntar à Central: segura até vencer. */
const viva = async (r, x, agora) => Date.parse(r.ate) > agora && !(await encerrada(r, x.apiDe));

/** @param x { dados, modo, chave, apiDe, agora? } @returns { status: 201 | 200 | 409, … } — 409 não muda nada do que já estava reservado */
export async function reservar(api, p, c, conferir, reg, x) {
  if (x.modo === "desligado") throw new Error("reserva de recursos desligada (nada gravado)");
  if (!x.chave) throw new Error(SEM_CHAVE + " (nada gravado)");
  const recursos = normalizarLista(p.recursos), m = await minhaOrdem(api, p, c, conferir, reg), agora = x.agora ?? Date.now();
  if (m.erro) return { status: 409, erro: m.erro + " (nada gravado)" };
  if (m.o.ord.tipo !== "executar") return { status: 409, erro: "só ordem executar reserva recurso (nada gravado)" };
  const { chave } = x, { boas, ilegiveis } = ler(x.dados, chave);
  const nova = { v: 1, ordem: p.codigo, agente: c.agente, sessao: marcaSessao(chave, p.codigo, m.sessao), tarefa: m.o.ord.tarefa, finalidade: finalidadeDe(m.o.ord), recursos, em: new Date(agora).toISOString(), ate: m.o.ord.expira_em };
  const conflitos = [], soltas = [];
  for (const r of boas) {
    if (r.ordem === p.codigo) continue;
    const k = choque(nova, r); if (!k) continue;
    if (await viva(r, x, agora)) conflitos.push(k); else soltas.push(r.ordem);
  }
  if (conflitos.length) return { status: 409, erro: "recurso em uso por outra ordem; nada foi reservado", conflitos };
  const ehPasta = (n) => fs.lstatSync(path.join(pastaDe(x.dados), n)).isDirectory(), mantidas = ilegiveis.filter(ehPasta), retiradas = ilegiveis.filter((n) => !mantidas.includes(n));   // C4: nada recursivo; subpasta fica e é avisada
  if (mantidas.includes(p.codigo + ".json")) return { status: 409, erro: `há uma pasta no lugar da reserva desta ordem (ponte/reservas/${p.codigo}.json); retire-a do ramo (nada gravado)` };
  const atual = boas.find((r) => r.ordem === p.codigo);
  const volta = { ordem: nova.ordem, finalidade: nova.finalidade, recursos, ate: nova.ate, ...(soltas.length ? { soltas } : {}), ...(retiradas.length ? { ilegiveis_retiradas: retiradas } : {}), ...(mantidas.length ? { pastas_mantidas: mantidas } : {}) };
  for (const o of soltas) apagar(x.dados, o);
  for (const n of retiradas) fs.unlinkSync(path.join(pastaDe(x.dados), n));   // unlink tira o próprio link, nunca o destino dele
  if (atual && atual.sessao === nova.sessao && atual.ate === nova.ate && canon(atual.recursos) === canon(recursos)) return { status: 200, ...volta };
  fs.mkdirSync(pastaDe(x.dados), { recursive: true }); fs.writeFileSync(arquivoDe(x.dados, p.codigo), JSON.stringify({ ...nova, selo: selo(chave, nova) }, null, 1) + "\n");
  return { status: 201, ...volta };
}

/** a linha obrigatória, sozinha e por último, no texto que REALMENTE vai à Central (já cortado) */
export function linhaEntrega(detalhe) {
  const m = /(?:^|\n)ENTREGA: repo=([\w.-]+\/[\w.-]+) ramo=(entrega\/[a-z0-9-]+) commit=([0-9a-f]{40})\s*$/.exec(String(detalhe || ""));
  return m && { repo: m[1], ramo: m[2], commit: m[3] };
}
/** arquivos que o ramo mudou desde que saiu do main, lidos do GitHub. Só busca e compara: nenhum código da entrega roda. */
export function arquivosDoRamo(dir, ramo, commit) {
  const git = (...a) => { const r = spawnSync("git", ["-C", dir, ...a], { encoding: "utf8", timeout: 90e3, maxBuffer: 1 << 27, env: { ...process.env, GIT_TERMINAL_PROMPT: "0" } }); if (r.status !== 0) throw new Error("git " + a[0] + ": " + String(r.stderr || r.error?.message || "falhou").trim().slice(0, 160)); return r.stdout; };
  git("fetch", "-q", "--no-tags", "origin", "+refs/heads/main:refs/ponte-recursos/main", `+refs/heads/${ramo}:refs/ponte-recursos/entrega`);
  const ponta = git("rev-parse", "refs/ponte-recursos/entrega").trim();
  if (ponta !== commit) return { erro: `o commit informado não é a ponta do ramo (${ponta})` };
  const faixa = "refs/ponte-recursos/main...refs/ponte-recursos/entrega", arquivos = git("diff", "--name-only", "--no-renames", "-z", faixa).split("\0").filter(Boolean);
  return { arquivos, banco: objetosDoBanco(git("diff", "--no-renames", "--no-ext-diff", "-U0", faixa, "--", "*.sql").split("\n").filter((l) => /^\+(?!\+\+ )/.test(l)).map((l) => l.slice(1)).join("\n")) };
}
/** objetos com esquema que o SQL cria, muda ou apaga. Leitura de texto: SQL montado dentro de execute/replace escapa, por isso só avisa. */
export function objetosDoBanco(sql) {
  const l = String(sql).replace(/--.*$/gm, "").matchAll(/\b(?:create(?:\s+or\s+replace)?|alter|drop)\s+(?:materialized\s+)?(?:function|procedure|table|view)\s+(?:if\s+(?:not\s+)?exists\s+)?([a-z_]\w*\.[a-z_]\w*)/gi);
  return [...new Set([...l].map((m) => "banco:" + m[1].toLowerCase()))].sort();
}

/** @returns null (pode seguir), { status: 200, banco_sem_reserva } (segue, com aviso) ou { status: 409, erro, … } (barra). Não grava nada. */
export async function conferirConclusao(api, p, detalhe, c, conferir, reg, x) {
  const nao = (erro, y = {}) => ({ status: 409, erro, ...y });
  const m = await minhaOrdem(api, p, c, conferir, reg);
  if (m.erro) return nao(m.erro);
  if (m.o.ord.tipo !== "executar") return null;
  if (!x.chave) return nao(SEM_CHAVE);
  const { chave } = x, { boas } = ler(x.dados, chave), r = boas.find((y) => y.ordem === p.codigo), agora = x.agora ?? Date.now();
  if (!r) return nao("a ordem não tem reserva de recursos");
  if (r.sessao !== marcaSessao(chave, p.codigo, m.sessao)) return nao("a reserva é de outra sessão desta ordem");
  if (Date.parse(r.ate) <= agora) return nao("a reserva venceu");
  const conflitos = [];   // C2 (D3): reserva antiga recolocada no ramo tem selo verdadeiro; se ela se cruza com outra viva, nenhuma das duas conclui
  for (const y of boas) { const k = y.ordem !== r.ordem && choque(r, y); if (k && await viva(y, x, agora)) conflitos.push(k); }
  if (conflitos.length) return nao("a reserva se cruza com a de outra ordem", { conflitos });
  const e = linhaEntrega(detalhe); if (!e) return nao("falta a linha ENTREGA no fim (o texto é cortado em 2000 letras)");
  if (e.ramo !== "entrega/" + p.codigo.toLowerCase()) return nao("o ramo da entrega não é o desta ordem");
  if (e.repo !== REPO) return nao(`só confiro entrega em ${REPO}`);
  let a; try { a = (x.arquivosDoRamo || arquivosDoRamo)(x.dados, e.ramo, e.commit); } catch (er) { return nao("não consegui conferir o ramo: " + er.message); }
  if (a.erro) return nao(a.erro);
  if (!a.arquivos.length) return nao("o ramo não muda nenhum arquivo");
  const fora = a.arquivos.filter((f) => !r.recursos.some((y) => cobre(y, f)));
  if (fora.length) return nao("a entrega mudou arquivo que a ordem não reservou", { fora: fora.slice(0, 40), total_fora: fora.length });
  const banco = (a.banco || []).filter((b) => !r.recursos.includes(b)); return banco.length ? { status: 200, banco_sem_reserva: banco.slice(0, 40) } : null;
}

/** solta a reserva da ordem; só a do próprio agente. Roda depois que a Central já gravou a fase: pasta que não é de verdade dá false, não erro. */
export function soltar(dados, codigo, agente, chave) {
  let boas; try { ({ boas } = ler(dados, chave)); } catch { return false; }
  const r = boas.find((y) => y.ordem === codigo && y.agente === agente);
  if (r) apagar(dados, codigo); return !!r;
}

/**
 * `node recursos.mjs conferir <pasta do ramo ponte-agentes>`: roda no workflow depois do rebase e antes do push. Sai 1, e nada sobe, se uma reserva
 * gravada por ESTA execução se choca com outra viva (duas execuções ao mesmo tempo). Choque que já estava no ramo não para a ponte.
 */
export function choquesVivos(dados, minhas, agora = Date.now()) {
  if (!minhas.length) return [];   // nada desta execução: pasta trocada por link no ramo não para as respostas dos outros pedidos
  const d = pastaDe(dados), l = [];
  for (const n of pastaReal(dados) ? fs.readdirSync(d) : []) try { const f = path.join(d, n); if (!fs.lstatSync(f).isFile()) continue; const r = JSON.parse(fs.readFileSync(f, "utf8")); if (Array.isArray(r.recursos) && Date.parse(r.ate) > agora) l.push(r); } catch { /* ilegível: o "reservar" já recusa */ }
  return l.flatMap((a, i) => l.slice(i + 1).filter((b) => (minhas.includes(a.ordem) || minhas.includes(b.ordem)) && choque(a, b)).map((b) => [a.ordem, b.ordem]));
}
if (process.argv[1] && fs.realpathSync(process.argv[1]) === fs.realpathSync(new URL(import.meta.url).pathname) && process.argv[2] === "conferir") {
  const dir = process.argv[3] || ".", g = spawnSync("git", ["-C", dir, "diff", "--name-only", "--diff-filter=d", "FETCH_HEAD", "HEAD", "--", "ponte/reservas"], { encoding: "utf8" });
  if (g.status !== 0) { console.error("não consegui comparar as reservas: " + g.stderr); process.exit(1); }
  const c = choquesVivos(dir, g.stdout.split("\n").filter(Boolean).map((f) => path.basename(f, ".json")));
  if (c.length) { console.error("reservas em choque: " + c.map((x) => x.join(" × ")).join("; ")); process.exit(1); }
}
