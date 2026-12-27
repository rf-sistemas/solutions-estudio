// Ponte dos agentes v2 (OD 016) — executor com CÓDIGO FIXO NO RAMO PRINCIPAL (main). Roda no GitHub Actions, sem custo.
// Correções da auditoria do D3 (OD 016):
//  M-06  identidade: só vale pedido ASSINADO pelo agente (Ed25519; chave privada só na sessão do agente, fora do repositório).
//        O código que tem o segredo é o do main (workflow_run/agenda), não o do commit enviado ao ramo ponte-agentes.
//  M-05  a entrega é copiada para uma pasta limpa só com ARQUIVOS REGULARES de verdade (lstat): link simbólico, pasta, dispositivo
//        e caminho que resolve fora da pasta são recusados — nada de /proc/self/environ ou .git/config indo para o registro.
//  B-11  os testes rodam nessa cópia, com `deno test` lendo só ela e sem nenhuma outra permissão; o checkout com o token
//        do GitHub fica fora do alcance.
//  B-12  pedido vale por 30 minutos e cada id é processado uma vez (livro ponte/processados.txt); apagar a resposta não repete nada.
//  Cifra dos pedidos: o corpo do pedido (ação, textos e anexos) vai cifrado com AES-256-GCM; só v/id/agente/em ficam abertos.
//  B-13  a resposta vai CIFRADA para o agente (X25519 + AES-256-GCM); o repositório público só mostra id, situação e cifra.
// Uso (no workflow): node ponte/v2/executar.mjs <pasta do checkout do ramo ponte-agentes>
import fs from "node:fs"; import path from "node:path"; import os from "node:os"; import crypto from "node:crypto"; import { spawnSync } from "node:child_process";
import { canon, conferirPedido, cifrar } from "./cripto.mjs";
import { notaComSeq, exigirSeq, receberEConferir } from "./nota-core.mjs";
import { sessaoDaFase, sessaoReal } from "./sessao.mjs";
import { iniciar, fases, conferirOrdens, podeSemCifra, registro, retomada, ABERTURA } from "./inicio.mjs";
import * as R from "./recursos.mjs";

const AQUI = path.dirname(new URL(import.meta.url).pathname);
const DADOS = path.resolve(process.argv[2] || ".");
const BASE = process.env.PTS_URL || "https://lxotkjkthjviuectamtl.supabase.co/functions/v1/pts-hml";
const EXECUCAO = process.env.EXECUCAO_URL || "(execução local)";
const VALIDADE_MS = 30 * 60e3, FOLGA_FUTURO_MS = 5 * 60e3;
const hmac = (k, s) => crypto.createHmac("sha256", k).update(s).digest("hex");
const sha = (b) => crypto.createHash("sha256").update(b).digest("hex");
const ID = /^[a-z0-9][a-z0-9-]{2,60}$/;

function cadastro(agente) {
  if (!/^[a-z0-9-]{3,40}$/.test(String(agente || ""))) throw new Error("agente inválido");
  const arq = path.join(AQUI, "chaves", agente + ".json");
  if (!fs.existsSync(arq)) throw new Error(`agente ${agente} não tem chave cadastrada na ponte`);
  const c = JSON.parse(fs.readFileSync(arq, "utf8"));
  const token = process.env[`${c.segredos}_TOKEN`] || "", chave = process.env[`${c.segredos}_HMAC`] || "";
  // OD 016: uma identidade de ponte (arquivo) pode falar com o registro como um agente (campo "agente"), p. ex. dev1-rotina → dev1-claude.
  // Cada identidade tem as próprias chaves e a própria chave de pedido; ativa só quando "ativa" não for false.
  if (c.ativa === false) throw new Error(`identidade ${agente} cadastrada mas ainda não liberada (aguarda auditoria)`);
  return { ...c, id: agente, token, chave };
}
function cliente(c) {
  if (!c.token || !c.chave) throw new Error(`faltam os segredos ${c.segredos}_TOKEN e ${c.segredos}_HMAC`);
  const selar = (corpo) => ({ ...corpo, integridade: { alg: "HMAC-SHA256", emissor: c.emissor || c.agente, chave_id: "k1", assinatura: hmac(c.chave, canon(corpo)) } });
  return { chamar: async (metodo, rota, corpo) => {
    const r = await fetch(BASE + rota, { method: metodo, headers: { Authorization: "Bearer " + c.token, "Content-Type": "application/json" }, body: corpo ? JSON.stringify(selar(corpo)) : undefined });
    const txt = await r.text(); let d = null; try { d = JSON.parse(txt); } catch { d = { txt: txt.slice(0, 500) }; }
    return { status: r.status, d };
  } };
}

