#!/usr/bin/env node
// D7 · cliente da Central para a sessão de D4 a D8 (PROPOSTA). Reaproveita ponte/v2/agente.mjs (chaves, assinatura e cifra) sem alterá-lo.
//   node central.mjs conferir
//   node central.mjs receber  <ORD>
//   node central.mjs sinal    <ORD> "<progresso>" ['<ponto de retomada em JSON>']
//   node central.mjs concluir <ORD> <arquivo com o detalhe> [--repo dono/nome]     (ordem executar: a linha ENTREGA é montada e conferida aqui)
//   node central.mjs impedir  <ORD> <arquivo com o motivo> [--repo dono/nome]   (ordem executar: a linha SALVO, com o commit que está no GitHub, é montada aqui)
// Validade: a Central recusa conclusão de ordem vencida (P-1), e a ordem costuma vencer junto com a janela. Toda resposta traz min_para_vencer e,
// a FECHAR_MIN do fim ou depois dele, "fazer" diz o próximo passo. Quem decide se venceu é o banco; o relógio daqui só avisa.
// Ambiente: CENTRAL_IDENTIDADE (ex.: d6-rotina), CLAUDE_CODE_SESSION_ID, CENTRAL_CODIGO (checkout do main), CENTRAL_PONTE (checkout do ramo ponte-agentes).
// Saída: 0 = feito · 1 = não feito, corrigir · 3 = PARE: esta sessão não tem (ou perdeu) a ordem · 4 = sem resposta: repita o MESMO comando.
// Repetir é seguro: o pedido sem resposta fica guardado e a repetição espera por ele, em vez de mandar outro.
import fs from "node:fs"; import path from "node:path"; import os from "node:os"; import crypto from "node:crypto"; import { execFileSync } from "node:child_process"; import { pathToFileURL } from "node:url";

const [cmd, codigo, ...args] = process.argv.slice(2), amb = process.env;
const IDENT = amb.CENTRAL_IDENTIDADE || "", SESSAO = amb.CLAUDE_CODE_SESSION_ID || "", CODIGO = path.resolve(amb.CENTRAL_CODIGO || "."), PONTE = path.resolve(amb.CENTRAL_PONTE || "../ponte");
const ESPERA_S = Number(amb.CENTRAL_ESPERA_S || 420), PASSO_MS = Number(amb.CENTRAL_PASSO_MS || 8000);
const FECHAR_MIN = 30;   // o dobro do intervalo máximo entre sinais: ao menos um sinal cai dentro do aviso
const FAZER = { fechar: "a ordem vence em breve: não comece etapa nova; faça push, dê sinal com o commit e conclua o que estiver pronto e testado; o que não couber, registre com impedir",
  venceu: "a ordem venceu e não aceita mais conclusão: faça push do que está pronto, use impedir dizendo o que foi feito e o que falta, e encerre" };
const sair = (n, o) => { console.log(JSON.stringify(o, null, 1)); process.exit(n); };
const dormir = (ms) => new Promise((ok) => setTimeout(ok, ms)), le = (f) => JSON.parse(fs.readFileSync(f, "utf8"));
if (!/^d[4-8]-[a-z0-9-]{3,30}$/.test(IDENT)) sair(1, { erro: "CENTRAL_IDENTIDADE ausente ou fora de d4 a d8" });
if (!/^[A-Za-z0-9_-]{8,200}$/.test(SESSAO)) sair(1, { erro: "CLAUDE_CODE_SESSION_ID ausente" });
const publica = le(path.join(CODIGO, "ponte/v2/chaves", IDENT + ".json")), AGENTE = publica.agente;
if (!new RegExp(`^desenvolvedor-${IDENT[1]}$`).test(AGENTE)) sair(1, { erro: "a identidade publicada é de outro agente" });
const CASA = path.join(os.homedir(), ".central-" + IDENT + "-" + crypto.createHash("sha256").update(SESSAO).digest("hex").slice(0, 12)); fs.mkdirSync(CASA, { recursive: true, mode: 0o700 });
const git = (...a) => execFileSync("git", ["-C", PONTE, ...a], { encoding: "utf8", stdio: ["ignore", "pipe", "pipe"] }).trim();
const agente = (...a) => execFileSync(process.execPath, [path.join(CODIGO, "ponte/v2/agente.mjs"), ...a], { encoding: "utf8", stdio: ["ignore", "pipe", "pipe"] });
const guardar = (f, o) => { fs.writeFileSync(f + ".novo", JSON.stringify(o), { mode: 0o600 }); fs.renameSync(f + ".novo", f); };
const abrir = (f) => { try { return le(f); } catch { return null; } };

/** pede à ponte e espera; o id do pedido fica guardado até a resposta chegar, para a repetição não virar outro pedido */
async function pedir(corpo) {
  const marca = path.join(CASA, "pedido-" + crypto.createHash("sha256").update(JSON.stringify(corpo)).digest("hex").slice(0, 24) + ".json");
  const novo = () => {   // nome neutro: o ramo é público e o nome do arquivo não conta o que foi pedido
    const id = `${IDENT}-${Date.now().toString(36)}-${crypto.randomBytes(6).toString("hex")}`, f = path.join(PONTE, "ponte/pedidos", id + ".json");
    fs.mkdirSync(path.dirname(f), { recursive: true }); agente("pedir", PONTE, IDENT, JSON.stringify(corpo), id);
    const m = { id, em: Date.now(), texto: fs.readFileSync(f, "utf8") }; fs.rmSync(f); guardar(marca, m); return m;
  };
  let m = abrir(marca) ?? novo(), enviado = false; const fim = Date.now() + ESPERA_S * 1000;
  while (Date.now() < fim) {
    const nome = `ponte/pedidos/${m.id}.json`, resposta = `ponte/respostas/${m.id}.json`;
    try {
      git("fetch", "-q", "origin", "ponte-agentes");
      enviado = git("ls-tree", "--name-only", "FETCH_HEAD", "--", nome) === nome;
      if (enviado) {
        if (git("ls-tree", "--name-only", "FETCH_HEAD", "--", resposta) === resposta) {
          const f = path.join(CASA, "resposta-" + m.id + ".json"); fs.writeFileSync(f, git("show", "FETCH_HEAD:" + resposta), { mode: 0o600 });
          fs.rmSync(marca, { force: true }); return { arquivo: f, ...JSON.parse(agente("ler", f, IDENT)) };
        }
      } else {
        // o commit nasce da ponta do ramo, só com este arquivo: outra sessão enviando junto causa, no máximo, nova tentativa
        if (Date.now() - m.em > 20 * 60e3) m = novo();   // nunca saiu daqui e venceria em 30 min: assina outro
        const arq = `ponte/pedidos/${m.id}.json`; git("checkout", "-q", "--detach", "FETCH_HEAD"); fs.mkdirSync(path.join(PONTE, "ponte/pedidos"), { recursive: true });
        fs.writeFileSync(path.join(PONTE, arq), m.texto); git("add", "--", arq);
        git("-c", "user.name=" + IDENT, "-c", "user.email=" + IDENT + "@solutions.local", "commit", "-q", "-m", "ponte: pedido " + IDENT);
        git("push", "-q", "origin", "HEAD:ponte-agentes"); continue;
      }
    } catch { /* corrida no push ou rede: tenta de novo com espera sorteada */ await dormir(PASSO_MS * (0.1 + Math.random() * 0.4)); continue; }
    await dormir(PASSO_MS);
  }
  sair(4, { erro: enviado ? "a ponte ainda não respondeu" : "não consegui enviar o pedido", repetir: "o mesmo comando" });
}
async function chave() {
  if (fs.existsSync(path.join(CASA, "chave-ok"))) return;
  const r = await pedir({ acao: "chave_pedido" }); if (r.situacao !== "ok") sair(1, { erro: "a ponte não entregou a chave dos pedidos", motivo: r.motivo ?? r.conteudo?.erro });
  agente("guardar-chave", r.arquivo, IDENT); fs.writeFileSync(path.join(CASA, "chave-ok"), "");
}
/** resposta da ponte → { status, d }; recusa da própria ponte (vencido, assinatura, identidade) volta como erro */
async function acao(corpo) {
  await chave(); const r = await pedir({ ...corpo, codigo, sessao: SESSAO });
  if (r.situacao !== "ok") sair(/vencido/.test(r.motivo ?? "") ? 4 : 1, { erro: "a ponte não fez o pedido", motivo: r.motivo ?? r.conteudo?.erro, ...(/vencido/.test(r.motivo ?? "") ? { repetir: "o mesmo comando" } : {}) });
  return r.conteudo.resultado;
}
function concluirSaida(r, ok) {
  if (r.status < 300) return sair(0, ok);
  const d = r.d ?? {};
  if ([403, 404, 409, 410, 423].includes(r.status)) sair(3, { pare: true, status: r.status, motivo: d.erro });
  if (r.status === 429 || r.status >= 500) sair(4, { status: r.status, motivo: d.erro, repetir: "o mesmo comando" });
  sair(1, { status: r.status, motivo: d.erro, ...(/\(P-1\).* venceu às /.test(d.erro ?? "") ? { venceu: true, fazer: FAZER.venceu } : {}) });   // 401 e 422: nada mudou na Central
}
function validade(expira) {
  const min = Math.floor((Date.parse(expira) - Date.now()) / 60e3); if (!Number.isFinite(min)) return {};
  return { vence_em: expira, min_para_vencer: min, ...(min < 0 ? { venceu: true, fazer: FAZER.venceu } : min <= FECHAR_MIN ? { fazer: FAZER.fechar } : {}) };
}
/** texto assinado de uma ordem que continua outra, vencida ou cancelada: de qual commit partir */
const continua = (texto) => { const m = String(texto).match(/\[continua: (ORD-\d{8}-[0-9A-Z]{8}) commit=([0-9a-f]{40})\]/); return m ? { ordem: m[1], commit: m[2] } : null; };
const remoto = (repo) => amb.CENTRAL_REMOTOS ? path.join(amb.CENTRAL_REMOTOS, repo + ".git") : `https://github.com/${repo}.git`;   // CENTRAL_REMOTOS: só laboratório