/** Cifra dos pedidos (OD 016): chave simétrica de cada agente derivada, DENTRO do GitHub, do segredo que a ponte já tem.
 *  O agente recebe essa chave uma vez (ação chave_pedido), cifrada para a chave X25519 dele. Nada passa por chat ou banco. */
const chavePedido = (c) => crypto.createHmac("sha256", c.chave).update("PONTE-PEDIDO/1:" + (c.id || c.agente)).digest();
const cabecalho = (p) => canon({ v: p.v, id: p.id, agente: p.agente, em: p.em });
function abrirPedido(p, c) {
  if (!p.cifra) return p;
  if (!c.chave) throw new Error("ponte sem o segredo do agente para abrir o pedido");
  const d = crypto.createDecipheriv("aes-256-gcm", chavePedido(c), Buffer.from(p.cifra.iv, "base64"));
  d.setAAD(Buffer.from(cabecalho(p))); d.setAuthTag(Buffer.from(p.cifra.tag, "base64"));
  const corpo = JSON.parse(Buffer.concat([d.update(Buffer.from(p.cifra.dados, "base64")), d.final()]).toString("utf8"));
  const { v, id, agente, em, assinatura, cifra, ...resto } = p;
  for (const k of ["v", "id", "agente", "em", "assinatura", "cifra"]) delete corpo[k];
  return { v, id, agente, em, ...resto, ...corpo };
}
/** anexos cifrados (dentro do pedido) viram uma pasta temporária com arquivos regulares — nunca vão ao ramo público */
function pastaDeAnexos(anexos) {
  if (!Array.isArray(anexos) || !anexos.length || anexos.length > 20) throw new Error("anexos inválidos");
  const dir = fs.mkdtempSync(path.join(process.env.RUNNER_TEMP || os.tmpdir(), "anexos-")); let total = 0;
  for (const a of anexos) {
    if (!/^[\w.\-]{1,120}$/.test(String(a?.nome || "")) || typeof a.base64 !== "string") throw new Error("anexo com nome ou conteúdo inválido");
    const b = Buffer.from(a.base64, "base64"); total += b.length; if (total > 3_000_000) throw new Error("anexos maiores que 3 MB");
    fs.writeFileSync(path.join(dir, a.nome), b, { mode: 0o444 });
  }
  return dir;
}

/** M-05/B-11: copia para uma pasta nova só os arquivos regulares do primeiro nível da entrega (sem link, sem subpasta) */
export function copiaSegura(origem, deAnexos = false) {
  const raiz = fs.realpathSync(path.join(DADOS, "ponte", "entregas"));
  const real = fs.realpathSync(origem);
  if (!deAnexos && !real.startsWith(raiz + path.sep)) throw new Error("pasta da entrega fora de ponte/entregas");
  const destino = fs.mkdtempSync(path.join(process.env.RUNNER_TEMP || os.tmpdir(), "entrega-"));
  const aceitos = [], recusados = [];
  for (const nome of fs.readdirSync(real).sort()) {
    const p = path.join(real, nome), st = fs.lstatSync(p);
    if (!st.isFile() || st.nlink > 1 || !/^[\w.\-]{1,120}$/.test(nome) || st.size > 2_000_000) { recusados.push(nome); continue; }
    fs.writeFileSync(path.join(destino, nome), fs.readFileSync(p), { mode: 0o444 });
    aceitos.push(nome);
  }
  return { destino, aceitos, recusados };
}