if (cmd === "conferir") {
  const pre = "PONTE_" + IDENT.replace(/[^a-z0-9]/gi, "_").toUpperCase() + "_", der = (k) => k.export({ type: "spki", format: "der" }), problemas = [];
  const pem = (v) => v.includes("BEGIN") ? v : Buffer.from(v, "base64").toString("utf8");
  for (const [v, campo] of [["ASSINATURA", "assinatura_ed25519"], ["CIFRA", "cifra_x25519"]]) {
    try { if (!der(crypto.createPublicKey(crypto.createPrivateKey(pem(amb[pre + v])))).equals(der(crypto.createPublicKey(publica[campo])))) problemas.push(pre + v + " não é a da identidade publicada"); }
    catch { problemas.push(pre + v + " ausente ou ilegível, ou identidade sem chave publicada"); } }
  if (publica.ativa !== true) problemas.push("identidade publicada com ativa=false");
  if (publica.pedido_cifrado_obrigatorio !== true) problemas.push("identidade sem pedido cifrado obrigatório");
  const instr = path.join(CODIGO, "docs/acionamento/d4-d8-rotina.md");
  sair(problemas.length ? 1 : 0, { ok: !problemas.length, problemas, identidade: IDENT, agente: AGENTE, sessao: SESSAO, commit: execFileSync("git", ["-C", CODIGO, "rev-parse", "HEAD"], { encoding: "utf8" }).trim(),
    instrucoes_sha256: fs.existsSync(instr) ? crypto.createHash("sha256").update(fs.readFileSync(instr)).digest("hex") : null });
}
if (!/^ORD-\d{8}-[0-9A-Z]{8}$/.test(codigo || "")) sair(1, { erro: "uso: conferir | receber <ORD> | sinal <ORD> \"<progresso>\" ['<ponto>'] | concluir <ORD> <arquivo> [--repo r] | impedir <ORD> <arquivo>" });
const ESTADO = path.join(CASA, codigo + ".json"), estado = abrir(ESTADO);

if (cmd === "receber") {
  const r = await acao({ acao: "receber" }); if (r.status >= 300) concluirSaida(r);
  // o agente não confia na ponte nem no banco: confere de novo, com as chaves do seu próprio checkout do main
  const K = await import(pathToFileURL(path.join(CODIGO, "custodia/ordens-core.mjs")).href), pk = le(path.join(CODIGO, "custodia/renato-passkey.json")), { ord, assinatura } = r.ordem ?? {};
  const v = await K.conferirOrdem(ord, assinatura, { passkey: { credencial: pk.credencial, spki: pk.spki, rp: pk.rp, origem: pk.origem }, arquivo: le(path.join(CODIGO, "custodia/chaves-ordens.json")) });
  if (!v.ok || ord.para !== AGENTE || ord.ordem_id !== codigo) sair(3, { pare: true, motivo: "a ordem recebida não confere aqui: " + (v.motivo ?? "destino ou código") });
  guardar(ESTADO, { geracao: r.d.geracao, tipo: ord.tipo, expira_em: ord.expira_em });
  const ramo = ord.tipo === "executar" && publica.entrega ? publica.entrega.ramo + codigo.toLowerCase() : null;
  sair(0, { recebida: true, repetida: r.d.repetida === true, geracao: r.d.geracao, prazo_ate: r.d.prazo_ate, retomar_de: r.d.ponto ?? null, partir_de: continua(ord.texto), ramo, ...validade(ord.expira_em), ordem: { tipo: ord.tipo, tarefa: ord.tarefa, texto: ord.texto, expira_em: ord.expira_em } });
}
if (!estado) sair(1, { erro: "esta sessão ainda não recebeu a ordem: rode receber primeiro" });
if (cmd === "sinal") {
  let ponto; if (args[1] !== undefined) try { ponto = JSON.parse(args[1]); } catch { sair(1, { erro: "o ponto de retomada não é JSON" }); }
  const r = await acao({ acao: "sinal", geracao: estado.geracao, progresso: String(args[0] || ""), ...(ponto === undefined ? {} : { ponto }) }); concluirSaida(r, { continuar: true, prazo_ate: r.d?.prazo_ate, ...validade(estado.expira_em) });
}
if (cmd === "impedir" || cmd === "concluir") {
  let detalhe = fs.readFileSync(args[0], "utf8").trim(); const regra = publica.entrega;
  if (cmd === "concluir" && estado.tipo === "executar" && !regra) sair(1, { erro: "este agente não entrega código: use impedir" });
  if (estado.tipo === "executar" && regra) {
    const i = args.indexOf("--repo"), repo = i > 0 ? args[i + 1] : regra.repositorios[0], ramo = regra.ramo + codigo.toLowerCase();
    if (!regra.repositorios.includes(repo)) sair(1, { erro: "repositório fora do alcance deste agente: " + repo });
    let commit = ""; try { commit = execFileSync("git", ["ls-remote", remoto(repo), "refs/heads/" + ramo], { encoding: "utf8", stdio: ["ignore", "pipe", "pipe"] }).split("\t")[0]; } catch { sair(4, { erro: "não consegui ler o ramo no GitHub", repetir: "o mesmo comando" }); }
    const tem = /^[0-9a-f]{40}$/.test(commit);
    if (cmd === "concluir" && !tem) sair(1, { erro: `o ramo ${ramo} não está em ${repo}: faça o push antes de concluir` });
    if (/^\s*(ENTREGA|SALVO):/m.test(detalhe)) sair(1, { erro: "não escreva a linha ENTREGA nem SALVO: ela é montada aqui, com o commit que está no GitHub" });
    if (cmd === "concluir") detalhe += `\nENTREGA: repo=${repo} ramo=${ramo} commit=${commit}`;
    else detalhe += tem ? `\nSALVO: repo=${repo} ramo=${ramo} commit=${commit}` : `\nSALVO: nada no ramo ${ramo} de ${repo}`;
  }
  if (!detalhe || detalhe.length > 2000) sair(1, { erro: `o detalhe tem ${detalhe.length} caracteres (vai de 1 a 2000, contando a linha final)` });
  const r = await acao({ acao: cmd, geracao: estado.geracao, detalhe }); concluirSaida(r, { registrada: true, repetida: r.d?.repetida === true, entrega: detalhe.match(/^ENTREGA:.*$/m)?.[0] ?? null, salvo: detalhe.match(/^SALVO:.*$/m)?.[0] ?? null });
}
sair(1, { erro: "comando desconhecido" });