async function entregar(c, api, p, log) {
  const id = p.tarefa;
  if ((!p.anexos && !/^[a-z0-9]{2,40}$/i.test(String(p.pasta || ""))) || !/^[\w.\-]{1,120}$/.test(String(p.principal || ""))) throw new Error("pasta ou arquivo principal inválido");
  const copia = p.anexos ? copiaSegura(pastaDeAnexos(p.anexos), true) : copiaSegura(path.join(DADOS, "ponte", "entregas", p.pasta));
  if (copia.recusados.length) log(`recusados na entrega (não são arquivos regulares ou nome inválido): ${copia.recusados.join(", ")}`);
  if (!copia.aceitos.includes(p.principal)) throw new Error("o arquivo principal não está entre os arquivos regulares da entrega");
  // E2-08 + R-01 (nota 141): seq conferido ANTES de qualquer escrita e de novo depois do "recebido", com igualdade EXATA
  // (o recebido só toca a caixa, não avança o seq). Estado e executor também são conferidos antes de escrever. Ver nota-core.mjs.
  const prep = await receberEConferir(api, id, p.seq_esperada, { log, conferirTarefa: (x) => {
    if (x.estado !== "atribuida") throw new Error(`a tarefa está em ${x.estado}, não em atribuida`);
    if (x.executor !== c.agente) throw new Error(`o executor da tarefa é ${x.executor}`);
  } });
  if (!prep.ok) return { passou: false, recusado: prep.resposta };
  const t = prep.t;
  const ev = async (e) => {
    const r = await api.chamar("POST", `/pts/v1/tarefas/${id}/eventos`, { tarefa: id, seq_esperada: t.proximo_seq, por: c.agente, em: new Date().toISOString(), evento: e });
    log(`${e.tipo}${e.estado ? " " + e.estado : ""} → ${r.status}${r.d?.erro ? " " + r.d.erro : ""}`);
    if (r.status !== 201) throw new Error("evento recusado: " + JSON.stringify(r.d));
    t.proximo_seq = r.d.seq_atual + 1;
  };
  const arquivo = async (nome, bytes) => {
    const s = sha(bytes);
    const r = await api.chamar("POST", "/pts/v1/arquivos", { tarefa: id, nome, conteudo_base64: Buffer.from(bytes).toString("base64"), sha256: s });
    if (!(r.status === 201 || r.d?.ja_existia)) throw new Error(`arquivo recusado: ${r.status} ${JSON.stringify(r.d)}`);
    log(`arquivo ${nome} → ${r.d.ref}`); return { ref: r.d.ref, sha256: s };
  };
  const evid = async (a, descricao) => ev({ tipo: "evidencia", evidencia: { tipo: "arquivo", ref: a.ref, sha256: a.sha256, descricao, em: new Date().toISOString() } });
  await ev({ tipo: "estado", estado: "em_execucao", obs: `${c.agente} pela ponte v2 (código fixo no main, pedido assinado) — ${EXECUCAO}` });
  const junitDir = fs.mkdtempSync(path.join(process.env.RUNNER_TEMP || os.tmpdir(), "junit-")), junit = path.join(junitDir, "testes.junit.xml");
  const r = spawnSync("deno", ["test", "--no-config", "--no-prompt", "--no-lock", "--allow-read=" + copia.destino, "--junit-path=" + junit], { cwd: copia.destino, encoding: "utf8",
    env: { PATH: process.env.PATH, HOME: fs.mkdtempSync(path.join(os.tmpdir(), "home-")), NO_COLOR: "1", DENO_DIR: process.env.DENO_DIR || path.join(os.tmpdir(), "deno-cache") }, timeout: 300000 });
  const passou = r.status === 0;
  const saida = [`execução dos testes no runner do GitHub Actions (cópia limpa da entrega, só arquivos regulares, deno test só lendo a cópia): ${EXECUCAO}`,
    `$ deno test --allow-read=<cópia> (arquivos: ${copia.aceitos.join(", ")})`, `(saída ${r.status})`, (r.stdout || "") + (r.stderr || "")].join("\n").replace(/\x1b\[[0-9;]*m/g, "");
  log(`testes no runner: ${passou ? "PASSARAM" : "FALHARAM"} (saída ${r.status})`);
  const ta = await arquivo(`testes-runner-t${t.tentativas + 1}.txt`, Buffer.from(saida));
  await evid(ta, `testes executados no runner do GitHub Actions: ${EXECUCAO}`);
  if (fs.existsSync(junit)) await evid(await arquivo(`testes-runner-t${t.tentativas + 1}.junit.xml`, fs.readFileSync(junit)), `JUnit dos testes no runner: ${EXECUCAO}`);
  await ev({ tipo: "custo", custo: { usd: 0, obs: "GitHub Actions gratuito (repositório público); nenhum provedor pago" } });
  if (!passou) { await ev({ tipo: "estado", estado: "erro", obs: "os testes da entrega falharam no runner" }); return { passou }; }
  for (const nome of copia.aceitos.filter((n) => n !== p.principal)) await evid(await arquivo(nome, fs.readFileSync(path.join(copia.destino, nome))), `arquivo da entrega (${nome})`);
  const ca = await arquivo(p.principal, fs.readFileSync(path.join(copia.destino, p.principal)));   // a entrega é o ÚLTIMO arquivo
  await evid(ca, "código entregue (" + p.principal + ")");
  await ev({ tipo: "estado", estado: "executada", obs: `entrega ${p.principal} (sha256 ${ca.sha256.slice(0, 16)}…) · ${EXECUCAO}` });
  return { passou, entrega: ca, testes: ta, arquivos: copia.aceitos, recusados: copia.recusados };
}

/** OD 016: relatórios técnicos circulam pelo Estúdio — anexa os arquivos da pasta como evidência "relatorio" e avisa o outro participante */
async function relatorio(c, api, p, log) {
  if (!p.anexos && !/^[a-z0-9]{2,40}$/i.test(String(p.pasta || ""))) throw new Error("pasta inválida");
  const copia = p.anexos ? copiaSegura(pastaDeAnexos(p.anexos), true) : copiaSegura(path.join(DADOS, "ponte", "entregas", p.pasta));
  if (copia.recusados.length) log(`recusados (não são arquivos regulares ou nome inválido): ${copia.recusados.join(", ")}`);
  if (!copia.aceitos.length) throw new Error("nenhum arquivo regular na pasta");
  // E2-08: seq do agente conferido ANTES de qualquer escrita (arquivo ou evento)
  const pre = await exigirSeq(api, p.tarefa, p.seq_esperada);
  if (!pre.ok) return { recusado: pre.resposta };
  const t = pre.t; t.id = p.tarefa;
  let seq = t.proximo_seq; const refs = [];
  const ev = async (e) => {
    const r = await api.chamar("POST", `/pts/v1/tarefas/${t.id}/eventos`, { tarefa: t.id, seq_esperada: seq, por: c.agente, em: new Date().toISOString(), evento: e });
    log(`${e.tipo} → ${r.status}${r.d?.erro ? " " + r.d.erro : ""}`); if (r.status !== 201) throw new Error("evento recusado: " + JSON.stringify(r.d)); seq = r.d.seq_atual + 1;
  };
  for (const nome of copia.aceitos) {
    const bytes = fs.readFileSync(path.join(copia.destino, nome)), s = sha(bytes);
    const r = await api.chamar("POST", "/pts/v1/arquivos", { tarefa: t.id, nome, conteudo_base64: bytes.toString("base64"), sha256: s });
    if (!(r.status === 201 || r.d?.ja_existia)) throw new Error(`arquivo recusado: ${r.status} ${JSON.stringify(r.d)}`);
    await ev({ tipo: "evidencia", evidencia: { tipo: "relatorio", ref: r.d.ref, sha256: s, descricao: String(p.descricao || "relatório técnico") + " (" + nome + ")", em: new Date().toISOString() } });
    refs.push(`${nome} → ${r.d.ref} (sha256 ${s.slice(0, 16)}…)`);
  }
  const texto = String(p.texto || "Relatório técnico anexado.") + "\nArquivos: " + refs.join("; ");
  await ev({ tipo: "nota", texto: texto.slice(0, 4000), ...(p.para ? { para: p.para } : {}) });
  return { refs };
}

/** C-01: conferência de ordem com o núcleo único e as chaves do GitHub (deste checkout do main) */
async function conferidor() {
  const K = await import(path.join(AQUI, "..", "..", "custodia", "ordens-core.mjs"));
  const ler = (n) => { const f = path.join(AQUI, "..", "..", "custodia", n); return fs.existsSync(f) ? JSON.parse(fs.readFileSync(f, "utf8")) : null; };
  const pk = ler("renato-passkey.json"), ctx = { passkey: pk ? { credencial: pk.credencial, spki: pk.spki, rp: pk.rp, origem: pk.origem } : null, arquivo: ler("chaves-ordens.json") };
  return (ord, assinatura) => K.conferirOrdem(ord, assinatura, ctx);
}

/** reserva de recursos (recursos.mjs): modo, chave da ponte e cliente de cada agente do registro */
function contextoRecursos() {
  const de = (agente) => { for (const n of fs.readdirSync(path.join(AQUI, "chaves")).filter((x) => x.endsWith(".json")).sort()) { try { const k = cadastro(n.slice(0, -5)); if (k.agente === agente && k.chave) return k; } catch { /* identidade desligada */ } } return null; };
  return { dados: DADOS, modo: R.modo(path.join(AQUI, "recursos-modo.json")), chave: R.chaveDaPonte(process.env.PONTE_RESERVAS_HMAC), apiDe: (a) => cliente(de(a)) };
}

async function processar(p, c, reg) {
  const linhas = []; const log = (m) => { const l = new Date().toISOString() + " " + m; linhas.push(l); console.log(l.replace(/TSK-[0-9A-Z-]+/g, "TSK-…")); };
  let resultado = null, erro = null;
  try {
    if (p.acao === "chave_pedido") { if (!c.chave) throw new Error("segredo do agente ausente"); resultado = { chave_pedido: chavePedido(c).toString("base64"), aviso: "guarde fora do repositório; a ponte passa a exigir pedido cifrado" }; return { resultado, erro, log: linhas }; }
    const api = cliente(c);
    if (p.acao === "caixa") resultado = await api.chamar("GET", "/pts/v1/caixa");
    else if (p.acao === "tarefa") resultado = await api.chamar("GET", "/pts/v1/tarefas/" + encodeURIComponent(p.tarefa));
    else if (p.acao === "recebido") resultado = await api.chamar("POST", `/pts/v1/caixa/${Number(p.item)}/recebido`, { item: Number(p.item), em: new Date().toISOString() });
    else if (p.acao === "nota") {
      // MAESTRO/1 etapa 2: respeita o seq_esperada do agente (P0.3); sem ele, comportamento antigo. Ver nota-core.mjs.
      resultado = await notaComSeq(api, p, c.agente);
    } else if (p.acao === "entregar") resultado = await entregar(c, api, p, log);
    else if (p.acao === "relatorio") resultado = await relatorio(c, api, p, log);
    // OD 016 · central de acionamento: ordens do agente e registro das fases (recebida, sessao_iniciada, execucao, impedimento, conclusao)
    else if (p.acao === "ordens") {
      // C-01: o agente não confia no banco — cada ordem é conferida com o núcleo único e as chaves do GitHub (deste checkout do main)
      resultado = await api.chamar("GET", "/pts/v1/ordens");
      await conferirOrdens(resultado?.d?.ordens, c.agente, await conferidor());
    }
    else if (p.acao === "iniciar") resultado = await iniciar(api, p, c.agente, chavePedido(c).toString("base64"), await conferidor(), reg);   // D4: chave + ordens + "recebida" num pedido só
    else if (p.acao === "fases") resultado = await fases(api, p, c.agente, await conferidor(), reg);   // D4: fases de abertura em sequência, para na primeira recusa
    else if (p.acao === "reservar") resultado = await R.reservar(api, p, c, await conferidor(), reg, contextoRecursos());
    else if (p.acao === "fase") {
      if (!/^ORD-[0-9A-Z-]{6,30}$/.test(String(p.codigo || ""))) throw new Error("código de ordem inválido");
      const x = contextoRecursos(); let aviso = null;
      if (p.fase === "conclusao" && x.modo !== "desligado") {
        try { aviso = await R.conferirConclusao(api, p, String(p.detalhe || "").slice(0, 2000), c, await conferidor(), reg, x); }
        catch (e) { aviso = { status: 409, erro: String(e?.message || e) }; }
        if (aviso?.status === 409 && x.modo === "exigir") return { resultado: { ...aviso, erro: aviso.erro + " (conclusão não registrada)" }, erro, log: linhas };   // nada foi à Central
      }
      const toma = x.modo !== "desligado" && await retomada(api, p, c.agente, await conferidor(), reg);   // C5: lido ANTES de gravar; depois da fase o estado já não diz
      const incerta = () => { if (toma) reg.anotar(p.codigo, sessaoReal(p.sessao), ABERTURA[Math.max(0, ABERTURA.indexOf(p.fase) - 1)]); };   // como em `fases`: a Central pode ter gravado
      try { resultado = await api.chamar("POST", `/pts/v1/ordens/${p.codigo}/fase`, { fase: p.fase, detalhe: String(p.detalhe || "").slice(0, 2000), sessao: sessaoDaFase(p, process.env.EXECUCAO_URL) }); } catch (e) { incerta(); throw e; }   // D5 S-1: a sessão real do pedido assinado
      if (resultado.status >= 500) incerta();
      if (x.modo !== "desligado" && resultado.status === 201) reg.anotarFase(p.codigo, sessaoReal(p.sessao), p.fase, toma);   // C3: quem abre por "fase" também reserva e conclui
      if (aviso) resultado.aviso_recursos = aviso;
      if (x.modo !== "desligado" && resultado.status === 201 && ["conclusao", "impedimento"].includes(p.fase)) resultado.reserva_solta = R.soltar(DADOS, p.codigo, c.agente, x.chave);
    }
    else throw new Error("ação desconhecida: " + p.acao);
  } catch (e) { erro = String(e?.message || e); log("ERRO " + erro); }
  return { resultado, erro, log: linhas };
}

// ---------------------------------------------------------------- laço principal
const pedidos = path.join(DADOS, "ponte", "pedidos"), respostas = path.join(DADOS, "ponte", "respostas"), livro = path.join(DADOS, "ponte", "processados.txt");
fs.mkdirSync(respostas, { recursive: true });
const feitos = new Set(fs.existsSync(livro) ? fs.readFileSync(livro, "utf8").split("\n").map((l) => l.split(" ")[0]).filter(Boolean) : []);
let n = 0;
for (const nome of (fs.existsSync(pedidos) ? fs.readdirSync(pedidos) : []).filter((x) => x.endsWith(".json")).sort()) {
  const id = nome.slice(0, -5), destino = path.join(respostas, nome);
  if (fs.existsSync(destino) || feitos.has(id)) continue;
  const base = { pedido: id, execucao: EXECUCAO, em: new Date().toISOString() };
  let saida, marca = "";
  try {
    const st = fs.lstatSync(path.join(pedidos, nome));
    if (!st.isFile() || st.size > 20_000) throw new Error("pedido não é arquivo regular pequeno");
    const p = JSON.parse(fs.readFileSync(path.join(pedidos, nome), "utf8"));
    if (p.v !== 2 || p.id !== id || !ID.test(id)) throw new Error("pedido fora do formato v2 (v, id igual ao nome do arquivo)");
    const c = cadastro(p.agente);
    if (!conferirPedido(p, c.assinatura_ed25519)) throw new Error("assinatura do agente não confere (M-06)");
    const em = Date.parse(p.em || "");
    if (!Number.isFinite(em) || em < Date.now() - VALIDADE_MS || em > Date.now() + FOLGA_FUTURO_MS) throw new Error("pedido vencido ou com hora inválida (vale 30 minutos)");
    if (c.pedido_cifrado_obrigatorio && !p.cifra && !podeSemCifra(p)) throw new Error("este agente só pode mandar pedido cifrado");
    let aberto; try { aberto = abrirPedido(p, c); } catch { throw new Error("não consegui abrir o pedido cifrado"); }
    const reg = registro(c.chave, fs.existsSync(livro) ? fs.readFileSync(livro, "utf8").split("\n") : []);   // E-1: dona e fase de cada ordem
    const r = await processar(aberto, c, reg); marca = reg.marca();
    saida = { ...base, agente: p.agente, acao: p.cifra ? "cifrada" : aberto.acao, situacao: r.erro ? "erro" : "ok", cifra: cifrar(r, c.cifra_x25519) };
  } catch (e) {
    saida = { ...base, situacao: "recusado", motivo: String(e?.message || e).slice(0, 200) };
  }
  fs.writeFileSync(destino, JSON.stringify(saida, null, 1) + "\n");
  fs.appendFileSync(livro, `${id} ${saida.situacao} ${base.em}${marca}\n`);
  console.log(`== ${id}: ${saida.situacao}${saida.motivo ? " — " + saida.motivo : ""}`); n++;
}
console.log(`pedidos processados: ${n}`);
